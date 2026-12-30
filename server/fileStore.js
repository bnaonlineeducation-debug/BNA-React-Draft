import crypto from 'node:crypto';

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB per file
const CHUNK_SIZE_BYTES = 1024 * 1024; // 1 MB chunks (safe for Hostinger MariaDB packets)

export const SAFE_FILE_SLUG_RE =
  /^[a-z0-9][a-z0-9-]{0,145}\.(pdf|mp3|wav|ogg|m4a|webp|png|jpg)$/;

const ALLOWED_TYPES = {
  'application/pdf': { ext: 'pdf', mime: 'application/pdf', kind: 'pdf' },
  'audio/mpeg': { ext: 'mp3', mime: 'audio/mpeg', kind: 'audio' },
  'audio/mp3': { ext: 'mp3', mime: 'audio/mpeg', kind: 'audio' },
  'audio/wav': { ext: 'wav', mime: 'audio/wav', kind: 'audio' },
  'audio/x-wav': { ext: 'wav', mime: 'audio/wav', kind: 'audio' },
  'audio/ogg': { ext: 'ogg', mime: 'audio/ogg', kind: 'audio' },
  'audio/mp4': { ext: 'm4a', mime: 'audio/mp4', kind: 'audio' },
  'audio/x-m4a': { ext: 'm4a', mime: 'audio/mp4', kind: 'audio' },
  'image/webp': { ext: 'webp', mime: 'image/webp', kind: 'image' },
  'image/png': { ext: 'png', mime: 'image/png', kind: 'image' },
  'image/jpeg': { ext: 'jpg', mime: 'image/jpeg', kind: 'image' },
  'image/jpg': { ext: 'jpg', mime: 'image/jpeg', kind: 'image' },
};

const EXT_FALLBACK_TYPES = {
  pdf: ALLOWED_TYPES['application/pdf'],
  mp3: ALLOWED_TYPES['audio/mpeg'],
  wav: ALLOWED_TYPES['audio/wav'],
  ogg: ALLOWED_TYPES['audio/ogg'],
  m4a: ALLOWED_TYPES['audio/mp4'],
  webp: ALLOWED_TYPES['image/webp'],
  png: ALLOWED_TYPES['image/png'],
  jpg: ALLOWED_TYPES['image/jpeg'],
  jpeg: ALLOWED_TYPES['image/jpeg'],
};

export function slugifyDocBase(raw, fallback = 'bna-document') {
  const cleaned = String(raw || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120)
    .replace(/-+$/g, '');
  return cleaned || fallback;
}

export function resolveAllowedType(mimeType, fileName) {
  const mime = String(mimeType || '').split(';')[0].trim().toLowerCase();
  if (ALLOWED_TYPES[mime]) return ALLOWED_TYPES[mime];
  const extMatch = String(fileName || '').toLowerCase().match(/\.([a-z0-9]+)$/);
  if (extMatch && EXT_FALLBACK_TYPES[extMatch[1]]) {
    return EXT_FALLBACK_TYPES[extMatch[1]];
  }
  return null;
}

export function verifyMagicBytes(buffer, ext) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return false;
  if (ext === 'pdf') {
    return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (ext === 'png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (ext === 'jpg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (ext === 'webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (ext === 'mp3') {
    const isId3 = buffer.subarray(0, 3).toString('ascii') === 'ID3';
    const isSync = buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0;
    return isId3 || isSync;
  }
  if (ext === 'wav') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WAVE'
    );
  }
  if (ext === 'ogg') {
    return buffer.subarray(0, 4).toString('ascii') === 'OggS';
  }
  if (ext === 'm4a') {
    return buffer.length >= 8 && buffer.subarray(4, 8).toString('ascii') === 'ftyp';
  }
  return false;
}

export async function pickUniqueStorageKey(queryDb, baseSlug, ext) {
  const safeBase = slugifyDocBase(baseSlug);
  const candidate = `${safeBase}.${ext}`;
  const existing = await queryDb(
    'SELECT storage_key FROM bna_file_store WHERE storage_key = ? OR storage_key LIKE ?',
    [candidate, `${safeBase}-%.${ext}`]
  );
  const used = new Set((existing || []).map((row) => String(row.storage_key || '').toLowerCase()));
  if (!used.has(candidate)) return candidate;
  for (let i = 2; i < 500; i += 1) {
    const numbered = `${safeBase.slice(0, 114)}-${i}.${ext}`;
    if (!used.has(numbered)) return numbered;
  }
  return `${safeBase.slice(0, 108)}-${crypto.randomBytes(3).toString('hex')}.${ext}`;
}

