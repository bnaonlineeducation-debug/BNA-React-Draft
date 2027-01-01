import { BNA_KNOWLEDGE_MAP, buildSystemPrompt, getNormalizedRole } from '../data/bnaKnowledgeMap';
import { getActiveSession } from './authSession';
import { getSiteSettingsSync } from './bnaApi';

const STORAGE_KEY = 'bna_ai_chat_sessions_v1';
const PUBLIC_STORAGE_KEY = 'bna_ai_public_chat_sessions_v2';
export function isPublicAiPage(pathname = '/') {
  const path = String(pathname).split('?')[0];
  return !/^\/account\/(student|teacher|editorial|admin)(?:\/|$)/.test(path);
}

const SUPERSCRIPTS = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '+': '⁺',
  '-': '⁻',
  '=': '⁼',
  n: 'ⁿ',
  i: 'ⁱ',
};

const SUBSCRIPTS = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  '+': '₊',
  '-': '₋',
  '=': '₌',
};

function toSup(str) {
  return [...str].map((ch) => SUPERSCRIPTS[ch] ?? ch).join('');
}

function toSub(str) {
  return [...str].map((ch) => SUBSCRIPTS[ch] ?? ch).join('');
}

export function cleanMathText(rawText) {
  let s = rawText || '';

  s = s.replace(/\$\$([\s\S]+?)\$\$/g, (_, inner) => `\n${inner.trim()}\n`);
  s = s.replace(/\$([^$\n]+?)\$/g, (_, inner) => inner.trim());

  s = s.replace(/\\sqrt\{([^{}]+)\}/g, '√($1)');
  s = s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1) / ($2)');
  s = s.replace(/\\times/g, '×');
  s = s.replace(/\\cdot/g, '·');
  s = s.replace(/\\pm/g, '±');
  s = s.replace(/\\approx/g, '≈');
  s = s.replace(/\\neq/g, '≠');
  s = s.replace(/\\leq/g, '≤');
  s = s.replace(/\\geq/g, '≥');
  s = s.replace(/\\rightarrow|\\to/g, '→');
  s = s.replace(/\\infty/g, '∞');
  s = s.replace(/\\circ/g, '°');

  s = s.replace(/\^\{([^{}\n]+)\}/g, (_, exp) => toSup(exp));
  s = s.replace(/\^([0-9+\-=ni])/g, (_, exp) => toSup(exp));

  s = s.replace(/_\{([^{}\n]+)\}/g, (_, sub) => toSub(sub));
  s = s.replace(/_([0-9+\-=])/g, (_, sub) => toSub(sub));

  s = s.replace(/\\\[|\\\]|\\\(|\\\)/g, '');
  s = s.replace(/[{}[\]]/g, '');
  s = s.replace(/([A-Za-z0-9])_([A-Za-z0-9])/g, (_, a, b) => `${a}${toSub(b)}`);
  s = s.replace(/_/g, '');

  return s;
}

export function formatSessionIdentity(session) {
  const role = getNormalizedRole(session);
  if (role === 'guest') {
    return { role: 'guest', label: 'Public information', shortBadge: 'Public', accountId: '' };
  }
  const roleLabel =
    role === 'admin'
      ? 'Admin'
      : role === 'teacher'
        ? 'Teacher'
        : role === 'editor'
          ? 'Editor'
          : 'Student';
  const accountId = session?.accountId || '';
  return {
    role,
    label: accountId ? `${roleLabel} · ${accountId}` : roleLabel,
    shortBadge: accountId ? `${roleLabel} (${accountId})` : roleLabel,
    accountId,
  };
}

export function getRoleQuickPrompts(session) {
  const role = getNormalizedRole(session);
  if (role === 'student') {
    return [
      'Build a weekly AKUEB revision plan',
      'Explain Paper I vs Paper II strategy',
      'Quiz me with 3 SSC I Physics MCQs',
    ];
  }
  if (role === 'teacher') {
    return [
      'Draft 4 MCQs with correct option marked',
      'Create an SLO-aligned lesson outline',
      'Suggest feedback tips for CRQ answers',
    ];
  }
  if (role === 'editor') {
    return [
      'Outline an AKUEB Grade 9 SEO blog post',
      'Suggest meta title & description (≤160 chars)',
      'List official source types to cite',
    ];
  }
  if (role === 'admin') {
    return [
      'Checklist for reviewing new enrollments',
      'Review SEO targets for SSC I past papers',
      'How to configure .env securely on Hostinger',
    ];
  }
  return [
    'Why should I choose BNA?',
    'Which programme fits me?',
    'How do I enroll at BNA?',
  ];
}

