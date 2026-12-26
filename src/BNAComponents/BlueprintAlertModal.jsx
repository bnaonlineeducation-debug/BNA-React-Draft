import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import '../styles/Blueprint.css';

export default function BlueprintAlertModal({
  imageSrc,
  imageAlt = 'Brilliance Nexus Academy Blueprint Library Preview',
  mode = 'always', // 'always' | 'random'
  chance = 0.45, // probability between 0 and 1 when mode === 'random'
}) {
  const [isOpen, setIsOpen] = useState(() => {
    if (mode === 'random') {
      const safeChance = Math.max(0, Math.min(1, Number(chance) || 0));
      return Math.random() < safeChance;
    }
    return true;
  });

  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(e) {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  function handleClose() {
    setIsOpen(false);
  }

  if (!isOpen) return null;

  return (
    <div
      className="bna-bp-modal-backdrop"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="bna-bp-alert-title"
      aria-describedby="bna-bp-alert-desc"
      onClick={handleClose}
    >
      <div className="bna-bp-alert-card" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="bna-bp-alert-close"
          onClick={handleClose}
          aria-label="Close Blueprint announcement"
        >
          <i className="fa-solid fa-xmark" aria-hidden="true"></i>
        </button>

        <div className="bna-bp-alert-grid">
          <div className="bna-bp-alert-visual">
            {imageSrc ? (
              <img src={imageSrc} alt={imageAlt} />
            ) : (
              <div className="bna-bp-alert-placeholder">
                <i className="fa-solid fa-compass-drafting" aria-hidden="true"></i>
                <strong>2027 Blueprint Library</strong>
                <span>Topical Solved Past Papers</span>
              </div>
            )}
          </div>

          <div className="bna-bp-alert-content">
            <span className="bna-bp-alert-tag">
              <i className="fa-solid fa-bullhorn" aria-hidden="true"></i> ESSENTIAL EXAM BLUEPRINTS
            </span>

            <h2 id="bna-bp-alert-title">Explore the BNA Blueprint Library</h2>

            <p id="bna-bp-alert-desc">
              Prepare with structured, syllabus-aligned 2027 exam blueprints and topical solved
              past papers across Mathematics, Physics, Chemistry, Biology, and Computer Science—no
              student sign-in required.
            </p>

            <div className="bna-bp-alert-actions">
              <Link
                to="/blueprints"
                className="bna-bp-btn-primary"
                onClick={handleClose}
              >
                <i className="fa-solid fa-layer-group" aria-hidden="true"></i> Open Blueprint Page
              </Link>

              <button
                type="button"
                className="bna-bp-btn-ghost"
                onClick={handleClose}
              >
                Continue
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}