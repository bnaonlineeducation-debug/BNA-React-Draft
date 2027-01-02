import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { clearActiveSession, getActiveSession } from '../utils/authSession';
import {
  fetchStudentDashboard,
  fileToDataUrl,
  submitStudentAssignment,
  submitStudentQuizAttempt,
} from '../utils/bnaApi';
import {
  BarColumnChart,
  DonutRingChart,
  HorizontalBarChart,
  RadialGaugeCard,
  SparklineMini,
  TrendLineChart,
} from '../BNAComponents/PortalCharts';
import QuizCameraRecorder from '../BNAComponents/QuizCameraRecorder';
import AcademicPractice, { Blocks } from '../BNAComponents/AcademicPractice';
import StudentMentor from '../BNAComponents/StudentMentor';
import AptitudeDailyMentor,{aptitudeRequest} from '../BNAComponents/AptitudeDailyMentor';
import AcademicJournal,{JournalHeader,JournalDetailHeader} from '../BNAComponents/AcademicJournal';
import StudentPlanPanel from '../BNAComponents/StudentPlanPanel';
import JournalPracticeMentor from '../BNAComponents/JournalPracticeMentor';
import { MathText, WorkedAnswer } from '../BNAComponents/AcademicMath';
import BnaFormattedMessage from '../BNAComponents/BnaFormattedMessage';
import studentStudioBanner from '../assets/images/student_studio_banner_1798445443955.jpg';
import reportVisualImg from '../assets/images/academy_report_visual_1798445444850.jpg';
import '../styles/Portals.css';

