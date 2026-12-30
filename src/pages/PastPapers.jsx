import { useState, useMemo, useEffect } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import {
  GRADE_CLASS_NUMBERS,
  GRADE_SHORT_CODES,
  GRADE_SLUGS,
  GRADE_THEMES,
  LEGACY_GRADE_ALIASES,
  PAPER_CATEGORIES,
  SLUG_TO_GRADE,
  SUBJECT_ICONS,
  getPapersPath,
  getPapersRouteSeo,
  getVerifiedYearRange,
  matchSubjectFromSlug,
  slugifySubject,
} from '../data/pastPapersData';
import { fetchCatalogData, getCatalogSnapshotSync } from '../utils/bnaApi';
import { CATALOG_EVENT, getDbFileObjectUrl } from '../utils/bnaCatalogStore';
import '../styles/PastPapers.css';
import BlueprintAlertModal from '../BNAComponents/BlueprintAlertModal';
import NotFound from './NotFound';
import { applyPageSeo } from '../utils/seo';

const GRADE_ORDER = ['SSC I', 'SSC II', 'HSSC I', 'HSSC II'];
const CATEGORY_ORDER = ['yearly', 'model'];

function YearCoverageNote({ papers }) {
  const yearRange = useMemo(() => getVerifiedYearRange(papers), [papers]);
  const years = useMemo(
    () =>
      Array.from(
        new Set(
          (papers || [])
            .filter((p) => {
              const s = String(p?.status || '').toLowerCase();
              return s === 'available' || s === 'ready' || s === 'published';
            })
            .map((p) => Number(p?.year))
            .filter((y) => Number.isFinite(y) && y >= 2000 && y <= 2035)
        )
      ).sort((a, b) => b - a),
    [papers]
  );

  if (!yearRange) return null;
  const covers2020 = years.includes(2020) || (yearRange.min <= 2020 && yearRange.max >= 2020);
  const covers2021or22 =
    years.includes(2021) ||
    years.includes(2022) ||
    (yearRange.min <= 2022 && yearRange.max >= 2021);

  return (
    <div className="bna-pp-format-note" role="note">
      <div className="bna-pp-format-note-head">
        <i className="fa-solid fa-circle-info" aria-hidden="true"></i>
        <strong>Verified Archive Coverage: {yearRange.label}</strong>
      </div>
      <p>
        Available examination papers in this section are <strong>unsolved original papers</strong>.
        {covers2020 &&
          ' Note: 2020 annual AKU-EB board examinations were cancelled due to COVID-19.'}
        {covers2021or22 &&
          ' 2021–2022 examinations followed AKU-EB’s condensed single objective/modified format for affected subjects.'}{' '}
        Need worked answers? Visit{' '}
        <Link to="/solved-past-papers">Solved AKU-EB Past Papers</Link> or{' '}
        <Link to="/blueprints">Exam Blueprints</Link>.
      </p>
    </div>
  );
}

