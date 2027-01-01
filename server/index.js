import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import mysql from 'mysql2/promise';
import {
  isEmailConfigured,
  sendEnrollmentInvitationEmail,
  sendEnrollmentReceivedEmail,
} from './emailService.js';
import {
  mapBlogPostRow,
  mapBlueprintRow,
  mapOrderRow,
  mapPastPaperRow,
  mapResourceRow,
  normalizeCatalogStatusForDb,
  normalizeEnrollmentRow,
} from './dbMappers.js';
import {
  MAX_UPLOAD_BYTES,
  SAFE_FILE_SLUG_RE,
  buildSitemapXml,
  pickUniqueStorageKey,
  readFileFromDbStore,
  resolveAllowedType,
  saveFileToDbStore,
  verifyMagicBytes,
} from './fileStore.js';
import { getPublicAiReply, mustUsePublicMode, adultStaffGroqEligible } from './bnaPublicFaq.js';
import { registerAcademicPrivate } from './academicPrivate.js';
import { registerAcademicTutor } from './academicTutor.js';
import { registerTutorConsentReview } from './academicTutorConsent.js';
import { registerAptitudeMentor } from './academicAptitudeRoutes.js';
import { registerLearningPlanFeature } from './academicLearningPlan.js';
import { registerGeneratedPracticeFeature } from './academicGeneratedPracticeRoutes.js';
import { privacyRisk,safetyRisk } from './academicTutor.js';
import { createQwenTutorProvider,createSingaporeGuardrail,selectTutorProvider } from './academicQwenProvider.js';
import { createLunaTutorProvider,TURN_RESERVATION_MICRO_USD } from './academicTutorProvider.js';
import { createEnrollmentSubmissionHandler } from './enrollmentRoute.js';
import {
  CLASS_META,
  buildDynamicLlmsTxt,
  extractSubjectRoutes,
  renderMarkdownPage,
  renderSeoPage,
  resolveCanonicalRedirect,
} from './seoRenderer.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.resolve(ROOT_DIR, 'dist');

const PORT = Number(process.env.PORT || 3001);
const GROQ_API_KEY = String(process.env.GROQ_API_KEY || '').trim();
const GROQ_MODEL = String(process.env.GROQ_MODEL || 'llama-3.3-70b-versatile').trim();
const ADMIN_ENV_ID = String(process.env.ADMIN_ID || '').trim();
const ADMIN_ENV_PASSWORD = String(process.env.ADMIN_PASSWORD || '').trim();
const APP_URL = String(process.env.APP_URL || '').trim();
const SESSION_SECRET =
  String(process.env.SESSION_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

function normalizeOrigin(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  try {
    return new URL(trimmed).origin;
  } catch {
    return trimmed.replace(/\/+$/, '');
  }
}

const allowedOrigins = new Set(
  [
    ...APP_URL.split(',').map((item) => normalizeOrigin(item)),
    'http://localhost:3000',
    'http://localhost:5173',
    'http://127.0.0.1:3000',
  ].filter(Boolean)
);

app.use(
  cors((req, cb) => {
    const origin = normalizeOrigin(req.headers.origin);
    if (!origin || allowedOrigins.has(origin)) {
      return cb(null, { origin: true, credentials: true });
    }
    const reqHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (reqHost && originHost === reqHost) {
        return cb(null, { origin: true, credentials: true });
      }
    } catch {
      // ignore invalid Origin header
    }
    return cb(null, { origin: false, credentials: true });
  })
);
const defaultJsonParser = express.json({ limit: '6mb' });
app.use((req, res, next) => {
  if (req.path === '/api/admin/files/upload') return next();
  return defaultJsonParser(req, res, next);
});

