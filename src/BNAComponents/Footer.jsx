import { Link } from 'react-router-dom';
import LazyImage from './LazyImage';
import '../styles/Footer.css';

/**
 * Footer Component
 * Displays BNA's call-to-action card, navigation columns, contact links, and copyright bar.
 */
export default function Footer() {
  const contactConfig = {
    instagramUrl: 'https://instagram.com',
    youtubeUrl: 'https://www.youtube.com/@bna.education',
    facebookUrl: 'https://facebook.com',
    whatsappNumber: '923162527814',
    phoneDisplay: '0316 2527814',
    contactEmail: 'bna.online.education@gmail.com',
  };

  return (
    <footer className="footer footer-wrapper-constrained">
      <div className="container">
        <div className="footer-cta-wrap">
          <div className="footer-cta">
            <span className="footer-cta-icon" aria-hidden="true">
              <i className="fa-solid fa-graduation-cap"></i>
            </span>
            <div className="footer-cta-copy">
              <span>BRILLIANCE NEXUS ACADEMY</span>
              <h2>Learn with structure. Grow with purpose.</h2>
              <p>
                Explore public learning material or submit an enrollment application to join the BNA academic system.
              </p>
            </div>
            <div className="footer-cta-actions">
              <Link className="btn bna-btn-primary" to="/enrollment">
                Enroll at BNA <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
              </Link>
              <Link className="btn bna-btn-secondary" to="/account">
                Student Sign In
              </Link>
            </div>
          </div>
        </div>
      </div>

      <div className="footer-main">
        <div className="container">
          <div className="footer-grid">
            <div className="footer-brand">
              <Link to="/" className="logo footer-logo" aria-label="Brilliance Nexus Academy home">
                <div className="logo-mark">
                  <LazyImage
                    src="/assets/optimized/logo.webp"
                    alt="BNA logo"
                    width="56"
                    height="56"
                  />
                </div>
                <div>
                  <h3>Brilliance Nexus Academy</h3>
                  <span>Concept. Practice. Evaluate. Improve.</span>
                </div>
              </Link>

              <p>
                A modern academic learning system focused on conceptual clarity, structured practice, evaluation and long-term student growth.
              </p>

              <div className="footer-pill-row">
                <span>
                  <i className="fa-solid fa-book-open"></i> AKU-EB Focus
                </span>
                <span>
                  <i className="fa-solid fa-chart-line"></i> Progress Driven
                </span>
                <span>
                  <i className="fa-solid fa-award"></i> Premium Academic Experience
                </span>
              </div>

              <div className="footer-social">
                <a
                  href={contactConfig.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram"
                >
                  <i className="fab fa-instagram"></i>
                </a>
                <a
                  href={contactConfig.youtubeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="YouTube"
                >
                  <i className="fab fa-youtube"></i>
                </a>
                <a
                  href={contactConfig.facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Facebook"
                >
                  <i className="fab fa-facebook-f"></i>
                </a>
                <a
                  href={`https://wa.me/${contactConfig.whatsappNumber}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="WhatsApp"
                >
                  <i className="fab fa-whatsapp"></i>
                </a>
              </div>
            </div>

            <div className="footer-column">
              <h4>Explore BNA</h4>
              <ul>
                <li><Link to="/akueb">AKU-EB Study Hub</Link></li>
                <li><Link to="/about">About BNA</Link></li>
                <li><Link to="/blog">BNA Blog</Link></li>
                <li><Link to="/resources">Resources</Link></li>
                <li><Link to="/past-papers">Past Papers</Link></li>
                <li><Link to="/solved-past-papers">Solved Past Papers</Link></li>
                <li><Link to="/courses">Video Lectures</Link></li>
                <li><Link to="/blueprints">Exam Blueprints</Link></li>
              </ul>
            </div>

            <div className="footer-column">
              <h4>Student Access</h4>
              <ul>
                <li><Link to="/enrollment">Enrollment Form</Link></li>
                <li><Link to="/account">Student Sign In</Link></li>
                <li><Link to="/account">My BNA Dashboard</Link></li>
                <li><Link to="/resources">Study Notes</Link></li>
                <li><Link to="/blueprints">Blueprints</Link></li>
              </ul>
            </div>

            <div className="footer-column footer-connect">
              <h4>Connect with BNA</h4>
              <p>Questions about enrollment, learning access or resources? Reach the BNA team directly.</p>
              <div className="footer-contact">
                <a
                  href={`https://wa.me/${contactConfig.whatsappNumber}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span className="footer-contact-icon">
                    <i className="fab fa-whatsapp"></i>
                  </span>
                  <span>
                    <small>WhatsApp</small>
                    {contactConfig.phoneDisplay}
                  </span>
                </a>
                <a href={`mailto:${contactConfig.contactEmail}`}>
                  <span className="footer-contact-icon">
                    <i className="fa-solid fa-envelope"></i>
                  </span>
                  <span>
                    <small>Email</small>
                    {contactConfig.contactEmail}
                  </span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="footer-bottom-shell">
        <div className="container footer-bottom">
          <p>© 2026 Brilliance Nexus Academy. All Rights Reserved.</p>
          <div className="footer-bottom-links">
            <Link to="/privacy">Privacy</Link>
            <Link to="/terms">Terms</Link>
            <Link to="/cookies">Cookies</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}