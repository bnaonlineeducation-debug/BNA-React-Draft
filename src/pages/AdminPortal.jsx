import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { clearActiveSession, getActiveSession } from '../utils/authSession';
import {
  approveEnrollmentRequest,
  createClassAssignment,
  createTeacherAccount,
  enrollStudentInClass,
  exportLocalDbSnapshot,
  fetchAdminOverview,
  removeStudentFromClass,
  syncDefaultCatalogToDb,
  updateResourceOrderStatus,
} from '../utils/bnaApi';
import { BarColumnChart, DonutRingChart } from '../BNAComponents/PortalCharts';
import AdminCatalogManager from '../BNAComponents/AdminCatalogManager';
import AdminEditorialControl from '../BNAComponents/AdminEditorialControl';
import AdminSeoSettings from '../BNAComponents/AdminSeoSettings';
import { formatBytes, getDbFileObjectUrl, listDbFilesMeta } from '../utils/bnaCatalogStore';
import { buildOrderPdfBlobUrl, downloadOrderPdf } from '../utils/generateOrderPdf';
import executiveConsoleBanner from '../assets/images/executive_console_banner_1798445444934.jpg';
import '../styles/Portals.css';

const NAV_GROUPS = [
  {
    label: 'Administration',
    items: [
      { id: 'overview', label: 'Overview', icon: 'fa-chart-pie' },
      { id: 'enrollments', label: 'Enrollments', icon: 'fa-user-check' },
      { id: 'orders', label: 'Orders', icon: 'fa-box-open' },
    ],
  },
  {
    label: 'Academics',
    items: [
      { id: 'teachers', label: 'Faculty & Teachers', icon: 'fa-chalkboard-user' },
      { id: 'classes', label: 'Classes & Rosters', icon: 'fa-layer-group' },
      { id: 'quizzes', label: 'Quiz Analytics', icon: 'fa-square-poll-vertical' },
    ],
  },
  {
    label: 'Content',
    items: [
      { id: 'catalog', label: 'Catalog & Cards', icon: 'fa-folder-plus' },
      { id: 'editorial', label: 'Editorial Studio', icon: 'fa-pen-nib' },
    ],
  },
  {
    label: 'System',
    items: [
      { id: 'seo', label: 'SEO & Settings', icon: 'fa-magnifying-glass-chart' },
      { id: 'database', label: 'Database & Export', icon: 'fa-database' },
    ],
  },
];