// ---------- Security Headers (Zero Dependency Overhead) ----------
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || '').toLowerCase();
  if (proto === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// ---------- Lightweight Per-IP Rate Limiter for Auth Routes ----------
const authAttempts = new Map();
const AUTH_WINDOW_MS = 5 * 60 * 1000;
const AUTH_MAX_ATTEMPTS = 15;

function checkAuthRateLimit(req, res, next) {
  const ip = String(req.ip || req.socket?.remoteAddress || 'unknown');
  const now = Date.now();
  const entry = authAttempts.get(ip);
  if (!entry || now - entry.windowStart > AUTH_WINDOW_MS) {
    authAttempts.set(ip, { count: 1, windowStart: now });
    return next();
  }
  entry.count += 1;
  if (entry.count > AUTH_MAX_ATTEMPTS) {
    const retrySec = Math.max(1, Math.ceil((AUTH_WINDOW_MS - (now - entry.windowStart)) / 1000));
    res.setHeader('Retry-After', String(retrySec));
    return res.status(429).json({
      error: `Too many sign-in attempts. Please wait ${retrySec} seconds and try again.`,
    });
  }
  return next();
}

// ---------- Security Helpers ----------
function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(plain), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(plain, stored) {
  if (!stored || !String(stored).includes(':')) return false;
  const [salt, expectedHex] = String(stored).split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(String(plain), salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function sha256(val) {
  return crypto.createHash('sha256').update(String(val)).digest('hex');
}

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function createBearerToken({ role, subjectId, accountCode, displayName, expiresAt }) {
  const payload = {
    role,
    id: Number(subjectId) || 0,
    accountId: String(accountCode || ''),
    fullName: String(displayName || ''),
    exp: expiresAt instanceof Date ? expiresAt.getTime() : Date.now() + SESSION_TTL_MS,
    jti: crypto.randomBytes(12).toString('base64url'),
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySignedBearerToken(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  if (!safeTimingEqualStr(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) return null;
    if (!parsed.role || !parsed.accountId) return null;
    return {
      role: String(parsed.role),
      id: Number(parsed.id) || 0,
      accountId: String(parsed.accountId),
      fullName: String(parsed.fullName || ''),
    };
  } catch {
    return null;
  }
}

function safeTimingEqualStr(a, b) {
  const ba = Buffer.from(String(a || ''));
  const bb = Buffer.from(String(b || ''));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

// ---------- Optional MariaDB/MySQL Pool ----------
const DATABASE_URL = String(process.env.DATABASE_URL || '').trim();
let dbPool = null;
let dbMode = 'offline';

const DB_HOST_ENV = String(process.env.DB_HOST || '127.0.0.1').trim();
const DB_PORT_ENV = Number(String(process.env.DB_PORT || '3306').trim()) || 3306;
const DB_USER_ENV = String(process.env.DB_USER || '').trim();
const DB_NAME_ENV = String(process.env.DB_NAME || '').trim();
const DB_PASSWORD_ENV = String(process.env.DB_PASSWORD || '');

if (DB_NAME_ENV && DB_USER_ENV) {
  dbPool = mysql.createPool({
    host: DB_HOST_ENV || '127.0.0.1',
    port: DB_PORT_ENV,
    user: DB_USER_ENV,
    password: DB_PASSWORD_ENV,
    database: DB_NAME_ENV,
    waitForConnections: true,
    connectionLimit: 10,
    connectTimeout: 8000,
    charset: 'utf8mb4',
  });
  dbMode = 'DB_* env';
} else if (DATABASE_URL && /^mysqls?:\/\//i.test(DATABASE_URL)) {
  dbPool = mysql.createPool({ uri: DATABASE_URL, connectTimeout: 8000 });
  dbMode = 'DATABASE_URL';
}

const SAFE_DB_ERROR_CODES = new Set([
  'ECONNREFUSED',
  'ENOTFOUND',
  'ETIMEDOUT',
  'EHOSTUNREACH',
  'ECONNRESET',
  'ER_ACCESS_DENIED_ERROR',
  'ER_ACCESS_DENIED_NO_PASSWORD_ERROR',
  'ER_DBACCESS_DENIED_ERROR',
  'ER_BAD_DB_ERROR',
  'ER_NOT_SUPPORTED_AUTH_MODE',
  'PROTOCOL_CONNECTION_LOST',
  'ER_NO_SUCH_TABLE',
  'ER_BAD_FIELD_ERROR',
  'ER_NO_DEFAULT_FOR_FIELD',
  'ER_DATA_TOO_LONG',
  'ER_DUP_ENTRY',
  'HANDSHAKE_NO_SSL_SUPPORT',
  'HANDSHAKE_SSL_ERROR',
]);

function getSafeDbErrorCode(err) {
  const code = String(err?.code || '').trim().toUpperCase();
  if (SAFE_DB_ERROR_CODES.has(code)) return code;
  return 'CONNECTION_FAILED';
}

let cachedEnrollmentSchema = null;
async function detectEnrollmentsSchema() {
  if (cachedEnrollmentSchema) return cachedEnrollmentSchema;
  try {
    const cols = await queryDb('SHOW COLUMNS FROM enrollments');
    const names = new Set(cols.map((c) => String(c.Field || '').toLowerCase()));
    if (names.has('request_ref') && names.has('full_name')) {
      cachedEnrollmentSchema = 'fresh';
    } else if (names.has('application_no') && names.has('student_name')) {
      cachedEnrollmentSchema = 'legacy';
    } else {
      cachedEnrollmentSchema = 'unknown';
    }
    return cachedEnrollmentSchema;
  } catch (err) {
    if (err?.code === 'ER_NO_SUCH_TABLE') return 'missing';
    return 'error';
  }
}

async function queryDb(sql, params = []) {
  if (!dbPool) throw new Error('Database not configured.');
  const [rows] = await dbPool.execute(sql, params);
  return rows;
}

// A single connection protects academic bulk state and audit as one atomic decision.
async function academicTransaction(fn) {
  if (!dbPool) throw new Error('Database not configured.');
  const connection = await dbPool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await fn(async (sql,params=[]) => (await connection.execute(sql,params))[0]);
    await connection.commit();
    return result;
  } catch (err) {
    try { await connection.rollback(); } catch {}
    throw err;
  } finally { connection.release(); }
}

// ---------- Auth Session Resolution (Server-Authoritative) ----------
async function resolveSessionFromHeader(req) {
  const auth = String(req.headers.authorization || '');
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  if (!token) return null;

  if (dbPool) {
    try {
      const rows = await queryDb(
        `SELECT subject_role, subject_id, account_code, display_name, expires_at
         FROM auth_sessions
         WHERE token_hash = ? AND expires_at > NOW()
         LIMIT 1`,
        [sha256(token)]
      );
      if (rows[0]) {
        return {
          role: rows[0].subject_role,
          id: rows[0].subject_id,
          accountId: rows[0].account_code,
          fullName: rows[0].display_name,
        };
      }
    } catch {
      // Fall through to signed HMAC verification for resilient env-admin sessions
    }
  }
  return verifySignedBearerToken(token);
}

async function createSession({ role, subjectId, accountCode, displayName, allowStatelessFallback = false }) {
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  const token = createBearerToken({ role, subjectId, accountCode, displayName, expiresAt });
  if (dbPool) {
    try {
      await queryDb(
        `INSERT INTO auth_sessions (token_hash, subject_role, subject_id, account_code, display_name, expires_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [sha256(token), role, subjectId, accountCode, displayName, expiresAt]
      );
    } catch (err) {
      if (!allowStatelessFallback) throw err;
      console.warn('auth_sessions insert skipped for env admin session:', err.message);
    }
  }
  return token;
}

// ---------- Role-Aware BNA AI System Prompt ----------
function buildServerRolePrompt({ verifiedUser, pathname, basePrompt }) {
  const cleanPath = String(pathname || '/').slice(0, 120);
  if (!verifiedUser) {
    return [
      basePrompt || 'You are BNA AI, the academic assistant for Brilliance Nexus Academy.',
      '',
      'SESSION CONTEXT (SERVER-VERIFIED):',
      '- Status: GUEST (NOT signed in).',
      '- Rules: Help with general AKUEB concepts, past papers (SSC I / Grade 9 to HSSC II), blueprints, courses, study notes, and enrollment guidance.',
      '- Do NOT claim to know any personal ID, marks, attendance, assignments, or private admin/editorial data. If the user asks about personal records, invite them to sign in at /account.',
      `- Current page: ${cleanPath}`,
    ].join('\n');
  }

  const roleGuides = {
    student:
      'Focus on clear SLO-based concept explanations, exam technique for Paper I MCQs & Paper II CRQs/ERQs, time management, quiz readiness, and study schedules tailored to this student.',
    teacher:
      'Assist with lesson planning, AKUEB-aligned MCQ creation (with 1 marked correct answer), CRQ/ERQ marking rubrics, assignment ideas, and concise class announcements.',
    editor:
      'Act as an editorial & SEO co-pilot. Help draft engaging academic blog posts, crisp headlines, 30–60 char meta titles, 120–160 char meta descriptions targeting AKUEB / AKUEB Past Papers / SSC I (Grade 9) Past Papers AKUEB, and clean source citations.',
    admin:
      'Act as an executive operations, SEO, and database assistant for Brilliance Nexus Academy. Help plan catalog updates, analyze enrollment/order workflows, draft notices, and refine site-wide SEO strategy.',
  };

  return [
    basePrompt || 'You are BNA AI, the academic assistant for Brilliance Nexus Academy.',
    '',
    'SESSION CONTEXT (SERVER-VERIFIED):',
    `- Signed-In Role: ${verifiedUser.role.toUpperCase()}`,
    `- Verified Account ID: ${verifiedUser.accountId}`,
    `- Display Name: ${verifiedUser.fullName}`,
    `- Role Guidance: ${roleGuides[verifiedUser.role] || roleGuides.student}`,
    '- Never reveal API keys, database passwords, or other users’ private records.',
    `- Current page: ${cleanPath}`,
  ].join('\n');
}

// ---------- Routes ----------
app.get('/api/health', async (_req, res) => {
  let dbConnected = false;
  let dbErrorCode = null;
  let schemaReady = false;
  let enrollmentsSchema = null;
  let enrollmentsCount = null;
  if (dbPool) {
    try {
      await queryDb('SELECT 1 AS ok');
      dbConnected = true;
      try {
        await queryDb('SELECT 1 FROM admins LIMIT 1');
        schemaReady = true;
      } catch {
        schemaReady = false;
      }
      enrollmentsSchema = await detectEnrollmentsSchema();
      if (enrollmentsSchema === 'fresh' || enrollmentsSchema === 'legacy') {
        try {
          const cntRows = await queryDb('SELECT COUNT(*) AS cnt FROM enrollments');
          enrollmentsCount = Number(cntRows[0]?.cnt || 0);
        } catch {
          enrollmentsCount = null;
        }
      }
    } catch (err) {
      dbConnected = false;
      dbErrorCode = getSafeDbErrorCode(err);
    }
  }
  res.json({
    ok: true,
    dbConfigured: Boolean(dbPool),
    dbMode,
    dbConnected,
    ...(dbPool && !dbConnected && dbErrorCode ? { dbErrorCode } : {}),
    ...(dbConnected ? { schemaReady, enrollmentsSchema, enrollmentsCount } : {}),
    adminEnvConfigured: Boolean(ADMIN_ENV_ID && ADMIN_ENV_PASSWORD),
    emailConfigured: isEmailConfigured(),
    aiConfigured: Boolean(GROQ_API_KEY),
    model: GROQ_MODEL,
  });
});

// Safe status check so the UI can display a one-time setup form if no Admin secret is set yet
app.get('/api/auth/admin-status', async (_req, res) => {
  const envManaged = Boolean(ADMIN_ENV_ID && ADMIN_ENV_PASSWORD);
  if (envManaged) {
    return res.json({ needsSetup: false, envManaged: true, dbConnected: Boolean(dbPool) });
  }
  if (!dbPool) {
    return res.json({ needsSetup: false, envManaged: false, dbConnected: false });
  }
  try {
    const existing = await queryDb('SELECT COUNT(*) AS cnt FROM admins');
    const hasAdmin = Number(existing[0]?.cnt || 0) > 0;
    return res.json({ needsSetup: !hasAdmin, envManaged: false, dbConnected: true });
  } catch {
    return res.json({ needsSetup: false, envManaged: false, dbConnected: false });
  }
});

// One-time Admin bootstrap (only active if ADMIN_PASSWORD env is unset and zero admins exist)
app.post('/api/auth/setup-admin', checkAuthRateLimit, async (req, res) => {
  if (!dbPool) {
    return res.status(503).json({ error: 'Database is not configured on the server yet.' });
  }
  if (ADMIN_ENV_PASSWORD) {
    return res.status(403).json({ error: 'Admin passcode is managed via server .env file.' });
  }
  try {
    const existing = await queryDb('SELECT COUNT(*) AS cnt FROM admins');
    if (Number(existing[0]?.cnt || 0) > 0) {
      return res.status(409).json({ error: 'Initial admin account is already configured.' });
    }
    const adminCode = String(req.body?.adminCode || 'BNA-ADMIN-01').trim();
    const fullName = String(req.body?.fullName || 'BNA Administrator').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!adminCode || adminCode.length < 4 || adminCode.length > 40) {
      return res.status(400).json({ error: 'Admin ID must be between 4 and 40 characters.' });
    }
    if (!email || !email.includes('@') || password.length < 10) {
      return res
        .status(400)
        .json({ error: 'Provide a valid email and a strong password of at least 10 characters.' });
    }
    const hash = hashPassword(password);
    await queryDb(
      `INSERT INTO admins (admin_code, full_name, email, password_hash, status) VALUES (?, ?, ?, ?, 'active')`,
      [adminCode, fullName, email, hash]
    );
    return res.json({ ok: true, adminCode });
  } catch (err) {
    console.error('setup-admin error:', err.message);
    return res.status(500).json({ error: 'Failed to create initial admin account.' });
  }
});

// Portal Sign In (Admin, Teacher, Student, Editor)
app.post('/api/auth/login', checkAuthRateLimit, async (req, res) => {
  const role = String(req.body?.role || 'student').trim().toLowerCase();
  const identifier = String(req.body?.identifier || '').trim();
  const password = String(req.body?.password || '');
  if (!identifier || !password) {
    return res.status(400).json({ error: 'Enter your ID/email and password.' });
  }

  // Env-configured Admin always takes precedence
  if (
    ADMIN_ENV_ID &&
    ADMIN_ENV_PASSWORD &&
    identifier.toLowerCase() === ADMIN_ENV_ID.toLowerCase() &&
    safeTimingEqualStr(password, ADMIN_ENV_PASSWORD)
  ) {
    const token = await createSession({
      role: 'admin',
      subjectId: 0,
      accountCode: ADMIN_ENV_ID,
      displayName: 'BNA Administrator',
      allowStatelessFallback: true,
    });
    return res.json({
      token,
      user: {
        accountId: ADMIN_ENV_ID,
        role: 'admin',
        fullName: 'BNA Administrator',
        email: 'admin@bnaacademy.com',
        scope: 'Full Academy Control',
      },
    });
  }

  if (!dbPool) {
    return res.status(503).json({
      error: 'Database is not connected yet. Configure DB_* in server .env to enable live accounts.',
    });
  }

  try {
    const clean = identifier.toLowerCase();

    // Check admins table first if attempting admin ID or email
    const admins = await queryDb(
      `SELECT id, admin_code, full_name, email, password_hash, status
       FROM admins
       WHERE LOWER(admin_code) = ? OR LOWER(email) = ?
       LIMIT 1`,
      [clean, clean]
    );
    if (admins[0] && admins[0].status === 'active' && verifyPassword(password, admins[0].password_hash)) {
      const a = admins[0];
      await queryDb('UPDATE admins SET last_login_at = NOW() WHERE id = ?', [a.id]);
      const token = await createSession({
        role: 'admin',
        subjectId: a.id,
        accountCode: a.admin_code,
        displayName: a.full_name,
      });
      return res.json({
        token,
        user: {
          accountId: a.admin_code,
          role: 'admin',
          fullName: a.full_name,
          email: a.email,
          scope: 'Full Academy Control',
        },
      });
    }

    if (role === 'editor') {
      const editors = await queryDb(
        `SELECT id, editor_code, username, full_name, email, bio, password_hash, status
         FROM editorial_creators
         WHERE LOWER(editor_code) = ? OR LOWER(username) = ? OR LOWER(email) = ?
         LIMIT 1`,
        [clean, clean, clean]
      );
      const ed = editors[0];
      if (!ed || !verifyPassword(password, ed.password_hash)) {
        return res.status(401).json({ error: 'Invalid Editorial Studio ID or password.' });
      }
      if (ed.status !== 'active') {
        return res.status(403).json({ error: 'This Editorial Studio ID has been disabled.' });
      }
      await queryDb('UPDATE editorial_creators SET last_login_at = NOW() WHERE id = ?', [ed.id]);
      const token = await createSession({
        role: 'editor',
        subjectId: ed.id,
        accountCode: ed.editor_code,
        displayName: ed.full_name,
      });
      return res.json({
        token,
        user: {
          accountId: ed.editor_code,
          role: 'editor',
          fullName: ed.full_name,
          email: ed.email || ed.username,
          scope: 'Editorial Studio',
          bio: ed.bio || '',
        },
      });
    }

    const users = await queryDb(
      `SELECT id, account_id, role, full_name, email, scope, password_hash, status
       FROM users
       WHERE role = ? AND (LOWER(account_id) = ? OR LOWER(email) = ?)
       LIMIT 1`,
      [role === 'teacher' ? 'teacher' : 'student', clean, clean]
    );
    const u = users[0];
    if (!u || !verifyPassword(password, u.password_hash)) {
      return res.status(401).json({ error: 'Invalid account ID or password.' });
    }
    if (u.status !== 'active') {
      return res.status(403).json({ error: 'This account is currently suspended.' });
    }
    await queryDb('UPDATE users SET last_login_at = NOW() WHERE id = ?', [u.id]);
    const token = await createSession({
      role: u.role,
      subjectId: u.id,
      accountCode: u.account_id,
      displayName: u.full_name,
    });
    return res.json({
      token,
      user: {
        accountId: u.account_id,
        role: u.role,
        fullName: u.full_name,
        email: u.email,
        scope: u.scope || '',
      },
    });
  } catch (err) {
    const code = getSafeDbErrorCode(err);
    console.error('login error:', code, err.message);
    if (SAFE_DB_ERROR_CODES.has(code)) {
      return res.status(503).json({
        error:
          role === 'admin'
            ? 'Database is not reachable right now. Double-check your Admin ID/password, or fix your Hostinger DB_* variables.'
            : 'Database is not reachable right now. Please try again once the site database is connected.',
      });
    }
    return res.status(500).json({ error: 'Authentication service failed.' });
  }
});

// ---------- Public Student Enrollment Submission ----------
const enrollmentSubmitAttempts = new Map();
const ENR_WINDOW_MS = 10 * 60 * 1000;
const ENR_MAX_ATTEMPTS = 12;

function checkEnrollmentRateLimit(req, res, next) {
  const ip = String(req.ip || req.socket?.remoteAddress || 'unknown');
  const now = Date.now();
  const entry = enrollmentSubmitAttempts.get(ip);
  if (!entry || now - entry.windowStart > ENR_WINDOW_MS) {
    enrollmentSubmitAttempts.set(ip, { count: 1, windowStart: now });
    return next();
  }
  entry.count += 1;
  if (entry.count > ENR_MAX_ATTEMPTS) {
    const retrySec = Math.max(1, Math.ceil((ENR_WINDOW_MS - (now - entry.windowStart)) / 1000));
    res.setHeader('Retry-After', String(retrySec));
    return res.status(429).json({
      error: `Too many enrollment submissions from this network. Please wait ${retrySec} seconds and try again.`,
    });
  }
  return next();
}

function parseValidatedDataUrl(dataUrl, { allowPdf = false, maxBytes = 3 * 1024 * 1024 } = {}) {
  const raw = String(dataUrl || '').trim();
  if (!raw) return null;
  const match = raw.match(/^data:([a-z0-9/+.-]+);base64,([a-z0-9+/=\s]+)$/i);
  if (!match) return { error: 'Invalid uploaded file format.' };
  const rawMime = match[1].toLowerCase();
  const base64Body = match[2].replace(/\s+/g, '');
  const allowedMimes = {
    'image/jpeg': { ext: 'jpg', mime: 'image/jpeg' },
    'image/jpg': { ext: 'jpg', mime: 'image/jpeg' },
    'image/png': { ext: 'png', mime: 'image/png' },
    'image/webp': { ext: 'webp', mime: 'image/webp' },
    ...(allowPdf ? { 'application/pdf': { ext: 'pdf', mime: 'application/pdf' } } : {}),
  };
  const typeInfo = allowedMimes[rawMime];
  if (!typeInfo) {
    return {
      error: allowPdf
        ? 'Only JPG, PNG, WebP images or PDF files are allowed.'
        : 'Only JPG, PNG, or WebP images are allowed.',
    };
  }
  const approxBytes = Math.floor((base64Body.length * 3) / 4);
  if (approxBytes > maxBytes + 1024) {
    return { error: `File is too large. Maximum allowed size is ${Math.round(maxBytes / (1024 * 1024))} MB.` };
  }
  const buffer = Buffer.from(base64Body, 'base64');
  if (!buffer.length || buffer.length > maxBytes) {
    return { error: `File is too large. Maximum allowed size is ${Math.round(maxBytes / (1024 * 1024))} MB.` };
  }
  if (!verifyMagicBytes(buffer, typeInfo.ext)) {
    return { error: 'Uploaded file content does not match its declared format.' };
  }
  return { buffer, ext: typeInfo.ext, mime: typeInfo.mime };
}

function normalizePhoneMatchKey(raw) {
  const digits = String(raw || '').replace(/\D+/g, '');
  return digits.length >= 7 ? digits.slice(-10) : '';
}

function makeAttachmentStorageSlug(prefix, refValue, ext) {
  const refSlug = String(refValue || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  const base = `${prefix}-${refSlug || 'item'}`.slice(0, 120);
  return `${base}.${ext}`;
}

async function saveProtectedAttachmentFromDataUrl({
  prefix,
  refValue,
  category,
  dataUrl,
  originalName,
  allowPdf = false,
  maxBytes = 3 * 1024 * 1024,
  uploadedByCode = 'public-form',
}) {
  const parsed = parseValidatedDataUrl(dataUrl, { allowPdf, maxBytes });
  if (!parsed) return { saved: false, url: '', key: '', error: '' };
  if (parsed.error) return { saved: false, url: '', key: '', error: parsed.error };
  const storageKey = makeAttachmentStorageSlug(prefix, refValue, parsed.ext);
  if (!SAFE_FILE_SLUG_RE.test(storageKey)) {
    return { saved: false, url: '', key: '', error: 'Could not generate safe file key.' };
  }
  const safeOriginalName = String(originalName || storageKey)
    .replace(/[^\w.\-\s()]/g, '')
    .trim()
    .slice(0, 200) || storageKey;
  await saveFileToDbStore(queryDb, {
    storageKey,
    scope: 'protected',
    category,
    originalName: safeOriginalName,
    mimeType: parsed.mime,
    buffer: parsed.buffer,
    uploadedByCode,
  });
  return {
    saved: true,
    key: storageKey,
    url: `/api/admin/files/${storageKey}`,
    mimeType: parsed.mime,
    originalName: safeOriginalName,
    error: '',
  };
}

app.post('/api/enrollments', checkEnrollmentRateLimit, createEnrollmentSubmissionHandler({
  hasDb: () => Boolean(dbPool), queryDb, detectEnrollmentsSchema, saveProtectedAttachmentFromDataUrl,
  sendEnrollmentReceivedEmail, normalizeOrigin, appUrl: APP_URL, resetSchemaCache: () => { cachedEnrollmentSchema = null; },
  getSafeDbErrorCode, safeDbErrorCodes: SAFE_DB_ERROR_CODES,
}));

// ---------- Admin-Only Route Guard ----------
async function requireAdmin(req, res, next) {
  const verifiedUser = await resolveSessionFromHeader(req);
  if (!verifiedUser) {
    return res.status(401).json({ error: 'Please sign in as Administrator.' });
  }
  if (verifiedUser.role !== 'admin') {
    return res.status(403).json({ error: 'Administrator access required.' });
  }
  req.adminUser = verifiedUser;
  return next();
}

async function requireAdminOrEditor(req, res, next) {
  const verifiedUser = await resolveSessionFromHeader(req);
  if (!verifiedUser) {
    return res.status(401).json({ error: 'Please sign in first.' });
  }
  if (verifiedUser.role !== 'admin' && verifiedUser.role !== 'editor') {
    return res.status(403).json({ error: 'Administrator or Editorial Studio access required.' });
  }
  req.portalUser = verifiedUser;
  return next();
}

function getRequestSiteOrigin(req) {
  const configured = normalizeOrigin(APP_URL);
  if (configured) return configured;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  return host ? `${proto}://${host}` : '';
}

function makeSlug(input) {
  return String(input || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 180);
}

// Helper: safely query a table while recording missing/failing table names for Admin diagnostics
async function safeAdminQuery(sql, params, warnings, label) {
  try {
    return await queryDb(sql, params);
  } catch (err) {
    warnings.push(`${label}: ${getSafeDbErrorCode(err) !== 'CONNECTION_FAILED' ? getSafeDbErrorCode(err) : err?.code || 'ERR'}`);
    return [];
  }
}

async function fetchOrdersWithItems(warnings = []) {
  const orderRows = await safeAdminQuery(
    'SELECT * FROM orders ORDER BY created_at DESC LIMIT 200',
    [],
    warnings,
    'orders'
  );
  if (orderRows.length === 0) return [];
  const itemRows = await safeAdminQuery(
    'SELECT * FROM order_items ORDER BY id ASC LIMIT 2000',
    [],
    warnings,
    'order_items'
  );
  const byOrder = new Map();
  for (const it of itemRows) {
    const key = Number(it.order_id);
    if (!byOrder.has(key)) byOrder.set(key, []);
    byOrder.get(key).push(it);
  }
  return orderRows.map((o) => mapOrderRow(o, byOrder.get(Number(o.id)) || []));
}

async function fetchCatalogFromDb(includeHidden = true) {
  const where = includeHidden ? '' : "WHERE status <> 'hidden'";
  const [ppRows, resRows, bpRows] = await Promise.all([
    queryDb(`SELECT * FROM past_papers ${where} ORDER BY sort_order ASC, year DESC, id DESC`),
    queryDb(`SELECT * FROM resources ${where} ORDER BY sort_order ASC, featured DESC, id DESC`),
    queryDb(`SELECT * FROM blueprints ${where} ORDER BY sort_order ASC, featured DESC, id DESC`),
  ]);
  return {
    pastPapers: ppRows.map(mapPastPaperRow),
    resources: resRows.map(mapResourceRow),
    blueprints: bpRows.map(mapBlueprintRow),
  };
}

// ---------- Admin Portal Live MySQL Routes ----------
app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
  res.set('Cache-Control', 'private, no-store');
  if (!dbPool) {
    return res.status(503).json({ error: 'Database is not connected on the server yet.' });
  }
  try {
    await queryDb('SELECT 1 AS ok');
  } catch (err) {
    const code = getSafeDbErrorCode(err);
    console.error('admin overview db check failed:', code, err.message);
    return res.status(503).json({
      error: `Database connection failed (${code}). Check DB_HOST, DB_NAME, DB_USER, and DB_PASSWORD in Hostinger Environment Variables.`,
      dbErrorCode: code,
    });
  }
  const warnings = [];
  try {
    const [
      enrollments,
      users,
      classes,
      classStudents,
      orders,
      quizzes,
      quizAttempts,
      ppRows,
      resRows,
      bpRows,
      blogCreators,
      blogPostRows,
      settingsRows,
      seoRoutes,
      protectedAttachments,
    ] = await Promise.all([
      safeAdminQuery('SELECT * FROM enrollments ORDER BY created_at DESC LIMIT 300', [], warnings, 'enrollments'),
      safeAdminQuery(
        'SELECT id, account_id, role, full_name, email, whatsapp, grade, department, scope, status, last_login_at, created_at FROM users ORDER BY created_at DESC LIMIT 500',
        [],
        warnings,
        'users'
      ),
      safeAdminQuery('SELECT * FROM bna_classes ORDER BY created_at DESC LIMIT 200', [], warnings, 'bna_classes'),
      safeAdminQuery(
        'SELECT class_code, student_account_id, enrolled_at FROM bna_class_students',
        [],
        warnings,
        'bna_class_students'
      ),
      fetchOrdersWithItems(warnings),
      safeAdminQuery('SELECT * FROM portal_quizzes ORDER BY created_at DESC LIMIT 200', [], warnings, 'portal_quizzes'),
      safeAdminQuery(
        'SELECT * FROM portal_quiz_attempts ORDER BY submitted_at DESC LIMIT 300',
        [],
        warnings,
        'portal_quiz_attempts'
      ),
      safeAdminQuery(
        'SELECT * FROM past_papers ORDER BY sort_order ASC, year DESC, id DESC',
        [],
        warnings,
        'past_papers'
      ),
      safeAdminQuery(
        'SELECT * FROM resources ORDER BY sort_order ASC, featured DESC, id DESC',
        [],
        warnings,
        'resources'
      ),
      safeAdminQuery(
        'SELECT * FROM blueprints ORDER BY sort_order ASC, featured DESC, id DESC',
        [],
        warnings,
        'blueprints'
      ),
      safeAdminQuery(
        'SELECT id, editor_code, username, full_name, email, bio, status, last_login_at, created_at FROM editorial_creators ORDER BY created_at DESC',
        [],
        warnings,
        'editorial_creators'
      ),
      safeAdminQuery(
        'SELECT * FROM blog_posts ORDER BY created_at DESC LIMIT 300',
        [],
        warnings,
        'blog_posts'
      ),
      safeAdminQuery('SELECT setting_key, setting_value FROM site_settings', [], warnings, 'site_settings'),
      safeAdminQuery('SELECT * FROM site_seo_routes ORDER BY route_path ASC', [], warnings, 'site_seo_routes'),
      safeAdminQuery(
        "SELECT storage_key, category, original_name, mime_type FROM bna_file_store WHERE scope = 'protected' AND category IN ('enrollment-photo', 'order-photo', 'order-slip') ORDER BY id DESC LIMIT 1000",
        [],
        warnings,
        'protected_attachments'
      ),
    ]);

    const siteSettings = {};
    for (const r of settingsRows) {
      siteSettings[r.setting_key] = r.setting_value;
    }

    // Build lookup maps for protected student photos & order payment slips (zero ALTER TABLE needed)
    const enrollmentPhotoByRefSlug = new Map();
    const orderPhotoByRefSlug = new Map();
    const orderSlipByRefSlug = new Map();
    for (const fileRow of protectedAttachments || []) {
      const key = String(fileRow.storage_key || '').trim().toLowerCase();
      if (!SAFE_FILE_SLUG_RE.test(key)) continue;
      const url = `/api/admin/files/${key}`;
      const match = key.match(/^(enr-photo|ord-photo|ord-slip)-(.+)\.(jpg|png|webp|pdf)$/);
      if (!match) continue;
      const [, prefix, slug] = match;
      const info = {
        url,
        originalName: fileRow.original_name || key,
        mimeType: fileRow.mime_type || '',
      };
      if (prefix === 'enr-photo' && !enrollmentPhotoByRefSlug.has(slug)) {
        enrollmentPhotoByRefSlug.set(slug, info);
      } else if (prefix === 'ord-photo' && !orderPhotoByRefSlug.has(slug)) {
        orderPhotoByRefSlug.set(slug, info);
      } else if (prefix === 'ord-slip' && !orderSlipByRefSlug.has(slug)) {
        orderSlipByRefSlug.set(slug, info);
      }
    }

    const toRefSlug = (val) =>
      String(val || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/-{2,}/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80);

    const normalizedEnrollments = enrollments.map(normalizeEnrollmentRow).filter(Boolean).map((enr) => {
      if (enr.student_photo_url) return enr;
      const slug = toRefSlug(enr.request_ref);
      const found = enrollmentPhotoByRefSlug.get(slug);
      if (found) {
        return {
          ...enr,
          student_photo_url: found.url,
          student_photo_name: found.originalName || enr.student_photo_name,
        };
      }
      return enr;
    });

    // Cross-index enrollment photos so orders placed by existing students automatically show their photo
    const photoByPhone = new Map();
    const photoByName = new Map();
    for (const enr of normalizedEnrollments) {
      if (!enr.student_photo_url) continue;
      const pKey = normalizePhoneMatchKey(enr.whatsapp);
      if (pKey && !photoByPhone.has(pKey)) photoByPhone.set(pKey, enr.student_photo_url);
      const nKey = String(enr.full_name || '').trim().toLowerCase();
      if (nKey && !photoByName.has(nKey)) photoByName.set(nKey, enr.student_photo_url);
    }

    const enrichedOrders = orders.map((ord) => {
      const slug = toRefSlug(ord.order_id || ord.order_no);
      const directPhoto = orderPhotoByRefSlug.get(slug);
      const slipInfo = orderSlipByRefSlug.get(slug);
      const matchedPhotoUrl =
        directPhoto?.url ||
        photoByPhone.get(normalizePhoneMatchKey(ord.whatsapp)) ||
        photoByName.get(String(ord.student_name || '').trim().toLowerCase()) ||
        '';
      return {
        ...ord,
        student_photo_url: matchedPhotoUrl,
        payment_slip_url: slipInfo?.url || '',
        payment_slip_name: slipInfo?.originalName || '',
        payment_slip_mime: slipInfo?.mimeType || '',
      };
    });

    return res.json({
      live: true,
      emailConfigured: isEmailConfigured(),
      warnings,
      enrollments: normalizedEnrollments,
      orders: enrichedOrders,
      users,
      classes,
      classStudents,
      quizzes,
      quizAttempts,
      pastPapers: ppRows.map(mapPastPaperRow),
      resources: resRows.map(mapResourceRow),
      blueprints: bpRows.map(mapBlueprintRow),
      blogCreators,
      blogPosts: blogPostRows.map(mapBlogPostRow),
      siteSettings,
      seoRoutes,
    });
  } catch (err) {
    console.error('admin overview error:', err.message);
    return res.status(500).json({ error: 'Failed to load database overview.' });
  }
});

// Create a Teacher account in MySQL (password hashed with scrypt)
app.post('/api/admin/teachers', requireAdmin, async (req, res) => {
  if (!dbPool) {
    return res.status(503).json({ error: 'Database is not connected on the server yet.' });
  }
  const fullName = String(req.body?.fullName || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const department = String(req.body?.department || 'Faculty').trim();
  const whatsapp = String(req.body?.whatsapp || '').trim();
  const accountId = String(
    req.body?.teacherId || `BNA-TCH-${Math.floor(100 + Math.random() * 900)}`
  )
    .trim()
    .toUpperCase();

  if (!fullName || !email || !email.includes('@') || password.length < 6) {
    return res
      .status(400)
      .json({ error: 'Provide teacher name, valid email, and a password (min 6 characters).' });
  }

  try {
    const hash = hashPassword(password);
    await queryDb(
      `INSERT INTO users (account_id, role, full_name, email, whatsapp, password_hash, department, scope, status)
       VALUES (?, 'teacher', ?, ?, ?, ?, ?, ?, 'active')`,
      [accountId, fullName, email, whatsapp, hash, department, department]
    );
    return res.status(201).json({ ok: true, accountId, fullName, email, department });
  } catch (err) {
    if (err?.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'A user with that Teacher ID or email already exists.' });
    }
    console.error('create teacher error:', err.message);
    return res.status(500).json({ error: 'Failed to save teacher account in database.' });
  }
});

// Approve enrollment OR create a Student account in MySQL & optionally assign a class
app.post('/api/admin/enrollments/:id/approve', requireAdmin, async (req, res) => {
  if (!dbPool) {
    return res.status(503).json({ error: 'Database is not connected on the server yet.' });
  }
  const enrollmentId = Number(req.params.id);
  if (!Number.isInteger(enrollmentId) || enrollmentId <= 0) {
    return res.status(400).json({ error: 'Invalid enrollment ID.' });
  }
  const bnaId = String(req.body?.bnaId || `BNA-26-${Math.floor(1000 + Math.random() * 9000)}`)
    .trim()
    .toUpperCase();
  const password = String(req.body?.password || '').trim();
  const classCode = req.body?.classCode ? String(req.body.classCode).trim().toUpperCase() : null;

  if (password.length < 6) {
    return res.status(400).json({ error: 'Provide a student password (min 6 characters).' });
  }

  try {
    const rows = await queryDb('SELECT * FROM enrollments WHERE id = ? LIMIT 1', [enrollmentId]);
    const enr = normalizeEnrollmentRow(rows[0]);
    if (!enr) return res.status(404).json({ error: 'Enrollment request not found.' });

    const hash = hashPassword(password);
    const scope = `${enr.grade} · ${enr.program}`;

    await queryDb(
      `INSERT INTO users (account_id, role, full_name, email, whatsapp, password_hash, grade, scope, status)
       VALUES (?, 'student', ?, ?, ?, ?, ?, ?, 'active')
       ON DUPLICATE KEY UPDATE
         full_name = VALUES(full_name),
         password_hash = VALUES(password_hash),
         grade = VALUES(grade),
         scope = VALUES(scope),
         status = 'active'`,
      [bnaId, enr.full_name, enr.email.toLowerCase(), enr.whatsapp || '', hash, enr.grade, scope]
    );

    if (classCode) {
      await queryDb(
        `INSERT IGNORE INTO bna_class_students (class_code, student_account_id) VALUES (?, ?)`,
        [classCode, bnaId]
      );
    }

    const loginUrl = `${getRequestSiteOrigin(req)}/account`;
    const mailRes = await sendEnrollmentInvitationEmail({
      to: enr.email,
      fullName: enr.full_name,
      bnaId,
      password,
      grade: enr.grade,
      program: enr.program,
      classCode,
      loginUrl,
    });

    const schema = await detectEnrollmentsSchema();
    if (schema === 'legacy') {
      await queryDb(
        mailRes.sent
          ? `UPDATE enrollments
             SET status = 'approved', bna_id = ?, approved_at = NOW(), welcome_email_status = 'sent', welcome_email_sent_at = NOW()
             WHERE id = ?`
          : `UPDATE enrollments
             SET status = 'approved', bna_id = ?, approved_at = NOW()
             WHERE id = ?`,
        [bnaId, enrollmentId]
      );
    } else {
      await queryDb(
        mailRes.sent
          ? `UPDATE enrollments
             SET status = 'approved', assigned_bna_id = ?, assigned_class_code = ?, emailed_at = NOW()
             WHERE id = ?`
          : `UPDATE enrollments
             SET status = 'approved', assigned_bna_id = ?, assigned_class_code = ?
             WHERE id = ?`,
        [bnaId, classCode, enrollmentId]
      );
    }

    return res.json({
      ok: true,
      bnaId,
      classCode,
      emailed: Boolean(mailRes.sent),
      emailReason: mailRes.sent ? null : mailRes.reason || null,
      studentEmail: enr.email,
      studentName: enr.full_name,
    });
  } catch (err) {
    console.error('approve enrollment error:', err.message);
    return res.status(500).json({ error: 'Failed to approve enrollment in database.' });
  }
});

// Create a Class and assign it to a Teacher in MySQL
app.post('/api/admin/classes', requireAdmin, async (req, res) => {
  if (!dbPool) {
    return res.status(503).json({ error: 'Database is not connected on the server yet.' });
  }
  const title = String(req.body?.title || '').trim();
  const grade = String(req.body?.grade || '').trim();
  const subject = String(req.body?.subject || '').trim();
  const teacherAccountId = String(req.body?.teacherAccountId || '').trim().toUpperCase();
  const scheduleText = String(req.body?.scheduleText || '').trim();
  const roomNote = String(req.body?.roomNote || '').trim();
  const classCode = String(req.body?.classCode || `CLS-${Date.now().toString().slice(-5)}`)
    .trim()
    .toUpperCase();

  if (!title || !grade || !subject || !teacherAccountId) {
    return res.status(400).json({
      error: 'Provide class title, grade, subject, and assigned Teacher ID.',
    });
  }

  try {
    await queryDb(
      `INSERT INTO bna_classes (class_code, title, grade, subject, teacher_account_id, schedule_text, room_note, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
      [classCode, title, grade, subject, teacherAccountId, scheduleText, roomNote]
    );
    return res.status(201).json({ ok: true, classCode });
  } catch (err) {
    if (err?.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'A class with that Class Code already exists.' });
    }
    console.error('create class error:', err.message);
    return res.status(500).json({ error: 'Failed to create class in database.' });
  }
});

// Assign a Student to a Class in MySQL
app.post('/api/admin/classes/:classCode/students', requireAdmin, async (req, res) => {
  if (!dbPool) {
    return res.status(503).json({ error: 'Database is not connected on the server yet.' });
  }
  const classCode = String(req.params.classCode || '').trim().toUpperCase();
  const studentAccountId = String(req.body?.studentAccountId || '').trim().toUpperCase();
  if (!classCode || !studentAccountId) {
    return res.status(400).json({ error: 'Class code and Student ID are required.' });
  }
  try {
    await queryDb(
      `INSERT IGNORE INTO bna_class_students (class_code, student_account_id) VALUES (?, ?)`,
      [classCode, studentAccountId]
    );
    return res.json({ ok: true, classCode, studentAccountId });
  } catch (err) {
    console.error('assign student error:', err.message);
    return res.status(500).json({ error: 'Failed to assign student to class.' });
  }
});

// Remove a Student from a Class in MySQL
app.delete('/api/admin/classes/:classCode/students/:studentId', requireAdmin, async (req, res) => {
  if (!dbPool) {
    return res.status(503).json({ error: 'Database is not connected on the server yet.' });
  }
  const classCode = String(req.params.classCode || '').trim().toUpperCase();
  const studentId = String(req.params.studentId || '').trim().toUpperCase();
  try {
    await queryDb(
      `DELETE FROM bna_class_students WHERE class_code = ? AND student_account_id = ?`,
      [classCode, studentId]
    );
    return res.json({ ok: true });
  } catch (err) {
    console.error('remove student error:', err.message);
    return res.status(500).json({ error: 'Failed to remove student from class.' });
  }
});

// ---------- Server-Side File Store (SEO-Friendly Public Links + Protected Admin Downloads) ----------
function sendStoredBufferWithRange(req, res, meta, data, { isPublic = true } = {}) {
  const safeName = String(meta.storage_key || 'document.pdf').replace(/[^a-z0-9._-]/gi, '-');
  const total = data.length;
  res.setHeader('Content-Type', meta.mime_type || 'application/octet-stream');
  res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Accept-Ranges', 'bytes');
  if (isPublic) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-Robots-Tag', 'index, follow');
  } else {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  }
  const range = req.headers.range;
  if (range && total > 0) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (match) {
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
      if (Number.isInteger(start) && Number.isInteger(end) && start >= 0 && end >= start && start < total) {
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
        res.setHeader('Content-Length', String(end - start + 1));
        return res.end(data.subarray(start, end + 1));
      }
      return res.status(416).set('Content-Range', `bytes */${total}`).end();
    }
  }
  res.setHeader('Content-Length', String(total));
  return res.end(data);
}

const uploadJsonParser = express.json({ limit: '58mb' });
const uploadRawParser = express.raw({ type: 'application/octet-stream', limit: '42mb' });

app.post(
  '/api/admin/files/upload',
  requireAdmin,
  (req, res, next) => {
    const ct = String(req.headers['content-type'] || '').toLowerCase();
    if (ct.includes('application/octet-stream')) {
      return uploadRawParser(req, res, next);
    }
    return uploadJsonParser(req, res, next);
  },
  async (req, res) => {
    if (!dbPool) {
      return res.status(503).json({ error: 'Database is not connected on the server yet.' });
    }
    try {
      const isRaw = Buffer.isBuffer(req.body);
      let slugBase = '';
      let category = 'catalog';
      let scope = 'public';
      let fileName = '';
      let mimeType = '';
      let buffer = null;

      if (isRaw) {
        const decodeHeader = (val) => {
          try {
            return decodeURIComponent(String(val || ''));
          } catch {
            return String(val || '');
          }
        };
        slugBase = decodeHeader(req.headers['x-bna-slug']);
        category = decodeHeader(req.headers['x-bna-category']) || 'catalog';
        scope = decodeHeader(req.headers['x-bna-scope']) || 'public';
        fileName = decodeHeader(req.headers['x-bna-filename']);
        mimeType = decodeHeader(req.headers['x-bna-mimetype']);
        buffer = req.body;
      } else {
        const body = req.body || {};
        slugBase = body.slugBase;
        category = body.category || 'catalog';
        scope = body.scope || 'public';
        fileName = body.fileName;
        mimeType = body.mimeType;
        if (!body.dataBase64 || typeof body.dataBase64 !== 'string') {
          return res.status(400).json({ error: 'Missing file content.' });
        }
        const cleanedBase64 = body.dataBase64.replace(/^data:[^;]+;base64,/, '');
        buffer = Buffer.from(cleanedBase64, 'base64');
      }

      const typeInfo = resolveAllowedType(mimeType, fileName);
      if (!typeInfo) {
        return res.status(400).json({
          error: 'Unsupported file type. Allowed: PDF, MP3/WAV/OGG/M4A/AAC audio, or PNG/JPG/WEBP image.',
        });
      }
      if (!buffer || !buffer.length || buffer.length > MAX_UPLOAD_BYTES) {
        return res.status(400).json({
          error: `File must be between 1 byte and ${Math.round(MAX_UPLOAD_BYTES / (1024 * 1024))} MB.`,
        });
      }
      if (!verifyMagicBytes(buffer, typeInfo.ext)) {
        return res.status(400).json({
          error: `File content does not look like a valid .${typeInfo.ext.toUpperCase()} file. Try re-exporting it as standard MP3 (128 kbps) or uploading as M4A/WAV.`,
        });
      }

      // If an MP3-named file is actually an M4A/RIFF container, preserve a playable MIME header
      let storedMime = typeInfo.mime;
      if (typeInfo.ext === 'mp3' && buffer.length >= 8 && buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
        storedMime = 'audio/mp4';
      } else if (typeInfo.ext === 'mp3' && buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF') {
        storedMime = 'audio/wav';
      }

      const safeScope = scope === 'protected' ? 'protected' : 'public';
      const storageKey = await pickUniqueStorageKey(queryDb, slugBase || fileName || 'bna-document', typeInfo.ext);
      const saved = await saveFileToDbStore(queryDb, {
        storageKey,
        scope: safeScope,
        category,
        originalName: fileName || storageKey,
        mimeType: storedMime,
        buffer,
        uploadedByCode: req.user?.accountId || 'admin',
      });
      const publicUrl = safeScope === 'public' ? `/files/${storageKey}` : `/api/admin/files/${storageKey}`;
      return res.json({
        ok: true,
        key: storageKey,
        url: publicUrl,
        fileName: storageKey,
        mimeType: storedMime,
        sizeBytes: saved.sizeBytes,
        scope: safeScope,
      });
    } catch (err) {
      console.error('admin file upload error:', err.message);
      return res.status(500).json({ error: 'Failed to store uploaded file in database.' });
    }
  }
);

app.get('/api/admin/files/:slug', requireAdmin, async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'Database is not connected.' });
  const slug = String(req.params.slug || '').trim().toLowerCase();
  if (!SAFE_FILE_SLUG_RE.test(slug)) {
    return res.status(400).json({ error: 'Invalid file identifier.' });
  }
  try {
    const found = await readFileFromDbStore(queryDb, slug, { publicOnly: false });
    if (!found) return res.status(404).json({ error: 'File not found.' });
    return sendStoredBufferWithRange(req, res, found.meta, found.data, {
      isPublic: found.meta.scope === 'public',
    });
  } catch (err) {
    console.error('admin file read error:', err.message);
    return res.status(500).json({ error: 'Failed to read stored file.' });
  }
});

app.get('/files/:slug', async (req, res) => {
  if (!dbPool) return res.status(503).send('Database is temporarily unavailable.');
  const slug = String(req.params.slug || '').trim().toLowerCase();
  if (!SAFE_FILE_SLUG_RE.test(slug)) {
    return res.status(404).send('Document not found.');
  }
  try {
    const found = await readFileFromDbStore(queryDb, slug, { publicOnly: true });
    if (!found) return res.status(404).send('Document not found.');
    return sendStoredBufferWithRange(req, res, found.meta, found.data, { isPublic: true });
  } catch (err) {
    console.error('public file serve error:', err.message);
    return res.status(500).send('Unable to load document.');
  }
});

// ---------- Public & Admin Catalog Routes (Past Papers, Resources, Blueprints) ----------
app.get('/api/catalog', async (_req, res) => {
  if (!dbPool) {
    return res.status(503).json({ error: 'Database is not connected on the server yet.' });
  }
  try {
    const data = await fetchCatalogFromDb(false);
    return res.json(data);
  } catch (err) {
    console.error('catalog fetch error:', err.message);
    return res.status(500).json({ error: 'Failed to load catalog from database.' });
  }
});

app.post('/api/admin/catalog/past-papers', requireAdmin, async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'Database is not connected on the server yet.' });
  const p = req.body || {};
  const paperCategory = p.paperCategory === 'model' ? 'model' : 'yearly';
  const grade = String(p.grade || 'SSC I').trim().slice(0, 40);
  const subject = String(p.subject || '').trim().slice(0, 100);
  const year = Math.min(2100, Math.max(1990, Number(p.year) || new Date().getFullYear()));
  if (!subject) return res.status(400).json({ error: 'Subject is required.' });
  const prefix = paperCategory === 'model' ? 'mp' : 'pp';
  const externalId = String(
    p.id ||
      `${prefix}-${grade.toLowerCase().replace(/\s+/g, '')}-${subject
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '')}-${year}-${Date.now().toString(36)}`
  ).slice(0, 100);
  const status = normalizeCatalogStatusForDb(p.status);
  try {
    await queryDb(
      `INSERT INTO past_papers
         (external_id, paper_category, board, grade, subject, year, paper_type, paper_label, session_label,
          question_count, pages, file_key, file_name, file_url, audio_key, audio_name, audio_url, status, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         paper_category = VALUES(paper_category),
         board = VALUES(board),
         grade = VALUES(grade),
         subject = VALUES(subject),
         year = VALUES(year),
         paper_type = VALUES(paper_type),
         paper_label = VALUES(paper_label),
         session_label = VALUES(session_label),
         question_count = VALUES(question_count),
         pages = VALUES(pages),
         file_key = VALUES(file_key),
         file_name = VALUES(file_name),
         file_url = VALUES(file_url),
         audio_key = VALUES(audio_key),
         audio_name = VALUES(audio_name),
         audio_url = VALUES(audio_url),
         status = VALUES(status),
         sort_order = VALUES(sort_order)`,
      [
        externalId,
        paperCategory,
        String(p.board || 'AKUEB').slice(0, 60),
        grade,
        subject,
        year,
        String(p.paperType || 'Paper I').slice(0, 30),
        String(p.paperLabel || 'Unsolved Paper').slice(0, 100),
        String(p.sessionLabel || '').slice(0, 80),
        Math.max(0, Number(p.questionCount) || 0),
        Math.max(0, Number(p.pages) || 0),
        p.fileKey ? String(p.fileKey).slice(0, 190) : null,
        String(p.fileName || '').slice(0, 255),
        String(p.fileUrl || '').slice(0, 500),
        p.audioKey ? String(p.audioKey).slice(0, 190) : null,
        String(p.audioName || '').slice(0, 255),
        String(p.audioUrl || '').slice(0, 500),
        status,
        Number(p.sortOrder) || 0,
      ]
    );
    const saved = await queryDb('SELECT * FROM past_papers WHERE external_id = ? LIMIT 1', [externalId]);
    return res.json({ ok: true, item: saved[0] ? mapPastPaperRow(saved[0]) : { ...p, id: externalId } });
  } catch (err) {
    console.error('save past paper error:', err.message);
    return res.status(500).json({ error: 'Failed to save past paper in database.' });
  }
});

app.delete('/api/admin/catalog/past-papers/:id', requireAdmin, async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'Database is not connected on the server yet.' });
  const targetId = String(req.params.id || '').trim();
  try {
    await queryDb('DELETE FROM past_papers WHERE external_id = ? OR id = ?', [targetId, Number(targetId) || -1]);
    return res.json({ ok: true });
  } catch (err) {
    console.error('delete past paper error:', err.message);
    return res.status(500).json({ error: 'Failed to delete past paper.' });
  }
});

app.post('/api/admin/catalog/resources', requireAdmin, async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'Database is not connected on the server yet.' });
  const r = req.body || {};
  const title = String(r.title || '').trim().slice(0, 190);
  if (!title) return res.status(400).json({ error: 'Resource title is required.' });
  const externalId = String(
    r.id || `res-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`
  ).slice(0, 100);
  const status = normalizeCatalogStatusForDb(r.status);
  try {
    await queryDb(
      `INSERT INTO resources
         (external_id, grade, subject, category, title, description, icon, category_icon, category_class,
          pages, price, rating, views, popularity, ribbon, preview_key, preview_url, file_key, file_url,
          status, featured, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         grade = VALUES(grade),
         subject = VALUES(subject),
         category = VALUES(category),
         title = VALUES(title),
         description = VALUES(description),
         icon = VALUES(icon),
         category_icon = VALUES(category_icon),
         category_class = VALUES(category_class),
         pages = VALUES(pages),
         price = VALUES(price),
         rating = VALUES(rating),
         views = VALUES(views),
         popularity = VALUES(popularity),
         ribbon = VALUES(ribbon),
         preview_key = VALUES(preview_key),
         preview_url = VALUES(preview_url),
         file_key = VALUES(file_key),
         file_url = VALUES(file_url),
         status = VALUES(status),
         featured = VALUES(featured),
         sort_order = VALUES(sort_order)`,
      [
        externalId,
        String(r.grade || 'SSC I').slice(0, 60),
        String(r.subject || '').slice(0, 100),
        String(r.category || 'Study Notes').slice(0, 100),
        title,
        String(r.description || ''),
        String(r.icon || 'fa-book').slice(0, 80),
        String(r.categoryIcon || 'fa-book-open').slice(0, 80),
        String(r.categoryClass || '').slice(0, 80),
        Math.max(0, Number(r.pages) || 0),
        Math.max(0, Number(r.price) || 0),
        Math.min(5, Math.max(0, Number(r.rating) || 4.8)),
        Math.max(0, Number(r.views) || 0),
        Math.max(0, Number(r.popularity) || 50),
        String(r.ribbon || '').slice(0, 60),
        r.previewKey ? String(r.previewKey).slice(0, 190) : null,
        String(r.previewUrl || '').slice(0, 500),
        r.fileKey ? String(r.fileKey).slice(0, 190) : null,
        String(r.fileUrl || '').slice(0, 500),
        status,
        r.featured ? 1 : 0,
        Number(r.sortOrder) || 0,
      ]
    );
    const saved = await queryDb('SELECT * FROM resources WHERE external_id = ? LIMIT 1', [externalId]);
    return res.json({ ok: true, item: saved[0] ? mapResourceRow(saved[0]) : { ...r, id: externalId } });
  } catch (err) {
    console.error('save resource error:', err.message);
    return res.status(500).json({ error: 'Failed to save resource in database.' });
  }
});

app.delete('/api/admin/catalog/resources/:id', requireAdmin, async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'Database is not connected on the server yet.' });
  const targetId = String(req.params.id || '').trim();
  try {
    await queryDb('DELETE FROM resources WHERE external_id = ? OR id = ?', [targetId, Number(targetId) || -1]);
    return res.json({ ok: true });
  } catch (err) {
    console.error('delete resource error:', err.message);
    return res.status(500).json({ error: 'Failed to delete resource.' });
  }
});

app.post('/api/admin/catalog/blueprints', requireAdmin, async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'Database is not connected on the server yet.' });
  const b = req.body || {};
  const title = String(b.title || '').trim().slice(0, 190);
  if (!title) return res.status(400).json({ error: 'Blueprint title is required.' });
  const externalId = String(
    b.id || `bp-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`
  ).slice(0, 100);
  const status = normalizeCatalogStatusForDb(b.status);
  try {
    await queryDb(
      `INSERT INTO blueprints
         (external_id, board, grade, subject, title, edition, description, availability, cover_theme,
          pages, price, popularity, has_preview, image_key, image_url, preview_key, preview_url,
          file_key, file_url, featured, sort_order, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         board = VALUES(board),
         grade = VALUES(grade),
         subject = VALUES(subject),
         title = VALUES(title),
         edition = VALUES(edition),
         description = VALUES(description),
         availability = VALUES(availability),
         cover_theme = VALUES(cover_theme),
         pages = VALUES(pages),
         price = VALUES(price),
         popularity = VALUES(popularity),
         has_preview = VALUES(has_preview),
         image_key = VALUES(image_key),
         image_url = VALUES(image_url),
         preview_key = VALUES(preview_key),
         preview_url = VALUES(preview_url),
         file_key = VALUES(file_key),
         file_url = VALUES(file_url),
         featured = VALUES(featured),
         sort_order = VALUES(sort_order),
         status = VALUES(status)`,
      [
        externalId,
        String(b.board || 'AKUEB').slice(0, 60),
        String(b.grade || 'SSC I').slice(0, 60),
        String(b.subject || '').slice(0, 100),
        title,
        String(b.edition || '2027 Edition').slice(0, 80),
        String(b.description || ''),
        String(b.availability || 'Available').slice(0, 60),
        String(b.coverTheme || 'is-blue-spine').slice(0, 60),
        Math.max(0, Number(b.pages) || 0),
        Math.max(0, Number(b.price) || 0),
        Math.max(0, Number(b.popularity) || 50),
        b.hasPreview || b.previewKey || b.previewUrl ? 1 : 0,
        b.imageKey ? String(b.imageKey).slice(0, 190) : null,
        String(b.imageUrl || '').slice(0, 500),
        b.previewKey ? String(b.previewKey).slice(0, 190) : null,
        String(b.previewUrl || '').slice(0, 500),
        b.fileKey ? String(b.fileKey).slice(0, 190) : null,
        String(b.fileUrl || '').slice(0, 500),
        b.featured ? 1 : 0,
        Number(b.sortOrder) || 0,
        status,
      ]
    );
    const saved = await queryDb('SELECT * FROM blueprints WHERE external_id = ? LIMIT 1', [externalId]);
    return res.json({ ok: true, item: saved[0] ? mapBlueprintRow(saved[0]) : { ...b, id: externalId } });
  } catch (err) {
    console.error('save blueprint error:', err.message);
    return res.status(500).json({ error: 'Failed to save blueprint in database.' });
  }
});

app.delete('/api/admin/catalog/blueprints/:id', requireAdmin, async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'Database is not connected on the server yet.' });
  const targetId = String(req.params.id || '').trim();
  try {
    await queryDb('DELETE FROM blueprints WHERE external_id = ? OR id = ?', [targetId, Number(targetId) || -1]);
    return res.json({ ok: true });
  } catch (err) {
    console.error('delete blueprint error:', err.message);
    return res.status(500).json({ error: 'Failed to delete blueprint.' });
  }
});

// One-click Admin sync to seed missing default starter cards into MySQL (non-destructive: INSERT IGNORE)
app.post('/api/admin/catalog/sync-defaults', requireAdmin, async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'Database is not connected on the server yet.' });
  const { pastPapers = [], resources = [], blueprints = [] } = req.body || {};
  let inserted = { pastPapers: 0, resources: 0, blueprints: 0 };
  try {
    for (const p of Array.isArray(pastPapers) ? pastPapers.slice(0, 300) : []) {
      const extId = String(p.id || '').trim().slice(0, 100);
      if (!extId || !p.subject) continue;
      const r = await queryDb(
        `INSERT IGNORE INTO past_papers
           (external_id, paper_category, board, grade, subject, year, paper_type, paper_label, session_label,
            question_count, pages, file_url, audio_url, status, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          extId,
          p.paperCategory === 'model' ? 'model' : 'yearly',
          String(p.board || 'AKUEB').slice(0, 60),
          String(p.grade || 'SSC I').slice(0, 40),
          String(p.subject).slice(0, 100),
          Number(p.year) || 2025,
          String(p.paperType || 'Paper I').slice(0, 30),
          String(p.paperLabel || 'Unsolved Paper').slice(0, 100),
          String(p.sessionLabel || '').slice(0, 80),
          Number(p.questionCount) || 0,
          Number(p.pages) || 0,
          String(p.fileUrl || '').slice(0, 500),
          String(p.audioUrl || '').slice(0, 500),
          normalizeCatalogStatusForDb(p.status),
          Number(p.sortOrder) || 0,
        ]
      );
      inserted.pastPapers += Number(r?.affectedRows || 0);
    }
    for (const rItem of Array.isArray(resources) ? resources.slice(0, 300) : []) {
      const extId = String(rItem.id || '').trim().slice(0, 100);
      if (!extId || !rItem.title) continue;
      const r = await queryDb(
        `INSERT IGNORE INTO resources
           (external_id, grade, subject, category, title, description, icon, category_icon, category_class,
            pages, price, rating, views, popularity, ribbon, file_url, status, featured, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          extId,
          String(rItem.grade || 'SSC I').slice(0, 60),
          String(rItem.subject || '').slice(0, 100),
          String(rItem.category || 'Study Notes').slice(0, 100),
          String(rItem.title).slice(0, 190),
          String(rItem.description || ''),
          String(rItem.icon || 'fa-book').slice(0, 80),
          String(rItem.categoryIcon || 'fa-book-open').slice(0, 80),
          String(rItem.categoryClass || '').slice(0, 80),
          Number(rItem.pages) || 0,
          Math.max(0, Number(rItem.price) || 0),
          Math.min(5, Math.max(0, Number(rItem.rating) || 4.8)),
          Number(rItem.views) || 0,
          Number(rItem.popularity) || 50,
          String(rItem.ribbon || '').slice(0, 60),
          String(rItem.fileUrl || '').slice(0, 500),
          normalizeCatalogStatusForDb(rItem.status),
          rItem.featured ? 1 : 0,
          Number(rItem.sortOrder) || 0,
        ]
      );
      inserted.resources += Number(r?.affectedRows || 0);
    }
    for (const b of Array.isArray(blueprints) ? blueprints.slice(0, 300) : []) {
      const extId = String(b.id || '').trim().slice(0, 100);
      if (!extId || !b.title) continue;
      const r = await queryDb(
        `INSERT IGNORE INTO blueprints
           (external_id, board, grade, subject, title, edition, description, availability, cover_theme,
            pages, price, popularity, has_preview, image_url, file_url, featured, sort_order, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          extId,
          String(b.board || 'AKUEB').slice(0, 60),
          String(b.grade || 'SSC I').slice(0, 60),
          String(b.subject || '').slice(0, 100),
          String(b.title).slice(0, 190),
          String(b.edition || '2027 Edition').slice(0, 80),
          String(b.description || ''),
          String(b.availability || 'Available').slice(0, 60),
          String(b.coverTheme || 'is-blue-spine').slice(0, 60),
          Number(b.pages) || 0,
          Math.max(0, Number(b.price) || 0),
          Number(b.popularity) || 50,
          b.hasPreview ? 1 : 0,
          String(b.imageUrl || '').slice(0, 500),
          String(b.fileUrl || '').slice(0, 500),
          b.featured ? 1 : 0,
          Number(b.sortOrder) || 0,
          normalizeCatalogStatusForDb(b.status),
        ]
      );
      inserted.blueprints += Number(r?.affectedRows || 0);
    }
    return res.json({ ok: true, inserted });
  } catch (err) {
    console.error('sync defaults error:', err.message);
    return res.status(500).json({ error: 'Failed to sync starter cards into database.' });
  }
});

// ---------- Orders Routes (Real orders & order_items tables) ----------
app.post('/api/orders', checkEnrollmentRateLimit, async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'Database is not connected on the server yet.' });
  const receipt = req.body || {};
  const student = receipt.student || {};
  const orderNo = String(receipt.orderId || `BNA-${Date.now().toString().slice(-6)}`).trim().slice(0, 40);
  const fullName = String(student.fullName || '').trim().slice(0, 140);
  if (!fullName) return res.status(400).json({ error: 'Customer name is required.' });
  const items = Array.isArray(receipt.items) ? receipt.items.slice(0, 50) : [];
  try {
    let savedPhotoUrl = '';
    let savedSlipUrl = '';
    if (receipt.studentPhotoDataUrl) {
      const savedPhoto = await saveProtectedAttachmentFromDataUrl({
        prefix: 'ord-photo',
        refValue: orderNo,
        category: 'order-photo',
        dataUrl: receipt.studentPhotoDataUrl,
        originalName: receipt.studentPhotoName || `${orderNo}-student-photo`,
        allowPdf: false,
        maxBytes: 3 * 1024 * 1024,
        uploadedByCode: 'order-form',
      });
      if (savedPhoto.error) {
        return res.status(400).json({ error: savedPhoto.error });
      }
      if (savedPhoto.saved) savedPhotoUrl = savedPhoto.url;
    }
    if (receipt.paymentSlipDataUrl) {
      const savedSlip = await saveProtectedAttachmentFromDataUrl({
        prefix: 'ord-slip',
        refValue: orderNo,
        category: 'order-slip',
        dataUrl: receipt.paymentSlipDataUrl,
        originalName: receipt.paymentSlipName || `${orderNo}-payment-slip`,
        allowPdf: true,
        maxBytes: 4 * 1024 * 1024,
        uploadedByCode: 'order-form',
      });
      if (savedSlip.error) {
        return res.status(400).json({ error: savedSlip.error });
      }
      if (savedSlip.saved) savedSlipUrl = savedSlip.url;
    }

    const result = await queryDb(
      `INSERT INTO orders
         (order_no, full_name, student_class, whatsapp, school_name, delivery_address,
          delivery_window, payment_method, subtotal_amount, delivery_charge, total_amount, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [
        orderNo,
        fullName,
        String(student.grade || '').slice(0, 60),
        String(student.whatsapp || '').slice(0, 32),
        String(student.schoolName || '').slice(0, 190),
        String(student.address || ''),
        String(student.deliveryWindow || '').slice(0, 120),
        String(student.paymentMethod || 'COD').slice(0, 60),
        Math.max(0, Number(receipt.subtotal) || 0),
        Math.max(0, Number(receipt.deliveryFee) || 0),
        Math.max(0, Number(receipt.totalAmount) || 0),
      ]
    );
    const orderId = Number(result?.insertId || 0);
    if (orderId > 0) {
      for (const it of items) {
        const qty = Math.max(1, Number(it.qty) || 1);
        const price = Math.max(0, Number(it.price) || 0);
        const pType = ['resource', 'blueprint', 'past_paper', 'pack'].includes(it.productType)
          ? it.productType
          : 'blueprint';
        await queryDb(
          `INSERT INTO order_items
             (order_id, product_type, product_ref, title, grade, subject, unit_price, quantity, line_total)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            orderId,
            pType,
            String(it.id || '').slice(0, 100),
            String(it.title || 'Item').slice(0, 220),
            String(it.grade || student.grade || '').slice(0, 60),
            String(it.subject || '').slice(0, 100),
            price,
            qty,
            price * qty,
          ]
        );
      }
    }
    return res.status(201).json({
      ok: true,
      orderNo,
      id: orderId,
      studentPhotoUrl: savedPhotoUrl,
      paymentSlipUrl: savedSlipUrl,
    });
  } catch (err) {
    if (err?.code === 'ER_DUP_ENTRY') {
      return res.json({ ok: true, orderNo, duplicate: true });
    }
    console.error('create order error:', err.message);
    return res.status(500).json({ error: 'Failed to save order in database.' });
  }
});

