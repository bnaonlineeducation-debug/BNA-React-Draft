const SITE_NAME = 'Brilliance Nexus Academy';
const DEFAULT_OG_IMAGE = '/assets/optimized/hero.webp';

function upsertMeta(attr, key, content) {
  if (!content) return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLink(rel, href) {
  if (!href) return;
  let el = document.head.querySelector(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export function applyPageSeo({
  title,
  description,
  keywords,
  robots = 'index, follow',
  ogType = 'website',
  ogImage = DEFAULT_OG_IMAGE,
  canonicalUrl,
  jsonLd,
}) {
  if (typeof document === 'undefined') return;
  const host = window.location.hostname.toLowerCase();
  const canonicalOrigin =
    host === 'bnaeducation.org' || host === 'www.bnaeducation.org'
      ? 'https://bnaeducation.org'
      : window.location.origin;
  const cleanPathname = window.location.pathname.replace(/\/+$/, '') || '/';
  const resolvedUrl = canonicalUrl || `${canonicalOrigin}${cleanPathname}`;
  const fullImage =
    ogImage && ogImage.startsWith('http')
      ? ogImage
      : `${canonicalOrigin}${ogImage || DEFAULT_OG_IMAGE}`;

  if (title) document.title = title;
  upsertMeta('name', 'description', description);
  if (keywords) upsertMeta('name', 'keywords', keywords);
  upsertMeta('name', 'robots', robots);

  upsertMeta('property', 'og:type', ogType);
  upsertMeta('property', 'og:site_name', SITE_NAME);
  upsertMeta('property', 'og:title', title);
  upsertMeta('property', 'og:description', description);
  upsertMeta('property', 'og:url', resolvedUrl);
  upsertMeta('property', 'og:image', fullImage);

  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', title);
  upsertMeta('name', 'twitter:description', description);
  upsertMeta('name', 'twitter:image', fullImage);

  upsertLink('canonical', resolvedUrl);

  const scriptId = 'bna-route-ld-json';
  const existing = document.getElementById(scriptId);
  if (jsonLd) {
    const script = existing || document.createElement('script');
    script.id = scriptId;
    script.type = 'application/ld+json';
    script.textContent = JSON.stringify(jsonLd);
    if (!existing) document.head.appendChild(script);
  } else if (existing) {
    existing.remove();
  }
}
