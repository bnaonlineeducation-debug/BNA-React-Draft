import { Link } from 'react-router-dom';

const CONTENT = {
  privacy: {
    title: 'Privacy Policy',
    updated: 'December 2026',
    sections: [
      {
        heading: 'Information We Collect',
        body: 'When you enroll in classes, submit orders, or sign in to a student or teacher portal, Brilliance Nexus Academy collects only the details needed to deliver your classes, resources, and order receipts (such as name, email, grade, WhatsApp contact, and academic submissions).',
      },
      {
        heading: 'Quiz Camera Monitoring',
        body: 'When a student takes a monitored online quiz, a compact low-size video recording (240p, no audio) is requested only after explicit browser camera permission. Recordings are visible solely to the assigned class teacher for academic integrity review.',
      },
      {
        heading: 'How We Protect Your Data',
        body: 'Passwords are stored using strong one-way cryptographic hashing. Private server keys and database credentials are never sent to your browser or published in source code.',
      },
    ],
  },
  terms: {
    title: 'Terms of Use',
    updated: 'December 2026',
    sections: [
      {
        heading: 'Academic Use of Materials',
        body: 'All notes, exam blueprints, video lessons, and topical worksheets on Brilliance Nexus Academy are provided for personal educational preparation only. Redistribution or commercial resale without permission is prohibited.',
      },
      {
        heading: 'Portal Accounts',
        body: 'Student, teacher, and editorial accounts are issued and managed by the BNA Administrator. Keep your login ID and password private and notify us immediately if you suspect unauthorized access.',
      },
      {
        heading: 'Orders & Delivery',
        body: 'Hardcopy orders include a generated PDF payment slip. Dispatch timelines and Cash on Delivery fees are confirmed with you directly via WhatsApp.',
      },
    ],
  },
  cookies: {
    title: 'Cookies & Local Storage',
    updated: 'December 2026',
    sections: [
      {
        heading: 'Essential Storage Only',
        body: 'We use browser local storage solely to remember your light or dark theme preference, keep items inside your hardcopy cart, and maintain your active portal session when you choose to stay signed in.',
      },
      {
        heading: 'No Invasive Advertising Trackers',
        body: 'Brilliance Nexus Academy does not sell personal browsing activity or load third-party ad tracking cookies on your learning pages.',
      },
    ],
  },
};

export default function LegalPage({ type = 'privacy' }) {
  const doc = CONTENT[type] || CONTENT.privacy;

  return (
    <main
      style={{
        position: 'relative',
        zIndex: 2,
        maxWidth: '820px',
        margin: '0 auto',
        padding: '2.5rem 1.5rem 5rem',
      }}
    >
      <div
        style={{
          background: 'var(--bna-surface)',
          border: '1px solid var(--bna-border)',
          borderRadius: '20px',
          padding: '2.5rem',
          boxShadow: 'var(--bna-shadow)',
        }}
      >
        <p
          style={{
            margin: '0 0 0.5rem',
            fontSize: '0.82rem',
            fontWeight: 600,
            color: 'var(--bna-primary)',
          }}
        >
          Brilliance Nexus Academy · Updated {doc.updated}
        </p>
        <h1
          style={{
            margin: '0 0 1.75rem',
            fontFamily: 'var(--font-heading)',
            fontSize: 'clamp(1.9rem, 3vw, 2.5rem)',
            color: 'var(--bna-text-primary)',
          }}
        >
          {doc.title}
        </h1>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {doc.sections.map((section) => (
            <section
              key={section.heading}
              style={{
                paddingBottom: '1.25rem',
                borderBottom: '1px solid var(--bna-border)',
              }}
            >
              <h2
                style={{
                  margin: '0 0 0.5rem',
                  fontFamily: 'var(--font-body)',
                  fontSize: '1.1rem',
                  fontWeight: 600,
                  color: 'var(--bna-text-primary)',
                }}
              >
                {section.heading}
              </h2>
              <p
                style={{
                  margin: 0,
                  fontSize: '0.96rem',
                  lineHeight: 1.7,
                  color: 'var(--bna-text-secondary)',
                }}
              >
                {section.body}
              </p>
            </section>
          ))}
        </div>

        <div style={{ marginTop: '2rem', display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
          <Link to="/" className="bna-btn-primary">
            Back to Home
          </Link>
          <Link to="/enrollment" className="bna-btn-secondary">
            Enroll at BNA
          </Link>
        </div>
      </div>
    </main>
  );
}