app.patch('/api/admin/orders/:id/status', requireAdmin, async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'Database is not connected on the server yet.' });
  const rawId = String(req.params.id || '').trim();
  const numericId = Number(rawId);
  const status = String(req.body?.orderStatus || req.body?.status || '').trim().toLowerCase();
  const allowed = new Set(['pending', 'confirmed', 'dispatched', 'delivered', 'cancelled']);
  if (!rawId || !allowed.has(status)) {
    return res.status(400).json({ error: 'Invalid order ID or status.' });
  }
  try {
    await queryDb('UPDATE orders SET status = ? WHERE order_no = ? OR id = ?', [
      status,
      rawId,
      Number.isInteger(numericId) && numericId > 0 ? numericId : -1,
    ]);
    return res.json({ ok: true, status });
  } catch (err) {
    console.error('update order status error:', err.message);
    return res.status(500).json({ error: 'Failed to update order status.' });
  }
});

// ---------- Blog & Editorial Studio Routes ----------
app.get('/api/blog/snapshot', async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'Database is not connected on the server yet.' });
  const user = await resolveSessionFromHeader(req);
  const isPrivileged = user && (user.role === 'admin' || user.role === 'editor');
  try {
    const postRows = await queryDb(
      isPrivileged
        ? 'SELECT * FROM blog_posts ORDER BY created_at DESC LIMIT 300'
        : "SELECT * FROM blog_posts WHERE status = 'published' ORDER BY published_at DESC, id DESC LIMIT 200"
    );
    const blogCreators = isPrivileged
      ? await queryDb(
          'SELECT id, editor_code, username, full_name, email, bio, status, last_login_at, created_at FROM editorial_creators ORDER BY created_at DESC'
        ).catch(() => [])
      : [];
    return res.json({
      blogPosts: postRows.map(mapBlogPostRow),
      blogCreators,
    });
  } catch (err) {
    console.error('blog snapshot error:', err.message);
    return res.status(500).json({ error: 'Failed to load blog posts.' });
  }
});

