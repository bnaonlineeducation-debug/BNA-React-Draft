import { Link } from 'react-router-dom';
import '../styles/BlogAndAbout.css';

const PILLARS = [
  {
    icon: 'fa-solid fa-compass-drafting',
    title: 'SLO-Focused Curriculum',
    description:
      'Every lecture, past paper archive, and study note is organized around AKU-EB Student Learning Outcomes for Grades 9 to 12.',
  },
  {
    icon: 'fa-solid fa-book-open',
    title: 'Printed Hardcopy Resources',
    description:
      'Structured study notes and revision material delivered straight to students via COD or online payment.',
  },
  {
    icon: 'fa-solid fa-circle-play',
    title: 'Public Video Playlists',
    description:
      'Clear topical and concept lectures arranged by grade, subject, and chapter for accessible self-paced study.',
  },
  {
    icon: 'fa-solid fa-file-circle-check',
    title: 'Past Papers & Listening Audio',
    description:
      'Dedicated Paper I (MCQs only) and Paper II (CRQs & ERQs) archive with listening audio for English Paper I.',
  },
];

const JOURNEY_STEPS = [
  {
    step: '01',
    title: 'Understand the Concept',
    text: 'Watch structured BNA video lectures or read our study guides to build strong fundamentals without cramming.',
  },
  {
    step: '02',
    title: 'Practice with Past Papers',
    text: 'Test yourself on grade-wise AKU-EB past papers across Paper I (MCQs) and Paper II (CRQs & ERQs).',
  },
  {
    step: '03',
    title: 'Revise with Hardcopy Notes',
    text: 'Reinforce key formulas, definitions, and exam techniques using printed BNA study resources.',
  },
];

export default function About() {
  return (
    <main className="bna-ba-page">
      {/* Hero */}
      <section className="bna-ba-hero">
        <div className="bna-ba-container">
          <div className="bna-ba-badge">
            <i className="fa-solid fa-graduation-cap" aria-hidden="true"></i>
            <span>About Brilliance Nexus Academy</span>
          </div>

          <h1 className="bna-ba-hero-title">
            Structured Academic Support
            <br />
            for AKU-EB Students
          </h1>

          <p className="bna-ba-hero-subtitle">
            Brilliance Nexus Academy (BNA) helps SSC I, SSC II, HSSC I, and HSSC II learners study
            with clarity through organized video lectures, past paper archives, study guides, and
            printed hardcopy learning resources.
          </p>

          <div className="bna-about-hero-actions">
            <Link to="/courses" className="bna-ba-btn-primary">
              <i className="fa-solid fa-play" aria-hidden="true"></i> Explore Video Lectures
            </Link>
            <Link to="/past-papers" className="bna-ba-btn-outline">
              <i className="fa-regular fa-file-lines" aria-hidden="true"></i> Browse Past Papers
            </Link>
          </div>
        </div>
      </section>

      {/* Mission & Stats */}
      <section className="bna-ba-sec">
        <div className="bna-ba-container">
          <div className="bna-about-mission-card">
            <div>
              <span className="bna-ba-pill-gold">OUR MISSION</span>
              <h2>Making Exam Preparation Clear, Calm &amp; Structured</h2>
              <p>
                Students often lose time hunting across scattered notes and unindexed past papers.
                Brilliance Nexus Academy brings together clear video explanations, grade-colored
                past papers, and printed hardcopy study material in one unified academic hub.
              </p>
            </div>

            <div className="bna-about-stats-grid">
              <div className="bna-about-stat-box">
                <strong>9–12</strong>
                <span>SSC &amp; HSSC Grades</span>
              </div>
              <div className="bna-about-stat-box">
                <strong>2 Papers</strong>
                <span>Paper I (MCQs) &amp; Paper II</span>
              </div>
              <div className="bna-about-stat-box">
                <strong>Hardcopy</strong>
                <span>Doorstep Delivery</span>
              </div>
              <div className="bna-about-stat-box">
                <strong>24/7</strong>
                <span>BNA AI Study Helper</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4 Core Pillars */}
      <section className="bna-ba-sec">
        <div className="bna-ba-container">
          <div className="bna-ba-section-head">
            <span className="bna-ba-pill-gold">WHAT WE OFFER</span>
            <h2>Built Around How Students Actually Revise</h2>
            <p>
              Every section of BNA is designed to support steady understanding and confident exam
              performance.
            </p>
          </div>

          <div className="bna-about-pillars-grid">
            {PILLARS.map((item) => (
              <article key={item.title} className="bna-about-pillar-card">
                <div className="bna-about-pillar-icon" aria-hidden="true">
                  <i className={item.icon}></i>
                </div>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 3-Step Learning Method */}
      <section className="bna-ba-sec">
        <div className="bna-ba-container">
          <div className="bna-ba-section-head">
            <span className="bna-ba-pill-gold">LEARNING METHOD</span>
            <h2>A Simple Three-Step Study Loop</h2>
          </div>

          <div className="bna-about-steps-grid">
            {JOURNEY_STEPS.map((s) => (
              <div key={s.step} className="bna-about-step-card">
                <span className="bna-about-step-num">{s.step}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </div>
            ))}
          </div>

          <div className="bna-about-cta-banner">
            <div>
              <h3>Ready to order hardcopy notes or explore study material?</h3>
              <p>Browse our printed AKU-EB resources or jump straight into past papers and blog guides.</p>
            </div>
            <div className="bna-about-cta-btns">
              <Link to="/resources" className="bna-ba-btn-primary">
                Browse Hardcopy Resources
              </Link>
              <Link to="/blog" className="bna-ba-btn-outline">
                Read Study Blog
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}