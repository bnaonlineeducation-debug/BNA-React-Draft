import { Link } from 'react-router-dom';
import '../styles/Blueprint.css';

const CONTEXT_COPY = {
  home: {
    eyebrow: '2027 EXAM PREPARATION BLUEPRINTS',
    heading: 'Plan Your Exam Preparation with BNA Blueprints',
    description:
      'Browse syllabus-aligned blueprints and topical solved past papers by board, class, and subject—accessible immediately without student sign-in.',
    ctaText: 'Explore Blueprint Library',
    secondaryText: 'View Hardcopy Resources',
    secondaryTo: '/resources',
  },
  resources: {
    eyebrow: 'PAIR WITH TOPIC BLUEPRINTS',
    heading: 'Need Topical Exam Blueprints Alongside Study Notes?',
    description:
      'Combine BNA study notes and formula sheets with structured 2027 exam blueprints to target high-weightage topics.',
    ctaText: 'Browse Exam Blueprints',
    secondaryText: 'Go to Cart',
    secondaryTo: '/cart',
  },
  courses: {
    eyebrow: 'SYLLABUS & EXAM ROADMAP',
    heading: 'Align Your Course Study with Official Exam Blueprints',
    description:
      'See how topics map to exam preparation with dedicated blueprints for SSC, HSSC, Computer Science, and science subjects.',
    ctaText: 'View Subject Blueprints',
    secondaryText: 'Enroll Now',
    secondaryTo: '/enrollment',
  },
  enrollment: {
    eyebrow: 'BEFORE OR AFTER ENROLLMENT',
    heading: 'Check Your Subject Blueprints While Enrolling',
    description:
      'Review available subject blueprints for your class and program while the BNA academic team reviews your enrollment application.',
    ctaText: 'Check Blueprints',
    secondaryText: 'Account Sign In',
    secondaryTo: '/account',
  },
  default: {
    eyebrow: 'BRILLIANCE NEXUS ACADEMY BLUEPRINTS',
    heading: 'Structured Exam Blueprints for Smarter Revision',
    description:
      'Filter blueprints by board, class, and subject and add copies directly to your BNA order cart.',
    ctaText: 'Go to Blueprints',
    secondaryText: 'Browse Resources',
    secondaryTo: '/resources',
  },
};

export default function BlueprintCtaBlock({
  context = 'default',
  variant = 'banner', // 'banner' | 'inline' | 'card'
}) {
  const copy = CONTEXT_COPY[context] || CONTEXT_COPY.default;

  if (variant === 'inline') {
    return (
      <div className="bna-bp-cta-inline" role="region" aria-label="Blueprint call to action">
        <div>
          <strong>{copy.heading}</strong>
          <span>{copy.description}</span>
        </div>
        <Link to="/blueprints" className="bna-bp-cta-inline-link">
          {copy.ctaText} <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
        </Link>
      </div>
    );
  }

  return (
    <section
      className={`bna-bp-cta-box is-${variant}`}
      aria-label="Blueprint Library Call to Action"
    >
      <div className="bna-bp-cta-inner">
        <span className="bna-bp-cta-eyebrow">{copy.eyebrow}</span>
        <h3>{copy.heading}</h3>
        <p>{copy.description}</p>

        <div className="bna-bp-cta-buttons">
          <Link to="/blueprints" className="bna-bp-btn-primary">
            <i className="fa-solid fa-compass-drafting" aria-hidden="true"></i> {copy.ctaText}
          </Link>
          {copy.secondaryTo && (
            <Link to={copy.secondaryTo} className="bna-bp-btn-secondary">
              {copy.secondaryText}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}