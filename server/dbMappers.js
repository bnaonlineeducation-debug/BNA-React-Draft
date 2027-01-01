import { readEnrollmentDetails } from './enrollmentDetails.js';
export function safeJsonParse(raw, fallback) {
  if (raw == null) return fallback;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(String(raw));
  } catch {
    return fallback;
  }
}

export function normalizeCatalogStatusForDb(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'hidden') return 'hidden';
  if (s === 'coming_soon' || s === 'coming-soon' || s === 'coming soon') return 'coming-soon';
  return 'ready';
}

export function mapCatalogStatusFromDb(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'hidden') return 'hidden';
  if (s === 'coming-soon' || s === 'coming_soon' || s === 'coming soon') return 'coming_soon';
  return 'available';
}

export function mapPastPaperRow(row) {
  return {
    id: row.external_id || String(row.id),
    dbId: Number(row.id),
    paperCategory: row.paper_category === 'model' ? 'model' : 'yearly',
    board: row.board || 'AKUEB',
    grade: row.grade || 'SSC I',
    subject: row.subject || '',
    year: Number(row.year) || new Date().getFullYear(),
    paperType: row.paper_type || 'Paper I',
    paperLabel: row.paper_label || 'Unsolved Paper',
    sessionLabel: row.session_label || '',
    questionCount: Number(row.question_count) || 0,
    pages: Number(row.pages) || 0,
    fileKey: row.file_key || '',
    fileName: row.file_name || '',
    fileUrl: row.file_url || '',
    audioKey: row.audio_key || '',
    audioName: row.audio_name || '',
    audioUrl: row.audio_url || '',
    status: mapCatalogStatusFromDb(row.status),
    sortOrder: Number(row.sort_order) || 0,
    updatedAt: row.updated_at || row.created_at || null,
  };
}

export function mapResourceRow(row) {
  return {
    id: row.external_id || String(row.id),
    dbId: Number(row.id),
    grade: row.grade || 'SSC I',
    subject: row.subject || '',
    category: row.category || '',
    title: row.title || '',
    description: row.description || '',
    icon: row.icon || 'fa-book',
    categoryIcon: row.category_icon || 'fa-book-open',
    categoryClass: row.category_class || '',
    pages: Number(row.pages) || 0,
    price: Number(row.price) || 0,
    rating: Number(row.rating) || 4.8,
    views: Number(row.views) || 0,
    popularity: Number(row.popularity) || 50,
    ribbon: row.ribbon || '',
    previewKey: row.preview_key || '',
    previewUrl: row.preview_url || '',
    fileKey: row.file_key || '',
    fileUrl: row.file_url || '',
    status: mapCatalogStatusFromDb(row.status),
    featured: Boolean(row.featured),
    sortOrder: Number(row.sort_order) || 0,
    updatedAt: row.updated_at || row.created_at || null,
  };
}

export function mapBlueprintRow(row) {
  return {
    id: row.external_id || String(row.id),
    dbId: Number(row.id),
    board: row.board || 'AKUEB',
    grade: row.grade || 'SSC I',
    subject: row.subject || '',
    title: row.title || '',
    edition: row.edition || '2027 Edition',
    description: row.description || '',
    availability: row.availability || 'Available',
    coverTheme: row.cover_theme || 'is-blue-spine',
    pages: Number(row.pages) || 0,
    price: Number(row.price) || 0,
    popularity: Number(row.popularity) || 50,
    hasPreview: Boolean(row.has_preview || row.preview_key || row.preview_url),
    imageKey: row.image_key || '',
    imageUrl: row.image_url || '',
    previewKey: row.preview_key || '',
    previewUrl: row.preview_url || '',
    fileKey: row.file_key || '',
    fileUrl: row.file_url || '',
    featured: Boolean(row.featured),
    sortOrder: Number(row.sort_order) || 0,
    status: mapCatalogStatusFromDb(row.status),
    updatedAt: row.updated_at || row.created_at || null,
  };
}

