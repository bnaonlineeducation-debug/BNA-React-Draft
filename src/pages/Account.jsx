import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  clearActiveSession,
  getActiveSession,
  setActiveSession,
} from '../utils/authSession';
import {
  authenticatePortalUser,
  claimInitialAdminAccount,
  fetchAdminStatus,
} from '../utils/bnaApi';
import '../styles/Auth.css';

const MAX_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 30;

export default function Account() {
  const navigate = useNavigate();

  const [existingSession, setExistingSession] = useState(() => getActiveSession());
  const [role, setRole] = useState('student'); // 'student' | 'teacher'
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberSession, setRememberSession] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutLeft, setLockoutLeft] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Server-authoritative one-time Admin Setup (only visible if server reports needsSetup)
  const [adminNeedsSetup, setAdminNeedsSetup] = useState(false);
  const [showAdminSetup, setShowAdminSetup] = useState(false);
  const [setupCode, setSetupCode] = useState('BNA-ADMIN-01');
  const [setupName, setSetupName] = useState('BNA Administrator');
  const [setupEmail, setSetupEmail] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupBusy, setSetupBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchAdminStatus().then((res) => {
      if (!cancelled) setAdminNeedsSetup(Boolean(res?.needsSetup));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (lockoutLeft <= 0) return;
    const timer = setInterval(() => {
      setLockoutLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [lockoutLeft]);

  function clearFeedback() {
    if (errorMsg) setErrorMsg('');
    if (successMsg) setSuccessMsg('');
  }

  function handleSignOut() {
    clearActiveSession();
    setExistingSession(null);
    setPassword('');
    clearFeedback();
  }

  function recordFailedAttempt(message) {
    const nextFail = failedAttempts + 1;
    if (nextFail >= MAX_ATTEMPTS) {
      setLockoutLeft(LOCKOUT_SECONDS);
      setFailedAttempts(0);
      setErrorMsg(`Too many failed sign-in attempts. Locked for ${LOCKOUT_SECONDS} seconds.`);
    } else {
      setFailedAttempts(nextFail);
      setErrorMsg(`${message} (${MAX_ATTEMPTS - nextFail} attempts remaining)`);
    }
  }

  function getPortalPath(userRole) {
    if (userRole === 'admin') return '/account/admin';
    if (userRole === 'teacher') return '/account/teacher';
    if (userRole === 'editor') return '/account/editorial';
    return '/account/student';
  }

  async function handleSubmit(e) {
    e.preventDefault();
    clearFeedback();

    if (lockoutLeft > 0 || submitting) return;

    const cleanId = identifier.trim();
    if (!cleanId || !password) {
      setErrorMsg('Please enter your BNA ID / Email and password.');
      return;
    }

    setSubmitting(true);
    try {
      const { token, user } = await authenticatePortalUser({
        role,
        identifier: cleanId,
        password,
      });

      setFailedAttempts(0);
      const fullSession = {
        ...user,
        token,
        signedInAt: new Date().toLocaleString('en-PK', {
          dateStyle: 'medium',
          timeStyle: 'short',
        }),
      };

      setActiveSession(fullSession, rememberSession);
      setExistingSession(fullSession);

      const targetRoute = getPortalPath(user.role);
      setSuccessMsg(
        user.role === 'admin'
          ? 'Admin authenticated. Opening Admin Panel...'
          : user.role === 'editor'
            ? 'Editor authenticated. Opening Editorial Studio...'
            : `Signed in as ${user.role === 'teacher' ? 'Teacher' : 'Student'}. Opening portal...`
      );

      setTimeout(() => {
        navigate(targetRoute);
      }, 550);
    } catch (err) {
      recordFailedAttempt(err.message || 'Invalid credentials.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAdminSetupSubmit(e) {
    e.preventDefault();
    clearFeedback();
    if (!setupCode.trim() || !setupEmail.trim() || setupPassword.length < 10) {
      setErrorMsg('Enter an Admin ID, a valid email, and a password of at least 10 characters.');
      return;
    }
    setSetupBusy(true);
    try {
      await claimInitialAdminAccount({
        adminCode: setupCode.trim(),
        fullName: setupName.trim() || 'BNA Administrator',
        email: setupEmail.trim(),
        password: setupPassword,
      });
      setAdminNeedsSetup(false);
      setShowAdminSetup(false);
      setIdentifier(setupCode.trim());
      setPassword('');
      setSetupPassword('');
      setSuccessMsg('Admin account created securely. You can now sign in below with your new ID and password.');
    } catch (err) {
      setErrorMsg(err.message || 'Could not complete initial admin setup.');
    } finally {
      setSetupBusy(false);
    }
  }

  return (
    <main className="bna-auth-page">
      <div className="bna-auth-container">
        <div className="bna-auth-card">
          <aside className="bna-auth-aside">
            <span className="bna-auth-badge">
              <i className="fa-solid fa-shield-halved" aria-hidden="true"></i>
              <span>ADMIN-PROVISIONED ACCESS</span>
            </span>

            <h1>
              Brilliance Nexus <span>Academy</span>
            </h1>

            <p>
              Sign in with your BNA ID or registered email. All student and teacher accounts are
              issued and verified through the BNA Admin Panel.
            </p>

            <ul className="bna-auth-perks">
              <li>
                <i className="fa-solid fa-graduation-cap" aria-hidden="true"></i>
                <div>
                  <strong>Student Dashboard</strong>
                  <small>Assignments, documents, attendance &amp; test score graphs</small>
                </div>
              </li>
              <li>
                <i className="fa-solid fa-chalkboard-user" aria-hidden="true"></i>
                <div>
                  <strong>Teacher Classroom</strong>
                  <small>Multi-class management, notes, assignments, attendance &amp; marks</small>
                </div>
              </li>
              <li>
                <i className="fa-solid fa-lock" aria-hidden="true"></i>
                <div>
                  <strong>Protected Portal</strong>
                  <small>Role-separated access &amp; brute-force lockout protection</small>
                </div>
              </li>
            </ul>
          </aside>

          <section className="bna-auth-form-col" aria-label="Account Sign In">
            {existingSession && (
              <div className="bna-auth-active-banner">
                <div>
                  <small>ACTIVE SESSION</small>
                  <strong>
                    {existingSession.fullName} ({existingSession.role.toUpperCase()})
                  </strong>
                </div>
                <div className="bna-auth-active-actions">
                  <Link
                    to={getPortalPath(existingSession.role)}
                    className="bna-auth-mini-btn is-primary"
                  >
                    Open Portal
                  </Link>
                  <button
                    type="button"
                    className="bna-auth-mini-btn"
                    onClick={handleSignOut}
                  >
                    Sign Out
                  </button>
                </div>
              </div>
            )}

            <div className="bna-auth-head">
              <span className="bna-auth-kicker">BNA PORTAL SIGN IN</span>
              <h2>Sign In to Your Account</h2>
              <p>Enter the BNA ID and password sent to your email.</p>
            </div>

            <div className="bna-auth-role-wrap">
              <span className="bna-auth-role-label">Select Account Role:</span>
              <div className="bna-auth-role-switch" role="group" aria-label="Account Role">
                <button
                  type="button"
                  className={`bna-auth-role-btn ${role === 'student' ? 'is-selected' : ''}`}
                  onClick={() => {
                    setRole('student');
                    clearFeedback();
                  }}
                >
                  <i className="fa-solid fa-graduation-cap" aria-hidden="true"></i>
                  <span>Student</span>
                </button>
                <button
                  type="button"
                  className={`bna-auth-role-btn ${role === 'teacher' ? 'is-selected' : ''}`}
                  onClick={() => {
                    setRole('teacher');
                    clearFeedback();
                  }}
                >
                  <i className="fa-solid fa-chalkboard-user" aria-hidden="true"></i>
                  <span>Teacher</span>
                </button>
                <button
                  type="button"
                  className={`bna-auth-role-btn ${role === 'editor' ? 'is-selected' : ''}`}
                  onClick={() => {
                    setRole('editor');
                    clearFeedback();
                  }}
                >
                  <i className="fa-solid fa-pen-nib" aria-hidden="true"></i>
                  <span>Editor</span>
                </button>
              </div>
            </div>

            {errorMsg && (
              <div className="bna-auth-alert is-error" role="alert">
                <i className="fa-solid fa-circle-exclamation" aria-hidden="true"></i>
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="bna-auth-alert is-success" role="status">
                <i className="fa-solid fa-circle-check" aria-hidden="true"></i>
                <span>{successMsg}</span>
              </div>
            )}

            <form className="bna-auth-form" onSubmit={handleSubmit} noValidate>
              <div className="bna-auth-field">
                <label htmlFor="login-identifier">
                  {role === 'teacher'
                    ? 'Teacher ID or Email *'
                    : role === 'editor'
                      ? 'Editorial Studio ID or Username *'
                      : 'Student BNA ID or Email *'}
                </label>
                <input
                  id="login-identifier"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    clearFeedback();
                  }}
                  placeholder={
                    role === 'teacher'
                      ? 'BNA-TCH-101 or teacher@bnaacademy.com'
                      : role === 'editor'
                        ? 'BNA-ED-101 or editorial.desk'
                        : 'BNA-26-1001 or student@gmail.com'
                  }
                />
              </div>

              <div className="bna-auth-field">
                <label htmlFor="login-password">Password *</label>
                <div className="bna-auth-pw-wrap">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      clearFeedback();
                    }}
                    placeholder="Enter your assigned password"
                  />
                  <button
                    type="button"
                    className="bna-auth-pw-toggle"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                  >
                    <i
                      className={`fa-regular ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`}
                      aria-hidden="true"
                    ></i>
                  </button>
                </div>
              </div>

              <div className="bna-auth-options-row">
                <label className="bna-auth-check">
                  <input
                    type="checkbox"
                    checked={rememberSession}
                    onChange={(e) => setRememberSession(e.target.checked)}
                  />
                  <span>Keep me signed in on this device</span>
                </label>
              </div>

              <button
                type="submit"
                className="bna-auth-submit-btn"
                disabled={lockoutLeft > 0 || submitting}
              >
                {lockoutLeft > 0
                  ? `Locked (${lockoutLeft}s)`
                  : submitting
                    ? 'Verifying...'
                    : `Sign In as ${role === 'teacher' ? 'Teacher' : role === 'editor' ? 'Editor' : 'Student'}`}
              </button>

              <div className="bna-auth-footer-note">
                <span>Accounts are created by BNA Admin · Need help? WhatsApp 0316 2527814</span>
                <Link to="/enrollment">New Student Enrollment →</Link>
              </div>
            </form>

            {adminNeedsSetup && (
              <div
                style={{
                  marginTop: '1.25rem',
                  padding: '1rem 1.15rem',
                  borderRadius: '14px',
                  border: '1px solid var(--bna-border)',
                  background: 'var(--bna-bg-secondary)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <div>
                    <strong style={{ display: 'block', fontSize: '0.9rem' }}>First-Time Admin Setup</strong>
                    <small style={{ color: 'var(--bna-text-secondary)' }}>
                      No Admin password is set yet. Create your private Admin account once (this locks automatically after saving).
                    </small>
                  </div>
                  <button
                    type="button"
                    className="bna-auth-mini-btn is-primary"
                    onClick={() => setShowAdminSetup((prev) => !prev)}
                  >
                    {showAdminSetup ? 'Hide' : 'Set Up Admin'}
                  </button>
                </div>

                {showAdminSetup && (
                  <form
                    onSubmit={handleAdminSetupSubmit}
                    style={{ display: 'grid', gap: '0.7rem', marginTop: '0.9rem' }}
                  >
                    <div className="bna-auth-field">
                      <label htmlFor="setup-admin-code">Admin ID</label>
                      <input
                        id="setup-admin-code"
                        type="text"
                        value={setupCode}
                        onChange={(e) => setSetupCode(e.target.value)}
                      />
                    </div>
                    <div className="bna-auth-field">
                      <label htmlFor="setup-admin-name">Full Name</label>
                      <input
                        id="setup-admin-name"
                        type="text"
                        value={setupName}
                        onChange={(e) => setSetupName(e.target.value)}
                      />
                    </div>
                    <div className="bna-auth-field">
                      <label htmlFor="setup-admin-email">Admin Email</label>
                      <input
                        id="setup-admin-email"
                        type="email"
                        placeholder="owner@yourdomain.com"
                        value={setupEmail}
                        onChange={(e) => setSetupEmail(e.target.value)}
                      />
                    </div>
                    <div className="bna-auth-field">
                      <label htmlFor="setup-admin-pw">Strong Password (min 10 chars)</label>
                      <input
                        id="setup-admin-pw"
                        type="password"
                        autoComplete="new-password"
                        placeholder="Use letters, numbers & symbols"
                        value={setupPassword}
                        onChange={(e) => setSetupPassword(e.target.value)}
                      />
                    </div>
                    <button type="submit" className="bna-auth-submit-btn" disabled={setupBusy}>
                      {setupBusy ? 'Saving...' : 'Create Admin Account'}
                    </button>
                  </form>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
