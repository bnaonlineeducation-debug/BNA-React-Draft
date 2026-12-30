import { useEffect, useMemo, useState } from 'react';
import {
  buildPastPaperSeoSlug,
  deleteCatalogBlueprint,
  deleteCatalogPastPaper,
  deleteCatalogResource,
  fetchAdminProtectedFileBlobUrl,
  saveCatalogBlueprint,
  saveCatalogPastPaper,
  saveCatalogResource,
  slugifySeoDocName,
  syncDefaultCatalogToDb,
  uploadCatalogFile,
} from '../utils/bnaApi';
import {
  CATALOG_EVENT,
  formatBytes,
  getDbFile,
  getDbFileObjectUrl,
  listDbFilesMeta,
} from '../utils/bnaCatalogStore';

function isGenericUploadedName(slug) {
  return (
    !slug ||
    slug.length < 6 ||
    /^(doc|document|file|scan|img|image|pdf|download|untitled|paper|preview|sample|cover|book|notes|blueprint|audio|track)[-_0-9]*$/.test(
      slug
    )
  );
}

function pickBestDocSlug(fileName, fallbackText, fallbackDefault = 'bna-document') {
  const fromFile = slugifySeoDocName(fileName || '', '');
  if (!isGenericUploadedName(fromFile)) return fromFile;
  return slugifySeoDocName(fallbackText, fallbackDefault);
}

function pickBestPastPaperSlug(paper, fileName) {
  const fromFile = slugifySeoDocName(fileName || '', '');
  if (!isGenericUploadedName(fromFile)) return fromFile;
  return buildPastPaperSeoSlug(paper);
}

const GRADES = ['SSC I', 'SSC II', 'HSSC I', 'HSSC II'];
const BOARDS = ['AKUEB', 'FBISE', 'BIEK / BSEK'];
const SUBJECTS = [
  'Biology',
  'Chemistry',
  'Physics',
  'Mathematics',
  'English',
  'Computer Science',
  'Urdu',
  'Islamiat',
  'Pakistan Studies',
];
const RESOURCE_CATS = ['Study Notes', 'Formula Sheets', 'Answer Keys', 'Final Look'];
const BLUEPRINT_THEMES = [
  { value: 'is-blue-spine', label: 'Navy / Blue Spine' },
  { value: 'is-gold-box', label: 'Gold Accent' },
  { value: 'is-crimson-box', label: 'Crimson Accent' },
  { value: 'is-silver-book', label: 'Silver / Slate' },
  { value: 'is-emerald-book', label: 'Emerald Green' },
  { value: 'is-navy-book', label: 'Deep Navy' },
];

function emptyPastPaper() {
  return {
    id: '',
    paperCategory: 'yearly',
    grade: 'SSC II',
    subject: 'Mathematics',
    board: 'AKUEB',
    year: new Date().getFullYear(),
    paperType: 'Paper I',
    paperLabel: 'Unsolved Paper',
    status: 'available',
    questionCount: 0,
    pages: 0,
    sortOrder: 0,
    fileUrl: '',
    fileKey: '',
    fileName: '',
    audioUrl: '',
    audioKey: '',
    audioName: '',
  };
}

function emptyResource() {
  return {
    id: '',
    title: '',
    category: 'Study Notes',
    grade: 'SSC II',
    subject: 'Mathematics',
    pages: 20,
    views: 0,
    rating: 4.8,
    price: 100,
    popularity: 80,
    ribbon: '',
    description: '',
    featured: false,
    sortOrder: 0,
    status: 'available',
    previewUrl: '',
    previewKey: '',
    previewFileName: '',
    fileUrl: '',
    fileKey: '',
    fileName: '',
  };
}

function emptyBlueprint() {
  return {
    id: '',
    title: '',
    edition: '2027 Edition',
    board: 'AKUEB',
    grade: 'SSC II',
    subject: 'Mathematics',
    description: '',
    pages: 0,
    availability: 'Available',
    price: 1199,
    status: 'available',
    hasPreview: false,
    coverTheme: 'is-blue-spine',
    image: '/assets/optimized/blueprint.webp',
    imageKey: '',
    imageName: '',
    previewUrl: '',
    previewKey: '',
    previewFileName: '',
    fileUrl: '',
    fileKey: '',
    fileName: '',
    featured: false,
    popularity: 90,
    sortOrder: 0,
  };
}