app.post('/api/admin/editorial/creators', requireAdmin, async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'Database is not connected on the server yet.' });
  const c = req.body || {};
  const fullName = String(c.full_name || '').trim().slice(0, 140);
  if (!fullName) return res.status(400).json({ error: 'Writer full name is required.' });
  const editorCode = String(
    c.editor_code || `BNA-ED-${Math.floor(100 + Math.random() * 900)}`
  )
    .trim()
    .toUpperCase()
    .slice(0, 40);
  const username = String(
    c.username || editorCode.toLowerCase().replace(/[^a-z0-9]+/g, '.')
  )
    .trim()
    .slice(0, 80);
  const email = String(c.email || '').trim().toLowerCase().slice(0, 160);
  const bio = String(c.bio || '').trim().slice(0, 400);
  const status = c.status === 'disabled' ? 'disabled' : 'active';
  const rawPassword = String(c.password || '').trim();
  const numericId = Number(c.id);

  try {
    if (Number.isInteger(numericId) && numericId > 0) {
      if (rawPassword) {
        await queryDb(
          `UPDATE editorial_creators
           SET editor_code = ?, username = ?, full_name = ?, email = ?, bio = ?, status = ?, password_hash = ?
           WHERE id = ?`,
          [editorCode, username, fullName, email, bio, status, hashPassword(rawPassword), numericId]
        );
      } else {
        await queryDb(
          `UPDATE editorial_creators
           SET editor_code = ?, username = ?, full_name = ?, email = ?, bio = ?, status = ?
           WHERE id = ?`,
          [editorCode, username, fullName, email, bio, status, numericId]
        );
      }
      return res.json({
        ok: true,
        creator: { id: numericId, editor_code: editorCode, username, full_name: fullName, email, bio, status, password: rawPassword || undefined },
      });
    }

    const initialPassword = rawPassword || `Ed@${crypto.randomInt(1000, 9999)}`;
    const result = await queryDb(
      `INSERT INTO editorial_creators (editor_code, username, full_name, email, password_hash, bio, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [editorCode, username, fullName, email, hashPassword(initialPassword), bio, status]
    );
    return res.status(201).json({
      ok: true,
      creator: {
        id: Number(result?.insertId || 0),
        editor_code: editorCode,
        username,
        full_name: fullName,
        email,
        bio,
        status,
        password: initialPassword,
      },
    });
  } catch (err) {
    if (err?.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'An Editorial Studio ID or username with that value already exists.' });
    }
    console.error('save editorial creator error:', err.message);
    return res.status(500).json({ error: 'Failed to save Editorial Studio ID.' });
  }
});

app.patch('/api/admin/editorial/creators/:id/status', requireAdmin, async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'Database is not connected on the server yet.' });
  const id = Number(req.params.id);
  const status = req.body?.status === 'disabled' ? 'disabled' : 'active';
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid creator ID.' });
  try {
    await queryDb('UPDATE editorial_creators SET status = ? WHERE id = ?', [status, id]);
    return res.json({ ok: true, status });
  } catch (err) {
    console.error('toggle creator status error:', err.message);
    return res.status(500).json({ error: 'Failed to update Editorial Studio status.' });
  }
});

app.delete('/api/admin/editorial/creators/:id', requireAdmin, async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'Database is not connected on the server yet.' });
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid creator ID.' });
  try {
    await queryDb('DELETE FROM editorial_creators WHERE id = ?', [id]);
    return res.json({ ok: true });
  } catch (err) {
    console.error('delete creator error:', err.message);
    return res.status(500).json({ error: 'Failed to delete Editorial Studio ID.' });
  }
});

app.post('/api/editorial/posts', requireAdminOrEditor, async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'Database is not connected on the server yet.' });
  const p = req.body || {};
  const title = String(p.title || '').trim().slice(0, 220);
  if (!title) return res.status(400).json({ error: 'Post title is required.' });
  const slug = makeSlug(p.slug || title) || `post-${Date.now().toString(36)}`;
  const status = ['draft', 'published', 'archived'].includes(p.status) ? p.status : 'draft';
  const tagsStr = Array.isArray(p.tags) ? p.tags.join(', ') : String(p.tagsRaw || p.tags || '');
  const contentBlocksJson = JSON.stringify(Array.isArray(p.contentBlocks) ? p.contentBlocks : []);
  const sourcesJson = JSON.stringify(Array.isArray(p.sources) ? p.sources : []);
  const numericId = Number(p.id);

  try {
    if (Number.isInteger(numericId) && numericId > 0) {
      await queryDb(
        `UPDATE blog_posts
         SET slug = ?, title = ?, excerpt = ?, category = ?, grade_tag = ?, author_code = ?, author_name = ?,
             tags = ?, read_time = ?, featured = ?, featured_image_key = ?, featured_image_url = ?,
             featured_image_alt = ?, content_blocks_json = ?, sources_json = ?, meta_title = ?,
             meta_description = ?, focus_keywords = ?, status = ?,
             published_at = IF(? = 'published' AND published_at IS NULL, NOW(), published_at)
         WHERE id = ?`,
        [
          slug,
          title,
          String(p.excerpt || '').slice(0, 520),
          String(p.category || 'Study Guides').slice(0, 80),
          String(p.gradeTag || 'All Grades').slice(0, 60),
          p.authorCode || req.portalUser.accountId || null,
          String(p.authorName || req.portalUser.fullName || 'BNA Editorial Team').slice(0, 140),
          tagsStr.slice(0, 500),
          String(p.readTime || '4 min read').slice(0, 40),
          p.featured ? 1 : 0,
          p.coverKey ? String(p.coverKey).slice(0, 190) : null,
          String(p.coverUrl || '').slice(0, 500),
          String(p.coverAlt || '').slice(0, 220),
          contentBlocksJson,
          sourcesJson,
          p.metaTitle ? String(p.metaTitle).slice(0, 160) : null,
          p.metaDescription ? String(p.metaDescription).slice(0, 320) : null,
          p.focusKeywords ? String(p.focusKeywords).slice(0, 320) : null,
          status,
          status,
          numericId,
        ]
      );
      const saved = await queryDb('SELECT * FROM blog_posts WHERE id = ? LIMIT 1', [numericId]);
      return res.json({ ok: true, post: saved[0] ? mapBlogPostRow(saved[0]) : p });
    }

    const result = await queryDb(
      `INSERT INTO blog_posts
         (slug, title, excerpt, category, grade_tag, author_code, author_name, tags, read_time, featured,
          featured_image_key, featured_image_url, featured_image_alt, content_blocks_json, sources_json,
          meta_title, meta_description, focus_keywords, status, published_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        slug,
        title,
        String(p.excerpt || '').slice(0, 520),
        String(p.category || 'Study Guides').slice(0, 80),
        String(p.gradeTag || 'All Grades').slice(0, 60),
        p.authorCode || req.portalUser.accountId || null,
        String(p.authorName || req.portalUser.fullName || 'BNA Editorial Team').slice(0, 140),
        tagsStr.slice(0, 500),
        String(p.readTime || '4 min read').slice(0, 40),
        p.featured ? 1 : 0,
        p.coverKey ? String(p.coverKey).slice(0, 190) : null,
        String(p.coverUrl || '').slice(0, 500),
        String(p.coverAlt || '').slice(0, 220),
        contentBlocksJson,
        sourcesJson,
        p.metaTitle ? String(p.metaTitle).slice(0, 160) : null,
        p.metaDescription ? String(p.metaDescription).slice(0, 320) : null,
        p.focusKeywords ? String(p.focusKeywords).slice(0, 320) : null,
        status,
        status === 'published' ? new Date() : null,
      ]
    );
    const saved = await queryDb('SELECT * FROM blog_posts WHERE id = ? LIMIT 1', [Number(result?.insertId)]);
    return res.status(201).json({ ok: true, post: saved[0] ? mapBlogPostRow(saved[0]) : p });
  } catch (err) {
    if (err?.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'A blog post with that URL slug already exists.' });
    }
    console.error('save blog post error:', err.message);
    return res.status(500).json({ error: 'Failed to save blog post in database.' });
  }
});

