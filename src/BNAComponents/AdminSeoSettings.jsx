import { useMemo, useState } from 'react';
import {
  DEFAULT_SEO_ROUTES,
  DEFAULT_SITE_SETTINGS,
  resetSeoRoutes,
  saveSeoRoute,
  saveSiteSettings,
} from '../utils/bnaApi';

function downloadTextFile(filename, content, mimeType = 'text/plain') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function escapeXml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function normalizeDomain(raw) {
  const cleaned = String(raw || DEFAULT_SITE_SETTINGS.site_domain).trim().replace(/\/+$/, '');
  if (!cleaned) return 'https://brilliancenexus.academy';
  return /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
}

export default function AdminSeoSettings({
  siteSettings = DEFAULT_SITE_SETTINGS,
  seoRoutes = DEFAULT_SEO_ROUTES,
  blogPosts = [],
  onChanged,
  onToast,
}) {
  const [tab, setTab] = useState('seo'); // 'seo' | 'global' | 'files'
  const [settingsForm, setSettingsForm] = useState(() => ({
    ...DEFAULT_SITE_SETTINGS,
    ...siteSettings,
  }));
  const [selectedPath, setSelectedPath] = useState(
    () => seoRoutes[0]?.route_path || '/'
  );
  const [routeDrafts, setRouteDrafts] = useState(() => {
    const map = {};
    (seoRoutes.length ? seoRoutes : DEFAULT_SEO_ROUTES).forEach((r) => {
      map[r.route_path] = { ...r };
    });
    return map;
  });
  const [saving, setSaving] = useState(false);

  const availableRoutes = useMemo(
    () => (seoRoutes.length ? seoRoutes : DEFAULT_SEO_ROUTES),
    [seoRoutes]
  );

  const currentRoute = routeDrafts[selectedPath] ||
    availableRoutes.find((r) => r.route_path === selectedPath) ||
    availableRoutes[0] ||
    DEFAULT_SEO_ROUTES[0];

  const titleLen = String(currentRoute.meta_title || '').length;
  const descLen = String(currentRoute.meta_description || '').length;
  const domain = normalizeDomain(settingsForm.site_domain);

  function updateRouteField(field, value) {
    setRouteDrafts((prev) => ({
      ...prev,
      [currentRoute.route_path]: {
        ...currentRoute,
        [field]: value,
      },
    }));
  }

  async function handleSaveGlobal(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await saveSiteSettings({
        ...settingsForm,
        site_domain: domain,
        delivery_fee_pkr: Math.max(0, Number(settingsForm.delivery_fee_pkr) || 0),
        free_delivery_threshold_pkr: Math.max(
          0,
          Number(settingsForm.free_delivery_threshold_pkr) || 0
        ),
        ai_assistant_enabled: Boolean(settingsForm.ai_assistant_enabled),
      });
      await onChanged?.();
      onToast?.('Global site & BNA AI settings saved.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveRoute(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await saveSeoRoute(currentRoute);
      await onChanged?.();
      onToast?.(`Saved Google SEO settings for ${currentRoute.route_path}.`);
    } finally {
      setSaving(false);
    }
  }

  async function handleResetDefaults() {
    setSaving(true);
    try {
      const res = await resetSeoRoutes();
      const fresh = res?.seoRoutes || DEFAULT_SEO_ROUTES;
      const map = {};
      fresh.forEach((r) => {
        map[r.route_path] = { ...r };
      });
      setRouteDrafts(map);
      setSelectedPath(fresh[0]?.route_path || '/');
      await onChanged?.();
      onToast?.('Restored recommended AKUEB SEO defaults for all pages.');
    } finally {
      setSaving(false);
    }
  }

  const generatedSitemap = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const urls = availableRoutes
      .filter((r) => !String(r.robots_directive || '').includes('noindex'))
      .map((r) => {
        const draft = routeDrafts[r.route_path] || r;
        const loc = `${domain}${draft.route_path === '/' ? '/' : draft.route_path}`;
        return `  <url>
    <loc>${escapeXml(loc)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${escapeXml(draft.sitemap_changefreq || 'weekly')}</changefreq>
    <priority>${escapeXml(draft.sitemap_priority || '0.8')}</priority>
  </url>`;
      });

    const blogUrls = (blogPosts || [])
      .filter((p) => p.status === 'published' && p.slug)
      .map(
        (p) => `  <url>
    <loc>${escapeXml(`${domain}/blog/${p.slug}`)}</loc>
    <lastmod>${escapeXml(String(p.updatedAt || today).slice(0, 10))}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>`
      );

    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...urls, ...blogUrls].join('\n')}
