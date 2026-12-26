import { useEffect, useState } from 'react';
import '../styles/LoadingScreen.css';

const LOADER_SESSION_KEY = 'bna_loader_shown_v1';

export default function LoadingScreen() {
  const [phase, setPhase] = useState(() => {
    try {
      if (typeof window === 'undefined') return 'done';
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return 'done';
      return sessionStorage.getItem(LOADER_SESSION_KEY) ? 'done' : 'visible';
    } catch {
      return 'visible';
    }
  });

  useEffect(() => {
    if (phase !== 'visible') return undefined;
    try {
      sessionStorage.setItem(LOADER_SESSION_KEY, '1');
    } catch {
      // ignore storage quota errors
    }
    const fadeTimer = setTimeout(() => setPhase('fading'), 650);
    const doneTimer = setTimeout(() => setPhase('done'), 1050);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
    };
  }, [phase]);

  if (phase === 'done') return null;

  return (
    <div
      className={`bna-loader-overlay ${phase === 'fading' ? 'is-fading' : ''}`}
      role="status"
      aria-live="polite"
      aria-label="Loading Brilliance Nexus Academy"
    >
      <div className="bna-loader-card">
        <div className="bna-loader-crest">
          <img
            src="/assets/optimized/logo.webp"
            alt="Brilliance Nexus Academy"
            width="64"
            height="64"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
          <span className="bna-loader-fallback-monogram" aria-hidden="true">
            BNA
          </span>
        </div>

        <h2 className="bna-loader-title">Brilliance Nexus Academy</h2>
        <p className="bna-loader-sub">Preparing your learning space</p>

        <div className="bna-loader-track" aria-hidden="true">
          <div className="bna-loader-bar" />
        </div>
      </div>
    </div>
  );
}
