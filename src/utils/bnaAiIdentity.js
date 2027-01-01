import { getNormalizedRole } from '../data/bnaKnowledgeMap.js';

// UI-only name: use exactly the current signed-in account's profile, never its
// email, identifier or a name inferred from another person's record.
function validStudentName(value, session) {
  if (typeof value !== 'string') return '';
  const name = value.trim().replace(/\s+/gu, ' ');
  if (!name || [...name].length > 120 || !/^[\p{L}\p{M}][\p{L}\p{M} .'’\u2010-\u2015-]*$/u.test(name)) return '';
  const same = (other) => typeof other === 'string' && other.trim().toLocaleLowerCase() === name.toLocaleLowerCase();
  return same(session?.accountId) || same(session?.email) ? '' : name;
}

// Prefer an explicit name preference from this session. Otherwise use the
// first familiar name, skipping common leading Muhammad forms only where a
// meaningful name actually follows. Never expand initials or guess names.
const leadingPrefix = /^(?:muhammad|mohammad|mohammed|muhammed|mohamed|muhamad|mohd|muhd|md|m|محمد|م[.]|mr|mrs|ms|dr|sir)[.]?$/iu;
const initial = /^[\p{L}][.]$/u;
function familiarStudentName(session) {
  const preferred = validStudentName(session.preferredName, session) ||
    validStudentName(session.firstName, session);
  if (preferred) return preferred.split(' ')[0];
  const full = validStudentName(session.fullName, session) || validStudentName(session.name, session);
  if (!full) return '';
  // Some profile names use attached initials, e.g. M.Zayan or S.M.Haris.
  const spaced = full.replace(/^(?:(?:[\p{L}]|mohd|muhd|md)\.)+(?=\p{L})/iu, (prefix) => prefix.replace(/\./g, '. '));
  const tokens = spaced.split(' ');
  const firstMeaningful = tokens.findIndex((token) => !(leadingPrefix.test(token) || initial.test(token)));
  return firstMeaningful > 0 ? tokens[firstMeaningful] : tokens[0];
}

export function hasCurrentAiSession(session) {
  return getNormalizedRole(session) !== 'guest' &&
    typeof session?.token === 'string' && Boolean(session.token.trim()) &&
    typeof session?.accountId === 'string' && Boolean(session.accountId.trim());
}

export function formatSessionIdentity(session) {
  const role = hasCurrentAiSession(session) ? getNormalizedRole(session) : 'guest';
  if (role === 'guest') {
    return { role, label: 'Public information', shortBadge: 'Public', launcherSubtitle: 'Ask BNA', displayName: '' };
  }
  const roleLabel = { student: 'Student', teacher: 'Teacher', editor: 'Editor', admin: 'Admin' }[role];
  // Standard API response uses fullName. Older sessions used name.
  const displayName = role === 'student'
    ? familiarStudentName(session)
    : '';
  return {
    role,
    label: displayName ? `Student · ${displayName}` : roleLabel,
    shortBadge: roleLabel,
    launcherSubtitle: displayName || roleLabel,
    displayName,
  };
}

// The ID is an internal browser storage/remount key only, never a display label.
// Do not reopen unscoped legacy private chats in a different account.
export function getAiPrivateSessionScope(session) {
  return hasCurrentAiSession(session)
    ? `${getNormalizedRole(session)}:${encodeURIComponent(session.accountId)}`
    : '';
}

export function getAiChatStorageKey(publicMode, session) {
  if (publicMode) return 'bna_ai_public_chat_sessions_v2';
  const scope = getAiPrivateSessionScope(session);
  return scope ? `bna_ai_chat_sessions_v1:${scope}` : null;
}

export function getAiWidgetScope(publicMode, session) {
  return publicMode ? 'public' : getAiPrivateSessionScope(session) || 'signed-out';
}
