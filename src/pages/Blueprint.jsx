import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BLUEPRINT_BOARDS,
  BLUEPRINT_CLASSES,
} from '../data/blueprintsData';
import { fetchCatalogData, getCatalogSnapshotSync } from '../utils/bnaApi';
import { CATALOG_EVENT, getDbFileObjectUrl } from '../utils/bnaCatalogStore';
import { useCart } from '../context/useCart';
import BlueprintCtaBlock from '../BNAComponents/BlueprintCtaBlock';
import '../styles/Blueprint.css';
import '../styles/Portals.css';

export default function Blueprint() {
  const { addToCart, cartCount } = useCart();

  const [blueprints, setBlueprints] = useState(() =>
    getCatalogSnapshotSync().blueprints.filter((b) => b.status !== 'hidden')
  );
  const [resolvedImages, setResolvedImages] = useState({});
  const [previewBp, setPreviewBp] = useState(null);
  const [selectedBoard, setSelectedBoard] = useState('AKUEB');
  const [selectedClass, setSelectedClass] = useState('All Classes');
  const [selectedSubject, setSelectedSubject] = useState('All Subjects');
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState('');

  useEffect(() => {
    document.title =
      'Blueprint Library — Topical Solved Past Papers & Exam Blueprints | Brilliance Nexus Academy';
  }, []);

  useEffect(() => {
    let active = true;
    const sync = () => {
      setBlueprints(getCatalogSnapshotSync().blueprints.filter((b) => b.status !== 'hidden'));
    };
    fetchCatalogData().then((data) => {
      if (!active || !data?.blueprints) return;
      setBlueprints(data.blueprints.filter((b) => b.status !== 'hidden'));
    });
    window.addEventListener(CATALOG_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      active = false;
      window.removeEventListener(CATALOG_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const keys = blueprints.filter((b) => b.imageKey).map((b) => b.imageKey);
    if (keys.length === 0) return undefined;
    Promise.all(keys.map(async (k) => [k, await getDbFileObjectUrl(k)])).then((entries) => {
      if (!active) {
        entries.forEach(([, u]) => { if (u) URL.revokeObjectURL(u); });
        return;
      }
      const next = {};
      entries.forEach(([k, u]) => { if (u) next[k] = u; });
      setResolvedImages(next);
    });
    return () => {
      active = false;
    };
  }, [blueprints]);

  const subjects = useMemo(() => {
    const unique = Array.from(new Set(blueprints.map((item) => item.subject)));
    return ['All Subjects', ...unique];
  }, [blueprints]);

  const filteredBlueprints = useMemo(() => {
    return blueprints.filter((bp) => {
      const matchesBoard = selectedBoard === 'All Boards' || bp.board === selectedBoard;
      const matchesClass = selectedClass === 'All Classes' || bp.grade === selectedClass;
      const matchesSubject =
        selectedSubject === 'All Subjects' || bp.subject === selectedSubject;
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        bp.title.toLowerCase().includes(q) ||
        bp.subject.toLowerCase().includes(q) ||
        bp.grade.toLowerCase().includes(q) ||
        bp.board.toLowerCase().includes(q) ||
        bp.description.toLowerCase().includes(q);

      return matchesBoard && matchesClass && matchesSubject && matchesSearch;
    }).sort((a, b) => b.popularity - a.popularity);
  }, [blueprints, selectedBoard, selectedClass, selectedSubject, searchQuery]);

  async function openBlueprintPreview(bp) {
    let url = bp.previewUrl && !bp.previewUrl.startsWith('db://') ? bp.previewUrl : '';
    let isBlob = false;
    if (bp.previewKey) {
      const objUrl = await getDbFileObjectUrl(bp.previewKey);
      if (objUrl) {
        url = objUrl;
        isBlob = true;
      }
    }
    if (!url) return;
    setPreviewBp({ ...bp, resolvedPreviewUrl: url, isBlob });
  }

  function closeBlueprintPreview() {
    if (previewBp?.isBlob && previewBp?.resolvedPreviewUrl) {
      URL.revokeObjectURL(previewBp.resolvedPreviewUrl);
    }
    setPreviewBp(null);
  }

  function handleReset() {
    setSelectedBoard('All Boards');
    setSelectedClass('All Classes');
    setSelectedSubject('All Subjects');
    setSearchQuery('');
  }

  function handleAddBlueprintToCart(bp) {
    addToCart(
      {
        id: bp.id,
        title: `${bp.title} (${bp.edition})`,
        category: 'Blueprint',
        grade: bp.grade,
        subject: bp.subject,
        price: bp.price,
        status: bp.status,
      },
      1
    );
    setToastMessage(`Added "${bp.title}" to cart.`);
    setTimeout(() => setToastMessage(''), 2600);
  }

  return (
    <main className="bna-bp-page">
      {toastMessage && (
        <div className="bna-bp-toast" role="status">
          <i className="fa-solid fa-circle-check" aria-hidden="true"></i>
          <span>{toastMessage}</span>
          <Link to="/cart" className="bna-bp-toast-link">
            View Cart ({cartCount})
          </Link>
        </div>
      )}

      {/* Hero Section */}
      <section className="bna-bp-hero" aria-labelledby="bp-hero-heading">
        <div className="bna-bp-container">
          <div className="bna-bp-hero-badge">
            <i className="fa-solid fa-compass-drafting" aria-hidden="true"></i>
            <span>Brilliance Nexus Academy • Academic Year 2027</span>
          </div>

          <h1 id="bp-hero-heading" className="bna-bp-hero-title">
            Exam <span>Blueprint Library</span>
          </h1>

          <p className="bna-bp-hero-subtitle">
            Structured exam blueprints and topical solved past papers designed to help students
            focus on high-value concepts, practice board-style questions, and prepare with clarity.
          </p>

          <div className="bna-bp-hero-actions">
            <a href="#bna-blueprint-catalogue" className="bna-bp-btn-primary">
              <i className="fa-solid fa-magnifying-glass" aria-hidden="true"></i> Browse Blueprints
            </a>
            <Link to="/resources" className="bna-bp-btn-secondary">
              <i className="fa-solid fa-book-open" aria-hidden="true"></i> Study Notes &amp; Resources
            </Link>
            <Link to="/enrollment" className="bna-bp-btn-outline">
              Enroll with BNA
            </Link>
          </div>
        </div>
      </section>

      {/* Main Blueprint Library Catalogue */}
      <section
        id="bna-blueprint-catalogue"
        className="bna-bp-library-sec"
        aria-labelledby="bp-catalogue-heading"
      >
        <div className="bna-bp-container">
          <header className="bna-bp-library-head">
            <span className="bna-bp-eyebrow">BLUEPRINT LIBRARY</span>
            <h2 id="bp-catalogue-heading">Find Your Blueprint</h2>
            <p>
              Filter the catalogue by board, class or subject. Blueprints do not require student
              sign-in.
            </p>
          </header>

          {/* Filter & Search Bar */}
          <div className="bna-bp-filter-bar" role="search" aria-label="Filter Blueprints">
            <div className="bna-bp-filter-col">
              <label htmlFor="bp-board">BOARD</label>
              <select
                id="bp-board"
                value={selectedBoard}
                onChange={(e) => setSelectedBoard(e.target.value)}
              >
                {BLUEPRINT_BOARDS.map((board) => (
                  <option key={board} value={board}>
                    {board}
                  </option>
                ))}
              </select>
            </div>

            <div className="bna-bp-filter-col">
              <label htmlFor="bp-class">CLASS</label>
              <select
                id="bp-class"
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
              >
                {BLUEPRINT_CLASSES.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            </div>

            <div className="bna-bp-filter-col">
              <label htmlFor="bp-subject">SUBJECT</label>
              <select
                id="bp-subject"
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

            <div className="bna-bp-filter-col is-search">
              <label htmlFor="bp-search">SEARCH</label>
              <div className="bna-bp-search-input">
                <i className="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
                <input
                  id="bp-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search blueprints"
                />
              </div>
            </div>

            <button
              type="button"
              className="bna-bp-reset-btn"
              onClick={handleReset}
            >
              <i className="fa-solid fa-rotate-left" aria-hidden="true"></i> Reset
            </button>
          </div>

          {/* Count & Policy Strip */}
          <div className="bna-bp-status-strip">
            <span>{filteredBlueprints.length} blueprints shown</span>
            <span>
              Only past papers provide direct downloads. Blueprint files are view-only or ordered
              through BNA.
            </span>
          </div>

          {/* Blueprint Cards Grid */}
          {filteredBlueprints.length === 0 ? (
            <div className="bna-bp-empty">
              <h3>No matching blueprints found</h3>
              <p>Try adjusting your board, class, subject, or search term.</p>
              <button type="button" className="bna-bp-btn-primary" onClick={handleReset}>
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="bna-bp-grid">
              {filteredBlueprints.map((bp) => (
                <article key={bp.id} className="bna-bp-card">
                  <div className="bna-bp-card-banner">
                    <span className="bna-bp-watermark" aria-hidden="true">
                      BNA
                    </span>

                    <div className="bna-bp-banner-left">
                      <span className="bna-bp-board-pill">{bp.board}</span>
                      <h3 className="bna-bp-card-title">{bp.title}</h3>
                      <span className="bna-bp-edition">{bp.edition}</span>
                    </div>

                    <div className={`bna-bp-book-art ${bp.coverTheme}`} aria-hidden="true">
                      <img
                        src={(bp.imageKey && resolvedImages[bp.imageKey]) || bp.image || '/assets/optimized/blueprint.webp'}
                        alt=""
                        className="bna-bp-book-img"
                        loading="lazy"
                        decoding="async"
                      />
                    </div>
                  </div>

                  <div className="bna-bp-card-body">
                    <div className="bna-bp-tags">
                      <span className="bna-bp-tag">{bp.grade}</span>
                      <span className="bna-bp-tag">{bp.subject}</span>
                    </div>

                    <p className="bna-bp-card-desc">{bp.description}</p>

                    <div className="bna-bp-price-row">
                      <span className="bna-bp-avail">{bp.availability}</span>
                      <strong className="bna-bp-price">Rs {Number(bp.price).toLocaleString()}</strong>
                    </div>

                    <div className="bna-bp-card-actions">
                      {(bp.previewKey || (bp.previewUrl && !bp.previewUrl.startsWith('db://'))) ? (
                        <button
                          type="button"
                          className="bna-bp-btn-nopreview"
                          style={{ cursor: 'pointer', opacity: 1 }}
                          onClick={() => openBlueprintPreview(bp)}
                        >
                          <i className="fa-regular fa-eye" aria-hidden="true"></i> Preview
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="bna-bp-btn-nopreview"
                          disabled
                        >
                          <i className="fa-solid fa-ban" aria-hidden="true"></i> No Preview
                        </button>
                      )}

                      <button
                        type="button"
                        className="bna-bp-btn-addcart"
                        onClick={() => handleAddBlueprintToCart(bp)}
                      >
                        <i className="fa-solid fa-cart-shopping" aria-hidden="true"></i> Add to Cart
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}

          {/* SEO-Friendly Academic Guide & Contextual CTAs */}
          <article className="bna-bp-seo-guide">
            <h3>How BNA Exam Blueprints &amp; Topical Solved Past Papers Support Preparation</h3>
            <p>
              Each Brilliance Nexus Academy blueprint organizes syllabus topics and topical solved
              past papers so students can pinpoint recurring exam themes across{' '}
              <strong>SSC I</strong>, <strong>SSC II</strong>, <strong>HSSC I</strong>, and{' '}
              <strong>HSSC II</strong>. Pair blueprints with{' '}
              <Link to="/resources">BNA Study Notes &amp; Formula Sheets</Link>, explore{' '}
              <Link to="/courses">Academic Programs</Link>, or proceed to{' '}
              <Link to="/enrollment">Student Enrollment</Link> for structured online mentoring.
            </p>
          </article>

          <BlueprintCtaBlock context="resources" variant="banner" />
        </div>
      </section>

      {previewBp && (
        <div
          className="bna-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={closeBlueprintPreview}
        >
          <div className="bna-modal is-wide" onClick={(e) => e.stopPropagation()}>
            <div className="bna-toolbar">
              <h3>{previewBp.title} — {previewBp.edition}</h3>
              <button type="button" className="bna-btn bna-btn-secondary bna-btn-sm" onClick={closeBlueprintPreview}>
                Close
              </button>
            </div>
            <iframe
              src={`${previewBp.resolvedPreviewUrl}#toolbar=0`}
              title={`Preview of ${previewBp.title}`}
              style={{ width: '100%', height: '68vh', border: '1px solid var(--p-border)', borderRadius: 8 }}
            />
          </div>
        </div>
      )}
    </main>
  );
}