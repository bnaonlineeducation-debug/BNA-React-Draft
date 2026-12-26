import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { clearActiveSession, getActiveSession } from '../utils/authSession';
import {
  BLOG_EVENT,
  deleteBlogPost,
  getBlogSnapshotSync,
  saveBlogPost,
  slugifyBlogTitle,
} from '../utils/bnaApi';
import {
  formatBytes,
  generateFileKey,
  getDbFileObjectUrl,
  saveDbFile,
} from '../utils/bnaCatalogStore';
import { BLOG_CATEGORIES } from '../data/blogData';
import '../styles/Portals.css';

const WRITE_CATEGORIES = BLOG_CATEGORIES.filter((c) => c !== 'All Posts');
const GRADE_OPTIONS = [
  'All Grades',
  'SSC I (Grade 9)',
  'SSC II (Grade 10)',
  'HSSC I (Grade 11)',
  'HSSC II (Grade 12)',
  'SSC & HSSC',
  'ECAT / MDCAT',
];
const SOURCE_TYPES = [
  'Official Syllabus',
  'Past Paper',
  'PDF Attachment',
  'Research / Article',
  'Textbook / Guide',
  'Video / Lecture',
];

function makeId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function createBlankDraft(session) {
  return {
    id: '',
    slug: '',
    title: '',
    excerpt: '',
    category: 'Study Guides',
    gradeTag: 'SSC I (Grade 9)',
    authorName: session?.fullName || 'BNA Editorial Team',
    authorId: session?.accountId || 'BNA-ED-101',
    tags: 'AKUEB, SSC I Past Papers',
    readTime: '3 min read',
    featured: false,
    status: 'draft',
    publishedAt: '',
    coverUrl: '',
    coverKey: '',
    coverFileName: '',
    coverAlt: '',
    contentBlocks: [
      { id: makeId('blk'), type: 'paragraph', text: '' },
    ],
    sources: [],
    metaTitle: '',
    metaDescription: '',
    focusKeywords: 'AKUEB, AKUEB Past Papers, SSC I Past Papers, Grade 9 Past Papers AKUEB',
  };
}

