const CANONICAL_HOST = 'bnaeducation.org';
const CANONICAL_ORIGIN = `https://${CANONICAL_HOST}`;

export const CLASS_META = {
  'class-9': { grade: 'SSC I', classNum: '9', ssc: 'SSC-I', titleLabel: 'Class 9', legacy: 'grade-9' },
  'class-10': { grade: 'SSC II', classNum: '10', ssc: 'SSC-II', titleLabel: 'Class 10', legacy: 'grade-10' },
  'class-11': { grade: 'HSSC I', classNum: '11', ssc: 'HSSC-I', titleLabel: 'Class 11', legacy: 'grade-11' },
  'class-12': { grade: 'HSSC II', classNum: '12', ssc: 'HSSC-II', titleLabel: 'Class 12', legacy: 'grade-12' },
};

const LEGACY_TO_CLASS = {
  'grade-9': 'class-9',
  'grade-10': 'class-10',
  'grade-11': 'class-11',
  'grade-12': 'class-12',
};

const GRADE_TO_CLASS_SLUG = {
  'SSC I': 'class-9',
  'SSC II': 'class-10',
  'HSSC I': 'class-11',
  'HSSC II': 'class-12',
};

const PRIVATE_SPA_ROUTES = new Set([
  '/account',
  '/account/student',
  '/account/teacher',
  '/account/admin',
  '/account/editorial',
  '/cart',
]);

