import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BLOG_CATEGORIES } from '../data/blogData';
import { BLOG_EVENT, fetchBlogSnapshot, getBlogSnapshotSync } from '../utils/bnaApi';
import { getDbFileObjectUrl } from '../utils/bnaCatalogStore';
import { applyPageSeo } from '../utils/seo';
import '../styles/BlogAndAbout.css';

function normalizePostCover(post, resolvedUrls) {
  if (post.coverKey && resolvedUrls[post.coverKey]) return resolvedUrls[post.coverKey];
  if (post.coverUrl && !post.coverUrl.startsWith('db://')) return post.coverUrl;
  return '/assets/optimized/blueprint.webp';
}

export default function Blog() {
  const { slug } = useParams();
  const navigate = useNavigate();

  const [posts, setPosts] = useState(() =>
    getBlogSnapshotSync().blogPosts.filter((p) => p.status === 'published')
  );
  const [resolvedUrls, setResolvedUrls] = useState({});
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All Posts');

  const activePost = useMemo(() => {
    if (!slug) return null;
    return posts.find((p) => p.slug === slug || p.id === slug) || null;
  }, [posts, slug]);

  // Live sync when Editorial Studio publishes or updates articles
  useEffect(() => {
    let active = true;
    const sync = () => {
      setPosts(getBlogSnapshotSync().blogPosts.filter((p) => p.status === 'published'));
    };
    fetchBlogSnapshot().then((data) => {
      if (!active || !Array.isArray(data?.blogPosts)) return;
      setPosts(data.blogPosts.filter((p) => p.status === 'published'));
    });
    window.addEventListener(BLOG_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      active = false;
      window.removeEventListener(BLOG_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  // Resolve IndexedDB cover & inline images for published articles
  useEffect(() => {
    let active = true;
    const keys = new Set();
    posts.forEach((p) => {
      if (p.coverKey) keys.add(p.coverKey);
      (p.contentBlocks || []).forEach((b) => {
        if (b.imageKey) keys.add(b.imageKey);
      });
    });
    const list = Array.from(keys);
    if (list.length === 0) return undefined;

    Promise.all(list.map(async (k) => [k, await getDbFileObjectUrl(k)])).then((entries) => {
      if (!active) {
        entries.forEach(([, u]) => {
          if (u) URL.revokeObjectURL(u);
        });
        return;
      }
      const next = {};
      entries.forEach(([k, u]) => {
        if (u) next[k] = u;
      });
      setResolvedUrls(next);
    });
    return () => {
      active = false;
    };
  }, [posts]);

  // Article-level SEO & Schema.org Article JSON-LD when reading a post
  useEffect(() => {
    if (!activePost) return;
    applyPageSeo({
      title: `${activePost.metaTitle || activePost.title} | BNA Blog`,
      description: activePost.metaDescription || activePost.excerpt,
      keywords: activePost.focusKeywords || activePost.tags || 'AKUEB, Study Guide',
      ogType: 'article',
      ogImage:
        activePost.coverUrl && !activePost.coverUrl.startsWith('db://')
          ? activePost.coverUrl
          : '/assets/optimized/blueprint.webp',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: activePost.title,
        description: activePost.excerpt,
        author: {
          '@type': 'Person',
          name: activePost.authorName || 'BNA Editorial Team',
        },
        publisher: {
          '@type': 'EducationalOrganization',
          name: 'Brilliance Nexus Academy',
        },
        datePublished: activePost.createdAt || undefined,
        dateModified: activePost.updatedAt || undefined,
        articleSection: activePost.category,
        keywords: activePost.tags || activePost.focusKeywords,
        citation: (activePost.sources || [])
          .map((s) => s.url || s.title)
          .filter(Boolean),
      },
    });
  }, [activePost]);

  const filteredPosts = useMemo(() => {
    return posts.filter((post) => {
      const matchesCat =
        selectedCategory === 'All Posts' || post.category === selectedCategory;
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        (post.title || '').toLowerCase().includes(q) ||
        (post.excerpt || '').toLowerCase().includes(q) ||
        (post.category || '').toLowerCase().includes(q) ||
        (post.gradeTag || '').toLowerCase().includes(q) ||
        (post.tags || '').toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [posts, searchQuery, selectedCategory]);

  const featuredPost =
    filteredPosts.find((p) => p.featured) || filteredPosts[0] || null;
  const gridPosts = featuredPost
    ? filteredPosts.filter((p) => p.id !== featuredPost.id)
    : [];

  function openPost(post) {
    navigate(`/blog/${post.slug || post.id}`);
  }

  function closePost() {
    navigate('/blog');
  }

  async function handleDownloadSource(src) {
    const url = await getDbFileObjectUrl(src.fileKey);
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = src.fileName || 'source-attachment';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  return (
    <main className="bna-ba-page">
      {/* Hero */}
      <section className="bna-ba-hero">
        <div className="bna-ba-container">
          <div className="bna-ba-badge">
            <i className="fa-solid fa-feather-pointed" aria-hidden="true"></i>
            <span>BNA Editorial &amp; Exam Insights</span>
          </div>

          <h1 className="bna-ba-hero-title">
            Study Guides, Tips &amp;
            <br />
            AKUEB Blog
          </h1>

          <p className="bna-ba-hero-subtitle">
            Actionable exam strategies, cited subject revision guides, and SSC I (Grade 9) to HSSC II
            updates authored by the Brilliance Nexus Academy Editorial Studio.
          </p>

          <div className="bna-ba-search-box">
            <i className="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search AKUEB articles, exam tips, SSC I past papers..."
              aria-label="Search blog articles"
            />
          </div>
        </div>
      </section>

      {/* Category Filters & Articles */}
      <section className="bna-ba-sec">
        <div className="bna-ba-container">
          <div className="bna-blog-cat-bar" role="tablist" aria-label="Blog Categories">
            {BLOG_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={selectedCategory === cat}
                className={`bna-blog-cat-btn ${selectedCategory === cat ? 'is-active' : ''}`}
                onClick={() => setSelectedCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          {filteredPosts.length === 0 ? (
            <div className="bna-ba-empty">
              <i className="fa-regular fa-newspaper" aria-hidden="true"></i>
              <h3>No articles found</h3>
              <p>Try another search keyword or switch back to All Posts.</p>
              <button
                type="button"
                className="bna-ba-btn-primary"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('All Posts');
                }}
              >
                Reset Filter
              </button>
            </div>
          ) : (
            <>
              {featuredPost && (
                <article className="bna-blog-featured-card">
                  <div className="bna-blog-featured-media">
                    <img
                      src={normalizePostCover(featuredPost, resolvedUrls)}
                      alt={featuredPost.coverAlt || featuredPost.title}
                      className="bna-blog-cover-img"
                      loading="lazy"
                    />
                  </div>
                  <div className="bna-blog-featured-content">
                    <div className="bna-blog-meta-pills">
                      <span className="bna-ba-pill-blue">{featuredPost.category}</span>
                      <span className="bna-ba-pill-gold">{featuredPost.gradeTag}</span>
                      <span className="bna-blog-meta-muted">
                        {featuredPost.publishedAt} • {featuredPost.readTime}
                      </span>
                    </div>

                    <h2>{featuredPost.title}</h2>
                    <p>{featuredPost.excerpt}</p>

                    <div className="bna-blog-card-foot">
                      <span className="bna-blog-author">
                        <i className="fa-regular fa-user" aria-hidden="true"></i>{' '}
                        {featuredPost.authorName}
                      </span>
                      <button
                        type="button"
                        className="bna-ba-btn-primary"
                        onClick={() => openPost(featuredPost)}
                      >
                        Read Article <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
                      </button>
                    </div>
                  </div>
                </article>
              )}

              {gridPosts.length > 0 && (
                <div className="bna-blog-grid">
                  {gridPosts.map((post) => (
                    <article key={post.id} className="bna-blog-card">
                      <div className="bna-blog-card-media">
                        <img
                          src={normalizePostCover(post, resolvedUrls)}
                          alt={post.coverAlt || post.title}
                          className="bna-blog-cover-img"
                          loading="lazy"
                        />
                      </div>

                      <div className="bna-blog-card-body">
                        <div className="bna-blog-meta-pills">
                          <span className="bna-ba-pill-blue">{post.category}</span>
                          <span className="bna-ba-pill-gold">{post.gradeTag}</span>
                        </div>

                        <h3>{post.title}</h3>
                        <p>{post.excerpt}</p>

                        <div className="bna-blog-card-meta">
                          <span>{post.publishedAt}</span>
                          <span>•</span>
                          <span>{post.readTime}</span>
                          {(post.sources || []).length > 0 && (
                            <>
                              <span>•</span>
                              <span>{post.sources.length} source{post.sources.length > 1 ? 's' : ''}</span>
                            </>
                          )}
                        </div>

                        <button
                          type="button"
                          className="bna-ba-btn-outline"
                          onClick={() => openPost(post)}
                        >
                          Read Full Guide
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          )}

          <div className="bna-blog-editorial-note">
            <span>Are you an approved BNA writer?</span>
            <Link to="/account">Sign in to Editorial Studio →</Link>
          </div>
        </div>
      </section>

      {/* Rich Article Reader Modal (deep-linked via /blog/:slug) */}
      {activePost && (
        <div
          className="bna-ba-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bna-article-title"
          onClick={closePost}
        >
          <div className="bna-ba-modal" onClick={(e) => e.stopPropagation()}>
            <div className="bna-ba-modal-head">
              <div>
                <div className="bna-blog-meta-pills" style={{ marginBottom: 6 }}>
                  <span className="bna-ba-pill-blue">{activePost.category}</span>
                  <span className="bna-ba-pill-gold">{activePost.gradeTag}</span>
                </div>
                <h2 id="bna-article-title">{activePost.title}</h2>
                <small>
                  By {activePost.authorName} • {activePost.publishedAt} • {activePost.readTime}
                </small>
              </div>
              <button
                type="button"
                className="bna-ba-modal-close"
                onClick={closePost}
                aria-label="Close article"
              >
                <i className="fa-solid fa-xmark" aria-hidden="true"></i>
              </button>
            </div>

            <div className="bna-ba-modal-body">
              <img
                src={normalizePostCover(activePost, resolvedUrls)}
                alt={activePost.coverAlt || activePost.title}
                className="bna-blog-modal-img"
              />

              {(activePost.contentBlocks || []).map((blk) => {
                if (blk.type === 'heading') {
                  return (
                    <h3 key={blk.id} className="bna-blog-modal-heading">
                      {blk.text}
                    </h3>
                  );
                }
                if (blk.type === 'quote') {
                  return (
                    <blockquote key={blk.id} className="bna-blog-modal-quote">
                      {blk.text}
                      {blk.caption && <cite>— {blk.caption}</cite>}
                    </blockquote>
                  );
                }
                if (blk.type === 'callout') {
                  return (
                    <div key={blk.id} className="bna-blog-modal-callout">
                      <strong>{blk.label || 'AKUEB Exam Tip'}</strong>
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
                    <ul key={blk.id} className="bna-blog-modal-list">
                      {items.map((it, i) => (
                        <li key={i}>{it}</li>
                      ))}
                    </ul>
                  );
                }
                if (blk.type === 'image') {
                  const imgSrc =
                    (blk.imageKey && resolvedUrls[blk.imageKey]) ||
                    (blk.imageUrl && !blk.imageUrl.startsWith('db://') ? blk.imageUrl : '');
                  return imgSrc ? (
                    <figure key={blk.id} className="bna-blog-modal-figure">
                      <img src={imgSrc} alt={blk.caption || 'Article visual'} />
                      {blk.caption && <figcaption>{blk.caption}</figcaption>}
                    </figure>
                  ) : null;
                }
                return (
                  <p key={blk.id} className="bna-blog-modal-para">
                    {blk.text}
                  </p>
                );
              })}

              {(activePost.sources || []).length > 0 && (
                <section className="bna-blog-sources-box">
                  <h4>Sources &amp; References</h4>
                  <ol>
                    {activePost.sources.map((src) => (
                      <li key={src.id}>
                        <strong>{src.title || 'Reference'}</strong>
                        {src.type && <span className="bna-blog-source-type"> · {src.type}</span>}
                        {src.note && <p>{src.note}</p>}
                        <div className="bna-blog-source-links">
                          {src.url && (
                            <a href={src.url} target="_blank" rel="noopener noreferrer">
                              Open Source <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i>
                            </a>
                          )}
                          {src.fileKey && (
                            <button
                              type="button"
                              className="bna-blog-source-dl"
                              onClick={() => handleDownloadSource(src)}
                            >
                              <i className="fa-solid fa-download" aria-hidden="true"></i>{' '}
                              {src.fileName || 'Download Attachment'}
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ol>
                </section>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}