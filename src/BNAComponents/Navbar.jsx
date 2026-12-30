import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import LazyImage from './LazyImage';
import ThemeToggle from './ThemeToggle';
import { useCart } from '../context/useCart';
import {
  AUTH_EVENT,
  SESSION_KEY,
  clearActiveSession,
  getActiveSession,
} from '../utils/authSession';
import '../styles/Navbar.css';

const NAV_LINKS = [
  { label: 'Home', to: '/' },
  { label: 'Past Papers', to: '/past-papers' },
  { label: 'Resources', to: '/resources' },
  { label: 'Videos', to: '/courses' },
  { label: 'Blog', to: '/blog' },
  { label: 'About', to: '/about' },
];

function getRoleMeta(role) {
  switch (role) {
    case 'admin':
      return {
        label: 'Administrator',
        portalLabel: 'Visit Admin Panel',
        portalPath: '/account/admin',
        icon: 'fa-shield-halved',
      };
    case 'teacher':
      return {
        label: 'Teacher',
        portalLabel: 'Visit Teacher Portal',
        portalPath: '/account/teacher',
        icon: 'fa-chalkboard-user',
      };
    case 'editor':
      return {
        label: 'Editorial Writer',
        portalLabel: 'Open Editorial Studio',
        portalPath: '/account/editorial',
        icon: 'fa-pen-nib',
      };
    default:
      return {
        label: 'Student',
        portalLabel: 'Visit Student Portal',
        portalPath: '/account/student',
        icon: 'fa-graduation-cap',
      };
  }
}