function estimateReadTime(blocks, excerpt = '') {
  const words = [
    excerpt,
    ...(blocks || []).map((b) => [b.text, b.caption, b.label].filter(Boolean).join(' ')),
  ]
    .join(' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  const mins = Math.max(1, Math.round(words / 180));
  return `${mins} min read`;
}

export default function EditorialStudio() {
  const navigate = useNavigate();
  const [session] = useState(() => getActiveSession());

  const [posts, setPosts] = useState(() => getBlogSnapshotSync().blogPosts);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [mode, setMode] = useState('edit'); // 'edit' | 'preview'
  const [draft, setDraft] = useState(() => createBlankDraft(getActiveSession()));
  const [slugTouched, setSlugTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');
  const [imageUrls, setImageUrls] = useState({});

  const isAuthorized = session && (session.role === 'editor' || session.role === 'admin');

  useEffect(() => {
    if (!isAuthorized) {
      navigate('/account', { replace: true });
      return;
    }
    const sync = () => setPosts(getBlogSnapshotSync().blogPosts);
    window.addEventListener(BLOG_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(BLOG_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [isAuthorized, navigate]);

  // Resolve any IndexedDB images used in the active draft (cover + inline image blocks)
  useEffect(() => {
    let active = true;
    const keys = [
      draft.coverKey,
      ...(draft.contentBlocks || []).map((b) => b.imageKey),
    ].filter(Boolean);
    if (keys.length === 0) return undefined;

    Promise.all(keys.map(async (k) => [k, await getDbFileObjectUrl(k)])).then((entries) => {
      if (!active) {
        entries.forEach(([, u]) => {
          if (u) URL.revokeObjectURL(u);
        });
        return;
      }
      setImageUrls((prev) => {
        const next = { ...prev };
        entries.forEach(([k, u]) => {
          if (u) next[k] = u;
        });
        return next;
      });
    });

    return () => {
      active = false;
    };
  }, [draft.coverKey, draft.contentBlocks]);

  const filteredPosts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return posts.filter((p) => {
      const matchesStatus = statusFilter === 'all' || p.status === statusFilter;
      const matchesSearch =
        !q ||
        (p.title || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.gradeTag || '').toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [posts, search, statusFilter]);

  function showToast(msg) {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  }

  function handleNewArticle() {
    setDraft(createBlankDraft(session));
    setSlugTouched(false);
    setMode('edit');
  }

  function handleSelectPost(post) {
    setDraft({
      ...createBlankDraft(session),
      ...post,
      contentBlocks:
        Array.isArray(post.contentBlocks) && post.contentBlocks.length > 0
          ? post.contentBlocks
          : [{ id: makeId('blk'), type: 'paragraph', text: '' }],
      sources: Array.isArray(post.sources) ? post.sources : [],
    });
    setSlugTouched(true);
    setMode('edit');
  }

  function updateField(field, value) {
    setDraft((prev) => {
      const next = { ...prev, [field]: value };
      if (field === 'title' && !slugTouched) {
        next.slug = slugifyBlogTitle(value);
      }
      return next;
    });
  }

  async function handleCoverUpload(file) {
    if (!file) return;
    const key = generateFileKey('blog-cover', file.name);
    await saveDbFile(key, file, { category: 'blog-media' });
    const objUrl = await getDbFileObjectUrl(key);
    if (objUrl) setImageUrls((prev) => ({ ...prev, [key]: objUrl }));
    setDraft((prev) => ({
      ...prev,
      coverKey: key,
      coverFileName: file.name,
      coverUrl: `db://${key}`,
      coverAlt: prev.coverAlt || prev.title || file.name.replace(/\.[^.]+$/, ''),
    }));
    showToast(`Saved cover image "${file.name}" to database.`);
  }

  function addBlock(type) {
    const newBlock = {
      id: makeId('blk'),
      type,
      text: '',
      caption: '',
      label: type === 'callout' ? 'Exam Tip' : '',
      imageKey: '',
      imageName: '',
      imageUrl: '',
    };
    setDraft((prev) => ({
      ...prev,
      contentBlocks: [...prev.contentBlocks, newBlock],
    }));
  }

  function updateBlock(blockId, patch) {
    setDraft((prev) => ({
      ...prev,
      contentBlocks: prev.contentBlocks.map((b) => (b.id === blockId ? { ...b, ...patch } : b)),
    }));
  }

  function moveBlock(index, dir) {
    setDraft((prev) => {
      const next = [...prev.contentBlocks];
      const target = index + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return { ...prev, contentBlocks: next };
    });
  }

  function removeBlock(blockId) {
    setDraft((prev) => ({
      ...prev,
      contentBlocks:
        prev.contentBlocks.length > 1
          ? prev.contentBlocks.filter((b) => b.id !== blockId)
          : [{ id: makeId('blk'), type: 'paragraph', text: '' }],
    }));
  }

  async function handleBlockImageUpload(blockId, file) {
    if (!file) return;
    const key = generateFileKey('blog-img', file.name);
    await saveDbFile(key, file, { category: 'blog-media' });
    const objUrl = await getDbFileObjectUrl(key);
    if (objUrl) setImageUrls((prev) => ({ ...prev, [key]: objUrl }));
    updateBlock(blockId, {
      imageKey: key,
      imageName: file.name,
      imageUrl: `db://${key}`,
      caption: file.name.replace(/\.[^.]+$/, ''),
    });
    showToast(`Uploaded inline image "${file.name}" (${formatBytes(file.size)}).`);
  }

  function addSource() {
    setDraft((prev) => ({
      ...prev,
      sources: [
        ...prev.sources,
        {
          id: makeId('src'),
          title: '',
          type: 'Official Syllabus',
          url: '',
          note: '',
          fileKey: '',
          fileName: '',
        },
      ],
    }));
  }

  function updateSource(sourceId, patch) {
    setDraft((prev) => ({
      ...prev,
      sources: prev.sources.map((s) => (s.id === sourceId ? { ...s, ...patch } : s)),
    }));
  }

  function removeSource(sourceId) {
    setDraft((prev) => ({
      ...prev,
      sources: prev.sources.filter((s) => s.id !== sourceId),
    }));
  }

  async function handleSourceFileUpload(sourceId, file) {
    if (!file) return;
    const key = generateFileKey('blog-source', file.name);
    await saveDbFile(key, file, { category: 'blog-source' });
    updateSource(sourceId, {
      fileKey: key,
      fileName: file.name,
      type: 'PDF Attachment',
    });
    showToast(`Attached source file "${file.name}" to database.`);
  }

  async function handleSave(targetStatus) {
    if (!draft.title.trim()) {
      showToast('Please enter an article headline before saving.');
      return;
    }
    setSaving(true);
    try {
      const readTime = draft.readTime || estimateReadTime(draft.contentBlocks, draft.excerpt);
      const payload = {
        ...draft,
        slug: slugifyBlogTitle(draft.slug || draft.title),
        status: targetStatus || draft.status,
        readTime: estimateReadTime(draft.contentBlocks, draft.excerpt) || readTime,
        metaTitle: (draft.metaTitle || draft.title).trim().slice(0, 70),
        metaDescription: (draft.metaDescription || draft.excerpt).trim().slice(0, 170),
      };
      const res = await saveBlogPost(payload);
      if (res?.post) {
        setDraft(res.post);
        setSlugTouched(true);
      }
      setPosts(getBlogSnapshotSync().blogPosts);
      showToast(
        targetStatus === 'published'
          ? 'Article published live to /blog.'
          : 'Draft saved safely.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteCurrent() {
    if (!draft.id) {
      handleNewArticle();
      return;
    }
    await deleteBlogPost(draft.id);
    setPosts(getBlogSnapshotSync().blogPosts);
    handleNewArticle();
    showToast('Article and attached database media removed.');
  }

  if (!isAuthorized) return null;

  const resolvedCover =
    (draft.coverKey && imageUrls[draft.coverKey]) ||
    (draft.coverUrl && !draft.coverUrl.startsWith('db://') ? draft.coverUrl : '');
  const metaTitleLen = (draft.metaTitle || draft.title).trim().length;
  const metaDescLen = (draft.metaDescription || draft.excerpt).trim().length;
  const wordCount = [
    draft.excerpt,
    ...(draft.contentBlocks || []).map((b) => b.text || ''),
  ]
    .join(' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

  return (
    <main className="bna-p-page is-sidebar-layout">
      {toast && (
        <div className="bna-p-toast" role="status">
          <i className="fa-solid fa-circle-check" aria-hidden="true"></i>
          <span>{toast}</span>
        </div>
      )}

      <div className="bna-admin-shell bna-editorial-shell">
        {/* Left Articles Rail */}
        <aside className="bna-admin-sidebar bna-editorial-rail" aria-label="Editorial Articles">
          <div className="bna-ed-brand">
            <div className="bna-ed-brand-mark" aria-hidden="true">
              <i className="fa-solid fa-feather-pointed"></i>
            </div>
            <div>
              <strong>Editorial Studio</strong>
              <span>Brilliance Nexus Academy</span>
            </div>
          </div>

          <button
            type="button"
            className="bna-ed-new-btn"
            onClick={handleNewArticle}
          >
            <i className="fa-solid fa-plus" aria-hidden="true"></i>
            <span>New Article</span>
          </button>

          <div className="bna-ed-controls">
            <div className="bna-ed-search-wrap">
              <i className="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
              <input
                type="text"
                className="bna-ed-search-input"
                placeholder="Search articles..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search editorial articles"
              />
              {search && (
                <button
                  type="button"
                  className="bna-ed-search-clear"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                >
                  <i className="fa-solid fa-xmark" aria-hidden="true"></i>
                </button>
              )}
            </div>

            <div className="bna-ed-seg" role="tablist" aria-label="Filter by article status">
              {[
                ['all', 'All', posts.length],
                ['published', 'Live', posts.filter((p) => p.status === 'published').length],
                ['draft', 'Drafts', posts.filter((p) => p.status !== 'published').length],
              ].map(([val, label, count]) => (
                <button
                  key={val}
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === val}
                  className={`bna-ed-seg-btn ${statusFilter === val ? 'is-active' : ''}`}
                  onClick={() => setStatusFilter(val)}
                >
                  <span>{label}</span>
                  <span className="bna-ed-seg-count">{count}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="bna-ed-list-head">
            <span>Articles</span>
            <span className="bna-mono">{filteredPosts.length}</span>
          </div>

          <div className="bna-editorial-post-list">
            {filteredPosts.length === 0 ? (
              <div className="bna-ed-empty">
                <i className="fa-regular fa-newspaper" aria-hidden="true"></i>
                <span>No articles match your filter.</span>
              </div>
            ) : (
              filteredPosts.map((p) => {
                const isLive = p.status === 'published';
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`bna-editorial-post-item ${draft.id === p.id ? 'is-active' : ''}`}
                    onClick={() => handleSelectPost(p)}
                  >
                    <strong>{p.title || 'Untitled Article'}</strong>
                    <div className="bna-ed-post-meta">
                      <span className={`bna-ed-status-dot ${isLive ? 'is-live' : 'is-draft'}`} aria-hidden="true"></span>
                      <span>{isLive ? 'Published' : 'Draft'}</span>
                      <span className="bna-ed-meta-sep">·</span>
                      <span className="bna-ed-meta-grade">{p.gradeTag || 'All Grades'}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="bna-ed-foot">
            <div className="bna-ed-author-card">
              <div className="bna-ed-avatar" aria-hidden="true">
                {(session.fullName || 'BNA')
                  .split(/\s+/)
                  .map((w) => w[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()}
              </div>
              <div className="bna-ed-author-info">
                <strong>{session.fullName}</strong>
                <span className="bna-mono">{session.accountId}</span>
              </div>
            </div>

            <div className="bna-ed-foot-links">
              {session.role === 'admin' && (
                <Link to="/account/admin" className="bna-ed-ghost-btn">
                  <i className="fa-solid fa-sliders" aria-hidden="true"></i>
                  <span>Admin</span>
                </Link>
              )}
              <Link to="/blog" className="bna-ed-ghost-btn">
                <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i>
                <span>Live Blog</span>
              </Link>
            </div>

            <button
              type="button"
              className="bna-ed-signout-btn"
              onClick={() => {
                clearActiveSession();
                navigate('/account');
              }}
            >
              <i className="fa-solid fa-right-from-bracket" aria-hidden="true"></i>
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* Main Writing Canvas */}
        <div className="bna-admin-main">
          <header className="bna-admin-topbar bna-editorial-topbar">
            <div className="bna-breadcrumb">
              <span>Editorial Studio</span>
              <span aria-hidden="true">/</span>
              <strong>{draft.id ? (draft.status === 'published' ? 'Published Article' : 'Draft') : 'New Article'}</strong>
              <span className="bna-meta-sep">·</span>
              <span className="bna-mono" style={{ fontSize: '0.76rem', color: 'var(--p-text-muted)' }}>
                {wordCount} words · {estimateReadTime(draft.contentBlocks, draft.excerpt)}
              </span>
            </div>

            <div className="bna-toolbar-group" style={{ flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`bna-btn bna-btn-sm ${mode === 'edit' ? 'bna-btn-primary' : 'bna-btn-secondary'}`}
                onClick={() => setMode('edit')}
              >
                <i className="fa-solid fa-pen" aria-hidden="true"></i> Write
              </button>
              <button
                type="button"
                className={`bna-btn bna-btn-sm ${mode === 'preview' ? 'bna-btn-primary' : 'bna-btn-secondary'}`}
                onClick={() => setMode('preview')}
              >
                <i className="fa-regular fa-eye" aria-hidden="true"></i> Preview
              </button>
              <button
                type="button"
                className="bna-btn bna-btn-secondary bna-btn-sm"
                disabled={saving}
                onClick={() => handleSave('draft')}
              >
                Save Draft
              </button>
              <button
                type="button"
                className="bna-btn bna-btn-primary bna-btn-sm"
                disabled={saving}
                onClick={() => handleSave('published')}
              >
                <i className="fa-solid fa-paper-plane" aria-hidden="true"></i>{' '}
                {draft.status === 'published' ? 'Update Live' : 'Publish'}
              </button>
              {draft.id && (
                <button
                  type="button"
                  className="bna-btn bna-btn-danger bna-btn-sm"
                  onClick={handleDeleteCurrent}
                >
                  Delete
                </button>
              )}
            </div>
          </header>

          <div className="bna-admin-content">
            {mode === 'preview' ? (
              <article className="bna-surface bna-editorial-preview-doc">
                <div className="bna-meta-line" style={{ marginBottom: 10 }}>
                  <span>{draft.category}</span>
                  <span className="bna-meta-sep">·</span>
                  <span>{draft.gradeTag}</span>
                  <span className="bna-meta-sep">·</span>
                  <span>{estimateReadTime(draft.contentBlocks, draft.excerpt)}</span>
                  <span className="bna-meta-sep">·</span>
                  <span>By {draft.authorName}</span>
                </div>
                <h1 className="bna-editorial-preview-title">
                  {draft.title || 'Your Article Headline'}
                </h1>
                {draft.excerpt && (
                  <p className="bna-editorial-preview-lead">{draft.excerpt}</p>
                )}
                {resolvedCover && (
                  <figure className="bna-editorial-preview-figure">
                    <img src={resolvedCover} alt={draft.coverAlt || draft.title} />
                    {draft.coverAlt && <figcaption>{draft.coverAlt}</figcaption>}
                  </figure>
                )}

                <div className="bna-editorial-preview-body">
                  {draft.contentBlocks.map((blk) => {
                    if (blk.type === 'heading') {
                      return <h2 key={blk.id}>{blk.text || 'Section heading'}</h2>;
                    }
                    if (blk.type === 'quote') {
                      return (
                        <blockquote key={blk.id} className="bna-editorial-quote">
                          {blk.text}
                          {blk.caption && <cite>— {blk.caption}</cite>}
                        </blockquote>
                      );
                    }
                    if (blk.type === 'callout') {
                      return (
                        <div key={blk.id} className="bna-editorial-callout">
                          <strong>{blk.label || 'Exam Tip'}</strong>
                          <p>{blk.text}</p>
                        </div>
                      );
                    }
                    if (blk.type === 'list') {
                      const items = String(blk.text || '')
                        .split('\n')
                        .map((s) => s.trim())
                        .filter(Boolean);
                      return (
                        <ul key={blk.id}>
                          {items.map((it, i) => (
                            <li key={i}>{it}</li>
                          ))}
                        </ul>
                      );
                    }
                    if (blk.type === 'image') {
                      const imgSrc =
                        (blk.imageKey && imageUrls[blk.imageKey]) ||
                        (blk.imageUrl && !blk.imageUrl.startsWith('db://') ? blk.imageUrl : '');
                      return imgSrc ? (
                        <figure key={blk.id} className="bna-editorial-preview-figure">
                          <img src={imgSrc} alt={blk.caption || 'Article illustration'} />
                          {blk.caption && <figcaption>{blk.caption}</figcaption>}
                        </figure>
                      ) : null;
                    }
                    return <p key={blk.id}>{blk.text}</p>;
                  })}
                </div>

                {draft.sources.length > 0 && (
                  <section className="bna-editorial-sources-preview">
                    <h3>Sources &amp; References</h3>
                    <ol>
                      {draft.sources.map((src) => (
                        <li key={src.id}>
                          <strong>{src.title || 'Untitled Source'}</strong>{' '}
                          <span className="bna-meta-sep">·</span>{' '}
                          <span style={{ color: 'var(--p-text-muted)' }}>{src.type}</span>
                          {src.note && <div style={{ fontSize: '0.84rem', color: 'var(--p-text-secondary)' }}>{src.note}</div>}
                          {src.url && (
                            <div>
                              <a href={src.url} target="_blank" rel="noopener noreferrer">
                                {src.url}
                              </a>
                            </div>
                          )}
                          {src.fileName && (
                            <div className="bna-mono" style={{ fontSize: '0.76rem' }}>
                              Attached file: {src.fileName}
                            </div>
                          )}
                        </li>
                      ))}
                    </ol>
                  </section>
                )}
              </article>
            ) : (
              <div className="bna-editorial-grid">
                {/* Main Composer Column */}
                <div className="bna-form-stack">
                  <div className="bna-surface bna-form-stack">
                    <div className="bna-field">
                      <label htmlFor="ed-title">Article Headline *</label>
                      <input
                        id="ed-title"
                        type="text"
                        className="bna-input bna-editorial-headline-input"
                        placeholder="e.g., SSC I (Grade 9) AKUEB Past Papers — Complete Study Roadmap"
                        value={draft.title}
                        onChange={(e) => updateField('title', e.target.value)}
                      />
                    </div>

                    <div className="bna-grid-2">
                      <div className="bna-field">
                        <label htmlFor="ed-slug">URL Slug</label>
                        <input
                          id="ed-slug"
                          type="text"
                          className="bna-input bna-mono"
                          placeholder="ssc-i-grade-9-akueb-past-papers-guide"
                          value={draft.slug}
                          onChange={(e) => {
                            setSlugTouched(true);
                            updateField('slug', slugifyBlogTitle(e.target.value));
                          }}
                        />
                        <small className="bna-hint">Public link: /blog/{draft.slug || 'article-slug'}</small>
                      </div>
                      <div className="bna-field">
                        <label htmlFor="ed-author">Author Byline</label>
                        <input
                          id="ed-author"
                          type="text"
                          className="bna-input"
                          value={draft.authorName}
                          onChange={(e) => updateField('authorName', e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="bna-field">
                      <label htmlFor="ed-excerpt">Lead Summary / Excerpt *</label>
                      <textarea
                        id="ed-excerpt"
                        rows={2}
                        className="bna-textarea"
                        placeholder="Concise 1–2 sentence summary shown on blog cards and search previews..."
                        value={draft.excerpt}
                        onChange={(e) => updateField('excerpt', e.target.value)}
                      />
                    </div>
                  </div>

                  {/* Personalized Block Composer */}
                  <div className="bna-surface bna-form-stack">
                    <div className="bna-surface-head" style={{ marginBottom: 4 }}>
                      <div>
                        <h3>Article Body Builder</h3>
                        <p>Personalize your post with sections, uploaded images, exam tips, quotes, and lists.</p>
                      </div>
                    </div>

                    {draft.contentBlocks.map((blk, idx) => (
                      <div key={blk.id} className="bna-editorial-block">
                        <div className="bna-editorial-block-head">
                          <strong className="bna-mono">{String(idx + 1).padStart(2, '0')} · {blk.type.toUpperCase()}</strong>
                          <div className="bna-editorial-block-actions">
                            <button type="button" className="bna-btn bna-btn-secondary bna-btn-sm" onClick={() => moveBlock(idx, -1)} disabled={idx === 0} aria-label="Move block up">
                              <i className="fa-solid fa-arrow-up" aria-hidden="true"></i>
                            </button>
                            <button type="button" className="bna-btn bna-btn-secondary bna-btn-sm" onClick={() => moveBlock(idx, 1)} disabled={idx === draft.contentBlocks.length - 1} aria-label="Move block down">
                              <i className="fa-solid fa-arrow-down" aria-hidden="true"></i>
                            </button>
                            <button type="button" className="bna-btn bna-btn-danger bna-btn-sm" onClick={() => removeBlock(blk.id)} aria-label="Remove block">
                              <i className="fa-solid fa-trash" aria-hidden="true"></i>
                            </button>
                          </div>
                        </div>

                        {blk.type === 'heading' && (
                          <input
                            type="text"
                            className="bna-input"
                            placeholder="Subheading text (H2) — great for SEO keywords"
                            value={blk.text || ''}
                            onChange={(e) => updateBlock(blk.id, { text: e.target.value })}
                          />
                        )}

                        {blk.type === 'paragraph' && (
                          <textarea
                            rows={4}
                            className="bna-textarea"
                            placeholder="Write your paragraph here..."
                            value={blk.text || ''}
                            onChange={(e) => updateBlock(blk.id, { text: e.target.value })}
                          />
                        )}

                        {blk.type === 'list' && (
                          <textarea
                            rows={4}
                            className="bna-textarea"
                            placeholder="One bullet point per line..."
                            value={blk.text || ''}
                            onChange={(e) => updateBlock(blk.id, { text: e.target.value })}
                          />
                        )}

                        {blk.type === 'callout' && (
                          <div className="bna-form-stack" style={{ gap: 8 }}>
                            <input
                              type="text"
                              className="bna-input"
                              placeholder="Callout label (e.g., AKUEB Exam Tip, Common Mistake)"
                              value={blk.label || ''}
                              onChange={(e) => updateBlock(blk.id, { label: e.target.value })}
                            />
                            <textarea
                              rows={3}
                              className="bna-textarea"
                              placeholder="Key insight or actionable advice..."
                              value={blk.text || ''}
                              onChange={(e) => updateBlock(blk.id, { text: e.target.value })}
                            />
                          </div>
                        )}

                        {blk.type === 'quote' && (
                          <div className="bna-form-stack" style={{ gap: 8 }}>
                            <textarea
                              rows={2}
                              className="bna-textarea"
                              placeholder="Memorable quote or syllabus takeaway..."
                              value={blk.text || ''}
                              onChange={(e) => updateBlock(blk.id, { text: e.target.value })}
                            />
                            <input
                              type="text"
                              className="bna-input"
                              placeholder="Attribution (optional)"
                              value={blk.caption || ''}
                              onChange={(e) => updateBlock(blk.id, { caption: e.target.value })}
                            />
                          </div>
                        )}

                        {blk.type === 'image' && (
                          <div className="bna-form-stack" style={{ gap: 8 }}>
                            <div className="bna-grid-2">
                              <input
                                type="file"
                                accept="image/*"
                                className="bna-input"
                                onChange={(e) => handleBlockImageUpload(blk.id, e.target.files?.[0])}
                              />
                              <input
                                type="text"
                                className="bna-input"
                                placeholder="Or paste image URL..."
                                value={blk.imageUrl && !blk.imageUrl.startsWith('db://') ? blk.imageUrl : ''}
                                onChange={(e) =>
                                  updateBlock(blk.id, { imageUrl: e.target.value, imageKey: '', imageName: '' })
                                }
                              />
                            </div>
                            <input
                              type="text"
                              className="bna-input"
                              placeholder="Caption & alt text (for accessibility & Google Image SEO)"
                              value={blk.caption || ''}
                              onChange={(e) => updateBlock(blk.id, { caption: e.target.value })}
                            />
                            {((blk.imageKey && imageUrls[blk.imageKey]) ||
                              (blk.imageUrl && !blk.imageUrl.startsWith('db://'))) && (
                              <img
                                src={
                                  (blk.imageKey && imageUrls[blk.imageKey]) ||
                                  blk.imageUrl
                                }
                                alt={blk.caption || 'Uploaded block preview'}
                                className="bna-editorial-thumb"
                              />
                            )}
                          </div>
                        )}
                      </div>
                    ))}

                    <div className="bna-editorial-add-bar">
                      <span>Add section:</span>
                      {[
                        ['paragraph', 'Paragraph', 'fa-align-left'],
                        ['heading', 'Heading', 'fa-heading'],
                        ['image', 'Image', 'fa-image'],
                        ['list', 'Bullet List', 'fa-list-ul'],
                        ['callout', 'Exam Tip', 'fa-lightbulb'],
                        ['quote', 'Quote', 'fa-quote-left'],
                      ].map(([type, label, icon]) => (
                        <button
                          key={type}
                          type="button"
                          className="bna-btn bna-btn-secondary bna-btn-sm"
                          onClick={() => addBlock(type)}
                        >
                          <i className={`fa-solid ${icon}`} aria-hidden="true"></i> {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Sources & References Manager */}
                  <div className="bna-surface bna-form-stack">
                    <div className="bna-surface-head" style={{ marginBottom: 4 }}>
                      <div>
                        <h3>Sources &amp; Attachments</h3>
                        <p>Cite official syllabi, past papers, URLs, or upload reference PDFs to the database.</p>
                      </div>
                      <button type="button" className="bna-btn bna-btn-secondary bna-btn-sm" onClick={addSource}>
                        <i className="fa-solid fa-plus" aria-hidden="true"></i> Add Source
                      </button>
                    </div>

                    {draft.sources.length === 0 ? (
                      <div className="bna-notice">
                        No sources attached yet. Adding official AKUEB references increases reader trust and SEO authority.
                      </div>
                    ) : (
                      draft.sources.map((src) => (
                        <div key={src.id} className="bna-editorial-block">
                          <div className="bna-grid-2">
                            <input
                              type="text"
                              className="bna-input"
                              placeholder="Source title (e.g., AKUEB SSC I Syllabus 2026)"
                              value={src.title || ''}
                              onChange={(e) => updateSource(src.id, { title: e.target.value })}
                            />
                            <select
                              className="bna-select"
                              value={src.type || 'Official Syllabus'}
                              onChange={(e) => updateSource(src.id, { type: e.target.value })}
                            >
                              {SOURCE_TYPES.map((t) => (
                                <option key={t} value={t}>{t}</option>
                              ))}
                            </select>
                          </div>
                          <div className="bna-grid-2" style={{ marginTop: 8 }}>
                            <input
                              type="url"
                              className="bna-input"
                              placeholder="https://examinationboard.aku.edu/..."
                              value={src.url || ''}
                              onChange={(e) => updateSource(src.id, { url: e.target.value })}
                            />
                            <input
                              type="file"
                              accept=".pdf,.doc,.docx,.txt,image/*"
                              className="bna-input"
                              onChange={(e) => handleSourceFileUpload(src.id, e.target.files?.[0])}
                            />
                          </div>
                          <div style={{ display: 'flex', gap: 8, marginTop: 8, alignItems: 'center' }}>
                            <input
                              type="text"
                              className="bna-input"
                              style={{ flex: 1 }}
                              placeholder="Short citation note or page reference..."
                              value={src.note || ''}
                              onChange={(e) => updateSource(src.id, { note: e.target.value })}
                            />
                            <button
                              type="button"
                              className="bna-btn bna-btn-danger bna-btn-sm"
                              onClick={() => removeSource(src.id)}
                            >
                              Remove
                            </button>
                          </div>
                          {src.fileName && (
                            <small className="bna-hint bna-mono">
                              Stored in DB: {src.fileName}
                            </small>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Right Settings & SEO Column */}
                <div className="bna-form-stack">
                  <div className="bna-surface bna-form-stack">
                    <div className="bna-surface-head" style={{ marginBottom: 4 }}>
                      <h3>Cover &amp; Publishing</h3>
                    </div>

                    {resolvedCover && (
                      <img
                        src={resolvedCover}
                        alt={draft.coverAlt || 'Cover preview'}
                        className="bna-editorial-thumb"
                      />
                    )}

                    <div className="bna-field">
                      <label htmlFor="ed-cover-file">Upload Cover Image (Saved to DB)</label>
                      <input
                        id="ed-cover-file"
                        type="file"
                        accept="image/*"
                        className="bna-input"
                        onChange={(e) => handleCoverUpload(e.target.files?.[0])}
                      />
                      {draft.coverFileName && (
                        <small className="bna-hint bna-mono">Stored: {draft.coverFileName}</small>
                      )}
                    </div>

                    <div className="bna-field">
                      <label htmlFor="ed-cover-url">Or Cover Image URL</label>
                      <input
                        id="ed-cover-url"
                        type="text"
                        className="bna-input"
                        placeholder="/assets/optimized/blueprint.webp"
                        value={draft.coverUrl && !draft.coverUrl.startsWith('db://') ? draft.coverUrl : ''}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            coverUrl: e.target.value,
                            coverKey: '',
                            coverFileName: '',
                          }))
                        }
                      />
                    </div>

                    <div className="bna-field">
                      <label htmlFor="ed-cover-alt">Cover Alt Text (SEO)</label>
                      <input
                        id="ed-cover-alt"
                        type="text"
                        className="bna-input"
                        placeholder="Describe the cover image clearly"
                        value={draft.coverAlt || ''}
                        onChange={(e) => updateField('coverAlt', e.target.value)}
                      />
                    </div>

                    <div className="bna-field">
                      <label htmlFor="ed-cat">Category</label>
                      <select
                        id="ed-cat"
                        className="bna-select"
                        value={draft.category}
                        onChange={(e) => updateField('category', e.target.value)}
                      >
                        {WRITE_CATEGORIES.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>

                    <div className="bna-field">
                      <label htmlFor="ed-grade">Target Grade / Level</label>
                      <select
                        id="ed-grade"
                        className="bna-select"
                        value={draft.gradeTag}
                        onChange={(e) => updateField('gradeTag', e.target.value)}
                      >
                        {GRADE_OPTIONS.map((g) => (
                          <option key={g} value={g}>{g}</option>
                        ))}
                      </select>
                    </div>

                    <div className="bna-field">
                      <label htmlFor="ed-tags">Tags (comma-separated)</label>
                      <input
                        id="ed-tags"
                        type="text"
                        className="bna-input"
                        placeholder="AKUEB, SSC I, Grade 9, Past Papers"
                        value={draft.tags || ''}
                        onChange={(e) => updateField('tags', e.target.value)}
                      />
                    </div>

                    <label className="bna-check-row">
                      <input
                        type="checkbox"
                        checked={Boolean(draft.featured)}
                        onChange={(e) => updateField('featured', e.target.checked)}
                      />
                      <span>Feature at top of /blog page</span>
                    </label>
                  </div>

                  {/* Live Google SEO Assistant */}
                  <div className="bna-surface bna-form-stack">
                    <div className="bna-surface-head" style={{ marginBottom: 4 }}>
                      <div>
                        <h3>Google SEO Preview</h3>
                        <p>Optimize title, description &amp; target keywords.</p>
                      </div>
                    </div>

                    <div className="bna-seo-serp-card">
                      <div className="bna-seo-serp-url">
                        {window.location.origin}/blog/{draft.slug || 'article-slug'}
                      </div>
                      <div className="bna-seo-serp-title">
                        {(draft.metaTitle || draft.title || 'AKUEB Guide — Brilliance Nexus Academy').slice(0, 65)}
                      </div>
                      <div className="bna-seo-serp-desc">
                        {(draft.metaDescription || draft.excerpt || 'Write a compelling 120–160 character summary for Google search snippets.').slice(0, 165)}
                      </div>
                    </div>

                    <div className="bna-field">
                      <label htmlFor="ed-meta-title">
                        SEO Meta Title ({metaTitleLen}/60)
                      </label>
                      <input
                        id="ed-meta-title"
                        type="text"
                        className="bna-input"
                        placeholder={draft.title || '30–60 chars ideal'}
                        value={draft.metaTitle || ''}
                        onChange={(e) => updateField('metaTitle', e.target.value)}
                      />
                    </div>

                    <div className="bna-field">
                      <label htmlFor="ed-meta-desc">
                        SEO Meta Description ({metaDescLen}/160)
                      </label>
                      <textarea
                        id="ed-meta-desc"
                        rows={3}
                        className="bna-textarea"
                        placeholder="120–160 characters summarizing what students learn..."
                        value={draft.metaDescription || ''}
                        onChange={(e) => updateField('metaDescription', e.target.value)}
                      />
                    </div>

                    <div className="bna-field">
                      <label htmlFor="ed-keywords">Focus Keywords</label>
                      <input
                        id="ed-keywords"
                        type="text"
                        className="bna-input"
                        placeholder="AKUEB, SSC I Past Papers, Grade 9..."
                        value={draft.focusKeywords || ''}
                        onChange={(e) => updateField('focusKeywords', e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