export async function saveFileToDbStore(queryDb, opts) {
  const {
    storageKey,
    scope,
    category,
    originalName,
    mimeType,
    buffer,
    uploadedByCode,
  } = opts;

  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const chunkCount = Math.max(1, Math.ceil(buffer.length / CHUNK_SIZE_BYTES));
  const safeScope = scope === 'protected' ? 'protected' : 'public';
  const safeCategory = String(category || 'general').replace(/[^a-z0-9-_]/gi, '').slice(0, 60) || 'general';
  const safeOrig = String(originalName || storageKey).slice(0, 255);

  await queryDb(
    `INSERT INTO bna_file_store
       (storage_key, scope, category, original_name, mime_type, size_bytes, sha256, chunk_count, uploaded_by_code)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       scope = VALUES(scope),
       category = VALUES(category),
       original_name = VALUES(original_name),
       mime_type = VALUES(mime_type),
       size_bytes = VALUES(size_bytes),
       sha256 = VALUES(sha256),
       chunk_count = VALUES(chunk_count),
       uploaded_by_code = VALUES(uploaded_by_code)`,
    [
      storageKey,
      safeScope,
      safeCategory,
      safeOrig,
      mimeType,
      buffer.length,
      sha256,
      chunkCount,
      uploadedByCode ? String(uploadedByCode).slice(0, 60) : null,
    ]
  );

  const metaRows = await queryDb(
    'SELECT id FROM bna_file_store WHERE storage_key = ? LIMIT 1',
    [storageKey]
  );
  const fileId = metaRows?.[0]?.id;
  if (!fileId) throw new Error('Failed to resolve stored file record.');

  await queryDb('DELETE FROM bna_file_chunks WHERE file_id = ?', [fileId]);

  for (let idx = 0; idx < chunkCount; idx += 1) {
    const start = idx * CHUNK_SIZE_BYTES;
    const end = Math.min(buffer.length, start + CHUNK_SIZE_BYTES);
    const slice = buffer.subarray(start, end);
    await queryDb(
      'INSERT INTO bna_file_chunks (file_id, chunk_no, chunk_data) VALUES (?, ?, ?)',
      [fileId, idx, slice]
    );
  }

  return { fileId, storageKey, sha256, sizeBytes: buffer.length, chunkCount, scope: safeScope };
}

export async function readFileFromDbStore(queryDb, slug, { publicOnly = true } = {}) {
  const safeSlug = String(slug || '').trim().toLowerCase();
  if (!SAFE_FILE_SLUG_RE.test(safeSlug)) return null;

  const metaSql = publicOnly
    ? "SELECT id, storage_key, scope, original_name, mime_type, size_bytes, sha256, updated_at FROM bna_file_store WHERE storage_key = ? AND scope = 'public' LIMIT 1"
    : 'SELECT id, storage_key, scope, original_name, mime_type, size_bytes, sha256, updated_at FROM bna_file_store WHERE storage_key = ? LIMIT 1';
  const metaRows = await queryDb(metaSql, [safeSlug]);
  const meta = metaRows?.[0];
  if (!meta) return null;

  const chunks = await queryDb(
    'SELECT chunk_data FROM bna_file_chunks WHERE file_id = ? ORDER BY chunk_no ASC',
    [meta.id]
  );
  const buffers = (chunks || []).map((c) =>
    Buffer.isBuffer(c.chunk_data) ? c.chunk_data : Buffer.from(c.chunk_data || '')
  );
  const data = Buffer.concat(buffers);
  return { meta, data };
}