export function escapeHtml(raw) {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function slugifySubject(subject) {
  return String(subject || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
}

function isLiveStatus(status) {
  const s = String(status || '').toLowerCase();
  return s === 'available' || s === 'ready' || s === 'published';
}

function normalizePublicFileHref(rawUrl, origin) {
  const val = String(rawUrl || '').trim();
  if (!val) return '';
  if (/^(blob:|data:|db:\/\/|javascript:)/i.test(val)) return '';
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(val)) return '';
  if (/^https?:\/\//i.test(val)) {
    const m = val.match(/https?:\/\/[^/]*hostingersite\.com(\/files\/.+)$/i);
    if (m) return `${origin}${m[1]}`;
    return val;
  }
  return `${origin}${val.startsWith('/') ? '' : '/'}${val}`;
}

function getYearRange(rows) {
  const years = (rows || [])
    .filter((r) => isLiveStatus(r?.status))
    .map((r) => Number(r?.year))
    .filter((y) => Number.isFinite(y) && y >= 2000 && y <= 2035);
  if (!years.length) return null;
  const min = Math.min(...years);
  const max = Math.max(...years);
  return { min, max, label: min === max ? String(min) : `${min}-${max}`, years: Array.from(new Set(years)).sort((a, b) => b - a) };
}

function buildNavFooterHtml() {
  return `
    <nav aria-label="Primary navigation">
      <a href="/">Home</a> |
      <a href="/akueb">AKU-EB Guide</a> |
      <a href="/past-papers">Past Papers</a> |
      <a href="/solved-past-papers">Solved Past Papers</a> |
      <a href="/blueprints">Blueprints</a> |
      <a href="/resources">Resources</a> |
      <a href="/courses">Courses</a> |
      <a href="/programs">Programs</a> |
      <a href="/blog">Blog</a> |
      <a href="/about">About</a> |
      <a href="/enrollment">Enrollment &amp; Contact</a> |
      <a href="/privacy">Privacy Policy</a> |
      <a href="/terms">Terms of Service</a> |
      <a href="/cookies">Cookie Policy</a>
    </nav>
    <p>Contact: <a href="mailto:bna.online.education@gmail.com">bna.online.education@gmail.com</a> · <a href="tel:+923162527814">+92 316 2527814</a> · <a href="https://www.youtube.com/@bna.education" rel="noopener noreferrer">YouTube</a></p>`;
}

function buildPaperListHtml(papers, origin, limit = 60) {
  const live = (papers || []).filter((p) => p && isLiveStatus(p.status));
  if (!live.length) {
    return '<p>No published examination PDFs are listed in this section yet.</p>';
  }
  const items = live.slice(0, limit).map((p) => {
    const classSlug = GRADE_TO_CLASS_SLUG[p.grade] || 'class-9';
    const meta = CLASS_META[classSlug] || CLASS_META['class-9'];
    const isModel = String(p.paper_category || p.paperCategory || '').toLowerCase() === 'model';
    const year = p.year || '';
    const subject = p.subject || 'Subject';
    const paperType = p.paper_type || p.paperType || 'Paper';
    const rawLabel = `${year ? `${year} ` : ''}AKUEB ${meta.titleLabel} ${subject} ${paperType} ${isModel ? 'Model ' : ''}PDF`;
    const honestyTag = isModel ? 'Model Paper (Unsolved)' : 'Unsolved Paper';
    const fileUrl = normalizePublicFileHref(p.file_url || p.fileUrl, origin);
    const audioUrl = normalizePublicFileHref(p.audio_url || p.audioUrl, origin);
    const linkPart = fileUrl
      ? `<a href="${escapeHtml(fileUrl)}">${escapeHtml(rawLabel)}</a>`
      : `<span>${escapeHtml(rawLabel)}</span>`;
    const audioPart = audioUrl
      ? ` — <a href="${escapeHtml(audioUrl)}">English Listening Audio (${escapeHtml(year || meta.titleLabel)})</a>`
      : '';
    return `<li>${linkPart} <small>(${escapeHtml(meta.ssc)} • ${escapeHtml(honestyTag)})</small>${audioPart}</li>`;
  });
  return `<ul>${items.join('')}</ul>`;
}

function buildYearNotesHtml(yearInfo) {
  if (!yearInfo || !yearInfo.years || !yearInfo.years.length) return '';
  const has2020 = yearInfo.years.includes(2020) || (yearInfo.min <= 2020 && yearInfo.max >= 2020);
  const has2021or22 =
    yearInfo.years.includes(2021) ||
    yearInfo.years.includes(2022) ||
    (yearInfo.min <= 2022 && yearInfo.max >= 2021);
  if (!has2020 && !has2021or22) {
    return `<p>Verified available years in this archive: <strong>${escapeHtml(yearInfo.label)}</strong>.</p>`;
  }
  const notes = [];
  if (has2020) {
    notes.push('2020 annual board examinations were cancelled due to COVID-19.');
  }
  if (has2021or22) {
    notes.push('2021–2022 examinations followed AKU-EB’s condensed single objective/modified format for affected subjects.');
  }
  return `<section><h2>Verified Year Coverage &amp; Exam Format Notes</h2><p>Available years in this archive: <strong>${escapeHtml(yearInfo.label)}</strong>. ${escapeHtml(notes.join(' '))}</p></section>`;
}

/**
 * Computes a single-hop 301 canonical redirect URL if the request uses:
 *  - www.bnaeducation.org or plain HTTP on bnaeducation.org
 *  - legacy /past-papers/grade-* or /model-papers/grade-* aliases
 *  - /blueprint or /model-papers aliases
 *  - trailing slash on non-root public routes
 */
export function resolveCanonicalRedirect(req) {
  if (!req || (req.method !== 'GET' && req.method !== 'HEAD')) return null;
  const rawPath = req.path || '/';
  if (
    rawPath.startsWith('/api/') ||
    rawPath.startsWith('/files/') ||
    /\.(css|js|mjs|map|png|jpg|jpeg|webp|svg|ico|woff2?|ttf|eot|xml|txt|json|pdf|mp3|wav|ogg|m4a|aac)$/i.test(rawPath)
  ) {
    return null;
  }

  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const hostname = rawHost.split(':')[0];
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
    .split(',')[0]
    .trim()
    .toLowerCase();

  let targetPath = rawPath;
  let needsRedirect = false;

  // Normalize trailing slash on non-root paths
  if (targetPath.length > 1 && targetPath.endsWith('/')) {
    targetPath = targetPath.replace(/\/+$/, '') || '/';
    needsRedirect = true;
  }

  // Legacy /past-papers/grade-X[/subject] -> /past-papers/class-X[/subject]
  const ppLegacy = targetPath.match(/^\/past-papers\/(grade-(?:9|10|11|12))(\/[a-z0-9-]+)?$/i);
  if (ppLegacy) {
    const mapped = LEGACY_TO_CLASS[ppLegacy[1].toLowerCase()];
    if (mapped) {
      targetPath = `/past-papers/${mapped}${ppLegacy[2] ? ppLegacy[2].toLowerCase() : ''}`;
      needsRedirect = true;
    }
  }

  // Legacy /model-papers/grade-X -> /model-papers/class-X
  const mpLegacy = targetPath.match(/^\/model-papers\/(grade-(?:9|10|11|12))$/i);
  if (mpLegacy) {
    const mapped = LEGACY_TO_CLASS[mpLegacy[1].toLowerCase()];
    if (mapped) {
      targetPath = `/model-papers/${mapped}`;
      needsRedirect = true;
    }
  }

  if (targetPath.toLowerCase() === '/blueprint') {
    targetPath = '/blueprints';
    needsRedirect = true;
  } else if (targetPath.toLowerCase() === '/model-papers') {
    targetPath = '/past-papers';
    needsRedirect = true;
  }

  const isWwwProd = hostname === `www.${CANONICAL_HOST}`;
  const isHttpProd = hostname === CANONICAL_HOST && proto === 'http';
  if (isWwwProd || isHttpProd) {
    needsRedirect = true;
  }

  if (!needsRedirect) return null;

  const qIdx = (req.originalUrl || '').indexOf('?');
  const search = qIdx >= 0 ? req.originalUrl.slice(qIdx) : '';

  if (isWwwProd || isHttpProd || hostname === CANONICAL_HOST) {
    return `${CANONICAL_ORIGIN}${targetPath}${search}`;
  }
  return `${targetPath}${search}`;
}

export function extractSubjectRoutes(pastPapers = []) {
  const seen = new Map();
  for (const p of pastPapers || []) {
    if (!p || !isLiveStatus(p.status)) continue;
    const isModel = String(p.paper_category || '').toLowerCase() === 'model';
    if (isModel) continue;
    const classSlug = GRADE_TO_CLASS_SLUG[p.grade];
    const subjSlug = slugifySubject(p.subject);
    if (!classSlug || !subjSlug) continue;
    const routePath = `/past-papers/${classSlug}/${subjSlug}`;
    const prev = seen.get(routePath);
    const ts = p.updated_at ? new Date(p.updated_at) : null;
    if (!prev || (ts && !Number.isNaN(ts.getTime()) && (!prev.updatedAt || ts > prev.updatedAt))) {
      seen.set(routePath, {
        path: routePath,
        classSlug,
        subject: p.subject,
        subjectSlug: subjSlug,
        updatedAt: ts && !Number.isNaN(ts.getTime()) ? ts : null,
      });
    }
  }
  return Array.from(seen.values());
}

function injectHeadAndRoot(templateHtml, { title, description, keywords, robots, canonicalUrl, ogImage, ogType, jsonLd, bodyHtml }) {
  let html = templateHtml;
  const fullImage = ogImage && /^https?:\/\//i.test(ogImage)
    ? ogImage
    : `${CANONICAL_ORIGIN}${ogImage || '/assets/optimized/hero.webp'}`;

  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`);
  html = html.replace(
    /<meta\s+name="description"\s+content="[\s\S]*?"\s*\/?>/i,
    `<meta name="description" content="${escapeHtml(description)}" />`
  );
  if (keywords) {
    html = html.replace(
      /<meta\s+name="keywords"\s+content="[\s\S]*?"\s*\/?>/i,
      `<meta name="keywords" content="${escapeHtml(keywords)}" />`
    );
  }
  html = html.replace(
    /<meta\s+name="robots"\s+content="[\s\S]*?"\s*\/?>/i,
    `<meta name="robots" content="${escapeHtml(robots || 'index, follow')}" />`
  );

  // Replace OpenGraph / Twitter fields
  html = html.replace(
    /<meta\s+property="og:type"\s+content="[\s\S]*?"\s*\/?>/i,
    `<meta property="og:type" content="${escapeHtml(ogType || 'website')}" />`
  );
  html = html.replace(
    /<meta\s+property="og:title"\s+content="[\s\S]*?"\s*\/?>/i,
    `<meta property="og:title" content="${escapeHtml(title)}" />`
  );
  html = html.replace(
    /<meta\s+property="og:description"\s+content="[\s\S]*?"\s*\/?>/i,
    `<meta property="og:description" content="${escapeHtml(description)}" />`
  );
  html = html.replace(
    /<meta\s+property="og:image"\s+content="[\s\S]*?"\s*\/?>/i,
    `<meta property="og:image" content="${escapeHtml(fullImage)}" />`
  );
  html = html.replace(
    /<meta\s+name="twitter:title"\s+content="[\s\S]*?"\s*\/?>/i,
    `<meta name="twitter:title" content="${escapeHtml(title)}" />`
  );
  html = html.replace(
    /<meta\s+name="twitter:description"\s+content="[\s\S]*?"\s*\/?>/i,
    `<meta name="twitter:description" content="${escapeHtml(description)}" />`
  );
  html = html.replace(
    /<meta\s+name="twitter:image"\s+content="[\s\S]*?"\s*\/?>/i,
    `<meta name="twitter:image" content="${escapeHtml(fullImage)}" />`
  );

  // Tiny critical inline stylesheet so reloads paint immediately with BNA theme colors
  // and clean typography (zero raw unstyled HTML flash) while keeping all SEO text & links
  // visible and crawlable for search engines without JavaScript.
  const criticalSsrCss = `<style id="bna-ssr-critical">
html,body{margin:0;background:#faf9f6;color:#0f172a;font-family:"Poppins",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}
body{padding-top:86px}
@media(max-width:768px){body{padding-top:74px}}
html.dark-theme,html[data-theme="dark"],html.dark-theme body,html[data-theme="dark"] body{background:#161614;color:#f5f2e8}
.bna-ssr-shell{max-width:1040px;margin:0 auto;padding:72px 24px 64px;box-sizing:border-box}
.bna-ssr-shell h1{font-family:"Alice",Georgia,serif;font-size:clamp(1.85rem,4vw,2.75rem);line-height:1.18;margin:0 0 14px;color:#071e46;text-align:center}
html.dark-theme .bna-ssr-shell h1,html[data-theme="dark"] .bna-ssr-shell h1{color:#f5f0df}
.bna-ssr-shell h2{font-family:"Alice",Georgia,serif;font-size:1.3rem;margin:28px 0 12px;color:#0f172a}
html.dark-theme .bna-ssr-shell h2,html[data-theme="dark"] .bna-ssr-shell h2{color:#f0d27a}
.bna-ssr-shell p{max-width:720px;margin:0 auto 18px;font-size:0.96rem;line-height:1.68;color:#475569;text-align:center}
html.dark-theme .bna-ssr-shell p,html[data-theme="dark"] .bna-ssr-shell p{color:#c9c3b2}
.bna-ssr-shell section{margin:28px auto 0;padding:20px 22px;border-radius:16px;background:rgba(255,255,255,0.82);border:1px solid rgba(15,23,42,0.08)}
html.dark-theme .bna-ssr-shell section,html[data-theme="dark"] .bna-ssr-shell section{background:rgba(30,29,25,0.82);border-color:rgba(240,210,122,0.16)}
.bna-ssr-shell ul{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px}
.bna-ssr-shell li{padding:10px 14px;border-radius:10px;background:#ffffff;border:1px solid rgba(15,23,42,0.08);font-size:0.88rem;line-height:1.45}
html.dark-theme .bna-ssr-shell li,html[data-theme="dark"] .bna-ssr-shell li{background:#1f1e1a;border-color:rgba(240,210,122,0.14)}
.bna-ssr-shell a{color:#0f5fd7;text-decoration:none;font-weight:500}
html.dark-theme .bna-ssr-shell a,html[data-theme="dark"] .bna-ssr-shell a{color:#f0d27a}
.bna-ssr-shell a:hover{text-decoration:underline}
.bna-ssr-shell small{color:#64748b;font-size:0.78rem}
html.dark-theme .bna-ssr-shell small,html[data-theme="dark"] .bna-ssr-shell small{color:#9ca3af}
.bna-ssr-shell nav{margin-top:32px;padding-top:18px;border-top:1px solid rgba(15,23,42,0.08);display:flex;flex-wrap:wrap;justify-content:center;gap:10px 16px;font-size:0.84rem;color:#94a3b8}
html.dark-theme .bna-ssr-shell nav,html[data-theme="dark"] .bna-ssr-shell nav{border-top-color:rgba(240,210,122,0.14)}
.bna-ssr-shell code{font-family:monospace;padding:2px 6px;border-radius:4px;background:rgba(15,23,42,0.06)}
</style>`;

  const extraHead = [criticalSsrCss];
  if (canonicalUrl) {
    extraHead.push(`<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`);
    extraHead.push(`<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`);
  }
  if (jsonLd) {
    const safeJson = JSON.stringify(jsonLd).replace(/</g, '\\u003c');
    extraHead.push(`<script type="application/ld+json" id="bna-route-ld-json">${safeJson}</script>`);
  }
  html = html.replace('</head>', `    ${extraHead.join('\n    ')}\n  </head>`);

  // Inject crawlable semantic HTML inside <div id="root"> so crawlers without JS see real H1, text, and anchor links.
  // React 19 replaces it on mount with the matching interactive UI.
  html = html.replace(
    /<div id="root"><\/div>/i,
    `<div id="root"><div class="bna-ssr-shell">${bodyHtml}</div></div>`
  );

  return html;
}

export function renderSeoPage({
  templateHtml,
  pathname,
  baseUrl = CANONICAL_ORIGIN,
  pastPapers = [],
  resources = [],
  blueprints = [],
  blogPosts = [],
}) {
  const origin = String(baseUrl || CANONICAL_ORIGIN).replace(/\/+$/, '');
  const cleanPath = String(pathname || '/').replace(/\/+$/, '') || '/';
  const livePapers = (pastPapers || []).filter((p) => p && isLiveStatus(p.status));
  const liveBlueprints = (blueprints || []).filter((b) => b && isLiveStatus(b.status));
  const liveResources = (resources || []).filter((r) => r && isLiveStatus(r.status));
  const livePosts = (blogPosts || []).filter((p) => p && String(p.status || '').toLowerCase() === 'published');
  const yearAll = getYearRange(livePapers.filter((p) => String(p.paper_category || '').toLowerCase() !== 'model'));
  const subjectRoutes = extractSubjectRoutes(livePapers);

  const buildResult = (status, meta) => ({
    status,
    html: injectHeadAndRoot(templateHtml, meta),
  });

  // Private/auth routes: 200 with noindex
  if (PRIVATE_SPA_ROUTES.has(cleanPath)) {
    return buildResult(200, {
      title: 'Portal Access | Brilliance Nexus Academy',
      description: 'Brilliance Nexus Academy account and portal access.',
      robots: 'noindex, nofollow',
      canonicalUrl: `${origin}${cleanPath}`,
      bodyHtml: `<main><h1>Brilliance Nexus Academy Portal</h1><p>Sign in to access your authorized workspace.</p>${buildNavFooterHtml()}</main>`,
    });
  }

  // Home
  if (cleanPath === '/') {
    const gradeLinks = Object.entries(CLASS_META)
      .map(([slug, m]) => `<li><a href="/past-papers/${slug}">AKUEB ${m.titleLabel} Past Papers (${m.ssc})</a></li>`)
      .join('');
    return buildResult(200, {
      title: 'Brilliance Nexus Academy — AKUEB Past Papers & Resources',
      description:
        'Prepare smarter with free AKUEB (AKU-EB) past papers for Classes 9-12 (SSC-I to HSSC-II), topical solved blueprints, study notes, and online classes.',
      keywords:
        'AKUEB, AKU-EB, AKUEB Past Papers, Class 9 Past Papers AKUEB, SSC-I Past Papers, AKUEB Blueprints, Brilliance Nexus Academy',
      canonicalUrl: `${origin}/`,
      ogImage: '/assets/optimized/hero.webp',
      bodyHtml: `<main><h1>Brilliance Nexus Academy — AKU-EB Past Papers &amp; Learning System</h1><p>Access free AKUEB (AKU-EB) past papers for Classes 9, 10, 11, and 12 (SSC-I, SSC-II, HSSC-I, HSSC-II), topical solved exam blueprints, structured revision notes, and academic programs.</p><section><h2>Explore AKU-EB Past Papers by Class</h2><ul>${gradeLinks}</ul></section><section><h2>Study Hubs</h2><ul><li><a href="/akueb">AKU-EB (AKUEB) Study Resources for Classes 9-12</a></li><li><a href="/solved-past-papers">Solved AKU-EB Past Papers &amp; Worked Solutions</a></li><li><a href="/blueprints">AKUEB Blueprints — Topical Solved Past Papers</a></li><li><a href="/resources">AKUEB Study Notes &amp; Formula Sheets</a></li></ul></section><section><h2>About, Contact &amp; Legal</h2><ul><li><a href="/about">About Brilliance Nexus Academy</a></li><li><a href="/enrollment">Admissions &amp; Contact Form</a></li><li><a href="mailto:bna.online.education@gmail.com">Email: bna.online.education@gmail.com</a></li><li><a href="tel:+923162527814">Phone / WhatsApp: +92 316 2527814</a></li><li><a href="/privacy">Privacy Policy</a></li><li><a href="/terms">Terms of Service</a></li><li><a href="/cookies">Cookie Policy</a></li></ul></section>${buildNavFooterHtml()}</main>`,
    });
  }

  // /akueb informational hub
  if (cleanPath === '/akueb') {
    const gradeLinks = Object.entries(CLASS_META)
      .map(([slug, m]) => `<li><a href="/past-papers/${slug}">AKUEB ${m.titleLabel} (${m.ssc}) Past Papers</a> — <a href="/model-papers/${slug}">${m.titleLabel} Model Papers</a></li>`)
      .join('');
    return buildResult(200, {
      title: 'AKUEB (AKU-EB) Study Resources for Classes 9-12',
      description:
        'Complete guide to AKUEB (AKU-EB) exams for Classes 9-12 (SSC-I to HSSC-II): Paper I MCQs, Paper II CRQs/ERQs, English listening audio, past papers, solved blueprints, and study notes.',
      keywords:
        'AKUEB, AKU-EB, AKUEB study resources, AKUEB past papers, SSC-I, SSC-II, HSSC-I, HSSC-II, AKUEB syllabus preparation',
      canonicalUrl: `${origin}/akueb`,
      ogImage: '/assets/optimized/topical.webp',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'AKU-EB Study Resources for Classes 9-12',
        description: 'Structured guide to AKUEB (AKU-EB) past papers, solved blueprints, study notes, and exam format for Classes 9 to 12.',
        url: `${origin}/akueb`,
        provider: { '@type': 'EducationalOrganization', name: 'Brilliance Nexus Academy' },
      },
      bodyHtml: `<main><h1>AKU-EB Study Resources for Classes 9-12</h1><p>Explore structured AKUEB (Aga Khan University Examination Board / AKU-EB) examination resources for Classes 9, 10, 11, and 12 (SSC-I, SSC-II, HSSC-I, and HSSC-II). Understand Paper I (MCQs), Paper II (CRQs &amp; ERQs), and English listening assessments.</p><section><h2>Class-Wise AKUEB Past Papers &amp; Model Papers</h2><ul>${gradeLinks}</ul></section><section><h2>Solutions, Blueprints &amp; Revision Guides</h2><ul><li><a href="/solved-past-papers">Solved AKU-EB Past Papers</a></li><li><a href="/blueprints">AKUEB Blueprints — Topical Solved Past Papers</a></li><li><a href="/resources">Study Notes &amp; Formula Sheets</a></li><li><a href="/blog">Exam Strategy Blog</a></li></ul></section>${buildYearNotesHtml(yearAll)}${buildNavFooterHtml()}</main>`,
    });
  }

  // /past-papers archive hub
  if (cleanPath === '/past-papers') {
    const titleRange = yearAll ? ` ${yearAll.label}` : '';
    const gradeCards = Object.entries(CLASS_META)
      .map(
        ([slug, m]) =>
          `<li><a href="/past-papers/${slug}">AKU-EB ${m.titleLabel} (${m.ssc}) Past Papers</a> | <a href="/model-papers/${slug}">${m.titleLabel} Model Papers</a></li>`
      )
      .join('');
    const subjectLinks = subjectRoutes
      .map((sr) => {
        const m = CLASS_META[sr.classSlug];
        return `<li><a href="${escapeHtml(sr.path)}">AKUEB ${escapeHtml(m.titleLabel)} ${escapeHtml(sr.subject)} Past Papers</a></li>`;
      })
      .join('');
    return buildResult(200, {
      title: `AKUEB Past Papers${titleRange} | Classes 9-12 | BNA`,
      description:
        'Download free AKUEB (AKU-EB) yearly past papers and model papers for Classes 9, 10, 11, and 12 (SSC-I to HSSC-II). Browse by class, subject, year, Paper I MCQs, Paper II CRQs/ERQs, and listening audio.',
      keywords:
        'AKUEB Past Papers, AKU-EB Past Papers, Class 9 Past Papers, SSC-I Past Papers, SSC-II Past Papers, HSSC-I Past Papers, HSSC-II Past Papers, AKUEB Model Papers',
      canonicalUrl: `${origin}/past-papers`,
      ogImage: '/assets/optimized/topical.webp',
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'CollectionPage',
            name: 'AKU-EB Past Papers for Classes 9-12',
            url: `${origin}/past-papers`,
            educationalLevel: ['Class 9 (SSC-I)', 'Class 10 (SSC-II)', 'Class 11 (HSSC-I)', 'Class 12 (HSSC-II)'],
            provider: { '@type': 'EducationalOrganization', name: 'Brilliance Nexus Academy' },
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
              { '@type': 'ListItem', position: 2, name: 'Past Papers', item: `${origin}/past-papers` },
            ],
          },
        ],
      },
      bodyHtml: `<main><h1>AKU-EB Past Papers for Classes 9-12</h1><p>Browse free AKUEB (AKU-EB) unsolved yearly past papers and model papers organized by class, subject, year, and Paper I / Paper II format. Looking for worked solutions? Visit <a href="/solved-past-papers">Solved AKU-EB Past Papers</a> or <a href="/blueprints">Exam Blueprints</a>.</p><section><h2>Browse by Class</h2><ul>${gradeCards}</ul></section>${subjectLinks ? `<section><h2>Browse by Class &amp; Subject</h2><ul>${subjectLinks}</ul></section>` : ''}${buildYearNotesHtml(yearAll)}${buildNavFooterHtml()}</main>`,
    });
  }

  // /past-papers/class-9..12 or /model-papers/class-9..12
  const gradeMatch = cleanPath.match(/^\/(past-papers|model-papers)\/(class-(?:9|10|11|12))$/);
  if (gradeMatch) {
    const isModel = gradeMatch[1] === 'model-papers';
    const classSlug = gradeMatch[2];
    const meta = CLASS_META[classSlug];
    const filtered = livePapers.filter((p) => {
      const cat = String(p.paper_category || '').toLowerCase() === 'model' ? 'model' : 'yearly';
      return p.grade === meta.grade && cat === (isModel ? 'model' : 'yearly');
    });
    const yearInfo = getYearRange(filtered);
    const subjList = Array.from(new Set(filtered.map((p) => p.subject).filter(Boolean))).sort();
    const subjLinks = !isModel && subjList.length
      ? `<section><h2>Subjects for ${escapeHtml(meta.titleLabel)} (${escapeHtml(meta.ssc)})</h2><ul>${subjList
          .map(
            (s) =>
              `<li><a href="/past-papers/${classSlug}/${slugifySubject(s)}">AKUEB ${escapeHtml(meta.titleLabel)} ${escapeHtml(s)} Past Papers</a></li>`
          )
          .join('')}</ul></section>`
      : '';
    const title = isModel
      ? `AKUEB ${meta.titleLabel} Model Papers (${meta.ssc}) | BNA`
      : `AKUEB ${meta.titleLabel} Past Papers (${meta.ssc}) | BNA`;
    const h1 = isModel
      ? `AKU-EB ${meta.titleLabel} Model Papers (${meta.ssc})`
      : `AKU-EB ${meta.titleLabel} Past Papers (${meta.ssc})`;
    return buildResult(200, {
      title,
      description: `Free AKUEB (AKU-EB) ${meta.titleLabel} (${meta.ssc}) ${isModel ? 'official-pattern model papers' : 'yearly past papers'} organized by subject, year, Paper I MCQs, Paper II CRQs/ERQs, and English listening audio.`,
      keywords: `AKUEB ${meta.titleLabel} ${isModel ? 'Model Papers' : 'Past Papers'}, ${meta.ssc} ${isModel ? 'Model Papers' : 'Past Papers'}, AKU-EB ${meta.titleLabel}`,
      canonicalUrl: `${origin}${cleanPath}`,
      ogImage: '/assets/optimized/topical.webp',
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'CollectionPage',
            name: h1,
            url: `${origin}${cleanPath}`,
            educationalLevel: `${meta.titleLabel} (${meta.ssc})`,
            provider: { '@type': 'EducationalOrganization', name: 'Brilliance Nexus Academy' },
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
              { '@type': 'ListItem', position: 2, name: 'Past Papers', item: `${origin}/past-papers` },
              { '@type': 'ListItem', position: 3, name: `${meta.titleLabel} (${meta.ssc})`, item: `${origin}${cleanPath}` },
            ],
          },
        ],
      },
      bodyHtml: `<main><h1>${escapeHtml(h1)}</h1><p>Explore ${filtered.length} published ${escapeHtml(meta.titleLabel)} (${escapeHtml(meta.ssc)}) ${isModel ? 'model papers' : 'unsolved yearly past papers'}. Filter by subject, year, Paper I (MCQs) or Paper II (CRQs &amp; ERQs). For worked topical solutions, visit <a href="/blueprints">AKUEB Blueprints</a>.</p>${subjLinks}${buildYearNotesHtml(yearInfo)}<section><h2>Available PDFs</h2>${buildPaperListHtml(filtered, origin, 80)}</section>${buildNavFooterHtml()}</main>`,
    });
  }

  // /past-papers/class-9..12/:subjectSlug
  const subjectMatch = cleanPath.match(/^\/past-papers\/(class-(?:9|10|11|12))\/([a-z0-9-]+)$/);
  if (subjectMatch) {
    const classSlug = subjectMatch[1];
    const subjSlug = subjectMatch[2];
    const meta = CLASS_META[classSlug];
    const matchedPapers = livePapers.filter((p) => {
      const cat = String(p.paper_category || '').toLowerCase() === 'model' ? 'model' : 'yearly';
      return cat === 'yearly' && p.grade === meta.grade && slugifySubject(p.subject) === subjSlug;
    });
    if (!matchedPapers.length) {
      return buildResult(404, {
        title: 'Subject Past Papers Not Found | Brilliance Nexus Academy',
        description: 'This subject archive route could not be found in the published AKUEB past papers library.',
        robots: 'noindex, follow',
        canonicalUrl: `${origin}/past-papers/${classSlug}`,
        bodyHtml: `<main><h1>Subject archive not found</h1><p>No published past papers were found for this subject path. Browse all available <a href="/past-papers/${classSlug}">${escapeHtml(meta.titleLabel)} (${escapeHtml(meta.ssc)}) Past Papers</a> or return to the <a href="/past-papers">Past Papers Hub</a>.</p>${buildNavFooterHtml()}</main>`,
      });
    }
    const subjectLabel = matchedPapers[0].subject;
    const yearInfo = getYearRange(matchedPapers);
    const siblingSubjects = subjectRoutes
      .filter((sr) => sr.classSlug === classSlug && sr.subjectSlug !== subjSlug)
      .map((sr) => `<li><a href="${escapeHtml(sr.path)}">AKUEB ${escapeHtml(meta.titleLabel)} ${escapeHtml(sr.subject)} Past Papers</a></li>`)
      .join('');
    return buildResult(200, {
      title: `AKUEB ${meta.titleLabel} ${subjectLabel} Past Papers | BNA`,
      description: `Download free AKUEB (AKU-EB) ${meta.titleLabel} (${meta.ssc}) ${subjectLabel} past papers organized by year, Paper I (MCQs), and Paper II (CRQs & ERQs).`,
      keywords: `AKUEB ${meta.titleLabel} ${subjectLabel} Past Papers, ${meta.ssc} ${subjectLabel} Past Papers, AKU-EB ${subjectLabel}`,
      canonicalUrl: `${origin}${cleanPath}`,
      ogImage: '/assets/optimized/topical.webp',
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'CollectionPage',
            name: `${meta.titleLabel} ${subjectLabel} Past Papers - AKU-EB`,
            url: `${origin}${cleanPath}`,
            about: subjectLabel,
            educationalLevel: `${meta.titleLabel} (${meta.ssc})`,
            provider: { '@type': 'EducationalOrganization', name: 'Brilliance Nexus Academy' },
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
              { '@type': 'ListItem', position: 2, name: 'Past Papers', item: `${origin}/past-papers` },
              { '@type': 'ListItem', position: 3, name: `${meta.titleLabel} (${meta.ssc})`, item: `${origin}/past-papers/${classSlug}` },
              { '@type': 'ListItem', position: 4, name: subjectLabel, item: `${origin}${cleanPath}` },
            ],
          },
        ],
      },
      bodyHtml: `<main><h1>${escapeHtml(meta.titleLabel)} ${escapeHtml(subjectLabel)} Past Papers - AKU-EB</h1><p>Verified ${escapeHtml(meta.ssc)} (${escapeHtml(meta.titleLabel)}) ${escapeHtml(subjectLabel)} unsolved yearly past papers from Brilliance Nexus Academy. Looking for topical solved answers? Browse <a href="/blueprints">AKUEB Blueprints</a> or <a href="/solved-past-papers">Solved Past Papers</a>.</p>${buildYearNotesHtml(yearInfo)}<section><h2>Available ${escapeHtml(subjectLabel)} PDFs</h2>${buildPaperListHtml(matchedPapers, origin, 80)}</section>${siblingSubjects ? `<section><h2>Other ${escapeHtml(meta.titleLabel)} Subjects</h2><ul>${siblingSubjects}</ul></section>` : ''}${buildNavFooterHtml()}</main>`,
    });
  }

  // /solved-past-papers
  if (cleanPath === '/solved-past-papers') {
    const bpItems = liveBlueprints.slice(0, 40).map((b) => {
      const priceLabel = Number(b.price) > 0 ? `Premium • PKR ${Number(b.price).toLocaleString()}` : 'Free';
      const preview = normalizePublicFileHref(b.preview_url, origin);
      const previewLink = preview ? ` — <a href="${escapeHtml(preview)}">View Sample Preview PDF</a>` : '';
      return `<li><strong>${escapeHtml(b.title)}</strong> (${escapeHtml(b.grade || '')} ${escapeHtml(b.subject || '')} • ${escapeHtml(priceLabel)})${previewLink}</li>`;
    });
    return buildResult(200, {
      title: 'Solved AKUEB Past Papers | Step-by-Step Solutions | BNA',
      description:
        'Explore teacher-reviewed solved AKUEB (AKU-EB) topical past papers, worked Paper I & II solutions, and sample blueprints for Classes 9-12 with clear Free vs Premium labels.',
      keywords: 'Solved AKUEB Past Papers, AKU-EB Solved Past Papers, AKUEB Worked Solutions, Topical Solved Papers',
      canonicalUrl: `${origin}/solved-past-papers`,
      ogImage: '/assets/optimized/blueprint.webp',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'Solved AKU-EB Past Papers',
        url: `${origin}/solved-past-papers`,
        provider: { '@type': 'EducationalOrganization', name: 'Brilliance Nexus Academy' },
      },
      bodyHtml: `<main><h1>Solved AKU-EB Past Papers</h1><p>This page lists only genuine worked solutions and topical solved Blueprints from Brilliance Nexus Academy — never unsolved papers. For free original exam papers, visit the <a href="/past-papers">Unsolved Past Papers Archive</a>.</p><section><h2>Available Topical Solved Blueprints &amp; Samples</h2>${bpItems.length ? `<ul>${bpItems.join('')}</ul>` : '<p>Sample solved blueprints are published regularly. Browse <a href="/blueprints">Exam Blueprints</a> for the latest editions.</p>'}</section>${buildNavFooterHtml()}</main>`,
    });
  }

  // /blueprints
  if (cleanPath === '/blueprints') {
    const bpItems = liveBlueprints.slice(0, 40).map((b) => {
      const priceLabel = Number(b.price) > 0 ? `PKR ${Number(b.price).toLocaleString()}` : 'Free';
      const preview = normalizePublicFileHref(b.preview_url, origin);
      const previewLink = preview ? ` — <a href="${escapeHtml(preview)}">Sample Preview PDF</a>` : '';
      return `<li><strong>${escapeHtml(b.title)}</strong> (${escapeHtml(b.grade || '')} ${escapeHtml(b.subject || '')} • ${escapeHtml(priceLabel)})${previewLink}</li>`;
    });
    return buildResult(200, {
      title: 'AKUEB Blueprints - Topical Solved Past Papers | BNA',
      description:
        'Master SLO-based exams with BNA AKUEB Exam Blueprints and topical solved past papers for Classes 9, 10, 11, and 12 (SSC-I to HSSC-II).',
      keywords: 'AKUEB Blueprints, AKUEB Topical Solved Past Papers, Class 9 AKUEB Solved Papers, HSSC Blueprint',
      canonicalUrl: `${origin}/blueprints`,
      ogImage: '/assets/optimized/blueprint.webp',
      bodyHtml: `<main><h1>AKU-EB Topical Solved Past Papers &amp; Blueprints</h1><p>Chapter-wise and SLO-organized topical solved past papers designed for structured AKUEB preparation across Classes 9-12.</p>${bpItems.length ? `<ul>${bpItems.join('')}</ul>` : ''}<p><a href="/solved-past-papers">Solved AKU-EB Past Papers</a> | <a href="/past-papers">Free Yearly Past Papers</a></p>${buildNavFooterHtml()}</main>`,
    });
  }

  // /resources
  if (cleanPath === '/resources') {
    const resItems = liveResources.slice(0, 40).map((r) => {
      const preview = normalizePublicFileHref(r.preview_url, origin);
      const previewLink = preview ? ` — <a href="${escapeHtml(preview)}">Preview PDF</a>` : '';
      return `<li><strong>${escapeHtml(r.title)}</strong> (${escapeHtml(r.grade || '')} ${escapeHtml(r.subject || '')})${previewLink}</li>`;
    });
    return buildResult(200, {
      title: 'AKUEB Study Notes, Formula Sheets & Resources | BNA',
      description:
        'Explore structured AKUEB study notes, formula sheets, topical worksheets, and exam revision packs for Classes 9-12 (SSC-I to HSSC-II).',
      keywords: 'AKUEB Notes, AKUEB Study Resources, AKUEB Formula Sheets, Class 9 AKUEB Notes',
      canonicalUrl: `${origin}/resources`,
      ogImage: '/assets/optimized/notes.webp',
      bodyHtml: `<main><h1>AKU-EB Study Notes, Formula Sheets &amp; Resources</h1><p>Subject-wise revision notes, formula sheets, and exam preparation packs aligned to AKU-EB Student Learning Outcomes.</p>${resItems.length ? `<ul>${resItems.join('')}</ul>` : ''}${buildNavFooterHtml()}</main>`,
    });
  }

  // /blog
  if (cleanPath === '/blog') {
    const postLinks = livePosts
      .slice(0, 40)
      .map((p) => `<li><a href="/blog/${escapeHtml(p.slug)}">${escapeHtml(p.title)}</a></li>`)
      .join('');
    return buildResult(200, {
      title: 'AKUEB Blog, Exam Strategies & Study Guides | BNA',
      description: 'Read expert AKUEB exam strategies, Paper I MCQ & Paper II CRQ/ERQ guides, and study tips from Brilliance Nexus Academy.',
      keywords: 'AKUEB Blog, AKUEB Exam Tips, Study Guide, AKUEB SLO Preparation',
      canonicalUrl: `${origin}/blog`,
      ogImage: '/assets/optimized/blueprint.webp',
      bodyHtml: `<main><h1>Brilliance Nexus Academy Blog &amp; AKU-EB Study Guides</h1><p>Exam preparation guides, listening strategies, and study articles from BNA Editorial.</p>${postLinks ? `<ul>${postLinks}</ul>` : ''}${buildNavFooterHtml()}</main>`,
    });
  }

  // /blog/:slug
  const blogMatch = cleanPath.match(/^\/blog\/([a-z0-9-]+)$/i);
  if (blogMatch) {
    const slug = blogMatch[1];
    const post = livePosts.find((p) => String(p.slug || '').toLowerCase() === slug.toLowerCase());
    if (!post && !['post-akueb-paper1-paper2-guide', 'post-english-listening-practice', 'post-hardcopy-notes-workflow'].includes(slug)) {
      return buildResult(404, {
        title: 'Article Not Found | Brilliance Nexus Academy',
        description: 'The requested blog article could not be found.',
        robots: 'noindex, follow',
        canonicalUrl: `${origin}/blog`,
        bodyHtml: `<main><h1>Article not found</h1><p>This blog post may have been moved or removed. Browse all articles on the <a href="/blog">BNA Blog</a>.</p>${buildNavFooterHtml()}</main>`,
      });
    }
    const postTitle = post?.title || 'AKUEB Study Guide | Brilliance Nexus Academy';
    const postExcerpt = post?.excerpt || 'Structured AKUEB exam strategy and preparation guide from Brilliance Nexus Academy.';
    return buildResult(200, {
      title: `${postTitle} | BNA`,
      description: postExcerpt,
      ogType: 'article',
      canonicalUrl: `${origin}/blog/${slug}`,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        headline: postTitle,
        description: postExcerpt,
        url: `${origin}/blog/${slug}`,
        publisher: { '@type': 'EducationalOrganization', name: 'Brilliance Nexus Academy' },
      },
      bodyHtml: `<main><article><h1>${escapeHtml(postTitle)}</h1><p>${escapeHtml(postExcerpt)}</p><p><a href="/blog">Back to all BNA Blog guides</a></p></article>${buildNavFooterHtml()}</main>`,
    });
  }

  // Other static public routes
  const STATIC_PUBLIC = {
    '/courses': {
      title: 'AKUEB Online Courses & Subject Classes | BNA',
      h1: 'AKU-EB Online Courses & Subject Classes',
      desc: 'Join structured AKUEB online courses and subject classes for Classes 9-12 (SSC-I to HSSC-II) with live guidance, quizzes, and topical lectures.',
    },
    '/programs': {
      title: 'AKUEB Academic Programs (SSC, HSSC, ECAT, MDCAT) | BNA',
      h1: 'Academic Programs at Brilliance Nexus Academy',
      desc: 'Compare BNA academic programs for AKUEB SSC-I/II, HSSC-I/II Science & Pre-Engineering, plus ECAT and MDCAT test preparation.',
    },
    '/about': {
      title: 'About Brilliance Nexus Academy — AKUEB Specialists',
      h1: 'About Brilliance Nexus Academy',
      desc: 'Learn about Brilliance Nexus Academy’s mission, faculty, and commitment to clear SLO-focused AKUEB exam preparation across Pakistan.',
    },
    '/enrollment': {
      title: 'Student Enrollment — Join Brilliance Nexus Academy',
      h1: 'Student Enrollment Application',
      desc: 'Apply for admission to Brilliance Nexus Academy’s AKUEB Classes 9-12 programs and receive your verified student portal ID.',
    },
    '/bna-ai': {
      title: 'BNA AI Study Assistant | Brilliance Nexus Academy',
      h1: 'BNA AI Study Assistant',
      desc: 'Ask AKUEB study questions, clarify syllabus concepts, and explore BNA past papers and blueprints.',
    },
    '/privacy': {
      title: 'Privacy Policy | Brilliance Nexus Academy',
      h1: 'Privacy Policy',
      desc: 'How Brilliance Nexus Academy handles student, applicant, and visitor data.',
    },
    '/terms': {
      title: 'Terms of Service | Brilliance Nexus Academy',
      h1: 'Terms of Service',
      desc: 'Terms governing use of Brilliance Nexus Academy services and resources.',
    },
    '/cookies': {
      title: 'Cookie Policy | Brilliance Nexus Academy',
      h1: 'Cookie Policy',
      desc: 'How Brilliance Nexus Academy uses essential cookies and local preferences.',
    },
  };

  if (STATIC_PUBLIC[cleanPath]) {
    const page = STATIC_PUBLIC[cleanPath];
    return buildResult(200, {
      title: page.title,
      description: page.desc,
      canonicalUrl: `${origin}${cleanPath}`,
      bodyHtml: `<main><h1>${escapeHtml(page.h1)}</h1><p>${escapeHtml(page.desc)}</p>${buildNavFooterHtml()}</main>`,
    });
  }

  // Real HTTP 404 for unknown routes (never return soft-404 app-shell 200!)
  return buildResult(404, {
    title: 'Page Not Found (404) | Brilliance Nexus Academy',
    description: 'The requested page could not be found on Brilliance Nexus Academy.',
    robots: 'noindex, follow',
    canonicalUrl: `${origin}/`,
    bodyHtml: `<main><h1>404 — Page Not Found</h1><p>We could not find <code>${escapeHtml(cleanPath)}</code>. Browse our verified public hubs below:</p><ul><li><a href="/">Home</a></li><li><a href="/past-papers">AKU-EB Past Papers for Classes 9-12</a></li><li><a href="/akueb">AKU-EB Study Resources</a></li><li><a href="/solved-past-papers">Solved AKU-EB Past Papers</a></li><li><a href="/blueprints">Exam Blueprints</a></li><li><a href="/resources">Study Notes &amp; Resources</a></li></ul>${buildNavFooterHtml()}</main>`,
  });
}

export function renderMarkdownPage({
  pathname,
  baseUrl = CANONICAL_ORIGIN,
  pastPapers = [],
  resources = [],
  blueprints = [],
  blogPosts = [],
}) {
  const origin = String(baseUrl || CANONICAL_ORIGIN).replace(/\/+$/, '');
  const cleanPath = String(pathname || '/').replace(/\/+$/, '') || '/';
  const livePapers = (pastPapers || []).filter((p) => p && isLiveStatus(p.status));
  const liveBlueprints = (blueprints || []).filter((b) => b && isLiveStatus(b.status));
  const liveResources = (resources || []).filter((r) => r && isLiveStatus(r.status));
  const livePosts = (blogPosts || []).filter((p) => p && String(p.status || '').toLowerCase() === 'published');
  const subjectRoutes = extractSubjectRoutes(livePapers);

  const footer = [
    '',
    '## Contact & Legal',
    '- Email: bna.online.education@gmail.com',
    '- Phone / WhatsApp: +923162527814',
    '- YouTube: https://www.youtube.com/@bna.education',
    `- [About](${origin}/about) | [Enrollment](${origin}/enrollment) | [Privacy](${origin}/privacy) | [Terms](${origin}/terms) | [Cookies](${origin}/cookies)`,
    `- [llms.txt](${origin}/llms.txt) | [Sitemap](${origin}/sitemap.xml) | [MCP Server Card](${origin}/.well-known/mcp/server-card.json)`,
  ].join('\n');

  if (cleanPath === '/' || cleanPath === '/akueb') {
    const classLines = Object.entries(CLASS_META).map(
      ([slug, m]) => `- [${m.titleLabel} Past Papers (${m.ssc})](${origin}/past-papers/${slug}) | [Model Papers](${origin}/model-papers/${slug})`
    );
    return {
      status: 200,
      markdown: [
        cleanPath === '/akueb'
          ? '# AKU-EB Study Resources for Classes 9-12'
          : '# Brilliance Nexus Academy — AKU-EB Past Papers & Resources',
        '',
        'Online AKUEB (Aga Khan University Examination Board / AKU-EB) learning academy in Pakistan providing free yearly past papers, official-pattern model papers, English listening audio, topical solved blueprints, study notes, and online classes for Classes 9-12.',
        '',
        `- Canonical URL: ${origin}${cleanPath}`,
        '',
        '## Key Hubs',
        `- [AKU-EB Study Resources](${origin}/akueb)`,
        `- [Past Papers Archive (Unsolved)](${origin}/past-papers)`,
        `- [Solved AKU-EB Past Papers](${origin}/solved-past-papers)`,
        `- [AKUEB Blueprints](${origin}/blueprints)`,
        `- [Study Notes & Resources](${origin}/resources)`,
        `- [Online Courses](${origin}/courses)`,
        `- [Academic Programs](${origin}/programs)`,
        `- [BNA Blog](${origin}/blog)`,
        '',
        '## Classes',
        ...classLines,
        footer,
      ].join('\n'),
    };
  }

  if (cleanPath === '/past-papers') {
    const yearInfo = getYearRange(livePapers.filter((p) => String(p.paper_category || '').toLowerCase() !== 'model'));
    const subjLines = subjectRoutes.map(
      (sr) => `- [AKUEB ${CLASS_META[sr.classSlug].titleLabel} ${sr.subject} Past Papers](${origin}${sr.path})`
    );
    return {
      status: 200,
      markdown: [
        '# AKU-EB Past Papers for Classes 9-12',
        '',
        `Free unsolved AKUEB (AKU-EB) yearly past papers and model papers${yearInfo ? ` (verified archive coverage: ${yearInfo.label})` : ''}. For worked solutions, see [Solved AKU-EB Past Papers](${origin}/solved-past-papers).`,
        '',
        '## By Class',
        ...Object.entries(CLASS_META).map(([s, m]) => `- [${m.titleLabel} (${m.ssc})](${origin}/past-papers/${s})`),
        subjLines.length ? '\n## By Subject\n' + subjLines.join('\n') : '',
        footer,
      ].join('\n'),
    };
  }

  const gradeMatch = cleanPath.match(/^\/(past-papers|model-papers)\/(class-(?:9|10|11|12))$/);
  if (gradeMatch) {
    const isModel = gradeMatch[1] === 'model-papers';
    const meta = CLASS_META[gradeMatch[2]];
    const filtered = livePapers.filter((p) => {
      const cat = String(p.paper_category || '').toLowerCase() === 'model' ? 'model' : 'yearly';
      return p.grade === meta.grade && cat === (isModel ? 'model' : 'yearly');
    });
    const list = filtered.slice(0, 80).map((p) => {
      const href = normalizePublicFileHref(p.file_url, origin);
      const label = `${p.year || ''} AKUEB ${meta.titleLabel} ${p.subject} ${p.paper_type || ''} PDF`.trim();
      return href ? `- [${label}](${href}) (${isModel ? 'Model Paper' : 'Unsolved Paper'})` : `- ${label}`;
    });
    return {
      status: 200,
      markdown: [
        `# AKU-EB ${meta.titleLabel} ${isModel ? 'Model Papers' : 'Past Papers'} (${meta.ssc})`,
        '',
        `Canonical URL: ${origin}${cleanPath}`,
        '',
        list.length ? '## Papers\n' + list.join('\n') : 'No published PDFs listed yet.',
        footer,
      ].join('\n'),
    };
  }

  const subjectMatch = cleanPath.match(/^\/past-papers\/(class-(?:9|10|11|12))\/([a-z0-9-]+)$/);
  if (subjectMatch) {
    const meta = CLASS_META[subjectMatch[1]];
    const matched = livePapers.filter((p) => {
      const cat = String(p.paper_category || '').toLowerCase() === 'model' ? 'model' : 'yearly';
      return cat === 'yearly' && p.grade === meta.grade && slugifySubject(p.subject) === subjectMatch[2];
    });
    if (!matched.length) {
      return { status: 404, markdown: `# 404 — Subject Not Found\n\nNo published papers found at ${origin}${cleanPath}.\n${footer}` };
    }
    const subjLabel = matched[0].subject;
    const list = matched.slice(0, 80).map((p) => {
      const href = normalizePublicFileHref(p.file_url, origin);
      const label = `${p.year || ''} AKUEB ${meta.titleLabel} ${subjLabel} ${p.paper_type || ''} PDF`.trim();
      return href ? `- [${label}](${href}) (Unsolved Paper)` : `- ${label}`;
    });
    return {
      status: 200,
      markdown: [
        `# ${meta.titleLabel} ${subjLabel} Past Papers - AKU-EB`,
        '',
        `Canonical URL: ${origin}${cleanPath}`,
        '',
        '## Available PDFs',
        ...list,
        footer,
      ].join('\n'),
    };
  }

  if (cleanPath === '/solved-past-papers' || cleanPath === '/blueprints') {
    const bpLines = liveBlueprints.slice(0, 50).map((b) => {
      const price = Number(b.price) > 0 ? `Premium • PKR ${Number(b.price)}` : 'Free';
      const prev = normalizePublicFileHref(b.preview_url, origin);
      return `- **${b.title}** (${b.grade || ''} ${b.subject || ''} • ${price})${prev ? ` — [Sample PDF](${prev})` : ''}`;
    });
    return {
      status: 200,
      markdown: [
        cleanPath === '/solved-past-papers'
          ? '# Solved AKU-EB Past Papers'
          : '# AKU-EB Topical Solved Past Papers & Blueprints',
        '',
        'Only genuine worked solutions and topical solved Blueprints are listed here with clear Free vs Premium labels.',
        '',
        bpLines.length ? bpLines.join('\n') : 'Browse updated editions at ' + `${origin}/blueprints`,
        footer,
      ].join('\n'),
    };
  }

  if (cleanPath === '/resources') {
    const resLines = liveResources.slice(0, 50).map((r) => `- **${r.title}** (${r.grade || ''} ${r.subject || ''})`);
    return {
      status: 200,
      markdown: ['# AKU-EB Study Notes, Formula Sheets & Resources', '', resLines.join('\n') || `Explore resources at ${origin}/resources`, footer].join('\n'),
    };
  }

  if (cleanPath === '/blog') {
    const postLines = livePosts.slice(0, 40).map((p) => `- [${p.title}](${origin}/blog/${p.slug})`);
    return {
      status: 200,
      markdown: ['# Brilliance Nexus Academy Blog & AKU-EB Study Guides', '', postLines.join('\n') || `Read guides at ${origin}/blog`, footer].join('\n'),
    };
  }

  const blogMatch = cleanPath.match(/^\/blog\/([a-z0-9-]+)$/i);
  if (blogMatch) {
    const post = livePosts.find((p) => String(p.slug || '').toLowerCase() === blogMatch[1].toLowerCase());
    if (!post) return { status: 404, markdown: `# 404 — Article Not Found\n${footer}` };
    return {
      status: 200,
      markdown: [`# ${post.title}`, '', post.excerpt || '', '', `Read online: ${origin}/blog/${post.slug}`, footer].join('\n'),
    };
  }

  const simpleMap = {
    '/about': ['About Brilliance Nexus Academy', 'Brilliance Nexus Academy is an online AKUEB (AKU-EB) learning academy in Pakistan focused on conceptual clarity, structured practice, and SLO-aligned exam preparation for Classes 9-12.'],
    '/courses': ['AKUEB Online Courses & Subject Classes', 'Structured AKUEB online courses and subject classes for Classes 9-12 (SSC-I to HSSC-II).'],
    '/programs': ['Academic Programs at Brilliance Nexus Academy', 'SSC, HSSC, ECAT, and MDCAT preparation pathways.'],
    '/enrollment': ['Student Enrollment & Admissions', 'Apply to join Brilliance Nexus Academy classes. Email bna.online.education@gmail.com or WhatsApp +923162527814.'],
    '/privacy': ['Privacy Policy', 'Privacy practices for Brilliance Nexus Academy students, applicants, and visitors.'],
    '/terms': ['Terms of Service', 'Terms governing use of Brilliance Nexus Academy services and educational materials.'],
    '/cookies': ['Cookie Policy', 'How Brilliance Nexus Academy uses essential cookies and local preferences.'],
  };
  if (simpleMap[cleanPath]) {
    const [h, d] = simpleMap[cleanPath];
    return { status: 200, markdown: [`# ${h}`, '', d, footer].join('\n') };
  }

  return { status: 404, markdown: `# 404 — Page Not Found\n\nUnknown path: ${cleanPath}\n${footer}` };
}

export function buildDynamicLlmsTxt({ baseUrl = CANONICAL_ORIGIN, pastPapers = [], blueprints = [], blogPosts = [] }) {
  const origin = String(baseUrl || CANONICAL_ORIGIN).replace(/\/+$/, '');
  const livePapers = (pastPapers || []).filter((p) => p && isLiveStatus(p.status));
  const liveBlueprints = (blueprints || []).filter((b) => b && isLiveStatus(b.status));
  const livePosts = (blogPosts || []).filter((p) => p && String(p.status || '').toLowerCase() === 'published');
  const subjectRoutes = extractSubjectRoutes(livePapers);

  const lines = [
    '# Brilliance Nexus Academy (BNA)',
    '',
    '> Online AKUEB (Aga Khan University Examination Board / AKU-EB) learning academy in Pakistan providing free yearly past papers, official-pattern model papers, English listening audio, topical solved blueprints, study notes, and online classes for Classes 9-12 (SSC-I, SSC-II, HSSC-I, and HSSC-II).',
    '',
    `- Canonical Site: ${origin}`,
    '- Email: bna.online.education@gmail.com',
    '- Phone / WhatsApp: +923162527814 (0316 2527814)',
    '- YouTube: https://www.youtube.com/@bna.education',
    `- Sitemap: ${origin}/sitemap.xml`,
    `- MCP Server Card: ${origin}/.well-known/mcp/server-card.json`,
    '- Content-Signal: search=yes, ai-input=yes, ai-train=no',
    `- Live Catalog Snapshot: ${livePapers.length} published papers, ${liveBlueprints.length} solved blueprints, ${livePosts.length} published guides`,
    '',
    '## Key Study Hubs',
    `- [Home](${origin}/)`,
    `- [AKU-EB Study Resources Hub](${origin}/akueb)`,
    `- [Past Papers Archive (Unsolved)](${origin}/past-papers)`,
    `- [Solved AKU-EB Past Papers](${origin}/solved-past-papers)`,
    `- [AKUEB Blueprints](${origin}/blueprints)`,
    `- [Study Notes & Resources](${origin}/resources)`,
    `- [Online Courses](${origin}/courses)`,
    `- [Academic Programs](${origin}/programs)`,
    `- [BNA Blog & Exam Guides](${origin}/blog)`,
    '',
    '## Class-Wise Archives',
    ...Object.entries(CLASS_META).map(([s, m]) => `- [${m.titleLabel} Past Papers (${m.ssc})](${origin}/past-papers/${s}) | [Model Papers](${origin}/model-papers/${s})`),
    ...(subjectRoutes.length
      ? ['', '## Active Subject Pages', ...subjectRoutes.slice(0, 40).map((sr) => `- [AKUEB ${CLASS_META[sr.classSlug].titleLabel} ${sr.subject}](${origin}${sr.path})`)]
      : []),
    ...(livePosts.length
      ? ['', '## Published Guides', ...livePosts.slice(0, 20).map((p) => `- [${p.title}](${origin}/blog/${p.slug})`)]
      : []),
    '',
    '## About, Admissions & Legal',
    `- [About Brilliance Nexus Academy](${origin}/about)`,
    `- [Student Enrollment & Contact](${origin}/enrollment)`,
    `- [Privacy Policy](${origin}/privacy)`,
    `- [Terms of Service](${origin}/terms)`,
    `- [Cookie Policy](${origin}/cookies)`,
    '',
    '## Machine-Readable Alternates',
    '- Send `Accept: text/markdown` or append `?format=md` to any public HTML route for a clean Markdown representation.',
    `- Public read-only MCP endpoint: \`POST ${origin}/api/mcp\` (tools: \`list_classes\`, \`search_past_papers\`, \`get_site_info\`).`,
  ];
  return lines.join('\n') + '\n';
}
