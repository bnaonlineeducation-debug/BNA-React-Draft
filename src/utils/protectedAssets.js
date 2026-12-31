import { getActiveSession } from './authSession';
import { getDbFileObjectUrl } from './bnaCatalogStore';

// Module-level cache of fetched protected attachment blob URLs & data URLs (kept strictly in JS memory)
const protectedUrlCache = new Map();
const protectedDataUrlCache = new Map();
const inFlightFetches = new Map();

export function clearProtectedAssetCache() {
  for (const entry of protectedUrlCache.values()) {
    if (entry?.blobUrl && entry.blobUrl.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(entry.blobUrl);
      } catch {
        // ignore
      }
    }
  }
  protectedUrlCache.clear();
  protectedDataUrlCache.clear();
  inFlightFetches.clear();
}

/**
 * Fetches a protected admin attachment (either `/api/admin/files/...` with Bearer header
 * or `idb:<key>` offline fallback) and returns `{ blobUrl, mimeType }`.
 */
export async function fetchProtectedAssetBlobUrl(src) {
  const raw = String(src || '').trim();
  if (!raw) return { blobUrl: '', mimeType: '' };
  if (raw.startsWith('data:')) {
    const mimeMatch = raw.match(/^data:([^;]+);/i);
    return { blobUrl: raw, mimeType: mimeMatch ? mimeMatch[1].toLowerCase() : 'image/jpeg' };
  }
  if (protectedUrlCache.has(raw)) {
    return protectedUrlCache.get(raw);
  }
  if (inFlightFetches.has(raw)) {
    return inFlightFetches.get(raw);
  }

  const task = (async () => {
    try {
      if (raw.startsWith('idb:')) {
        const key = raw.slice(4);
        const objUrl = await getDbFileObjectUrl(key);
        const result = { blobUrl: objUrl || '', mimeType: '' };
        if (objUrl) protectedUrlCache.set(raw, result);
        return result;
      }
      if (!raw.startsWith('/api/admin/files/')) {
        return { blobUrl: '', mimeType: '' };
      }
      const session = getActiveSession();
      const res = await fetch(raw, {
        headers: session?.token ? { Authorization: `Bearer ${session.token}` } : {},
      });
      if (!res.ok) return { blobUrl: '', mimeType: '' };
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const result = { blobUrl, mimeType: blob.type || '' };
      protectedUrlCache.set(raw, result);
      return result;
    } catch {
      return { blobUrl: '', mimeType: '' };
    } finally {
      inFlightFetches.delete(raw);
    }
  })();

  inFlightFetches.set(raw, task);
  return task;
}

/**
 * Loads a protected image as a base64 Data URL for embedding inside generated jsPDF slips.
 */
export async function fetchProtectedImageDataUrl(src) {
  const raw = String(src || '').trim();
  if (!raw) return '';
  if (raw.startsWith('data:image/')) return raw;
  if (protectedDataUrlCache.has(raw)) return protectedDataUrlCache.get(raw);

  try {
    const { blobUrl, mimeType } = await fetchProtectedAssetBlobUrl(raw);
    if (!blobUrl) return '';
    if (mimeType && !mimeType.startsWith('image/')) return '';
    const res = await fetch(blobUrl);
    const blob = await res.blob();
    if (!blob.type.startsWith('image/')) return '';
    const dataUrl = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => resolve('');
      reader.readAsDataURL(blob);
    });
    if (dataUrl.startsWith('data:image/')) {
      protectedDataUrlCache.set(raw, dataUrl);
      return dataUrl;
    }
    return '';
  } catch {
    return '';
  }
}