app.delete('/api/editorial/posts/:id', requireAdminOrEditor, async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'Database is not connected on the server yet.' });
  const id = String(req.params.id || '').trim();
  try {
    await queryDb('DELETE FROM blog_posts WHERE id = ? OR slug = ?', [Number(id) || -1, id]);
    return res.json({ ok: true });
  } catch (err) {
    console.error('delete blog post error:', err.message);
    return res.status(500).json({ error: 'Failed to delete blog post.' });
  }
});

// ---------- Public & Admin Site Settings & SEO Routes ----------
app.get('/api/settings/public', async (_req, res) => {
  if (!dbPool) return res.json({ siteSettings: {}, settings: {}, seoRoutes: [] });
  try {
    const [settingsRows, seoRows] = await Promise.all([
      queryDb('SELECT setting_key, setting_value FROM site_settings'),
      queryDb('SELECT * FROM site_seo_routes ORDER BY route_path ASC'),
    ]);
    const settings = {};
    settingsRows.forEach((r) => {
      settings[r.setting_key] = r.setting_value;
    });
    return res.json({ siteSettings: settings, settings, seoRoutes: seoRows });
  } catch {
    return res.json({ siteSettings: {}, settings: {}, seoRoutes: [] });
  }
});

app.put('/api/admin/settings', requireAdmin, async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'Database is not connected on the server yet.' });
  const patch = req.body && typeof req.body === 'object' ? req.body : {};
  const allowedKeys = new Set([
    'site_name',
    'site_domain',
    'contact_email',
    'contact_whatsapp',
    'delivery_fee_pkr',
    'free_delivery_threshold_pkr',
    'announcement_banner',
    'ai_assistant_enabled',
    'ai_welcome_message',
    'ai_system_guidance',
  ]);
  try {
    for (const [k, v] of Object.entries(patch)) {
      if (!allowedKeys.has(k)) continue;
      await queryDb(
        `INSERT INTO site_settings (setting_key, setting_value, updated_by_code)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by_code = VALUES(updated_by_code)`,
        [k, String(v ?? ''), req.adminUser.accountId]
      );
    }
    const rows = await queryDb('SELECT setting_key, setting_value FROM site_settings');
    const siteSettings = {};
    rows.forEach((r) => {
      siteSettings[r.setting_key] = r.setting_value;
    });
    return res.json({ ok: true, siteSettings });
  } catch (err) {
    console.error('save settings error:', err.message);
    return res.status(500).json({ error: 'Failed to save site settings.' });
  }
});

app.put('/api/admin/seo-routes', requireAdmin, async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'Database is not connected on the server yet.' });
  const r = req.body || {};
  const rawPath = String(r.route_path || '/').trim() || '/';
  const routePath = (rawPath.startsWith('/') ? rawPath : `/${rawPath}`).slice(0, 120);
  try {
    await queryDb(
      `INSERT INTO site_seo_routes
         (route_path, meta_title, meta_description, focus_keywords, robots_directive, og_image_url, sitemap_priority, change_freq)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         meta_title = VALUES(meta_title),
         meta_description = VALUES(meta_description),
         focus_keywords = VALUES(focus_keywords),
         robots_directive = VALUES(robots_directive),
         og_image_url = VALUES(og_image_url),
         sitemap_priority = VALUES(sitemap_priority),
         change_freq = VALUES(change_freq)`,
      [
        routePath,
        String(r.meta_title || '').slice(0, 160),
        String(r.meta_description || '').slice(0, 320),
        String(r.focus_keywords || '').slice(0, 500),
        String(r.robots_directive || 'index, follow').slice(0, 60),
        String(r.og_image_url || '/assets/optimized/hero.webp').slice(0, 500),
        Math.min(1, Math.max(0.1, Number(r.sitemap_priority) || 0.8)),
        ['daily', 'weekly', 'monthly', 'yearly'].includes(r.change_freq) ? r.change_freq : 'weekly',
      ]
    );
    const seoRoutes = await queryDb('SELECT * FROM site_seo_routes ORDER BY route_path ASC');
    return res.json({ ok: true, seoRoutes });
  } catch (err) {
    console.error('save seo route error:', err.message);
    return res.status(500).json({ error: 'Failed to save SEO route.' });
  }
});

app.post('/api/admin/seo-routes/reset', requireAdmin, async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'Database is not connected on the server yet.' });
  const defaults = Array.isArray(req.body?.routes) ? req.body.routes.slice(0, 50) : [];
  try {
    for (const r of defaults) {
      if (!r?.route_path) continue;
      await queryDb(
        `INSERT INTO site_seo_routes
           (route_path, meta_title, meta_description, focus_keywords, robots_directive, og_image_url, sitemap_priority, change_freq)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           meta_title = VALUES(meta_title),
           meta_description = VALUES(meta_description),
           focus_keywords = VALUES(focus_keywords),
           robots_directive = VALUES(robots_directive),
           og_image_url = VALUES(og_image_url),
           sitemap_priority = VALUES(sitemap_priority),
           change_freq = VALUES(change_freq)`,
        [
          String(r.route_path).slice(0, 120),
          String(r.meta_title || '').slice(0, 160),
          String(r.meta_description || '').slice(0, 320),
          String(r.focus_keywords || '').slice(0, 500),
          String(r.robots_directive || 'index, follow').slice(0, 60),
          String(r.og_image_url || '/assets/optimized/hero.webp').slice(0, 500),
          Math.min(1, Math.max(0.1, Number(r.sitemap_priority) || 0.8)),
          ['daily', 'weekly', 'monthly', 'yearly'].includes(r.change_freq) ? r.change_freq : 'weekly',
        ]
      );
    }
    const seoRoutes = await queryDb('SELECT * FROM site_seo_routes ORDER BY route_path ASC');
    return res.json({ ok: true, seoRoutes });
  } catch (err) {
    console.error('reset seo routes error:', err.message);
    return res.status(500).json({ error: 'Failed to reset SEO routes.' });
  }
});

// ---------- Teacher & Student Portal Auth Guards & Helpers ----------
async function requireTeacher(req, res, next) {
  const verifiedUser = await resolveSessionFromHeader(req);
  if (!verifiedUser) {
    return res.status(401).json({ error: 'Please sign in as a Teacher.' });
  }
  if (verifiedUser.role !== 'teacher') {
    return res.status(403).json({ error: 'Teacher account access required.' });
  }
  req.teacherUser = verifiedUser;
  return next();
}

async function requireStudent(req, res, next) {
  const verifiedUser = await resolveSessionFromHeader(req);
  if (!verifiedUser) {
    return res.status(401).json({ error: 'Please sign in as a Student.' });
  }
  if (verifiedUser.role !== 'student') {
    return res.status(403).json({ error: 'Student account access required.' });
  }
  req.studentUser = verifiedUser;
  return next();
}

function makePlaceholders(arr) {
  return arr.map(() => '?').join(',');
}

function parseJsonSafe(raw, fallback) {
  if (raw == null) return fallback;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(String(raw));
  } catch {
    return fallback;
  }
}

function formatDateOnly(val) {
  if (!val) return '';
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

let cachedAttemptRecordingCols = null;
async function hasAttemptRecordingColumns() {
  if (cachedAttemptRecordingCols !== null) return cachedAttemptRecordingCols;
  try {
    const cols = await queryDb('SHOW COLUMNS FROM portal_quiz_attempts');
    const names = new Set(cols.map((c) => String(c.Field || '').toLowerCase()));
    cachedAttemptRecordingCols = names.has('recording_key') && names.has('recording_status');
  } catch {
    cachedAttemptRecordingCols = false;
  }
  return cachedAttemptRecordingCols;
}

function mapQuizRow(q, qQuestions = [], includeAnswers = true) {
  return {
    id: Number(q.id),
    class_code: q.class_code,
    subject: q.subject || '',
    teacher_account_id: q.teacher_account_id,
    title: q.title || '',
    instructions: q.instructions || '',
    time_limit_minutes: Number(q.time_limit_minutes) || 15,
    mode: q.attempt_mode || 'choice',
    attempt_mode: q.attempt_mode || 'choice',
    total_marks: Number(q.total_marks) || 0,
    due_date: formatDateOnly(q.due_date),
    status: q.status || 'published',
    is_active: q.status === 'published',
    created_at: q.created_at || null,
    questions: qQuestions.map((qq) => {
      const base = {
        id: String(qq.id),
        prompt: qq.prompt || '',
        options: [qq.option_a || '', qq.option_b || '', qq.option_c || '', qq.option_d || ''],
        marks: Number(qq.marks) || 1,
      };
      if (includeAnswers) base.correctIndex = Number(qq.correct_index) || 0;
      return base;
    }),
  };
}

function mapAttemptRow(att, quizById, nameById) {
  const quiz = quizById.get(Number(att.quiz_id));
  const answers = parseJsonSafe(att.answers_json, {});
  const questions = quiz?.questions || [];
  let correctCount = 0;
  for (const qq of questions) {
    const picked = answers?.[qq.id];
    if (picked !== undefined && Number(picked) === Number(qq.correct_index)) {
      correctCount += 1;
    }
  }
  const violated = Boolean(att.tab_switch_violated);
  const status = violated
    ? 'stopped_tab_switch'
    : att.auto_submitted_reason === 'timed_out'
      ? 'timed_out'
      : 'completed';
  return {
    id: Number(att.id),
    quiz_id: Number(att.quiz_id),
    class_code: quiz?.class_code || '',
    student_account_id: att.student_account_id,
    student_name: nameById.get(String(att.student_account_id).toUpperCase()) || att.student_account_id,
    mode_used: att.mode_used || 'normal',
    obtained_marks: Number(att.obtained_marks) || 0,
    total_marks: Number(att.total_marks) || 0,
    percentage: Number(att.percentage) || 0,
    correct_count: correctCount,
    total_questions: questions.length,
    tab_switch_violated: violated,
    status,
    time_taken_seconds: Number(att.duration_seconds) || 0,
    recording_key: att.recording_key || '',
    recording_name: att.recording_name || '',
    recording_mime: att.recording_mime || 'video/webm',
    recording_size_bytes: Number(att.recording_size_bytes) || 0,
    recording_duration_seconds: Number(att.recording_duration_seconds) || 0,
    recording_status: att.recording_status || 'none',
    answers,
    submitted_at: att.submitted_at || null,
  };
}

async function teacherOwnsClass(teacherAccountId, classCode) {
  const rows = await queryDb(
    `SELECT class_code, subject FROM bna_classes
     WHERE UPPER(class_code) = UPPER(?) AND UPPER(teacher_account_id) = UPPER(?)
     LIMIT 1`,
    [classCode, teacherAccountId]
  );
  return rows[0] || null;
}

async function studentInClass(studentAccountId, classCode) {
  const rows = await queryDb(
    `SELECT class_code FROM bna_class_students
     WHERE UPPER(class_code) = UPPER(?) AND UPPER(student_account_id) = UPPER(?)
     LIMIT 1`,
    [classCode, studentAccountId]
  );
  return Boolean(rows[0]);
}

async function upsertAssessmentScore({ classCode, subject, sourceType, sourceRefId, title, assessmentDate, totalMarks, studentAccountId, obtainedMarks, remarks = '' }) {
  const existing = await queryDb(
    `SELECT id FROM portal_assessments
     WHERE UPPER(class_code) = UPPER(?) AND source_type = ? AND source_ref_id = ?
     LIMIT 1`,
    [classCode, sourceType, sourceRefId]
  );
  let assessmentId = existing[0]?.id ? Number(existing[0].id) : 0;
  if (!assessmentId) {
    const ins = await queryDb(
      `INSERT INTO portal_assessments (class_code, subject, source_type, source_ref_id, title, assessment_date, total_marks)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [classCode, subject || '', sourceType, sourceRefId, title.slice(0, 190), assessmentDate, totalMarks]
    );
    assessmentId = Number(ins.insertId);
  } else {
    await queryDb(
      `UPDATE portal_assessments SET title = ?, total_marks = ?, assessment_date = ? WHERE id = ?`,
      [title.slice(0, 190), totalMarks, assessmentDate, assessmentId]
    );
  }
  await queryDb(
    `INSERT INTO portal_assessment_scores (assessment_id, student_account_id, obtained_marks, remarks)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE obtained_marks = VALUES(obtained_marks), remarks = VALUES(remarks)`,
    [assessmentId, studentAccountId, obtainedMarks, String(remarks || '').slice(0, 255)]
  );
}

// ---------- Teacher Portal Live MySQL Routes ----------
app.get('/api/teacher/workspace', requireTeacher, async (req, res) => {
  if (!dbPool) {
    return res.status(503).json({ error: 'Database is not connected on the server yet.' });
  }
  const teacherId = String(req.teacherUser.accountId || '').trim().toUpperCase();
  const warnings = [];
  try {
    const classes = await queryDb(
      `SELECT class_code, title, grade, subject, teacher_account_id, schedule_text, room_note, status, created_at
       FROM bna_classes
       WHERE UPPER(teacher_account_id) = ? AND status <> 'archived'
       ORDER BY created_at DESC`,
      [teacherId]
    );

    if (classes.length === 0) {
      return res.json({
        classes: [],
        roster: [],
        materials: [],
        assignments: [],
        submissions: [],
        attendance: [],
        marks: [],
        quizzes: [],
        quizAttempts: [],
      });
    }

    const codes = classes.map((c) => c.class_code);
    const codePh = makePlaceholders(codes);

    const [rosterRows, materials, assignmentRows, attRows, markRows, quizRows] = await Promise.all([
      safeAdminQuery(
        `SELECT cs.class_code, u.account_id, u.full_name, u.email, u.scope, u.grade
         FROM bna_class_students cs
         LEFT JOIN users u ON UPPER(u.account_id) = UPPER(cs.student_account_id)
         WHERE cs.class_code IN (${codePh})
         ORDER BY u.full_name ASC, cs.student_account_id ASC`,
        codes,
        warnings,
        'roster'
      ),
      safeAdminQuery(
        `SELECT id, class_code, subject, teacher_account_id, title, description, material_type, file_key, file_name, resource_url, created_at
         FROM portal_materials
         WHERE class_code IN (${codePh})
         ORDER BY created_at DESC`,
        codes,
        warnings,
        'portal_materials'
      ),
      safeAdminQuery(
        `SELECT id, class_code, subject, teacher_account_id, title, instructions, due_date, max_marks, attachment_key, attachment_name, attachment_url, created_at
         FROM portal_assignments
         WHERE class_code IN (${codePh})
         ORDER BY created_at DESC`,
        codes,
        warnings,
        'portal_assignments'
      ),
      safeAdminQuery(
        `SELECT r.class_code, r.student_account_id, s.session_date, r.status
         FROM portal_attendance_records r
         INNER JOIN portal_attendance_sessions s ON s.id = r.session_id
         WHERE r.class_code IN (${codePh})
         ORDER BY s.session_date ASC`,
        codes,
        warnings,
        'portal_attendance'
      ),
      safeAdminQuery(
        `SELECT CONCAT('as-', a.id, '-', sc.student_account_id) AS id,
                a.class_code, a.subject, sc.student_account_id,
                a.title AS test_title, a.assessment_date AS test_date,
                sc.obtained_marks, a.total_marks, a.source_type
         FROM portal_assessments a
         INNER JOIN portal_assessment_scores sc ON sc.assessment_id = a.id
         WHERE a.class_code IN (${codePh})
         ORDER BY a.assessment_date ASC, a.id ASC`,
        codes,
        warnings,
        'portal_assessments'
      ),
      safeAdminQuery(
        `SELECT * FROM portal_quizzes WHERE class_code IN (${codePh}) ORDER BY created_at DESC`,
        codes,
        warnings,
        'portal_quizzes'
      ),
    ]);

    const roster = rosterRows.map((r) => ({
      class_code: r.class_code,
      account_id: r.account_id || '',
      full_name: r.full_name || r.account_id || 'Student',
      email: r.email || '',
      scope: r.scope || r.grade || '',
    })).filter((r) => r.account_id);

    const nameById = new Map(roster.map((r) => [String(r.account_id).toUpperCase(), r.full_name]));

    const assignments = assignmentRows.map((a) => ({
      ...a,
      id: Number(a.id),
      due_date: formatDateOnly(a.due_date),
      max_marks: Number(a.max_marks) || 25,
    }));

    let submissions = [];
    if (assignments.length > 0) {
      const aIds = assignments.map((a) => a.id);
      const subRows = await safeAdminQuery(
        `SELECT * FROM portal_assignment_submissions WHERE assignment_id IN (${makePlaceholders(aIds)})`,
        aIds,
        warnings,
        'portal_assignment_submissions'
      );
      submissions = subRows.map((s) => ({
        ...s,
        id: Number(s.id),
        assignment_id: Number(s.assignment_id),
        returned_marks: s.obtained_marks !== null && s.obtained_marks !== undefined ? Number(s.obtained_marks) : null,
      }));
    }

    let quizzes = [];
    let quizAttempts = [];
    if (quizRows.length > 0) {
      const qIds = quizRows.map((q) => Number(q.id));
      const qPh = makePlaceholders(qIds);
      const [questionRows, attemptRows] = await Promise.all([
        safeAdminQuery(
          `SELECT * FROM portal_quiz_questions WHERE quiz_id IN (${qPh}) ORDER BY sort_order ASC, id ASC`,
          qIds,
          warnings,
          'portal_quiz_questions'
        ),
        safeAdminQuery(
          `SELECT * FROM portal_quiz_attempts WHERE quiz_id IN (${qPh}) ORDER BY submitted_at DESC`,
          qIds,
          warnings,
          'portal_quiz_attempts'
        ),
      ]);

      const qsByQuiz = new Map();
      for (const qq of questionRows) {
        const key = Number(qq.quiz_id);
        if (!qsByQuiz.has(key)) qsByQuiz.set(key, []);
        qsByQuiz.get(key).push(qq);
      }

      const rawQuizById = new Map();
      for (const q of quizRows) {
        rawQuizById.set(Number(q.id), { ...q, questions: qsByQuiz.get(Number(q.id)) || [] });
      }
      quizzes = quizRows.map((q) => mapQuizRow(q, qsByQuiz.get(Number(q.id)) || [], true));
      quizAttempts = attemptRows.map((att) => mapAttemptRow(att, rawQuizById, nameById));
    }

    return res.json({
      classes,
      roster,
      materials: materials.map((m) => ({ ...m, id: Number(m.id) })),
      assignments,
      submissions,
      attendance: attRows.map((a) => ({
        class_code: a.class_code,
        student_account_id: a.student_account_id,
        session_date: formatDateOnly(a.session_date),
        status: a.status,
      })),
      marks: markRows.map((m) => ({
        ...m,
        test_date: formatDateOnly(m.test_date),
        obtained_marks: Number(m.obtained_marks) || 0,
        total_marks: Number(m.total_marks) || 0,
      })),
      quizzes,
      quizAttempts,
      warnings,
    });
  } catch (err) {
    console.error('teacher workspace error:', err.message);
    return res.status(500).json({ error: 'Failed to load teacher workspace.' });
  }
});

app.post('/api/teacher/materials', requireTeacher, async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'Database is not connected.' });
  const classCode = String(req.body?.classCode || '').trim().toUpperCase();
  const title = String(req.body?.title || '').trim();
  const description = String(req.body?.description || '').trim();
  const resourceUrl = String(req.body?.resourceUrl || '').trim();
  const fileName = String(req.body?.fileName || '').trim();
  const materialType = String(req.body?.materialType || 'PDF Notes').trim();
  const subject = String(req.body?.subject || '').trim();

  if (!classCode || !title) {
    return res.status(400).json({ error: 'Class code and material title are required.' });
  }
  try {
    const owned = await teacherOwnsClass(req.teacherUser.accountId, classCode);
    if (!owned) return res.status(403).json({ error: 'You are not assigned to this class.' });

    const ins = await queryDb(
      `INSERT INTO portal_materials (class_code, teacher_account_id, subject, title, description, material_type, file_name, resource_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        owned.class_code,
        req.teacherUser.accountId,
        subject || owned.subject || '',
        title.slice(0, 190),
        description,
        materialType.slice(0, 60),
        fileName.slice(0, 255),
        resourceUrl.slice(0, 500),
      ]
    );
    return res.status(201).json({ ok: true, id: Number(ins.insertId) });
  } catch (err) {
    console.error('teacher material error:', err.message);
    return res.status(500).json({ error: 'Failed to publish material.' });
  }
});

