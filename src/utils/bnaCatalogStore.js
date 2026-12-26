// Browser database file storage (IndexedDB) mirroring Hostinger `bna_file_store` + `bna_file_chunks`.
// Keeps large PDFs, audio MP3s, and cover images out of localStorage's ~5MB quota.

const IDB_NAME = 'bna_file_database_v1';
const IDB_STORE = 'files';
const IDB_VERSION = 1;

function openFileDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open file database.'));
  });
}

export async function saveDbFile(key, file) {
  if (!key || !file) return null;
  const db = await openFileDb();
  const buffer = await file.arrayBuffer();
  const record = {
    key,
    name: file.name || key,
    mimeType: file.type || 'application/octet-stream',
    size: file.size || buffer.byteLength,
    buffer,
    createdAt: new Date().toISOString(),
  };
  await new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save file to database.'));
  });
  db.close();
  return {
    key: record.key,
    name: record.name,
    mimeType: record.mimeType,
    size: record.size,
    createdAt: record.createdAt,
  };
}

export async function getDbFile(key) {
  if (!key) return null;
  try {
    const db = await openFileDb();
    const record = await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return record;
  } catch {
    return null;
  }
}

export async function getDbFileObjectUrl(key) {
  const record = await getDbFile(key);
  if (!record || !record.buffer) return '';
  const blob = new Blob([record.buffer], {
    type: record.mimeType || 'application/octet-stream',
  });
  return URL.createObjectURL(blob);
}

export async function deleteDbFile(key) {
  if (!key) return;
  try {
    const db = await openFileDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore cleanup failures
  }
}

export async function listDbFilesMeta() {
  try {
    const db = await openFileDb();
    const records = await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return records.map(({ key, name, mimeType, size, createdAt }) => ({
      key,
      name,
      mimeType,
      size: Number(size) || 0,
      createdAt,
    }));
  } catch {
    return [];
  }
}

export function formatBytes(bytes) {
  const n = Math.max(0, Number(bytes) || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function generateFileKey(prefix, filename = '') {
  const safe = String(filename)
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now()}-${rand}${safe ? `-${safe}` : ''}`;
}

export function notifyCatalogUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('bna:catalog-updated'));
  }
}

export const CATALOG_EVENT = 'bna:catalog-updated';
