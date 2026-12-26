import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import mysql from 'mysql2/promise';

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
app.use(express.json({ limit: '6mb' }));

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
  'HANDSHAKE_NO_SSL_SUPPORT',
  'HANDSHAKE_SSL_ERROR',
]);

function getSafeDbErrorCode(err) {
  const code = String(err?.code || '').trim().toUpperCase();
  if (SAFE_DB_ERROR_CODES.has(code)) return code;
  return 'CONNECTION_FAILED';
}

async function queryDb(sql, params = []) {
  if (!dbPool) throw new Error('Database not configured.');
  const [rows] = await dbPool.execute(sql, params);
  return rows;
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
    ...(dbConnected ? { schemaReady } : {}),
    adminEnvConfigured: Boolean(ADMIN_ENV_ID && ADMIN_ENV_PASSWORD),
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

app.post('/api/enrollments', checkEnrollmentRateLimit, async (req, res) => {
  if (!dbPool) {
    return res.status(503).json({
      error: 'Database is not connected on the server yet. Your application could not be saved.',
    });
  }

  const body = req.body || {};
  const fullName = String(body.fullName || '').trim().slice(0, 140);
  const fatherGuardianName = String(body.fatherGuardianName || body.guardianName || '')
    .trim()
    .slice(0, 140);
  const email = String(body.email || '').trim().toLowerCase().slice(0, 160);
  const whatsapp = String(body.studentPhone || body.whatsapp || body.parentPhone || '')
    .trim()
    .slice(0, 32);
  const schoolCollege = String(body.schoolCollege || '').trim().slice(0, 190);
  const grade = String(body.currentClass || body.grade || '').trim().slice(0, 60);
  const rawProgram = String(body.program || 'AKU-EB Science Group').trim();
  const program = rawProgram.replace(/-/g, ' ').replace(/\s+/g, ' ').slice(0, 120);
  const subjects = Array.isArray(body.selectedSubjects)
    ? body.selectedSubjects.map((s) => String(s || '').trim().slice(0, 80)).filter(Boolean).slice(0, 20)
    : [];

  if (!fullName || !email || !email.includes('@') || !grade) {
    return res.status(400).json({
      error: 'Full name, valid email address, and current class are required.',
    });
  }

  const requestRef = `BNA-26-${Date.now().toString().slice(-5)}${crypto.randomInt(10, 99)}`;

  try {
    const result = await queryDb(
      `INSERT INTO enrollments
         (request_ref, full_name, father_guardian_name, email, whatsapp, school_college, grade, program, subjects_json, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [
        requestRef,
        fullName,
        fatherGuardianName,
        email,
        whatsapp,
        schoolCollege,
        grade,
        program,
        JSON.stringify(subjects),
      ]
    );
    return res.status(201).json({
      ok: true,
      id: Number(result?.insertId || 0),
      requestRef,
      status: 'pending',
    });
  } catch (err) {
    const code = getSafeDbErrorCode(err);
    console.error('enrollment submit error:', code, err.message);
    if (err?.code === 'ER_NO_SUCH_TABLE') {
      return res.status(503).json({
        error: 'The enrollments table has not been imported into the database yet.',
      });
    }
    if (SAFE_DB_ERROR_CODES.has(code)) {
      return res.status(503).json({
        error: 'Database is not reachable right now. Please try submitting again shortly.',
      });
    }
    return res.status(500).json({
      error: 'Could not save your enrollment request right now. Please try again.',
    });
  }
});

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

// ---------- Admin Portal Live MySQL Routes ----------
app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
  if (!dbPool) {
    return res.status(503).json({ error: 'Database is not connected on the server yet.' });
  }
  try {
    const [enrollments, users, classes, classStudents, orders] = await Promise.all([
      queryDb('SELECT * FROM enrollments ORDER BY created_at DESC LIMIT 300').catch(() => []),
      queryDb(
        'SELECT id, account_id, role, full_name, email, whatsapp, grade, department, scope, status, last_login_at, created_at FROM users ORDER BY created_at DESC LIMIT 500'
      ).catch(() => []),
      queryDb('SELECT * FROM bna_classes ORDER BY created_at DESC LIMIT 200').catch(() => []),
      queryDb('SELECT class_code, student_account_id, enrolled_at FROM bna_class_students').catch(
        () => []
      ),
      queryDb('SELECT * FROM resource_orders ORDER BY created_at DESC LIMIT 200').catch(() => []),
    ]);
    return res.json({ enrollments, users, classes, classStudents, orders });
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
    const enr = rows[0];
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

    await queryDb(
      `UPDATE enrollments
       SET status = 'approved', assigned_bna_id = ?, assigned_class_code = ?, emailed_at = NOW()
       WHERE id = ?`,
      [bnaId, classCode, enrollmentId]
    );

    return res.json({
      ok: true,
      bnaId,
      classCode,
      emailed: false,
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

// Public SEO & Settings fetch
app.get('/api/settings/public', async (_req, res) => {
  if (!dbPool) return res.json({ settings: {}, seoRoutes: [] });
  try {
    const [settingsRows, seoRows] = await Promise.all([
      queryDb('SELECT setting_key, setting_value FROM site_settings'),
      queryDb('SELECT * FROM site_seo_routes'),
    ]);
    const settings = {};
    settingsRows.forEach((r) => {
      settings[r.setting_key] = r.setting_value;
    });
    return res.json({ settings, seoRoutes: seoRows });
  } catch {
    return res.json({ settings: {}, seoRoutes: [] });
  }
});

// Secure Server-Side BNA AI Proxy (Role & ID verified server-side only)
async function handleBnaAiRequest(req, res) {
  if (!GROQ_API_KEY) {
    return res.status(503).json({
      error: 'GROQ_API_KEY is not set in the server .env file yet.',
      setupRequired: true,
    });
  }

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

app.post('/api/bna-ai', handleBnaAiRequest);
app.post('/api/ai/chat', handleBnaAiRequest);

// ---------- Safe Static Dist Serving for Full-Stack Hostinger Deployment ----------
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api/')) return next();
    const indexPath = path.resolve(DIST_DIR, 'index.html');
    if (indexPath.startsWith(DIST_DIR + path.sep) && fs.existsSync(indexPath)) {
      return res.sendFile(indexPath);
    }
    return next();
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