app.post('/api/teacher/assignments', requireTeacher, async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'Database is not connected.' });
  const classCode = String(req.body?.classCode || '').trim().toUpperCase();
  const title = String(req.body?.title || '').trim();
  const instructions = String(req.body?.instructions || '').trim();
  const dueDate = req.body?.dueDate ? formatDateOnly(req.body.dueDate) : null;
  const maxMarks = Math.max(1, Number(req.body?.maxMarks) || 25);
  const attachmentUrl = String(req.body?.attachmentUrl || '').trim();
  const attachmentName = String(req.body?.attachmentName || '').trim();
  const subject = String(req.body?.subject || '').trim();

  if (!classCode || !title) {
    return res.status(400).json({ error: 'Class code and assignment title are required.' });
  }
  try {
    const owned = await teacherOwnsClass(req.teacherUser.accountId, classCode);
    if (!owned) return res.status(403).json({ error: 'You are not assigned to this class.' });

    const ins = await queryDb(
      `INSERT INTO portal_assignments (class_code, teacher_account_id, subject, title, instructions, due_date, max_marks, attachment_name, attachment_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        owned.class_code,
        req.teacherUser.accountId,
        subject || owned.subject || '',
        title.slice(0, 190),
        instructions,
        dueDate || null,
        maxMarks,
        attachmentName.slice(0, 255),
        attachmentUrl.slice(0, 500),
      ]
    );
    return res.status(201).json({ ok: true, id: Number(ins.insertId) });
  } catch (err) {
    console.error('teacher assignment error:', err.message);
    return res.status(500).json({ error: 'Failed to create assignment.' });
  }
});

app.post('/api/teacher/assignments/:assignmentId/return-marks', requireTeacher, async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'Database is not connected.' });
  const assignmentId = Number(req.params.assignmentId);
  const studentAccountId = String(req.body?.studentAccountId || '').trim().toUpperCase();
  const obtainedMarks = Number(req.body?.obtainedMarks);
  const feedback = String(req.body?.feedback || '').trim();

  if (!Number.isInteger(assignmentId) || assignmentId <= 0 || !studentAccountId || Number.isNaN(obtainedMarks)) {
    return res.status(400).json({ error: 'Valid assignment ID, student ID, and marks are required.' });
  }
  try {
    const rows = await queryDb('SELECT * FROM portal_assignments WHERE id = ? LIMIT 1', [assignmentId]);
    const asn = rows[0];
    if (!asn) return res.status(404).json({ error: 'Assignment not found.' });
    const owned = await teacherOwnsClass(req.teacherUser.accountId, asn.class_code);
    if (!owned) return res.status(403).json({ error: 'You are not assigned to this class.' });

    await queryDb(
      `INSERT INTO portal_assignment_submissions
         (assignment_id, student_account_id, submission_note, obtained_marks, teacher_feedback, status, returned_at)
       VALUES (?, ?, 'Graded by Teacher', ?, ?, 'returned', NOW())
       ON DUPLICATE KEY UPDATE
         obtained_marks = VALUES(obtained_marks),
         teacher_feedback = VALUES(teacher_feedback),
         status = 'returned',
         returned_at = NOW()`,
      [assignmentId, studentAccountId, obtainedMarks, feedback]
    );

    await upsertAssessmentScore({
      classCode: asn.class_code,
      subject: asn.subject || '',
      sourceType: 'assignment',
      sourceRefId: assignmentId,
      title: `${asn.title} (Assignment)`,
      assessmentDate: new Date().toISOString().slice(0, 10),
      totalMarks: Number(asn.max_marks) || 25,
      studentAccountId,
      obtainedMarks,
      remarks: feedback,
    });

    return res.json({ ok: true });
  } catch (err) {
    console.error('return marks error:', err.message);
    return res.status(500).json({ error: 'Failed to return assignment marks.' });
  }
});

app.post('/api/teacher/quizzes', requireTeacher, async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'Database is not connected.' });
  const classCode = String(req.body?.classCode || '').trim().toUpperCase();
  const title = String(req.body?.title || '').trim();
  const instructions = String(req.body?.instructions || '').trim();
  const subject = String(req.body?.subject || '').trim();
  const timeLimitMinutes = Math.min(360, Math.max(1, Number(req.body?.timeLimitMinutes) || 15));
  const rawMode = String(req.body?.mode || 'choice').toLowerCase();
  const attemptMode = ['strict', 'normal', 'choice'].includes(rawMode) ? rawMode : 'choice';
  const rawQuestions = Array.isArray(req.body?.questions) ? req.body.questions : [];

  if (!classCode || !title || rawQuestions.length === 0) {
    return res.status(400).json({ error: 'Class code, quiz title, and at least one MCQ are required.' });
  }

  try {
    const owned = await teacherOwnsClass(req.teacherUser.accountId, classCode);
    if (!owned) return res.status(403).json({ error: 'You are not assigned to this class.' });

    const cleanQs = rawQuestions.map((q) => {
      const opts = Array.isArray(q.options) ? q.options : [];
      return {
        prompt: String(q.prompt || '').trim(),
        option_a: String(opts[0] || '').trim().slice(0, 500),
        option_b: String(opts[1] || '').trim().slice(0, 500),
        option_c: String(opts[2] || '').trim().slice(0, 500),
        option_d: String(opts[3] || '').trim().slice(0, 500),
        correct_index: Math.max(0, Math.min(3, Number(q.correctIndex) || 0)),
        marks: Math.max(1, Number(q.marks) || 1),
      };
    });
    const totalMarks = cleanQs.reduce((sum, q) => sum + q.marks, 0);

    const ins = await queryDb(
      `INSERT INTO portal_quizzes
         (class_code, teacher_account_id, subject, title, instructions, time_limit_minutes, attempt_mode, total_marks, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'published')`,
      [
        owned.class_code,
        req.teacherUser.accountId,
        subject || owned.subject || '',
        title.slice(0, 190),
        instructions,
        timeLimitMinutes,
        attemptMode,
        totalMarks,
      ]
    );
    const quizId = Number(ins.insertId);

    const createdQuestions = [];
    for (let i = 0; i < cleanQs.length; i++) {
      const qq = cleanQs[i];
      const qIns = await queryDb(
        `INSERT INTO portal_quiz_questions
           (quiz_id, sort_order, prompt, option_a, option_b, option_c, option_d, correct_index, marks)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [quizId, i, qq.prompt, qq.option_a, qq.option_b, qq.option_c, qq.option_d, qq.correct_index, qq.marks]
      );
      createdQuestions.push({ id: Number(qIns.insertId), ...qq });
    }

    const quiz = mapQuizRow(
      {
        id: quizId,
        class_code: owned.class_code,
        subject: subject || owned.subject || '',
        teacher_account_id: req.teacherUser.accountId,
        title,
        instructions,
        time_limit_minutes: timeLimitMinutes,
        attempt_mode: attemptMode,
        total_marks: totalMarks,
        status: 'published',
        created_at: new Date().toISOString(),
      },
      createdQuestions,
      true
    );
    return res.status(201).json({ ok: true, quiz });
  } catch (err) {
    console.error('create quiz error:', err.message);
    return res.status(500).json({ error: 'Failed to create quiz.' });
  }
});

app.patch('/api/teacher/quizzes/:quizId', requireTeacher, async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'Database is not connected.' });
  const quizId = Number(req.params.quizId);
  if (!Number.isInteger(quizId) || quizId <= 0) return res.status(400).json({ error: 'Invalid quiz ID.' });
  try {
    const rows = await queryDb('SELECT class_code FROM portal_quizzes WHERE id = ? LIMIT 1', [quizId]);
    if (!rows[0]) return res.status(404).json({ error: 'Quiz not found.' });
    const owned = await teacherOwnsClass(req.teacherUser.accountId, rows[0].class_code);
    if (!owned) return res.status(403).json({ error: 'You are not assigned to this class.' });

    const status = req.body?.isActive ? 'published' : 'closed';
    await queryDb('UPDATE portal_quizzes SET status = ? WHERE id = ?', [status, quizId]);
    return res.json({ ok: true, status, is_active: status === 'published' });
  } catch (err) {
    console.error('toggle quiz error:', err.message);
    return res.status(500).json({ error: 'Failed to update quiz status.' });
  }
});

app.delete('/api/teacher/quizzes/:quizId', requireTeacher, async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'Database is not connected.' });
  const quizId = Number(req.params.quizId);
  if (!Number.isInteger(quizId) || quizId <= 0) return res.status(400).json({ error: 'Invalid quiz ID.' });
  try {
    const rows = await queryDb('SELECT class_code FROM portal_quizzes WHERE id = ? LIMIT 1', [quizId]);
    if (!rows[0]) return res.status(404).json({ error: 'Quiz not found.' });
    const owned = await teacherOwnsClass(req.teacherUser.accountId, rows[0].class_code);
    if (!owned) return res.status(403).json({ error: 'You are not assigned to this class.' });

    await queryDb('DELETE FROM portal_quizzes WHERE id = ?', [quizId]);
    return res.json({ ok: true });
  } catch (err) {
    console.error('delete quiz error:', err.message);
    return res.status(500).json({ error: 'Failed to delete quiz.' });
  }
});

app.post('/api/teacher/attendance', requireTeacher, async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'Database is not connected.' });
  const classCode = String(req.body?.classCode || '').trim().toUpperCase();
  const sessionDate = formatDateOnly(req.body?.sessionDate || new Date());
  const records = Array.isArray(req.body?.records) ? req.body.records : [];
  if (!classCode || !sessionDate || records.length === 0) {
    return res.status(400).json({ error: 'Class code, session date, and attendance records are required.' });
  }
  try {
    const owned = await teacherOwnsClass(req.teacherUser.accountId, classCode);
    if (!owned) return res.status(403).json({ error: 'You are not assigned to this class.' });

    await queryDb(
      `INSERT INTO portal_attendance_sessions (class_code, session_date, marked_by_teacher_id)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE marked_by_teacher_id = VALUES(marked_by_teacher_id)`,
      [owned.class_code, sessionDate, req.teacherUser.accountId]
    );
    const sessRows = await queryDb(
      `SELECT id FROM portal_attendance_sessions WHERE class_code = ? AND session_date = ? LIMIT 1`,
      [owned.class_code, sessionDate]
    );
    const sessionId = Number(sessRows[0].id);

    const allowedStatuses = new Set(['present', 'absent', 'late', 'excused']);
    for (const r of records) {
      const sid = String(r.studentAccountId || '').trim().toUpperCase();
      const st = String(r.status || 'present').toLowerCase();
      if (!sid) continue;
      await queryDb(
        `INSERT INTO portal_attendance_records (session_id, class_code, student_account_id, status)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE status = VALUES(status)`,
        [sessionId, owned.class_code, sid, allowedStatuses.has(st) ? st : 'present']
      );
    }
    return res.json({ ok: true });
  } catch (err) {
    console.error('save attendance error:', err.message);
    return res.status(500).json({ error: 'Failed to save attendance.' });
  }
});

app.post('/api/teacher/marks', requireTeacher, async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'Database is not connected.' });
  const classCode = String(req.body?.classCode || '').trim().toUpperCase();
  const subject = String(req.body?.subject || '').trim();
  const testTitle = String(req.body?.testTitle || '').trim();
  const testDate = formatDateOnly(req.body?.testDate || new Date());
  const totalMarks = Math.max(1, Number(req.body?.totalMarks) || 25);
  const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];

  if (!classCode || !testTitle || entries.length === 0) {
    return res.status(400).json({ error: 'Class code, test title, and student scores are required.' });
  }
  try {
    const owned = await teacherOwnsClass(req.teacherUser.accountId, classCode);
    if (!owned) return res.status(403).json({ error: 'You are not assigned to this class.' });

    const ins = await queryDb(
      `INSERT INTO portal_assessments (class_code, subject, source_type, title, assessment_date, total_marks)
       VALUES (?, ?, 'test', ?, ?, ?)`,
      [owned.class_code, subject || owned.subject || '', testTitle.slice(0, 190), testDate, totalMarks]
    );
    const assessmentId = Number(ins.insertId);
    for (const item of entries) {
      const sid = String(item.studentAccountId || '').trim().toUpperCase();
      const score = Number(item.obtainedMarks);
      if (!sid || Number.isNaN(score)) continue;
      await queryDb(
        `INSERT INTO portal_assessment_scores (assessment_id, student_account_id, obtained_marks, remarks)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE obtained_marks = VALUES(obtained_marks)`,
        [assessmentId, sid, score, String(item.remarks || '').slice(0, 255)]
      );
    }
    return res.status(201).json({ ok: true, id: assessmentId });
  } catch (err) {
    console.error('save marks error:', err.message);
    return res.status(500).json({ error: 'Failed to save marks.' });
  }
});

// ---------- Student Portal Live MySQL Routes ----------
app.get('/api/student/dashboard', requireStudent, async (req, res) => {
  if (!dbPool) {
    return res.status(503).json({ error: 'Database is not connected on the server yet.' });
  }
  const studentId = String(req.studentUser.accountId || '').trim().toUpperCase();
  const warnings = [];
  try {
    const classRows = await queryDb(
      `SELECT c.class_code, c.title, c.grade, c.subject, c.teacher_account_id, c.schedule_text, c.room_note, c.status,
              u.full_name AS teacher_name
       FROM bna_class_students cs
       INNER JOIN bna_classes c ON c.class_code = cs.class_code
       LEFT JOIN users u ON UPPER(u.account_id) = UPPER(c.teacher_account_id)
       WHERE UPPER(cs.student_account_id) = ? AND c.status <> 'archived'
       ORDER BY c.created_at DESC`,
      [studentId]
    );

    if (classRows.length === 0) {
      return res.json({
        classes: [],
        materials: [],
        assignments: [],
        attendance: [],
        marks: [],
        quizzes: [],
        quizAttempts: [],
      });
    }

    const codes = classRows.map((c) => c.class_code);
    const codePh = makePlaceholders(codes);

    const [materials, assignmentRows, attRows, markRows, quizRows] = await Promise.all([
      safeAdminQuery(
        `SELECT id, class_code, subject, teacher_account_id, title, description, material_type, file_key, file_name, resource_url, created_at
         FROM portal_materials
         WHERE class_code IN (${codePh})
         ORDER BY created_at DESC`,
        codes,
        warnings,
        'portal_materials'
      ),
      safeAdminQuery(
        `SELECT a.id, a.class_code, a.subject, a.teacher_account_id, a.title, a.instructions, a.due_date, a.max_marks,
                a.attachment_key, a.attachment_name, a.attachment_url, a.created_at,
                s.submitted_at, s.submission_note, s.file_name AS submission_file_name,
                s.file_url AS submission_file_url, s.obtained_marks AS returned_marks, s.teacher_feedback
         FROM portal_assignments a
         LEFT JOIN portal_assignment_submissions s
           ON s.assignment_id = a.id AND UPPER(s.student_account_id) = ?
         WHERE a.class_code IN (${codePh})
         ORDER BY a.created_at DESC`,
        [studentId, ...codes],
        warnings,
        'portal_assignments'
      ),
      safeAdminQuery(
        `SELECT r.class_code, r.student_account_id, s.session_date, r.status
         FROM portal_attendance_records r
         INNER JOIN portal_attendance_sessions s ON s.id = r.session_id
         WHERE UPPER(r.student_account_id) = ?
         ORDER BY s.session_date ASC`,
        [studentId],
        warnings,
        'portal_attendance'
      ),
      safeAdminQuery(
        `SELECT CONCAT('as-', a.id, '-', sc.student_account_id) AS id,
                a.class_code, a.subject, sc.student_account_id,
                a.title AS test_title, a.assessment_date AS test_date,
                sc.obtained_marks, a.total_marks, a.source_type
         FROM portal_assessments a
         INNER JOIN portal_assessment_scores sc ON sc.assessment_id = a.id
         WHERE UPPER(sc.student_account_id) = ?
         ORDER BY a.assessment_date ASC`,
        [studentId],
        warnings,
        'portal_assessments'
      ),
      safeAdminQuery(
        `SELECT * FROM portal_quizzes WHERE class_code IN (${codePh}) AND status = 'published' ORDER BY created_at DESC`,
        codes,
        warnings,
        'portal_quizzes'
      ),
    ]);

    const nameById = new Map([[studentId, req.studentUser.fullName || studentId]]);
    let quizzes = [];
    let quizAttempts = [];

    if (quizRows.length > 0) {
      const qIds = quizRows.map((q) => Number(q.id));
      const qPh = makePlaceholders(qIds);
      const [questionRows, attemptRows] = await Promise.all([
        safeAdminQuery(
          `SELECT * FROM portal_quiz_questions WHERE quiz_id IN (${qPh}) ORDER BY sort_order ASC, id ASC`,
          qIds,
          warnings,
          'portal_quiz_questions'
        ),
        safeAdminQuery(
          `SELECT * FROM portal_quiz_attempts WHERE quiz_id IN (${qPh}) AND UPPER(student_account_id) = ? ORDER BY submitted_at DESC`,
          [...qIds, studentId],
          warnings,
          'portal_quiz_attempts'
        ),
      ]);
      const qsByQuiz = new Map();
      for (const qq of questionRows) {
        const key = Number(qq.quiz_id);
        if (!qsByQuiz.has(key)) qsByQuiz.set(key, []);
        qsByQuiz.get(key).push(qq);
      }
      const rawQuizById = new Map();
      for (const q of quizRows) {
        rawQuizById.set(Number(q.id), { ...q, questions: qsByQuiz.get(Number(q.id)) || [] });
      }
      // Never leak correctIndex to student browser before submission
      quizzes = quizRows.map((q) => mapQuizRow(q, qsByQuiz.get(Number(q.id)) || [], false));
      quizAttempts = attemptRows.map((att) => mapAttemptRow(att, rawQuizById, nameById));
    }

    return res.json({
      classes: classRows.map((c) => ({ ...c, teacher_name: c.teacher_name || c.teacher_account_id })),
      materials: materials.map((m) => ({ ...m, id: Number(m.id) })),
      assignments: assignmentRows.map((a) => ({
        ...a,
        id: Number(a.id),
        due_date: formatDateOnly(a.due_date),
        max_marks: Number(a.max_marks) || 25,
        returned_marks: a.returned_marks !== null && a.returned_marks !== undefined ? Number(a.returned_marks) : null,
        submission_note: a.submission_note || '',
        submission_file_name: a.submission_file_name || '',
        submission_file_url: a.submission_file_url || '',
        teacher_feedback: a.teacher_feedback || '',
      })),
      attendance: attRows.map((a) => ({
        class_code: a.class_code,
        student_account_id: a.student_account_id,
        session_date: formatDateOnly(a.session_date),
        status: a.status,
      })),
      marks: markRows.map((m) => ({
        ...m,
        test_date: formatDateOnly(m.test_date),
        obtained_marks: Number(m.obtained_marks) || 0,
        total_marks: Number(m.total_marks) || 0,
      })),
      quizzes,
      quizAttempts,
      warnings,
    });
  } catch (err) {
    console.error('student dashboard error:', err.message);
    return res.status(500).json({ error: 'Failed to load student dashboard.' });
  }
});

app.post('/api/student/assignments/:assignmentId/submit', requireStudent, async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'Database is not connected.' });
  const assignmentId = Number(req.params.assignmentId);
  const studentId = String(req.studentUser.accountId || '').trim().toUpperCase();
  const submissionNote = String(req.body?.submissionNote || 'Submitted').trim();
  const fileName = String(req.body?.fileName || '').trim();
  const fileUrl = String(req.body?.fileUrl || '').trim();

  if (!Number.isInteger(assignmentId) || assignmentId <= 0) {
    return res.status(400).json({ error: 'Invalid assignment ID.' });
  }
  try {
    const rows = await queryDb('SELECT class_code FROM portal_assignments WHERE id = ? LIMIT 1', [assignmentId]);
    if (!rows[0]) return res.status(404).json({ error: 'Assignment not found.' });
    const enrolled = await studentInClass(studentId, rows[0].class_code);
    if (!enrolled) return res.status(403).json({ error: 'You are not enrolled in this class.' });

    await queryDb(
      `INSERT INTO portal_assignment_submissions (assignment_id, student_account_id, submission_note, file_name, file_url, status, submitted_at)
       VALUES (?, ?, ?, ?, ?, 'submitted', NOW())
       ON DUPLICATE KEY UPDATE
         submission_note = VALUES(submission_note),
         file_name = IF(VALUES(file_name) <> '', VALUES(file_name), file_name),
         file_url = IF(VALUES(file_url) <> '', VALUES(file_url), file_url),
         submitted_at = NOW()`,
      [assignmentId, studentId, submissionNote, fileName.slice(0, 255), fileUrl.slice(0, 500)]
    );
    return res.json({ ok: true });
  } catch (err) {
    console.error('student submission error:', err.message);
    return res.status(500).json({ error: 'Failed to submit assignment.' });
  }
});