function getInitials(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function Navbar() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [session, setSession] = useState(() => getActiveSession());
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const profileMenuRef = useRef(null);
  const profileTriggerRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { cartCount } = useCart();

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 14);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const syncSession = () => {
      setSession(getActiveSession());
      setAvatarFailed(false);
    };
    const onStorage = (e) => {
      if (!e.key || e.key === SESSION_KEY) syncSession();
    };
    window.addEventListener(AUTH_EVENT, syncSession);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(AUTH_EVENT, syncSession);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const [prevPath, setPrevPath] = useState(location.pathname);
  if (prevPath !== location.pathname) {
    setPrevPath(location.pathname);
    setIsProfileOpen(false);
    setIsMobileMenuOpen(false);
  }

  useEffect(() => {
    if (!isProfileOpen) return;
    const onClickOutside = (e) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target)) {
        setIsProfileOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsProfileOpen(false);
        profileTriggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isProfileOpen]);

  const isActive = (path) =>
    path === '/' ? location.pathname === '/' : location.pathname.startsWith(path);

  const closeMenu = () => {
    setIsMobileMenuOpen(false);
    setIsProfileOpen(false);
  };

  const user = session?.user || session;
  const isSignedIn = Boolean(user && (user.role || user.fullName || user.email || user.accountId));
  const roleMeta = getRoleMeta(user?.role);
  const fullName =
    user?.fullName?.trim() ||
    user?.name?.trim() ||
    user?.email?.split('@')[0] ||
    user?.accountId ||
    'BNA Member';
  const firstWord = fullName.split(/\s+/)[0] || fullName;
  const shortName = firstWord.length > 12 ? `${firstWord.slice(0, 11)}…` : firstWord;
  const initials = getInitials(fullName);
  const avatarSrc = !avatarFailed
    ? user?.avatarUrl || user?.photoUrl || user?.profilePicture || ''
    : '';
  const accountMeta = user?.accountId || user?.email || '';

  const handleSignOut = () => {
    clearActiveSession();
    setSession(null);
    closeMenu();
    navigate('/account');
  };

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

            {isSignedIn ? (
              <div className={`bna-profile-menu ${isProfileOpen ? 'is-open' : ''}`} ref={profileMenuRef}>
                <button
                  ref={profileTriggerRef}
                  type="button"
                  className="bna-profile-trigger"
                  aria-haspopup="menu"
                  aria-expanded={isProfileOpen}
                  aria-label={`Account menu for ${fullName}`}
                  title={fullName}
                  onClick={() => setIsProfileOpen((prev) => !prev)}
                >
                  <span className="bna-profile-avatar" aria-hidden="true">
                    {avatarSrc ? (
                      <img
                        src={avatarSrc}
                        alt=""
                        className="bna-profile-avatar-img"
                        onError={() => setAvatarFailed(true)}
                      />
                    ) : initials ? (
                      <span>{initials}</span>
                    ) : (
                      <i className="fa-solid fa-user"></i>
                    )}
                  </span>
                  <span className="bna-profile-name">{shortName}</span>
                  <i className="fa-solid fa-chevron-down bna-profile-chevron" aria-hidden="true"></i>
                </button>

                {isProfileOpen && (
                  <div className="bna-profile-dropdown" role="menu" aria-label="Profile options">
                    <div className="bna-profile-dd-head">
                      <span className="bna-profile-avatar is-lg" aria-hidden="true">
                        {avatarSrc ? (
                          <img
                            src={avatarSrc}
                            alt=""
                            className="bna-profile-avatar-img"
                            onError={() => setAvatarFailed(true)}
                          />
                        ) : initials ? (
                          <span>{initials}</span>
                        ) : (
                          <i className="fa-solid fa-user"></i>
                        )}
                      </span>
                      <div className="bna-profile-dd-meta">
                        <strong className="bna-profile-dd-name">{fullName}</strong>
                        <span className="bna-profile-dd-role">
                          <i className={`fa-solid ${roleMeta.icon}`} aria-hidden="true"></i>
                          <span>{roleMeta.label}</span>
                        </span>
                        {accountMeta && <small className="bna-profile-dd-id">{accountMeta}</small>}
                      </div>
                    </div>

                    <div className="bna-profile-dd-group">
                      <Link
                        to={roleMeta.portalPath}
                        role="menuitem"
                        className="bna-profile-dd-item is-primary"
                        onClick={closeMenu}
                      >
                        <i className={`fa-solid ${roleMeta.icon}`} aria-hidden="true"></i>
                        <span>{roleMeta.portalLabel}</span>
                      </Link>
                    </div>

                    <div className="bna-profile-dd-divider" role="separator"></div>

                    <div className="bna-profile-dd-group">
                      <Link
                        to="/past-papers"
                        role="menuitem"
                        className="bna-profile-dd-item"
                        onClick={closeMenu}
                      >
                        <i className="fa-regular fa-file-lines" aria-hidden="true"></i>
                        <span>Past Papers</span>
                      </Link>
                      <Link
                        to="/resources"
                        role="menuitem"
                        className="bna-profile-dd-item"
                        onClick={closeMenu}
                      >
                        <i className="fa-solid fa-book-open" aria-hidden="true"></i>
                        <span>Study Resources</span>
                      </Link>
                      <Link
                        to="/cart"
                        role="menuitem"
                        className="bna-profile-dd-item"
                        onClick={closeMenu}
                      >
                        <i className="fa-solid fa-bag-shopping" aria-hidden="true"></i>
                        <span>My Cart</span>
                        {cartCount > 0 && <span className="bna-profile-dd-count">{cartCount}</span>}
                      </Link>
                      <Link
                        to="/account"
                        role="menuitem"
                        className="bna-profile-dd-item"
                        onClick={closeMenu}
                      >
                        <i className="fa-solid fa-repeat" aria-hidden="true"></i>
                        <span>Switch Account</span>
                      </Link>
                    </div>

                    <div className="bna-profile-dd-divider" role="separator"></div>

                    <div className="bna-profile-dd-group">
                      <button
                        type="button"
                        role="menuitem"
                        className="bna-profile-dd-item is-danger"
                        onClick={handleSignOut}
                      >
                        <i className="fa-solid fa-right-from-bracket" aria-hidden="true"></i>
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <Link to="/account" onClick={closeMenu} className="bna-signin-btn">
                <i className="fa-solid fa-right-to-bracket" aria-hidden="true"></i>
                <span>Sign In</span>
              </Link>
            )}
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