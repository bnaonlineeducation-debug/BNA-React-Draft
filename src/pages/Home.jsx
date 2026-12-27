import { useState } from 'react';
import { Link } from 'react-router-dom';
import AnimatedCounter from '../BNAComponents/AnimatedCounter';
import LazyImage from '../BNAComponents/LazyImage';
import BlueprintCtaBlock from '../BNAComponents/BlueprintCtaBlock';
import BlueprintAlertModal from '../BNAComponents/BlueprintAlertModal';
import '../styles/Home.css';

/**
 * StarRating Component
 * Dynamically computes full, half, and outline stars from a numeric rating (e.g., 4 or 4.5).
 */
function StarRating({ rating = 5, max = 5 }) {
  const safeRating = Math.max(0, Math.min(Number(rating) || 0, max));
  const fullCount = Math.floor(safeRating);
  const remainder = safeRating - fullCount;

  const hasHalfStar = remainder >= 0.25 && remainder < 0.75;
  const solidStars = remainder >= 0.75 ? fullCount + 1 : fullCount;
  const emptyStars = Math.max(0, max - solidStars - (hasHalfStar ? 1 : 0));

  const formattedScore = Number.isInteger(safeRating)
    ? `${safeRating}/${max}`
    : `${safeRating.toFixed(1)}/${max}`;

  return (
    <div className="bna-rating-pill" aria-label={`Rating ${formattedScore}`}>
      <span className="bna-stars-row" aria-hidden="true">
        {Array.from({ length: solidStars }).map((_, index) => (
          <i key={`solid-${index}`} className="fa-solid fa-star"></i>
        ))}
        {hasHalfStar && <i className="fa-solid fa-star-half-stroke"></i>}
        {Array.from({ length: emptyStars }).map((_, index) => (
          <i key={`empty-${index}`} className="fa-regular fa-star"></i>
        ))}
      </span>
      <span className="bna-rating-divider" aria-hidden="true">
        |
      </span>
      <strong className="bna-rating-score">{formattedScore}</strong>
    </div>
  );
}

function ReviewAvatar({ src, alt }) {
  const [hasError, setHasError] = useState(false);

  if (!src || hasError) {
    return (
      <div className="bna-rev-avatar" aria-hidden="true">
        <i className="fa-solid fa-user-graduate"></i>
      </div>
    );
  }

  return (
    <div className="bna-rev-avatar" aria-hidden="true">
      <img
        src={src}
        alt={alt}
        width="52"
        height="52"
        className="bna-rev-avatar-img"
        loading="lazy"
        decoding="async"
        onError={() => setHasError(true)}
      />
    </div>
  );
}

/**
 * Home Component
 * Renders the Brilliance Nexus Academy landing page sections:
 * Hero, What We Offer, Live Stats, Learning System, Wall of Honour, Student Voices, and YouTube Banner.
 */