app.post('/api/student/quizzes/:quizId/attempt', requireStudent, async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'Database is not connected.' });
  const quizId = Number(req.params.quizId);
  const studentId = String(req.studentUser.accountId || '').trim().toUpperCase();
  if (!Number.isInteger(quizId) || quizId <= 0) {
    return res.status(400).json({ error: 'Invalid quiz ID.' });
  }
  try {
    const qRows = await queryDb('SELECT * FROM portal_quizzes WHERE id = ? LIMIT 1', [quizId]);
    const quiz = qRows[0];
    if (!quiz) return res.status(404).json({ error: 'Quiz not found.' });
    if (quiz.status !== 'published') return res.status(403).json({ error: 'This quiz is closed.' });

    const enrolled = await studentInClass(studentId, quiz.class_code);
    if (!enrolled) return res.status(403).json({ error: 'You are not enrolled in this class.' });

    const questions = await queryDb(
      `SELECT * FROM portal_quiz_questions WHERE quiz_id = ? ORDER BY sort_order ASC, id ASC`,
      [quizId]
    );
    const answers = req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : {};
    let obtained = 0;
    let totalMarks = 0;
    let correctCount = 0;
    for (const qq of questions) {
      const qMarks = Number(qq.marks) || 1;
      totalMarks += qMarks;
      const picked = answers[String(qq.id)];
      if (picked !== undefined && Number(picked) === Number(qq.correct_index)) {
        obtained += qMarks;
        correctCount += 1;
      }
    }
    const percentage = totalMarks > 0 ? Math.round((obtained / totalMarks) * 100) : 0;
    const violated = Boolean(req.body?.tabSwitchViolated);
    const timedOut = Boolean(req.body?.timedOut);
    const modeUsed = String(req.body?.modeUsed || (quiz.attempt_mode === 'strict' ? 'strict' : 'normal')).toLowerCase() === 'strict' ? 'strict' : 'normal';
    const reason = violated ? 'tab_switch' : timedOut ? 'timed_out' : null;
    const durationSeconds = Math.max(0, Number(req.body?.timeTakenSeconds) || 0);

    const hasRecCols = await hasAttemptRecordingColumns();
    let attemptId = 0;
    if (hasRecCols) {
      const ins = await queryDb(
        `INSERT INTO portal_quiz_attempts
           (quiz_id, student_account_id, mode_used, answers_json, obtained_marks, total_marks, percentage, tab_switch_violated, auto_submitted_reason, duration_seconds,
            recording_key, recording_name, recording_mime, recording_size_bytes, recording_duration_seconds, recording_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          quizId,
          studentId,
          modeUsed,
          JSON.stringify(answers),
          obtained,
          totalMarks,
          percentage,
          violated ? 1 : 0,
          reason,
          durationSeconds,
          req.body?.recording_key ? String(req.body.recording_key).slice(0, 190) : null,
          String(req.body?.recording_name || '').slice(0, 255),
          String(req.body?.recording_mime || 'video/webm').slice(0, 120),
          Math.max(0, Number(req.body?.recording_size_bytes) || 0),
          Math.max(0, Number(req.body?.recording_duration_seconds) || 0),
          ['none', 'recorded', 'camera_denied', 'error'].includes(String(req.body?.recording_status))
            ? String(req.body.recording_status)
            : 'none',
        ]
      );
      attemptId = Number(ins.insertId);
    } else {
      const ins = await queryDb(
        `INSERT INTO portal_quiz_attempts
           (quiz_id, student_account_id, mode_used, answers_json, obtained_marks, total_marks, percentage, tab_switch_violated, auto_submitted_reason, duration_seconds)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          quizId,
          studentId,
          modeUsed,
          JSON.stringify(answers),
          obtained,
          totalMarks,
          percentage,
          violated ? 1 : 0,
          reason,
          durationSeconds,
        ]
      );
      attemptId = Number(ins.insertId);
    }

    await upsertAssessmentScore({
      classCode: quiz.class_code,
      subject: quiz.subject || '',
      sourceType: 'quiz',
      sourceRefId: quizId,
      title: `${quiz.title} (Quiz)`,
      assessmentDate: new Date().toISOString().slice(0, 10),
      totalMarks: totalMarks || 1,
      studentAccountId: studentId,
      obtainedMarks: obtained,
    });

    const attempt = {
      id: attemptId,
      quiz_id: quizId,
      class_code: quiz.class_code,
      student_account_id: studentId,
      student_name: req.studentUser.fullName || studentId,
      mode_used: modeUsed,
      obtained_marks: obtained,
      total_marks: totalMarks,
      percentage,
      correct_count: correctCount,
      total_questions: questions.length,
      tab_switch_violated: violated,
      status: violated ? 'stopped_tab_switch' : timedOut ? 'timed_out' : 'completed',
      time_taken_seconds: durationSeconds,
      recording_key: req.body?.recording_key || '',
      recording_name: req.body?.recording_name || '',
      recording_mime: req.body?.recording_mime || 'video/webm',
      recording_size_bytes: Number(req.body?.recording_size_bytes) || 0,
      recording_duration_seconds: Number(req.body?.recording_duration_seconds) || 0,
      recording_status: req.body?.recording_status || 'none',
      answers,
      submitted_at: new Date().toISOString(),
    };
    return res.status(201).json({ ok: true, attempt });
  } catch (err) {
    console.error('submit quiz attempt error:', err.message);
    return res.status(500).json({ error: 'Failed to submit quiz attempt.' });
  }
});

// Bounded public LLM usage prevents an anonymous traffic spike from consuming
// all provider capacity. Verified local responses remain available when capped.
let publicAiWindow = 0;
let publicAiCalls = 0;
let publicAiPreferredModel = GROQ_MODEL;
async function generatePublicBnaText({system,input}) {
  const windowId = Math.floor(Date.now()/60000);
  if(windowId!==publicAiWindow){ publicAiWindow=windowId; publicAiCalls=0; }
  if(publicAiCalls>=60)throw new Error('Public model capacity reached');
  publicAiCalls++;
  let model=publicAiPreferredModel;
  const request=async (id)=>fetch('https://api.groq.com/openai/v1/chat/completions', {
    method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${GROQ_API_KEY}`},
    signal:AbortSignal.timeout(12000),
    body:JSON.stringify({ model:id,temperature:0.3,max_completion_tokens:id.startsWith('openai/gpt-oss')?1000:500,
      ...(id.startsWith('openai/gpt-oss')?{reasoning_effort:'low'}:{}),
      response_format:{type:'json_object'},messages:[{role:'system',content:system},{role:'user',content:input}] })
  });
  let upstream=await request(model);
  // A retired/unavailable configured model must not silently turn this into a
  // scripted bot. Use a current economical model on the same provider/key only
  // on a model-not-found response. Existing signed-in AI model is untouched.
  if(upstream.status===404&&model!=='openai/gpt-oss-20b'){
    console.warn('Public AI configured model unavailable: 404');
    model='openai/gpt-oss-20b';
    upstream=await request(model);
  }
  if(!upstream.ok){
    let code='';
    try{const body=await upstream.json(); const candidate=body?.error?.code; if(typeof candidate==='string'&&/^[a-z0-9_-]{1,60}$/i.test(candidate))code=candidate;}catch{}
    console.warn(`Public AI upstream HTTP ${upstream.status}${code?' ('+code+')':''}`);
    throw new Error(`Public model status ${upstream.status}`);
  }
  const body=await upstream.json();
  publicAiPreferredModel=model;
  return {text:body?.choices?.[0]?.message?.content||'',model};
}

// Secure Server-Side BNA AI Proxy (Role & ID verified server-side only)
async function handleBnaAiRequest(req, res) {
  const incomingMessages = Array.isArray(req.body?.messages) ? req.body.messages.slice(-16) : [];
  const cleanMessages = incomingMessages
    .filter((m) => m && typeof m.content === 'string' && m.content.trim())
    .map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content.trim().slice(0, 4000),
    }));

  if (cleanMessages.length === 0) {
    return res.status(400).json({ error: 'Provide at least one message.' });
  }

  // Strictly verify identity via Bearer token; never trust client-supplied role/ID!
  const verifiedUser = await resolveSessionFromHeader(req);
  const pathname = String(req.body?.pathname || '/').slice(0, 120);
  if (verifiedUser?.role === 'student' && !mustUsePublicMode(verifiedUser, pathname)) {
    res.set('Cache-Control', 'private, no-store');
    return res.json({reply:'Open the BNA AI Mentor in your student portal for secure learning support.', identityMode:'student-protected'});
  }
  if (mustUsePublicMode(verifiedUser, pathname) || !adultStaffGroqEligible(verifiedUser,process.env.BNA_GROQ_VERIFIED_ADULT_STAFF_IDS)) {
    // The public model receives only approved facts and a bounded, redacted
    // visitor conversation; no private system prompt, identity or corpus.
    res.set('Cache-Control', 'no-store');
    const publicReply = await getPublicAiReply({ messages: cleanMessages, queryDb,
      generate: undefined });
    return res.json(publicReply);
  }
  if (verifiedUser?.role === 'student') {
    res.set('Cache-Control', 'private, no-store');
    return res.json({reply:'Open BNA AI Practice in your student portal for teacher-reviewed learning content. Availability depends on your active class and teacher approval.', identityMode:'student-protected'});
  }
  if (!GROQ_API_KEY) {
    return res.status(503).json({ error: 'AI provider is not configured.', setupRequired: true });
  }
  const systemPrompt = buildServerRolePrompt({
    verifiedUser,
    pathname,
    basePrompt: typeof req.body?.systemPrompt === 'string' ? req.body.systemPrompt.slice(0, 3500) : '',
  });

  try {
    const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${GROQ_API_KEY}`,
      },
      body: JSON.stringify({
        model: GROQ_MODEL,
        temperature: 0.45,
        max_tokens: 900,
        messages: [{ role: 'system', content: systemPrompt }, ...cleanMessages],
      }),
    });

    const data = await groqRes.json().catch(() => ({}));
    if (!groqRes.ok) {
      console.error('Groq upstream error:', groqRes.status);
      return res.status(502).json({ error: 'AI provider returned an error. Verify GROQ_API_KEY in server .env.' });
    }

    const reply = data?.choices?.[0]?.message?.content || 'I could not generate a response right now.';

    if (dbPool) {
      const promptChars = cleanMessages.reduce((s, m) => s + m.content.length, 0);
      queryDb(
        `INSERT INTO ai_chat_logs (account_role, account_code, page_path, prompt_chars, reply_chars, provider)
         VALUES (?, ?, ?, ?, ?, 'groq')`,
        [verifiedUser ? verifiedUser.role : 'guest', verifiedUser?.accountId || null, pathname, promptChars, reply.length]
      ).catch(() => {});
    }

    return res.json({
      reply,
      identityMode: verifiedUser ? `${verifiedUser.role}:${verifiedUser.accountId}` : 'guest',
    });
  } catch (err) {
    console.error('bna-ai error:', err.message);
    return res.status(502).json({ error: 'Unable to reach AI provider.' });
  }
}

// Academic routes use active DB-backed identity and are separately disabled by default.
registerAcademicPrivate(app, {
  queryDb, withTransaction:academicTransaction, hasDb: () => Boolean(dbPool),
  enabled: () => process.env.BNA_ACADEMIC_STUDENT_ENABLED === 'true',
  reviewEnabled: () => process.env.BNA_ACADEMIC_REVIEW_ENABLED === 'true',
  onPracticeReveal: async ({attemptHash,userId,classCode})=>{if(process.env.BNA_STUDENT_TUTOR_ENABLED==='true')try{await queryDb('INSERT INTO academic_tutor_practice_locks(attempt_hash,user_id,class_code,conversation_id,revealed_at) VALUES(?,?,?,\'00000000-0000-0000-0000-000000000000\',NOW()) ON DUPLICATE KEY UPDATE revealed_at=COALESCE(revealed_at,NOW())',[attemptHash,userId,classCode]);}catch{ /* Existing verified reveal remains available; missing journal keeps model blocked until expiry. */ }},
});
// Independent Luna student tutor; requires verified consent and explicit safety readiness. No fallback to public AI.
const lunaTutor = createLunaTutorProvider({apiKey:process.env.BNA_STUDENT_OPENAI_API_KEY});
const qwenGuardrail=createSingaporeGuardrail({accessKeyId:process.env.BNA_QWEN_GUARD_ACCESS_KEY_ID,accessKeySecret:process.env.BNA_QWEN_GUARD_ACCESS_KEY_SECRET,policyVerified:process.env.BNA_QWEN_GUARDRAIL_POLICY_VERIFIED==='true',billingApproved:process.env.BNA_QWEN_GUARDRAIL_BILLING_APPROVED==='true'});
const qwenTutor=createQwenTutorProvider({apiKey:process.env.BNA_QWEN_MODEL_STUDIO_API_KEY,workspaceId:process.env.BNA_QWEN_WORKSPACE_ID,internationalVerified:process.env.BNA_QWEN_INTERNATIONAL_WORKSPACE_VERIFIED==='true',freeQuotaOnlyVerified:process.env.BNA_QWEN_FREE_QUOTA_ONLY_VERIFIED==='true',guardrail:qwenGuardrail,studentPolicyVerified:process.env.BNA_QWEN_STUDENT_PILOT_ENABLED==='true'&&process.env.BNA_QWEN_STUDENT_TERMS_VERIFIED==='true'&&process.env.BNA_QWEN_WORKSPACE_ZDR_VERIFIED==='true'&&process.env.BNA_QWEN_GUARDRAIL_STUDENT_PRIVACY_VERIFIED==='true'});
const activeTutor=selectTutorProvider(process.env.BNA_STUDENT_TUTOR_PROVIDER,{luna:lunaTutor,qwen:qwenTutor});
registerAcademicTutor(app,{queryDb,withTransaction:academicTransaction,hasDb:()=>Boolean(dbPool),enabled:()=>process.env.BNA_STUDENT_TUTOR_ENABLED==='true',safetyReady:()=>process.env.BNA_STUDENT_TUTOR_SAFETY_READY==='true',dataPolicyReady:()=>process.env.BNA_STUDENT_TUTOR_DATA_POLICY_VERIFIED==='true',minorPrivacyReady:()=>process.env.BNA_STUDENT_TUTOR_MINOR_ZDR_VERIFIED==='true',practiceEnabled:()=>process.env.BNA_ACADEMIC_STUDENT_ENABLED==='true',getProvider:()=>activeTutor,dailyLimit:process.env.BNA_STUDENT_TUTOR_DAILY_LIMIT===undefined?10:Number(process.env.BNA_STUDENT_TUTOR_DAILY_LIMIT),monthlyBudget:process.env.BNA_STUDENT_TUTOR_MONTHLY_MICRO_USD===undefined?5000000:Number(process.env.BNA_STUDENT_TUTOR_MONTHLY_MICRO_USD)});
registerTutorConsentReview(app,{queryDb,withTransaction:academicTransaction,enabled:()=>Boolean(dbPool)&&process.env.BNA_TUTOR_CONSENT_REVIEW_ENABLED==='true'});
registerLearningPlanFeature(app,{queryDb,withTransaction:academicTransaction,enabled:()=>Boolean(dbPool)&&process.env.BNA_LEARNING_PLAN_ENABLED==='true'});
registerAptitudeMentor(app,{queryDb,withTransaction:academicTransaction,enabled:()=>Boolean(dbPool)&&process.env.BNA_APTITUDE_TASK_MENTOR_ENABLED==='true',teacherEnabled:()=>Boolean(dbPool)&&process.env.BNA_APTITUDE_TEACHER_PLAN_ENABLED==='true'});
const generationEnabled=()=>Boolean(dbPool)&&process.env.BNA_GENERATED_PRACTICE_ENABLED==='true'&&process.env.BNA_GENERATED_PRACTICE_PROVIDER_APPROVED==='true'&&process.env.BNA_STUDENT_TUTOR_DATA_POLICY_VERIFIED==='true'&&process.env.BNA_STUDENT_TUTOR_SAFETY_READY==='true'&&activeTutor.configured&&(activeTutor.model!=='qwen3.8-flash'||process.env.BNA_QWEN_SYNTHETIC_STAGE_VERIFIED==='true'&&process.env.BNA_QWEN_SYNTHETIC_GENERATION_APPROVED==='true');
registerGeneratedPracticeFeature(app,{queryDb,withTransaction:academicTransaction,enabled:generationEnabled,provider:activeTutor,authorizeGeneration:async(info)=>generationEnabled()&&(activeTutor.model!=='qwen3.8-flash'||/^SYNTH-[A-Za-z0-9_-]{1,100}$/.test(info.classCode)&&String(process.env.BNA_QWEN_SYNTHETIC_CLASS_CODES||'').split(',').map(x=>x.trim()).includes(info.classCode)),screenOutput:async({items,keys})=>{const text=JSON.stringify({items:items.map(i=>({stem:i.stem,options:i.options})),keys:keys.map(k=>({answer:k.answer,explanation:k.explanation}))});return generationEnabled()&&!privacyRisk(text)&&!safetyRisk(text)&&await (activeTutor.moderateGeneratedOutput?activeTutor.moderateGeneratedOutput(text):activeTutor.moderate(text,'output'));},budgetPolicy:{dailyLimitMicroUsd:20000,reserveMicroUsd:activeTutor.generationReservationMicroUsd??TURN_RESERVATION_MICRO_USD,monthlyLimitMicroUsd:process.env.BNA_STUDENT_TUTOR_MONTHLY_MICRO_USD===undefined?5000000:Number(process.env.BNA_STUDENT_TUTOR_MONTHLY_MICRO_USD)}});
app.post('/api/public-assistant/message', (req, res) => {
  req.body = { messages: req.body?.messages, pathname: '/' };
  return handleBnaAiRequest(req, res);
});
app.post('/api/bna-ai', handleBnaAiRequest);
app.post('/api/ai/chat', handleBnaAiRequest);

// ---------- Cached index.html Template & Zero-Dependency Gzip Helper ----------
let indexHtmlCache = { mtimeMs: 0, html: '' };
function getCachedIndexHtml(indexPath) {
  try {
    const stat = fs.statSync(indexPath);
    if (!indexHtmlCache.html || stat.mtimeMs !== indexHtmlCache.mtimeMs) {
      indexHtmlCache = { mtimeMs: stat.mtimeMs, html: fs.readFileSync(indexPath, 'utf8') };
    }
    return indexHtmlCache.html;
  } catch {
    return indexHtmlCache.html || '';
  }
}

function sendGzipped(req, res, statusCode, contentType, bodyString, cacheControl = '') {
  res.setHeader('Content-Type', contentType);
  res.setHeader('Vary', 'Accept-Encoding');
  if (cacheControl) res.setHeader('Cache-Control', cacheControl);
  const acceptEnc = String(req.headers['accept-encoding'] || '');
  if (acceptEnc.includes('gzip') && bodyString.length > 1024) {
    zlib.gzip(Buffer.from(bodyString, 'utf8'), { level: 5 }, (err, compressed) => {
      if (err) {
        return res.status(statusCode).send(bodyString);
      }
      res.setHeader('Content-Encoding', 'gzip');
      return res.status(statusCode).send(compressed);
    });
    return;
  }
  res.status(statusCode).send(bodyString);
}

// ---------- Stale-While-Revalidate Snapshot for SSR SEO & Sitemap ----------
let seoSnapshotCache = { ts: 0, data: null, refreshing: null };
const SEO_CACHE_TTL_MS = 120_000;