function formatDayName(dateStr) {
  const d = new Date(`${String(dateStr).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { weekday: 'short' });
}

function formatTimer(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function formatMinutesAsHms(minutes) {
  const clamped = Math.min(360, Math.max(1, Number(minutes) || 0));
  return formatTimer(clamped * 60);
}

function formatDateLabel(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr).slice(0, 10);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function getQuizTimestampMs() {
  return Date.now();
}

function getClassCategoryLabel(cls) {
  if (!cls) return 'General';
  if (cls.title && String(cls.title).trim()) return String(cls.title).trim();
  const parts = [cls.subject, cls.grade].filter(Boolean);
  return parts.length > 0 ? parts.join(' - ') : cls.class_code || 'General';
}

function getMaterialIconClass(doc) {
  const hint = `${doc?.material_type || ''} ${doc?.file_name || ''} ${doc?.resource_url || ''}`.toLowerCase();
  if (/(video|youtube|youtu\.be|mp4|webm|lecture|recording|loom)/.test(hint)) {
    return 'fa-regular fa-circle-play';
  }
  if (/(pdf|past paper|worksheet|exam|paper)/.test(hint)) {
    return 'fa-regular fa-file-pdf';
  }
  if (/(ppt|slide|deck|presentation)/.test(hint)) {
    return 'fa-regular fa-file-powerpoint';
  }
  if (/(link|http|drive\.google|docs\.google|website)/.test(hint) && !doc?.file_name) {
    return 'fa-solid fa-arrow-up-right-from-square';
  }
  return 'fa-solid fa-book-open';
}

const NEW_MENTOR_APIS_AVAILABLE = false; // UI-only release against existing API

export default function StudentPortal() {
  const navigate = useNavigate();
  const location=useLocation();
  const [session] = useState(() => getActiveSession());
  const [academicEnabled, setAcademicEnabled] = useState(false);
  const [aptitudeScope,setAptitudeScope]=useState(null);
  useEffect(()=>{let alive=true;const abort=new AbortController();if(!NEW_MENTOR_APIS_AVAILABLE){setAptitudeScope({enabled:false,programs:[]});return;}if(session?.token&&session.role==='student')aptitudeRequest(session.token,'scope',undefined,abort.signal).then(d=>{if(alive)setAptitudeScope(d)}).catch(()=>{if(alive)setAptitudeScope({enabled:false,programs:[]})});return()=>{alive=false;abort.abort()}},[session?.token,session?.role]);
  useEffect(() => {
    let alive = true;
    if (session?.token) fetch('/api/student-practice/scope', {
      headers: { Authorization: 'Bearer ' + session.token }, cache: 'no-store',
    }).then(r => r.ok ? r.json() : null).then(d => {
      if (alive) setAcademicEnabled(Boolean(d?.classes?.length));
    }).catch(() => {});
    return () => { alive = false; };
  }, [session?.token]);

  const [dashboard, setDashboard] = useState({
    classes: [],
    materials: [],
    assignments: [],
    attendance: [],
    marks: [],
    quizzes: [],
    quizAttempts: [],
  });
  const [dashboardReady,setDashboardReady]=useState(false);
  const [dashboardError,setDashboardError]=useState('');
  const [selectedClassCode, setSelectedClassCode] = useState('all');
  const [activeTab, setActiveTab] = useState(()=>{const tab=new URLSearchParams(location.search).get('tab');return ['overview','courses','assessments','resources','progress','mentor','aptitude','academic','assignments','quizzes','materials','reports','attendance'].includes(tab)?tab:'overview'});
  const aptitudeEnabled=aptitudeScope?.enabled===true&&Array.isArray(aptitudeScope.programs)&&aptitudeScope.programs.some(p=>['ECAT','MDCAT'].includes(p.program)&&p.classes?.length);
  const aptitudeClassCodes=new Set(aptitudeScope?.programs?.flatMap(p=>p.classes?.map(c=>c.classCode)||[])||[]);
  const aptitudeOnly=aptitudeEnabled&&(dashboardReady||!!dashboardError)&&!dashboard.classes.some(c=>!aptitudeClassCodes.has(c.class_code)&&/^(?:grade\s*)?(?:9|10|11|12)$|\b(?:h?ssc)[ -]?(?:i{1,2}|[12])\b|\bgrade\s*(?:9|10|11|12)\b/i.test(String(c.grade||'').trim()));
  useEffect(()=>{if(aptitudeOnly&&activeTab==='mentor')setActiveTab('aptitude')},[aptitudeOnly,activeTab]);
  useEffect(()=>{const tab=new URLSearchParams(location.search).get('tab');if(['overview','courses','assessments','resources','progress','mentor','aptitude','academic','assignments','quizzes','materials','reports','attendance'].includes(tab))setActiveTab(tab)},[location.search]); // 'overview' | 'reports' | 'assignments' | 'quizzes' | 'attendance' | 'materials'
  const [reportFilter, setReportFilter] = useState('all'); // 'all' | 'test' | 'quiz' | 'assignment' | 'below80'
  const [toast, setToast] = useState('');

  // Assignment Submission State
  const [expandedAsnId, setExpandedAsnId] = useState(null);
  const [submissionFiles, setSubmissionFiles] = useState({});
  const [submissionNotes, setSubmissionNotes] = useState({});

  // Attendance Filter State
  const [attMonthFilter, setAttMonthFilter] = useState('all');
  const [attStatusFilter, setAttStatusFilter] = useState('all');

  // Materials Filter State
  const [matSearch, setMatSearch] = useState('');
  const [matCategory, setMatCategory] = useState('all');

  // Quiz Briefing / Runner / Result Summary State
  const [briefingQuiz, setBriefingQuiz] = useState(null);
  const [chosenMode, setChosenMode] = useState('strict');
  const [cameraPermStatus, setCameraPermStatus] = useState('idle'); // 'idle' | 'asking' | 'granted' | 'denied' | 'error'
  const [cameraPermError, setCameraPermError] = useState('');
  const [activeQuizRun, setActiveQuizRun] = useState(null);
  const [quizSubmitError,setQuizSubmitError]=useState(''); // { quiz, mode, totalSeconds, startedAt, initialStream }
  const [currentQIdx, setCurrentQIdx] = useState(0);
  const [quizAnswers, setQuizAnswers] = useState({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [lastQuizResult, setLastQuizResult] = useState(null);

  const submittedRef = useRef(false);
  const answersRef = useRef({});
  const activeRunRef = useRef(null);
  const recorderRef = useRef(null);
  const preApprovedStreamRef = useRef(null);
  const previewVideoRef = useRef(null);
  const cameraPromptingRef = useRef(false);

  useEffect(() => {
    answersRef.current = quizAnswers;
  }, [quizAnswers]);

  useEffect(() => {
    activeRunRef.current = activeQuizRun;
  }, [activeQuizRun]);

  useEffect(() => {
    if (cameraPermStatus === 'granted' && previewVideoRef.current && preApprovedStreamRef.current) {
      previewVideoRef.current.srcObject = preApprovedStreamRef.current;
    }
  }, [cameraPermStatus, briefingQuiz]);

  useEffect(() => {
    return () => {
      if (preApprovedStreamRef.current) {
        preApprovedStreamRef.current.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            // ignore track cleanup error
          }
        });
        preApprovedStreamRef.current = null;
      }
    };
  }, []);

  const loadDashboard = useCallback(async () => {
    if (!session) return;
    let res;try{res=await fetchStudentDashboard(session.accountId,{verifiedOnly:true});setDashboardReady(true);setDashboardError('')}catch(e){setDashboardReady(false);setDashboardError('Authenticated dashboard is currently unavailable.');setDashboard({classes:[],materials:[],assignments:[],attendance:[],marks:[],quizzes:[],quizAttempts:[]});return;}
    setDashboard({
      classes: res.classes || [],
      materials: res.materials || [],
      assignments: res.assignments || [],
      attendance: res.attendance || [],
      marks: res.marks || [],
      quizzes: res.quizzes || [],
      quizAttempts: res.quizAttempts || [],
    });
  }, [session]);

  useEffect(() => {
    if (!session || session.role !== 'student') {
      navigate('/account', { replace: true });
      return;
    }
    let cancelled = false;
    fetchStudentDashboard(session.accountId,{verifiedOnly:true}).then((res) => {
      if (cancelled) return;
      setDashboardReady(true);setDashboardError('');
      setDashboard({
        classes: res.classes || [],
        materials: res.materials || [],
        assignments: res.assignments || [],
        attendance: res.attendance || [],
        marks: res.marks || [],
        quizzes: res.quizzes || [],
        quizAttempts: res.quizAttempts || [],
      });
    }).catch(()=>{if(!cancelled){setDashboardReady(false);setDashboardError('Authenticated dashboard is currently unavailable.');setDashboard({classes:[],materials:[],assignments:[],attendance:[],marks:[],quizzes:[],quizAttempts:[]})}});
    return () => {
      cancelled = true;
    };
  }, [session, navigate]);

  const finalizeQuizRun = useCallback(
    async ({ tabSwitchViolated = false, timedOut = false } = {}) => {
      const run = activeRunRef.current;
      if (!run || submittedRef.current || !session) return;
      submittedRef.current = true;

      const elapsed = Math.max(1, Math.round((Date.now() - run.startedAt) / 1000));
      let recordingMeta = {
        recording_key: '',
        recording_name: '',
        recording_mime: '',
        recording_size_bytes: 0,
        recording_duration_seconds: 0,
        recording_status: 'none',
      };
      if (recorderRef.current?.stopAndSave) {
        recordingMeta = await recorderRef.current.stopAndSave();
      }

      let res;try{res = await submitStudentQuizAttempt(session.accountId, session.fullName, run.quiz.id, {
        answers: answersRef.current,
        modeUsed: run.mode,
        tabSwitchViolated,
        timedOut,
        timeTakenSeconds: Math.min(elapsed, run.totalSeconds),
        ...recordingMeta,
      });}catch(e){setQuizSubmitError(e.message||'Quiz submission was not confirmed.');setToast('Quiz not submitted. Your answers remain on this screen; contact your teacher.');return;}

      setActiveQuizRun(null);
      setLastQuizResult({
        quizTitle: run.quiz.title,
        attempt: res.attempt,
      });
      await loadDashboard();
      if (tabSwitchViolated) {
        setToast('Quiz stopped due to tab switching (Strict Mode). Recording saved.');
      } else if (timedOut) {
        setToast('Time expired. Quiz submitted automatically.');
      } else {
        setToast(
          recordingMeta.recording_status === 'recorded'
            ? 'Quiz & low-size camera recording saved.'
            : 'Quiz submitted successfully.'
        );
      }
      setTimeout(() => setToast(''), 3800);
    },
    [session, loadDashboard]
  );

  // Quiz Countdown Timer
  useEffect(() => {
    if (!activeQuizRun) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          finalizeQuizRun({ timedOut: true });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [activeQuizRun, finalizeQuizRun]);

  // Strict Mode Enforcement: Stop immediately if tab switches or window blurs (ignore camera prompt popup)
  useEffect(() => {
    if (!activeQuizRun || activeQuizRun.mode !== 'strict') return;

    const isGracePeriod = () =>
      cameraPromptingRef.current || Date.now() - activeQuizRun.startedAt < 1500;

    const handleVisibility = () => {
      if (document.hidden && !isGracePeriod()) {
        finalizeQuizRun({ tabSwitchViolated: true });
      }
    };
    const handleBlur = () => {
      if (!isGracePeriod()) {
        finalizeQuizRun({ tabSwitchViolated: true });
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
    };
  }, [activeQuizRun, finalizeQuizRun]);

  // Scoped Views by Selected Class
  const scopedAssignments = useMemo(
    () =>
      selectedClassCode === 'all'
        ? dashboard.assignments
        : dashboard.assignments.filter((a) => a.class_code === selectedClassCode),
    [dashboard.assignments, selectedClassCode]
  );

  const classByCode = useMemo(() => {
    const map = new Map();
    dashboard.classes.forEach((cls) => {
      map.set(cls.class_code, cls);
    });
    return map;
  }, [dashboard.classes]);

  const materialCategories = useMemo(() => {
    const seen = new Map();
    dashboard.classes.forEach((cls) => {
      seen.set(cls.class_code, getClassCategoryLabel(cls));
    });
    dashboard.materials.forEach((m) => {
      if (m.class_code && !seen.has(m.class_code)) {
        seen.set(
          m.class_code,
          m.subject && m.grade ? `${m.subject} - ${m.grade}` : m.subject || m.class_code
        );
      }
    });
    return [
      { key: 'all', label: 'All' },
      ...Array.from(seen.entries()).map(([key, label]) => ({ key, label })),
    ];
  }, [dashboard.classes, dashboard.materials]);

  const scopedMaterials = useMemo(() => {
    const q = matSearch.trim().toLowerCase();
    return dashboard.materials.filter((m) => {
      if (matCategory !== 'all' && m.class_code !== matCategory) return false;
      if (!q) return true;
      const cls = classByCode.get(m.class_code);
      const classLabel = cls ? getClassCategoryLabel(cls) : m.subject || m.class_code || '';
      return (
        String(m.title).toLowerCase().includes(q) ||
        String(m.description || '').toLowerCase().includes(q) ||
        String(m.material_type || '').toLowerCase().includes(q) ||
        String(classLabel).toLowerCase().includes(q)
      );
    });
  }, [dashboard.materials, matCategory, matSearch, classByCode]);

  const scopedQuizzes = useMemo(
    () =>
      selectedClassCode === 'all'
        ? dashboard.quizzes
        : dashboard.quizzes.filter((q) => q.class_code === selectedClassCode),
    [dashboard.quizzes, selectedClassCode]
  );

  const scopedQuizAttempts = useMemo(
    () =>
      selectedClassCode === 'all'
        ? dashboard.quizAttempts
        : dashboard.quizAttempts.filter((a) => a.class_code === selectedClassCode),
    [dashboard.quizAttempts, selectedClassCode]
  );

  const scopedAttendance = useMemo(
    () =>
      selectedClassCode === 'all'
        ? dashboard.attendance
        : dashboard.attendance.filter((a) => a.class_code === selectedClassCode),
    [dashboard.attendance, selectedClassCode]
  );

  const scopedMarks = useMemo(
    () =>
      selectedClassCode === 'all'
        ? dashboard.marks
        : dashboard.marks.filter((m) => m.class_code === selectedClassCode),
    [dashboard.marks, selectedClassCode]
  );

  const availableAttMonths = useMemo(() => {
    const set = new Set();
    scopedAttendance.forEach((a) => {
      if (a.session_date) set.add(String(a.session_date).slice(0, 7));
    });
    return Array.from(set).sort().reverse();
  }, [scopedAttendance]);

  const filteredAttendanceTable = useMemo(() => {
    return scopedAttendance
      .filter((a) => {
        if (attMonthFilter !== 'all' && !String(a.session_date).startsWith(attMonthFilter)) return false;
        if (attStatusFilter !== 'all' && a.status !== attStatusFilter) return false;
        return true;
      })
      .slice()
      .reverse();
  }, [scopedAttendance, attMonthFilter, attStatusFilter]);

  const monthlyAttendanceChart = useMemo(() => {
    const map = new Map();
    scopedAttendance.forEach((a) => {
      const m = String(a.session_date).slice(0, 7);
      const cur = map.get(m) || { p: 0, l: 0, total: 0 };
      if (a.status === 'present') cur.p += 1;
      if (a.status === 'late') cur.l += 1;
      cur.total += 1;
      map.set(m, cur);
    });
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, s]) => ({
        label: month,
        value: s.total > 0 ? Math.round(((s.p + s.l * 0.5) / s.total) * 100) : 0,
        meta: `${s.p}/${s.total} present`,
      }));
  }, [scopedAttendance]);

  const scoreTrendData = useMemo(() => {
    return scopedMarks.map((m) => ({
      label: m.test_title,
      value:
        Number(m.total_marks) > 0
          ? Math.round((Number(m.obtained_marks) / Number(m.total_marks)) * 100)
          : 0,
      meta: `${m.obtained_marks}/${m.total_marks}`,
    }));
  }, [scopedMarks]);

  const quizChartData = useMemo(() => {
    return scopedQuizAttempts
      .slice()
      .reverse()
      .map((att) => {
        const quiz = dashboard.quizzes.find((q) => q.id === att.quiz_id);
        return {
          label: quiz?.title || 'Quiz',
          value: att.percentage,
          meta: `${att.obtained_marks}/${att.total_marks} · ${att.mode_used}`,
          color: att.tab_switch_violated ? '#b91c1c' : att.percentage >= 75 ? '#15803d' : att.percentage >= 50 ? '#c99a1e' : '#b91c1c',
        };
      });
  }, [scopedQuizAttempts, dashboard.quizzes]);

  const stats = useMemo(() => {
    const p = scopedAttendance.filter((a) => a.status === 'present').length;
    const l = scopedAttendance.filter((a) => a.status === 'late').length;
    const ab = scopedAttendance.filter((a) => a.status === 'absent').length;
    const totalAtt = scopedAttendance.length;
    const attPct = totalAtt > 0 ? Math.round(((p + l * 0.5) / totalAtt) * 100) : 0;

    const avgMarks =
      scoreTrendData.length > 0
        ? Math.round(scoreTrendData.reduce((s, d) => s + d.value, 0) / scoreTrendData.length)
        : 0;

    const quizAvg =
      scopedQuizAttempts.length > 0
        ? Math.round(scopedQuizAttempts.reduce((s, q) => s + q.percentage, 0) / scopedQuizAttempts.length)
        : 0;

    const pendingAsn = scopedAssignments.filter((a) => !a.submitted_at).length;

    return { p, l, ab, totalAtt, attPct, avgMarks, quizAvg, pendingAsn };
  }, [scopedAttendance, scoreTrendData, scopedQuizAttempts, scopedAssignments]);

  // Consolidated Test Reports across Tests, Quizzes, and Graded Assignments
  const testReportItems = useMemo(() => {
    const items = [];
    const seenKeys = new Set();

    scopedMarks.forEach((m, idx) => {
      const total = Number(m.total_marks) || 0;
      const obtained = Number(m.obtained_marks) || 0;
      const pct = total > 0 ? Math.round((obtained / total) * 100) : 0;
      const type = String(m.source_type || 'test').toLowerCase();
      const key = `${m.class_code || ''}|${String(m.test_title || '').trim().toLowerCase()}|${type}`;
      seenKeys.add(key);
      items.push({
        id: `mark-${m.id || idx}`,
        title: m.test_title || 'Assessment',
        classCode: m.class_code || '',
        type: type === 'quiz' ? 'quiz' : type === 'assignment' ? 'assignment' : 'test',
        obtained,
        total,
        percentage: pct,
        date: m.test_date || m.created_at || '',
        note: m.remarks || '',
      });
    });

    scopedQuizAttempts.forEach((att, idx) => {
      const quiz = dashboard.quizzes.find((q) => q.id === att.quiz_id);
      const title = quiz?.title || att.quiz_title || att.quiz_id || 'Quiz';
      const key = `${att.class_code || ''}|${String(title).trim().toLowerCase()}|quiz`;
      if (seenKeys.has(key)) return;
      items.push({
        id: `quiz-${att.id || idx}`,
        title,
        classCode: att.class_code || '',
        type: 'quiz',
        obtained: Number(att.obtained_marks) || 0,
        total: Number(att.total_marks) || 0,
        percentage: Number(att.percentage) || 0,
        date: att.submitted_at || '',
        note: att.tab_switch_violated
          ? 'Stopped (Strict Mode tab switch)'
          : att.status === 'timed_out'
            ? 'Auto-submitted on timer'
            : `${att.mode_used || 'normal'} mode`,
      });
    });

    scopedAssignments.forEach((asn) => {
      if (asn.returned_marks === null || asn.returned_marks === undefined) return;
      const total = Number(asn.max_marks) || 0;
      const obtained = Number(asn.returned_marks) || 0;
      const pct = total > 0 ? Math.round((obtained / total) * 100) : 0;
      const key = `${asn.class_code || ''}|${String(asn.title || '').trim().toLowerCase()}|assignment`;
      if (seenKeys.has(key)) return;
      items.push({
        id: `asn-${asn.id}`,
        title: asn.title || 'Assignment',
        classCode: asn.class_code || '',
        type: 'assignment',
        obtained,
        total,
        percentage: pct,
        date: asn.submitted_at || asn.due_date || '',
        note: asn.teacher_feedback || '',
      });
    });

    return items.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  }, [scopedMarks, scopedQuizAttempts, scopedAssignments, dashboard.quizzes]);

  const reportSummary = useMemo(() => {
    const totalCount = testReportItems.length;
    const avg =
      totalCount > 0
        ? Math.round(testReportItems.reduce((sum, item) => sum + item.percentage, 0) / totalCount)
        : 0;
    const onTrackCount = testReportItems.filter((item) => item.percentage >= 80).length;
    const belowCount = testReportItems.filter((item) => item.percentage < 80).length;
    const lowAttendance = stats.totalAtt > 0 && stats.attPct < 75;
    return { totalCount, avg, onTrackCount, belowCount, lowAttendance };
  }, [testReportItems, stats.totalAtt, stats.attPct]);

  const filteredReportItems = useMemo(() => {
    if (reportFilter === 'below80') return testReportItems.filter((i) => i.percentage < 80);
    if (reportFilter === 'all') return testReportItems;
    return testReportItems.filter((i) => i.type === reportFilter);
  }, [testReportItems, reportFilter]);

  const studentAnalytics = useMemo(() => {
    const chronologicalReports = testReportItems
      .slice()
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))
      .map((item) => ({
        label: item.title,
        value: item.percentage,
        meta: `${item.obtained}/${item.total} · ${item.type.charAt(0).toUpperCase() + item.type.slice(1)}`,
      }));

    const scoreSpark = chronologicalReports.slice(-8).map((d) => d.value);
    const attSpark = monthlyAttendanceChart.slice(-8).map((d) => d.value);
    const quizSpark = quizChartData.slice(-8).map((d) => d.value);

    const typeMeta = [
      { key: 'test', label: 'Tests' },
      { key: 'quiz', label: 'Quizzes' },
      { key: 'assignment', label: 'Assignments' },
    ];
    const byTypeBars = typeMeta
      .map(({ key, label }) => {
        const subset = testReportItems.filter((i) => i.type === key);
        if (subset.length === 0) return null;
        const avg = Math.round(subset.reduce((s, i) => s + i.percentage, 0) / subset.length);
        return {
          key,
          label,
          value: avg,
          sub: `${subset.length} graded record(s)`,
        };
      })
      .filter(Boolean);

    const latestReportBars = testReportItems.slice(0, 8).map((item) => ({
      key: item.id,
      type: item.type,
      label: item.title,
      value: item.percentage,
      sub: `${item.obtained}/${item.total} · ${item.classCode || item.type}`,
    }));

    const attemptedQuizIds = new Set(scopedQuizAttempts.map((a) => a.quiz_id));
    const unattemptedQuizzes = scopedQuizzes.filter((q) => !attemptedQuizIds.has(q.id));
    const weakestItem = testReportItems
      .slice()
      .sort((a, b) => a.percentage - b.percentage)[0];

    const focusBriefItems = [
      reportSummary.belowCount > 0 && weakestItem
        ? {
            num: '01',
            title: `${reportSummary.belowCount} score(s) below 80% target`,
            detail: `Review "${weakestItem.title}" (${weakestItem.percentage}%) first with your class notes.`,
          }
        : {
            num: '01',
            title: reportSummary.totalCount > 0 ? 'All graded scores meet 80%' : 'No graded assessments yet',
            detail:
              reportSummary.totalCount > 0
                ? `Consolidated average is ${reportSummary.avg}% across ${reportSummary.totalCount} record(s).`
                : 'Completed tests, quizzes, and returned assignments will appear here automatically.',
          },
      reportSummary.lowAttendance
        ? {
            num: '02',
            title: `Attendance at ${stats.attPct}% (target 75%)`,
            detail: 'Attend upcoming sessions consistently to bring your rate above 75%.',
          }
        : {
            num: '02',
            title: stats.totalAtt > 0 ? `Attendance healthy at ${stats.attPct}%` : 'Attendance log pending',
            detail:
              stats.totalAtt > 0
                ? `${stats.p} present, ${stats.l} late, ${stats.ab} absent across ${stats.totalAtt} sessions.`
                : 'Session attendance marked by your teacher will track automatically.',
          },
      stats.pendingAsn > 0 || unattemptedQuizzes.length > 0
        ? {
            num: '03',
            title: `${stats.pendingAsn} assignment(s) & ${unattemptedQuizzes.length} quiz(zes) open`,
            detail: 'Submit pending work before deadlines to keep your overall standing on track.',
          }
        : {
            num: '03',
            title: 'No overdue classwork right now',
            detail: 'Use Materials & Grades to revise upcoming chapters and past papers.',
          },
    ];

    return {
      chronologicalReports,
      scoreSpark,
      attSpark,
      quizSpark,
      byTypeBars,
      latestReportBars,
      unattemptedQuizzes,
      pendingTotal: stats.pendingAsn + unattemptedQuizzes.length,
      focusBriefItems,
    };
  }, [
    testReportItems,
    monthlyAttendanceChart,
    quizChartData,
    scopedQuizAttempts,
    scopedQuizzes,
    reportSummary,
    stats,
  ]);

  if (!session || session.role !== 'student') return null;

  const activeClassObj =
    selectedClassCode === 'all'
      ? null
      : dashboard.classes.find((c) => c.class_code === selectedClassCode) || null;

  function stopPreApprovedStream() {
    if (preApprovedStreamRef.current) {
      preApprovedStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore cleanup error
        }
      });
      preApprovedStreamRef.current = null;
    }
  }

  function journalNavigate(tab){
    const next=tab==='mentor'&&aptitudeOnly?'aptitude':tab;
    setActiveTab(next);if(['assessments','progress','resources','courses','overview'].includes(next))setSelectedClassCode('all');
    if(next==='resources'){setMatCategory('all');setMatSearch('')}
    navigate('/account/student?tab='+encodeURIComponent(next),{replace:true});
    if(typeof window!=='undefined')window.scrollTo({top:0,behavior:'instant'});
  }
  function journalTask(task){
    const source=(task.type==='quiz'?dashboard.quizzes:dashboard.assignments).find(x=>String(x.id)===String(task.id)&&x.class_code===task.class_code);
    if(!dashboardReady||!source)return;
    setSelectedClassCode(source.class_code);
    if(task.type==='quiz'){setActiveTab('quizzes');if(!task.done)openQuizBriefing(source)}else{setActiveTab('assignments');setExpandedAsnId(source.id)}
    navigate('/account/student?tab='+(task.type==='quiz'?'quizzes':'assignments'),{replace:true});
  }
  function journalMaterials(code='all',search=''){setSelectedClassCode(code);setMatCategory(code);setMatSearch(search);setActiveTab('materials');navigate('/account/student?tab=materials',{replace:true})}
  function journalProgress(code='all'){setSelectedClassCode(code);setReportFilter('all');setActiveTab('reports');navigate('/account/student?tab=reports',{replace:true})}
  function openAptitudeTask(task){
    if(!task?.canOpen||!['quiz','assignment'].includes(task.type))return;
    const source=(task.type==='quiz'?dashboard.quizzes:dashboard.assignments).find(x=>String(x.id)===String(task.sourceId)&&x.class_code===task.classCode);
    if(!source){setToast('This task is not currently available in your portal. Refresh the plan and try again.');setTimeout(()=>setToast(''),3000);return;}
    setSelectedClassCode(task.classCode);navigate('/account/student',{replace:true});
    if(task.type==='quiz'){setActiveTab('quizzes');openQuizBriefing(source)}else{setActiveTab('assignments');setExpandedAsnId(source.id)}
  }
  function closeQuizBriefing() {
    stopPreApprovedStream();
    setCameraPermStatus('idle');
    setCameraPermError('');
    setBriefingQuiz(null);
  }

  function openQuizBriefing(quiz) {
    if(quiz.archived||quiz.is_active===false)return;
    stopPreApprovedStream();
    setCameraPermStatus('idle');
    setCameraPermError('');
    setBriefingQuiz(quiz);
    setChosenMode(quiz.mode === 'normal' ? 'normal' : 'strict');
  }

  async function requestCameraPermission() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraPermStatus('error');
      setCameraPermError('Camera API is unavailable in this browser (HTTPS is required on Chrome).');
      return null;
    }
    cameraPromptingRef.current = true;
    setCameraPermStatus('asking');
    setCameraPermError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 320, max: 480 },
          height: { ideal: 240, max: 360 },
          frameRate: { ideal: 10, max: 12 },
          facingMode: 'user',
        },
        audio: false,
      });
      stopPreApprovedStream();
      preApprovedStreamRef.current = stream;
      setCameraPermStatus('granted');
      setCameraPermError('');
      return stream;
    } catch (err) {
      const isDenied = err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError';
      setCameraPermStatus(isDenied ? 'denied' : 'error');
      setCameraPermError(
        isDenied
          ? 'Camera permission was blocked. Click the lock/camera icon in your Chrome address bar, set Camera to Allow, and try again.'
          : 'No working webcam was detected. You can still start without video, but it will be marked as unrecorded.'
      );
      return null;
    } finally {
      setTimeout(() => {
        cameraPromptingRef.current = false;
      }, 600);
    }
  }

  async function startQuizSession() {
    if (!briefingQuiz) return;

    // Ask Chrome for camera permission BEFORE starting Strict Mode blur listener or timer
    let streamToUse = preApprovedStreamRef.current;
    if (!streamToUse && cameraPermStatus === 'idle') {
      streamToUse = await requestCameraPermission();
    }
    preApprovedStreamRef.current = null; // Ownership transfers to QuizCameraRecorder

    const effectiveMode = briefingQuiz.mode === 'choice' ? chosenMode : briefingQuiz.mode;
    const clampedMinutes = Math.min(360, Math.max(1, Number(briefingQuiz.time_limit_minutes) || 10));
    const totalSeconds = clampedMinutes * 60;
    submittedRef.current = false;
    setQuizSubmitError('');
    setQuizAnswers({});
    setCurrentQIdx(0);
    setSecondsLeft(totalSeconds);
    setLastQuizResult(null);
    const startedAt = getQuizTimestampMs();
    setActiveQuizRun({
      quiz: briefingQuiz,
      mode: effectiveMode,
      totalSeconds,
      startedAt,
      initialStream: streamToUse || null,
    });
    setCameraPermStatus('idle');
    setCameraPermError('');
    setBriefingQuiz(null);
  }

  async function handleFileSelect(assignmentId, file) {
    if (!file) return;
    const { name, url } = await fileToDataUrl(file);
    setSubmissionFiles((prev) => ({ ...prev, [assignmentId]: { name, url } }));
  }

  async function handleSubmitAssignment(assignmentId) {
    const f = submissionFiles[assignmentId];
    const note = submissionNotes[assignmentId] || 'Submitted work';
    if(dashboard.assignments.find(a=>a.id===assignmentId)?.archived){setToast('This archived assignment is read-only.');return;}
    try{await submitStudentAssignment(session.accountId, assignmentId, {
      submissionNote: note,
      fileName: f?.name || '',
      fileUrl: f?.url || '',
    });
    await loadDashboard();
    setToast('Assignment submitted.');
    setTimeout(() => setToast(''), 2600);
    }catch(e){setToast(e.message||'Submission was not confirmed. Your work remains available.');setTimeout(()=>setToast(''),4500);await loadDashboard();}
  }

  function exportReportCsv() {
    const header = ['Assessment', 'Class', 'Type', 'Obtained', 'Total', 'Percentage', 'Status', 'Date', 'Notes'];
    const rows = testReportItems.map((item) => [
      `"${String(item.title).replace(/"/g, '""')}"`,
      item.classCode,
      item.type,
      item.obtained,
      item.total,
      `${item.percentage}%`,
      item.percentage >= 80 ? 'On Track' : 'Needs Attention (<80%)',
      String(item.date || '').slice(0, 10),
      `"${String(item.note || '').replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BNA-Test-Report-${session.accountId}-${selectedClassCode}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setToast('Test report CSV downloaded.');
    setTimeout(() => setToast(''), 2600);
  }

  const currentQuestion = activeQuizRun?.quiz?.questions?.[currentQIdx] || null;
  const quizProgressPct =
    activeQuizRun && activeQuizRun.quiz.questions.length > 0
      ? Math.round((Object.keys(quizAnswers).length / activeQuizRun.quiz.questions.length) * 100)
      : 0;

  const studentNavGroups = [
    {
      label: 'Workspace',
      items: [
        { id: 'overview', label: 'Overview', icon: 'fa-house' },
        { id: 'reports', label: 'Test Reports', icon: 'fa-file-lines', count: reportSummary.totalCount },
        { id: 'assignments', label: 'Assignments', icon: 'fa-list-check', count: scopedAssignments.length },
      ],
    },
    {
      label: 'Learning',
      items: [
        { id: 'quizzes', label: 'Quizzes & Results', icon: 'fa-stopwatch', count: scopedQuizzes.length },
        { id: 'attendance', label: 'Attendance', icon: 'fa-calendar-check', count: `${stats.attPct}%` },
        ...(!aptitudeOnly?[{id:'mentor',label:'BNA AI Mentor',icon:'fa-graduation-cap'}]:[]),
        ...(aptitudeEnabled?[{id:'aptitude',label:'Today’s Sprint',icon:'fa-calendar-day'}]:[]),
        ...(academicEnabled ? [{ id: 'academic', label: 'BNA AI Practice', icon: 'fa-brain' }] : []),
        { id: 'materials', label: 'Study Materials', icon: 'fa-book-open', count: scopedMaterials.length },
      ],
    },
  ];
  const activeStudentNav =
    studentNavGroups
      .flatMap((g) => g.items.map((item) => ({ ...item, group: g.label })))
      .find((item) => item.id === activeTab) || { group: 'Workspace', label: 'Overview' };

  return (
    <main className={'bna-p-page is-sidebar-layout bna-portal-sidebar-page aj-shell '+(['assignments','quizzes','materials','reports','attendance','academic'].includes(activeTab)?'aj-detail':'')}>
      <JournalHeader session={session} activeTab={activeTab} onNavigate={journalNavigate} onSignOut={()=>{clearActiveSession();navigate('/account',{replace:true})}}/>
      {toast && (
        <div className="bna-p-toast" role="status">
          <i className="fa-solid fa-circle-check" aria-hidden="true"></i>
          <span>{toast}</span>
        </div>
      )}

      <div className="bna-admin-shell bna-portal-sidebar-layout">
        {/* Desktop Left Sidebar Navigation (Hidden on mobile <= 1120px) */}
        <aside className="bna-admin-sidebar" aria-label="Student Navigation">
          <div className="bna-sidebar-brand">
            <strong>BNA Student</strong>
            <span>Learning Workspace</span>
          </div>

          {studentNavGroups.map((group) => (
            <div key={group.label} className="bna-sidebar-group">
              <div className="bna-sidebar-label">{group.label}</div>
              {group.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`bna-sidebar-link ${activeTab === item.id ? 'is-active' : ''}`}
                  onClick={() => setActiveTab(item.id)}
                >
                  <span className="bna-sidebar-link-main">
                    <i className={`fa-solid ${item.icon}`} aria-hidden="true"></i>
                    <span>{item.label}</span>
                  </span>
                  {item.count !== undefined && <span className="bna-sidebar-count">{item.count}</span>}
                </button>
              ))}
            </div>
          ))}

          <div className="bna-sidebar-foot">
            <div className="bna-sidebar-user">
              Signed in as
              <strong>{session.fullName || session.accountId}</strong>
              <span className="bna-sidebar-user-id">{session.accountId}</span>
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
          <header className="bna-admin-topbar no-print">
            <div className="bna-breadcrumb">
              <span>{activeStudentNav.group}</span>
              <span aria-hidden="true">/</span>
              <strong>{activeStudentNav.label}</strong>
              {activeClassObj?.class_code && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="bna-mono">{activeClassObj.class_code}</span>
                </>
              )}
            </div>
            <div className="bna-meta-line">
              <span className="bna-mono">{session.accountId}</span>
              <span className="bna-meta-sep">·</span>
              <span>{session.fullName}</span>
            </div>
          </header>

          <div className="bna-admin-content">
      <div className="bna-p-container">
        <div className="bna-toolbar bna-portal-mobile-toolbar">
          <div className="bna-meta-line">
            <span>Student Portal</span>
            <span className="bna-meta-sep">·</span>
            <span className="bna-mono">{session.accountId}</span>
            <span className="bna-meta-sep">·</span>
            <span>{session.fullName}</span>
          </div>
          <button
            type="button"
            className="bna-btn bna-btn-secondary bna-btn-sm"
            onClick={() => {
              clearActiveSession();
              navigate('/account');
            }}
          >
            <i className="fa-solid fa-right-from-bracket" aria-hidden="true"></i> Sign Out
          </button>
        </div>

        {/* Student Studio Header Banner with Real Imagery */}
        <section className="bna-studio-hero-banner">
          <img
            src={studentStudioBanner}
            alt="Warm student study desk with amber lamp and open notebook"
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
                {activeClassObj
                  ? `Student Studio · ${activeClassObj.subject} · ${activeClassObj.grade}`
                  : 'BNA Student Studio · Live Learning Space'}
              </div>
              <h1 className="bna-studio-hero-title">
                {activeClassObj ? activeClassObj.title : `Welcome back, ${session.fullName}`}
              </h1>
              <p className="bna-studio-hero-sub">
                {activeClassObj
                  ? `Instructor: ${activeClassObj.teacher_name || activeClassObj.teacher_account_id}${activeClassObj.schedule_text ? ` · ${activeClassObj.schedule_text}` : ''}`
                  : `${dashboard.classes.length} enrolled subject class(es) · Track assignments, timed quizzes, attendance, and test reports in one calm workspace.`}
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'flex-end' }}>
              <div className="bna-studio-hero-metrics">
                <div className="bna-studio-metric">
                  <span>Attendance</span>
                  <strong>{stats.totalAtt ? `${stats.attPct}%` : '—'}</strong>
                </div>
                <div className="bna-studio-metric">
                  <span>Test Avg</span>
                  <strong>{reportSummary.totalCount ? `${reportSummary.avg}%` : '—'}</strong>
                </div>
                <div className="bna-studio-metric">
                  <span>Pending</span>
                  <strong>{stats.pendingAsn}</strong>
                </div>
              </div>
              <div className="bna-studio-hero-actions">
                <button
                  type="button"
                  className="bna-btn bna-btn-crystal bna-btn-sm"
                  onClick={() => setActiveTab('reports')}
                >
                  <i className="fa-solid fa-file-lines" aria-hidden="true"></i> Test Reports
                </button>
                <button
                  type="button"
                  className="bna-btn bna-btn-gold bna-btn-sm"
                  onClick={() => setActiveTab('quizzes')}
                >
                  <i className="fa-solid fa-stopwatch" aria-hidden="true"></i> Open Quizzes
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Supportive Personal Target Notice (<80% Assessment or <75% Attendance) */}
        {(reportSummary.belowCount > 0 || reportSummary.lowAttendance) && (
          <div className="bna-alert-banner is-soft no-print" role="status">
            <div className="bna-alert-banner-main">
              <div className="bna-alert-icon-wrap" aria-hidden="true">
                <i className="fa-solid fa-triangle-exclamation"></i>
              </div>
              <div>
                <h4>Stay on Track Notice</h4>
                <p>
                  {reportSummary.belowCount > 0 && (
                    <>
                      <strong>{reportSummary.belowCount}</strong> test/quiz/assignment result(s) are below the{' '}
                      <strong>80%</strong> academy target.{' '}
                    </>
                  )}
                  {reportSummary.lowAttendance && (
                    <>
                      Your attendance is currently <strong>{stats.attPct}%</strong> (target is <strong>75%</strong>).{' '}
                    </>
                  )}
                  Your subject teacher receives these progress alerts so they can help you catch up early.
                </p>
              </div>
            </div>
            <button
              type="button"
              className="bna-btn bna-btn-secondary bna-btn-sm"
              onClick={() => {
                setReportFilter(reportSummary.belowCount > 0 ? 'below80' : 'all');
                setActiveTab('reports');
              }}
            >
              Review Report
            </button>
          </div>
        )}

        {/* Subject Class Section Switcher */}
        {dashboard.classes.length > 0 && (
          <div className="bna-class-grid" role="tablist" aria-label="Enrolled Classes">
            <button
              type="button"
              role="tab"
              aria-selected={selectedClassCode === 'all'}
              className={`bna-class-tile ${selectedClassCode === 'all' ? 'is-active' : ''}`}
              onClick={() => {
                setSelectedClassCode('all');
                setMatCategory('all');
              }}
            >
              <div className="bna-meta-line">All Enrolled Subjects</div>
              <strong>Unified Dashboard</strong>
              <div className="bna-meta-line">{dashboard.classes.length} active class(es)</div>
            </button>
            {dashboard.classes.map((cls) => (
              <button
                key={cls.class_code}
                type="button"
                role="tab"
                aria-selected={selectedClassCode === cls.class_code}
                className={`bna-class-tile ${selectedClassCode === cls.class_code ? 'is-active' : ''}`}
                onClick={() => {
                  setSelectedClassCode(cls.class_code);
                  setMatCategory(cls.class_code);
                }}
              >
                <div className="bna-meta-line">
                  <span className="bna-mono">{cls.class_code}</span>
                  <span className="bna-meta-sep">·</span>
                  <span>{cls.subject}</span>
                </div>
                <strong>{cls.title}</strong>
                <div className="bna-meta-line">{cls.teacher_name || cls.teacher_account_id}</div>
              </button>
            ))}
          </div>
        )}

        {/* Navigation Tabs (Mobile/Tablet view; Desktop uses left sidebar) */}
        <nav className="bna-tabs-bar no-print bna-portal-mobile-tabs" aria-label="Student Sections">
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'reports', label: 'Test Reports', count: reportSummary.totalCount },
            { id: 'assignments', label: 'Assignments', count: scopedAssignments.length },
            { id: 'quizzes', label: 'Quizzes & Results', count: scopedQuizzes.length },
            { id: 'attendance', label: 'Attendance', count: `${stats.attPct}%` },
            ...(!aptitudeOnly?[{id:'mentor',label:'BNA AI Mentor'}]:[]),
            ...(aptitudeEnabled?[{id:'aptitude',label:'Today’s Sprint'}]:[]),
            ...(academicEnabled ? [{ id: 'academic', label: 'BNA AI Practice' }] : []),
            { id: 'materials', label: 'Study Materials', count: scopedMaterials.length },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`bna-tab-btn ${activeTab === tab.id ? 'is-active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined && <span className="bna-tab-count">{tab.count}</span>}
            </button>
          ))}
        </nav>

        {(['overview','courses','assessments','resources','progress'].includes(activeTab)&&!(activeTab==='overview'&&aptitudeOnly))&&<AcademicJournal key={activeTab} view={activeTab} dashboard={dashboard} verified={dashboardReady&&!dashboardError} loading={!dashboardReady&&!dashboardError} error={dashboardError} onNavigate={journalNavigate} onTask={journalTask} onCourse={c=>journalMaterials(c.class_code,'')} onMaterials={journalMaterials} onProgress={journalProgress} aptitudeAvailable={aptitudeEnabled}/>}
        {(activeTab==='aptitude'||activeTab==='overview'&&aptitudeOnly)&&NEW_MENTOR_APIS_AVAILABLE&&<AptitudeDailyMentor key={session?.token} session={session} scope={aptitudeScope||{enabled:false,programs:[]}} openTask={openAptitudeTask} onExit={()=>journalNavigate('courses')}/>}
        {activeTab==='mentor'&&aptitudeScope!==null&&(dashboardReady||!!dashboardError)&&!aptitudeOnly&&<AcademicJournal view="mentor" dashboard={dashboard} verified={dashboardReady&&!dashboardError} onNavigate={journalNavigate} practiceAvailable={academicEnabled}>{NEW_MENTOR_APIS_AVAILABLE?<StudentMentor key={session?.token} session={session} MathText={MathText} Blocks={Blocks} WorkedAnswer={WorkedAnswer} FormattedReply={BnaFormattedMessage} planPanel={props=><StudentPlanPanel {...props}/>} onExit={()=>journalNavigate('overview')} shortcuts={[...(scopedMaterials.length?[{label:'Study materials',onClick:()=>journalNavigate('resources')}]:[]),...(scopedQuizzes.length?[{label:'Quizzes & results',onClick:()=>journalNavigate('assessments')}]:[]),...(scopedAssignments.length?[{label:'Assignments',onClick:()=>journalNavigate('assignments')}]:[])]}/>:<JournalPracticeMentor session={session} practiceAvailable={academicEnabled}/>}</AcademicJournal>}
        {activeTab==='aptitude'&&!NEW_MENTOR_APIS_AVAILABLE&&<AcademicJournal view="mentor" dashboard={dashboard} verified={dashboardReady&&!dashboardError} onNavigate={journalNavigate} practiceAvailable={academicEnabled}><JournalPracticeMentor session={session} practiceAvailable={false} aptitude/></AcademicJournal>}
        {['assignments','quizzes','materials','reports','attendance','academic'].includes(activeTab)&&<JournalDetailHeader activeTab={activeTab} onNavigate={journalNavigate}/>}
        {activeTab === 'academic' && academicEnabled && <AcademicPractice key={session?.token} session={session} />}

        {/* 1. OVERVIEW */}
        {activeTab === 'legacy-overview' && (
          <section className="bna-form-stack">
            <div className="bna-kpi-pro-grid">
              <button
                type="button"
                className="bna-kpi-pro-card"
                onClick={() => setActiveTab('attendance')}
              >
                <div className="bna-kpi-pro-top">
                  <div>
                    <span className="bna-kpi-pro-label">Attendance vs 75%</span>
                    <strong className="bna-kpi-pro-value">
                      {stats.totalAtt ? `${stats.attPct}%` : '—'}
                    </strong>
                  </div>
                  <span
                    className={`bna-kpi-pro-icon ${
                      reportSummary.lowAttendance ? 'is-red' : 'is-green'
                    }`}
                    aria-hidden="true"
                  >
                    <i className="fa-solid fa-calendar-check"></i>
                  </span>
                </div>
                <div className="bna-kpi-pro-foot">
                  <span
                    className={
                      reportSummary.lowAttendance ? 'bna-status-text is-red' : 'bna-kpi-pro-note'
                    }
                  >
                    {stats.totalAtt === 0
                      ? 'No sessions recorded yet'
                      : `${stats.totalAtt} session(s) logged`}
                  </span>
                  <SparklineMini
                    values={studentAnalytics.attSpark}
                    color={reportSummary.lowAttendance ? 'var(--p-red)' : 'var(--p-green)'}
                    height={26}
                  />
                </div>
              </button>

              <button
                type="button"
                className="bna-kpi-pro-card"
                onClick={() => setActiveTab('reports')}
              >
                <div className="bna-kpi-pro-top">
                  <div>
                    <span className="bna-kpi-pro-label">Overall Avg vs 80%</span>
                    <strong className="bna-kpi-pro-value">
                      {reportSummary.totalCount ? `${reportSummary.avg}%` : '—'}
                    </strong>
                  </div>
                  <span
                    className={`bna-kpi-pro-icon ${
                      reportSummary.totalCount > 0 && reportSummary.avg < 80 ? 'is-red' : 'is-gold'
                    }`}
                    aria-hidden="true"
                  >
                    <i className="fa-solid fa-chart-line"></i>
                  </span>
                </div>
                <div className="bna-kpi-pro-foot">
                  <span
                    className={
                      reportSummary.belowCount > 0 ? 'bna-status-text is-red' : 'bna-kpi-pro-note'
                    }
                  >
                    {reportSummary.totalCount === 0
                      ? 'No graded items yet'
                      : reportSummary.belowCount > 0
                        ? `${reportSummary.belowCount} below 80% target`
                        : `${reportSummary.totalCount} graded & on track`}
                  </span>
                  <SparklineMini
                    values={studentAnalytics.scoreSpark}
                    color={
                      reportSummary.totalCount > 0 && reportSummary.avg < 80
                        ? 'var(--p-red)'
                        : 'var(--p-gold)'
                    }
                    height={26}
                  />
                </div>
              </button>

              <button
                type="button"
                className="bna-kpi-pro-card"
                onClick={() => setActiveTab('quizzes')}
              >
                <div className="bna-kpi-pro-top">
                  <div>
                    <span className="bna-kpi-pro-label">Quiz Average</span>
                    <strong className="bna-kpi-pro-value">
                      {scopedQuizAttempts.length ? `${stats.quizAvg}%` : '—'}
                    </strong>
                  </div>
                  <span className="bna-kpi-pro-icon is-gold" aria-hidden="true">
                    <i className="fa-solid fa-stopwatch"></i>
                  </span>
                </div>
                <div className="bna-kpi-pro-foot">
                  <span className="bna-kpi-pro-note">
                    {scopedQuizAttempts.length} completed attempt(s)
                  </span>
                  <SparklineMini
                    values={studentAnalytics.quizSpark}
                    color="var(--p-gold)"
                    height={26}
                  />
                </div>
              </button>

              <button
                type="button"
                className="bna-kpi-pro-card"
                onClick={() =>
                  setActiveTab(stats.pendingAsn > 0 ? 'assignments' : 'quizzes')
                }
              >
                <div className="bna-kpi-pro-top">
                  <div>
                    <span className="bna-kpi-pro-label">Pending Work</span>
                    <strong className="bna-kpi-pro-value">{studentAnalytics.pendingTotal}</strong>
                  </div>
                  <span
                    className={`bna-kpi-pro-icon ${
                      studentAnalytics.pendingTotal > 0 ? 'is-gold' : 'is-green'
                    }`}
                    aria-hidden="true"
                  >
                    <i className="fa-solid fa-list-check"></i>
                  </span>
                </div>
                <div className="bna-kpi-pro-foot">
                  <span className="bna-kpi-pro-note">
                    {stats.pendingAsn} assignment(s) · {studentAnalytics.unattemptedQuizzes.length}{' '}
                    quiz(zes)
                  </span>
                </div>
              </button>
            </div>

            <div className="bna-gauge-grid">
              <RadialGaugeCard
                label="Assessment Score Target"
                value={reportSummary.avg}
                target={80}
                hasData={reportSummary.totalCount > 0}
                subtitle={
                  reportSummary.totalCount > 0
                    ? `${reportSummary.onTrackCount} of ${reportSummary.totalCount} graded record(s) meet the 80% target.`
                    : 'Your score gauge activates once your first test, quiz, or assignment is graded.'
                }
              />
              <RadialGaugeCard
                label="Attendance Target"
                value={stats.attPct}
                target={75}
                hasData={stats.totalAtt > 0}
                subtitle={
                  stats.totalAtt > 0
                    ? `${stats.p} present · ${stats.l} late · ${stats.ab} absent across ${stats.totalAtt} sessions.`
                    : 'Your attendance gauge activates once your teacher logs the first class session.'
                }
              />
            </div>

            <div className="bna-dash-grid-main">
              <div className="bna-surface">
                <div className="bna-surface-head">
                  <div>
                    <h3>Academic Score Momentum</h3>
                    <p>Tests, quizzes, and returned assignments against the 80% benchmark</p>
                  </div>
                  <button
                    type="button"
                    className="bna-card-link-btn"
                    onClick={() => setActiveTab('reports')}
                  >
                    Full report
                  </button>
                </div>
                <TrendLineChart
                  data={studentAnalytics.chronologicalReports}
                  strokeColor="#c99a1e"
                  targetValue={80}
                  targetLabel="Target"
                  ariaLabel="Academic score momentum over time"
                  height={252}
                />
              </div>

              <aside className="bna-focus-card" aria-label="Study Focus Brief">
                <div>
                  <div className="bna-focus-top">
                    <span className="bna-focus-badge" aria-hidden="true">
                      <i className="fa-solid fa-compass"></i>
                    </span>
                    <div>
                      <div className="bna-focus-kicker">Study Focus Brief</div>
                      <div className="bna-kpi-pro-note">Live summary from your records</div>
                    </div>
                  </div>
                  <h3 className="bna-focus-title">Where should you focus today?</h3>
                  <p className="bna-focus-sub">
                    Actionable priorities computed from your latest grades, attendance, and deadlines.
                  </p>
                  <div className="bna-focus-list" style={{ marginTop: 14 }}>
                    {studentAnalytics.focusBriefItems.map((item) => (
                      <div key={item.num} className="bna-focus-item">
                        <span className="bna-focus-num">{item.num}</span>
                        <div>
                          <strong>{item.title}</strong>
                          <span>{item.detail}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  className="bna-btn bna-btn-gold"
                  style={{ width: '100%' }}
                  onClick={() => {
                    setReportFilter(reportSummary.belowCount > 0 ? 'below80' : 'all');
                    setActiveTab('reports');
                  }}
                >
                  Open Test Reports
                </button>
              </aside>
            </div>

            <div className="bna-dash-grid-even">
              <div className="bna-surface">
                <div className="bna-surface-head">
                  <div>
                    <h3>Scores by Assessment Type</h3>
                    <p>Click a category bar to filter your Test Reports</p>
                  </div>
                  <button
                    type="button"
                    className="bna-card-link-btn"
                    onClick={() => {
                      setReportFilter('all');
                      setActiveTab('reports');
                    }}
                  >
                    Compare all
                  </button>
                </div>
                <HorizontalBarChart
                  data={studentAnalytics.byTypeBars}
                  targetValue={80}
                  targetLabel="Target"
                  emptyText="Graded tests, quizzes, and assignments will compare here."
                  onItemClick={(item) => {
                    setReportFilter(item.key);
                    setActiveTab('reports');
                  }}
                />
              </div>

              <div className="bna-surface">
                <div className="bna-surface-head">
                  <div>
                    <h3>Attendance Breakdown</h3>
                    <p>Hover or tap a segment to inspect exact counts</p>
                  </div>
                  <button
                    type="button"
                    className="bna-card-link-btn"
                    onClick={() => setActiveTab('attendance')}
                  >
                    Open log
                  </button>
                </div>
                <DonutRingChart
                  centerValue={`${stats.attPct}%`}
                  centerLabel="Rate"
                  segments={[
                    { label: 'Present', value: stats.p, color: '#15803d' },
                    { label: 'Late', value: stats.l, color: '#c99a1e' },
                    { label: 'Absent', value: stats.ab, color: '#b91c1c' },
                  ]}
                />
              </div>
            </div>

            <div className="bna-surface">
              <div className="bna-surface-head">
                <div>
                  <h3>Priority Queue</h3>
                  <p>Quick actions to stay ahead in your enrolled classes</p>
                </div>
              </div>
              <div className="bna-queue-list">
                <div className="bna-queue-row">
                  <div className="bna-queue-left">
                    <span className="bna-kpi-pro-icon is-gold" aria-hidden="true">
                      <i className="fa-solid fa-stopwatch"></i>
                    </span>
                    <div>
                      <strong>Quizzes waiting</strong>
                      <small>
                        {studentAnalytics.unattemptedQuizzes.length > 0
                          ? `${studentAnalytics.unattemptedQuizzes.length} unattempted quiz(zes) available`
                          : 'All available quizzes attempted'}
                      </small>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="bna-btn bna-btn-secondary bna-btn-sm"
                    onClick={() => setActiveTab('quizzes')}
                  >
                    Open quizzes
                  </button>
                </div>

                <div className="bna-queue-row">
                  <div className="bna-queue-left">
                    <span className="bna-kpi-pro-icon is-gold" aria-hidden="true">
                      <i className="fa-solid fa-clipboard-list"></i>
                    </span>
                    <div>
                      <strong>Assignments to submit</strong>
                      <small>
                        {stats.pendingAsn > 0
                          ? `${stats.pendingAsn} assignment(s) pending turn-in`
                          : 'Every assigned task has been turned in'}
                      </small>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="bna-btn bna-btn-secondary bna-btn-sm"
                    onClick={() => setActiveTab('assignments')}
                  >
                    Submit work
                  </button>
                </div>

                <div className="bna-queue-row">
                  <div className="bna-queue-left">
                    <span
                      className={`bna-kpi-pro-icon ${
                        reportSummary.belowCount > 0 ? 'is-red' : 'is-green'
                      }`}
                      aria-hidden="true"
                    >
                      <i className="fa-solid fa-file-lines"></i>
                    </span>
                    <div>
                      <strong>Consolidated test report</strong>
                      <small>
                        {reportSummary.belowCount > 0
                          ? `${reportSummary.belowCount} result(s) below 80% need review`
                          : `${reportSummary.totalCount} graded record(s) ready to print or export`}
                      </small>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="bna-btn bna-btn-secondary bna-btn-sm"
                    onClick={() => {
                      setReportFilter(reportSummary.belowCount > 0 ? 'below80' : 'all');
                      setActiveTab('reports');
                    }}
                  >
                    View report
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 1B. CONSOLIDATED TEST REPORTS */}
        {activeTab === 'reports' && (
          <section className="bna-form-stack">
            <div className="bna-report-header-card">
              <div className="bna-report-header-copy">
                <div>
                  <div className="bna-studio-eyebrow" style={{ color: 'var(--p-accent)' }}>
                    Academic Progress Ledger · {session.accountId}
                  </div>
                  <h2 style={{ margin: '2px 0 6px', fontFamily: 'var(--p-font-display)', fontSize: '1.55rem' }}>
                    Consolidated Test Reports
                  </h2>
                  <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--p-text-secondary)' }}>
                    Tests, quizzes, and graded assignments combined into one printable report. Academy targets:{' '}
                    <strong>80%+</strong> on every assessment and <strong>75%+</strong> attendance.
                  </p>
                </div>
                <div className="bna-toolbar-group no-print">
                  <button
                    type="button"
                    className="bna-btn bna-btn-primary bna-btn-sm"
                    onClick={exportReportCsv}
                    disabled={testReportItems.length === 0}
                  >
                    <i className="fa-solid fa-download" aria-hidden="true"></i> Export CSV
                  </button>
                  <button
                    type="button"
                    className="bna-btn bna-btn-secondary bna-btn-sm"
                    onClick={() => window.print()}
                  >
                    <i className="fa-solid fa-print" aria-hidden="true"></i> Print Report
                  </button>
                </div>
              </div>
              <div className="bna-report-header-media">
                <img
                  src={reportVisualImg}
                  alt="Neatly arranged academic test report papers on a calm dark desk"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              </div>
            </div>

            <div className="bna-report-kpi-grid">
              <div className="bna-report-kpi">
                <span className="bna-report-kpi-label">Consolidated Average</span>
                <span className="bna-report-kpi-value">
                  {reportSummary.totalCount ? `${reportSummary.avg}%` : '—'}
                </span>
                <span className="bna-report-kpi-note">
                  {reportSummary.totalCount} graded record(s)
                </span>
              </div>
              <div className="bna-report-kpi">
                <span className="bna-report-kpi-label">On Track (≥80%)</span>
                <span className="bna-report-kpi-value" style={{ color: 'var(--p-green)' }}>
                  {reportSummary.onTrackCount}
                </span>
                <span className="bna-report-kpi-note">Meeting academy target</span>
              </div>
              <div className="bna-report-kpi">
                <span className="bna-report-kpi-label">Below 80%</span>
                <span
                  className="bna-report-kpi-value"
                  style={{ color: reportSummary.belowCount > 0 ? 'var(--p-red)' : 'var(--p-text)' }}
                >
                  {reportSummary.belowCount}
                </span>
                <span className="bna-report-kpi-note">
                  {reportSummary.belowCount > 0 ? 'Needs teacher review' : 'All scores on track'}
                </span>
              </div>
              <div className="bna-report-kpi">
                <span className="bna-report-kpi-label">Attendance vs 75%</span>
                <span
                  className="bna-report-kpi-value"
                  style={{ color: reportSummary.lowAttendance ? 'var(--p-red)' : 'var(--p-green)' }}
                >
                  {stats.totalAtt ? `${stats.attPct}%` : '—'}
                </span>
                <span className="bna-report-kpi-note">
                  {stats.totalAtt === 0
                    ? 'No sessions yet'
                    : reportSummary.lowAttendance
                      ? 'Below 75% target'
                      : 'Healthy attendance'}
                </span>
              </div>
            </div>

            <div className="bna-dash-grid-even no-print">
              <div className="bna-surface">
                <div className="bna-surface-head">
                  <div>
                    <h3>Latest Assessment Scores vs 80%</h3>
                    <p>Click any bar to filter by its assessment category</p>
                  </div>
                </div>
                <HorizontalBarChart
                  data={studentAnalytics.latestReportBars}
                  targetValue={80}
                  targetLabel="Target"
                  emptyText="Graded records will plot here automatically."
                  onItemClick={(item) => setReportFilter(item.type || 'all')}
                />
              </div>

              <div className="bna-surface">
                <div className="bna-surface-head">
                  <div>
                    <h3>Target Standing Distribution</h3>
                    <p>Share of assessments meeting the 80% benchmark</p>
                  </div>
                  {reportSummary.belowCount > 0 && (
                    <button
                      type="button"
                      className="bna-card-link-btn"
                      onClick={() => setReportFilter('below80')}
                    >
                      Show below 80%
                    </button>
                  )}
                </div>
                <DonutRingChart
                  centerValue={reportSummary.totalCount ? `${reportSummary.avg}%` : '—'}
                  centerLabel="Average"
                  segments={[
                    { label: 'On Track (≥80%)', value: reportSummary.onTrackCount, color: '#15803d' },
                    { label: 'Below 80%', value: reportSummary.belowCount, color: '#b91c1c' },
                  ]}
                />
              </div>
            </div>

            <div className="bna-surface-flush">
              <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--p-border)' }}>
                <div className="bna-toolbar">
                  <h3 style={{ margin: 0, fontFamily: 'var(--p-font-body)', fontSize: '1rem' }}>
                    Detailed Assessment Breakdown ({filteredReportItems.length})
                  </h3>
                  <div className="bna-seg-group no-print" role="group" aria-label="Filter test reports">
                    {[
                      { id: 'all', label: 'All' },
                      { id: 'test', label: 'Tests' },
                      { id: 'quiz', label: 'Quizzes' },
                      { id: 'assignment', label: 'Assignments' },
                      { id: 'below80', label: `Below 80% (${reportSummary.belowCount})` },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        className={`bna-seg-btn ${reportFilter === f.id ? 'is-active' : ''}`}
                        onClick={() => setReportFilter(f.id)}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="bna-table-wrap">
                <table className="bna-table">
                  <thead>
                    <tr>
                      <th>Assessment</th>
                      <th>Type</th>
                      <th className="is-num">Score</th>
                      <th>Progress</th>
                      <th className="is-num">%</th>
                      <th>Status</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredReportItems.map((item) => {
                      const onTrack = item.percentage >= 80;
                      return (
                        <tr key={item.id} className={!onTrack ? 'bna-flag-row' : ''}>
                          <td>
                            <span className="bna-table-primary">{item.title}</span>
                            <span className="bna-table-sub">
                              {item.classCode}
                              {item.note ? ` · ${item.note}` : ''}
                            </span>
                          </td>
                          <td style={{ textTransform: 'capitalize' }}>{item.type}</td>
                          <td className="is-num bna-mono">
                            {item.obtained}/{item.total}
                          </td>
                          <td style={{ minWidth: 110 }}>
                            <div className="bna-progress-track" aria-hidden="true">
                              <div
                                className={`bna-progress-fill ${onTrack ? 'is-ok' : 'is-risk'}`}
                                style={{ width: `${Math.min(100, Math.max(0, item.percentage))}%` }}
                              />
                            </div>
                          </td>
                          <td className="is-num bna-mono" style={{ fontWeight: 700 }}>
                            {item.percentage}%
                          </td>
                          <td>
                            <span className={`bna-status-text ${onTrack ? 'is-green' : 'is-red'}`}>
                              <i
                                className={`fa-solid ${onTrack ? 'fa-circle-check' : 'fa-triangle-exclamation'}`}
                                aria-hidden="true"
                              ></i>
                              {onTrack ? 'On Track' : 'Needs Attention'}
                            </span>
                          </td>
                          <td className="bna-mono">{formatDateLabel(item.date)}</td>
                        </tr>
                      );
                    })}
                    {filteredReportItems.length === 0 && (
                      <tr>
                        <td colSpan={7} className="bna-empty-state">
                          No test report entries match this filter yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* 2. GCR-STYLE ASSIGNMENTS */}
        {activeTab === 'assignments' && (
          <div className="bna-gcr-list">
            {scopedAssignments.map((asn) => {
              const isOpen = expandedAsnId === asn.id;
              return (
                <div key={asn.id} className="bna-gcr-card">
                  <div
                    className="bna-gcr-card-top"
                    onClick={() => setExpandedAsnId(isOpen ? null : asn.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') setExpandedAsnId(isOpen ? null : asn.id);
                    }}
                  >
                    <div className="bna-gcr-icon">
                      <i className="fa-solid fa-clipboard-list" aria-hidden="true"></i>
                    </div>
                    <div className="bna-gcr-summary">
                      <h4>{asn.title}{asn.archived?' · Archived':''}</h4>
                      <div className="bna-meta-line">
                        <span>{asn.subject || asn.class_code}</span>
                        <span className="bna-meta-sep">·</span>
                        <span>Due {String(asn.due_date).slice(0, 10)}</span>
                        <span className="bna-meta-sep">·</span>
                        <span className="bna-tabular">{asn.max_marks} marks</span>
                      </div>
                    </div>
                    <div>
                      {asn.returned_marks !== null && asn.returned_marks !== undefined ? (
                        <span className="bna-status-text is-green bna-mono">
                          Graded {asn.returned_marks}/{asn.max_marks}
                        </span>
                      ) : asn.submitted_at ? (
                        <span className="bna-status-text is-blue">Turned in</span>
                      ) : (
                        <span className="bna-status-text is-amber">Assigned</span>
                      )}
                    </div>
                    <i
                      className={`fa-solid ${isOpen ? 'fa-chevron-up' : 'fa-chevron-down'}`}
                      style={{ color: 'var(--p-text-muted)' }}
                      aria-hidden="true"
                    ></i>
                  </div>

                  {isOpen && (
                    <div className="bna-gcr-body">
                      {asn.instructions && <p className="bna-gcr-instructions">{asn.instructions}</p>}
                      {asn.attachment_name && asn.attachment_url && (
                        <a href={asn.attachment_url} download={asn.attachment_name} className="bna-gcr-attachment">
                          <i className="fa-solid fa-paperclip" aria-hidden="true"></i>
                          <span>{asn.attachment_name}</span>
                        </a>
                      )}
                      {asn.teacher_feedback && (
                        <div className="bna-notice is-success">
                          <strong>Instructor Feedback:</strong> {asn.teacher_feedback}
                        </div>
                      )}
                      {asn.archived?<p className="bna-notice">This assignment is archived. Your submission and feedback remain available; new submissions are closed.</p>:<div className="bna-grid-3">
                        <div className="bna-field">
                          <label htmlFor={`note-${asn.id}`}>Submission Note</label>
                          <input
                            id={`note-${asn.id}`}
                            className="bna-input"
                            type="text"
                            placeholder="Brief note or answer link..."
                            value={submissionNotes[asn.id] ?? asn.submission_note ?? ''}
                            onChange={(e) =>
                              setSubmissionNotes((prev) => ({ ...prev, [asn.id]: e.target.value }))
                            }
                          />
                        </div>
                        <div className="bna-field">
                          <label htmlFor={`file-${asn.id}`}>Upload File</label>
                          <input
                            id={`file-${asn.id}`}
                            className="bna-input"
                            type="file"
                            onChange={(e) => handleFileSelect(asn.id, e.target.files?.[0])}
                          />
                        </div>
                        <button
                          type="button"
                          className="bna-btn bna-btn-primary"
                          onClick={() => handleSubmitAssignment(asn.id)}
                        >
                          {asn.submitted_at ? 'Update Submission' : 'Turn In Work'}
                        </button>
                      </div>}
                      {asn.submission_file_name && (
                        <div className="bna-meta-line">Uploaded file: {asn.submission_file_name}</div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {scopedAssignments.length === 0 && (
              <div className="bna-surface bna-empty-state">No assignments assigned in this section yet.</div>
            )}
          </div>
        )}

        {/* 3. QUIZZES + LIVE RUNNER + GRAPH & TABLE RESULTS */}
        {activeTab === 'quizzes' && (
          <section className="bna-form-stack">
            {lastQuizResult && (
              <div
                className={`bna-notice ${lastQuizResult.attempt.tab_switch_violated ? 'is-danger' : 'is-success'}`}
              >
                <strong>{lastQuizResult.quizTitle}:</strong> Scored{' '}
                <span className="bna-mono">
                  {lastQuizResult.attempt.obtained_marks}/{lastQuizResult.attempt.total_marks} (
                  {lastQuizResult.attempt.percentage}%)
                </span>{' '}
                —{' '}
                {lastQuizResult.attempt.tab_switch_violated
                  ? 'Quiz stopped automatically due to leaving the tab in Strict Mode.'
                  : lastQuizResult.attempt.status === 'timed_out'
                    ? 'Submitted when timer reached 00:00:00.'
                    : 'Completed normally.'}
              </div>
            )}

            <div className="bna-grid-asymmetric">
              <div className="bna-surface">
                <div className="bna-surface-head">
                  <div>
                    <h3>Available Quizzes ({scopedQuizzes.filter(q=>!q.archived&&q.is_active!==false).length})</h3>
                    <p>Strict Mode halts immediately if you switch tabs or leave the window</p>
                  </div>
                </div>
                <div className="bna-gcr-list">
                  {scopedQuizzes.filter(q=>!q.archived&&q.is_active!==false).map((quiz) => {
                    const totalMarks = (quiz.questions || []).reduce((s, q) => s + (Number(q.marks) || 1), 0);
                    const myAttempt = dashboard.quizAttempts.find((a) => a.quiz_id === quiz.id);
                    return (
                      <div key={quiz.id} className="bna-gcr-card">
                        <div className="bna-gcr-card-top" style={{ cursor: 'default' }}>
                          <div className="bna-gcr-icon is-quiz">
                            <i className="fa-solid fa-stopwatch" aria-hidden="true"></i>
                          </div>
                          <div className="bna-gcr-summary">
                            <h4>{quiz.title}</h4>
                            <div className="bna-meta-line">
                              <span>{quiz.questions?.length || 0} MCQs</span>
                              <span className="bna-meta-sep">·</span>
                              <span className="bna-mono">{formatMinutesAsHms(quiz.time_limit_minutes)}</span>
                              <span className="bna-meta-sep">·</span>
                              <span className="bna-tabular">{totalMarks} marks</span>
                              <span className="bna-meta-sep">·</span>
                              <span
                                className={`bna-status-text ${
                                  quiz.mode === 'strict' ? 'is-red' : quiz.mode === 'normal' ? 'is-blue' : 'is-amber'
                                }`}
                              >
                                {quiz.mode === 'strict'
                                  ? 'Strict Mode'
                                  : quiz.mode === 'normal'
                                    ? 'Normal Mode'
                                    : 'Choice Mode'}
                              </span>
                            </div>
                          </div>
                          <div className="bna-toolbar-group">
                            {myAttempt && (
                              <span className="bna-mono" style={{ fontSize: '0.82rem', fontWeight: 600 }}>
                                Last: {myAttempt.percentage}%
                              </span>
                            )}
                            <button
                              type="button"
                              className="bna-btn bna-btn-primary bna-btn-sm"
                              onClick={() => openQuizBriefing(quiz)}
                            >
                              {myAttempt ? 'Retake' : 'Start Quiz'}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {!scopedQuizzes.some(q=>!q.archived&&q.is_active!==false) && (
                    <p className="bna-p-empty-inline">No active quizzes published for this class yet.</p>
                  )}
                </div>
              </div>

              <div className="bna-surface">
                <div className="bna-surface-head">
                  <div>
                    <h3>My Quiz Results Graph</h3>
                    <p>Score percentage across completed attempts</p>
                  </div>
                </div>
                <BarColumnChart
                  data={quizChartData}
                  targetValue={80}
                  ariaLabel="Student quiz results graph"
                />
              </div>
            </div>

            <div className="bna-surface-flush">
              <div style={{ padding: '18px 20px', borderBottom: '1px solid var(--p-border)' }}>
                <h3 style={{ margin: 0, fontFamily: 'var(--p-font-body)', fontSize: '1rem' }}>
                  Quiz Attempts History Table ({scopedQuizAttempts.length})
                </h3>
              </div>
              <div className="bna-table-wrap">
                <table className="bna-table">
                  <thead>
                    <tr>
                      <th>Quiz Title</th>
                      <th>Mode</th>
                      <th className="is-num">Correct</th>
                      <th className="is-num">Score</th>
                      <th className="is-num">%</th>
                      <th>Status</th>
                      <th>Camera</th>
                      <th>Submitted</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scopedQuizAttempts.map((att) => {
                      const quiz = dashboard.quizzes.find((q) => q.id === att.quiz_id);
                      return (
                        <tr key={att.id}>
                          <td className="bna-table-primary">{quiz?.title || att.quiz_id}</td>
                          <td style={{ textTransform: 'capitalize' }}>{att.mode_used}</td>
                          <td className="is-num">
                            {att.correct_count}/{att.total_questions}
                          </td>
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
                          <td>
                            {att.recording_key ? (
                              <span className="bna-status-text is-green">Saved</span>
                            ) : att.recording_status === 'camera_denied' ? (
                              <span className="bna-status-text is-amber">Denied</span>
                            ) : (
                              <span className="bna-status-text is-muted">—</span>
                            )}
                          </td>
                          <td className="bna-mono">{formatDateLabel(att.submitted_at)}</td>
                        </tr>
                      );
                    })}
                    {scopedQuizAttempts.length === 0 && (
                      <tr>
                        <td colSpan={8} className="bna-empty-state">
                          You have not attempted any quizzes yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* 4. ATTENDANCE (GRAPH + TABLE) */}
        {activeTab === 'attendance' && (
          <section className="bna-form-stack">
            <div className="bna-grid-asymmetric">
              <div className="bna-surface">
                <div className="bna-surface-head">
                  <div>
                    <h3>Monthly Attendance Graph</h3>
                    <p>Percentage attendance across recorded months</p>
                  </div>
                </div>
                <BarColumnChart
                  data={monthlyAttendanceChart}
                  targetValue={75}
                  ariaLabel="Monthly attendance percentage"
                />
              </div>

              <div className="bna-surface">
                <div className="bna-surface-head">
                  <div>
                    <h3>Attendance Breakdown</h3>
                    <p>{stats.totalAtt} total recorded sessions</p>
                  </div>
                </div>
                <DonutRingChart
                  centerValue={`${stats.attPct}%`}
                  centerLabel="Overall"
                  segments={[
                    { label: 'Present', value: stats.p, color: '#15803d' },
                    { label: 'Late', value: stats.l, color: '#c99a1e' },
                    { label: 'Absent', value: stats.ab, color: '#b91c1c' },
                  ]}
                />
              </div>
            </div>

            <div className="bna-surface-flush">
              <div style={{ padding: '18px 20px', borderBottom: '1px solid var(--p-border)' }}>
                <div className="bna-toolbar">
                  <h3 style={{ margin: 0, fontFamily: 'var(--p-font-body)', fontSize: '1rem' }}>
                    Attendance History Table ({filteredAttendanceTable.length})
                  </h3>
                  <div className="bna-toolbar-group">
                    <select
                      className="bna-select bna-select-sm bna-mono"
                      value={attMonthFilter}
                      onChange={(e) => setAttMonthFilter(e.target.value)}
                    >
                      <option value="all">All Months</option>
                      {availableAttMonths.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                    <select
                      className="bna-select bna-select-sm"
                      value={attStatusFilter}
                      onChange={(e) => setAttStatusFilter(e.target.value)}
                    >
                      <option value="all">All Statuses</option>
                      <option value="present">Present</option>
                      <option value="late">Late</option>
                      <option value="absent">Absent</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className="bna-table-wrap">
                <table className="bna-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Day</th>
                      <th>Class</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAttendanceTable.map((rec, i) => (
                      <tr key={`${rec.class_code}-${rec.session_date}-${i}`}>
                        <td className="bna-mono">{String(rec.session_date).slice(0, 10)}</td>
                        <td>{formatDayName(rec.session_date)}</td>
                        <td className="bna-mono">{rec.class_code}</td>
                        <td>
                          <span
                            className={`bna-status-text ${
                              rec.status === 'present'
                                ? 'is-green'
                                : rec.status === 'late'
                                  ? 'is-amber'
                                  : 'is-red'
                            }`}
                          >
                            {rec.status.charAt(0).toUpperCase() + rec.status.slice(1)}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {filteredAttendanceTable.length === 0 && (
                      <tr>
                        <td colSpan={4} className="bna-empty-state">
                          No attendance records match the current filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* 5. STUDY MATERIALS LIBRARY & GRADES LEDGER */}
        {activeTab === 'materials' && (
          <section className="bna-form-stack">
            <div className="bna-lib-header">
              <div className="bna-lib-eyebrow">
                {activeClassObj
                  ? `My Learning Workspace · ${activeClassObj.grade || activeClassObj.subject}`
                  : 'My Learning Workspace'}
              </div>
              <h2 className="bna-lib-heading">Study materials</h2>
              <p className="bna-lib-sub">
                Class notes, lesson sheets, PDFs, and practice resources organized by your enrolled classes.
              </p>

              <div className="bna-lib-toolbar">
                <div className="bna-lib-pills" role="tablist" aria-label="Filter study materials by class">
                  {materialCategories.map((cat) => {
                    const isActive = matCategory === cat.key;
                    return (
                      <button
                        key={cat.key}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        className={`bna-lib-pill-btn ${isActive ? 'is-active' : ''}`}
                        onClick={() => setMatCategory(cat.key)}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>

                <input
                  type="search"
                  className="bna-input bna-input-sm bna-lib-search"
                  placeholder="Search study materials..."
                  aria-label="Search study materials"
                  value={matSearch}
                  onChange={(e) => setMatSearch(e.target.value)}
                />
              </div>
            </div>

            {scopedMaterials.length > 0 ? (
              <div className="bna-lib-grid">
                {scopedMaterials.map((doc) => {
                  const cls = classByCode.get(doc.class_code);
                  const classTag = cls ? getClassCategoryLabel(cls) : doc.subject || doc.class_code || 'General';
                  const iconClass = getMaterialIconClass(doc);
                  return (
                    <article key={doc.id} className="bna-lib-card">
                      <div className="bna-lib-visual" aria-hidden="true">
                        <svg
                          viewBox="0 0 320 120"
                          preserveAspectRatio="none"
                          className="bna-lib-visual-arcs"
                        >
                          <circle cx="290" cy="110" r="115" fill="none" stroke="currentColor" strokeWidth="1.2" />
                          <circle cx="30" cy="15" r="82" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.65" />
                        </svg>
                        <i className={iconClass}></i>
                      </div>

                      <div className="bna-lib-meta-row">
                        <span className="bna-lib-tag">{classTag}</span>
                        {doc.material_type && (
                          <span className="bna-lib-type">{doc.material_type}</span>
                        )}
                      </div>

                      <div className="bna-lib-copy">
                        <h3 className="bna-lib-title">{doc.title}</h3>
                        <p className="bna-lib-desc">
                          {doc.description ||
                            `${doc.material_type || 'Class resource'} shared for ${classTag}.`}
                        </p>
                      </div>

                      <div className="bna-lib-foot">
                        <a
                          href={doc.resource_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="bna-lib-open-btn"
                        >
                          Open resource
                        </a>
                        <span className="bna-lib-date">{formatDateLabel(doc.created_at)}</span>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="bna-surface bna-empty-state">
                No study materials match this class or search filter yet.
              </div>
            )}

            <div className="bna-surface-flush">
              <div style={{ padding: '18px 20px', borderBottom: '1px solid var(--p-border)' }}>
                <h3 style={{ margin: 0, fontFamily: 'var(--p-font-body)', fontSize: '1rem' }}>
                  All Grades Ledger ({scopedMarks.length})
                </h3>
              </div>
              <div className="bna-table-wrap">
                <table className="bna-table">
                  <thead>
                    <tr>
                      <th>Assessment</th>
                      <th>Type</th>
                      <th className="is-num">Score</th>
                      <th className="is-num">%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scopedMarks.map((m, i) => {
                      const pct =
                        Number(m.total_marks) > 0
                          ? Math.round((Number(m.obtained_marks) / Number(m.total_marks)) * 100)
                          : 0;
                      return (
                        <tr key={m.id || i}>
                          <td>
                            <span className="bna-table-primary">{m.test_title}</span>
                            <span className="bna-table-sub bna-mono">{String(m.test_date).slice(0, 10)}</span>
                          </td>
                          <td style={{ textTransform: 'capitalize' }}>{m.source_type || 'test'}</td>
                          <td className="is-num">
                            {m.obtained_marks}/{m.total_marks}
                          </td>
                          <td className="is-num">{pct}%</td>
                        </tr>
                      );
                    })}
                    {scopedMarks.length === 0 && (
                      <tr>
                        <td colSpan={4} className="bna-empty-state">
                          No graded assessments recorded yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}
      </div>
          </div>
        </div>
      </div>

      {/* PRE-START QUIZ BRIEFING MODAL */}
      {briefingQuiz && (
        <div className="bna-modal-backdrop" onClick={closeQuizBriefing}>
          <div className="bna-modal" onClick={(e) => e.stopPropagation()}>
            <h3>{briefingQuiz.title}</h3>
            <div className="bna-meta-line">
              <span>{briefingQuiz.questions?.length || 0} multiple choice questions</span>
              <span className="bna-meta-sep">·</span>
              <span className="bna-mono">{formatMinutesAsHms(briefingQuiz.time_limit_minutes)} (H:M:S)</span>
            </div>
            {briefingQuiz.instructions && (
              <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--p-text-secondary)' }}>
                {briefingQuiz.instructions}
              </p>
            )}

            {briefingQuiz.mode === 'choice' && (
              <div className="bna-field">
                <label>Choose Attempt Mode</label>
                <div className="bna-seg-group" style={{ width: '100%' }}>
                  <button
                    type="button"
                    style={{ flex: 1 }}
                    className={`bna-seg-btn ${chosenMode === 'strict' ? 'is-active' : ''}`}
                    onClick={() => setChosenMode('strict')}
                  >
                    Strict Mode
                  </button>
                  <button
                    type="button"
                    style={{ flex: 1 }}
                    className={`bna-seg-btn ${chosenMode === 'normal' ? 'is-active' : ''}`}
                    onClick={() => setChosenMode('normal')}
                  >
                    Normal Mode
                  </button>
                </div>
              </div>
            )}

            {(briefingQuiz.mode === 'strict' || (briefingQuiz.mode === 'choice' && chosenMode === 'strict')) ? (
              <div className="bna-notice is-danger">
                <strong>Strict Mode Rule:</strong> Switching browser tabs, minimizing the window, or clicking
                outside this page will <strong>immediately stop and submit</strong> your quiz. Stay on this tab until
                you click Submit.
              </div>
            ) : (
              <div className="bna-notice">
                <strong>Normal Mode:</strong> You may navigate freely while the countdown timer runs. The quiz will
                auto-submit when time reaches 00:00:00.
              </div>
            )}

            <div className={`bna-notice ${cameraPermStatus === 'granted' ? 'is-success' : cameraPermStatus === 'denied' ? 'is-danger' : ''}`}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div>
                  <strong>Camera Permission &amp; Monitoring (Low-Size Video):</strong> Your webcam records a
                  compressed video (240p, no audio, ~0.9 MB/min) while you take this quiz. Allow camera access
                  in your browser tab <strong>before</strong> the quiz starts so Chrome’s popup never interrupts
                  Strict Mode.
                </div>

                {cameraPermStatus === 'granted' && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <video
                      ref={previewVideoRef}
                      autoPlay
                      muted
                      playsInline
                      style={{
                        width: 96,
                        height: 72,
                        borderRadius: 6,
                        objectFit: 'cover',
                        background: '#0f172a',
                        transform: 'scaleX(-1)',
                      }}
                    />
                    <span className="bna-status-text is-green">
                      <i className="fa-solid fa-circle-check" aria-hidden="true"></i> Camera allowed &amp; ready
                    </span>
                  </div>
                )}

                {cameraPermError && (
                  <div style={{ fontSize: '0.82rem' }}>{cameraPermError}</div>
                )}

                {cameraPermStatus !== 'granted' && (
                  <div>
                    <button
                      type="button"
                      className="bna-btn bna-btn-secondary bna-btn-sm"
                      disabled={cameraPermStatus === 'asking'}
                      onClick={requestCameraPermission}
                    >
                      <i className="fa-solid fa-video" aria-hidden="true"></i>{' '}
                      {cameraPermStatus === 'asking'
                        ? 'Waiting for Browser Permission...'
                        : cameraPermStatus === 'denied'
                          ? 'Retry Camera Permission'
                          : 'Allow Camera & Test Preview'}
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="bna-modal-foot">
              <button type="button" className="bna-btn bna-btn-secondary" onClick={closeQuizBriefing}>
                Cancel
              </button>
              <button
                type="button"
                className="bna-btn bna-btn-primary"
                disabled={cameraPermStatus === 'asking'}
                onClick={startQuizSession}
              >
                {cameraPermStatus === 'granted'
                  ? 'Begin Quiz Now'
                  : cameraPermStatus === 'asking'
                    ? 'Allow Camera in Tab...'
                    : 'Allow Camera & Begin Quiz'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LIVE QUIZ RUNNER */}
      {activeQuizRun && currentQuestion && (
        <div className="bna-modal-backdrop">
          <div className="bna-modal is-wide" role="dialog" aria-modal="true" aria-label={activeQuizRun.quiz.title}>
            <div className="bna-toolbar">
              <div>
                <h3 style={{ fontSize: '1.25rem' }}>{activeQuizRun.quiz.title}</h3>
                {quizSubmitError&&<p role="alert" className="bna-notice is-danger">{quizSubmitError} Your answers remain on this screen. Contact your teacher before leaving.</p>}
                <div className="bna-meta-line">
                  <span>
                    Question {currentQIdx + 1} of {activeQuizRun.quiz.questions.length}
                  </span>
                  <span className="bna-meta-sep">·</span>
                  <span className={activeQuizRun.mode === 'strict' ? 'bna-status-text is-red' : 'bna-status-text is-blue'}>
                    {activeQuizRun.mode === 'strict' ? 'Strict Mode (Do not leave tab)' : 'Normal Mode'}
                  </span>
                </div>
              </div>
              <div className={`bna-quiz-timer ${secondsLeft <= 60 ? 'is-urgent' : ''}`}>
                {formatTimer(secondsLeft)}
              </div>
            </div>

            <div className="bna-quiz-progress" aria-label="Quiz progress">
              <div className="bna-quiz-progress-fill" style={{ width: `${quizProgressPct}%` }} />
            </div>

            <QuizCameraRecorder
              ref={recorderRef}
              quizId={activeQuizRun.quiz.id}
              studentId={session?.accountId}
              initialStream={activeQuizRun.initialStream || null}
              onStatusChange={(camStatus) => {
                cameraPromptingRef.current = camStatus === 'initializing';
              }}
            />

            <div style={{ padding: '8px 0' }}>
              <p style={{ margin: '0 0 14px', fontSize: '1rem', fontWeight: 600, color: 'var(--p-text)' }}>
                {currentQIdx + 1}. {currentQuestion.prompt}
              </p>
              <div className="bna-form-stack" style={{ gap: 10 }}>
                {currentQuestion.options.map((opt, idx) => {
                  const selected = quizAnswers[currentQuestion.id] === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      className={`bna-quiz-option-card ${selected ? 'is-selected' : ''}`}
                      onClick={() =>
                        setQuizAnswers((prev) => ({
                          ...prev,
                          [currentQuestion.id]: idx,
                        }))
                      }
                    >
                      <span className="bna-quiz-letter">{String.fromCharCode(65 + idx)}</span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="bna-quiz-nav-grid" aria-label="Jump to question">
              {activeQuizRun.quiz.questions.map((q, idx) => (
                <button
                  key={q.id}
                  type="button"
                  className={`bna-quiz-nav-dot ${idx === currentQIdx ? 'is-current' : ''} ${
                    quizAnswers[q.id] !== undefined ? 'is-answered' : ''
                  }`}
                  onClick={() => setCurrentQIdx(idx)}
                >
                  {idx + 1}
                </button>
              ))}
            </div>

            <div className="bna-modal-foot" style={{ justifyContent: 'space-between' }}>
              <button
                type="button"
                className="bna-btn bna-btn-secondary"
                disabled={currentQIdx === 0}
                onClick={() => setCurrentQIdx((i) => Math.max(0, i - 1))}
              >
                Previous
              </button>
              <div className="bna-toolbar-group">
                {currentQIdx < activeQuizRun.quiz.questions.length - 1 ? (
                  <button
                    type="button"
                    className="bna-btn bna-btn-primary"
                    onClick={() =>
                      setCurrentQIdx((i) => Math.min(activeQuizRun.quiz.questions.length - 1, i + 1))
                    }
                  >
                    Next Question
                  </button>
                ) : (
                  <button
                    type="button"
                    className="bna-btn bna-btn-gold"
                    onClick={() => finalizeQuizRun()}
                  >
                    Submit Quiz
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
