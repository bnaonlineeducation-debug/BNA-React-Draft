import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { applyPageSeo } from '../utils/seo';
import '../styles/PastPapers.css';

export default function NotFound() {
  const { pathname } = useLocation();

  useEffect(() => {
    applyPageSeo({
      title: 'Page Not Found (404) | Brilliance Nexus Academy',
      description: 'The requested page could not be found on Brilliance Nexus Academy.',
      robots: 'noindex, follow',
    });
  }, []);

  return (
    <main className="bna-pp-page">
      <section className="bna-pp-hero" style={{ padding: '4rem 0' }}>
        <div className="bna-pp-container">
          <div className="bna-notfound-box">
            <span className="bna-notfound-code">HTTP 404</span>
            <h1 className="bna-pp-hero-title" style={{ marginBottom: '0.75rem' }}>
              Page not found
            </h1>
            <p className="bna-pp-hero-subtitle" style={{ marginBottom: '1.5rem' }}>
              We could not find <strong>{pathname}</strong>. Use the links below to jump to our
              verified AKU-EB archives and study resources.
            </p>
            <div className="bna-seo-hub-actions" style={{ justifyContent: 'center' }}>
              <Link to="/" className="bna-seo-hub-btn is-primary">
                Home
              </Link>
              <Link to="/past-papers" className="bna-seo-hub-btn">
                Past Papers
              </Link>
              <Link to="/akueb" className="bna-seo-hub-btn">
                AKU-EB Hub
              </Link>
              <Link to="/solved-past-papers" className="bna-seo-hub-btn">
                Solved Past Papers
              </Link>
              <Link to="/blueprints" className="bna-seo-hub-btn">
                Blueprints
              </Link>
              <Link to="/resources" className="bna-seo-hub-btn">
                Resources
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