function downloadTextFile(filename, content, mimeType = 'text/plain') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function escapeCsvCell(val) {
  const s = String(val ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

function generateStudentCredentials() {
  return {
    bnaId: `BNA-26-${Math.floor(1000 + Math.random() * 9000)}`,
    password: `Bna@${Math.floor(1000 + Math.random() * 9000)}`,
  };
}

const STANDARD_GRADES = ['SSC I', 'SSC II', 'HSSC I', 'HSSC II', 'ECAT', 'MDCAT'];
const KNOWN_SUBJECTS = [
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'Computer Science',
  'English',
  'Urdu',
  'Islamiat',
  'Pakistan Studies',
];

function parseOrderItems(ord) {
  if (Array.isArray(ord.items_json)) return ord.items_json;
  try {
    const parsed = JSON.parse(ord.items_json || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getOrderSubjects(ord) {
  const subjects = new Set();
  const items = parseOrderItems(ord);
  items.forEach((it) => {
    if (it.subject && String(it.subject).trim()) {
      subjects.add(String(it.subject).trim());
      return;
    }
    const title = String(it.title || '').toLowerCase();
    if (title.includes('math')) subjects.add('Mathematics');
    else if (title.includes('physic')) subjects.add('Physics');
    else if (title.includes('chem')) subjects.add('Chemistry');
    else if (title.includes('bio')) subjects.add('Biology');
    else if (title.includes('computer')) subjects.add('Computer Science');
    else if (title.includes('english')) subjects.add('English');
    else if (title.includes('urdu')) subjects.add('Urdu');
  });
  return Array.from(subjects);
}

function getOrderGrades(ord) {
  const grades = new Set();
  if (ord.grade && String(ord.grade).trim()) grades.add(String(ord.grade).trim());
  if (ord.student_class && String(ord.student_class).trim()) grades.add(String(ord.student_class).trim());
  parseOrderItems(ord).forEach((it) => {
    if (it.grade && String(it.grade).trim()) grades.add(String(it.grade).trim());
  });
  return Array.from(grades);
}

export default function AdminPortal() {
  const navigate = useNavigate();
  const [session] = useState(() => getActiveSession());

  const [section, setSection] = useState('overview');
  const [db, setDb] = useState({
    enrollments: [],
    orders: [],
    users: [],
    classes: [],
    classStudents: [],
    quizzes: [],
    quizAttempts: [],
    attendance: [],
    marks: [],
    pastPapers: [],
    resources: [],
    blueprints: [],
    blogCreators: [],
    blogPosts: [],
    siteSettings: null,
    seoRoutes: [],
  });
  const [dbFilesMeta, setDbFilesMeta] = useState([]);
  const [orderPdfPreview, setOrderPdfPreview] = useState(null); // { order, url, filename, linkedFiles }
  const [toast, setToast] = useState('');
  const [loadError, setLoadError] = useState('');
  const [dbWarnings, setDbWarnings] = useState([]);
  const [emailConfigured, setEmailConfigured] = useState(true);

  // Search & Filters
  const [enrSearch, setEnrSearch] = useState('');
  const [enrFilter, setEnrFilter] = useState('all');
  const [enrGradeFilter, setEnrGradeFilter] = useState('all');
  const [ordSearch, setOrdSearch] = useState('');
  const [ordFilter, setOrdFilter] = useState('all');
  const [ordGradeFilter, setOrdGradeFilter] = useState('all');
  const [ordSubjectFilter, setOrdSubjectFilter] = useState('all');

  // Approval Modal
  const [selectedEnr, setSelectedEnr] = useState(null);
  const [bnaIdInput, setBnaIdInput] = useState('');
  const [studentPassInput, setStudentPassInput] = useState('');
  const [assignClassCode, setAssignClassCode] = useState('');
  const [emailNote, setEmailNote] = useState(
    'Welcome to Brilliance Nexus Academy. Use the BNA ID and password below to sign in at our Student Portal.'
  );
  const [lastIssuedCreds, setLastIssuedCreds] = useState(null);

  // Forms
  const [teacherForm, setTeacherForm] = useState({
    teacherId: '',
    fullName: '',
    email: '',
    password: '',
    department: 'Mathematics',
  });

  const [classForm, setClassForm] = useState({
    classCode: '',
    title: '',
    grade: 'SSC II',
    subject: 'Mathematics',
    teacherAccountId: '',
    scheduleText: '',
  });

  const [assignStudentForm, setAssignStudentForm] = useState({
    classCode: '',
    studentAccountId: '',
  });

  async function loadAll() {
    try {
      const [res, files] = await Promise.all([fetchAdminOverview(), listDbFilesMeta()]);
      setLoadError('');
      setDbWarnings(Array.isArray(res.warnings) ? res.warnings : []);
      if (typeof res.emailConfigured === 'boolean') setEmailConfigured(res.emailConfigured);
      setDb({
        enrollments: res.enrollments || [],
        orders: res.orders || [],
        users: res.users || [],
        classes: res.classes || [],
        classStudents: res.classStudents || [],
        quizzes: res.quizzes || [],
        quizAttempts: res.quizAttempts || [],
        attendance: res.attendance || [],
        marks: res.marks || [],
        pastPapers: res.pastPapers || [],
        resources: res.resources || [],
        blueprints: res.blueprints || [],
        blogCreators: res.blogCreators || [],
        blogPosts: res.blogPosts || [],
        siteSettings: res.siteSettings || null,
        seoRoutes: res.seoRoutes || [],
      });
      setDbFilesMeta(files || []);
    } catch (err) {
      setLoadError(err?.message || 'Unable to load live database records.');
    }
  }

  useEffect(() => {
    if (!session || session.role !== 'admin') {
      navigate('/account', { replace: true });
      return;
    }
    let cancelled = false;
    Promise.all([fetchAdminOverview(), listDbFilesMeta()])
      .then(([res, files]) => {
        if (cancelled) return;
        setLoadError('');
        setDbWarnings(Array.isArray(res.warnings) ? res.warnings : []);
        if (typeof res.emailConfigured === 'boolean') setEmailConfigured(res.emailConfigured);
        setDb({
          enrollments: res.enrollments || [],
          orders: res.orders || [],
          users: res.users || [],
          classes: res.classes || [],
          classStudents: res.classStudents || [],
          quizzes: res.quizzes || [],
          quizAttempts: res.quizAttempts || [],
          attendance: res.attendance || [],
          marks: res.marks || [],
          pastPapers: res.pastPapers || [],
          resources: res.resources || [],
          blueprints: res.blueprints || [],
          blogCreators: res.blogCreators || [],
          blogPosts: res.blogPosts || [],
          siteSettings: res.siteSettings || null,
          seoRoutes: res.seoRoutes || [],
        });
        setDbFilesMeta(files || []);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err?.message || 'Unable to load live database records.');
      });
    return () => {
      cancelled = true;
    };
  }, [session, navigate]);

  function showToast(msg) {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  }

  const teachers = useMemo(() => db.users.filter((u) => u.role === 'teacher'), [db.users]);
  const students = useMemo(() => db.users.filter((u) => u.role === 'student'), [db.users]);

  const pendingEnrollments = useMemo(
    () => db.enrollments.filter((e) => e.status === 'pending'),
    [db.enrollments]
  );
  const approvedEnrollments = useMemo(
    () => db.enrollments.filter((e) => e.status === 'approved'),
    [db.enrollments]
  );

  const totalRevenue = useMemo(
    () => db.orders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0),
    [db.orders]
  );

  const enrollmentGradeOptions = useMemo(() => {
    const set = new Set(STANDARD_GRADES);
    db.enrollments.forEach((e) => {
      const g = e.grade || e.current_class;
      if (g) set.add(String(g).trim());
    });
    return Array.from(set);
  }, [db.enrollments]);

  const orderGradeOptions = useMemo(() => {
    const set = new Set(STANDARD_GRADES);
    db.orders.forEach((o) => getOrderGrades(o).forEach((g) => set.add(g)));
    return Array.from(set);
  }, [db.orders]);

  const orderSubjectOptions = useMemo(() => {
    const set = new Set(KNOWN_SUBJECTS);
    db.orders.forEach((o) => getOrderSubjects(o).forEach((s) => set.add(s)));
    return Array.from(set);
  }, [db.orders]);

  const filteredEnrollments = useMemo(() => {
    const q = enrSearch.trim().toLowerCase();
    return db.enrollments.filter((enr) => {
      if (enrFilter !== 'all' && enr.status !== enrFilter) return false;
      const enrGrade = String(enr.grade || enr.current_class || '').trim();
      if (enrGradeFilter !== 'all' && enrGrade !== enrGradeFilter) return false;
      if (!q) return true;
      return (
        String(enr.full_name || enr.student_name || '').toLowerCase().includes(q) ||
        String(enr.email || '').toLowerCase().includes(q) ||
        String(enr.request_ref || enr.application_no || '').toLowerCase().includes(q) ||
        String(enr.assigned_bna_id || enr.bna_id || '').toLowerCase().includes(q) ||
        enrGrade.toLowerCase().includes(q)
      );
    });
  }, [db.enrollments, enrSearch, enrFilter, enrGradeFilter]);

  const filteredOrders = useMemo(() => {
    const q = ordSearch.trim().toLowerCase();
    return db.orders.filter((ord) => {
      if (ordFilter !== 'all' && ord.order_status !== ordFilter) return false;
      const grades = getOrderGrades(ord);
      const subjects = getOrderSubjects(ord);
      if (ordGradeFilter !== 'all' && !grades.includes(ordGradeFilter)) return false;
      if (ordSubjectFilter !== 'all' && !subjects.includes(ordSubjectFilter)) return false;
      if (!q) return true;
      return (
        String(ord.order_id || ord.order_no || '').toLowerCase().includes(q) ||
        String(ord.student_name || ord.full_name || '').toLowerCase().includes(q) ||
        String(ord.whatsapp || '').toLowerCase().includes(q) ||
        subjects.some((s) => s.toLowerCase().includes(q)) ||
        grades.some((g) => g.toLowerCase().includes(q))
      );
    });
  }, [db.orders, ordSearch, ordFilter, ordGradeFilter, ordSubjectFilter]);

  const quizChartData = useMemo(() => {
    return db.quizzes.map((quiz) => {
      const attempts = db.quizAttempts.filter((a) => a.quiz_id === quiz.id);
      const avg =
        attempts.length > 0
          ? Math.round(attempts.reduce((s, a) => s + Number(a.percentage || 0), 0) / attempts.length)
          : 0;
      return {
        label: quiz.title,
        value: avg,
        meta: `${attempts.length} attempt(s)`,
      };
    });
  }, [db.quizzes, db.quizAttempts]);

  if (!session || session.role !== 'admin') return null;

  const activeNavMeta =
    NAV_GROUPS.flatMap((g) => g.items.map((item) => ({ ...item, group: g.label }))).find(
      (i) => i.id === section
    ) || { label: 'Overview', group: 'Administration' };

  function countForNav(id) {
    if (id === 'enrollments') return pendingEnrollments.length || db.enrollments.length;
    if (id === 'orders') return db.orders.length;
    if (id === 'teachers') return teachers.length;
    if (id === 'classes') return db.classes.length;
    if (id === 'quizzes') return db.quizzes.length;
    if (id === 'catalog') return db.pastPapers.length + db.resources.length + db.blueprints.length;
    if (id === 'editorial') return db.blogCreators.length;
    return null;
  }

  function findLinkedCatalogFiles(ord) {
    const items = parseOrderItems(ord);
    const catalogAll = [...(db.resources || []), ...(db.blueprints || [])];
    const links = [];
    items.forEach((it) => {
      const itTitle = String(it.title || '').toLowerCase();
      const matched = catalogAll.find(
        (c) =>
          (it.id && c.id === it.id) ||
          (c.title && itTitle.includes(String(c.title).toLowerCase()))
      );
      if (matched && (matched.fileKey || matched.fileUrl || matched.previewKey || matched.previewUrl)) {
        links.push({
          title: matched.title,
          key: matched.fileKey || matched.previewKey || '',
          url: matched.fileUrl || matched.previewUrl || '',
          label: matched.fileKey || matched.fileUrl ? 'Full PDF' : 'Preview PDF',
        });
      }
    });
    return links;
  }

  function openOrderPdfModal(ord) {
    if (orderPdfPreview?.url) {
      URL.revokeObjectURL(orderPdfPreview.url);
    }
    const { url, filename } = buildOrderPdfBlobUrl(ord);
    setOrderPdfPreview({
      order: ord,
      url,
      filename,
      linkedFiles: findLinkedCatalogFiles(ord),
    });
  }

  function closeOrderPdfModal() {
    if (orderPdfPreview?.url) {
      URL.revokeObjectURL(orderPdfPreview.url);
    }
    setOrderPdfPreview(null);
  }

  async function openLinkedPdf(link) {
    let url = link.url || '';
    if (link.key) {
      const objUrl = await getDbFileObjectUrl(link.key);
      if (objUrl) url = objUrl;
    }
    if (!url) {
      showToast('Attached PDF file not found.');
      return;
    }
    const a = document.createElement('a');
    a.href = url;
    a.download = `${link.title.replace(/[^a-z0-9-_]+/gi, '-')}.pdf`;
    a.click();
    if (link.key) setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  function openApprovalModal(enr) {
    const creds = generateStudentCredentials();
    setSelectedEnr(enr);
    setBnaIdInput(creds.bnaId);
    setStudentPassInput(creds.password);
    setAssignClassCode(db.classes[0]?.class_code || '');
  }

  async function handleApproveStudent(e) {
    e.preventDefault();
    if (!selectedEnr) return;
    try {
      const res = await approveEnrollmentRequest(selectedEnr.id, {
        bnaId: bnaIdInput,
        password: studentPassInput,
        classCode: assignClassCode,
        customMessage: emailNote,
      });
      setLastIssuedCreds({
        name: selectedEnr.full_name,
        email: selectedEnr.email,
        bnaId: res.bnaId,
        password: res.password || studentPassInput,
        emailed: Boolean(res.emailed),
      });
      setSelectedEnr(null);
      await loadAll();
      showToast(
        res.emailed
          ? `Issued ${res.bnaId} & emailed login invitation to ${selectedEnr.email}!`
          : `Issued ${res.bnaId} for ${selectedEnr.full_name}. (Configure SMTP env vars for auto-email, or click Compose in Gmail.)`
      );
    } catch (err) {
      showToast(err?.message || 'Could not approve enrollment.');
    }
  }

  async function handleCreateTeacher(e) {
    e.preventDefault();
    if (!teacherForm.fullName || !teacherForm.email || !teacherForm.password) return;
    const res = await createTeacherAccount(teacherForm);
    setTeacherForm({ teacherId: '', fullName: '', email: '', password: '', department: 'Mathematics' });
    await loadAll();
    showToast(`Created faculty account ${res.accountId}.`);
  }

  async function handleCreateClass(e) {
    e.preventDefault();
    if (!classForm.title || !classForm.teacherAccountId) return;
    const res = await createClassAssignment(classForm);
    setClassForm({
      classCode: '',
      title: '',
      grade: 'SSC II',
      subject: 'Mathematics',
      teacherAccountId: '',
      scheduleText: '',
    });
    await loadAll();
    showToast(`Class ${res.classCode} created.`);
  }

  async function handleEnrollStudentInClass(e) {
    e.preventDefault();
    if (!assignStudentForm.classCode || !assignStudentForm.studentAccountId) return;
    await enrollStudentInClass(assignStudentForm.classCode, assignStudentForm.studentAccountId);
    setAssignStudentForm({ classCode: '', studentAccountId: '' });
    await loadAll();
    showToast('Student assigned to class roster.');
  }

  async function handleRemoveStudent(classCode, studentId) {
    await removeStudentFromClass(classCode, studentId);
    await loadAll();
    showToast(`Removed ${studentId} from ${classCode}.`);
  }

  async function handleOrderStatusChange(orderId, orderStatus) {
    await updateResourceOrderStatus(orderId, orderStatus);
    await loadAll();
    showToast(`Order ${orderId} updated to ${orderStatus}.`);
  }

  function handleExportEnrollmentsCsv() {
    const header = ['Ref', 'Full Name', 'Email', 'WhatsApp', 'Grade', 'Program', 'Status', 'BNA ID'];
    const rows = db.enrollments.map((e) =>
      [e.request_ref, e.full_name, e.email, e.whatsapp, e.grade, e.program, e.status, e.assigned_bna_id || ''].map(escapeCsvCell).join(',')
    );
    downloadTextFile('bna-enrollments.csv', [header.join(','), ...rows].join('\n'), 'text/csv');
    showToast('Exported bna-enrollments.csv');
  }

  function handleExportOrdersCsv() {
    const header = ['Order ID', 'Student Name', 'Grades', 'Subjects', 'WhatsApp', 'Payment', 'Total PKR', 'Status'];
    const rows = filteredOrders.map((o) =>
      [
        o.order_id,
        o.student_name,
        getOrderGrades(o).join('; '),
        getOrderSubjects(o).join('; '),
        o.whatsapp,
        o.payment_method,
        o.total_amount,
        o.order_status,
      ].map(escapeCsvCell).join(',')
    );
    downloadTextFile('bna-orders.csv', [header.join(','), ...rows].join('\n'), 'text/csv');
    showToast('Exported bna-orders.csv');
  }

  function handleExportJsonBackup() {
    const snap = exportLocalDbSnapshot();
    downloadTextFile(
      `bna-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(snap, null, 2),
      'application/json'
    );
    showToast('Downloaded full JSON backup.');
  }

  function buildGmailComposeUrl(creds) {
    const subject = `Selected at Brilliance Nexus Academy — Your BNA ID (${creds.bnaId})`;
    const body = [
      `Dear ${creds.name},`,
      '',
      'Congratulations! You have been selected for admission at Brilliance Nexus Academy.',
      '',
      `BNA Student ID: ${creds.bnaId}`,
      `Email: ${creds.email}`,
      `Password: ${creds.password}`,
      '',
      `Portal: ${window.location.origin}/account`,
      '',
      'Regards,',
      'Brilliance Nexus Academy',
    ].join('\n');
    return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
      creds.email
    )}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  return (
    <main className="bna-p-page is-sidebar-layout">
      {toast && (
        <div className="bna-p-toast" role="status">
          <i className="fa-solid fa-circle-check" aria-hidden="true"></i>
          <span>{toast}</span>
        </div>
      )}

      <div className="bna-admin-shell">
        {/* Formal Sidebar Navigation */}
        <aside className="bna-admin-sidebar" aria-label="Admin Navigation">
          <div className="bna-sidebar-brand">
            <strong>BNA Console</strong>
            <span>Executive Administration</span>
          </div>

          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="bna-sidebar-group">
              <div className="bna-sidebar-label">{group.label}</div>
              {group.items.map((item) => {
                const count = countForNav(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`bna-sidebar-link ${section === item.id ? 'is-active' : ''}`}
                    onClick={() => setSection(item.id)}
                  >
                    <span className="bna-sidebar-link-main">
                      <i className={`fa-solid ${item.icon}`} aria-hidden="true"></i>
                      <span>{item.label}</span>
                    </span>
                    {count !== null && <span className="bna-sidebar-count">{count}</span>}
                  </button>
                );
              })}
            </div>
          ))}

          <div className="bna-sidebar-foot">
            <div className="bna-sidebar-user">
              Signed in as
              <strong>{session.accountId}</strong>
            </div>
            <button
              type="button"
              className="bna-btn bna-btn-gold"
              onClick={() => {
                clearActiveSession();
                navigate('/account');
              }}
            >
              <i className="fa-solid fa-right-from-bracket" aria-hidden="true"></i> Sign Out
            </button>
          </div>
        </aside>

        {/* Main Workspace Viewport */}
        <div className="bna-admin-main">
          <header className="bna-admin-topbar">
            <div className="bna-breadcrumb">
              <span>{activeNavMeta.group}</span>
              <span aria-hidden="true">/</span>
              <strong>{activeNavMeta.label}</strong>
            </div>
            <div className="bna-toolbar-group">
              {section === 'enrollments' && (
                <button type="button" className="bna-btn bna-btn-secondary bna-btn-sm" onClick={handleExportEnrollmentsCsv}>
                  <i className="fa-solid fa-download" aria-hidden="true"></i> Export CSV
                </button>
              )}
              {section === 'orders' && (
                <button type="button" className="bna-btn bna-btn-secondary bna-btn-sm" onClick={handleExportOrdersCsv}>
                  <i className="fa-solid fa-download" aria-hidden="true"></i> Export CSV
                </button>
              )}
              <button
                type="button"
                className="bna-btn bna-btn-secondary bna-btn-sm"
                onClick={handleExportJsonBackup}
              >
                <i className="fa-solid fa-file-arrow-down" aria-hidden="true"></i> Backup JSON
              </button>
            </div>
          </header>

          <div className="bna-admin-content">
            {loadError && (
              <div className="bna-cred-strip" style={{ borderColor: '#dc2626', background: '#fef2f2', color: '#991b1b' }}>
                <div>
                  <strong>Live Database Error: {loadError}</strong>
                  <div className="bna-meta-line">
                    <span>Check /api/health and verify DB_HOST, DB_NAME, DB_USER, DB_PASSWORD in Hostinger Environment Variables.</span>
                  </div>
                </div>
                <button type="button" className="bna-btn bna-btn-secondary bna-btn-sm" onClick={loadAll}>
                  Retry
                </button>
              </div>
            )}
            {!loadError && dbWarnings.length > 0 && (
              <div className="bna-cred-strip" style={{ borderColor: '#d97706', background: '#fffbeb', color: '#92400e' }}>
                <div>
                  <strong>Some database tables are missing or returned errors</strong>
                  <div className="bna-meta-line">
                    <span>{dbWarnings.join(' · ')} — Import db/schema/bna_fresh_full_database.sql in phpMyAdmin.</span>
                  </div>
                </div>
              </div>
            )}
            {!loadError && !emailConfigured && section === 'enrollments' && (
              <div className="bna-cred-strip" style={{ borderColor: '#2563eb', background: '#eff6ff', color: '#1e3a8a' }}>
                <div>
                  <strong>Automated Email is not configured yet</strong>
                  <div className="bna-meta-line">
                    <span>Add SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS (or GMAIL_USER &amp; GMAIL_APP_PASSWORD) in Hostinger Environment Variables so students receive automatic invitation emails.</span>
                  </div>
                </div>
              </div>
            )}
            {lastIssuedCreds && (
              <div className="bna-cred-strip">
                <div>
                  <strong>
                    Issued <span className="bna-mono">{lastIssuedCreds.bnaId}</span> · Password:{' '}
                    <span className="bna-mono">{lastIssuedCreds.password}</span>
                  </strong>
                  <div className="bna-meta-line">
                    <span>{lastIssuedCreds.name}</span>
                    <span className="bna-meta-sep">·</span>
                    <span>{lastIssuedCreds.email}</span>
                  </div>
                </div>
                <div className="bna-toolbar-group">
                  <a
                    href={buildGmailComposeUrl(lastIssuedCreds)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bna-btn bna-btn-primary bna-btn-sm"
                  >
                    <i className="fa-solid fa-envelope" aria-hidden="true"></i> Compose in Gmail
                  </a>
                  <button
                    type="button"
                    className="bna-btn bna-btn-secondary bna-btn-sm"
                    onClick={() => setLastIssuedCreds(null)}
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {/* 1. OVERVIEW */}
            {section === 'overview' && (
              <>
                <section className="bna-studio-hero-banner">
                  <img
                    src={executiveConsoleBanner}
                    alt="Modern executive academy study room with charcoal shelves and warm brass lamp"
                    className="bna-studio-hero-img"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                  <div className="bna-studio-hero-scrim" aria-hidden="true" />
                  <div className="bna-studio-hero-body">
                    <div>
                      <div className="bna-studio-eyebrow">
                        BNA Executive Console · Live Academy Operations
                      </div>
                      <h1 className="bna-studio-hero-title">Academy Overview</h1>
                      <p className="bna-studio-hero-sub">
                        Executive summary of admissions, resource orders, faculty operations, live classes, and
                        assessment performance — connected directly to MySQL.
                      </p>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'flex-end' }}>
                      <div className="bna-studio-hero-metrics">
                        <div className="bna-studio-metric">
                          <span>Pending</span>
                          <strong>{pendingEnrollments.length}</strong>
                        </div>
                        <div className="bna-studio-metric">
                          <span>Students</span>
                          <strong>{students.length}</strong>
                        </div>
                        <div className="bna-studio-metric">
                          <span>Faculty</span>
                          <strong>{teachers.length}</strong>
                        </div>
                        <div className="bna-studio-metric">
                          <span>Classes</span>
                          <strong>{db.classes.length}</strong>
                        </div>
                      </div>
                      <div className="bna-studio-hero-actions">
                        <button
                          type="button"
                          className="bna-btn bna-btn-gold bna-btn-sm"
                          onClick={() => setSection('enrollments')}
                        >
                          <i className="fa-solid fa-user-check" aria-hidden="true"></i> Enrollments
                        </button>
                        <button
                          type="button"
                          className="bna-btn bna-btn-crystal bna-btn-sm"
                          onClick={() => setSection('classes')}
                        >
                          <i className="fa-solid fa-layer-group" aria-hidden="true"></i> Classes &amp; Rosters
                        </button>
                        <button
                          type="button"
                          className="bna-btn bna-btn-crystal bna-btn-sm"
                          onClick={() => setSection('catalog')}
                        >
                          <i className="fa-solid fa-folder-plus" aria-hidden="true"></i> Catalog
                        </button>
                      </div>
                    </div>
                  </div>
                </section>

                {!loadError &&
                  dbWarnings.length === 0 &&
                  db.pastPapers.length + db.resources.length + db.blueprints.length === 0 && (
                    <div className="bna-alert-banner is-soft">
                      <div>
                        <strong>Connected to MySQL — Your catalog tables are empty right now</strong>
                        <div className="bna-meta-line">
                          <span>
                            Click once to load all starter Past Papers, Model Papers, Resources, and Blueprints into your live database.
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="bna-btn bna-btn-primary bna-btn-sm"
                        onClick={async () => {
                          try {
                            const res = await syncDefaultCatalogToDb();
                            const ins = res?.inserted || {};
                            await loadAll();
                            showToast(
                              `Loaded into MySQL: +${ins.pastPapers || 0} Past Papers, +${ins.resources || 0} Resources, +${ins.blueprints || 0} Blueprints.`
                            );
                          } catch (err) {
                            showToast(err?.message || 'Failed to load starter cards into MySQL.');
                          }
                        }}
                      >
                        <i className="fa-solid fa-cloud-arrow-up" aria-hidden="true"></i> Load Starter Cards into MySQL
                      </button>
                    </div>
                  )}

                <div className="bna-kpi-row">
                  <div className="bna-kpi-cell">
                    <span className="bna-kpi-label">Pending Enrollments</span>
                    <span className="bna-kpi-value">{pendingEnrollments.length}</span>
                    <span className="bna-kpi-note">{approvedEnrollments.length} approved to date</span>
                  </div>
                  <div className="bna-kpi-cell">
                    <span className="bna-kpi-label">Active Students</span>
                    <span className="bna-kpi-value">{students.length}</span>
                    <span className="bna-kpi-note">{db.classStudents.length} roster placements</span>
                  </div>
                  <div className="bna-kpi-cell">
                    <span className="bna-kpi-label">Faculty &amp; Classes</span>
                    <span className="bna-kpi-value">{teachers.length}</span>
                    <span className="bna-kpi-note">{db.classes.length} active subject batches</span>
                  </div>
                  <div className="bna-kpi-cell">
                    <span className="bna-kpi-label">Order Volume (PKR)</span>
                    <span className="bna-kpi-value">{totalRevenue.toLocaleString()}</span>
                    <span className="bna-kpi-note">{db.orders.length} total orders</span>
                  </div>
                </div>

                <div className="bna-grid-2">
                  <div className="bna-surface">
                    <div className="bna-surface-head">
                      <div>
                        <h3>Enrollment Status</h3>
                        <p>Breakdown across admissions pipeline</p>
                      </div>
                    </div>
                    <DonutRingChart
                      centerValue={db.enrollments.length}
                      centerLabel="Requests"
                      segments={[
                        { label: 'Approved', value: approvedEnrollments.length, color: '#15803d' },
                        { label: 'Pending Review', value: pendingEnrollments.length, color: '#c99a1e' },
                      ]}
                    />
                  </div>

                  <div className="bna-surface">
                    <div className="bna-surface-head">
                      <div>
                        <h3>Orders Fulfillment</h3>
                        <p>Resources and blueprint order stages</p>
                      </div>
                    </div>
                    <DonutRingChart
                      centerValue={db.orders.length}
                      centerLabel="Orders"
                      segments={[
                        {
                          label: 'Delivered',
                          value: db.orders.filter((o) => o.order_status === 'delivered').length,
                          color: '#15803d',
                        },
                        {
                          label: 'Dispatched',
                          value: db.orders.filter((o) => o.order_status === 'dispatched').length,
                          color: '#0b41a1',
                        },
                        {
                          label: 'Pending',
                          value: db.orders.filter((o) => o.order_status === 'pending').length,
                          color: '#c99a1e',
                        },
                      ]}
                    />
                  </div>
                </div>

                <div className="bna-grid-asymmetric">
                  <div className="bna-surface">
                    <div className="bna-surface-head">
                      <div>
                        <h3>Admissions Action Queue</h3>
                        <p>Latest student enrollment submissions</p>
                      </div>
                      <button
                        type="button"
                        className="bna-btn bna-btn-secondary bna-btn-sm"
                        onClick={() => setSection('enrollments')}
                      >
                        View All
                      </button>
                    </div>
                    <div className="bna-divider-list">
                      {db.enrollments.slice(0, 5).map((enr) => (
                        <div key={enr.id} className="bna-divider-row">
                          <div>
                            <strong>{enr.full_name}</strong>
                            <div className="bna-meta-line">
                              <span className="bna-mono">{enr.request_ref}</span>
                              <span className="bna-meta-sep">·</span>
                              <span>{enr.grade}</span>
                              <span className="bna-meta-sep">·</span>
                              <span>{enr.program}</span>
                            </div>
                          </div>
                          {enr.status === 'pending' ? (
                            <button
                              type="button"
                              className="bna-btn bna-btn-primary bna-btn-sm"
                              onClick={() => openApprovalModal(enr)}
                            >
                              Issue ID
                            </button>
                          ) : (
                            <span className="bna-status-text is-green bna-mono">
                              <i className="fa-solid fa-check" aria-hidden="true"></i>
                              {enr.assigned_bna_id}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bna-surface">
                    <div className="bna-surface-head">
                      <div>
                        <h3>Recent Orders</h3>
                        <p>Latest bookstore transactions</p>
                      </div>
                      <button
                        type="button"
                        className="bna-btn bna-btn-secondary bna-btn-sm"
                        onClick={() => setSection('orders')}
                      >
                        View All
                      </button>
                    </div>
                    <div className="bna-divider-list">
                      {db.orders.slice(0, 5).map((ord) => (
                        <div key={ord.order_id} className="bna-divider-row">
                          <div>
                            <strong>{ord.student_name}</strong>
                            <div className="bna-meta-line">
                              <span className="bna-mono">{ord.order_id}</span>
                              <span className="bna-meta-sep">·</span>
                              <span className="bna-tabular">PKR {Number(ord.total_amount).toLocaleString()}</span>
                            </div>
                          </div>
                          <span
                            className={`bna-status-text ${
                              ord.order_status === 'delivered'
                                ? 'is-green'
                                : ord.order_status === 'dispatched'
                                  ? 'is-blue'
                                  : 'is-amber'
                            }`}
                          >
                            {ord.order_status.charAt(0).toUpperCase() + ord.order_status.slice(1)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* 2. ENROLLMENTS */}
            {section === 'enrollments' && (
              <>
                <div className="bna-page-heading">
                  <h1>Enrollment Ledger</h1>
                  <p>Review applicant requests, assign unique BNA IDs, and dispatch credentials via Gmail.</p>
                </div>

                <div className="bna-surface-flush">
                  <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--p-border)' }}>
                    <div className="bna-toolbar">
                      <div className="bna-seg-group" role="tablist" aria-label="Filter enrollments">
                        {[
                          { id: 'all', label: `All (${db.enrollments.length})` },
                          { id: 'pending', label: `Pending (${pendingEnrollments.length})` },
                          { id: 'approved', label: `Approved (${approvedEnrollments.length})` },
                        ].map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            className={`bna-seg-btn ${enrFilter === tab.id ? 'is-active' : ''}`}
                            onClick={() => setEnrFilter(tab.id)}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                      <div className="bna-toolbar-group">
                        <select
                          className="bna-select bna-select-sm"
                          aria-label="Filter enrollments by grade"
                          value={enrGradeFilter}
                          onChange={(e) => setEnrGradeFilter(e.target.value)}
                        >
                          <option value="all">All Grades</option>
                          {enrollmentGradeOptions.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                        <input
                          type="search"
                          className="bna-input bna-input-sm bna-search-responsive"
                          placeholder="Search name, email, or ref..."
                          value={enrSearch}
                          onChange={(e) => setEnrSearch(e.target.value)}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="bna-table-wrap">
                    <table className="bna-table">
                      <thead>
                        <tr>
                          <th>Reference</th>
                          <th>Applicant</th>
                          <th>Grade</th>
                          <th>Program</th>
                          <th>WhatsApp</th>
                          <th>Status</th>
                          <th className="is-num">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredEnrollments.map((enr) => (
                          <tr key={enr.id}>
                            <td className="bna-mono">{enr.request_ref}</td>
                            <td>
                              <span className="bna-table-primary">{enr.full_name}</span>
                              <span className="bna-table-sub">{enr.email}</span>
                            </td>
                            <td className="bna-table-primary">{enr.grade || enr.current_class || '—'}</td>
                            <td>{enr.program || '—'}</td>
                            <td className="bna-mono">{enr.whatsapp}</td>
                            <td>
                              {enr.status === 'approved' ? (
                                <span className="bna-status-text is-green">
                                  <i className="fa-solid fa-circle-check" aria-hidden="true"></i>
                                  <span className="bna-mono">{enr.assigned_bna_id}</span>
                                </span>
                              ) : (
                                <span className="bna-status-text is-amber">Pending Review</span>
                              )}
                            </td>
                            <td className="is-num">
                              <button
                                type="button"
                                className="bna-btn bna-btn-primary bna-btn-sm"
                                onClick={() => openApprovalModal(enr)}
                              >
                                {enr.status === 'approved' ? 'Re-issue ID' : 'Select & Issue'}
                              </button>
                            </td>
                          </tr>
                        ))}
                        {filteredEnrollments.length === 0 && (
                          <tr>
                            <td colSpan={7} className="bna-empty-state">
                              No enrollment records match the active filter.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}

            {/* 3. ORDERS */}
            {section === 'orders' && (
              <>
                <div className="bna-page-heading">
                  <h1>Resource &amp; Blueprint Orders</h1>
                  <p>Track hardcopy dispatches, payment methods, and delivery completion.</p>
                </div>

                <div className="bna-surface-flush">
                  <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--p-border)' }}>
                    <div className="bna-toolbar">
                      <div className="bna-seg-group" role="tablist" aria-label="Filter orders">
                        {['all', 'pending', 'dispatched', 'delivered'].map((st) => (
                          <button
                            key={st}
                            type="button"
                            className={`bna-seg-btn ${ordFilter === st ? 'is-active' : ''}`}
                            onClick={() => setOrdFilter(st)}
                          >
                            {st.charAt(0).toUpperCase() + st.slice(1)}
                          </button>
                        ))}
                      </div>
                      <div className="bna-toolbar-group">
                        <select
                          className="bna-select bna-select-sm"
                          aria-label="Filter orders by grade"
                          value={ordGradeFilter}
                          onChange={(e) => setOrdGradeFilter(e.target.value)}
                        >
                          <option value="all">All Grades</option>
                          {orderGradeOptions.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                        <select
                          className="bna-select bna-select-sm"
                          aria-label="Filter orders by subject"
                          value={ordSubjectFilter}
                          onChange={(e) => setOrdSubjectFilter(e.target.value)}
                        >
                          <option value="all">All Subjects</option>
                          {orderSubjectOptions.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                        <input
                          type="search"
                          className="bna-input bna-input-sm bna-search-responsive"
                          placeholder="Search order ID or student..."
                          value={ordSearch}
                          onChange={(e) => setOrdSearch(e.target.value)}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="bna-table-wrap">
                    <table className="bna-table">
                      <thead>
                        <tr>
                          <th>Order ID</th>
                          <th>Recipient</th>
                          <th>Grade</th>
                          <th>Subject(s)</th>
                          <th>Items</th>
                          <th className="is-num">Total (PKR)</th>
                          <th>Order PDF</th>
                          <th>Fulfillment</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredOrders.map((ord) => {
                          const items = parseOrderItems(ord);
                          const grades = getOrderGrades(ord);
                          const subjects = getOrderSubjects(ord);
                          const linkedCount = findLinkedCatalogFiles(ord).length;
                          return (
                            <tr key={ord.order_id}>
                              <td>
                                <span className="bna-mono bna-table-primary">{ord.order_id}</span>
                                <span className="bna-table-sub">{ord.payment_method}</span>
                              </td>
                              <td>
                                <span className="bna-table-primary">{ord.student_name}</span>
                                <span className="bna-table-sub">
                                  {ord.whatsapp} · {ord.address}
                                </span>
                              </td>
                              <td className="bna-table-primary">{grades.join(', ') || '—'}</td>
                              <td>{subjects.join(', ') || 'General'}</td>
                              <td>
                                {items.map((it, idx) => (
                                  <div key={idx}>
                                    {it.title} × {it.qty}
                                  </div>
                                ))}
                              </td>
                              <td className="is-num">{Number(ord.total_amount).toLocaleString()}</td>
                              <td>
                                <div className="bna-order-pdf-cell">
                                  <button
                                    type="button"
                                    className="bna-pdf-file-btn"
                                    onClick={() => openOrderPdfModal(ord)}
                                    title={`Preview BNA-Order-${ord.order_id}.pdf`}
                                  >
                                    <i className="fa-solid fa-file-pdf" aria-hidden="true"></i>
                                    <span className="bna-mono">{ord.order_id}.pdf</span>
                                  </button>
                                  <div className="bna-order-pdf-actions">
                                    <button
                                      type="button"
                                      className="bna-btn bna-btn-secondary bna-btn-sm"
                                      onClick={() => openOrderPdfModal(ord)}
                                    >
                                      View
                                    </button>
                                    <button
                                      type="button"
                                      className="bna-btn bna-btn-primary bna-btn-sm"
                                      onClick={() => downloadOrderPdf(ord)}
                                      aria-label={`Download PDF for ${ord.order_id}`}
                                    >
                                      <i className="fa-solid fa-download" aria-hidden="true"></i>
                                    </button>
                                  </div>
                                  {linkedCount > 0 && (
                                    <span className="bna-table-sub">
                                      +{linkedCount} catalog PDF{linkedCount > 1 ? 's' : ''}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td>
                                <select
                                  className="bna-select bna-select-sm"
                                  aria-label={`Status for ${ord.order_id}`}
                                  value={ord.order_status}
                                  onChange={(e) => handleOrderStatusChange(ord.order_id, e.target.value)}
                                >
                                  <option value="pending">Pending</option>
                                  <option value="dispatched">Dispatched</option>
                                  <option value="delivered">Delivered</option>
                                </select>
                              </td>
                            </tr>
                          );
                        })}
                        {filteredOrders.length === 0 && (
                          <tr>
                            <td colSpan={8} className="bna-empty-state">
                              No orders match the current filter.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}

            {/* 4. TEACHERS */}
            {section === 'teachers' && (
              <>
                <div className="bna-page-heading">
                  <h1>Faculty &amp; Teachers</h1>
                  <p>Provision faculty portal credentials and monitor assigned subject workloads.</p>
                </div>

                <div className="bna-grid-asymmetric">
                  <div className="bna-surface-flush">
                    <div style={{ padding: '18px 20px', borderBottom: '1px solid var(--p-border)' }}>
                      <h3 style={{ margin: 0, fontFamily: 'var(--p-font-body)', fontSize: '1rem' }}>
                        Faculty Directory ({teachers.length})
                      </h3>
                    </div>
                    <div className="bna-table-wrap">
                      <table className="bna-table">
                        <thead>
                          <tr>
                            <th>Faculty ID</th>
                            <th>Name &amp; Email</th>
                            <th>Department</th>
                            <th className="is-num">Classes</th>
                          </tr>
                        </thead>
                        <tbody>
                          {teachers.map((t) => {
                            const classCount = db.classes.filter(
                              (c) => c.teacher_account_id === t.account_id
                            ).length;
                            return (
                              <tr key={t.account_id}>
                                <td className="bna-mono">{t.account_id}</td>
                                <td>
                                  <span className="bna-table-primary">{t.full_name}</span>
                                  <span className="bna-table-sub">{t.email}</span>
                                </td>
                                <td>{t.scope}</td>
                                <td className="is-num">{classCount}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <form className="bna-surface bna-form-stack" onSubmit={handleCreateTeacher}>
                    <div className="bna-surface-head" style={{ marginBottom: 4 }}>
                      <div>
                        <h3>Create Faculty Account</h3>
                        <p>Issues login credentials for Teacher Portal</p>
                      </div>
                    </div>
                    <div className="bna-field">
                      <label htmlFor="t-id">Faculty ID (optional)</label>
                      <input
                        id="t-id"
                        className="bna-input"
                        type="text"
                        placeholder="Auto-generated if blank"
                        value={teacherForm.teacherId}
                        onChange={(e) => setTeacherForm({ ...teacherForm, teacherId: e.target.value })}
                      />
                    </div>
                    <div className="bna-field">
                      <label htmlFor="t-name">Full Name *</label>
                      <input
                        id="t-name"
                        className="bna-input"
                        type="text"
                        required
                        placeholder="e.g. Sir Kamran Siddiqui"
                        value={teacherForm.fullName}
                        onChange={(e) => setTeacherForm({ ...teacherForm, fullName: e.target.value })}
                      />
                    </div>
                    <div className="bna-field">
                      <label htmlFor="t-email">Email *</label>
                      <input
                        id="t-email"
                        className="bna-input"
                        type="email"
                        required
                        placeholder="faculty@bnaacademy.com"
                        value={teacherForm.email}
                        onChange={(e) => setTeacherForm({ ...teacherForm, email: e.target.value })}
                      />
                    </div>
                    <div className="bna-grid-2">
                      <div className="bna-field">
                        <label htmlFor="t-pass">Initial Password *</label>
                        <input
                          id="t-pass"
                          className="bna-input"
                          type="text"
                          required
                          placeholder="Teacher@123"
                          value={teacherForm.password}
                          onChange={(e) => setTeacherForm({ ...teacherForm, password: e.target.value })}
                        />
                      </div>
                      <div className="bna-field">
                        <label htmlFor="t-dept">Department</label>
                        <input
                          id="t-dept"
                          className="bna-input"
                          type="text"
                          value={teacherForm.department}
                          onChange={(e) => setTeacherForm({ ...teacherForm, department: e.target.value })}
                        />
                      </div>
                    </div>
                    <button type="submit" className="bna-btn bna-btn-primary">
                      Create Faculty Account
                    </button>
                  </form>
                </div>
              </>
            )}

            {/* 5. CLASSES & ROSTERS */}
            {section === 'classes' && (
              <>
                <div className="bna-page-heading">
                  <h1>Classes &amp; Rosters</h1>
                  <p>Organize subject-scoped classrooms and assign students without duplicate enrollment.</p>
                </div>

                <div className="bna-grid-2">
                  <form className="bna-surface bna-form-stack" onSubmit={handleCreateClass}>
                    <div className="bna-surface-head" style={{ marginBottom: 4 }}>
                      <div>
                        <h3>Create Subject Class</h3>
                        <p>Assigns a teacher to a new batch</p>
                      </div>
                    </div>
                    <div className="bna-field">
                      <label htmlFor="c-title">Class Title *</label>
                      <input
                        id="c-title"
                        className="bna-input"
                        type="text"
                        required
                        placeholder="e.g. Physics — SSC II (Batch A)"
                        value={classForm.title}
                        onChange={(e) => setClassForm({ ...classForm, title: e.target.value })}
                      />
                    </div>
                    <div className="bna-grid-2">
                      <div className="bna-field">
                        <label htmlFor="c-grade">Grade</label>
                        <select
                          id="c-grade"
                          className="bna-select"
                          value={classForm.grade}
                          onChange={(e) => setClassForm({ ...classForm, grade: e.target.value })}
                        >
                          <option value="SSC I">SSC I</option>
                          <option value="SSC II">SSC II</option>
                          <option value="HSSC I">HSSC I</option>
                          <option value="HSSC II">HSSC II</option>
                          <option value="ECAT">ECAT</option>
                          <option value="MDCAT">MDCAT</option>
                        </select>
                      </div>
                      <div className="bna-field">
                        <label htmlFor="c-subject">Subject *</label>
                        <input
                          id="c-subject"
                          className="bna-input"
                          type="text"
                          required
                          value={classForm.subject}
                          onChange={(e) => setClassForm({ ...classForm, subject: e.target.value })}
                        />
                      </div>
                    </div>
                    <div className="bna-grid-2">
                      <div className="bna-field">
                        <label htmlFor="c-teacher">Assigned Teacher *</label>
                        <select
                          id="c-teacher"
                          className="bna-select"
                          required
                          value={classForm.teacherAccountId}
                          onChange={(e) =>
                            setClassForm({ ...classForm, teacherAccountId: e.target.value })
                          }
                        >
                          <option value="">Select Teacher</option>
                          {teachers.map((t) => (
                            <option key={t.account_id} value={t.account_id}>
                              {t.full_name} ({t.account_id})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="bna-field">
                        <label htmlFor="c-sched">Schedule</label>
                        <input
                          id="c-sched"
                          className="bna-input"
                          type="text"
                          placeholder="Mon / Wed · 5:00 PM"
                          value={classForm.scheduleText}
                          onChange={(e) => setClassForm({ ...classForm, scheduleText: e.target.value })}
                        />
                      </div>
                    </div>
                    <button type="submit" className="bna-btn bna-btn-primary">
                      Create Class
                    </button>
                  </form>

                  <form className="bna-surface bna-form-stack" onSubmit={handleEnrollStudentInClass}>
                    <div className="bna-surface-head" style={{ marginBottom: 4 }}>
                      <div>
                        <h3>Assign Student to Roster</h3>
                        <p>Unique constraint prevents duplicate entries</p>
                      </div>
                    </div>
                    <div className="bna-field">
                      <label htmlFor="as-class">Target Class *</label>
                      <select
                        id="as-class"
                        className="bna-select"
                        required
                        value={assignStudentForm.classCode}
                        onChange={(e) =>
                          setAssignStudentForm({ ...assignStudentForm, classCode: e.target.value })
                        }
                      >
                        <option value="">Select Class</option>
                        {db.classes.map((c) => (
                          <option key={c.class_code} value={c.class_code}>
                            {c.title} ({c.class_code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="bna-field">
                      <label htmlFor="as-student">Student BNA ID *</label>
                      <select
                        id="as-student"
                        className="bna-select"
                        required
                        value={assignStudentForm.studentAccountId}
                        onChange={(e) =>
                          setAssignStudentForm({
                            ...assignStudentForm,
                            studentAccountId: e.target.value,
                          })
                        }
                      >
                        <option value="">Select Student</option>
                        {students.map((s) => (
                          <option key={s.account_id} value={s.account_id}>
                            {s.full_name} ({s.account_id})
                          </option>
                        ))}
                      </select>
                    </div>
                    <button type="submit" className="bna-btn bna-btn-gold">
                      Add Student to Class
                    </button>
                  </form>
                </div>

                <div className="bna-grid-2">
                  {db.classes.map((cls) => {
                    const teacher = teachers.find((t) => t.account_id === cls.teacher_account_id);
                    const rosterEntries = db.classStudents
                      .filter((cs) => cs.class_code === cls.class_code)
                      .map((cs) => students.find((s) => s.account_id === cs.student_account_id))
                      .filter(Boolean);
                    return (
                      <div key={cls.class_code} className="bna-surface">
                        <div className="bna-surface-head">
                          <div>
                            <h3>{cls.title}</h3>
                            <p>
                              <span className="bna-mono">{cls.class_code}</span> · {cls.grade} ·{' '}
                              {teacher?.full_name || cls.teacher_account_id}
                            </p>
                          </div>
                          <span className="bna-meta-line bna-tabular">
                            {rosterEntries.length} students
                          </span>
                        </div>
                        {rosterEntries.length === 0 ? (
                          <p className="bna-p-empty-inline">No students placed in this class yet.</p>
                        ) : (
                          <div className="bna-divider-list">
                            {rosterEntries.map((st) => (
                              <div key={st.account_id} className="bna-divider-row">
                                <div>
                                  <strong>{st.full_name}</strong>
                                  <div className="bna-meta-line">
                                    <span className="bna-mono">{st.account_id}</span>
                                    <span className="bna-meta-sep">·</span>
                                    <span>{st.email}</span>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  className="bna-btn bna-btn-secondary bna-btn-sm"
                                  onClick={() => handleRemoveStudent(cls.class_code, st.account_id)}
                                >
                                  Remove
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* 6. QUIZ ANALYTICS */}
            {section === 'quizzes' && (
              <>
                <div className="bna-page-heading">
                  <h1>Quiz Analytics</h1>
                  <p>Academy-wide MCQ assessment averages, participation, and strict-mode integrity flags.</p>
                </div>

                <div className="bna-surface">
                  <div className="bna-surface-head">
                    <div>
                      <h3>Average Score by Quiz</h3>
                      <p>Aggregated across all student submissions</p>
                    </div>
                  </div>
                  <BarColumnChart data={quizChartData} ariaLabel="Average score by quiz" />
                </div>

                <div className="bna-surface-flush">
                  <div style={{ padding: '18px 20px', borderBottom: '1px solid var(--p-border)' }}>
                    <h3 style={{ margin: 0, fontFamily: 'var(--p-font-body)', fontSize: '1rem' }}>
                      All Recorded Quiz Attempts ({db.quizAttempts.length})
                    </h3>
                  </div>
                  <div className="bna-table-wrap">
                    <table className="bna-table">
                      <thead>
                        <tr>
                          <th>Student</th>
                          <th>Quiz</th>
                          <th>Mode</th>
                          <th className="is-num">Score</th>
                          <th className="is-num">%</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {db.quizAttempts.map((att) => {
                          const quiz = db.quizzes.find((q) => q.id === att.quiz_id);
                          return (
                            <tr key={att.id}>
                              <td>
                                <span className="bna-table-primary">{att.student_name}</span>
                                <span className="bna-table-sub bna-mono">{att.student_account_id}</span>
                              </td>
                              <td>{quiz?.title || att.quiz_id}</td>
                              <td style={{ textTransform: 'capitalize' }}>{att.mode_used}</td>
                              <td className="is-num">
                                {att.obtained_marks}/{att.total_marks}
                              </td>
                              <td className="is-num">{att.percentage}%</td>
                              <td>
                                {att.tab_switch_violated ? (
                                  <span className="bna-status-text is-red">Stopped (Tab Switch)</span>
                                ) : att.status === 'timed_out' ? (
                                  <span className="bna-status-text is-amber">Time Expired</span>
                                ) : (
                                  <span className="bna-status-text is-green">Completed</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}

            {/* 7. CATALOG & WEBSITE CARDS (PAST PAPERS, RESOURCES, BLUEPRINTS) */}
            {section === 'catalog' && (
              <AdminCatalogManager
                pastPapers={db.pastPapers}
                resources={db.resources}
                blueprints={db.blueprints}
                onChanged={loadAll}
                onToast={showToast}
              />
            )}

            {/* 7B. EDITORIAL STUDIO ID CONTROL & BLOG OVERSIGHT */}
            {section === 'editorial' && (
              <AdminEditorialControl
                blogCreators={db.blogCreators}
                blogPosts={db.blogPosts}
                onChanged={loadAll}
                onToast={showToast}
              />
            )}

            {/* 7C. SEO & SITE SETTINGS */}
            {section === 'seo' && (
              <AdminSeoSettings
                siteSettings={db.siteSettings || undefined}
                seoRoutes={db.seoRoutes || []}
                blogPosts={db.blogPosts || []}
                onChanged={loadAll}
                onToast={showToast}
              />
            )}

            {/* 8. DATABASE & HOSTINGER SCHEMA */}
            {section === 'database' && (
              <>
                <div className="bna-page-heading">
                  <h1>Database &amp; Hostinger Schema</h1>
                  <p>
                    Clean-slate 29-table normalized MariaDB/MySQL schema covering accounts, IDs,
                    classes, quizzes, catalog cards, DB file storage, orders, editorial blog, SEO
                    routes, and BNA AI logs.
                  </p>
                </div>

                <div className="bna-notice is-success">
                  <strong>Recommended Fresh Install:</strong> Import{' '}
                  <span className="bna-mono">db/schema/bna_fresh_full_database.sql</span> into a
                  brand-new Hostinger database in phpMyAdmin (or run{' '}
                  <span className="bna-mono">001 → 007</span> in order). Every password uses salted
                  scrypt hashing on the Node.js server.
                </div>

                <div className="bna-grid-2">
                  <div className="bna-surface">
                    <div className="bna-surface-head">
                      <div>
                        <h3>Current Local Record Counts</h3>
                        <p>Active browser database &amp; IndexedDB file store</p>
                      </div>
                    </div>
                    <div className="bna-divider-list">
                      {[
                        ['enrollments', db.enrollments.length],
                        ['orders', db.orders.length],
                        ['users (students + teachers)', db.users.length],
                        ['classes', db.classes.length],
                        ['class_students', db.classStudents.length],
                        ['quizzes', db.quizzes.length],
                        ['quiz_attempts', db.quizAttempts.length],
                        ['attendance', db.attendance.length],
                        ['marks', db.marks.length],
                        ['past_papers', db.pastPapers.length],
                        ['resources', db.resources.length],
                        ['blueprints', db.blueprints.length],
                        ['editorial_creators', db.blogCreators.length],
                        ['blog_posts', db.blogPosts.length],
                        ['site_seo_routes', (db.seoRoutes || []).length],
                        ['site_settings', Object.keys(db.siteSettings || {}).length],
                        [
                          'stored binary files (DB)',
                          `${dbFilesMeta.length} (${formatBytes(
                            dbFilesMeta.reduce((s, f) => s + (Number(f.size) || 0), 0)
                          )})`,
                        ],
                      ].map(([tbl, count]) => (
                        <div key={tbl} className="bna-divider-row">
                          <span className="bna-mono">{tbl}</span>
                          <strong className="bna-mono">{count}</strong>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bna-surface bna-form-stack">
                    <div className="bna-surface-head" style={{ marginBottom: 4 }}>
                      <div>
                        <h3>Fresh Database Package (29 Tables)</h3>
                        <p>Ready inside repository folder db/schema/</p>
                      </div>
                    </div>
                    <pre className="bna-code-block">{`db/schema/
├── 001_accounts_auth_roles.sql
├── 002_academics_enrollments_classes.sql
├── 003_quizzes_mcq_engine.sql
├── 004_file_store_and_catalog.sql
├── 005_orders_and_pdfs.sql
├── 006_editorial_blog_seo.sql
├── 007_site_settings_seo_audit.sql
├── bna_fresh_full_database.sql  (All-in-one)
└── README.md`}</pre>
                    <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--p-text-secondary)' }}>
                      After importing, copy <span className="bna-mono">.env.example</span> to{' '}
                      <span className="bna-mono">.env</span>, fill in your Hostinger DB credentials
                      and <span className="bna-mono">GROQ_API_KEY</span>, and start the server with{' '}
                      <span className="bna-mono">npm start</span>.
                    </p>
                    <button type="button" className="bna-btn bna-btn-primary" onClick={handleExportJsonBackup}>
                      <i className="fa-solid fa-download" aria-hidden="true"></i> Download Current JSON Backup
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Approval Modal */}
      {selectedEnr && (
        <div className="bna-modal-backdrop" onClick={() => setSelectedEnr(null)}>
          <form className="bna-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleApproveStudent}>
            <h3>Issue BNA ID &amp; Credentials</h3>
            <div className="bna-meta-line">
              <strong>{selectedEnr.full_name}</strong>
              <span className="bna-meta-sep">·</span>
              <span>{selectedEnr.email}</span>
            </div>

            <div className="bna-field">
              <label htmlFor="m-bnaid">Assigned BNA ID *</label>
              <input
                id="m-bnaid"
                className="bna-input bna-mono"
                type="text"
                required
                value={bnaIdInput}
                onChange={(e) => setBnaIdInput(e.target.value)}
              />
            </div>

            <div className="bna-field">
              <label htmlFor="m-pass">Portal Password *</label>
              <input
                id="m-pass"
                className="bna-input bna-mono"
                type="text"
                required
                value={studentPassInput}
                onChange={(e) => setStudentPassInput(e.target.value)}
              />
            </div>

            <div className="bna-field">
              <label htmlFor="m-class">Assign to Class (optional)</label>
              <select
                id="m-class"
                className="bna-select"
                value={assignClassCode}
                onChange={(e) => setAssignClassCode(e.target.value)}
              >
                <option value="">Assign later</option>
                {db.classes.map((c) => (
                  <option key={c.class_code} value={c.class_code}>
                    {c.title} ({c.class_code})
                  </option>
                ))}
              </select>
            </div>

            <div className="bna-field">
              <label htmlFor="m-note">Selection Note</label>
              <textarea
                id="m-note"
                className="bna-textarea"
                rows={3}
                value={emailNote}
                onChange={(e) => setEmailNote(e.target.value)}
              />
            </div>

            <div className="bna-modal-foot">
              <button type="button" className="bna-btn bna-btn-secondary" onClick={() => setSelectedEnr(null)}>
                Cancel
              </button>
              <button type="submit" className="bna-btn bna-btn-primary">
                Issue BNA ID
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Order PDF Invoice Preview Modal */}
      {orderPdfPreview && (
        <div className="bna-modal-backdrop" onClick={closeOrderPdfModal}>
          <div className="bna-modal is-wide" onClick={(e) => e.stopPropagation()}>
            <div className="bna-toolbar">
              <div>
                <h3 style={{ fontSize: '1.2rem' }}>{orderPdfPreview.filename}</h3>
                <div className="bna-meta-line">
                  <span>{orderPdfPreview.order.student_name}</span>
                  <span className="bna-meta-sep">·</span>
                  <span className="bna-mono">PKR {Number(orderPdfPreview.order.total_amount).toLocaleString()}</span>
                  <span className="bna-meta-sep">·</span>
                  <span style={{ textTransform: 'capitalize' }}>{orderPdfPreview.order.order_status}</span>
                </div>
              </div>
              <div className="bna-toolbar-group">
                <button
                  type="button"
                  className="bna-btn bna-btn-primary bna-btn-sm"
                  onClick={() => downloadOrderPdf(orderPdfPreview.order)}
                >
                  <i className="fa-solid fa-download" aria-hidden="true"></i> Download PDF
                </button>
                <button
                  type="button"
                  className="bna-btn bna-btn-secondary bna-btn-sm"
                  onClick={closeOrderPdfModal}
                >
                  Close
                </button>
              </div>
            </div>

            {orderPdfPreview.linkedFiles?.length > 0 && (
              <div className="bna-notice">
                <strong>Linked Catalog PDFs stored in Database:</strong>
                <div className="bna-toolbar-group" style={{ marginTop: 8 }}>
                  {orderPdfPreview.linkedFiles.map((lf, i) => (
                    <button
                      key={i}
                      type="button"
                      className="bna-btn bna-btn-secondary bna-btn-sm"
                      onClick={() => openLinkedPdf(lf)}
                    >
                      <i className="fa-solid fa-file-pdf" aria-hidden="true"></i> {lf.title} ({lf.label})
                    </button>
                  ))}
                </div>
              </div>
            )}

            <iframe
              src={orderPdfPreview.url}
              title={`Order Invoice ${orderPdfPreview.order.order_id}`}
              style={{
                width: '100%',
                height: '68vh',
                border: '1px solid var(--p-border)',
                borderRadius: 8,
                background: '#f8fafc',
              }}
            />
          </div>
        </div>
      )}
    </main>
  );
}
