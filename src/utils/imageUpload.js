// Client-side validation & lightweight compression for student photos and payment slips.
// Keeps database payloads fast on Hostinger MariaDB while preserving crisp slip/portrait quality.

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const ALLOWED_SLIP_TYPES = [...ALLOWED_IMAGE_TYPES, 'application/pdf'];

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode the selected image.'));
    img.src = dataUrl;
  });
}

/**
 * Validates and compresses a student portrait image to a crisp JPEG data URL.
 * Max input file size: 5 MB. Output target: max 720px on longest side, quality 0.82.
 */
export async function prepareStudentPhotoDataUrl(file, { maxInputBytes = 5 * 1024 * 1024, maxDim = 720 } = {}) {
  if (!file) return { dataUrl: '', name: '', error: '' };
  const mime = String(file.type || '').toLowerCase();
  const extOk = /\.(jpe?g|png|webp)$/i.test(file.name || '');
  if (!ALLOWED_IMAGE_TYPES.includes(mime) && !extOk) {
    return { dataUrl: '', name: '', error: 'Please choose a JPG, PNG, or WebP photo.' };
  }
  if (file.size > maxInputBytes) {
    return { dataUrl: '', name: '', error: 'Student photo must be 5 MB or smaller.' };
  }

  try {
    const rawDataUrl = await readFileAsDataUrl(file);
    const img = await loadImage(rawDataUrl);
    const width = img.naturalWidth || img.width || 0;
    const height = img.naturalHeight || img.height || 0;
    if (!width || !height) {
      return { dataUrl: '', name: '', error: 'Selected photo appears invalid or empty.' };
    }

    const scale = Math.min(1, maxDim / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { dataUrl: rawDataUrl, name: file.name || 'student-photo.jpg', error: '' };
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const compressed = canvas.toDataURL('image/jpeg', 0.82);
    return { dataUrl: compressed, name: file.name || 'student-photo.jpg', error: '' };
  } catch (err) {
    return { dataUrl: '', name: '', error: err?.message || 'Could not process the selected photo.' };
  }
}

/**
 * Validates and prepares a payment slip screenshot (JPG/PNG/WebP compressed) or PDF (max 3.5 MB).
 */
export async function preparePaymentSlipDataUrl(file, { maxInputBytes = 3.5 * 1024 * 1024 } = {}) {
  if (!file) return { dataUrl: '', name: '', mime: '', error: '' };
  const mime = String(file.type || '').toLowerCase();
  const isPdf = mime === 'application/pdf' || /\.pdf$/i.test(file.name || '');
  const isImg = ALLOWED_IMAGE_TYPES.includes(mime) || /\.(jpe?g|png|webp)$/i.test(file.name || '');
  if (!ALLOWED_SLIP_TYPES.includes(mime) && !isPdf && !isImg) {
    return { dataUrl: '', name: '', mime: '', error: 'Upload a JPG, PNG, WebP screenshot or PDF slip.' };
  }
  if (file.size > maxInputBytes) {
    return { dataUrl: '', name: '', mime: '', error: 'Payment slip must be 3.5 MB or smaller.' };
  }
  try {
    if (isPdf) {
      const dataUrl = await readFileAsDataUrl(file);
      return { dataUrl, name: file.name || 'payment-slip.pdf', mime: 'application/pdf', error: '' };
    }
    const rawDataUrl = await readFileAsDataUrl(file);
    const img = await loadImage(rawDataUrl);
    const width = img.naturalWidth || img.width || 0;
    const height = img.naturalHeight || img.height || 0;
    if (!width || !height) {
      return { dataUrl: '', name: '', mime: '', error: 'Selected image appears invalid.' };
    }
    const scale = Math.min(1, 1400 / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { dataUrl: rawDataUrl, name: file.name || 'payment-slip.jpg', mime: mime || 'image/jpeg', error: '' };
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);
    return {
      dataUrl: canvas.toDataURL('image/jpeg', 0.85),
      name: file.name || 'payment-slip.jpg',
      mime: 'image/jpeg',
      error: '',
    };
  } catch (err) {
    return { dataUrl: '', name: '', mime: '', error: err?.message || 'Could not process the selected file.' };
  }
}