export default function AdminCatalogManager({
  pastPapers = [],
  resources = [],
  blueprints = [],
  onChanged,
  onToast,
}) {
  const [subTab, setSubTab] = useState('past-papers'); // 'past-papers' | 'resources' | 'blueprints'
  const [search, setSearch] = useState('');
  const [gradeFilter, setGradeFilter] = useState('all');
  const [paperCatFilter, setPaperCatFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [saving, setSaving] = useState(false);

  const [ppForm, setPpForm] = useState(emptyPastPaper);
  const [resForm, setResForm] = useState(emptyResource);
  const [bpForm, setBpForm] = useState(emptyBlueprint);

  // Pending binary files to save into IndexedDB on submit
  const [ppPdfFile, setPpPdfFile] = useState(null);
  const [ppAudioFile, setPpAudioFile] = useState(null);
  const [resPreviewFile, setResPreviewFile] = useState(null);
  const [resFullFile, setResFullFile] = useState(null);
  const [bpImageFile, setBpImageFile] = useState(null);
  const [bpPreviewFile, setBpPreviewFile] = useState(null);
  const [bpFullFile, setBpFullFile] = useState(null);

  const [filesMeta, setFilesMeta] = useState([]);
  const [resolvedPdfUrls, setResolvedPdfUrls] = useState({});
  const [previewModal, setPreviewModal] = useState(null); // { title, url, isBlob, isAudio, isImage }
  const [migrating, setMigrating] = useState(false);
  const [migrateStatus, setMigrateStatus] = useState('');

  async function refreshFilesMeta() {
    const list = await listDbFilesMeta();
    setFilesMeta(list);
  }

  useEffect(() => {
    let active = true;
    const syncMeta = () => {
      listDbFilesMeta().then((list) => {
        if (active) setFilesMeta(list);
      });
    };
    syncMeta();
    window.addEventListener(CATALOG_EVENT, syncMeta);
    return () => {
      active = false;
      window.removeEventListener(CATALOG_EVENT, syncMeta);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const keys = [];
    pastPapers.forEach((p) => { if (p.fileKey) keys.push(p.fileKey); });
    resources.forEach((r) => {
      if (r.previewKey) keys.push(r.previewKey);
      if (r.fileKey) keys.push(r.fileKey);
    });
    blueprints.forEach((b) => {
      if (b.previewKey) keys.push(b.previewKey);
      if (b.fileKey) keys.push(b.fileKey);
    });
    const uniqueKeys = Array.from(new Set(keys));
    if (uniqueKeys.length === 0) return undefined;
    const createdUrls = [];
    Promise.all(uniqueKeys.map(async (k) => [k, await getDbFileObjectUrl(k)])).then((entries) => {
      if (!active) {
        entries.forEach(([, u]) => { if (u) URL.revokeObjectURL(u); });
        return;
      }
      const next = {};
      entries.forEach(([k, u]) => {
        if (u) {
          next[k] = u;
          createdUrls.push(u);
        }
      });
      setResolvedPdfUrls(next);
    });
    return () => {
      active = false;
      createdUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [pastPapers, resources, blueprints]);

  function resolvePdfHref(key, fallbackUrl) {
    if (fallbackUrl && !fallbackUrl.startsWith('db://') && !fallbackUrl.startsWith('/api/admin/files/')) {
      return fallbackUrl;
    }
    if (key && resolvedPdfUrls[key]) return resolvedPdfUrls[key];
    return '';
  }

  function closePreview() {
    if (previewModal?.isBlob && previewModal?.url) {
      URL.revokeObjectURL(previewModal.url);
    }
    setPreviewModal(null);
  }

  async function openStoredFilePreview(title, key, fallbackUrl, kind = 'pdf') {
    let url = '';
    let isBlob = false;
    if (fallbackUrl && fallbackUrl.startsWith('/api/admin/files/')) {
      try {
        url = await fetchAdminProtectedFileBlobUrl(fallbackUrl);
        isBlob = true;
      } catch (err) {
        onToast?.(err?.message || 'Unable to load protected file.');
        return;
      }
    } else if (fallbackUrl && !fallbackUrl.startsWith('db://')) {
      url = fallbackUrl;
    } else if (key) {
      const objUrl = await getDbFileObjectUrl(key);
      if (objUrl) {
        url = objUrl;
        isBlob = true;
      }
    }
    if (!url) {
      onToast?.('No file is attached to this item yet.');
      return;
    }
    setPreviewModal({
      title,
      url,
      isBlob,
      isAudio: kind === 'audio',
      isImage: kind === 'image',
    });
  }

  const totalDbBytes = useMemo(
    () => filesMeta.reduce((sum, f) => sum + (Number(f.size) || 0), 0),
    [filesMeta]
  );

  // Filtered lists
  const filteredPastPapers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pastPapers.filter((p) => {
      const cat = p.paperCategory === 'model' ? 'model' : 'yearly';
      if (paperCatFilter !== 'all' && cat !== paperCatFilter) return false;
      if (gradeFilter !== 'all' && p.grade !== gradeFilter) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(p.subject).toLowerCase().includes(q) ||
        String(p.board).toLowerCase().includes(q) ||
        String(p.year).includes(q) ||
        String(p.paperType).toLowerCase().includes(q) ||
        cat.includes(q)
      );
    });
  }, [pastPapers, search, gradeFilter, paperCatFilter, statusFilter]);

  const filteredResources = useMemo(() => {
    const q = search.trim().toLowerCase();
    return resources.filter((r) => {
      if (gradeFilter !== 'all' && r.grade !== gradeFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(r.title).toLowerCase().includes(q) ||
        String(r.subject).toLowerCase().includes(q) ||
        String(r.category).toLowerCase().includes(q)
      );
    });
  }, [resources, search, gradeFilter, statusFilter]);

  const filteredBlueprints = useMemo(() => {
    const q = search.trim().toLowerCase();
    return blueprints.filter((b) => {
      if (gradeFilter !== 'all' && b.grade !== gradeFilter) return false;
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(b.title).toLowerCase().includes(q) ||
        String(b.subject).toLowerCase().includes(q) ||
        String(b.board).toLowerCase().includes(q) ||
        String(b.edition).toLowerCase().includes(q)
      );
    });
  }, [blueprints, search, gradeFilter, statusFilter]);

  // Handlers: Past Papers
  async function handleSavePastPaper(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const next = { ...ppForm };
      if (ppPdfFile) {
        const slugBase = pickBestPastPaperSlug(next, ppPdfFile.name);
        const uploaded = await uploadCatalogFile(ppPdfFile, {
          slugBase,
          category: next.paperCategory === 'model' ? 'model-paper' : 'past-paper',
          scope: 'public',
        });
        next.fileKey = uploaded.key;
        next.fileName = uploaded.fileName;
        next.fileUrl = uploaded.url;
      }
      if (ppAudioFile) {
        const slugBase = pickBestDocSlug(
          ppAudioFile.name,
          buildPastPaperSeoSlug(next, 'listening-audio'),
          'akueb-listening-audio'
        );
        const uploaded = await uploadCatalogFile(ppAudioFile, {
          slugBase,
          category: 'listening-audio',
          scope: 'public',
        });
        next.audioKey = uploaded.key;
        next.audioName = uploaded.fileName;
        next.audioUrl = uploaded.url;
      }
      await saveCatalogPastPaper(next);
      setPpForm(emptyPastPaper());
      setPpPdfFile(null);
      setPpAudioFile(null);
      await refreshFilesMeta();
      await onChanged?.();
      onToast?.(
        next.fileUrl && next.fileUrl.startsWith('/files/')
          ? `Saved! Live SEO link: ${next.fileUrl}`
          : next.audioUrl && next.audioUrl.startsWith('/files/')
            ? `Saved! Audio link: ${next.audioUrl}`
            : ppForm.id
              ? 'Past Paper updated in database.'
              : 'New Past Paper added to website & database.'
      );
    } catch (err) {
      onToast?.(err?.message || 'Failed to upload or save past paper.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeletePastPaper(id) {
    await deleteCatalogPastPaper(id);
    if (ppForm.id === id) setPpForm(emptyPastPaper());
    await refreshFilesMeta();
    await onChanged?.();
    onToast?.('Past Paper removed.');
  }

  // Handlers: Resources
  async function handleSaveResource(e) {
    e.preventDefault();
    if (!resForm.title.trim()) return;
    setSaving(true);
    try {
      const next = { ...resForm };
      if (resPreviewFile) {
        const slugBase = pickBestDocSlug(
          resPreviewFile.name,
          `${next.title} ${next.grade || ''} preview`,
          'bna-resource-preview'
        );
        const uploaded = await uploadCatalogFile(resPreviewFile, {
          slugBase,
          category: 'resource-preview',
          scope: 'public',
        });
        next.previewKey = uploaded.key;
        next.previewFileName = uploaded.fileName;
        next.previewUrl = uploaded.url;
      }
      if (resFullFile) {
        const slugBase = pickBestDocSlug(
          resFullFile.name,
          `${next.title} ${next.grade || ''} full`,
          'bna-resource-full'
        );
        const uploaded = await uploadCatalogFile(resFullFile, {
          slugBase,
          category: 'resource-full',
          scope: 'protected',
        });
        next.fileKey = uploaded.key;
        next.fileName = uploaded.fileName;
        next.fileUrl = uploaded.url;
      }
      await saveCatalogResource(next);
      setResForm(emptyResource());
      setResPreviewFile(null);
      setResFullFile(null);
      await refreshFilesMeta();
      await onChanged?.();
      onToast?.(
        next.previewUrl && next.previewUrl.startsWith('/files/')
          ? `Saved! Preview SEO link: ${next.previewUrl}`
          : resForm.id
            ? 'Resource updated in database.'
            : 'New Resource added to website & database.'
      );
    } catch (err) {
      onToast?.(err?.message || 'Failed to upload or save resource.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteResource(id) {
    await deleteCatalogResource(id);
    if (resForm.id === id) setResForm(emptyResource());
    await refreshFilesMeta();
    await onChanged?.();
    onToast?.('Resource removed.');
  }

  // Handlers: Blueprints
  async function handleSaveBlueprint(e) {
    e.preventDefault();
    if (!bpForm.title.trim()) return;
    setSaving(true);
    try {
      const next = { ...bpForm };
      if (bpImageFile) {
        const slugBase = pickBestDocSlug(
          bpImageFile.name,
          `${next.title} ${next.grade || ''} cover`,
          'bna-blueprint-cover'
        );
        const uploaded = await uploadCatalogFile(bpImageFile, {
          slugBase,
          category: 'blueprint-cover',
          scope: 'public',
        });
        next.imageKey = uploaded.key;
        next.imageName = uploaded.fileName;
        next.image = uploaded.url;
        next.imageUrl = uploaded.url;
      }
      if (bpPreviewFile) {
        const slugBase = pickBestDocSlug(
          bpPreviewFile.name,
          `${next.title} ${next.grade || ''} ${next.edition || ''} preview`,
          'bna-blueprint-preview'
        );
        const uploaded = await uploadCatalogFile(bpPreviewFile, {
          slugBase,
          category: 'blueprint-preview',
          scope: 'public',
        });
        next.previewKey = uploaded.key;
        next.previewFileName = uploaded.fileName;
        next.previewUrl = uploaded.url;
        next.hasPreview = true;
      }
      if (bpFullFile) {
        const slugBase = pickBestDocSlug(
          bpFullFile.name,
          `${next.title} ${next.grade || ''} ${next.edition || ''} full`,
          'bna-blueprint-full'
        );
        const uploaded = await uploadCatalogFile(bpFullFile, {
          slugBase,
          category: 'blueprint-full',
          scope: 'protected',
        });
        next.fileKey = uploaded.key;
        next.fileName = uploaded.fileName;
        next.fileUrl = uploaded.url;
      }
      await saveCatalogBlueprint(next);
      setBpForm(emptyBlueprint());
      setBpImageFile(null);
      setBpPreviewFile(null);
      setBpFullFile(null);
      await refreshFilesMeta();
      await onChanged?.();
      onToast?.(
        next.previewUrl && next.previewUrl.startsWith('/files/')
          ? `Saved! Preview SEO link: ${next.previewUrl}`
          : bpForm.id
            ? 'Blueprint updated in database.'
            : 'New Blueprint added to website & database.'
      );
    } catch (err) {
      onToast?.(err?.message || 'Failed to upload or save blueprint.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteBlueprint(id) {
    await deleteCatalogBlueprint(id);
    if (bpForm.id === id) setBpForm(emptyBlueprint());
    await refreshFilesMeta();
    await onChanged?.();
    onToast?.('Blueprint removed.');
  }

  const isLocalOnlyUrl = (url, key) => Boolean(key) && (!url || String(url).startsWith('db://'));

  const localOnlyItems = useMemo(() => {
    const pp = pastPapers.filter(
      (p) => isLocalOnlyUrl(p.fileUrl, p.fileKey) || isLocalOnlyUrl(p.audioUrl, p.audioKey)
    );
    const res = resources.filter(
      (r) => isLocalOnlyUrl(r.previewUrl, r.previewKey) || isLocalOnlyUrl(r.fileUrl, r.fileKey)
    );
    const bp = blueprints.filter(
      (b) =>
        isLocalOnlyUrl(b.imageUrl || b.image, b.imageKey) ||
        isLocalOnlyUrl(b.previewUrl, b.previewKey) ||
        isLocalOnlyUrl(b.fileUrl, b.fileKey)
    );
    return { pp, res, bp, total: pp.length + res.length + bp.length };
  }, [pastPapers, resources, blueprints]);

  async function uploadIndexedDbKey(key, fallbackName, { slugBase, category, scope }) {
    const record = await getDbFile(key);
    if (!record || !record.buffer) return null;
    const blob = new Blob([record.buffer], {
      type: record.mimeType || 'application/octet-stream',
    });
    const file = new File([blob], record.name || fallbackName || key, {
      type: record.mimeType || 'application/octet-stream',
    });
    return uploadCatalogFile(file, { slugBase, category, scope });
  }

  async function handleMigrateLocalFilesToServer() {
    if (migrating || localOnlyItems.total === 0) return;
    setMigrating(true);
    let uploadedCount = 0;
    let missingCount = 0;
    try {
      let step = 0;
      for (const p of localOnlyItems.pp) {
        step += 1;
        setMigrateStatus(`Migrating item ${step} of ${localOnlyItems.total} (${p.subject} ${p.year})...`);
        const next = { ...p };
        let changed = false;
        if (isLocalOnlyUrl(p.fileUrl, p.fileKey)) {
          const uploaded = await uploadIndexedDbKey(p.fileKey, p.fileName, {
            slugBase: pickBestPastPaperSlug(p, p.fileName),
            category: p.paperCategory === 'model' ? 'model-paper' : 'past-paper',
            scope: 'public',
          });
          if (uploaded) {
            next.fileKey = uploaded.key;
            next.fileName = uploaded.fileName;
            next.fileUrl = uploaded.url;
            uploadedCount += 1;
            changed = true;
          } else {
            missingCount += 1;
          }
        }
        if (isLocalOnlyUrl(p.audioUrl, p.audioKey)) {
          const uploaded = await uploadIndexedDbKey(p.audioKey, p.audioName, {
            slugBase: pickBestDocSlug(
              p.audioName,
              buildPastPaperSeoSlug(p, 'listening-audio'),
              'akueb-listening-audio'
            ),
            category: 'listening-audio',
            scope: 'public',
          });
          if (uploaded) {
            next.audioKey = uploaded.key;
            next.audioName = uploaded.fileName;
            next.audioUrl = uploaded.url;
            uploadedCount += 1;
            changed = true;
          } else {
            missingCount += 1;
          }
        }
        if (changed) {
          await saveCatalogPastPaper(next);
        }
      }

      for (const r of localOnlyItems.res) {
        step += 1;
        setMigrateStatus(`Migrating item ${step} of ${localOnlyItems.total} (${r.title})...`);
        const next = { ...r };
        let changed = false;
        if (isLocalOnlyUrl(r.previewUrl, r.previewKey)) {
          const uploaded = await uploadIndexedDbKey(r.previewKey, r.previewFileName, {
            slugBase: pickBestDocSlug(
              r.previewFileName,
              `${r.title} ${r.grade || ''} preview`,
              'bna-resource-preview'
            ),
            category: 'resource-preview',
            scope: 'public',
          });
          if (uploaded) {
            next.previewKey = uploaded.key;
            next.previewFileName = uploaded.fileName;
            next.previewUrl = uploaded.url;
            uploadedCount += 1;
            changed = true;
          } else {
            missingCount += 1;
          }
        }
        if (isLocalOnlyUrl(r.fileUrl, r.fileKey)) {
          const uploaded = await uploadIndexedDbKey(r.fileKey, r.fileName, {
            slugBase: pickBestDocSlug(
              r.fileName,
              `${r.title} ${r.grade || ''} full`,
              'bna-resource-full'
            ),
            category: 'resource-full',
            scope: 'protected',
          });
          if (uploaded) {
            next.fileKey = uploaded.key;
            next.fileName = uploaded.fileName;
            next.fileUrl = uploaded.url;
            uploadedCount += 1;
            changed = true;
          } else {
            missingCount += 1;
          }
        }
        if (changed) {
          await saveCatalogResource(next);
        }
      }

      for (const b of localOnlyItems.bp) {
        step += 1;
        setMigrateStatus(`Migrating item ${step} of ${localOnlyItems.total} (${b.title})...`);
        const next = { ...b };
        let changed = false;
        if (isLocalOnlyUrl(b.imageUrl || b.image, b.imageKey)) {
          const uploaded = await uploadIndexedDbKey(b.imageKey, b.imageName, {
            slugBase: pickBestDocSlug(
              b.imageName,
              `${b.title} ${b.grade || ''} cover`,
              'bna-blueprint-cover'
            ),
            category: 'blueprint-cover',
            scope: 'public',
          });
          if (uploaded) {
            next.imageKey = uploaded.key;
            next.imageName = uploaded.fileName;
            next.image = uploaded.url;
            next.imageUrl = uploaded.url;
            uploadedCount += 1;
            changed = true;
          } else {
            missingCount += 1;
          }
        }
        if (isLocalOnlyUrl(b.previewUrl, b.previewKey)) {
          const uploaded = await uploadIndexedDbKey(b.previewKey, b.previewFileName, {
            slugBase: pickBestDocSlug(
              b.previewFileName,
              `${b.title} ${b.grade || ''} ${b.edition || ''} preview`,
              'bna-blueprint-preview'
            ),
            category: 'blueprint-preview',
            scope: 'public',
          });
          if (uploaded) {
            next.previewKey = uploaded.key;
            next.previewFileName = uploaded.fileName;
            next.previewUrl = uploaded.url;
            next.hasPreview = true;
            uploadedCount += 1;
            changed = true;
          } else {
            missingCount += 1;
          }
        }
        if (isLocalOnlyUrl(b.fileUrl, b.fileKey)) {
          const uploaded = await uploadIndexedDbKey(b.fileKey, b.fileName, {
            slugBase: pickBestDocSlug(
              b.fileName,
              `${b.title} ${b.grade || ''} ${b.edition || ''} full`,
              'bna-blueprint-full'
            ),
            category: 'blueprint-full',
            scope: 'protected',
          });
          if (uploaded) {
            next.fileKey = uploaded.key;
            next.fileName = uploaded.fileName;
            next.fileUrl = uploaded.url;
            uploadedCount += 1;
            changed = true;
          } else {
            missingCount += 1;
          }
        }
        if (changed) {
          await saveCatalogBlueprint(next);
        }
      }

      await refreshFilesMeta();
      await onChanged?.();
      if (missingCount > 0) {
        onToast?.(
          `Migrated ${uploadedCount} file(s) to permanent /files/ SEO links. ${missingCount} file(s) were not found in this browser — re-upload those from their Edit button.`
        );
      } else {
        onToast?.(`Migrated all ${uploadedCount} file(s) to permanent /files/ SEO links!`);
      }
    } catch (err) {
      if (err?.status === 404 || err?.isOffline) {
        onToast?.(
          'Live server upload endpoint (/api/admin/files/upload) is not deployed yet. Push & redeploy on Hostinger first, then click Migrate again.'
        );
      } else {
        onToast?.(err?.message || 'Migration stopped. Check your connection and try again.');
      }
    } finally {
      setMigrating(false);
      setMigrateStatus('');
    }
  }

  return (
    <div className="bna-form-stack">
      <div className="bna-page-heading" style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
        <div>
          <h1>Catalog &amp; Website Cards</h1>
          <p>
            Add or edit Past Papers, Resources, and Blueprints with uploaded PDFs, audio, and covers saved in the database.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {localOnlyItems.total > 0 && (
            <button
              type="button"
              className="bna-btn bna-btn-primary bna-btn-sm"
              disabled={migrating}
              onClick={handleMigrateLocalFilesToServer}
            >
              <i className={`fa-solid ${migrating ? 'fa-spinner fa-spin' : 'fa-link'}`} aria-hidden="true"></i>{' '}
              {migrating
                ? migrateStatus || 'Migrating...'
                : `Migrate ${localOnlyItems.total} Local File(s) to SEO Links`}
            </button>
          )}
          <button
            type="button"
            className="bna-btn bna-btn-secondary bna-btn-sm"
            onClick={async () => {
              try {
                const res = await syncDefaultCatalogToDb();
                const ins = res?.inserted || {};
                await onChanged?.();
                onToast?.(
                  `Synced to MySQL: +${ins.pastPapers || 0} Past Papers, +${ins.resources || 0} Resources, +${ins.blueprints || 0} Blueprints.`
                );
              } catch (err) {
                onToast?.(err?.message || 'Failed to sync starter cards into database.');
              }
            }}
          >
            <i className="fa-solid fa-cloud-arrow-up" aria-hidden="true"></i> Load Starter Cards into MySQL
          </button>
        </div>
      </div>

      {localOnlyItems.total > 0 && (
        <div
          className="bna-notice"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <strong>
              {localOnlyItems.total} item{localOnlyItems.total === 1 ? '' : 's'} still using temporary browser-only links (blob: / db://)
            </strong>
            <div className="bna-meta-line" style={{ marginTop: 4 }}>
              These PDFs only open in the browser where they were originally uploaded. Click{' '}
              <strong>Migrate to SEO Links</strong> to move them straight into MySQL with permanent{' '}
              <span className="bna-mono">/files/...pdf</span> links for all devices and Google Search.
            </div>
          </div>
          <button
            type="button"
            className="bna-btn bna-btn-primary bna-btn-sm"
            disabled={migrating}
            onClick={handleMigrateLocalFilesToServer}
          >
            <i className={`fa-solid ${migrating ? 'fa-spinner fa-spin' : 'fa-wand-magic-sparkles'}`} aria-hidden="true"></i>{' '}
            {migrating ? 'Migrating...' : 'Migrate to SEO Links Now'}
          </button>
        </div>
      )}

      {/* Live Catalog KPI Strip */}
      <div className="bna-kpi-row">
        <div className="bna-kpi-cell">
          <span className="bna-kpi-label">Past Papers</span>
          <span className="bna-kpi-value">{pastPapers.length}</span>
          <span className="bna-kpi-note">
            {pastPapers.filter((p) => p.status === 'ready' || p.status === 'available').length} available on site
          </span>
        </div>
        <div className="bna-kpi-cell">
          <span className="bna-kpi-label">Resources</span>
          <span className="bna-kpi-value">{resources.length}</span>
          <span className="bna-kpi-note">
            {resources.filter((r) => r.status === 'ready' || r.status === 'available').length} active store cards
          </span>
        </div>
        <div className="bna-kpi-cell">
          <span className="bna-kpi-label">Blueprints</span>
          <span className="bna-kpi-value">{blueprints.length}</span>
          <span className="bna-kpi-note">
            {blueprints.filter((b) => b.status === 'ready' || b.status === 'available').length} active blueprint cards
          </span>
        </div>
        <div className="bna-kpi-cell">
          <span className="bna-kpi-label">Database Files</span>
          <span className="bna-kpi-value">{filesMeta.length}</span>
          <span className="bna-kpi-note bna-mono">{formatBytes(totalDbBytes)} stored in DB</span>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="bna-tabs-bar" role="tablist" aria-label="Catalog Type">
        {[
          { id: 'past-papers', label: 'Past Papers', count: pastPapers.length },
          { id: 'resources', label: 'Resources', count: resources.length },
          { id: 'blueprints', label: 'Blueprints', count: blueprints.length },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={subTab === tab.id}
            className={`bna-tab-btn ${subTab === tab.id ? 'is-active' : ''}`}
            onClick={() => {
              setSubTab(tab.id);
              setSearch('');
              setGradeFilter('all');
              setStatusFilter('all');
            }}
          >
            <span>{tab.label}</span>
            <span className="bna-tab-count">{tab.count}</span>
          </button>
        ))}
      </div>

      {/* ==================== PAST PAPERS TAB ==================== */}
      {subTab === 'past-papers' && (
        <div className="bna-form-stack">
          <form className="bna-surface bna-form-stack" onSubmit={handleSavePastPaper}>
            <div className="bna-surface-head" style={{ marginBottom: 4 }}>
              <div>
                <h3>{ppForm.id ? 'Edit Past Paper Card' : 'Add New Past Paper Card'}</h3>
                <p>Published instantly to the /past-papers archive with PDF and optional listening audio.</p>
              </div>
              {ppForm.id && (
                <button
                  type="button"
                  className="bna-btn bna-btn-secondary bna-btn-sm"
                  onClick={() => {
                    setPpForm(emptyPastPaper());
                    setPpPdfFile(null);
                    setPpAudioFile(null);
                  }}
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="bna-grid-4">
              <div className="bna-field">
                <label htmlFor="pp-category">Category *</label>
                <select
                  id="pp-category"
                  className="bna-select"
                  value={ppForm.paperCategory || 'yearly'}
                  onChange={(e) => {
                    const nextCat = e.target.value;
                    setPpForm((prev) => ({
                      ...prev,
                      paperCategory: nextCat,
                      paperLabel:
                        nextCat === 'model' && prev.paperLabel === 'Unsolved Paper'
                          ? 'Model Paper'
                          : nextCat === 'yearly' && prev.paperLabel === 'Model Paper'
                            ? 'Unsolved Paper'
                            : prev.paperLabel,
                    }));
                  }}
                >
                  <option value="yearly">Yearly Past Paper</option>
                  <option value="model">Model Paper</option>
                </select>
              </div>

              <div className="bna-field">
                <label htmlFor="pp-grade">Grade *</label>
                <select
                  id="pp-grade"
                  className="bna-select"
                  value={ppForm.grade}
                  onChange={(e) => setPpForm({ ...ppForm, grade: e.target.value })}
                >
                  {GRADES.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>

              <div className="bna-field">
                <label htmlFor="pp-subject">Subject *</label>
                <input
                  id="pp-subject"
                  list="bna-subject-list"
                  className="bna-input"
                  required
                  value={ppForm.subject}
                  onChange={(e) => setPpForm({ ...ppForm, subject: e.target.value })}
                />
              </div>

              <div className="bna-field">
                <label htmlFor="pp-board">Board / Year *</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px', gap: 6 }}>
                  <input
                    id="pp-board"
                    list="bna-board-list"
                    className="bna-input"
                    required
                    value={ppForm.board}
                    onChange={(e) => setPpForm({ ...ppForm, board: e.target.value })}
                  />
                  <input
                    id="pp-year"
                    type="number"
                    min="2000"
                    max="2035"
                    className="bna-input bna-mono"
                    required
                    value={ppForm.year}
                    onChange={(e) => setPpForm({ ...ppForm, year: e.target.value })}
                  />
                </div>
              </div>
            </div>

            <div className="bna-grid-4">
              <div className="bna-field">
                <label htmlFor="pp-type">Paper Type *</label>
                <select
                  id="pp-type"
                  className="bna-select"
                  value={ppForm.paperType}
                  onChange={(e) => setPpForm({ ...ppForm, paperType: e.target.value })}
                >
                  <option value="Paper I">Paper I (MCQs only)</option>
                  <option value="Paper II">Paper II (CRQs &amp; ERQs)</option>
                </select>
              </div>

              <div className="bna-field">
                <label htmlFor="pp-label">Paper Label *</label>
                <input
                  id="pp-label"
                  className="bna-input"
                  required
                  placeholder="Unsolved Paper / Solved Paper"
                  value={ppForm.paperLabel}
                  onChange={(e) => setPpForm({ ...ppForm, paperLabel: e.target.value })}
                />
              </div>

              <div className="bna-field">
                <label htmlFor="pp-status">Visibility Status</label>
                <select
                  id="pp-status"
                  className="bna-select"
                  value={ppForm.status}
                  onChange={(e) => setPpForm({ ...ppForm, status: e.target.value })}
                >
                  <option value="available">Available</option>
                  <option value="coming_soon">Coming Soon</option>
                  <option value="hidden">Hidden</option>
                </select>
              </div>

              <div className="bna-field">
                <label htmlFor="pp-pages">Pages / Q-Count / Order</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
                  <input
                    id="pp-pages"
                    type="number"
                    min="0"
                    className="bna-input bna-mono"
                    placeholder="Pgs"
                    title="Total Pages"
                    value={ppForm.pages}
                    onChange={(e) => setPpForm({ ...ppForm, pages: e.target.value })}
                  />
                  <input
                    type="number"
                    min="0"
                    className="bna-input bna-mono"
                    placeholder="Qs"
                    title="Question Count"
                    value={ppForm.questionCount}
                    onChange={(e) => setPpForm({ ...ppForm, questionCount: e.target.value })}
                  />
                  <input
                    type="number"
                    className="bna-input bna-mono"
                    placeholder="#"
                    title="Sort Order"
                    value={ppForm.sortOrder}
                    onChange={(e) => setPpForm({ ...ppForm, sortOrder: e.target.value })}
                  />
                </div>
              </div>
            </div>

            <div className="bna-grid-2">
              <div className="bna-field">
                <label htmlFor="pp-pdf-file">Question Paper PDF (Saved in Database)</label>
                <input
                  id="pp-pdf-file"
                  type="file"
                  accept="application/pdf,.pdf"
                  className="bna-input"
                  onChange={(e) => setPpPdfFile(e.target.files?.[0] || null)}
                />
                {(ppPdfFile || ppForm.fileName) && (
                  <span className="bna-meta-line bna-mono">
                    {ppPdfFile
                      ? `Auto SEO Link: /files/${pickBestPastPaperSlug(ppForm, ppPdfFile.name)}.pdf (${formatBytes(ppPdfFile.size)})`
                      : `Stored: ${ppForm.fileName}`}
                  </span>
                )}
                {!ppPdfFile && ppForm.fileUrl && ppForm.fileUrl.startsWith('/files/') && (
                  <a
                    href={ppForm.fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bna-meta-line bna-mono"
                    style={{ textDecoration: 'underline' }}
                  >
                    Live SEO Link: {ppForm.fileUrl}
                  </a>
                )}
                {!ppPdfFile && !(ppForm.fileUrl && ppForm.fileUrl.startsWith('/files/')) && ppForm.subject && (
                  <span className="bna-meta-line bna-mono">
                    Auto SEO Link: /files/{pickBestPastPaperSlug(ppForm, ppForm.fileName)}.pdf
                  </span>
                )}
                <input
                  type="text"
                  className="bna-input bna-input-sm"
                  style={{ width: '100%' }}
                  placeholder="Auto-filled on upload, or paste external PDF URL"
                  value={ppForm.fileUrl}
                  onChange={(e) => setPpForm({ ...ppForm, fileUrl: e.target.value })}
                />
              </div>

              <div className="bna-field">
                <label htmlFor="pp-audio-file">Listening Audio MP3 (Optional — e.g. English Paper I)</label>
                <input
                  id="pp-audio-file"
                  type="file"
                  accept="audio/*,.mp3,.mpga,.mpeg,.wav,.ogg,.m4a,.aac"
                  className="bna-input"
                  onChange={(e) => setPpAudioFile(e.target.files?.[0] || null)}
                />
                {(ppAudioFile || ppForm.audioName) && (
                  <span className="bna-meta-line bna-mono">
                    {ppAudioFile
                      ? `Ready to save: ${ppAudioFile.name} (${formatBytes(ppAudioFile.size)})`
                      : `Stored: ${ppForm.audioName}`}
                  </span>
                )}
                <input
                  type="text"
                  className="bna-input bna-input-sm"
                  style={{ width: '100%' }}
                  placeholder="Or paste external audio URL (/audio/... or https://...)"
                  value={ppForm.audioUrl}
                  onChange={(e) => setPpForm({ ...ppForm, audioUrl: e.target.value })}
                />
              </div>
            </div>

            <div className="bna-toolbar-group" style={{ justifyContent: 'flex-end' }}>
              <button type="submit" className="bna-btn bna-btn-primary" disabled={saving}>
                <i className="fa-solid fa-floppy-disk" aria-hidden="true"></i>{' '}
                {saving ? 'Saving to Database...' : ppForm.id ? 'Update Past Paper' : 'Save Past Paper'}
              </button>
            </div>
          </form>

          <div className="bna-surface-flush">
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--p-border)' }}>
              <div className="bna-toolbar">
                <h3 style={{ margin: 0, fontFamily: 'var(--p-font-body)', fontSize: '1rem' }}>
                  Stored Past Papers ({filteredPastPapers.length})
                </h3>
                <div className="bna-toolbar-group">
                  <select className="bna-select bna-select-sm" value={paperCatFilter} onChange={(e) => setPaperCatFilter(e.target.value)}>
                    <option value="all">Yearly &amp; Model</option>
                    <option value="yearly">Yearly Past Papers</option>
                    <option value="model">Model Papers</option>
                  </select>
                  <select className="bna-select bna-select-sm" value={gradeFilter} onChange={(e) => setGradeFilter(e.target.value)}>
                    <option value="all">All Grades</option>
                    {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                  <select className="bna-select bna-select-sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                    <option value="all">All Statuses</option>
                    <option value="available">Available</option>
                    <option value="coming_soon">Coming Soon</option>
                    <option value="hidden">Hidden</option>
                  </select>
                  <input
                    type="search"
                    className="bna-input bna-input-sm bna-search-responsive"
                    placeholder="Search subject, board, year..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
              </div>
            </div>
            <div className="bna-table-wrap">
              <table className="bna-table">
                <thead>
                  <tr>
                    <th>Subject &amp; Paper</th>
                    <th>Grade</th>
                    <th>Board / Year</th>
                    <th>Database Files</th>
                    <th>Status</th>
                    <th className="is-num">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPastPapers.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <span className="bna-table-primary">{p.subject} — {p.paperType}</span>
                        <span className="bna-table-sub">
                          {p.paperCategory === 'model' ? 'Model Paper' : 'Yearly Past Paper'} · {p.paperLabel}
                        </span>
                      </td>
                      <td className="bna-table-primary">{p.grade}</td>
                      <td>
                        <span className="bna-mono">{p.year}</span>
                        <span className="bna-table-sub">{p.board}</span>
                      </td>
                      <td>
                        <div className="bna-toolbar-group">
                          {(() => {
                            const pdfHref = resolvePdfHref(p.fileKey, p.fileUrl);
                            if (pdfHref) {
                              return (
                                <a
                                  href={pdfHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="bna-btn bna-btn-secondary bna-btn-sm"
                                  style={{ textDecoration: 'none' }}
                                >
                                  <i className="fa-regular fa-file-pdf" aria-hidden="true"></i> PDF
                                </a>
                              );
                            }
                            if (p.fileKey || p.fileUrl) {
                              return (
                                <button
                                  type="button"
                                  className="bna-btn bna-btn-secondary bna-btn-sm"
                                  onClick={() => openStoredFilePreview(`${p.subject} ${p.paperType} (${p.year})`, p.fileKey, p.fileUrl, 'pdf')}
                                >
                                  <i className="fa-regular fa-file-pdf" aria-hidden="true"></i> PDF
                                </button>
                              );
                            }
                            return <span className="bna-meta-line">No PDF</span>;
                          })()}
                          {(p.audioKey || p.audioUrl) && (
                            <button
                              type="button"
                              className="bna-btn bna-btn-secondary bna-btn-sm"
                              onClick={() => openStoredFilePreview(`${p.subject} Listening Audio`, p.audioKey, p.audioUrl, 'audio')}
                            >
                              <i className="fa-solid fa-headphones" aria-hidden="true"></i> Audio
                            </button>
                          )}
                        </div>
                      </td>
                      <td>
                        <span className={`bna-status-text ${p.status === 'available' ? 'is-green' : p.status === 'hidden' ? 'is-muted' : 'is-amber'}`}>
                          {p.status === 'available' ? 'Available' : p.status === 'hidden' ? 'Hidden' : 'Coming Soon'}
                        </span>
                      </td>
                      <td className="is-num">
                        <div className="bna-toolbar-group" style={{ justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="bna-btn bna-btn-secondary bna-btn-sm"
                            onClick={() => {
                              setPpForm({ ...emptyPastPaper(), ...p });
                              setPpPdfFile(null);
                              setPpAudioFile(null);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="bna-btn bna-btn-danger bna-btn-sm"
                            onClick={() => handleDeletePastPaper(p.id)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredPastPapers.length === 0 && (
                    <tr>
                      <td colSpan={6} className="bna-empty-state">No past papers match the current filter.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== RESOURCES TAB ==================== */}
      {subTab === 'resources' && (
        <div className="bna-form-stack">
          <form className="bna-surface bna-form-stack" onSubmit={handleSaveResource}>
            <div className="bna-surface-head" style={{ marginBottom: 4 }}>
              <div>
                <h3>{resForm.id ? 'Edit Resource Card' : 'Add New Resource Card'}</h3>
                <p>Appears live on /resources with preview PDF, full PDF file stored in DB, and cart checkout.</p>
              </div>
              {resForm.id && (
                <button
                  type="button"
                  className="bna-btn bna-btn-secondary bna-btn-sm"
                  onClick={() => {
                    setResForm(emptyResource());
                    setResPreviewFile(null);
                    setResFullFile(null);
                  }}
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="bna-grid-3">
              <div className="bna-field">
                <label htmlFor="res-title">Card Title *</label>
                <input
                  id="res-title"
                  className="bna-input"
                  required
                  placeholder="e.g. Chapter 15 SLO Wise Solutions"
                  value={resForm.title}
                  onChange={(e) => setResForm({ ...resForm, title: e.target.value })}
                />
              </div>
              <div className="bna-field">
                <label htmlFor="res-cat">Category *</label>
                <select
                  id="res-cat"
                  className="bna-select"
                  value={resForm.category}
                  onChange={(e) => setResForm({ ...resForm, category: e.target.value })}
                >
                  {RESOURCE_CATS.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className="bna-field">
                <label htmlFor="res-grade">Grade *</label>
                <select
                  id="res-grade"
                  className="bna-select"
                  value={resForm.grade}
                  onChange={(e) => setResForm({ ...resForm, grade: e.target.value })}
                >
                  {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
              </div>
            </div>

            <div className="bna-grid-4">
              <div className="bna-field">
                <label htmlFor="res-sub">Subject *</label>
                <input
                  id="res-sub"
                  list="bna-subject-list"
                  className="bna-input"
                  required
                  value={resForm.subject}
                  onChange={(e) => setResForm({ ...resForm, subject: e.target.value })}
                />
              </div>
              <div className="bna-field">
                <label htmlFor="res-price">Price (PKR) *</label>
                <input
                  id="res-price"
                  type="number"
                  min="0"
                  className="bna-input bna-mono"
                  required
                  value={resForm.price}
                  onChange={(e) => setResForm({ ...resForm, price: e.target.value })}
                />
              </div>
              <div className="bna-field">
                <label htmlFor="res-pages">Pages</label>
                <input
                  id="res-pages"
                  type="number"
                  min="0"
                  className="bna-input bna-mono"
                  value={resForm.pages}
                  onChange={(e) => setResForm({ ...resForm, pages: e.target.value })}
                />
              </div>
              <div className="bna-field">
                <label htmlFor="res-status">Status</label>
                <select
                  id="res-status"
                  className="bna-select"
                  value={resForm.status}
                  onChange={(e) => setResForm({ ...resForm, status: e.target.value })}
                >
                  <option value="available">Available</option>
                  <option value="coming_soon">Coming Soon</option>
                  <option value="hidden">Hidden</option>
                </select>
              </div>
            </div>

            <div className="bna-grid-4">
              <div className="bna-field">
                <label htmlFor="res-rating">Rating (0–5)</label>
                <input
                  id="res-rating"
                  type="number"
                  step="0.1"
                  min="0"
                  max="5"
                  className="bna-input bna-mono"
                  value={resForm.rating}
                  onChange={(e) => setResForm({ ...resForm, rating: e.target.value })}
                />
              </div>
              <div className="bna-field">
                <label htmlFor="res-views">Views</label>
                <input
                  id="res-views"
                  type="number"
                  min="0"
                  className="bna-input bna-mono"
                  value={resForm.views}
                  onChange={(e) => setResForm({ ...resForm, views: e.target.value })}
                />
              </div>
              <div className="bna-field">
                <label htmlFor="res-pop">Popularity / Sort</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                  <input
                    id="res-pop"
                    type="number"
                    className="bna-input bna-mono"
                    title="Popularity score"
                    value={resForm.popularity}
                    onChange={(e) => setResForm({ ...resForm, popularity: e.target.value })}
                  />
                  <input
                    type="number"
                    className="bna-input bna-mono"
                    title="Sort order"
                    value={resForm.sortOrder}
                    onChange={(e) => setResForm({ ...resForm, sortOrder: e.target.value })}
                  />
                </div>
              </div>
              <div className="bna-field">
                <label htmlFor="res-ribbon">Ribbon / Featured</label>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input
                    id="res-ribbon"
                    className="bna-input"
                    placeholder="e.g. New / Top"
                    value={resForm.ribbon}
                    onChange={(e) => setResForm({ ...resForm, ribbon: e.target.value })}
                  />
                  <label className="bna-q-radio" title="Mark as Featured">
                    <input
                      type="checkbox"
                      checked={Boolean(resForm.featured)}
                      onChange={(e) => setResForm({ ...resForm, featured: e.target.checked })}
                    />
                    <span>Feat.</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="bna-field">
              <label htmlFor="res-desc">Description (stored in DB)</label>
              <textarea
                id="res-desc"
                className="bna-textarea"
                rows={2}
                placeholder="Syllabus coverage, included solved questions, or print notes..."
                value={resForm.description}
                onChange={(e) => setResForm({ ...resForm, description: e.target.value })}
              />
            </div>

            <div className="bna-grid-2">
              <div className="bna-field">
                <label htmlFor="res-preview-file">Sample Preview PDF (Saved in Database)</label>
                <input
                  id="res-preview-file"
                  type="file"
                  accept="application/pdf,.pdf"
                  className="bna-input"
                  onChange={(e) => setResPreviewFile(e.target.files?.[0] || null)}
                />
                {(resPreviewFile || resForm.previewFileName) && (
                  <span className="bna-meta-line bna-mono">
                    {resPreviewFile
                      ? `Auto SEO Link: /files/${pickBestDocSlug(resPreviewFile.name, `${resForm.title || 'resource'} ${resForm.grade || ''} preview`, 'bna-resource-preview')}.pdf (${formatBytes(resPreviewFile.size)})`
                      : `Stored: ${resForm.previewFileName}`}
                  </span>
                )}
                {!resPreviewFile && resForm.previewUrl && resForm.previewUrl.startsWith('/files/') && (
                  <a
                    href={resForm.previewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bna-meta-line bna-mono"
                    style={{ textDecoration: 'underline' }}
                  >
                    Live SEO Link: {resForm.previewUrl}
                  </a>
                )}
                {!resPreviewFile &&
                  !(resForm.previewUrl && resForm.previewUrl.startsWith('/files/')) &&
                  resForm.title && (
                    <span className="bna-meta-line bna-mono">
                      Auto SEO Link: /files/
                      {pickBestDocSlug(
                        resForm.previewFileName,
                        `${resForm.title} ${resForm.grade || ''} preview`,
                        'bna-resource-preview'
                      )}
                      .pdf
                    </span>
                  )}
                <input
                  type="text"
                  className="bna-input bna-input-sm"
                  style={{ width: '100%' }}
                  placeholder="Auto-filled on upload, or paste preview PDF URL"
                  value={resForm.previewUrl}
                  onChange={(e) => setResForm({ ...resForm, previewUrl: e.target.value })}
                />
              </div>

              <div className="bna-field">
                <label htmlFor="res-full-file">Full Resource PDF (Saved in DB &amp; Linked in Orders)</label>
                <input
                  id="res-full-file"
                  type="file"
                  accept="application/pdf,.pdf"
                  className="bna-input"
                  onChange={(e) => setResFullFile(e.target.files?.[0] || null)}
                />
                {(resFullFile || resForm.fileName) && (
                  <span className="bna-meta-line bna-mono">
                    {resFullFile
                      ? `Ready to save: ${resFullFile.name} (${formatBytes(resFullFile.size)})`
                      : `Stored: ${resForm.fileName}`}
                  </span>
                )}
                <input
                  type="text"
                  className="bna-input bna-input-sm"
                  style={{ width: '100%' }}
                  placeholder="Or paste full PDF URL"
                  value={resForm.fileUrl}
                  onChange={(e) => setResForm({ ...resForm, fileUrl: e.target.value })}
                />
              </div>
            </div>

            <div className="bna-toolbar-group" style={{ justifyContent: 'flex-end' }}>
              <button type="submit" className="bna-btn bna-btn-primary" disabled={saving}>
                <i className="fa-solid fa-floppy-disk" aria-hidden="true"></i>{' '}
                {saving ? 'Saving to Database...' : resForm.id ? 'Update Resource' : 'Save Resource'}
              </button>
            </div>
          </form>

          <div className="bna-surface-flush">
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--p-border)' }}>
              <div className="bna-toolbar">
                <h3 style={{ margin: 0, fontFamily: 'var(--p-font-body)', fontSize: '1rem' }}>
                  Stored Resources ({filteredResources.length})
                </h3>
                <div className="bna-toolbar-group">
                  <select className="bna-select bna-select-sm" value={gradeFilter} onChange={(e) => setGradeFilter(e.target.value)}>
                    <option value="all">All Grades</option>
                    {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                  <select className="bna-select bna-select-sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                    <option value="all">All Statuses</option>
                    <option value="available">Available</option>
                    <option value="coming_soon">Coming Soon</option>
                    <option value="hidden">Hidden</option>
                  </select>
                  <input
                    type="search"
                    className="bna-input bna-input-sm bna-search-responsive"
                    placeholder="Search title, category, subject..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
              </div>
            </div>
            <div className="bna-table-wrap">
              <table className="bna-table">
                <thead>
                  <tr>
                    <th>Title &amp; Category</th>
                    <th>Grade / Subject</th>
                    <th className="is-num">Price</th>
                    <th>Database Files</th>
                    <th>Status</th>
                    <th className="is-num">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredResources.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <span className="bna-table-primary">{r.title}</span>
                        <span className="bna-table-sub">
                          {r.category} · {r.pages} pgs · ★ {Number(r.rating || 0).toFixed(1)}
                        </span>
                      </td>
                      <td>
                        <span className="bna-table-primary">{r.grade}</span>
                        <span className="bna-table-sub">{r.subject}</span>
                      </td>
                      <td className="is-num">PKR {Number(r.price).toLocaleString()}</td>
                      <td>
                        <div className="bna-toolbar-group">
                          {(r.previewKey || r.previewUrl) && (() => {
                            const href = resolvePdfHref(r.previewKey, r.previewUrl);
                            return href ? (
                              <a
                                href={href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="bna-btn bna-btn-secondary bna-btn-sm"
                                style={{ textDecoration: 'none' }}
                              >
                                Preview
                              </a>
                            ) : (
                              <button
                                type="button"
                                className="bna-btn bna-btn-secondary bna-btn-sm"
                                onClick={() => openStoredFilePreview(`${r.title} (Preview)`, r.previewKey, r.previewUrl, 'pdf')}
                              >
                                Preview
                              </button>
                            );
                          })()}
                          {(r.fileKey || r.fileUrl) && (() => {
                            const href = resolvePdfHref(r.fileKey, r.fileUrl);
                            return href ? (
                              <a
                                href={href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="bna-btn bna-btn-secondary bna-btn-sm"
                                style={{ textDecoration: 'none' }}
                              >
                                Full PDF
                              </a>
                            ) : (
                              <button
                                type="button"
                                className="bna-btn bna-btn-secondary bna-btn-sm"
                                onClick={() => openStoredFilePreview(`${r.title} (Full PDF)`, r.fileKey, r.fileUrl, 'pdf')}
                              >
                                Full PDF
                              </button>
                            );
                          })()}
                          {!r.previewKey && !r.previewUrl && !r.fileKey && !r.fileUrl && (
                            <span className="bna-meta-line">No file</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <span className={`bna-status-text ${r.status === 'available' ? 'is-green' : r.status === 'hidden' ? 'is-muted' : 'is-amber'}`}>
                          {r.status === 'available' ? 'Available' : r.status === 'hidden' ? 'Hidden' : 'Coming Soon'}
                        </span>
                      </td>
                      <td className="is-num">
                        <div className="bna-toolbar-group" style={{ justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="bna-btn bna-btn-secondary bna-btn-sm"
                            onClick={() => {
                              setResForm({ ...emptyResource(), ...r });
                              setResPreviewFile(null);
                              setResFullFile(null);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="bna-btn bna-btn-danger bna-btn-sm"
                            onClick={() => handleDeleteResource(r.id)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredResources.length === 0 && (
                    <tr>
                      <td colSpan={6} className="bna-empty-state">No resources match the current filter.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== BLUEPRINTS TAB ==================== */}
      {subTab === 'blueprints' && (
        <div className="bna-form-stack">
          <form className="bna-surface bna-form-stack" onSubmit={handleSaveBlueprint}>
            <div className="bna-surface-head" style={{ marginBottom: 4 }}>
              <div>
                <h3>{bpForm.id ? 'Edit Blueprint Card' : 'Add New Blueprint Card'}</h3>
                <p>Published live to /blueprint with cover art, sample preview PDF, and full blueprint PDF in DB.</p>
              </div>
              {bpForm.id && (
                <button
                  type="button"
                  className="bna-btn bna-btn-secondary bna-btn-sm"
                  onClick={() => {
                    setBpForm(emptyBlueprint());
                    setBpImageFile(null);
                    setBpPreviewFile(null);
                    setBpFullFile(null);
                  }}
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="bna-grid-3">
              <div className="bna-field">
                <label htmlFor="bp-title">Blueprint Title *</label>
                <input
                  id="bp-title"
                  className="bna-input"
                  required
                  placeholder="e.g. Physics Blue Print"
                  value={bpForm.title}
                  onChange={(e) => setBpForm({ ...bpForm, title: e.target.value })}
                />
              </div>
              <div className="bna-field">
                <label htmlFor="bp-edition">Edition *</label>
                <input
                  id="bp-edition"
                  className="bna-input"
                  required
                  placeholder="2027 Edition"
                  value={bpForm.edition}
                  onChange={(e) => setBpForm({ ...bpForm, edition: e.target.value })}
                />
              </div>
              <div className="bna-field">
                <label htmlFor="bp-board">Board *</label>
                <input
                  id="bp-board"
                  list="bna-board-list"
                  className="bna-input"
                  required
                  value={bpForm.board}
                  onChange={(e) => setBpForm({ ...bpForm, board: e.target.value })}
                />
              </div>
            </div>

            <div className="bna-grid-4">
              <div className="bna-field">
                <label htmlFor="bp-grade">Grade / Class *</label>
                <select
                  id="bp-grade"
                  className="bna-select"
                  value={bpForm.grade}
                  onChange={(e) => setBpForm({ ...bpForm, grade: e.target.value })}
                >
                  {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
              </div>
              <div className="bna-field">
                <label htmlFor="bp-sub">Subject *</label>
                <input
                  id="bp-sub"
                  list="bna-subject-list"
                  className="bna-input"
                  required
                  value={bpForm.subject}
                  onChange={(e) => setBpForm({ ...bpForm, subject: e.target.value })}
                />
              </div>
              <div className="bna-field">
                <label htmlFor="bp-price">Price (PKR) *</label>
                <input
                  id="bp-price"
                  type="number"
                  min="0"
                  className="bna-input bna-mono"
                  required
                  value={bpForm.price}
                  onChange={(e) => setBpForm({ ...bpForm, price: e.target.value })}
                />
              </div>
              <div className="bna-field">
                <label htmlFor="bp-avail">Availability Label</label>
                <input
                  id="bp-avail"
                  className="bna-input"
                  placeholder="Available / Pre-Order"
                  value={bpForm.availability}
                  onChange={(e) => setBpForm({ ...bpForm, availability: e.target.value })}
                />
              </div>
            </div>

            <div className="bna-grid-4">
              <div className="bna-field">
                <label htmlFor="bp-theme">Cover Theme</label>
                <select
                  id="bp-theme"
                  className="bna-select"
                  value={bpForm.coverTheme}
                  onChange={(e) => setBpForm({ ...bpForm, coverTheme: e.target.value })}
                >
                  {BLUEPRINT_THEMES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div className="bna-field">
                <label htmlFor="bp-status">Visibility Status</label>
                <select
                  id="bp-status"
                  className="bna-select"
                  value={bpForm.status}
                  onChange={(e) => setBpForm({ ...bpForm, status: e.target.value })}
                >
                  <option value="available">Available</option>
                  <option value="coming_soon">Coming Soon</option>
                  <option value="hidden">Hidden</option>
                </select>
              </div>
              <div className="bna-field">
                <label htmlFor="bp-pages">Pages / Popularity / Sort</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
                  <input
                    id="bp-pages"
                    type="number"
                    min="0"
                    className="bna-input bna-mono"
                    title="Pages"
                    value={bpForm.pages}
                    onChange={(e) => setBpForm({ ...bpForm, pages: e.target.value })}
                  />
                  <input
                    type="number"
                    className="bna-input bna-mono"
                    title="Popularity"
                    value={bpForm.popularity}
                    onChange={(e) => setBpForm({ ...bpForm, popularity: e.target.value })}
                  />
                  <input
                    type="number"
                    className="bna-input bna-mono"
                    title="Sort order"
                    value={bpForm.sortOrder}
                    onChange={(e) => setBpForm({ ...bpForm, sortOrder: e.target.value })}
                  />
                </div>
              </div>
              <div className="bna-field" style={{ justifyContent: 'flex-end' }}>
                <div className="bna-toolbar-group" style={{ minHeight: 40 }}>
                  <label className="bna-q-radio">
                    <input
                      type="checkbox"
                      checked={Boolean(bpForm.featured)}
                      onChange={(e) => setBpForm({ ...bpForm, featured: e.target.checked })}
                    />
                    <span>Featured</span>
                  </label>
                  <label className="bna-q-radio">
                    <input
                      type="checkbox"
                      checked={Boolean(bpForm.hasPreview)}
                      onChange={(e) => setBpForm({ ...bpForm, hasPreview: e.target.checked })}
                    />
                    <span>Enable Preview</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="bna-field">
              <label htmlFor="bp-desc">Card Description *</label>
              <textarea
                id="bp-desc"
                className="bna-textarea"
                rows={2}
                required
                placeholder="Topical Solved Past Papers according to latest syllabus..."
                value={bpForm.description}
                onChange={(e) => setBpForm({ ...bpForm, description: e.target.value })}
              />
            </div>

            <div className="bna-grid-3">
              <div className="bna-field">
                <label htmlFor="bp-img-file">Cover Image (Saved in DB)</label>
                <input
                  id="bp-img-file"
                  type="file"
                  accept="image/*"
                  className="bna-input"
                  onChange={(e) => setBpImageFile(e.target.files?.[0] || null)}
                />
                {(bpImageFile || bpForm.imageName) && (
                  <span className="bna-meta-line bna-mono">
                    {bpImageFile
                      ? `Ready: ${bpImageFile.name}`
                      : `Stored: ${bpForm.imageName}`}
                  </span>
                )}
                <input
                  type="text"
                  className="bna-input bna-input-sm"
                  style={{ width: '100%' }}
                  placeholder="Or image URL"
                  value={bpForm.image}
                  onChange={(e) => setBpForm({ ...bpForm, image: e.target.value })}
                />
              </div>

              <div className="bna-field">
                <label htmlFor="bp-preview-file">Preview PDF (Saved in DB)</label>
                <input
                  id="bp-preview-file"
                  type="file"
                  accept="application/pdf,.pdf"
                  className="bna-input"
                  onChange={(e) => setBpPreviewFile(e.target.files?.[0] || null)}
                />
                {(bpPreviewFile || bpForm.previewFileName) && (
                  <span className="bna-meta-line bna-mono">
                    {bpPreviewFile
                      ? `Auto SEO Link: /files/${pickBestDocSlug(bpPreviewFile.name, `${bpForm.title || 'blueprint'} ${bpForm.grade || ''} ${bpForm.edition || ''} preview`, 'bna-blueprint-preview')}.pdf (${formatBytes(bpPreviewFile.size)})`
                      : `Stored: ${bpForm.previewFileName}`}
                  </span>
                )}
                {!bpPreviewFile && bpForm.previewUrl && bpForm.previewUrl.startsWith('/files/') && (
                  <a
                    href={bpForm.previewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bna-meta-line bna-mono"
                    style={{ textDecoration: 'underline' }}
                  >
                    Live SEO Link: {bpForm.previewUrl}
                  </a>
                )}
                {!bpPreviewFile &&
                  !(bpForm.previewUrl && bpForm.previewUrl.startsWith('/files/')) &&
                  bpForm.title && (
                    <span className="bna-meta-line bna-mono">
                      Auto SEO Link: /files/
                      {pickBestDocSlug(
                        bpForm.previewFileName,
                        `${bpForm.title} ${bpForm.grade || ''} ${bpForm.edition || ''} preview`,
                        'bna-blueprint-preview'
                      )}
                      .pdf
                    </span>
                  )}
                <input
                  type="text"
                  className="bna-input bna-input-sm"
                  style={{ width: '100%' }}
                  placeholder="Or preview URL"
                  value={bpForm.previewUrl}
                  onChange={(e) => setBpForm({ ...bpForm, previewUrl: e.target.value })}
                />
              </div>

              <div className="bna-field">
                <label htmlFor="bp-full-file">Full Blueprint PDF (DB &amp; Orders)</label>
                <input
                  id="bp-full-file"
                  type="file"
                  accept="application/pdf,.pdf"
                  className="bna-input"
                  onChange={(e) => setBpFullFile(e.target.files?.[0] || null)}
                />
                {(bpFullFile || bpForm.fileName) && (
                  <span className="bna-meta-line bna-mono">
                    {bpFullFile
                      ? `Ready: ${bpFullFile.name}`
                      : `Stored: ${bpForm.fileName}`}
                  </span>
                )}
                <input
                  type="text"
                  className="bna-input bna-input-sm"
                  style={{ width: '100%' }}
                  placeholder="Or full PDF URL"
                  value={bpForm.fileUrl}
                  onChange={(e) => setBpForm({ ...bpForm, fileUrl: e.target.value })}
                />
              </div>
            </div>

            <div className="bna-toolbar-group" style={{ justifyContent: 'flex-end' }}>
              <button type="submit" className="bna-btn bna-btn-primary" disabled={saving}>
                <i className="fa-solid fa-floppy-disk" aria-hidden="true"></i>{' '}
                {saving ? 'Saving to Database...' : bpForm.id ? 'Update Blueprint' : 'Save Blueprint'}
              </button>
            </div>
          </form>

          <div className="bna-surface-flush">
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--p-border)' }}>
              <div className="bna-toolbar">
                <h3 style={{ margin: 0, fontFamily: 'var(--p-font-body)', fontSize: '1rem' }}>
                  Stored Blueprints ({filteredBlueprints.length})
                </h3>
                <div className="bna-toolbar-group">
                  <select className="bna-select bna-select-sm" value={gradeFilter} onChange={(e) => setGradeFilter(e.target.value)}>
                    <option value="all">All Grades</option>
                    {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                  <select className="bna-select bna-select-sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                    <option value="all">All Statuses</option>
                    <option value="available">Available</option>
                    <option value="coming_soon">Coming Soon</option>
                    <option value="hidden">Hidden</option>
                  </select>
                  <input
                    type="search"
                    className="bna-input bna-input-sm bna-search-responsive"
                    placeholder="Search title, board, edition..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
              </div>
            </div>
            <div className="bna-table-wrap">
              <table className="bna-table">
                <thead>
                  <tr>
                    <th>Blueprint &amp; Edition</th>
                    <th>Board / Grade</th>
                    <th className="is-num">Price</th>
                    <th>Database Files</th>
                    <th>Status</th>
                    <th className="is-num">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBlueprints.map((b) => (
                    <tr key={b.id}>
                      <td>
                        <span className="bna-table-primary">{b.title}</span>
                        <span className="bna-table-sub">{b.edition} · {b.subject}</span>
                      </td>
                      <td>
                        <span className="bna-table-primary">{b.board}</span>
                        <span className="bna-table-sub">{b.grade}</span>
                      </td>
                      <td className="is-num">Rs {Number(b.price).toLocaleString()}</td>
                      <td>
                        <div className="bna-toolbar-group">
                          {b.imageKey && (
                            <button
                              type="button"
                              className="bna-btn bna-btn-secondary bna-btn-sm"
                              onClick={() => openStoredFilePreview(`${b.title} (Cover)`, b.imageKey, b.image, 'image')}
                            >
                              Cover
                            </button>
                          )}
                          {(b.previewKey || b.previewUrl) && (() => {
                            const href = resolvePdfHref(b.previewKey, b.previewUrl);
                            return href ? (
                              <a
                                href={href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="bna-btn bna-btn-secondary bna-btn-sm"
                                style={{ textDecoration: 'none' }}
                              >
                                Preview
                              </a>
                            ) : (
                              <button
                                type="button"
                                className="bna-btn bna-btn-secondary bna-btn-sm"
                                onClick={() => openStoredFilePreview(`${b.title} (Preview)`, b.previewKey, b.previewUrl, 'pdf')}
                              >
                                Preview
                              </button>
                            );
                          })()}
                          {(b.fileKey || b.fileUrl) && (() => {
                            const href = resolvePdfHref(b.fileKey, b.fileUrl);
                            return href ? (
                              <a
                                href={href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="bna-btn bna-btn-secondary bna-btn-sm"
                                style={{ textDecoration: 'none' }}
                              >
                                Full PDF
                              </a>
                            ) : (
                              <button
                                type="button"
                                className="bna-btn bna-btn-secondary bna-btn-sm"
                                onClick={() => openStoredFilePreview(`${b.title} (Full PDF)`, b.fileKey, b.fileUrl, 'pdf')}
                              >
                                Full PDF
                              </button>
                            );
                          })()}
                          {!b.imageKey && !b.previewKey && !b.previewUrl && !b.fileKey && !b.fileUrl && (
                            <span className="bna-meta-line">Default art</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <span className={`bna-status-text ${b.status === 'available' ? 'is-green' : b.status === 'hidden' ? 'is-muted' : 'is-amber'}`}>
                          {b.availability || b.status}
                        </span>
                      </td>
                      <td className="is-num">
                        <div className="bna-toolbar-group" style={{ justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="bna-btn bna-btn-secondary bna-btn-sm"
                            onClick={() => {
                              setBpForm({ ...emptyBlueprint(), ...b });
                              setBpImageFile(null);
                              setBpPreviewFile(null);
                              setBpFullFile(null);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="bna-btn bna-btn-danger bna-btn-sm"
                            onClick={() => handleDeleteBlueprint(b.id)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredBlueprints.length === 0 && (
                    <tr>
                      <td colSpan={6} className="bna-empty-state">No blueprints match the current filter.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Shared datalists */}
      <datalist id="bna-subject-list">
        {SUBJECTS.map((s) => <option key={s} value={s} />)}
      </datalist>
      <datalist id="bna-board-list">
        {BOARDS.map((b) => <option key={b} value={b} />)}
      </datalist>

      {/* Inline File Preview Modal (PDF / Audio / Image) */}
      {previewModal && (
        <div className="bna-modal-backdrop" onClick={closePreview}>
          <div className="bna-modal is-wide" onClick={(e) => e.stopPropagation()}>
            <div className="bna-toolbar">
              <h3>{previewModal.title}</h3>
              <div className="bna-toolbar-group">
                {!previewModal.isImage && !previewModal.isAudio && (
                  <a
                    href={previewModal.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bna-btn bna-btn-secondary bna-btn-sm"
                    style={{ textDecoration: 'none' }}
                  >
                    <i className="fa-solid fa-up-right-from-square" aria-hidden="true"></i> Open in New Tab
                  </a>
                )}
                <a
                  href={previewModal.url}
                  download={previewModal.title.replace(/[^a-z0-9-_]+/gi, '-')}
                  className="bna-btn bna-btn-secondary bna-btn-sm"
                >
                  <i className="fa-solid fa-download" aria-hidden="true"></i> Download
                </a>
                <button type="button" className="bna-btn bna-btn-primary bna-btn-sm" onClick={closePreview}>
                  Close
                </button>
              </div>
            </div>
            {previewModal.isImage ? (
              <img
                src={previewModal.url}
                alt={previewModal.title}
                style={{ width: '100%', maxHeight: '70vh', objectFit: 'contain', borderRadius: 8 }}
              />
            ) : previewModal.isAudio ? (
              <audio controls src={previewModal.url} style={{ width: '100%' }} />
            ) : (
              <iframe
                src={previewModal.url}
                title={previewModal.title}
                style={{ width: '100%', height: '68vh', border: '1px solid var(--p-border)', borderRadius: 8 }}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