export default function Home() {
  const youtubeConfig = {
    channelUrl: 'https://www.youtube.com/@bna.education',
    playlistUrl: 'https://www.youtube.com/playlist?list=PLUoqFuzTtOzyWGCuVaxyKuxJ51Agx2yg7',
    featuredVideoUrl: 'https://www.youtube.com/watch?v=y5uNh8RL1ls',
    thumbnailSrc: '/assets/optimized/youtube_thumbnail.webp',
  };

  const offerItems = [
    {
      id: 'offer-lectures',
      title: 'Video Lectures',
      description: 'Structured learning paths for academic excellence.',
      image: '/assets/optimized/courses.webp',
      alt: 'Video Lectures',
    },
    {
      id: 'offer-notes',
      title: 'Study Notes',
      description: 'Concise and exam-focused learning material.',
      image: '/assets/optimized/notes.webp',
      alt: 'Study Notes',
    },
    {
      id: 'offer-formulas',
      title: 'Formula Sheets',
      description: 'Essential formulas at your fingertips.',
      image: '/assets/optimized/formula.webp',
      alt: 'Formula Sheets',
    },
    {
      id: 'offer-practice',
      title: 'Exam Practice',
      description: 'Master each topic individually.',
      image: '/assets/optimized/topical.webp',
      alt: 'Exam Practice',
    },
  ];

  const liveStats = [
    { id: 'stat-students', icon: 'fa-solid fa-users', target: '1300', suffix: '+', label: 'Students Reached' },
    { id: 'stat-resources', icon: 'fa-solid fa-book-open-reader', target: '85', suffix: '+', label: 'Learning Resources' },
    { id: 'stat-videos', icon: 'fa-solid fa-graduation-cap', target: '50', suffix: '+', label: 'Video Lectures & Programs' },
    { id: 'stat-quality', icon: 'fa-solid fa-award', target: '100', suffix: '%', label: 'Commitment to Quality' },
  ];

  const learningPillars = [
    {
      id: 'sys-concept',
      icon: 'fa-solid fa-lightbulb',
      theme: 'blue',
      title: 'Concept First',
      description: 'Build genuine understanding before memorising formulas or answers.',
    },
    {
      id: 'sys-practice',
      icon: 'fa-solid fa-screwdriver-wrench',
      theme: 'yellow',
      title: 'Purposeful Practice',
      description: 'Use structured practice and past papers to turn knowledge into exam performance.',
    },
    {
      id: 'sys-evaluate',
      icon: 'fa-solid fa-magnifying-glass-chart',
      theme: 'blue',
      title: 'Evaluate',
      description: 'Identify gaps clearly instead of repeating the same study routine.',
    },
    {
      id: 'sys-improve',
      icon: 'fa-solid fa-arrow-trend-up',
      theme: 'yellow',
      title: 'Improve',
      description: 'Return with focus, stronger technique and a clear next step.',
    },
  ];

  // Top 3 wide frames followed by 5 portrait frames on the Wall of Honour
  const wallOfHonourFrames = [
    { id: 'ach-1', src: '/assets/achievers/student-1.webp', alt: 'Top Achiever 1', wide: true },
    { id: 'ach-2', src: '/assets/achievers/student-2.webp', alt: 'Top Achiever 2', wide: true },
    { id: 'ach-3', src: '/assets/achievers/student-3.webp', alt: 'Top Achiever 3', wide: true },
    { id: 'ach-4', src: '/assets/achievers/student-4.webp', alt: 'Achiever 4', wide: false },
    { id: 'ach-5', src: '/assets/achievers/student-5.webp', alt: 'Achiever 5', wide: false },
    { id: 'ach-6', src: '/assets/achievers/student-6.webp', alt: 'Achiever 6', wide: false },
    { id: 'ach-7', src: '/assets/achievers/student-7.webp', alt: 'Achiever 7', wide: false },
    { id: 'ach-8', src: '/assets/achievers/student-8.webp', alt: 'Achiever 8', wide: false },
  ];

  const studentReviews = [
    {
      id: 'rev-1',
      name: 'M.Rohaan Amjad',
      grade: 'HSSC I / Grade XI',
      avatar: '/assets/optimized/student-reviews/Rohaan Amjad.webp',
      comment:
        'BNA has made studying much more interesting for me. The concepts are explained in a simple way, and the classes are interactive instead of just being lectures. I especially enjoy how difficult topics are connected with real life examples.',
      rating: 5,
      institution: 'Aga Khan Higher Secondary School, K...',
    },
    {
      id: 'rev-2',
      name: 'Ayan Ather',
      grade: 'ECAT',
      avatar: '/assets/optimized/student-reviews/Ayan Ather.webp',
      comment:
        "It was a great experience. Every teacher was incredibly hardworking. The way Maths' teacher taught mathematics with practical examples was exceptional, and Sir Hadid was a fantastic help in learning English. Physics teacher taught physics deeply, and his shortcut formulae were truly time-saving.",
        rating: 4.5,
      institution: 'BE CIS, NED University',
    },
    {
      id: 'rev-3',
      name: 'Azan Bin Shoaib',
      grade: 'HSSC I / Grade XI',
      avatar: '/assets/optimized/student-reviews/Azan Bin Shoaib.webp',
      comment:
        'Before BNA, I used to find some concepts difficult to understand. The way teachers explain each topic step by step makes a huge difference. The classes are engaging, and I feel more confident asking questions and learning new concepts.',
      rating: 5,
      institution: 'Aga Khan Higher Secondary School, K...',
    },
    {
      id: 'rev-4',
      name: 'Kinza',
      grade: 'HSSC I / Grade XI',
      avatar: '/assets/optimized/student-reviews/Kinza.webp',
      comment:
        "BNA doesn't feel like a typical online academy. The teaching is engaging, the explanations are clear, and there's always something that makes you think beyond the textbook. It has helped me become more confident and curious about what I'm learning.",
        rating: 4,
      institution: 'Aga Khan Higher Secondary School, K...',
    },
  ];

  return (
    <>
      <BlueprintAlertModal
        imageSrc="/assets/optimized/blueprint.webp"
        imageAlt="BNA Exam Blueprints and Topical Solved Past Papers"
        mode="always"
      />
      <main className="bna-home-wrapper">
        {/* 1. HERO SECTION */}
      <section className="bna-hero-section">
        <div className="bna-hero-content">
          <p className="bna-hero-kicker">AKU-EB Learning · Grades 9 to 12</p>

          <h1 className="bna-hero-title">
            Free Past Papers, Clear Notes &amp;{' '}
            <span className="bna-highlight-text">Guided Classes</span>
          </h1>

          <p className="bna-hero-subtitle">
            Everything an AKU-EB student needs in one simple place — yearly and model past papers,
            chapter notes, topical blueprints, and teacher-led online classes for SSC I, SSC II,
            HSSC I, and HSSC II.
          </p>

          <div className="bna-hero-cta-group">
            <Link to="/past-papers" className="bna-btn-primary">
              Open Past Papers
            </Link>
            <Link to="/enrollment" className="bna-btn-secondary">
              Join Classes
            </Link>
          </div>

          <div className="bna-hero-quick-links" aria-label="Popular Shortcuts">
            <Link to="/blueprints">Exam Blueprints</Link>
            <span aria-hidden="true">·</span>
            <Link to="/resources">Study Notes</Link>
            <span aria-hidden="true">·</span>
            <Link to="/courses">Video Lectures</Link>
            <span aria-hidden="true">·</span>
            <Link to="/account">Student Sign In</Link>
          </div>
        </div>

        <div className="bna-hero-visual">
          <figure className="bna-hero-frame">
            <LazyImage
              src="/assets/optimized/hero.webp"
              alt="Brilliance Nexus Academy students preparing for AKU-EB exams"
              className="bna-hero-main-img"
              loading="eager"
            />
            <figcaption className="bna-hero-caption">
              <span>Trusted by 1,300+ students</span>
              <span aria-hidden="true">·</span>
              <span>SSC I to HSSC II</span>
            </figcaption>
          </figure>
        </div>
      </section>

      {/* 1.5 SIMPLE 3-STEP QUICK START GUIDE */}
      <section className="bna-quickstart-section" aria-label="How to get started">
        <div className="bna-quickstart-grid">
          <Link to="/past-papers" className="bna-qs-card">
            <span className="bna-qs-num">01</span>
            <div>
              <h3>Download Free Papers</h3>
              <p>Pick your grade (9–12) to open yearly past papers and model papers instantly.</p>
            </div>
          </Link>
          <Link to="/resources" className="bna-qs-card">
            <span className="bna-qs-num">02</span>
            <div>
              <h3>Read Notes &amp; Blueprints</h3>
              <p>Use concise notes, formula sheets, and solved blueprints for faster revision.</p>
            </div>
          </Link>
          <Link to="/enrollment" className="bna-qs-card">
            <span className="bna-qs-num">03</span>
            <div>
              <h3>Enroll &amp; Track Progress</h3>
              <p>Join live classes with assignments, timed quizzes, and attendance reports.</p>
            </div>
          </Link>
        </div>
      </section>

        {/* Founders Section */}
        {/* 6.5 FOUNDERS SECTION */}
        <section className="bna-founder-section" aria-labelledby="bna-founder-heading">
          <div className="bna-founder-card">
            {/* Left Royal Blue Visual Panel */}
            <div className="bna-founder-visual">
              <div className="bna-founder-photo-wrap">
                <LazyImage
                  src="/assets/optimized/director.webp"
                  alt="Junaid Ahmed, Founder & Director of Brilliance Nexus Academy"
                  className="bna-founder-photo"
                />
              </div>
    
              <div className="bna-founder-badge-tile" aria-hidden="true">
                <i className="fa-solid fa-graduation-cap"></i>
              </div>
            </div>
    
            {/* Right Editorial Content Panel */}
            <div className="bna-founder-content">
              <span className="bna-founder-pill">
                <i className="fa-solid fa-circle-dot" aria-hidden="true"></i> FROM THE FOUNDER
              </span>
    
              <h2 id="bna-founder-heading" className="bna-founder-title">
                Built Around <br />
                the Student, <span className="bna-founder-accent">Not</span> <br />
                <span className="bna-founder-accent">Just the Syllabus.</span>
              </h2>
    
              <p className="bna-founder-lead">
                Brilliance Nexus Academy is built to make learning more purposeful: understand deeply, practise intelligently, evaluate honestly and keep improving.
              </p>
    
              <hr className="bna-founder-divider" />
    
              <div className="bna-founder-footer-row">
                <div className="bna-founder-bio">
                  <h3 className="bna-founder-name">Junaid Ahmed</h3>
                  <p className="bna-founder-role">Founder &amp; Director, Brilliance Nexus Academy</p>
                  <p className="bna-founder-location">
                    <i className="fa-solid fa-location-dot" aria-hidden="true"></i> England, UK
                  </p>
                  <p className="bna-founder-vision">
                    Leading BNA&apos;s academic vision around conceptual learning, meaningful assessment, accountability and long-term student growth.
                  </p>
                </div>
    
                <div className="bna-founder-quote-mark" aria-hidden="true">
                  <i className="fa-solid fa-quote-right"></i>
                </div>
              </div>
            </div>
          </div>
        </section>
      {/* 2. WHAT WE OFFER */}
      <section className="bna-offer-section">
        <div className="bna-section-tag">WHAT WE OFFER</div>
        <h2 className="bna-section-heading">Everything You Need To Excel</h2>

        <div className="bna-offer-grid">
          {offerItems.map((item) => (
            <div key={item.id} className="bna-offer-card">
              <div className="bna-offer-icon-wrap">
                <LazyImage src={item.image} alt={item.alt} />
              </div>
              <h3>{item.title}</h3>
              <p>{item.description}</p>
            </div>
          ))}
        </div>

        <div className="bna-offer-bottom-action">
          <Link to="/resources" className="bna-btn-primary">
            Browse All Resources
          </Link>
        </div>
      </section>

      {/* 3. LIVE STATS BAR */}
      <section className="bna-stats-wrap">
        <div className="bna-stats">
          {liveStats.map((stat) => (
            <div key={stat.id} className="stat-box">
              <div className="stat-icon" aria-hidden="true">
                <i className={stat.icon}></i>
              </div>
              <h2>
                <AnimatedCounter target={stat.target} suffix={stat.suffix} />
              </h2>
              <p>{stat.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 4. THE BNA LEARNING SYSTEM */}
      <section className="bna-system-section">
        <div className="container">
          <div className="section-header">
            <span className="bna-section-tag">THE BNA LEARNING SYSTEM</span>
            <h2 className="bna-section-heading">Concept. Practice. Evaluate. Improve.</h2>
            <p className="bna-section-sub">
              A structured academic framework designed for AKU-EB and secondary students to build long-term conceptual mastery.
            </p>
          </div>

          <div className="bna-system-grid">
            {learningPillars.map((pillar) => (
              <div key={pillar.id} className="bna-system-card">
                <div className={`bna-sys-icon ${pillar.theme}`} aria-hidden="true">
                  <i className={pillar.icon}></i>
                </div>
                <h3>{pillar.title}</h3>
                <p>{pillar.description}</p>
              </div>
            ))}
          </div>

          <BlueprintCtaBlock context="home" variant="banner" />
        </div>
      </section>

      {/* 5. WALL OF HONOUR */}
      <section className="achievements-section">
        <div className="container achievements-heading">
          <div className="bna-section-tag">BNA Wall of Honour</div>
          <h2 className="bna-section-heading">
            Celebrating Our <span className="bna-gold">Top Achievers</span>
          </h2>
          <p className="bna-section-sub">
            Honoring the dedication, distinction grades, and academic milestones of Brilliance Nexus Academy students across board examinations.
          </p>
        </div>

        <div className="achievement-wall">
          {wallOfHonourFrames.map((frame) => (
            <figure
              key={frame.id}
              className={`achievement-frame ${frame.wide ? 'achievement-frame-wide' : ''}`}
            >
              <div className="achievement-frame-inner">
                <LazyImage src={frame.src} alt={frame.alt} />
              </div>
            </figure>
          ))}
        </div>
      </section>

      {/* 6. STUDENT VOICES */}
      <section className="bna-reviews-section">
        <div className="bna-section-tag">STUDENT VOICES</div>
        <h2 className="bna-section-heading">What Our Students Say</h2>
        <p className="bna-section-sub">
          A dedicated space for authentic student experiences, progress and feedback from the BNA learning journey.
        </p>

        <div className="bna-reviews-grid">
          {studentReviews.map((rev) => {
            const firstLetter = rev.comment.charAt(0);
            const restOfComment = rev.comment.slice(1);

            return (
              <article key={rev.id} className="bna-review-card">
                <div className="bna-review-header">
                  <ReviewAvatar key={rev.avatar} src={rev.avatar} alt={`${rev.name} profile`} />
                  <div className="bna-rev-meta">
                    <h4>{rev.name}</h4>
                    <span>
                      <i className="fa-solid fa-graduation-cap" aria-hidden="true"></i> {rev.grade}
                    </span>
                  </div>
                  <div className="bna-quote-badge" aria-hidden="true">
                    <i className="fa-solid fa-quote-right"></i>
                  </div>
                </div>

                <div className="bna-review-body">
                  <p className="bna-review-quote">
                    <span className="bna-lead-letter">{firstLetter}</span>
                    {restOfComment}
                  </p>
                </div>

                <div className="bna-review-footer">
                  <StarRating rating={rev.rating} max={5} />
                  <div className="bna-uni-info">
                    <i className="fa-solid fa-building-columns" aria-hidden="true"></i>
                    <div className="bna-uni-text">
                      <span className="bna-uni-label">CURRENTLY STUDYING AT</span>
                      <strong className="bna-uni-name">{rev.institution}</strong>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>


      {/* 7. CONTINUE LEARNING BEYOND BNA (YOUTUBE) */}
      <section className="bna-youtube-banner">
        <div className="bna-yt-content">
          <span className="bna-yt-pill">
            <i className="fa-brands fa-youtube" aria-hidden="true"></i> Learn Free on YouTube
          </span>

          <h2>
            Continue Learning <br />
            Beyond <span className="bna-yt-gold">BNA</span>
          </h2>

          <p>
            Watch video lectures, exam tips, study strategies, and educational content designed to help students succeed academically.
          </p>

          <ul className="bna-yt-features">
            <li>
              <i className="fa-solid fa-circle-check" aria-hidden="true"></i> Free Skills Building Videos
            </li>
            <li>
              <i className="fa-solid fa-circle-check" aria-hidden="true"></i> Exam Preparation
            </li>
            <li>
              <i className="fa-solid fa-circle-check" aria-hidden="true"></i> Study Resources
            </li>
            <li>
              <i className="fa-solid fa-circle-check" aria-hidden="true"></i> Weekly Uploads
            </li>
          </ul>

          <div className="bna-yt-actions">
            <a
              href={youtubeConfig.channelUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="bna-yt-btn-sub"
            >
              <span className="bna-yt-mini-icon" aria-hidden="true">
                <i className="fa-solid fa-play"></i>
              </span>
              Subscribe Now
            </a>

            <a
              href={youtubeConfig.playlistUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="bna-yt-btn-playlist"
            >
              View Playlist
            </a>
          </div>
        </div>

        <div className="bna-yt-visual">
          <div className="bna-yt-card">
            <div className="bna-yt-card-top">
              <a
                href={youtubeConfig.featuredVideoUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Watch featured BNA lesson on YouTube"
              >
                <LazyImage
                  className="bna-yt-illustration"
                  src={youtubeConfig.thumbnailSrc}
                  alt="BNA YouTube Video"
                />
              </a>
            </div>

            <div className="bna-yt-card-bottom">
              <span className="bna-yt-channel-tag">BNA LEARNING CHANNEL</span>
              <h3>Watch Concept-Focused Lessons</h3>
              <p>
                Explore clear explanations, revision support and academic guidance on the BNA YouTube channel.
              </p>
            </div>
          </div>
        </div>
      </section>
      </main>
    </>
  );
}