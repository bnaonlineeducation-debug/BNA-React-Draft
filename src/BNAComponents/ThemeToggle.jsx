import { useEffect, useState } from 'react';
import '../styles/ThemeToggle.css';

const THEME_STORAGE_KEY = 'bna_theme';

function readInitialDark() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return false;
  } catch {
    return false;
  }
}

export default function ThemeToggle({ compact = false }) {
  const [isDark, setIsDark] = useState(readInitialDark);

  useEffect(() => {
    document.documentElement.classList.toggle('dark-theme', isDark);
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', isDark ? '#161614' : '#faf9f6');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [isDark]);

  return (
    <button
      type="button"
      className={`bna-glass-theme-toggle ${isDark ? 'is-dark' : 'is-light'} ${compact ? 'is-compact' : ''}`}
      onClick={() => setIsDark((prev) => !prev)}
      aria-label={isDark ? 'Switch to Light theme' : 'Switch to Dark theme'}
      aria-pressed={isDark}
      title={isDark ? 'Switch to Light mode' : 'Switch to Dark mode'}
    >
      <span className="bna-glass-theme-thumb" aria-hidden="true" />
      <span className="bna-glass-theme-slot is-sun" aria-hidden="true">
        <i className="fa-solid fa-sun"></i>
      </span>
      <span className="bna-glass-theme-slot is-moon" aria-hidden="true">
        <i className="fa-solid fa-moon"></i>
      </span>
    </button>
  );
}
