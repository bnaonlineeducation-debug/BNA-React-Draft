export const SESSION_KEY = 'bna_auth_session_v1';
export const PROVISIONED_ACCOUNTS_KEY = 'bna_admin_provisioned_accounts_v1';
export const AUTH_EVENT = 'bna:auth-changed';

function emitAuthChange() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AUTH_EVENT));
  }
}

export function getActiveSession() {
  try {
    const raw =
      localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setActiveSession(sessionObj, remember = true) {
  const serialized = JSON.stringify(sessionObj);
  try {
    if (remember) {
      localStorage.setItem(SESSION_KEY, serialized);
      sessionStorage.removeItem(SESSION_KEY);
    } else {
      sessionStorage.setItem(SESSION_KEY, serialized);
      localStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // ignore storage errors
  }
  emitAuthChange();
}

export function clearActiveSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore storage errors
  }
  emitAuthChange();
}

export function getProvisionedAccounts() {
  try {
    return JSON.parse(localStorage.getItem(PROVISIONED_ACCOUNTS_KEY) || '[]');
  } catch {
    return [];
  }
}