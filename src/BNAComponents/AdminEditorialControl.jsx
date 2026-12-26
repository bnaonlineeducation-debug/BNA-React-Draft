import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  deleteBlogCreator,
  deleteBlogPost,
  saveBlogCreator,
  saveBlogPost,
  toggleBlogCreatorStatus,
} from '../utils/bnaApi';

function generateEditorCreds() {
  return {
    editor_code: `BNA-ED-${Math.floor(100 + Math.random() * 900)}`,
    password: `Ed@${Math.floor(1000 + Math.random() * 9000)}`,
  };
}

export default function AdminEditorialControl({
  blogCreators = [],
  blogPosts = [],
  onChanged,
  onToast,
}) {
  const [form, setForm] = useState({
    id: null,
    editor_code: '',
    username: '',
    full_name: '',
    email: '',
    password: '',
    bio: '',
    status: 'active',
  });
  const [lastCreds, setLastCreds] = useState(null);

  const activeCount = blogCreators.filter((c) => c.status === 'active').length;
  const publishedCount = blogPosts.filter((p) => p.status === 'published').length;
  const draftCount = blogPosts.filter((p) => p.status === 'draft').length;
  const totalSources = blogPosts.reduce(
    (sum, p) => sum + (Array.isArray(p.sources) ? p.sources.length : 0),
    0
  );

  function handleGenerate() {
    const creds = generateEditorCreds();
    setForm((prev) => ({
      ...prev,
      editor_code: creds.editor_code,
      username: creds.editor_code.toLowerCase().replace(/[^a-z0-9]+/g, '.'),
      password: creds.password,
    }));
  }

  function handleEditCreator(creator) {
    setForm({
      id: creator.id,
      editor_code: creator.editor_code || '',
      username: creator.username || '',
      full_name: creator.full_name || '',
      email: creator.email || '',
      password: creator.password || '',
      bio: creator.bio || '',
      status: creator.status || 'active',
    });
  }

  function resetForm() {
    setForm({
      id: null,
      editor_code: '',
      username: '',
      full_name: '',
      email: '',
      password: '',
      bio: '',
      status: 'active',
    });
  }

  async function handleSubmitCreator(e) {
    e.preventDefault();
    if (!form.full_name.trim()) {
      onToast?.('Enter a writer full name.');
      return;
    }
    const res = await saveBlogCreator(form);
    if (res?.creator) {
      setLastCreds({
        editor_code: res.creator.editor_code,
        username: res.creator.username,
        full_name: res.creator.full_name,
        password: res.creator.password,
      });
    }
    resetForm();
    await onChanged?.();
    onToast?.(
      form.id
        ? `Updated Editorial Studio ID ${res?.creator?.editor_code || ''}.`
        : `Issued Editorial Studio ID ${res?.creator?.editor_code || ''}.`
    );
  }

  async function handleToggleStatus(creator) {
    const nextStatus = creator.status === 'active' ? 'disabled' : 'active';
    await toggleBlogCreatorStatus(creator.id, nextStatus);
    await onChanged?.();
    onToast?.(`${creator.editor_code} is now ${nextStatus}.`);
  }

  async function handleDeleteCreator(creator) {
    await deleteBlogCreator(creator.id);
    if (form.id === creator.id) resetForm();
    await onChanged?.();
    onToast?.(`Removed Editorial Studio ID ${creator.editor_code}.`);
  }

  async function handleTogglePostStatus(post) {
    const nextStatus = post.status === 'published' ? 'draft' : 'published';
    await saveBlogPost({ ...post, status: nextStatus });
    await onChanged?.();
    onToast?.(`Article "${post.title}" moved to ${nextStatus}.`);
  }

  async function handleDeletePost(post) {
    await deleteBlogPost(post.id);
    await onChanged?.();
    onToast?.(`Deleted article "${post.title}".`);
  }

  function copyCreds(creds) {
    const text = [
      `BNA Editorial Studio Login`,
      `Writer: ${creds.full_name}`,
      `Editorial ID: ${creds.editor_code}`,
      `Username: ${creds.username}`,
      `Password: ${creds.password}`,
      `Sign In: ${window.location.origin}/account`,
    ].join('\n');
    navigator.clipboard?.writeText(text).catch(() => {});
    onToast?.('Copied Editorial Studio credentials.');
  }

  return (
    <>
      <div className="bna-page-heading">
        <h1>Editorial Studio Control</h1>
        <p>Issue, rotate, or revoke writer Editorial Studio IDs and oversee published blog articles.</p>
      </div>

      <div className="bna-kpi-grid" style={{ marginBottom: 18 }}>
        <div className="bna-kpi-card">
          <div className="bna-kpi-label">Active Editor IDs</div>
          <div className="bna-kpi-value bna-tabular">{activeCount}</div>
          <div className="bna-kpi-meta">{blogCreators.length} total writer account(s)</div>
        </div>
        <div className="bna-kpi-card">
          <div className="bna-kpi-label">Published Articles</div>
          <div className="bna-kpi-value bna-tabular">{publishedCount}</div>
          <div className="bna-kpi-meta">Live on /blog</div>
        </div>
        <div className="bna-kpi-card">
          <div className="bna-kpi-label">Drafts in Studio</div>
          <div className="bna-kpi-value bna-tabular">{draftCount}</div>
          <div className="bna-kpi-meta">Awaiting publication</div>
        </div>
        <div className="bna-kpi-card">
          <div className="bna-kpi-label">Cited Sources</div>
          <div className="bna-kpi-value bna-tabular">{totalSources}</div>
          <div className="bna-kpi-meta">Links &amp; DB attachments</div>
        </div>
      </div>

      {lastCreds && (
        <div className="bna-notice is-success" style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <strong>Editorial Studio Credentials Ready:</strong>{' '}
            <span className="bna-mono">{lastCreds.editor_code}</span> · Password:{' '}
            <span className="bna-mono">{lastCreds.password}</span>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="bna-btn bna-btn-secondary bna-btn-sm" onClick={() => copyCreds(lastCreds)}>
              Copy Credentials
            </button>
            <button type="button" className="bna-btn bna-btn-secondary bna-btn-sm" onClick={() => setLastCreds(null)}>
              Dismiss
            </button>
          </div>
        </div>
      )}

      <div className="bna-grid-2" style={{ alignItems: 'start', marginBottom: 18 }}>
        {/* Issue / Edit Editorial Studio ID Form */}
        <form className="bna-surface bna-form-stack" onSubmit={handleSubmitCreator}>
          <div className="bna-surface-head" style={{ marginBottom: 4 }}>
            <div>
              <h3>{form.id ? `Edit Writer (${form.editor_code})` : 'Issue Editorial Studio ID'}</h3>
              <p>Writers sign in at /account under the Editor role tab.</p>
            </div>
            <button type="button" className="bna-btn bna-btn-secondary bna-btn-sm" onClick={handleGenerate}>
              Auto-Generate
            </button>
          </div>

          <div className="bna-grid-2">
            <div className="bna-field">
              <label htmlFor="ed-ctrl-code">Editorial Studio ID</label>
              <input
                id="ed-ctrl-code"
                type="text"
                className="bna-input bna-mono"
                placeholder="BNA-ED-102"
                value={form.editor_code}
                onChange={(e) => setForm((prev) => ({ ...prev, editor_code: e.target.value }))}
              />
            </div>
            <div className="bna-field">
              <label htmlFor="ed-ctrl-user">Username</label>
              <input
                id="ed-ctrl-user"
                type="text"
                className="bna-input"
                placeholder="science.editor"
                value={form.username}
                onChange={(e) => setForm((prev) => ({ ...prev, username: e.target.value }))}
              />
            </div>
          </div>

          <div className="bna-field">
            <label htmlFor="ed-ctrl-name">Writer Full Name *</label>
            <input
              id="ed-ctrl-name"
              type="text"
              className="bna-input"
              placeholder="e.g., Ayesha Siddiqui"
              value={form.full_name}
              onChange={(e) => setForm((prev) => ({ ...prev, full_name: e.target.value }))}
            />
          </div>

          <div className="bna-grid-2">
            <div className="bna-field">
              <label htmlFor="ed-ctrl-email">Email</label>
              <input
                id="ed-ctrl-email"
                type="email"
                className="bna-input"
                placeholder="writer@bnaacademy.com"
                value={form.email}
                onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
              />
            </div>
            <div className="bna-field">
              <label htmlFor="ed-ctrl-pass">Password</label>
              <input
                id="ed-ctrl-pass"
                type="text"
                className="bna-input bna-mono"
                placeholder="Leave blank to auto-generate"
                value={form.password}
                onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))}
              />
            </div>
          </div>

          <div className="bna-field">
            <label htmlFor="ed-ctrl-bio">Short Author Bio</label>
            <textarea
              id="ed-ctrl-bio"
              rows={2}
              className="bna-textarea"
              placeholder="Subject specialty or editorial focus..."
              value={form.bio}
              onChange={(e) => setForm((prev) => ({ ...prev, bio: e.target.value }))}
            />
          </div>

          <div className="bna-field">
            <label htmlFor="ed-ctrl-status">Access Status</label>
            <select
              id="ed-ctrl-status"
              className="bna-select"
              value={form.status}
              onChange={(e) => setForm((prev) => ({ ...prev, status: e.target.value }))}
            >
              <option value="active">Active (Can Sign In)</option>
              <option value="disabled">Disabled (Access Revoked)</option>
            </select>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="submit" className="bna-btn bna-btn-primary">
              {form.id ? 'Update Editor Account' : 'Create Editor ID'}
            </button>
            {form.id && (
              <button type="button" className="bna-btn bna-btn-secondary" onClick={resetForm}>
                Cancel Edit
              </button>
            )}
            <Link to="/account/editorial" className="bna-btn bna-btn-secondary">
              <i className="fa-solid fa-pen-nib" aria-hidden="true"></i> Open Studio
            </Link>
          </div>
        </form>

        {/* Registered Editorial Studio IDs Table */}
        <div className="bna-surface">
          <div className="bna-surface-head">
            <div>
              <h3>Editorial Studio Accounts</h3>
              <p>Synced to Hostinger <span className="bna-mono">blog_creator_users</span> table</p>
            </div>
          </div>

          <div className="bna-table-wrap">
            <table className="bna-table">
              <thead>
                <tr>
                  <th>Editor ID</th>
                  <th>Writer</th>
                  <th>Password</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {blogCreators.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', color: 'var(--p-text-muted)' }}>
                      No Editorial Studio IDs issued yet.
                    </td>
                  </tr>
                ) : (
                  blogCreators.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <strong className="bna-mono">{c.editor_code}</strong>
                        <div className="bna-table-sub">{c.username}</div>
                      </td>
                      <td>
                        <strong>{c.full_name}</strong>
                        <div className="bna-table-sub">{c.email || '—'}</div>
                      </td>
                      <td className="bna-mono">{c.password}</td>
                      <td>
                        <span className={`bna-status-text ${c.status === 'active' ? 'is-green' : 'is-red'}`}>
                          {c.status}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button type="button" className="bna-btn bna-btn-secondary bna-btn-sm" onClick={() => handleEditCreator(c)}>
                            Edit
                          </button>
                          <button type="button" className="bna-btn bna-btn-secondary bna-btn-sm" onClick={() => handleToggleStatus(c)}>
                            {c.status === 'active' ? 'Disable' : 'Enable'}
                          </button>
                          <button type="button" className="bna-btn bna-btn-danger bna-btn-sm" onClick={() => handleDeleteCreator(c)}>
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Blog Articles Oversight */}
      <div className="bna-surface">
        <div className="bna-surface-head">
          <div>
            <h3>Published &amp; Draft Articles</h3>
            <p>All articles authored in the Editorial Studio (synced to <span className="bna-mono">blog_posts</span>)</p>
          </div>
          <Link to="/account/editorial" className="bna-btn bna-btn-primary bna-btn-sm">
            <i className="fa-solid fa-pen-nib" aria-hidden="true"></i> Compose Article
          </Link>
        </div>

        <div className="bna-table-wrap">
          <table className="bna-table">
            <thead>
              <tr>
                <th>Article</th>
                <th>Category</th>
                <th>Grade</th>
                <th>Sources</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {blogPosts.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', color: 'var(--p-text-muted)' }}>
                    No blog articles yet.
                  </td>
                </tr>
              ) : (
                blogPosts.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.title}</strong>
                      <div className="bna-table-sub bna-mono">/blog/{p.slug}</div>
                    </td>
                    <td>{p.category}</td>
                    <td>{p.gradeTag}</td>
                    <td className="is-num">{(p.sources || []).length}</td>
                    <td>
                      <span className={`bna-status-text ${p.status === 'published' ? 'is-green' : 'is-amber'}`}>
                        {p.status}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button type="button" className="bna-btn bna-btn-secondary bna-btn-sm" onClick={() => handleTogglePostStatus(p)}>
                          {p.status === 'published' ? 'Unpublish' : 'Publish'}
                        </button>
                        <button type="button" className="bna-btn bna-btn-danger bna-btn-sm" onClick={() => handleDeletePost(p)}>
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