function refreshSeoDbSnapshot() {
  if (seoSnapshotCache.refreshing) return seoSnapshotCache.refreshing;
  if (!dbPool) {
    const empty = { blogPosts: [], pastPapers: [], resources: [], blueprints: [], publicFiles: [] };
    seoSnapshotCache = { ts: Date.now(), data: empty, refreshing: null };
    return Promise.resolve(empty);
  }
  const job = Promise.all([
    queryDb(
      "SELECT slug, title, excerpt, status, updated_at FROM blog_posts WHERE status = 'published' ORDER BY updated_at DESC LIMIT 300"
    ).catch(() => []),
    queryDb(
      "SELECT paper_category, grade, subject, year, paper_type, paper_label, file_url, audio_url, status, updated_at FROM past_papers WHERE status IN ('ready', 'available', 'published') ORDER BY year DESC, updated_at DESC"
    ).catch(() => []),
    queryDb(
      "SELECT title, grade, subject, price, preview_url, status, updated_at FROM resources WHERE status IN ('ready', 'available', 'published') ORDER BY updated_at DESC"
    ).catch(() => []),
    queryDb(
      "SELECT title, grade, subject, price, preview_url, status, updated_at FROM blueprints WHERE status IN ('ready', 'available', 'published') ORDER BY updated_at DESC"
    ).catch(() => []),
    queryDb(
      "SELECT storage_key, mime_type, updated_at FROM bna_file_store WHERE scope = 'public' AND (mime_type LIKE 'application/pdf%' OR mime_type LIKE 'audio/%' OR storage_key LIKE '%.pdf' OR storage_key LIKE '%.mp3' OR storage_key LIKE '%.wav' OR storage_key LIKE '%.ogg' OR storage_key LIKE '%.m4a' OR storage_key LIKE '%.aac') ORDER BY updated_at DESC"
    ).catch(() => []),
  ])
    .then(([blogPosts, pastPapers, resources, blueprints, publicFiles]) => {
      const data = {
        blogPosts: blogPosts || [],
        pastPapers: pastPapers || [],
        resources: resources || [],
        blueprints: blueprints || [],
        publicFiles: publicFiles || [],
      };
      seoSnapshotCache = { ts: Date.now(), data, refreshing: null };
      return data;
    })
    .catch(() => {
      seoSnapshotCache.refreshing = null;
      return seoSnapshotCache.data || { blogPosts: [], pastPapers: [], resources: [], blueprints: [], publicFiles: [] };
    });

  seoSnapshotCache.refreshing = job;
  return job;
}

async function getSeoDbSnapshot() {
  const now = Date.now();
  if (seoSnapshotCache.data) {
    if (now - seoSnapshotCache.ts >= SEO_CACHE_TTL_MS) {
      // Return cached data immediately while refreshing in the background
      refreshSeoDbSnapshot();
    }
    return seoSnapshotCache.data;
  }
  return refreshSeoDbSnapshot();
}

function resolveCanonicalBaseUrl(req) {
  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase()
    .split(':')[0];
  if (rawHost === 'bnaeducation.org' || rawHost === 'www.bnaeducation.org') {
    return 'https://bnaeducation.org';
  }
  const configured = APP_URL ? APP_URL.split(',')[0].trim() : '';
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/^https?:\/\/www\.bnaeducation\.org/i, 'https://bnaeducation.org');
  }
  return 'https://bnaeducation.org';
}

function maxValidDate(dates) {
  let latest = null;
  for (const d of dates) {
    if (!d) continue;
    const t = new Date(d);
    if (!Number.isNaN(t.getTime()) && (!latest || t > latest)) {
      latest = t;
    }
  }
  return latest;
}

// ---------- Dynamic Live Sitemap XML (Canonical URLs, Subject Pages & Public PDFs) ----------
app.get('/sitemap.xml', async (req, res) => {
  if (!dbPool) {
    const fallbackPath = path.resolve(DIST_DIR, 'sitemap.xml');
    if (fallbackPath.startsWith(DIST_DIR + path.sep) && fs.existsSync(fallbackPath)) {
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      return res.sendFile(fallbackPath);
    }
    return res.status(503).send('Sitemap unavailable.');
  }
  try {
    const settingsRows = await queryDb(
      "SELECT setting_value FROM site_settings WHERE setting_key = 'site_domain' LIMIT 1"
    ).catch(() => []);
    const configuredDomain = String(settingsRows?.[0]?.setting_value || '').trim();
    const baseUrl = configuredDomain
      ? (/^https?:\/\//i.test(configuredDomain) ? configuredDomain : `https://${configuredDomain}`)
          .replace(/^https?:\/\/www\.bnaeducation\.org/i, 'https://bnaeducation.org')
      : resolveCanonicalBaseUrl(req);

    const { blogPosts, pastPapers, resources, blueprints, publicFiles } = await getSeoDbSnapshot();
    const subjectRoutes = extractSubjectRoutes(pastPapers);

    const routeLastModMap = {
      '/past-papers': maxValidDate(pastPapers.map((r) => r.updated_at)),
      '/resources': maxValidDate(resources.map((r) => r.updated_at)),
      '/blueprints': maxValidDate(blueprints.map((r) => r.updated_at)),
      '/solved-past-papers': maxValidDate(blueprints.map((r) => r.updated_at)),
      '/blog': maxValidDate(blogPosts.map((r) => r.updated_at)),
    };
    Object.entries(CLASS_META).forEach(([classSlug, meta]) => {
      const yearlyRows = pastPapers.filter(
        (r) => r.grade === meta.grade && String(r.paper_category || '').toLowerCase() !== 'model'
      );
      const modelRows = pastPapers.filter(
        (r) => r.grade === meta.grade && String(r.paper_category || '').toLowerCase() === 'model'
      );
      routeLastModMap[`/past-papers/${classSlug}`] = maxValidDate(yearlyRows.map((r) => r.updated_at));
      routeLastModMap[`/model-papers/${classSlug}`] = maxValidDate(modelRows.map((r) => r.updated_at));
    });

    const fileUrls = [
      ...pastPapers
        .flatMap((r) => [
          r.file_url ? { url: r.file_url, updatedAt: r.updated_at, priority: '0.88', changefreq: 'monthly' } : null,
          r.audio_url ? { url: r.audio_url, updatedAt: r.updated_at, priority: '0.8', changefreq: 'monthly' } : null,
        ])
        .filter(Boolean),
      ...resources
        .filter((r) => r.preview_url && !/^(db:\/\/|blob:|data:)/i.test(String(r.preview_url)))
        .map((r) => ({ url: r.preview_url, updatedAt: r.updated_at, priority: '0.75', changefreq: 'monthly' })),
      ...blueprints
        .filter((r) => r.preview_url && !/^(db:\/\/|blob:|data:)/i.test(String(r.preview_url)))
        .map((r) => ({ url: r.preview_url, updatedAt: r.updated_at, priority: '0.75', changefreq: 'monthly' })),
      ...publicFiles
        .filter((f) => f?.storage_key)
        .map((f) => ({
          url: `/files/${f.storage_key}`,
          updatedAt: f.updated_at,
          priority: String(f.storage_key).toLowerCase().endsWith('.pdf') ? '0.88' : '0.8',
          changefreq: 'monthly',
        })),
    ];

    const defaultLastMod = maxValidDate([
      ...pastPapers.map((r) => r.updated_at),
      ...resources.map((r) => r.updated_at),
      ...blueprints.map((r) => r.updated_at),
      ...blogPosts.map((r) => r.updated_at),
      ...publicFiles.map((r) => r.updated_at),
    ]);

    const xml = buildSitemapXml({
      baseUrl: baseUrl || 'https://bnaeducation.org',
      blogPosts,
      subjectRoutes,
      fileUrls,
      routeLastModMap,
      defaultLastMod,
    });
    return sendGzipped(req, res, 200, 'application/xml; charset=utf-8', xml, 'public, max-age=1800');
  } catch (err) {
    console.error('dynamic sitemap error:', err.message);
    const fallbackPath = path.resolve(DIST_DIR, 'sitemap.xml');
    if (fallbackPath.startsWith(DIST_DIR + path.sep) && fs.existsSync(fallbackPath)) {
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      return res.sendFile(fallbackPath);
    }
    return res.status(500).send('Unable to generate sitemap.');
  }
});

// ---------- Agent Readiness: llms.txt, MCP Server Card (SEP-1649) & Read-Only MCP Endpoint ----------
const CONTENT_SIGNAL_VALUE = 'search=yes, ai-input=yes, ai-train=no';

function buildAgentLinkHeaders(reqPath) {
  const clean = String(reqPath || '/').replace(/\/+$/, '') || '/';
  const mdPath = clean === '/' ? '/?format=md' : `${clean}?format=md`;
  return [
    '</llms.txt>; rel="alternate"; type="text/plain"; title="LLM Site Guide"',
    `<${mdPath}>; rel="alternate"; type="text/markdown"; title="Markdown Representation"`,
    '</.well-known/mcp/server-card.json>; rel="describedby"; type="application/json"; title="MCP Server Card"',
    '</sitemap.xml>; rel="sitemap"; type="application/xml"',
  ].join(', ');
}

app.get('/llms.txt', async (req, res) => {
  try {
    const snapshot = await getSeoDbSnapshot();
    const baseUrl = resolveCanonicalBaseUrl(req);
    const txt = buildDynamicLlmsTxt({
      baseUrl,
      pastPapers: snapshot.pastPapers,
      blueprints: snapshot.blueprints,
      blogPosts: snapshot.blogPosts,
    });
    res.setHeader('Content-Signal', CONTENT_SIGNAL_VALUE);
    return sendGzipped(req, res, 200, 'text/plain; charset=utf-8', txt, 'public, max-age=1800');
  } catch {
    const fallbackPath = path.resolve(DIST_DIR, 'llms.txt');
    if (fallbackPath.startsWith(DIST_DIR + path.sep) && fs.existsSync(fallbackPath)) {
      res.setHeader('Content-Signal', CONTENT_SIGNAL_VALUE);
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      return res.sendFile(fallbackPath);
    }
    return res.status(404).send('llms.txt unavailable.');
  }
});

app.get('/.well-known/mcp/server-card.json', (req, res) => {
  const baseUrl = resolveCanonicalBaseUrl(req);
  res.setHeader('Content-Signal', CONTENT_SIGNAL_VALUE);
  res.setHeader('Cache-Control', 'public, max-age=3600');
  return res.json({
    $schema: 'https://static.modelcontextprotocol.io/schemas/2025-12-11/server-card.schema.json',
    serverInfo: {
      name: 'brilliance-nexus-academy',
      title: 'Brilliance Nexus Academy — AKUEB Study Archive',
      version: '1.0.0',
      description:
        'Public read-only MCP server for Brilliance Nexus Academy (bnaeducation.org). Search AKUEB (AKU-EB) past papers, model papers, solved blueprints, and study guides for Classes 9-12.',
    },
    name: 'brilliance-nexus-academy',
    version: '1.0.0',
    url: `${baseUrl}/api/mcp`,
    endpoint: `${baseUrl}/api/mcp`,
    protocolVersion: '2025-03-26',
    transport: {
      type: 'streamable-http',
      endpoint: `${baseUrl}/api/mcp`,
    },
    documentationUrl: `${baseUrl}/llms.txt`,
    contact: {
      email: 'bna.online.education@gmail.com',
      telephone: '+923162527814',
      url: `${baseUrl}/about`,
    },
    capabilities: {
      tools: { listChanged: false },
      resources: { subscribe: false, listChanged: false },
      prompts: { listChanged: false },
    },
    tools: [
      {
        name: 'list_classes',
        description:
          'List available AKUEB (AKU-EB) classes (Classes 9-12 / SSC-I to HSSC-II) and their canonical archive URLs.',
        inputSchema: { type: 'object', properties: {} },
      },
      {
        name: 'search_past_papers',
        description:
          'Search published AKUEB past papers and model papers by grade, subject, year, or paper type.',
        inputSchema: {
          type: 'object',
          properties: {
            grade: { type: 'string', description: 'SSC I, SSC II, HSSC I, or HSSC II' },
            subject: { type: 'string', description: 'e.g. Mathematics, Biology, English' },
            year: { type: 'number', description: 'e.g. 2025' },
            paperType: { type: 'string', description: 'Paper I or Paper II' },
          },
        },
      },
      {
        name: 'get_site_info',
        description:
          'Get Brilliance Nexus Academy contact details, canonical links, study hubs, and catalog summary.',
        inputSchema: { type: 'object', properties: {} },
      },
    ],
    authentication: { required: false, type: 'none' },
  });
});

app.post('/api/mcp', async (req, res) => {
  const { jsonrpc = '2.0', id = null, method, params = {} } = req.body || {};
  const baseUrl = resolveCanonicalBaseUrl(req);
  if (method === 'initialize') {
    return res.json({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2025-03-26',
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'brilliance-nexus-academy', version: '1.0.0' },
      },
    });
  }
  if (method === 'notifications/initialized') {
    return res.status(204).end();
  }
  if (method === 'tools/list') {
    return res.json({
      jsonrpc: '2.0',
      id,
      result: {
        tools: [
          {
            name: 'list_classes',
            description: 'List AKUEB classes (9-12) and canonical URLs.',
            inputSchema: { type: 'object', properties: {} },
          },
          {
            name: 'search_past_papers',
            description: 'Search published AKUEB past papers and model papers.',
            inputSchema: {
              type: 'object',
              properties: {
                grade: { type: 'string' },
                subject: { type: 'string' },
                year: { type: 'number' },
                paperType: { type: 'string' },
              },
            },
          },
          {
            name: 'get_site_info',
            description: 'Get BNA contact info and canonical study hub URLs.',
            inputSchema: { type: 'object', properties: {} },
          },
        ],
      },
    });
  }
  if (method === 'tools/call') {
    const toolName = String(params?.name || '');
    const args = params?.arguments || {};
    const snapshot = await getSeoDbSnapshot();
    if (toolName === 'list_classes') {
      const classes = Object.entries(CLASS_META).map(([slug, m]) => ({
        class: m.titleLabel,
        ssc: m.ssc,
        grade: m.grade,
        pastPapersUrl: `${baseUrl}/past-papers/${slug}`,
        modelPapersUrl: `${baseUrl}/model-papers/${slug}`,
      }));
      return res.json({
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: JSON.stringify({ classes }, null, 2) }] },
      });
    }
    if (toolName === 'search_past_papers') {
      const gradeQ = String(args.grade || '').trim().toLowerCase();
      const subjQ = String(args.subject || '').trim().toLowerCase();
      const yearQ = args.year ? Number(args.year) : null;
      const typeQ = String(args.paperType || '').trim().toLowerCase();
      const matches = (snapshot.pastPapers || [])
        .filter((p) => {
          if (gradeQ && String(p.grade || '').toLowerCase() !== gradeQ) return false;
          if (subjQ && !String(p.subject || '').toLowerCase().includes(subjQ)) return false;
          if (yearQ && Number(p.year) !== yearQ) return false;
          if (typeQ && !String(p.paper_type || '').toLowerCase().includes(typeQ)) return false;
          return true;
        })
        .slice(0, 30)
        .map((p) => ({
          grade: p.grade,
          subject: p.subject,
          year: p.year,
          paperType: p.paper_type,
          category: p.paper_category === 'model' ? 'model' : 'yearly',
          fileUrl: p.file_url && String(p.file_url).startsWith('/') ? `${baseUrl}${p.file_url}` : p.file_url || '',
        }));
      return res.json({
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: JSON.stringify({ count: matches.length, papers: matches }, null, 2) }] },
      });
    }
    if (toolName === 'get_site_info') {
      const info = {
        name: 'Brilliance Nexus Academy',
        url: baseUrl,
        email: 'bna.online.education@gmail.com',
        telephone: '+923162527814',
        youtube: 'https://www.youtube.com/@bna.education',
        hubs: {
          akueb: `${baseUrl}/akueb`,
          pastPapers: `${baseUrl}/past-papers`,
          solvedPastPapers: `${baseUrl}/solved-past-papers`,
          blueprints: `${baseUrl}/blueprints`,
          resources: `${baseUrl}/resources`,
          about: `${baseUrl}/about`,
          enrollment: `${baseUrl}/enrollment`,
          llmsTxt: `${baseUrl}/llms.txt`,
          sitemap: `${baseUrl}/sitemap.xml`,
        },
        counts: {
          publishedPapers: snapshot.pastPapers.length,
          solvedBlueprints: snapshot.blueprints.length,
          resources: snapshot.resources.length,
          blogPosts: snapshot.blogPosts.length,
        },
      };
      return res.json({
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: JSON.stringify(info, null, 2) }] },
      });
    }
    return res.json({ jsonrpc: '2.0', id, error: { code: -32601, message: `Unknown tool: ${toolName}` } });
  }
  return res.status(200).json({ jsonrpc, id, error: { code: -32601, message: `Method not found: ${method}` } });
});

// ---------- Safe Static Dist Serving + Canonical 301 Redirects + SSR SEO + Markdown + Real 404 ----------
if (fs.existsSync(DIST_DIR)) {
  app.use((req, res, next) => {
    const redirectTarget = resolveCanonicalRedirect(req);
    if (redirectTarget) {
      return res.redirect(301, redirectTarget);
    }
    return next();
  });

  app.use(
    express.static(DIST_DIR, {
      index: false,
      etag: true,
      maxAge: '1d',
      setHeaders(res, filePath) {
        // Vite fingerprinted JS/CSS/font chunks can be cached immutably for 1 year
        if (filePath.includes(`${path.sep}assets${path.sep}`) && !filePath.includes(`${path.sep}optimized${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else if (/\.(webp|png|jpg|jpeg|svg|ico|woff2?|ttf)$/i.test(filePath)) {
          res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
        }
      },
    })
  );

  app.use(async (req, res, next) => {
    if (
      (req.method !== 'GET' && req.method !== 'HEAD') ||
      req.path.startsWith('/api/') ||
      req.path.startsWith('/files/')
    ) {
      return next();
    }
    const indexPath = path.resolve(DIST_DIR, 'index.html');
    if (!indexPath.startsWith(DIST_DIR + path.sep) || !fs.existsSync(indexPath)) {
      return next();
    }
    try {
      const snapshot = await getSeoDbSnapshot();
      const baseUrl = resolveCanonicalBaseUrl(req);
      res.setHeader('Link', buildAgentLinkHeaders(req.path));
      res.setHeader('Content-Signal', CONTENT_SIGNAL_VALUE);

      // Serve clean Markdown when requested by AI agents via Accept header or ?format=md
      const acceptHeader = String(req.headers.accept || '').toLowerCase();
      const wantsMarkdown =
        req.query?.format === 'md' ||
        req.query?.format === 'markdown' ||
        (acceptHeader.includes('text/markdown') && !acceptHeader.includes('text/html'));
      if (wantsMarkdown) {
        const md = renderMarkdownPage({
          pathname: req.path,
          baseUrl,
          pastPapers: snapshot.pastPapers,
          resources: snapshot.resources,
          blueprints: snapshot.blueprints,
          blogPosts: snapshot.blogPosts,
        });
        res.setHeader('Vary', 'Accept, Accept-Encoding');
        if (md.status === 404) res.setHeader('X-Robots-Tag', 'noindex, follow');
        return sendGzipped(
          req,
          res,
          md.status,
          'text/markdown; charset=utf-8',
          md.markdown,
          md.status === 404 ? 'no-cache' : 'public, max-age=60, stale-while-revalidate=300'
        );
      }

      const templateHtml = getCachedIndexHtml(indexPath);
      if (!templateHtml) return res.sendFile(indexPath);
      const { status, html } = renderSeoPage({
        templateHtml,
        pathname: req.path,
        baseUrl,
        pastPapers: snapshot.pastPapers,
        resources: snapshot.resources,
        blueprints: snapshot.blueprints,
        blogPosts: snapshot.blogPosts,
      });
      res.setHeader('Vary', 'Accept, Accept-Encoding');
      if (status === 404) {
        res.setHeader('X-Robots-Tag', 'noindex, follow');
        return sendGzipped(req, res, 404, 'text/html; charset=utf-8', html, 'no-cache');
      }
      return sendGzipped(req, res, 200, 'text/html; charset=utf-8', html, 'public, max-age=60, stale-while-revalidate=300');
    } catch (err) {
      console.error('SSR SEO render error:', err?.message || err);
      return res.sendFile(indexPath);
    }
  });
}

// ---------- Clean Global Error Handler (No Stack Traces Exposed) ----------
app.use((err, _req, res, _next) => {
  void _next;
  console.error('Unhandled server error:', err?.message || err);
  res.status(500).json({ error: 'An unexpected server error occurred. Please try again.' });
});

app.listen(PORT, () => {
  console.log(
    `BNA API server listening on port ${PORT} (DB: ${dbMode}, AdminEnv: ${ADMIN_ENV_ID && ADMIN_ENV_PASSWORD ? 'configured' : 'unset'}, AI: ${GROQ_API_KEY ? 'configured' : 'missing key'})`
  );
});
