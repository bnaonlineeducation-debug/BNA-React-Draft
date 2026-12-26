export function safeJsonParse(raw, fallback) {
  if (raw == null) return fallback;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(String(raw));
  } catch {
    return fallback;
  }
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
    status: row.status || 'ready',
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
    status: row.status || 'ready',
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
    status: row.status || 'ready',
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
