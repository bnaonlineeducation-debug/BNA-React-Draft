import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  GRADE_CLASS_NUMBERS,
  GRADE_SHORT_CODES,
  GRADE_THEMES,
  getPapersPath,
  getVerifiedYearRange,
  slugifySubject,
} from '../data/pastPapersData';
import { fetchCatalogData, getCatalogSnapshotSync } from '../utils/bnaApi';
import { CATALOG_EVENT } from '../utils/bnaCatalogStore';
import { applyPageSeo } from '../utils/seo';
import '../styles/PastPapers.css';

const GRADE_ORDER = ['SSC I', 'SSC II', 'HSSC I', 'HSSC II'];

export default function AkuebHub() {
  const [papers, setPapers] = useState(() =>
    getCatalogSnapshotSync().pastPapers.filter((p) => p.status !== 'hidden')
  );

  useEffect(() => {
    applyPageSeo({
      title: 'AKUEB (AKU-EB) Study Resources for Classes 9-12',
      description:
        'Complete AKUEB (AKU-EB) study hub for Classes 9, 10, 11, and 12 (SSC-I to HSSC-II): past papers, model papers, solved blueprints, Paper I MCQs, Paper II CRQs/ERQs, and study notes.',
      keywords:
        'AKUEB, AKU-EB, AKUEB study resources, AKUEB past papers, SSC-I, SSC-II, HSSC-I, HSSC-II, AKUEB exam preparation',
      robots: 'index, follow',
    });
  }, []);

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
    return () => {
      active = false;
      window.removeEventListener(CATALOG_EVENT, sync);
    };
  }, []);

  const yearlyPapers = useMemo(
    () => papers.filter((p) => (p.paperCategory === 'model' ? 'model' : 'yearly') === 'yearly'),
    [papers]
  );

  const yearRange = useMemo(() => getVerifiedYearRange(yearlyPapers), [yearlyPapers]);

  const subjectsByGrade = useMemo(() => {
    const map = {};
    GRADE_ORDER.forEach((g) => {
      const seen = new Map();
      yearlyPapers.forEach((p) => {
        if (p.grade !== g || !p.subject) return;
        const slug = slugifySubject(p.subject);
        if (!slug) return;
        if (!seen.has(slug)) seen.set(slug, { subject: p.subject, slug, count: 0 });
        seen.get(slug).count += 1;
      });
      map[g] = Array.from(seen.values()).sort((a, b) => a.subject.localeCompare(b.subject));
    });
    return map;
  }, [yearlyPapers]);

  return (
    <main className="bna-pp-page">
      <section className="bna-pp-hero">
        <div className="bna-pp-container">
          <div className="bna-pp-badge">
            <i className="fa-solid fa-graduation-cap" aria-hidden="true"></i>
            <span>Aga Khan University Examination Board</span>
          </div>
          <h1 className="bna-pp-hero-title">AKU-EB Study Resources for Classes 9-12</h1>
          <p className="bna-pp-hero-subtitle">
            Your structured AKUEB (AKU-EB) hub connecting free yearly past papers, official-pattern
            model papers, topical solved blueprints, Paper I (MCQs) &amp; Paper II (CRQs/ERQs)
            guides, English listening audio, and subject study notes.
          </p>
        </div>
      </section>

      <section className="bna-pp-grade-picker" style={{ paddingTop: 0 }}>
        <div className="bna-pp-container">
          <div className="bna-pp-grade-grid">
            {GRADE_ORDER.map((gradeKey) => {
              const theme = GRADE_THEMES[gradeKey];
              const classNum = GRADE_CLASS_NUMBERS[gradeKey];
              const sscLabel = GRADE_SHORT_CODES[gradeKey];
              const count = yearlyPapers.filter((p) => p.grade === gradeKey).length;
              return (
                <Link
                  key={gradeKey}
                  to={getPapersPath(gradeKey, 'yearly')}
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
                    <span>
                      {sscLabel} • {count} papers
                    </span>
                    <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section className="bna-pp-grade-picker" style={{ paddingTop: 0 }}>
        <div className="bna-pp-container">
          <div className="bna-seo-hub-grid" style={{ marginBottom: '1.75rem' }}>
            <article className="bna-seo-hub-card">
              <h3>Free Yearly &amp; Model Papers</h3>
              <p>
                Download original unsolved AKUEB past papers and official-pattern model papers
                {yearRange ? ` covering ${yearRange.label}` : ''}, organized by class, subject, and
                paper type.
              </p>
              <div className="bna-seo-hub-actions">
                <Link to="/past-papers" className="bna-seo-hub-btn is-primary">
                  Open Past Papers
                </Link>
              </div>
            </article>

            <article className="bna-seo-hub-card">
              <h3>Solved Papers &amp; Blueprints</h3>
              <p>
                Practice with genuine teacher-reviewed worked solutions and chapter-wise topical
                solved past papers — clearly labelled Free vs Premium.
              </p>
              <div className="bna-seo-hub-actions">
                <Link to="/solved-past-papers" className="bna-seo-hub-btn is-primary">
                  Solved Past Papers
                </Link>
                <Link to="/blueprints" className="bna-seo-hub-btn">
                  Blueprints
                </Link>
              </div>
            </article>

            <article className="bna-seo-hub-card">
              <h3>Notes, Videos &amp; Guides</h3>
              <p>
                Build conceptual clarity aligned to AKU-EB Student Learning Outcomes (SLOs) using
                revision notes, subject lectures, and Paper I/II exam strategies.
              </p>
              <div className="bna-seo-hub-actions">
                <Link to="/resources" className="bna-seo-hub-btn is-primary">
                  Study Notes
                </Link>
                <Link to="/blog" className="bna-seo-hub-btn">
                  Read Blog
                </Link>
              </div>
            </article>
          </div>

          <div className="bna-pp-discovery-panel">
            <div className="bna-pp-picker-head" style={{ textAlign: 'left', marginBottom: '1.1rem' }}>
              <span>DIRECT SUBJECT LINKS</span>
              <h2>Explore AKUEB Subjects by Class</h2>
              <p>Crawlable links to every active subject archive across Classes 9 to 12.</p>
            </div>
            <div className="bna-pp-discovery-grid">
              {GRADE_ORDER.map((gradeKey) => {
                const list = subjectsByGrade[gradeKey] || [];
                const classNum = GRADE_CLASS_NUMBERS[gradeKey];
                const sscLabel = GRADE_SHORT_CODES[gradeKey];
                if (!list.length) return null;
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

          <article className="bna-pp-seo-guide">
            <h2>Understanding the AKUEB (AKU-EB) Examination Structure</h2>
            <p>
              The Aga Khan University Examination Board assesses students at SSC-I (Class 9), SSC-II
              (Class 10), HSSC-I (Class 11), and HSSC-II (Class 12) on Student Learning Outcomes
              rather than rote memorization. Most subjects split assessment into{' '}
              <strong>Paper I (Multiple Choice Questions / MCQs)</strong> and{' '}
              <strong>Paper II (Constructed Response Questions / CRQs &amp; Extended Response Questions / ERQs)</strong>.
              English Paper I also includes a dedicated listening comprehension audio track. Note
              that 2020 annual board examinations were cancelled due to COVID-19, and 2021–2022
              exams followed a condensed objective/modified format for affected subjects.
            </p>
          </article>
        </div>
      </section>
    </main>
  );
}