export function getRoleStarterCards(session) {
  const role = getNormalizedRole(session);
  if (role === 'teacher') {
    return [
      {
        title: 'MCQ Quiz Builder',
        prompt: 'Generate 4 conceptual AKUEB MCQs on quadratic equations with the single correct option marked.',
      },
      {
        title: 'Lesson Outline',
        prompt: 'Create a 45-minute SLO-aligned lesson plan for SSC II Physics (Electromagnetism).',
      },
      {
        title: 'CRQ Rubric',
        prompt: 'Draft a clear marking rubric for a 4-mark Paper II structured CRQ question.',
      },
      {
        title: 'Student Feedback',
        prompt: 'Write encouraging feedback phrases for students improving from 60% to 85%.',
      },
    ];
  }
  if (role === 'editor') {
    return [
      {
        title: 'SEO Blog Outline',
        prompt: 'Create an outline for an article targeting "SSC I Past Papers AKUEB" and "Grade 9 Past Papers".',
      },
      {
        title: 'Meta Tags Generator',
        prompt: 'Write 3 Google meta titles (under 60 chars) and descriptions (under 155 chars) for an AKUEB exam guide.',
      },
      {
        title: 'Readability Polish',
        prompt: 'Explain how to structure long AKUEB study guides with clear headings, callouts, and source links.',
      },
      {
        title: 'Editorial Checklist',
        prompt: 'Give me a pre-publish checklist for accuracy, citations, image alt text, and SEO.',
      },
    ];
  }
  if (role === 'admin') {
    return [
      {
        title: 'Enrollment Workflow',
        prompt: 'Outline a fast verification workflow before issuing a new BNA Student ID.',
      },
      {
        title: 'SEO Audit Focus',
        prompt: 'Which pages should prioritize AKUEB, AKUEB Past Papers, and Grade 9 keywords first?',
      },
      {
        title: 'DB Maintenance',
        prompt: 'Give me a monthly backup and hygiene checklist for the 29-table Hostinger MariaDB schema.',
      },
      {
        title: 'Secure Server Setup',
        prompt: 'Summarize which secrets belong in the server .env file and must never go in frontend code.',
      },
    ];
  }
  return [
    { title: 'Why BNA?', prompt: 'Why should I choose BNA?' },
    { title: 'Final Sprint 2027', prompt: 'What is Final Sprint and what is its fee?' },
    { title: 'Find my programme', prompt: 'Which programme should I choose?' },
    { title: 'Admissions', prompt: 'How do I enroll at BNA?' },
  ];
}

export function createMessageId(prefix = 'm') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

export function createNewSession(pageName = 'Home', publicMode = true) {
  const { siteSettings } = getSiteSettingsSync();
  const active = publicMode ? null : getActiveSession();
  const identity = formatSessionIdentity(active);
  const welcomeText =
    identity.role !== 'guest'
      ? `Hi${active?.name ? ` **${active.name}**` : ''}, I am **BNA AI** (signed in as **${identity.label}**). How can I assist with your AKUEB work today?`
      : publicMode ? 'Assalamu alaikum! Welcome to **BNA AI**. How can I help?\n\nAsk me which programme suits you, fees, or how to apply. You can chat in English, Urdu or Roman Urdu.' : siteSettings?.ai_welcome_message || 'Please sign in to your BNA portal for account-specific support.';

  return {
    id: `chat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: 'New Chat',
    pageName,
    updatedAt: new Date().toISOString(),
    messages: [
      {
        id: 'welcome',
        role: 'assistant',
        text: welcomeText,
      },
    ],
  };
}

export function loadChatSessions(pageName = 'Home', publicMode = true) {
  try {
    const raw = localStorage.getItem(publicMode ? PUBLIC_STORAGE_KEY : STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  const initial = [createNewSession(pageName, publicMode)];
  saveChatSessions(initial, publicMode);
  return initial;
}

export function saveChatSessions(sessions, publicMode = true) {
  try {
    localStorage.setItem(publicMode ? PUBLIC_STORAGE_KEY : STORAGE_KEY, JSON.stringify(sessions));
  } catch {
    // Ignore storage quota errors
  }
}

export function buildSessionTitle(firstUserText) {
  const clean = firstUserText.replace(/\s+/g, ' ').trim();
  if (!clean) return 'New Chat';
  return clean.length > 34 ? `${clean.slice(0, 34)}...` : clean;
}

export function getPageMeta(pathname = '/') {
  return (
    BNA_KNOWLEDGE_MAP.pages[pathname] || {
      name: pathname === '/bna-ai' ? 'BNA AI Studio' : pathname.replace('/', '') || 'Home',
      context: 'Brilliance Nexus Academy learning portal.',
    }
  );
}

function buildOfflineGuidance(session) {
  const identity = formatSessionIdentity(session);
  const roleNote =
    identity.role === 'guest'
      ? 'Currently browsing as **Guest** (sign in via /account for role- and ID-aware assistance).'
      : `Signed in as **${identity.label}** — once configured, BNA AI will automatically tailor answers to your ${identity.role} role.`;

  return [
    '### BNA AI Setup Needed',
    roleNote,
    'To turn on live AI replies safely, add your API key in the **server-side `.env` file** (never inside frontend code or browser settings):',
    '* Copy `.env.example` to `.env` in your project root.',
    '* Set `GROQ_API_KEY=your_key_here` (do **not** add a `VITE_` prefix).',
    '* Start the backend server with `npm start` (runs `node server/index.js`).',
  ].join('\n');
}

export async function requestBnaAiReply({ pathname = '/', messages = [] }) {
  const publicMode = isPublicAiPage(pathname);
  const session = publicMode ? null : getActiveSession();
  const { siteSettings } = getSiteSettingsSync();
  const livePageText =
    document.querySelector('main')?.innerText?.replace(/\s+/g, ' ').trim().slice(0, 1400) || '';
  const systemPrompt = publicMode ? undefined : buildSystemPrompt({
    pathname,
    livePageText,
    session,
    siteGuidance: siteSettings?.ai_system_guidance || '',
  });

  const headers = { 'Content-Type': 'application/json' };
  if (session?.token) {
    headers.Authorization = `Bearer ${session.token}`;
  }

  try {
    const res = await fetch('/api/bna-ai', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        pathname,
        systemPrompt,
        messages: (publicMode ? messages.filter((m) => m.role === 'user').slice(-16) : messages).map((m) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          content: m.text,
        })),
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok && data.reply) {
      return data.reply;
    }
    if (res.status === 503 || data.setupRequired) {
      return publicMode ? 'Please contact BNA at 0316 2527814 for current information.' : buildOfflineGuidance(session);
    }
    return `Unable to get an AI reply right now (${res.status}): ${data.error || 'Please try again shortly.'}`;
  } catch {
    return publicMode ? 'Please contact BNA at 0316 2527814 for current information.' : buildOfflineGuidance(session);
  }
}