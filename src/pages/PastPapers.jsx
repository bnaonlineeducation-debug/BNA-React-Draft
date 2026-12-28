import { useState, useMemo, useEffect } from 'react';
import {
  GRADE_THEMES,
  PAPER_CATEGORIES,
  SUBJECT_ICONS,
} from '../data/pastPapersData';
import { fetchCatalogData, getCatalogSnapshotSync } from '../utils/bnaApi';
import { CATALOG_EVENT, getDbFileObjectUrl } from '../utils/bnaCatalogStore';
import '../styles/PastPapers.css';
import BlueprintAlertModal from '../BNAComponents/BlueprintAlertModal';
import { applyPageSeo } from '../utils/seo';

const GRADE_ORDER = ['SSC I', 'SSC II', 'HSSC I', 'HSSC II'];
const CATEGORY_ORDER = ['yearly', 'model'];

export default function PastPapers() {
  const [papers, setPapers] = useState(() =>
    getCatalogSnapshotSync().pastPapers.filter((p) => p.status !== 'hidden')
  );
  const [resolvedUrls, setResolvedUrls] = useState({});
  const [selectedCategory, setSelectedCategory] = useState('yearly');
  const [selectedGrade, setSelectedGrade] = useState(null);
  const [searchSubject, setSearchSubject] = useState('');
  const [boardFilter, setBoardFilter] = useState('All Boards');
  const [subjectFilter, setSubjectFilter] = useState('All Subjects');
  const [yearFilter, setYearFilter] = useState('All Years');
  const [paperFilter, setPaperFilter] = useState('All Papers');
  const [viewerPaper, setViewerPaper] = useState(null);

  useEffect(() => {
    let active = true;
    const sync = () => {
      setPapers(getCatalogSnapshotSync().pastPapers.filter((p) => p.status !== 'hidden'));
    };
    fetchCatalogData().then((data) => {
      if (!active || !data?.pastPapers) return;
      setPapers(data.pastPapers.filter((p) => p.status !== 'hidden'));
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
    if (!selectedGrade) {
      applyPageSeo({
        title: 'AKUEB Past Papers & Model Papers (SSC I to HSSC II) | BNA',
        description:
          'Download free AKUEB (AKU-EB) yearly past papers and official-pattern model papers for SSC I (Grade 9), SSC II (Grade 10), HSSC I & HSSC II. Filter by subject, year, Paper I MCQs, Paper II CRQs/ERQs, and listening audio.',
        keywords:
          'AKUEB, AKUEB Past Papers, AKUEB Model Papers, SSC I Past Papers, Grade 9 Past Papers AKUEB, SSC I Model Papers AKUEB, SSC II Past Papers, HSSC I Past Papers, HSSC II Past Papers',
      });
      return;
    }
    const theme = GRADE_THEMES[selectedGrade];
    const catMeta = PAPER_CATEGORIES[selectedCategory] || PAPER_CATEGORIES.yearly;
    applyPageSeo({
      title: `${theme.className} (${theme.gradeLabel}) AKUEB ${catMeta.heroTitleSuffix} | BNA`,
      description: `Free ${theme.className} (${theme.gradeLabel}) AKUEB ${catMeta.shortLabel.toLowerCase()} organized by subject, year, Paper I (MCQs), Paper II (CRQs/ERQs), and English listening audio.`,
      keywords: `AKUEB, AKUEB ${catMeta.shortLabel}, ${theme.className} ${catMeta.shortLabel}, ${theme.gradeLabel} ${catMeta.shortLabel} AKUEB, ${theme.className} ${theme.gradeLabel} AKUEB`,
    });
  }, [selectedGrade, selectedCategory]);

  useEffect(() => {
    let active = true;
    const keys = [];
    papers.forEach((p) => {
      if (p.fileKey) keys.push(p.fileKey);
      if (p.audioKey) keys.push(p.audioKey);
    });
    if (keys.length === 0) return undefined;
    Promise.all(keys.map(async (k) => [k, await getDbFileObjectUrl(k)])).then((entries) => {
      if (!active) {
        entries.forEach(([, u]) => { if (u) URL.revokeObjectURL(u); });
        return;
      }
      const next = {};
      entries.forEach(([k, u]) => { if (u) next[k] = u; });
      setResolvedUrls(next);
    });
    return () => {
      active = false;
    };
  }, [papers]);

  const gradePapers = useMemo(() => {
    if (!selectedGrade) return [];
    return papers.filter((p) => {
      const cat = p.paperCategory === 'model' ? 'model' : 'yearly';
      return p.grade === selectedGrade && cat === selectedCategory;
    });
  }, [papers, selectedGrade, selectedCategory]);

  const boards = useMemo(() => {
    const set = new Set(gradePapers.map((p) => p.board));
    return ['All Boards', ...Array.from(set)];
  }, [gradePapers]);

  const subjects = useMemo(() => {
    const set = new Set(gradePapers.map((p) => p.subject));
    return ['All Subjects', ...Array.from(set)];
  }, [gradePapers]);

  const years = useMemo(() => {
    const set = new Set(gradePapers.map((p) => String(p.year)));
    return ['All Years', ...Array.from(set).sort((a, b) => Number(b) - Number(a))];
  }, [gradePapers]);

  const filteredPapers = useMemo(() => {
    return gradePapers.filter((paper) => {
      const matchesBoard = boardFilter === 'All Boards' || paper.board === boardFilter;
      const matchesSubject = subjectFilter === 'All Subjects' || paper.subject === subjectFilter;
      const matchesYear = yearFilter === 'All Years' || String(paper.year) === yearFilter;
      const matchesPaper = paperFilter === 'All Papers' || paper.paperType === paperFilter;
      const q = searchSubject.trim().toLowerCase();
      const matchesSearch =
        !q ||
        paper.subject.toLowerCase().includes(q) ||
        paper.paperType.toLowerCase().includes(q) ||
        String(paper.year).includes(q);

      return matchesBoard && matchesSubject && matchesYear && matchesPaper && matchesSearch;
    });
  }, [gradePapers, boardFilter, subjectFilter, yearFilter, paperFilter, searchSubject]);

  function handleSelectGrade(grade, category = 'yearly') {
    setSelectedCategory(category);
    setSelectedGrade(grade);
    setSearchSubject('');
    setBoardFilter('All Boards');
    setSubjectFilter('All Subjects');
    setYearFilter('All Years');
    setPaperFilter('All Papers');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleSwitchCategory(category) {
    setSelectedCategory(category);
    setSearchSubject('');
    setBoardFilter('All Boards');
    setSubjectFilter('All Subjects');
    setYearFilter('All Years');
    setPaperFilter('All Papers');
  }

  function handleBackToGrades() {
    setSelectedGrade(null);
    setViewerPaper(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleResetFilters() {
    setSearchSubject('');
    setBoardFilter('All Boards');
    setSubjectFilter('All Subjects');
    setYearFilter('All Years');
    setPaperFilter('All Papers');
  }

  // GRADE SELECTION VIEW — Two identical rows: Yearly Past Papers & Model Papers
  if (!selectedGrade) {
    return (
      <main className="bna-pp-page">
        <BlueprintAlertModal
          imageSrc="/assets/optimized/blueprint.webp"
          imageAlt="BNA Exam Blueprints and Topical Solved Past Papers"
          mode="random"
          chance={0.45}
        />
        <section className="bna-pp-hero">
          <div className="bna-pp-container">
            <div className="bna-pp-badge">
              <i className="fa-solid fa-file-lines" aria-hidden="true"></i>
              <span>AKU-EB Examination Archive</span>
            </div>

            <h1 className="bna-pp-hero-title">
              AKU-EB Past Papers &amp; Model Papers
              <br />
              for Grades 9, 10, 11 &amp; 12
            </h1>

            <p className="bna-pp-hero-subtitle">
              Choose your grade from either Yearly Past Papers or Model Papers. Each archive can be
              filtered by board, subject, year and Paper I (MCQs only) or Paper II (CRQs &amp;
              ERQs).
            </p>
          </div>
        </section>

        <section className="bna-pp-grade-picker">
          <div className="bna-pp-container">
            {CATEGORY_ORDER.map((categoryKey, idx) => {
              const cat = PAPER_CATEGORIES[categoryKey];
              return (
                <div
                  key={categoryKey}
                  className={`bna-pp-category-section ${idx > 0 ? 'is-second-row' : ''}`}
                >
                  <div className="bna-pp-picker-head">
                    <span>{cat.eyebrow}</span>
                    <h2>{cat.heading}</h2>
                    <p>{cat.subtitle}</p>
                  </div>

                  <div className="bna-pp-grade-grid">
                    {GRADE_ORDER.map((gradeKey) => {
                      const theme = GRADE_THEMES[gradeKey];
                      return (
                        <button
                          key={`${categoryKey}-${gradeKey}`}
                          type="button"
                          className="bna-pp-grade-card"
                          style={{
                            '--grade-accent': theme.accent,
                            '--grade-accent-dark': theme.darkAccent,
                            '--grade-soft': theme.accentSoft,
                            '--grade-tint': theme.tintBg,
                          }}
                          onClick={() => handleSelectGrade(gradeKey, categoryKey)}
                        >
                          <span className="bna-pp-grade-num">{theme.code}</span>
                          <strong className="bna-pp-grade-title">{theme.gradeLabel}</strong>
                          <div className="bna-pp-grade-bottom">
                            <span>{theme.className}</span>
                            <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="bna-pp-grade-picker" style={{ paddingTop: 0 }}>
          <div className="bna-pp-container">
            <article className="bna-pp-seo-guide">
              <h2>Complete AKUEB Past Papers &amp; Model Papers Archive (SSC I / Grade 9 to HSSC II)</h2>
              <p>
                Whether you are searching for <strong>AKUEB past papers</strong>,{' '}
                <strong>AKUEB model papers</strong>,{' '}
                <strong>SSC I past papers (Grade 9 past papers AKUEB)</strong>,{' '}
                <strong>SSC II (Grade 10)</strong>, <strong>HSSC I (Grade 11)</strong>, or{' '}
                <strong>HSSC II (Grade 12)</strong>, Brilliance Nexus Academy organizes every
                examination paper cleanly by category, board, subject, year, and paper format.
                Filter between <strong>Paper I (MCQs only)</strong> and{' '}
                <strong>Paper II (CRQs &amp; ERQs)</strong>, and play English listening
                comprehension audio tracks directly alongside the papers.
              </p>
            </article>
          </div>
        </section>
      </main>
    );
  }

  // SELECTED GRADE ARCHIVE VIEW
  const activeTheme = GRADE_THEMES[selectedGrade];
  const activeCategory = PAPER_CATEGORIES[selectedCategory] || PAPER_CATEGORIES.yearly;

  return (
    <main
      className="bna-pp-page"
      style={{
        '--grade-accent': activeTheme.accent,
        '--grade-accent-dark': activeTheme.darkAccent,
        '--grade-soft': activeTheme.accentSoft,
        '--grade-border': activeTheme.accentBorder,
      }}
    >
      {/* Grade Hero + Search + Stats Bar */}
      <section className="bna-pp-hero bna-pp-grade-hero">
        <div className="bna-pp-container">
          <div className="bna-pp-badge">
            <i className="fa-solid fa-file-lines" aria-hidden="true"></i>
            <span>AKU-EB {activeCategory.heading}</span>
          </div>

          <h1 className="bna-pp-hero-title">
            AKU-EB {activeTheme.className}
            <br />({activeTheme.gradeLabel}) {activeCategory.heroTitleSuffix}
          </h1>

          <p className="bna-pp-hero-subtitle">
            Browse {activeTheme.gradeLabel} ({activeTheme.className}) AKU-EB{' '}
            {activeCategory.shortLabel.toLowerCase()} by subject. Use the board, subject, year and
            Paper I (MCQs only) / Paper II (CRQs &amp; ERQs) filters to reach the exact examination
            paper you need.
          </p>

          <div className="bna-pp-search-box">
            <i className="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
            <input
              type="text"
              value={searchSubject}
              onChange={(e) => setSearchSubject(e.target.value)}
              placeholder="Search a subject..."
              aria-label="Search a subject"
            />
          </div>

          <div className="bna-pp-stats-bar">
            <div className="bna-pp-stat-cell">
              <strong>{gradePapers.length}</strong>
              <span>{activeCategory.shortLabel} Indexed</span>
            </div>
            <div className="bna-pp-stat-cell">
              <strong>{Math.max(1, boards.length - 1)}</strong>
              <span>Boards Supported</span>
            </div>
            <div className="bna-pp-stat-cell">
              <strong>{Math.max(0, subjects.length - 1)}</strong>
              <span>Subjects</span>
            </div>
          </div>
        </div>
      </section>

      {/* Breadcrumb + Quick Category Toggle + Filter Bar + Paper Cards Grid */}
      <section className="bna-pp-archive-sec">
        <div className="bna-pp-container">
          <div className="bna-pp-breadcrumb-row">
            <button type="button" className="bna-pp-back-btn" onClick={handleBackToGrades}>
              <i className="fa-solid fa-arrow-left" aria-hidden="true"></i> All Grades
            </button>

            <div className="bna-pp-cat-switch" role="tablist" aria-label="Paper Category">
              {CATEGORY_ORDER.map((catKey) => {
                const cat = PAPER_CATEGORIES[catKey];
                return (
                  <button
                    key={catKey}
                    type="button"
                    role="tab"
                    aria-selected={selectedCategory === catKey}
                    className={`bna-pp-cat-tab ${selectedCategory === catKey ? 'is-active' : ''}`}
                    onClick={() => handleSwitchCategory(catKey)}
                  >
                    {cat.heading}
                  </button>
                );
              })}
            </div>

            <span className="bna-pp-crumb-right">
              AKU-EB {activeTheme.className} • {activeTheme.gradeLabel}
            </span>
          </div>

          <div className="bna-pp-filter-card">
            <div className="bna-pp-filter-item">
              <label htmlFor="pp-board">
                <i className="fa-solid fa-landmark" aria-hidden="true"></i> BOARD
              </label>
              <select
                id="pp-board"
                value={boardFilter}
                onChange={(e) => setBoardFilter(e.target.value)}
              >
                {boards.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            <div className="bna-pp-filter-item">
              <label htmlFor="pp-subject">
                <i className="fa-solid fa-book" aria-hidden="true"></i> SUBJECT
              </label>
              <select
                id="pp-subject"
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
              >
                {subjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="bna-pp-filter-item">
              <label htmlFor="pp-year">
                <i className="fa-regular fa-calendar" aria-hidden="true"></i> YEAR
              </label>
              <select
                id="pp-year"
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <div className="bna-pp-filter-item">
              <label htmlFor="pp-paper">
                <i className="fa-regular fa-file-lines" aria-hidden="true"></i> PAPER
              </label>
              <select
                id="pp-paper"
                value={paperFilter}
                onChange={(e) => setPaperFilter(e.target.value)}
              >
                <option value="All Papers">Paper I &amp; II</option>
                <option value="Paper I">Paper I (MCQs only)</option>
                <option value="Paper II">Paper II (CRQs &amp; ERQs)</option>
              </select>
            </div>

            <button type="button" className="bna-pp-reset-btn" onClick={handleResetFilters}>
              <i className="fa-solid fa-rotate-left" aria-hidden="true"></i> Reset
            </button>
          </div>

          <div className="bna-pp-showing-text">
            Showing {filteredPapers.length} of {gradePapers.length} {activeTheme.gradeLabel}{' '}
            {activeCategory.shortLabel.toLowerCase()}
          </div>

          {filteredPapers.length === 0 ? (
            <div className="bna-pp-empty">
              <i className="fa-regular fa-folder-open" aria-hidden="true"></i>
              <h3>{activeCategory.emptyTitle}</h3>
              <p>Try resetting your filters or searching another subject.</p>
              <button type="button" className="bna-pp-reset-btn" onClick={handleResetFilters}>
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="bna-pp-cards-grid">
              {filteredPapers.map((paper) => {
                const effectiveFileUrl =
                  (paper.fileKey && resolvedUrls[paper.fileKey]) ||
                  (paper.fileUrl?.startsWith('db://') ? '' : paper.fileUrl);
                const effectiveAudioUrl =
                  (paper.audioKey && resolvedUrls[paper.audioKey]) ||
                  (paper.audioUrl?.startsWith('db://') ? '' : paper.audioUrl);
                const isAvailable = paper.status === 'available' && Boolean(effectiveFileUrl);
                const isPaper1 = paper.paperType === 'Paper I';
                const isEnglishPaper1 = paper.subject === 'English' && isPaper1;
                const subjectIcon = SUBJECT_ICONS[paper.subject] || 'fa-solid fa-book';

                return (
                  <article key={paper.id} className="bna-pp-card">
                    <div className="bna-pp-card-top">
                      <div className="bna-pp-subj-icon" aria-hidden="true">
                        <i className={subjectIcon}></i>
                      </div>

                      <div className="bna-pp-stamp-badge" title={`${paper.grade} ${paper.year}`}>
                        <span>{activeTheme.badgeCode}</span>
                        <small>{paper.year}</small>
                      </div>
                    </div>

                    <div className="bna-pp-pills-row">
                      <span className="bna-pp-pill-grade">{paper.grade}</span>
                      <span className={`bna-pp-pill-paper ${isPaper1 ? 'is-p1' : 'is-p2'}`}>
                        {paper.paperType}
                      </span>
                      <span
                        className={`bna-pp-pill-status ${isAvailable ? 'is-available' : 'is-soon'}`}
                      >
                        {isAvailable ? 'Available' : 'Coming Soon'}
                      </span>
                    </div>

                    <h3 className="bna-pp-card-title">{paper.subject}</h3>

                    <p className="bna-pp-format-desc">
                      {isPaper1 ? 'Paper 1: MCQs Only' : 'Paper 2: CRQs & ERQs'}
                    </p>

                    <div className="bna-pp-card-meta">
                      <span>
                        <i className="fa-regular fa-calendar" aria-hidden="true"></i> {paper.year}
                      </span>
                      <span>
                        <i className="fa-solid fa-landmark" aria-hidden="true"></i> {paper.board}
                      </span>
                      <span>
                        <i className="fa-regular fa-file" aria-hidden="true"></i>{' '}
                        {paper.paperLabel || activeCategory.singular}
                      </span>
                    </div>

                    {/* Listening Audio for All English Paper I Papers */}
                    {isEnglishPaper1 && (
                      <div className="bna-pp-audio-box">
                        <div className="bna-pp-audio-label">
                          <i className="fa-solid fa-headphones" aria-hidden="true"></i>
                          <span>Listening Audio (Paper I)</span>
                        </div>
                        {isAvailable && effectiveAudioUrl ? (
                          <audio controls preload="none" className="bna-pp-audio-player">
                            <source src={effectiveAudioUrl} />
                            Your browser does not support audio playback.
                          </audio>
                        ) : (
                          <small className="bna-pp-audio-soon">
                            Listening audio coming soon
                          </small>
                        )}
                      </div>
                    )}

                    <div className="bna-pp-card-actions">
                      {isAvailable ? (
                        <>
                          <button
                            type="button"
                            className="bna-pp-btn-view"
                            onClick={() =>
                              setViewerPaper({ ...paper, resolvedFileUrl: effectiveFileUrl })
                            }
                          >
                            <i className="fa-regular fa-eye" aria-hidden="true"></i> View
                          </button>

                          <a
                            href={effectiveFileUrl}
                            download={
                              paper.fileName ||
                              `${paper.subject}-${paper.year}-${paper.paperType}.pdf`
                            }
                            className="bna-pp-btn-download"
                          >
                            <i className="fa-solid fa-download" aria-hidden="true"></i> Download
                          </a>
                        </>
                      ) : (
                        <>
                          <button type="button" className="bna-pp-btn-view is-disabled" disabled>
                            <i className="fa-regular fa-eye-slash" aria-hidden="true"></i> Coming Soon
                          </button>
                          <button type="button" className="bna-pp-btn-download is-disabled" disabled>
                            <i className="fa-regular fa-clock" aria-hidden="true"></i> Coming Soon
                          </button>
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* PDF Viewer Modal */}
      {viewerPaper && (
        <div
          className="bna-pp-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setViewerPaper(null)}
        >
          <div className="bna-pp-modal" onClick={(e) => e.stopPropagation()}>
            <div className="bna-pp-modal-head">
              <div>
                <strong>
                  {viewerPaper.subject} — {viewerPaper.paperType} ({viewerPaper.year})
                </strong>
                <small>
                  {viewerPaper.grade} • {viewerPaper.board} •{' '}
                  {viewerPaper.paperCategory === 'model' ? 'Model Paper' : 'Yearly Past Paper'} •{' '}
                  {viewerPaper.paperType === 'Paper I' ? 'MCQs Only' : 'CRQs & ERQs'}
                </small>
              </div>
              <div className="bna-pp-modal-actions">
                <a
                  href={viewerPaper.resolvedFileUrl || viewerPaper.fileUrl}
                  download={
                    viewerPaper.fileName || `${viewerPaper.subject}-${viewerPaper.year}.pdf`
                  }
                  className="bna-pp-btn-download"
                >
                  <i className="fa-solid fa-download" aria-hidden="true"></i> Download
                </a>
                <button
                  type="button"
                  className="bna-pp-modal-close"
                  onClick={() => setViewerPaper(null)}
                  aria-label="Close paper viewer"
                >
                  <i className="fa-solid fa-xmark" aria-hidden="true"></i>
                </button>
              </div>
            </div>

            <div className="bna-pp-modal-body">
              <iframe
                src={viewerPaper.resolvedFileUrl || viewerPaper.fileUrl}
                title={`${viewerPaper.subject} ${viewerPaper.paperType}`}
                className="bna-pp-frame"
              />
            </div>
          </div>
        </div>
      )}
    </main>
  );
}