import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import LazyImage from './LazyImage';
import ThemeToggle from './ThemeToggle';
import { useCart } from '../context/useCart';
import '../styles/Navbar.css';

const NAV_LINKS = [
  { label: 'Home', to: '/' },
  { label: 'Past Papers', to: '/past-papers' },
  { label: 'Resources', to: '/resources' },
  { label: 'Videos', to: '/courses' },
  { label: 'Blog', to: '/blog' },
  { label: 'About', to: '/about' },
];

export default function Navbar() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const location = useLocation();
  const { cartCount } = useCart();

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 14);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const isActive = (path) =>
    path === '/' ? location.pathname === '/' : location.pathname.startsWith(path);

  const closeMenu = () => setIsMobileMenuOpen(false);

  return (
    <header className={`bna-crystal-navbar ${isScrolled ? 'is-scrolled' : ''}`}>
      <div className="bna-navbar-container">
        <Link to="/" className="bna-navbar-brand" onClick={closeMenu}>
          <div className="bna-logo-border-wrapper">
            <LazyImage
              src="/assets/optimized/logo.webp"
              alt="Brilliance Nexus Academy Logo"
              width="40"
              height="40"
              className="bna-brand-logo-img"
              loading="eager"
            />
          </div>
          <span className="bna-brand-text">Brilliance Nexus Academy</span>
        </Link>

        <div className={`bna-nav-group ${isMobileMenuOpen ? 'active' : ''}`}>
          <nav className="bna-nav-links" aria-label="Main Navigation">
            <ul className="bna-nav-list">
              {NAV_LINKS.map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    onClick={closeMenu}
                    className={`bna-nav-item ${isActive(item.to) ? 'is-active' : ''}`}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="bna-navbar-actions">
            <div className="bna-desktop-theme-slot">
              <ThemeToggle />
            </div>

            <Link
              to="/cart"
              onClick={closeMenu}
              className="bna-cart-icon-btn"
              aria-label={`Shopping cart with ${cartCount} items`}
            >
              <i className="fa-solid fa-bag-shopping" aria-hidden="true"></i>
              <span className="bna-cart-count">{cartCount}</span>
            </Link>

            <Link to="/enrollment" onClick={closeMenu} className="bna-enroll-link">
              Enroll
            </Link>

            <Link to="/account" onClick={closeMenu} className="bna-signin-btn">
              <i className="fa-solid fa-right-to-bracket" aria-hidden="true"></i>
              <span>Sign In</span>
            </Link>
          </div>
        </div>

        <div className="bna-mobile-controls">
          <ThemeToggle compact />
          <button
            type="button"
            className="bna-hamburger-btn"
            onClick={() => setIsMobileMenuOpen((prev) => !prev)}
            aria-expanded={isMobileMenuOpen}
            aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            <span className={`hamburger-bar ${isMobileMenuOpen ? 'open' : ''}`}></span>
            <span className={`hamburger-bar ${isMobileMenuOpen ? 'open' : ''}`}></span>
            <span className={`hamburger-bar ${isMobileMenuOpen ? 'open' : ''}`}></span>
          </button>
        </div>
      </div>
      <div className="bna-nav-scroll-track" aria-hidden="true">
        <span className="bna-nav-scroll-bar" />
      </div>
    </header>
  );
}