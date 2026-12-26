import { useState, useMemo, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { RESOURCE_CATEGORIES } from '../data/resourcesData';
import { fetchCatalogData, getCatalogSnapshotSync } from '../utils/bnaApi';
import { CATALOG_EVENT, getDbFileObjectUrl } from '../utils/bnaCatalogStore';
import { useCart } from '../context/useCart';
import '../styles/ResourcesAndCart.css';

const GRADES = ['All Grades', 'SSC I', 'SSC II', 'HSSC I', 'HSSC II'];

export default function Resources() {
  const { addToCart, cartCount } = useCart();

  const [resources, setResources] = useState(() =>
    getCatalogSnapshotSync().resources.filter((r) => r.status !== 'hidden')
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGrade, setSelectedGrade] = useState('All Grades');
  const [selectedSubject, setSelectedSubject] = useState('All Subjects');
  const [selectedCategory, setSelectedCategory] = useState('All Categories');
  const [sortBy, setSortBy] = useState('popular');
  const [previewResource, setPreviewResource] = useState(null);
  const [toastMessage, setToastMessage] = useState('');

  useEffect(() => {
    let active = true;
    const sync = () => {
      setResources(getCatalogSnapshotSync().resources.filter((r) => r.status !== 'hidden'));
    };
    fetchCatalogData().then((data) => {
      if (!active || !data?.resources) return;
      setResources(data.resources.filter((r) => r.status !== 'hidden'));
    });
    window.addEventListener(CATALOG_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      active = false;
      window.removeEventListener(CATALOG_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const subjects = useMemo(() => {
    const unique = Array.from(new Set(resources.map((r) => r.subject)));
    return ['All Subjects', ...unique];
  }, [resources]);

  const categories = ['All Categories', ...RESOURCE_CATEGORIES.map((c) => c.name)];

  const filteredResources = useMemo(() => {
    return resources.filter((res) => {
      const matchesGrade = selectedGrade === 'All Grades' || res.grade === selectedGrade;
      const matchesSubject = selectedSubject === 'All Subjects' || res.subject === selectedSubject;
      const matchesCategory =
        selectedCategory === 'All Categories' || res.category === selectedCategory;
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        res.title.toLowerCase().includes(q) ||
        res.subject.toLowerCase().includes(q) ||
        res.category.toLowerCase().includes(q) ||
        res.grade.toLowerCase().includes(q);

      return matchesGrade && matchesSubject && matchesCategory && matchesSearch;
    }).sort((a, b) => {
      if (sortBy === 'price-low') return a.price - b.price;
      if (sortBy === 'price-high') return b.price - a.price;
      if (sortBy === 'rating') return b.rating - a.rating;
      return b.popularity - a.popularity;
    });
  }, [resources, searchQuery, selectedGrade, selectedSubject, selectedCategory, sortBy]);

  async function openResourcePreview(res) {
    let url = res.previewUrl && !res.previewUrl.startsWith('db://') ? res.previewUrl : '';
    let isBlob = false;
    if (res.previewKey) {
      const objUrl = await getDbFileObjectUrl(res.previewKey);
      if (objUrl) {
        url = objUrl;
        isBlob = true;
      }
    }
    if (!url) return;
    setPreviewResource({ ...res, resolvedPreviewUrl: url, isBlob });
  }

  function closeResourcePreview() {
    if (previewResource?.isBlob && previewResource?.resolvedPreviewUrl) {
      URL.revokeObjectURL(previewResource.resolvedPreviewUrl);
    }
    setPreviewResource(null);
  }

  function handleResetFilters() {
    setSearchQuery('');
    setSelectedGrade('All Grades');
    setSelectedSubject('All Subjects');
    setSelectedCategory('All Categories');
    setSortBy('popular');
  }

  function handleAdd(resource) {
    addToCart(resource, 1);
    setToastMessage(`Added "${resource.title}" (Hardcopy) to cart.`);
    setTimeout(() => setToastMessage(''), 2600);
  }

  function handleCategoryCardClick(categoryName) {
    setSelectedCategory(categoryName);
    const el = document.getElementById('bna-marketplace-section');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  }

  return (
    <main className="bna-res-page">
      {toastMessage && (
        <div className="bna-res-toast" role="status">
          <i className="fa-solid fa-circle-check" aria-hidden="true"></i>
          <span>{toastMessage}</span>
          <Link to="/cart" className="bna-res-toast-link">
            View Cart ({cartCount})
          </Link>
        </div>
      )}

      {/* Hero Section */}
      <section className="bna-res-hero">
        <div className="bna-res-container">
          <div className="bna-res-badge">
            <i className="fa-solid fa-crown" aria-hidden="true"></i>
            <span>Hardcopy Print Marketplace</span>
          </div>

          <h1 className="bna-res-hero-title">
            AKU-EB Study Notes
            <br />
            &amp; Learning Resources
          </h1>

          <p className="bna-res-hero-subtitle">
            Professionally printed study material built by Brilliance Nexus Academy to help AKU-EB
            students revise smarter, practice faster and score higher. Preview sample pages first and
            order hardcopies delivered straight to your doorstep.
          </p>

          <div className="bna-res-search-box">
            <i className="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Study Notes, Formula Sheets, Answer Keys..."
              aria-label="Search study resources"
            />
            {searchQuery && (
              <button
                type="button"
                className="bna-res-clear-search"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
              >
                <i className="fa-solid fa-xmark" aria-hidden="true"></i>
              </button>
            )}
          </div>

          <div className="bna-res-stats-bar">
            <div className="bna-res-stat-item">
              <span className="bna-res-stat-label">Hardcopy Titles</span>
              <strong>{resources.length}</strong>
              <small>Curated Prints</small>
            </div>
            <div className="bna-res-stat-item">
              <span className="bna-res-stat-label">Structured</span>
              <strong>4</strong>
              <small>Categories</small>
            </div>
            <div className="bna-res-stat-item">
              <span className="bna-res-stat-label">Subjects</span>
              <strong>{subjects.length - 1}</strong>
              <small>AKU-EB Aligned</small>
            </div>
            <div className="bna-res-stat-item">
              <span className="bna-res-stat-label">Hardcopy Delivery</span>
              <strong>COD / Online</strong>
              <small>Doorstep Dispatch</small>
            </div>
          </div>
        </div>
      </section>

      {/* Marketplace Filter & Resource Cards */}
      <section id="bna-marketplace-section" className="bna-res-marketplace">
        <div className="bna-res-container">
          <div className="bna-res-section-head">
            <span className="bna-res-pill-gold">Marketplace</span>
            <h2>Browse Hardcopy Resources</h2>
            <p>Filter resources by grade, subject and category to quickly find exactly what you need.</p>
          </div>

          <div className="bna-res-grade-tabs" role="tablist" aria-label="Filter by Grade">
            {GRADES.map((grade) => (
              <button
                key={grade}
                type="button"
                role="tab"
                aria-selected={selectedGrade === grade}
                className={`bna-res-grade-btn ${selectedGrade === grade ? 'is-active' : ''}`}
                onClick={() => setSelectedGrade(grade)}
              >
                {grade}
              </button>
            ))}
          </div>

          <div className="bna-res-filter-card">
            <div className="bna-res-filter-group">
              <label htmlFor="filter-subject">
                <i className="fa-solid fa-book" aria-hidden="true"></i> SUBJECT
              </label>
              <select
                id="filter-subject"
                value={selectedSubject}
                onChange={(e) => setSelectedSubject(e.target.value)}
              >
                {subjects.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </div>

            <div className="bna-res-filter-group">
              <label htmlFor="filter-category">
                <i className="fa-solid fa-layer-group" aria-hidden="true"></i> CATEGORY
              </label>
              <select
                id="filter-category"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="bna-res-filter-group">
              <label htmlFor="filter-sort">
                <i className="fa-solid fa-arrow-up-wide-short" aria-hidden="true"></i> SORT
              </label>
              <select
                id="filter-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
              >
                <option value="popular">Most Popular</option>
                <option value="rating">Highest Rated</option>
                <option value="price-low">Price: Low to High</option>
                <option value="price-high">Price: High to Low</option>
              </select>
            </div>

            <button type="button" className="bna-res-reset-btn" onClick={handleResetFilters}>
              <i className="fa-solid fa-rotate-left" aria-hidden="true"></i> Reset
            </button>
          </div>

          <div className="bna-res-count-line">
            Showing {filteredResources.length} of {resources.length} visible resources
          </div>

          {filteredResources.length === 0 ? (
            <div className="bna-res-empty">
              <i className="fa-regular fa-folder-open" aria-hidden="true"></i>
              <h3>No matching resources found</h3>
              <p>Try clearing your search or resetting the grade and subject filters.</p>
              <button type="button" className="bna-res-reset-btn" onClick={handleResetFilters}>
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="bna-res-grid">
              {filteredResources.map((res) => {
                const comingSoon = res.status === 'coming_soon';

                return (
                  <article key={res.id} className="bna-res-card">
                    <div className="bna-res-card-ribbon" aria-hidden="true"></div>

                    <div className="bna-res-card-top">
                      <div className="bna-res-card-icon">
                        <i className="fa-solid fa-book" aria-hidden="true"></i>
                      </div>
                      <span className={`bna-res-price-pill ${comingSoon ? 'is-soon' : ''}`}>
                        {comingSoon ? 'Coming Soon' : `PKR ${res.price}`}
                      </span>
                    </div>

                    <span className="bna-res-cat-tag">{res.category}</span>

                    <h3 className="bna-res-card-title">{res.title}</h3>

                    <div className="bna-res-meta-grid">
                      <span>
                        <i className="fa-solid fa-graduation-cap" aria-hidden="true"></i> {res.grade}
                      </span>
                      <span>
                        <i className="fa-solid fa-book-bookmark" aria-hidden="true"></i> {res.subject}
                      </span>
                      <span>
                        <i className="fa-regular fa-file-lines" aria-hidden="true"></i> {res.pages} Pages
                      </span>
                      <span>
                        <i className="fa-regular fa-eye" aria-hidden="true"></i> {res.views} Views
                      </span>
                    </div>

                    <div className="bna-res-rating">
                      <span className="bna-res-stars" aria-label={`Rated ${res.rating} out of 5`}>
                        ★★★★★
                      </span>
                      <small>({res.rating.toFixed(1)})</small>
                    </div>

                    <div className="bna-res-card-actions">
                      {comingSoon || (!res.previewUrl && !res.previewKey) ? (
                        <button type="button" className="bna-res-btn-preview is-disabled" disabled>
                          <i className="fa-regular fa-eye-slash" aria-hidden="true"></i> No Preview
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="bna-res-btn-preview"
                          onClick={() => openResourcePreview(res)}
                        >
                          <i className="fa-regular fa-eye" aria-hidden="true"></i> Preview
                        </button>
                      )}

                      {comingSoon ? (
                        <button type="button" className="bna-res-btn-cart is-disabled" disabled>
                          <i className="fa-regular fa-clock" aria-hidden="true"></i> Coming Soon
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="bna-res-btn-cart"
                          onClick={() => handleAdd(res)}
                        >
                          <i className="fa-solid fa-cart-shopping" aria-hidden="true"></i> Add to Cart
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Browse by Category */}
      <section className="bna-res-categories-sec">
        <div className="bna-res-container">
          <div className="bna-res-section-head">
            <span className="bna-res-pill-gold">Explore</span>
            <h2>Browse by Category</h2>
            <p>Quickly find notes, formula sheets, answer keys and focused revision resources.</p>
          </div>

          <div className="bna-res-cat-grid">
            {RESOURCE_CATEGORIES.map((cat) => (
              <button
                key={cat.name}
                type="button"
                className="bna-res-cat-card"
                onClick={() => handleCategoryCardClick(cat.name)}
              >
                <div className={`bna-res-cat-icon ${cat.colorClass}`}>
                  <i className={cat.icon} aria-hidden="true"></i>
                </div>
                <h3>{cat.name}</h3>
                <p>{cat.description}</p>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Preview Modal */}
      {previewResource && (
        <div
          className="bna-res-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bna-preview-title"
          onClick={closeResourcePreview}
        >
          <div className="bna-res-modal" onClick={(e) => e.stopPropagation()}>
            <div className="bna-res-modal-head">
              <div>
                <span className="bna-res-cat-tag">{previewResource.category}</span>
                <h3 id="bna-preview-title">{previewResource.title}</h3>
                <small>
                  {previewResource.grade} • {previewResource.subject} • {previewResource.pages} Pages
                </small>
              </div>
              <div className="bna-res-modal-head-actions">
                <a
                  href={previewResource.resolvedPreviewUrl || previewResource.previewUrl}
                  download={previewResource.previewFileName || `${previewResource.title}-preview.pdf`}
                  className="bna-res-btn-preview"
                >
                  <i className="fa-solid fa-download" aria-hidden="true"></i> Download
                </a>
                <button
                  type="button"
                  className="bna-res-modal-close"
                  onClick={closeResourcePreview}
                  aria-label="Close preview"
                >
                  <i className="fa-solid fa-xmark" aria-hidden="true"></i>
                </button>
              </div>
            </div>

            <div className="bna-res-modal-body">
              <iframe
                src={`${previewResource.resolvedPreviewUrl || previewResource.previewUrl}#toolbar=0`}
                title={`Preview of ${previewResource.title}`}
                className="bna-res-preview-frame"
              />
            </div>

            <div className="bna-res-modal-foot">
              <div className="bna-res-modal-price">
                <span>Hardcopy Price:</span>
                <strong>PKR {previewResource.price}</strong>
              </div>
              <button
                type="button"
                className="bna-res-btn-cart"
                onClick={() => {
                  handleAdd(previewResource);
                  closeResourcePreview();
                }}
              >
                <i className="fa-solid fa-cart-shopping" aria-hidden="true"></i> Add to Cart
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}