export function escapeXml(raw) {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const STATIC_SITEMAP_ROUTES = [
  { path: '/', priority: '1.0', changefreq: 'weekly' },
  { path: '/past-papers', priority: '0.95', changefreq: 'daily' },
  { path: '/past-papers/grade-9', priority: '0.95', changefreq: 'weekly' },
  { path: '/past-papers/grade-10', priority: '0.95', changefreq: 'weekly' },
  { path: '/past-papers/grade-11', priority: '0.95', changefreq: 'weekly' },
  { path: '/past-papers/grade-12', priority: '0.95', changefreq: 'weekly' },
  { path: '/model-papers/grade-9', priority: '0.9', changefreq: 'weekly' },
  { path: '/model-papers/grade-10', priority: '0.9', changefreq: 'weekly' },
  { path: '/model-papers/grade-11', priority: '0.9', changefreq: 'weekly' },
  { path: '/model-papers/grade-12', priority: '0.9', changefreq: 'weekly' },
  { path: '/resources', priority: '0.9', changefreq: 'weekly' },
  { path: '/blueprints', priority: '0.9', changefreq: 'weekly' },
  { path: '/courses', priority: '0.85', changefreq: 'weekly' },
  { path: '/programs', priority: '0.8', changefreq: 'monthly' },
  { path: '/bna-ai', priority: '0.8', changefreq: 'weekly' },
  { path: '/blog', priority: '0.85', changefreq: 'daily' },
  { path: '/enrollment', priority: '0.8', changefreq: 'monthly' },
  { path: '/about', priority: '0.75', changefreq: 'monthly' },
  { path: '/account', priority: '0.5', changefreq: 'monthly' },
  { path: '/privacy', priority: '0.3', changefreq: 'yearly' },
  { path: '/terms', priority: '0.3', changefreq: 'yearly' },
  { path: '/cookies', priority: '0.3', changefreq: 'yearly' },
];

function normalizeSitemapFileUrl(rawUrl, origin) {
  const val = String(rawUrl || '').trim();
  if (!val) return '';
  // Never emit non-crawlable browser/internal links
  if (/^(blob:|data:|db:\/\/|javascript:)/i.test(val)) return '';
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(val)) return '';

  // Rewrite temporary *.hostingersite.com or old /files/ URLs onto the live origin
  if (/^https?:\/\//i.test(val)) {
    const filesMatch = val.match(/https?:\/\/[^/]*hostingersite\.com(\/files\/.+)$/i);
    if (filesMatch) return `${origin}${filesMatch[1]}`;
    return val;
  }

  return `${origin}${val.startsWith('/') ? '' : '/'}${val}`;
}

export function buildSitemapXml({ baseUrl, blogPosts = [], fileUrls = [] }) {
  const origin = String(baseUrl || 'https://bnaeducation.org').replace(/\/+$/, '');
  const today = new Date().toISOString().slice(0, 10);
  const seen = new Set();
  const entries = [];

  const pushEntry = (loc, lastmod, changefreq, priority) => {
    const cleanLoc = String(loc || '').trim();
    if (!cleanLoc || seen.has(cleanLoc)) return;
    seen.add(cleanLoc);
    const dateVal = lastmod ? new Date(lastmod) : null;
    const formattedDate =
      dateVal && !Number.isNaN(dateVal.getTime())
        ? dateVal.toISOString().slice(0, 10)
        : today;
    entries.push(
      `  <url>\n    <loc>${escapeXml(cleanLoc)}</loc>\n    <lastmod>${escapeXml(
        formattedDate
      )}</lastmod>\n    <changefreq>${escapeXml(changefreq || 'weekly')}</changefreq>\n    <priority>${escapeXml(
        priority || '0.8'
      )}</priority>\n  </url>`
    );
  };

  STATIC_SITEMAP_ROUTES.forEach((r) => {
    pushEntry(`${origin}${r.path}`, today, r.changefreq, r.priority);
  });

  blogPosts.forEach((p) => {
    if (!p?.slug) return;
    pushEntry(`${origin}/blog/${p.slug}`, p.updated_at || today, 'monthly', '0.75');
  });

  fileUrls.forEach((f) => {
    const loc = normalizeSitemapFileUrl(f?.url, origin);
    if (!loc) return;
    pushEntry(loc, f.updatedAt || today, f.changefreq || 'monthly', f.priority || '0.85');
  });

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join(
    '\n'
  )}\n</urlset>\n`;
}