export default function PastPapers({ category = 'yearly' }) {
  const { gradeSlug, subjectSlug } = useParams();
  const normalizedSlug = String(gradeSlug || '').toLowerCase();
  const legacyTargetSlug = LEGACY_GRADE_ALIASES[normalizedSlug] || null;
  const selectedCategory = category === 'model' ? 'model' : 'yearly';

  const [papers, setPapers] = useState(() =>
    getCatalogSnapshotSync().pastPapers.filter((p) => p.status !== 'hidden')
  );
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [resolvedUrls, setResolvedUrls] = useState({});

  useEffect(() => {
    let active = true;
    const sync = () => {
      setPapers(getCatalogSnapshotSync().pastPapers.filter((p) => p.status !== 'hidden'));
    };
    fetchCatalogData().then((data) => {
      if (!active) return;
      if (data?.pastPapers) {
        setPapers(data.pastPapers.filter((p) => p.status !== 'hidden'));
      }
      setCatalogLoaded(true);
    });
    window.addEventListener(CATALOG_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      active = false;
      window.removeEventListener(CATALOG_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const selectedGrade = normalizedSlug ? SLUG_TO_GRADE[normalizedSlug] || null : null;
  const isUnknownGrade = Boolean(gradeSlug && !legacyTargetSlug && !selectedGrade);

  const matchedSubject = useMemo(() => {
    if (!subjectSlug || !selectedGrade) return null;
    const yearlyInGrade = papers.filter((p) => {
      const cat = p.paperCategory === 'model' ? 'model' : 'yearly';
      return cat === 'yearly' && p.grade === selectedGrade;
    });
    return matchSubjectFromSlug(yearlyInGrade, selectedGrade, subjectSlug);
  }, [papers, selectedGrade, subjectSlug]);

  const yearRangeAll = useMemo(
    () =>
      getVerifiedYearRange(
        papers.filter((p) => (p.paperCategory === 'model' ? 'model' : 'yearly') === 'yearly')
      ),
    [papers]
  );

  // Compute crawlable class×subject discovery links from real uploaded papers
  const subjectDiscoveryByGrade = useMemo(() => {
    const map = {};
    GRADE_ORDER.forEach((g) => {
      const seen = new Map();
      papers.forEach((p) => {
        const cat = p.paperCategory === 'model' ? 'model' : 'yearly';
        if (cat !== 'yearly' || p.grade !== g || !p.subject) return;
        const slug = slugifySubject(p.subject);
        if (!slug) return;
        if (!seen.has(slug)) {
          seen.set(slug, { subject: p.subject, slug, count: 0 });
        }
        seen.get(slug).count += 1;
      });
      map[g] = Array.from(seen.values()).sort((a, b) => a.subject.localeCompare(b.subject));
    });
    return map;
  }, [papers]);

  useEffect(() => {
    if (legacyTargetSlug || isUnknownGrade) return;
    if (!selectedGrade) {
      const seo = getPapersRouteSeo('/past-papers', {
        yearRangeLabel: yearRangeAll?.label || '',
      });
      if (seo) applyPageSeo(seo);
      return;
    }
    if (subjectSlug) {
      if (!matchedSubject && catalogLoaded) return;
      const seo = getPapersRouteSeo(getPapersPath(selectedGrade, 'yearly', matchedSubject || subjectSlug), {
        subjectLabel: matchedSubject || '',
      });
      if (seo) applyPageSeo(seo);
      return;
    }
    const routeSeo = getPapersRouteSeo(getPapersPath(selectedGrade, selectedCategory));
    if (routeSeo) applyPageSeo(routeSeo);
  }, [selectedGrade, selectedCategory, subjectSlug, matchedSubject, legacyTargetSlug, isUnknownGrade, catalogLoaded, yearRangeAll]);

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

  // Client-side canonical mirror for legacy /grade-9..12 paths (server also issues 301)
  if (legacyTargetSlug) {
    const prefix = selectedCategory === 'model' ? '/model-papers' : '/past-papers';
    const suffix = subjectSlug && selectedCategory !== 'model' ? `/${slugifySubject(subjectSlug)}` : '';
    return <Navigate to={`${prefix}/${legacyTargetSlug}${suffix}`} replace />;
  }

  if (isUnknownGrade) {
    return <NotFound />;
  }

  if (subjectSlug && catalogLoaded && !matchedSubject) {
    return <NotFound />;
  }

  // GRADE SELECTION HUB VIEW (/past-papers)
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
              AKU-EB Past Papers for Classes 9-12
            </h1>

            <p className="bna-pp-hero-subtitle">
              Choose your class below for free Yearly Past Papers or official-pattern Model Papers
              {yearRangeAll ? ` (${yearRangeAll.label} verified coverage)` : ''}. Filter by board,
              subject, year, Paper I (MCQs) or Paper II (CRQs &amp; ERQs).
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
                      const classNum = GRADE_CLASS_NUMBERS[gradeKey];
                      const sscLabel = GRADE_SHORT_CODES[gradeKey];
                      return (
                        <Link
                          key={`${categoryKey}-${gradeKey}`}
                          to={getPapersPath(gradeKey, categoryKey)}
                          className="bna-pp-grade-card"
                          style={{
                            '--grade-accent-light': theme.accent,
                            '--grade-accent-dark': theme.darkAccent,
                            '--grade-soft-light': theme.accentSoft,
                            '--grade-tint-light': theme.tintBg,
                          }}
                        >
                          <span className="bna-pp-grade-num">{theme.code}</span>
                          <strong className="bna-pp-grade-title">Class {classNum}</strong>
                          <div className="bna-pp-grade-bottom">
                            <span>{sscLabel} • {cat.shortLabel}</span>
                            <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Crawlable Class + Subject Discovery Index */}
        <section className="bna-pp-grade-picker" style={{ paddingTop: 0 }}>
          <div className="bna-pp-container">
            <div className="bna-pp-discovery-panel">
              <div className="bna-pp-picker-head" style={{ textAlign: 'left', marginBottom: '1.1rem' }}>
                <span>SUBJECT &amp; CLASS INDEX</span>
                <h2>Browse AKUEB Past Papers by Subject</h2>
                <p>Jump straight to any class and subject archive with direct links to Paper I &amp; Paper II PDFs.</p>
              </div>
              <div className="bna-pp-discovery-grid">
                {GRADE_ORDER.map((gradeKey) => {
                  const list = subjectDiscoveryByGrade[gradeKey] || [];
                  const classNum = GRADE_CLASS_NUMBERS[gradeKey];
                  const sscLabel = GRADE_SHORT_CODES[gradeKey];
                  if (list.length === 0) return null;
                  return (
                    <div key={gradeKey} className="bna-pp-discovery-col">
                      <h3>
                        <Link to={getPapersPath(gradeKey, 'yearly')}>
                          Class {classNum} ({sscLabel})
                        </Link>
                      </h3>
                      <ul>
                        {list.map((item) => (
                          <li key={`${gradeKey}-${item.slug}`}>
                            <Link to={getPapersPath(gradeKey, 'yearly', item.subject)}>
                              <span>{item.subject}</span>
                              <small>{item.count}</small>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </div>

            <YearCoverageNote
              papers={papers.filter((p) => (p.paperCategory === 'model' ? 'model' : 'yearly') === 'yearly')}
            />

            <article className="bna-pp-seo-guide" style={{ marginTop: '1.5rem' }}>
              <h2>Complete AKUEB (AKU-EB) Past Papers &amp; Model Papers Archive</h2>
              <p>
                Whether you are searching for <strong>AKUEB past papers</strong>,{' '}
                <strong>AKUEB model papers</strong>,{' '}
                <strong>Class 9 past papers (SSC-I)</strong>,{' '}
                <strong>Class 10 (SSC-II)</strong>, <strong>Class 11 (HSSC-I)</strong>, or{' '}
                <strong>Class 12 (HSSC-II)</strong>, Brilliance Nexus Academy organizes every
                unsolved examination paper cleanly by class, subject, year, and paper format.
                Looking for worked solutions? Visit{' '}
                <Link to="/solved-past-papers">Solved AKU-EB Past Papers</Link>, browse{' '}
                <Link to="/blueprints">Exam Blueprints</Link>, or read the{' '}
                <Link to="/akueb">AKU-EB Study Resources Guide</Link>.
              </p>
            </article>
          </div>
        </section>
      </main>
    );
  }

  // SELECTED GRADE (AND OPTIONAL SUBJECT) ARCHIVE VIEW
  return (
    <PastPapersArchive
      key={`${selectedCategory}-${selectedGrade}-${subjectSlug || 'all'}`}
      papers={papers}
      resolvedUrls={resolvedUrls}
      selectedGrade={selectedGrade}
      selectedCategory={selectedCategory}
      matchedSubject={matchedSubject || ''}
      subjectDiscoveryList={subjectDiscoveryByGrade[selectedGrade] || []}
    />
  );
}

function PastPapersArchive({
  papers,
  resolvedUrls,
  selectedGrade,
  selectedCategory,
  matchedSubject,
  subjectDiscoveryList,
}) {
  const [searchSubject, setSearchSubject] = useState('');
  const [boardFilter, setBoardFilter] = useState('All Boards');
  const [subjectFilter, setSubjectFilter] = useState(matchedSubject || 'All Subjects');
  const [yearFilter, setYearFilter] = useState('All Years');
  const [paperFilter, setPaperFilter] = useState('All Papers');

  const gradePapers = useMemo(() => {
    return papers.filter((p) => {
      const cat = p.paperCategory === 'model' ? 'model' : 'yearly';
      if (p.grade !== selectedGrade || cat !== selectedCategory) return false;
      if (matchedSubject && slugifySubject(p.subject) !== slugifySubject(matchedSubject)) return false;
      return true;
    });
  }, [papers, selectedGrade, selectedCategory, matchedSubject]);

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

  function handleResetFilters() {
    setSearchSubject('');
    setBoardFilter('All Boards');
    setSubjectFilter(matchedSubject || 'All Subjects');
    setYearFilter('All Years');
    setPaperFilter('All Papers');
  }

  const activeTheme = GRADE_THEMES[selectedGrade];
  const classNum = GRADE_CLASS_NUMBERS[selectedGrade];
  const sscLabel = GRADE_SHORT_CODES[selectedGrade];
  const classSlug = GRADE_SLUGS[selectedGrade];
  const activeCategory = PAPER_CATEGORIES[selectedCategory] || PAPER_CATEGORIES.yearly;
  const isSubjectPage = Boolean(matchedSubject);

  return (
    <main
      className="bna-pp-page"
      style={{
        '--grade-accent-light': activeTheme.accent,
        '--grade-accent-dark': activeTheme.darkAccent,
        '--grade-soft-light': activeTheme.accentSoft,
        '--grade-border-light': activeTheme.accentBorder,
      }}
    >
      <section className="bna-pp-hero bna-pp-grade-hero">
        <div className="bna-pp-container">
          <div className="bna-pp-badge">
            <i className="fa-solid fa-file-lines" aria-hidden="true"></i>
            <span>AKU-EB {isSubjectPage ? `${classNum} • ${matchedSubject}` : activeCategory.heading}</span>
          </div>

          <h1 className="bna-pp-hero-title">
            {isSubjectPage
              ? `Class ${classNum} ${matchedSubject} Past Papers - AKU-EB`
              : `AKU-EB Class ${classNum} ${activeCategory.heroTitleSuffix} (${sscLabel})`}
          </h1>

          <p className="bna-pp-hero-subtitle">
            {isSubjectPage
              ? `Browse verified Class ${classNum} (${sscLabel}) AKU-EB ${matchedSubject} unsolved past papers organized by year, Paper I (MCQs) and Paper II (CRQs & ERQs).`
              : `Browse Class ${classNum} (${sscLabel}) AKU-EB ${activeCategory.shortLabel.toLowerCase()} by subject, year, Paper I (MCQs only) or Paper II (CRQs & ERQs).`}
          </p>

          <div className="bna-pp-search-box">
            <i className="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
            <input
              type="text"
              value={searchSubject}
              onChange={(e) => setSearchSubject(e.target.value)}
              placeholder={isSubjectPage ? 'Filter by year or paper type...' : 'Search a subject...'}
              aria-label="Search past papers"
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
              <strong>{Math.max(0, years.length - 1)}</strong>
              <span>Years Listed</span>
            </div>
          </div>
        </div>
      </section>

      <section className="bna-pp-archive-sec">
        <div className="bna-pp-container">
          <div className="bna-pp-breadcrumb-row">
            <div className="bna-pp-crumb-links">
              <Link to="/past-papers" className="bna-pp-back-btn">
                <i className="fa-solid fa-arrow-left" aria-hidden="true"></i> All Classes
              </Link>
              {isSubjectPage && (
                <Link to={`/past-papers/${classSlug}`} className="bna-pp-back-btn">
                  / Class {classNum} ({sscLabel})
                </Link>
              )}
            </div>

            {!isSubjectPage && (
              <div className="bna-pp-cat-switch" role="tablist" aria-label="Paper Category">
                {CATEGORY_ORDER.map((catKey) => {
                  const cat = PAPER_CATEGORIES[catKey];
                  return (
                    <Link
                      key={catKey}
                      to={getPapersPath(selectedGrade, catKey)}
                      role="tab"
                      aria-selected={selectedCategory === catKey}
                      className={`bna-pp-cat-tab ${selectedCategory === catKey ? 'is-active' : ''}`}
                    >
                      {cat.heading}
                    </Link>
                  );
                })}
              </div>
            )}

            <span className="bna-pp-crumb-right">
              AKU-EB Class {classNum} • {sscLabel}
            </span>
          </div>

          {/* Crawlable Subject Discovery Links */}
          {selectedCategory === 'yearly' && subjectDiscoveryList.length > 0 && (
            <nav className="bna-pp-subject-links" aria-label={`Class ${classNum} subjects`}>
              <Link
                to={`/past-papers/${classSlug}`}
                className={`bna-pp-subj-chip ${!isSubjectPage ? 'is-active' : ''}`}
              >
                All Subjects
              </Link>
              {subjectDiscoveryList.map((item) => {
                const isCurrent = isSubjectPage && slugifySubject(matchedSubject) === item.slug;
                return (
                  <Link
                    key={item.slug}
                    to={getPapersPath(selectedGrade, 'yearly', item.subject)}
                    className={`bna-pp-subj-chip ${isCurrent ? 'is-active' : ''}`}
                  >
                    {item.subject} <span>({item.count})</span>
                  </Link>
                );
              })}
            </nav>
          )}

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

            {!isSubjectPage && (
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
            )}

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
            Showing {filteredPapers.length} of {gradePapers.length} Class {classNum}{' '}
            {isSubjectPage ? `${matchedSubject} ` : ''}
            {activeCategory.shortLabel.toLowerCase()}
          </div>

          {filteredPapers.length === 0 ? (
            <div className="bna-pp-empty">
              <i className="fa-regular fa-folder-open" aria-hidden="true"></i>
              <h3>{activeCategory.emptyTitle}</h3>
              <p>Try resetting your filters or searching another year or subject.</p>
              <button type="button" className="bna-pp-reset-btn" onClick={handleResetFilters}>
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="bna-pp-cards-grid">
              {filteredPapers.map((paper) => {
                const publicFileUrl =
                  paper.fileUrl && !paper.fileUrl.startsWith('db://') ? paper.fileUrl : '';
                const publicAudioUrl =
                  paper.audioUrl && !paper.audioUrl.startsWith('db://') ? paper.audioUrl : '';
                const effectiveFileUrl =
                  publicFileUrl || (paper.fileKey && resolvedUrls[paper.fileKey]) || '';
                const effectiveAudioUrl =
                  publicAudioUrl || (paper.audioKey && resolvedUrls[paper.audioKey]) || '';
                const isAvailable =
                  (paper.status === 'available' || paper.status === 'ready') &&
                  Boolean(effectiveFileUrl);
                const isPaper1 = paper.paperType === 'Paper I';
                const isEnglishPaper1 = paper.subject === 'English' && isPaper1;
                const subjectIcon = SUBJECT_ICONS[paper.subject] || 'fa-solid fa-book';
                const descriptivePdfLabel = `${paper.year} AKUEB Class ${classNum} ${paper.subject} ${paper.paperType}${selectedCategory === 'model' ? ' Model' : ''} PDF`;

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
                      <span className="bna-pp-pill-grade">{sscLabel}</span>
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
                        {paper.paperLabel || (selectedCategory === 'model' ? 'Model Paper' : 'Unsolved Paper')}
                      </span>
                    </div>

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
                          <a
                            href={effectiveFileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="bna-pp-btn-view"
                            title={descriptivePdfLabel}
                            aria-label={`View ${descriptivePdfLabel}`}
                          >
                            <i className="fa-regular fa-eye" aria-hidden="true"></i> View PDF
                          </a>

                          <a
                            href={effectiveFileUrl}
                            download={
                              paper.fileName ||
                              `${paper.subject}-${paper.year}-${paper.paperType}.pdf`
                            }
                            className="bna-pp-btn-download"
                            title={`Download ${descriptivePdfLabel}`}
                            aria-label={`Download ${descriptivePdfLabel}`}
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

          <div style={{ marginTop: '1.75rem' }}>
            <YearCoverageNote papers={gradePapers} />
          </div>
        </div>
      </section>
    </main>
  );
}