export function mapBlogPostRow(row) {
  const tagsList = String(row.tags || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
  const publishedDate = row.published_at ? new Date(row.published_at) : null;
  const publishedAtLabel =
    publishedDate && !Number.isNaN(publishedDate.getTime())
      ? publishedDate.toLocaleDateString('en-US', {
          month: 'short',
          day: '2-digit',
          year: 'numeric',
        })
      : '';
  return {
    id: String(row.id),
    slug: row.slug || String(row.id),
    title: row.title || '',
    excerpt: row.excerpt || '',
    category: row.category || 'Study Guides',
    gradeTag: row.grade_tag || 'All Grades',
    authorCode: row.author_code || '',
    authorName: row.author_name || 'BNA Editorial Team',
    tags: tagsList,
    tagsRaw: row.tags || '',
    readTime: row.read_time || '4 min read',
    featured: Boolean(row.featured),
    coverKey: row.featured_image_key || '',
    coverUrl: row.featured_image_url || '',
    coverAlt: row.featured_image_alt || '',
    contentBlocks: safeJsonParse(row.content_blocks_json, []),
    sources: safeJsonParse(row.sources_json, []),
    metaTitle: row.meta_title || '',
    metaDescription: row.meta_description || '',
    focusKeywords: row.focus_keywords || '',
    status: row.status || 'draft',
    publishedAt: publishedAtLabel,
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
  };
}

export function mapOrderRow(row, items = []) {
  return {
    id: Number(row.id),
    order_id: row.order_no,
    order_no: row.order_no,
    student_name: row.full_name || '',
    grade: row.student_class || '',
    whatsapp: row.whatsapp || '',
    school_name: row.school_name || '',
    address: row.delivery_address || '',
    delivery_window: row.delivery_window || '',
    payment_method: row.payment_method || 'COD',
    subtotal: Number(row.subtotal_amount) || 0,
    delivery_fee: Number(row.delivery_charge) || 0,
    total_amount: Number(row.total_amount) || 0,
    order_status: row.status || 'pending',
    status: row.status || 'pending',
    student_photo_url: row.student_photo_url || '',
    payment_slip_url: row.payment_slip_url || '',
    payment_slip_name: row.payment_slip_name || '',
    payment_slip_mime: row.payment_slip_mime || '',
    items_json: items.map((it) => ({
      id: it.product_ref || '',
      title: it.title || '',
      qty: Number(it.quantity) || 1,
      price: Number(it.unit_price) || 0,
      grade: it.grade || '',
      subject: it.subject || '',
      category: it.product_type || '',
    })),
    created_at: row.created_at,
  };
}

export function normalizeEnrollmentRow(row) {
  if (!row) return null;
  const { enrollment_details_json, ...baseRow } = row;
  const details = readEnrollmentDetails(enrollment_details_json);
  // New records keep the original DOB date string, avoiding timezone date shifts.
  // Legacy rows retain existing values; new detail JSON fills only missing fields.
  row = { ...details, ...Object.fromEntries(Object.entries(baseRow).filter(([,v])=>v!==null && v!==undefined && v!=='')) };
  if (details.date_of_birth) row.date_of_birth = details.date_of_birth;
  else if (row.date_of_birth instanceof Date && !Number.isNaN(row.date_of_birth.getTime())) {
    const date=row.date_of_birth;
    row.date_of_birth = `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
  }
  const rawSubjects = row.subjects_json ?? row.subject_selection ?? [];
  const subjects = Array.isArray(rawSubjects)
    ? rawSubjects
    : typeof rawSubjects === 'string' && rawSubjects.trim().startsWith('[')
      ? safeJsonParse(rawSubjects, [])
      : typeof rawSubjects === 'string' && rawSubjects.trim()
        ? rawSubjects.split(',').map((s) => s.trim()).filter(Boolean)
        : [];
  const rawPhotoPath = String(row.student_photo_path || '').trim();
  const protectedPhotoUrl = /^\/api\/admin\/files\/[a-z0-9][a-z0-9-]{0,145}\.(webp|png|jpg)$/i.test(rawPhotoPath)
    ? rawPhotoPath
    : '';
  return {
    ...row,
    id: Number(row.id),
    request_ref: row.request_ref || row.application_no || `ENR-${row.id}`,
    full_name: row.full_name || row.student_name || '',
    father_guardian_name: row.father_guardian_name || row.guardian_name || '',
    email: row.email || '',
    whatsapp: row.whatsapp || row.student_phone || row.guardian_phone || '',
    school_college: row.school_college || '',
    grade: row.grade || row.current_class || '',
    program: row.program || '',
    subjects_json: subjects,
    student_photo_path: rawPhotoPath,
    student_photo_url: row.student_photo_url || protectedPhotoUrl,
    student_photo_name: row.student_photo_name || (protectedPhotoUrl ? '' : rawPhotoPath),
    status: row.status || 'pending',
    assigned_bna_id: row.assigned_bna_id || row.bna_id || null,
    assigned_class_code: row.assigned_class_code || null,
    emailed_at: row.emailed_at || row.welcome_email_sent_at || null,
    created_at: row.created_at || null,
  };
}
