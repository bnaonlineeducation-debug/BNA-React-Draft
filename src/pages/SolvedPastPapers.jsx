import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchCatalogData, getCatalogSnapshotSync } from '../utils/bnaApi';
import { CATALOG_EVENT } from '../utils/bnaCatalogStore';
import { applyPageSeo } from '../utils/seo';
import '../styles/PastPapers.css';

export default function SolvedPastPapers() {
  const [blueprints, setBlueprints] = useState(() =>
    getCatalogSnapshotSync().blueprints.filter((b) => b.status !== 'hidden')
  );
  const [gradeFilter, setGradeFilter] = useState('All Classes');

  useEffect(() => {
    applyPageSeo({
      title: 'Solved AKUEB Past Papers | Step-by-Step Solutions | BNA',
      description:
        'Explore genuine teacher-reviewed solved AKUEB (AKU-EB) topical past papers and worked Paper I & II Blueprints with clear Free vs Premium labels.',
      keywords:
        'Solved AKUEB Past Papers, AKU-EB Solved Past Papers, AKUEB Worked Solutions, Topical Solved Past Papers',
      robots: 'index, follow',
    });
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
    return () => {
      active = false;
      window.removeEventListener(CATALOG_EVENT, sync);
    };
  }, []);

  const grades = useMemo(() => {
    const unique = Array.from(new Set(blueprints.map((b) => b.grade).filter(Boolean)));
    return ['All Classes', ...unique];
  }, [blueprints]);

  const filtered = useMemo(() => {
    if (gradeFilter === 'All Classes') return blueprints;
    return blueprints.filter((b) => b.grade === gradeFilter);
  }, [blueprints, gradeFilter]);

  return (
    <main className="bna-pp-page">
      <section className="bna-pp-hero">
        <div className="bna-pp-container">
          <div className="bna-pp-badge">
            <i className="fa-solid fa-check-double" aria-hidden="true"></i>
            <span>Worked Solutions &amp; Topical Blueprints</span>
          </div>
          <h1 className="bna-pp-hero-title">Solved AKU-EB Past Papers</h1>
          <p className="bna-pp-hero-subtitle">
            Browse verified teacher-reviewed worked solutions and topical solved Blueprints with
            clear Free vs Premium labels. Unsolved original yearly exam papers remain clearly
            separated in the <Link to="/past-papers">Past Papers Archive</Link>.
          </p>
        </div>
      </section>

      <section className="bna-pp-grade-picker" style={{ paddingTop: 0 }}>
        <div className="bna-pp-container">
          <div className="bna-pp-format-note" style={{ marginBottom: '1.5rem' }}>
            <div className="bna-pp-format-note-head">
              <i className="fa-solid fa-scale-balanced" aria-hidden="true"></i>
              <strong>Honest Labeling: Solved vs Unsolved Papers</strong>
            </div>
            <p>
              Brilliance Nexus Academy never labels unsolved examination papers as solved. Only
              editions containing worked explanations, marking-scheme guidance, or topical
              step-by-step answers are listed here. Looking for raw annual exam PDFs? Visit{' '}
              <Link to="/past-papers">Unsolved Yearly Past Papers</Link>.
            </p>
          </div>

          {grades.length > 1 && (
            <div className="bna-pp-subject-links" style={{ marginBottom: '1.35rem' }}>
              {grades.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGradeFilter(g)}
                  className={`bna-pp-subj-chip ${gradeFilter === g ? 'is-active' : ''}`}
                  style={{ cursor: 'pointer', fontFamily: 'inherit' }}
                >
                  {g}
                </button>
              ))}
            </div>
          )}

          {filtered.length === 0 ? (
            <article className="bna-pp-seo-guide">
              <h2>Solved editions are updated regularly</h2>
              <p>
                No solved editions match your current class filter. Visit the{' '}
                <Link to="/blueprints">Blueprint Library</Link> or browse free unsolved papers in{' '}
                <Link to="/past-papers">AKUEB Past Papers</Link>.
              </p>
            </article>
          ) : (
            <div className="bna-seo-hub-grid">
              {filtered.map((bp) => {
                const priceVal = Number(bp.price || 0);
                const isFree = priceVal <= 0;
                const previewHref =
                  bp.previewUrl && !/^(db:\/\/|blob:|data:)/i.test(String(bp.previewUrl))
                    ? bp.previewUrl
                    : '';
                return (
                  <article key={bp.id} className="bna-seo-hub-card">
                    <div className="bna-seo-hub-meta">
                      <span>
                        {bp.grade} • {bp.subject}
                      </span>
                      <span className={`bna-seo-hub-tag ${isFree ? 'is-free' : 'is-premium'}`}>
                        {isFree ? 'Free' : `Premium • PKR ${priceVal.toLocaleString()}`}
                      </span>
                    </div>
                    <h3>{bp.title}</h3>
                    <p>{bp.description || 'Topical solved past paper blueprint aligned to AKU-EB SLOs.'}</p>
                    <div className="bna-seo-hub-actions">
                      {previewHref && (
                        <a
                          href={previewHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="bna-seo-hub-btn"
                        >
                          <i className="fa-regular fa-eye" aria-hidden="true"></i> Sample Preview
                        </a>
                      )}
                      <Link to="/blueprints" className="bna-seo-hub-btn is-primary">
                        View in Blueprints
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