</urlset>
`;
  }, [availableRoutes, blogPosts, domain, routeDrafts]);

  const generatedRobots = useMemo(
    () => `User-agent: *
Allow: /

Disallow: /account
Disallow: /account/
Disallow: /cart
Disallow: /api/

Sitemap: ${domain}/sitemap.xml
`,
    [domain]
  );

  const seoChecklist = [
    {
      label: 'Primary AKUEB keywords included on Home & Past Papers',
      ok:
        String(routeDrafts['/']?.focus_keywords || '').toLowerCase().includes('akueb') &&
        String(routeDrafts['/past-papers']?.meta_title || '').toLowerCase().includes('akueb'),
    },
    {
      label: 'SSC I / Grade 9 Past Papers targeted in title & description',
      ok:
        String(routeDrafts['/past-papers']?.meta_description || '')
          .toLowerCase()
          .includes('grade 9') &&
        String(routeDrafts['/past-papers']?.meta_title || '').toLowerCase().includes('ssc i'),
    },
    {
      label: 'Custom domain configured (replace *.hostingersite.com before launch)',
      ok: !domain.includes('hostingersite.com') && !domain.includes('localhost'),
    },
    {
      label: `Published blog articles included in sitemap (${
        blogPosts.filter((p) => p.status === 'published').length
      })`,
      ok: blogPosts.some((p) => p.status === 'published'),
    },
  ];

  return (
    <>
      <div className="bna-page-heading">
        <h1>SEO &amp; Site Settings</h1>
        <p>
          Control Google Search metadata, live domain sitemap files, academy contact settings, and
          role-aware BNA AI behavior from one place.
        </p>
      </div>

      <div className="bna-kpi-grid">
        <div className="bna-kpi-card">
          <div className="bna-kpi-label">Indexed Public Routes</div>
          <div className="bna-kpi-value">
            {availableRoutes.filter((r) => !String(r.robots_directive || '').includes('noindex')).length}
          </div>
          <div className="bna-kpi-sub">Managed per page</div>
        </div>
        <div className="bna-kpi-card">
          <div className="bna-kpi-label">Sitemap URLs</div>
          <div className="bna-kpi-value">
            {availableRoutes.filter((r) => !String(r.robots_directive || '').includes('noindex')).length +
              blogPosts.filter((p) => p.status === 'published').length}
          </div>
          <div className="bna-kpi-sub">Pages + published articles</div>
        </div>
        <div className="bna-kpi-card">
          <div className="bna-kpi-label">BNA AI Assistant</div>
          <div className="bna-kpi-value is-green">
            {settingsForm.ai_assistant_enabled ? 'Enabled' : 'Paused'}
          </div>
          <div className="bna-kpi-sub">Role &amp; ID aware</div>
        </div>
        <div className="bna-kpi-card">
          <div className="bna-kpi-label">COD Delivery Fee</div>
          <div className="bna-kpi-value">
            PKR {Number(settingsForm.delivery_fee_pkr || 0).toLocaleString()}
          </div>
          <div className="bna-kpi-sub">
            Free at PKR {Number(settingsForm.free_delivery_threshold_pkr || 0).toLocaleString()}+
          </div>
        </div>
      </div>

      <div className="bna-toolbar" style={{ marginBottom: 16 }}>
        <div className="bna-toolbar-group">
          <button
            type="button"
            className={`bna-btn bna-btn-sm ${tab === 'seo' ? 'bna-btn-primary' : 'bna-btn-secondary'}`}
            onClick={() => setTab('seo')}
          >
            <i className="fa-solid fa-magnifying-glass-chart" aria-hidden="true"></i> Page SEO Editor
          </button>
          <button
            type="button"
            className={`bna-btn bna-btn-sm ${tab === 'global' ? 'bna-btn-primary' : 'bna-btn-secondary'}`}
            onClick={() => setTab('global')}
          >
            <i className="fa-solid fa-sliders" aria-hidden="true"></i> Site &amp; BNA AI Settings
          </button>
          <button
            type="button"
            className={`bna-btn bna-btn-sm ${tab === 'files' ? 'bna-btn-primary' : 'bna-btn-secondary'}`}
            onClick={() => setTab('files')}
          >
            <i className="fa-solid fa-file-code" aria-hidden="true"></i> Sitemap &amp; Robots.txt
          </button>
        </div>
        {tab === 'seo' && (
          <button
            type="button"
            className="bna-btn bna-btn-secondary bna-btn-sm"
            onClick={handleResetDefaults}
            disabled={saving}
          >
            <i className="fa-solid fa-rotate-left" aria-hidden="true"></i> Restore AKUEB Defaults
          </button>
        )}
      </div>

      {tab === 'seo' && (
        <div className="bna-grid-2">
          <form className="bna-surface bna-form-stack" onSubmit={handleSaveRoute}>
            <div className="bna-surface-head" style={{ marginBottom: 4 }}>
              <div>
                <h3>Per-Page Google SEO</h3>
                <p>Updates live page titles, descriptions, keywords, and search tags</p>
              </div>
            </div>

            <div className="bna-field">
              <label htmlFor="seo-route">Select Website Page</label>
              <select
                id="seo-route"
                className="bna-select"
                value={currentRoute.route_path}
                onChange={(e) => setSelectedPath(e.target.value)}
              >
                {availableRoutes.map((r) => (
                  <option key={r.route_path} value={r.route_path}>
                    {r.page_label || r.route_path} ({r.route_path})
                  </option>
                ))}
              </select>
            </div>

            <div className="bna-field">
              <label htmlFor="seo-title">
                Meta Title{' '}
                <span className="bna-mono" style={{ fontWeight: 500, opacity: 0.75 }}>
                  ({titleLen}/60 recommended)
                </span>
              </label>
              <input
                id="seo-title"
                className="bna-input"
                type="text"
                maxLength={90}
                value={currentRoute.meta_title || ''}
                onChange={(e) => updateRouteField('meta_title', e.target.value)}
              />
            </div>

            <div className="bna-field">
              <label htmlFor="seo-desc">
                Meta Description{' '}
                <span className="bna-mono" style={{ fontWeight: 500, opacity: 0.75 }}>
                  ({descLen}/160 recommended)
                </span>
              </label>
              <textarea
                id="seo-desc"
                className="bna-textarea"
                rows={3}
                maxLength={220}
                value={currentRoute.meta_description || ''}
                onChange={(e) => updateRouteField('meta_description', e.target.value)}
              />
            </div>

            <div className="bna-field">
              <label htmlFor="seo-kw">Focus Keywords (comma separated)</label>
              <input
                id="seo-kw"
                className="bna-input"
                type="text"
                value={currentRoute.focus_keywords || ''}
                onChange={(e) => updateRouteField('focus_keywords', e.target.value)}
              />
            </div>

            <div className="bna-grid-2">
              <div className="bna-field">
                <label htmlFor="seo-robots">Search Indexing</label>
                <select
                  id="seo-robots"
                  className="bna-select"
                  value={currentRoute.robots_directive || 'index, follow'}
                  onChange={(e) => updateRouteField('robots_directive', e.target.value)}
                >
                  <option value="index, follow">Index &amp; Follow (Public)</option>
                  <option value="noindex, nofollow">No Index (Hidden)</option>
                </select>
              </div>
              <div className="bna-field">
                <label htmlFor="seo-og">Social Share Image Path</label>
                <input
                  id="seo-og"
                  className="bna-input"
                  type="text"
                  placeholder="/assets/optimized/hero.webp"
                  value={currentRoute.og_image_url || ''}
                  onChange={(e) => updateRouteField('og_image_url', e.target.value)}
                />
              </div>
            </div>

            <div className="bna-grid-2">
              <div className="bna-field">
                <label htmlFor="seo-priority">Sitemap Priority</label>
                <select
                  id="seo-priority"
                  className="bna-select"
                  value={currentRoute.sitemap_priority || '0.8'}
                  onChange={(e) => updateRouteField('sitemap_priority', e.target.value)}
                >
                  <option value="1.0">1.0 (Highest)</option>
                  <option value="0.9">0.9 (Very High)</option>
                  <option value="0.8">0.8 (Standard)</option>
                  <option value="0.7">0.7 (Supporting)</option>
                  <option value="0.5">0.5 (Low)</option>
                </select>
              </div>
              <div className="bna-field">
                <label htmlFor="seo-freq">Update Frequency</label>
                <select
                  id="seo-freq"
                  className="bna-select"
                  value={currentRoute.sitemap_changefreq || 'weekly'}
                  onChange={(e) => updateRouteField('sitemap_changefreq', e.target.value)}
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>
            </div>

            <button type="submit" className="bna-btn bna-btn-primary" disabled={saving}>
              <i className="fa-solid fa-floppy-disk" aria-hidden="true"></i> Save Page SEO
            </button>
          </form>

          <div className="bna-form-stack">
            <div className="bna-surface">
              <div className="bna-surface-head" style={{ marginBottom: 12 }}>
                <div>
                  <h3>Live Google Search Preview</h3>
                  <p>How this page appears in Google search results</p>
                </div>
              </div>
              <div
                style={{
                  border: '1px solid var(--p-border)',
                  borderRadius: 10,
                  padding: '16px 18px',
                  background: 'var(--p-surface-subtle, rgba(15, 23, 42, 0.02))',
                }}
              >
                <div
                  className="bna-mono"
                  style={{ fontSize: '0.75rem', color: 'var(--p-text-secondary)', marginBottom: 4 }}
                >
                  {domain}
                  {currentRoute.route_path === '/' ? '' : currentRoute.route_path}
                </div>
                <div
                  style={{
                    fontSize: '1.08rem',
                    fontWeight: 600,
                    color: '#1a0dab',
                    lineHeight: 1.35,
                    marginBottom: 6,
                  }}
                >
                  {currentRoute.meta_title || settingsForm.site_name}
                </div>
                <div
                  style={{
                    fontSize: '0.84rem',
                    color: 'var(--p-text-secondary)',
                    lineHeight: 1.5,
                  }}
                >
                  {currentRoute.meta_description || settingsForm.site_tagline}
                </div>
              </div>
            </div>

            <div className="bna-surface">
              <div className="bna-surface-head" style={{ marginBottom: 10 }}>
                <div>
                  <h3>SEO Readiness Checklist</h3>
                  <p>Key checks for ranking on AKUEB &amp; SSC I searches</p>
                </div>
              </div>
              <div className="bna-divider-list">
                {seoChecklist.map((item) => (
                  <div key={item.label} className="bna-divider-row">
                    <span style={{ fontSize: '0.84rem' }}>{item.label}</span>
                    <span className={`bna-status-text ${item.ok ? 'is-green' : 'is-amber'}`}>
                      {item.ok ? 'Ready' : 'Action needed'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'global' && (
        <div className="bna-grid-2">
          <form className="bna-surface bna-form-stack" onSubmit={handleSaveGlobal}>
            <div className="bna-surface-head" style={{ marginBottom: 4 }}>
              <div>
                <h3>Global Site &amp; Store Settings</h3>
                <p>Academy identity, contact info, delivery pricing, and verification tag</p>
              </div>
            </div>

            <div className="bna-field">
              <label htmlFor="st-name">Academy Name</label>
              <input
                id="st-name"
                className="bna-input"
                type="text"
                value={settingsForm.site_name || ''}
                onChange={(e) => setSettingsForm({ ...settingsForm, site_name: e.target.value })}
              />
            </div>

            <div className="bna-field">
              <label htmlFor="st-domain">Live Public Domain (for Sitemap &amp; Canonical URLs)</label>
              <input
                id="st-domain"
                className="bna-input bna-mono"
                type="text"
                placeholder="https://brilliancenexus.academy"
                value={settingsForm.site_domain || ''}
                onChange={(e) => setSettingsForm({ ...settingsForm, site_domain: e.target.value })}
              />
            </div>

            <div className="bna-grid-2">
              <div className="bna-field">
                <label htmlFor="st-email">Contact Email</label>
                <input
                  id="st-email"
                  className="bna-input"
                  type="email"
                  value={settingsForm.contact_email || ''}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, contact_email: e.target.value })
                  }
                />
              </div>
              <div className="bna-field">
                <label htmlFor="st-wa">WhatsApp Number</label>
                <input
                  id="st-wa"
                  className="bna-input"
                  type="text"
                  value={settingsForm.whatsapp_number || ''}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, whatsapp_number: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="bna-grid-2">
              <div className="bna-field">
                <label htmlFor="st-fee">COD Delivery Fee (PKR)</label>
                <input
                  id="st-fee"
                  className="bna-input"
                  type="number"
                  min={0}
                  value={settingsForm.delivery_fee_pkr}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, delivery_fee_pkr: e.target.value })
                  }
                />
              </div>
              <div className="bna-field">
                <label htmlFor="st-free">Free Delivery Threshold (PKR)</label>
                <input
                  id="st-free"
                  className="bna-input"
                  type="number"
                  min={0}
                  value={settingsForm.free_delivery_threshold_pkr}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      free_delivery_threshold_pkr: e.target.value,
                    })
                  }
                />
              </div>
            </div>

            <div className="bna-field">
              <label htmlFor="st-gsc">Google Search Console Verification Code (optional)</label>
              <input
                id="st-gsc"
                className="bna-input bna-mono"
                type="text"
                placeholder="Paste content token only"
                value={settingsForm.google_site_verification || ''}
                onChange={(e) =>
                  setSettingsForm({
                    ...settingsForm,
                    google_site_verification: e.target.value,
                  })
                }
              />
            </div>

            <hr style={{ border: 0, borderTop: '1px solid var(--p-border)', margin: '6px 0' }} />

            <div className="bna-surface-head" style={{ marginBottom: 0 }}>
              <div>
                <h3>BNA AI Assistant Controls</h3>
                <p>Adapts replies to signed-in ID &amp; role automatically</p>
              </div>
            </div>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                fontSize: '0.88rem',
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={Boolean(settingsForm.ai_assistant_enabled)}
                onChange={(e) =>
                  setSettingsForm({
                    ...settingsForm,
                    ai_assistant_enabled: e.target.checked,
                  })
                }
              />
              Enable floating BNA AI widget on website
            </label>

            <div className="bna-field">
              <label htmlFor="ai-welcome">Default Welcome Message</label>
              <textarea
                id="ai-welcome"
                className="bna-textarea"
                rows={2}
                value={settingsForm.ai_welcome_message || ''}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, ai_welcome_message: e.target.value })
                }
              />
            </div>

            <div className="bna-field">
              <label htmlFor="ai-guidance">Extra Academy Guidance Prompt</label>
              <textarea
                id="ai-guidance"
                className="bna-textarea"
                rows={3}
                value={settingsForm.ai_system_guidance || ''}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, ai_system_guidance: e.target.value })
                }
              />
            </div>

            <button type="submit" className="bna-btn bna-btn-primary" disabled={saving}>
              <i className="fa-solid fa-floppy-disk" aria-hidden="true"></i> Save Site &amp; AI Settings
            </button>
          </form>

          <div className="bna-form-stack">
            <div className="bna-surface">
              <div className="bna-surface-head" style={{ marginBottom: 8 }}>
                <div>
                  <h3>Where to Insert Your AI Key Safely</h3>
                  <p>Never paste API keys into frontend files or browser settings</p>
                </div>
              </div>
              <p style={{ margin: '0 0 10px', fontSize: '0.84rem', lineHeight: 1.55 }}>
                Your BNA AI key stays exclusively on the Node.js server inside a private{' '}
                <span className="bna-mono">.env</span> file (copied from{' '}
                <span className="bna-mono">.env.example</span>). The browser only calls{' '}
                <span className="bna-mono">/api/bna-ai</span>, which checks the signed-in session
                before tailoring replies to the user&rsquo;s ID and role.
              </p>
              <pre className="bna-code-block">{`# File: .env (project root on server — DO NOT commit to Git)
PORT=3001
APP_URL=https://yourdomain.com

# Groq AI Key (server-only, never prefix with VITE_)
GROQ_API_KEY=your_groq_key_here
GROQ_MODEL=llama-3.3-70b-versatile

# Hostinger MariaDB / MySQL
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=your_db_name
DB_USER=your_db_user
DB_PASSWORD=your_db_password`}</pre>
              <div className="bna-notice" style={{ marginTop: 12 }}>
                <strong>Role-Aware Behavior:</strong> Signed-in users automatically receive tailored
                help for their verified role and ID (Student, Teacher, Editor, or Admin). Visitors
                who are not signed in are strictly treated as <strong>Guest</strong>.
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'files' && (
        <div className="bna-grid-2">
          <div className="bna-surface bna-form-stack">
            <div className="bna-surface-head" style={{ marginBottom: 4 }}>
              <div>
                <h3>Generated sitemap.xml</h3>
                <p>Includes all indexable routes and published blog articles</p>
              </div>
              <button
                type="button"
                className="bna-btn bna-btn-primary bna-btn-sm"
                onClick={() => downloadTextFile('sitemap.xml', generatedSitemap, 'application/xml')}
              >
                <i className="fa-solid fa-download" aria-hidden="true"></i> Download
              </button>
            </div>
            <pre className="bna-code-block" style={{ maxHeight: 340, overflow: 'auto' }}>
              {generatedSitemap}
            </pre>
          </div>

          <div className="bna-surface bna-form-stack">
            <div className="bna-surface-head" style={{ marginBottom: 4 }}>
              <div>
                <h3>Generated robots.txt</h3>
                <p>Upload inside public_html/ on Hostinger after connecting your domain</p>
              </div>
              <button
                type="button"
                className="bna-btn bna-btn-primary bna-btn-sm"
                onClick={() => downloadTextFile('robots.txt', generatedRobots, 'text/plain')}
              >
                <i className="fa-solid fa-download" aria-hidden="true"></i> Download
              </button>
            </div>
            <pre className="bna-code-block">{generatedRobots}</pre>
            <div className="bna-notice is-success">
              <strong>Important Staging Note:</strong> Hostinger&rsquo;s temporary{' '}
              <span className="bna-mono">*.hostingersite.com</span> URL automatically blocks Google
              indexing. Once you connect your real domain, upload these two files to{' '}
              <span className="bna-mono">public_html/</span> and submit{' '}
              <span className="bna-mono">sitemap.xml</span> in Google Search Console.
            </div>
          </div>
        </div>
      )}
    </>
  );
}
