import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { clearActiveSession, getActiveSession } from '../utils/authSession';
import {
  createTeacherQuiz,
  deleteTeacherQuiz,
  fetchTeacherWorkspace,
  fileToDataUrl,
  postTeacherAssignment,
  postTeacherMaterial,
  returnAssignmentMarks,
  saveTeacherAttendance,
  saveTeacherMarks,
  toggleQuizStatus,
} from '../utils/bnaApi';
import {
  BarColumnChart,
  DonutRingChart,
  HorizontalBarChart,
  MultiSeriesLineChart,
  RadialGaugeCard,
  SparklineMini,
} from '../BNAComponents/PortalCharts';
import { formatBytes, getDbFileObjectUrl } from '../utils/bnaCatalogStore';
import facultyStudioBanner from '../assets/images/faculty_studio_banner_1798445444847.jpg';
import reportVisualImg from '../assets/images/academy_report_visual_1798445444850.jpg';
import '../styles/Portals.css';
import AcademicReview from '../BNAComponents/AcademicReview';
import TeacherLearningPlanReview from '../BNAComponents/TeacherLearningPlanReview';
import TeacherTutorConsent from '../BNAComponents/TeacherTutorConsent';
import TeacherGeneratedPractice from '../BNAComponents/TeacherGeneratedPractice';
import TeacherAptitudePlanner,{teacherAptitudeRequest} from '../BNAComponents/TeacherAptitudePlanner';

function formatDayName(dateStr) {
  const d = new Date(`${String(dateStr).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { weekday: 'short' });
}

function formatDateLabel(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr).slice(0, 10);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatDuration(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function formatMinutesAsHms(minutes) {
  const clamped = Math.min(360, Math.max(1, Number(minutes) || 0));
  return formatDuration(clamped * 60);
}

function makeEmptyQuestion() {
  return {
    id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    prompt: '',
    options: ['', '', '', ''],
    correctIndex: 0,
    marks: 2,
  };
}

export default function TeacherPortal() {
  const navigate = useNavigate();
  const [session] = useState(() => getActiveSession());
  const [academicReviewEnabled, setAcademicReviewEnabled] = useState(false);
  const [aptitudeTeacherScope,setAptitudeTeacherScope]=useState(null);
  useEffect(()=>{let alive=true;const abort=new AbortController();if(session?.token&&session.role==='teacher')teacherAptitudeRequest(session.token,'scope',undefined,abort.signal).then(d=>{if(alive)setAptitudeTeacherScope(d)}).catch(()=>{if(alive)setAptitudeTeacherScope({enabled:false,classes:[]})});return()=>{alive=false;abort.abort()}},[session?.token,session?.role]);
  const aptitudePlannerEnabled=aptitudeTeacherScope?.enabled===true&&aptitudeTeacherScope.classes?.some(c=>['ECAT','MDCAT'].includes(c.program));
  useEffect(() => {
    let alive = true;
    if (session?.token) fetch('/api/teacher-academic/scope', {
      headers: { Authorization: 'Bearer ' + session.token }, cache: 'no-store',
    }).then(r => r.ok ? r.json() : null).then(d => {
      if (alive) setAcademicReviewEnabled(Boolean(d?.classes?.length));
    }).catch(() => {});
    return () => { alive = false; };
  }, [session?.token]);

  const [workspace, setWorkspace] = useState({
    classes: [],
    roster: [],
    materials: [],
    assignments: [],
    submissions: [],
    attendance: [],
    marks: [],
    quizzes: [],
    quizAttempts: [],
  });
  const [selectedClassCode, setSelectedClassCode] = useState('');
  const [activeTab, setActiveTab] = useState('stream'); // 'stream' | 'alerts' | 'assignments' | 'materials' | 'quizzes' | 'attendance' | 'history'
  const [toast, setToast] = useState('');
  const [recordingPreview, setRecordingPreview] = useState(null); // { att, url }

  // GCR Assignments State
  const [expandedAsnId, setExpandedAsnId] = useState(null);
  const [showAsnComposer, setShowAsnComposer] = useState(false);
  const [hwForm, setHwForm] = useState({
    title: '',
    instructions: '',
    dueDate: '2026-12-30',
    maxMarks: 25,
    attachmentUrl: '',
    attachmentName: '',
  });
  const [inlineGrades, setInlineGrades] = useState({});

  // Materials State
  const [matSearch, setMatSearch] = useState('');
  const [matTypeFilter, setMatTypeFilter] = useState('all');
  const [docForm, setDocForm] = useState({
    title: '',
    description: '',
    resourceUrl: '',
    fileName: '',
    materialType: 'PDF Notes',
  });

  // Quiz Builder & Results State
  const [showQuizBuilder, setShowQuizBuilder] = useState(false);
  const [selectedQuizId, setSelectedQuizId] = useState('');
  const [quizForm, setQuizForm] = useState({
    title: '',
    instructions: '',
    timeLimitMinutes: 10,
    mode: 'strict',
  });
  const [quizQuestions, setQuizQuestions] = useState([makeEmptyQuestion()]);

  // Attendance State
  const [sessionDate, setSessionDate] = useState('2026-12-23');
  const [attDraft, setAttDraft] = useState({});
  const [historyMonth, setHistoryMonth] = useState('2026-12');
  const [attSearch, setAttSearch] = useState('');

  // Test Marks State
  const [testTitle, setTestTitle] = useState('');
  const [testDate, setTestDate] = useState('2026-12-23');
  const [totalMarks, setTotalMarks] = useState(25);
  const [marksDraft, setMarksDraft] = useState({});

  async function refreshWorkspace() {
    if (!session) return;
    const data = await fetchTeacherWorkspace(session.accountId);
    setWorkspace({
      classes: data.classes || [],
      roster: data.roster || [],
      materials: data.materials || [],
      assignments: data.assignments || [],
      submissions: data.submissions || [],
      attendance: data.attendance || [],
      marks: data.marks || [],
      quizzes: data.quizzes || [],
      quizAttempts: data.quizAttempts || [],
    });
    if (!selectedClassCode && data.classes?.length > 0) {
      setSelectedClassCode(data.classes[0].class_code);
    }
  }

  useEffect(() => {
    if (!session || session.role !== 'teacher') {
      navigate('/account', { replace: true });
      return;
    }
    let cancelled = false;
    fetchTeacherWorkspace(session.accountId).then((data) => {
      if (cancelled) return;
      setWorkspace({
        classes: data.classes || [],
        roster: data.roster || [],
        materials: data.materials || [],
        assignments: data.assignments || [],
        submissions: data.submissions || [],
        attendance: data.attendance || [],
        marks: data.marks || [],
        quizzes: data.quizzes || [],
        quizAttempts: data.quizAttempts || [],
      });
      if (data.classes?.length > 0) {
        setSelectedClassCode((prev) => prev || data.classes[0].class_code);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [session, navigate]);

  function showToast(msg) {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  }

  const activeClass = useMemo(
    () => workspace.classes.find((c) => c.class_code === selectedClassCode) || workspace.classes[0],
    [workspace.classes, selectedClassCode]
  );

  const classRoster = useMemo(
    () => workspace.roster.filter((r) => r.class_code === activeClass?.class_code),
    [workspace.roster, activeClass]
  );

  const classMaterials = useMemo(
    () => workspace.materials.filter((m) => m.class_code === activeClass?.class_code),
    [workspace.materials, activeClass]
  );

  const filteredMaterials = useMemo(() => {
    const q = matSearch.trim().toLowerCase();
    return classMaterials.filter((m) => {
      if (matTypeFilter !== 'all' && m.material_type !== matTypeFilter) return false;
      if (!q) return true;
      return (
        String(m.title).toLowerCase().includes(q) ||
        String(m.description || '').toLowerCase().includes(q) ||
        String(m.file_name || '').toLowerCase().includes(q)
      );
    });
  }, [classMaterials, matSearch, matTypeFilter]);

  const classAssignments = useMemo(
    () => workspace.assignments.filter((a) => a.class_code === activeClass?.class_code),
    [workspace.assignments, activeClass]
  );

  const classQuizzes = useMemo(
    () => workspace.quizzes.filter((q) => q.class_code === activeClass?.class_code),
    [workspace.quizzes, activeClass]
  );

  const activeQuiz = useMemo(
    () => classQuizzes.find((q) => q.id === selectedQuizId) || classQuizzes[0] || null,
    [classQuizzes, selectedQuizId]
  );

  const activeQuizAttempts = useMemo(
    () => (activeQuiz ? workspace.quizAttempts.filter((a) => a.quiz_id === activeQuiz.id) : []),
    [workspace.quizAttempts, activeQuiz]
  );

  const activeQuizChartData = useMemo(
    () =>
      activeQuizAttempts.map((att) => ({
        label: att.student_name.split(' ')[0],
        value: att.percentage,
        meta: `${att.obtained_marks}/${att.total_marks} · ${att.tab_switch_violated ? 'Stopped (Tab Switch)' : att.mode_used}`,
        color: att.tab_switch_violated ? '#b91c1c' : att.percentage >= 75 ? '#15803d' : att.percentage >= 50 ? '#c99a1e' : '#b91c1c',
      })),
    [activeQuizAttempts]
  );

  const classAttendance = useMemo(
    () => workspace.attendance.filter((a) => a.class_code === activeClass?.class_code),
    [workspace.attendance, activeClass]
  );

  const classMarks = useMemo(
    () => workspace.marks.filter((m) => m.class_code === activeClass?.class_code),
    [workspace.marks, activeClass]
  );

  // Real-Time Out-of-Track Alert Engine (<80% test/quiz/assignment OR <75% attendance)
  const outOfTrackAll = useMemo(() => {
    const classMap = new Map(workspace.classes.map((c) => [c.class_code, c]));
    const quizMap = new Map(workspace.quizzes.map((q) => [q.id, q]));
    const assignmentMap = new Map(workspace.assignments.map((a) => [a.id, a]));
    const flagged = [];

    workspace.roster.forEach((student) => {
      const cls = classMap.get(student.class_code);
      const lowScores = [];

      // 1) Recorded Marks / Tests
      workspace.marks
        .filter((m) => m.class_code === student.class_code && m.student_account_id === student.account_id)
        .forEach((m) => {
          const total = Number(m.total_marks) || 0;
          const obtained = Number(m.obtained_marks) || 0;
          const pct = total > 0 ? Math.round((obtained / total) * 100) : 0;
          if (total > 0 && pct < 80) {
            lowScores.push({
              type: m.source_type || 'test',
              title: m.test_title || 'Test',
              obtained,
              total,
              percentage: pct,
              date: m.test_date || '',
            });
          }
        });

      // 2) Quiz Attempts
      workspace.quizAttempts
        .filter((a) => a.class_code === student.class_code && a.student_account_id === student.account_id)
        .forEach((att) => {
          const pct = Number(att.percentage) || 0;
          if (pct < 80) {
            const quiz = quizMap.get(att.quiz_id);
            lowScores.push({
              type: 'quiz',
              title: quiz?.title || att.quiz_title || 'Quiz',
              obtained: Number(att.obtained_marks) || 0,
              total: Number(att.total_marks) || 0,
              percentage: pct,
              date: att.submitted_at || '',
            });
          }
        });

      // 3) Returned Assignment Grades (avoid duplicating if already logged in marks)
      workspace.submissions
        .filter(
          (s) =>
            s.student_account_id === student.account_id &&
            s.returned_marks !== null &&
            s.returned_marks !== undefined
        )
        .forEach((sub) => {
          const asn = assignmentMap.get(sub.assignment_id);
          if (!asn || asn.class_code !== student.class_code) return;
          const total = Number(asn.max_marks) || 0;
          const obtained = Number(sub.returned_marks) || 0;
          const pct = total > 0 ? Math.round((obtained / total) * 100) : 0;
          if (total > 0 && pct < 80) {
            const alreadyListed = lowScores.some(
              (ls) => ls.title.toLowerCase() === String(asn.title || '').toLowerCase()
            );
            if (!alreadyListed) {
              lowScores.push({
                type: 'assignment',
                title: asn.title || 'Assignment',
                obtained,
                total,
                percentage: pct,
                date: sub.submitted_at || asn.due_date || '',
              });
            }
          }
        });

      // 4) Class Attendance Percentage (<75% when at least 1 session exists)
      const attRows = workspace.attendance.filter(
        (a) => a.class_code === student.class_code && a.student_account_id === student.account_id
      );
      const present = attRows.filter((a) => a.status === 'present').length;
      const late = attRows.filter((a) => a.status === 'late').length;
      const absent = attRows.filter((a) => a.status === 'absent').length;
      const totalSessions = attRows.length;
      const attPct = totalSessions > 0 ? Math.round(((present + late * 0.5) / totalSessions) * 100) : null;
      const lowAttendance = totalSessions > 0 && attPct < 75;

      if (lowScores.length > 0 || lowAttendance) {
        flagged.push({
          key: `${student.class_code}|${student.account_id}`,
          classCode: student.class_code,
          subject: cls?.subject || student.class_code,
          grade: cls?.grade || '',
          accountId: student.account_id,
          fullName: student.full_name,
          lowScores,
          lowAttendance,
          attPct,
          totalSessions,
          absent,
          reasons: [
            ...(lowScores.length > 0 ? [`${lowScores.length} score(s) < 80%`] : []),
            ...(lowAttendance ? [`Attendance ${attPct}% (< 75%)`] : []),
          ],
        });
      }
    });

    return flagged;
  }, [workspace]);

  const outOfTrackStudents = useMemo(
    () => outOfTrackAll.filter((item) => item.classCode === activeClass?.class_code),
    [outOfTrackAll, activeClass]
  );

  const outOfTrackIdSet = useMemo(
    () => new Set(outOfTrackStudents.map((item) => item.accountId)),
    [outOfTrackStudents]
  );

  // Interactive Graphical Analytics for active class (ZERO AI — live classroom data)
  const teacherAnalytics = useMemo(() => {
    const classCode = activeClass?.class_code;
    const clsQuizAttempts = workspace.quizAttempts.filter((a) => a.class_code === classCode);
    const clsAsnIds = new Set(classAssignments.map((a) => a.id));
    const pendingGradingCount = workspace.submissions.filter(
      (s) => clsAsnIds.has(s.assignment_id) && (s.returned_marks === null || s.returned_marks === undefined)
    ).length;

    // 1) Student average standings vs 80% target
    const studentStandings = classRoster
      .map((st) => {
        const vals = [];
        classMarks
          .filter((m) => m.student_account_id === st.account_id && Number(m.total_marks) > 0)
          .forEach((m) => vals.push(Math.round((Number(m.obtained_marks) / Number(m.total_marks)) * 100)));
        clsQuizAttempts
          .filter((a) => a.student_account_id === st.account_id)
          .forEach((a) => vals.push(Number(a.percentage) || 0));
        if (vals.length === 0) return null;
        const avg = Math.round(vals.reduce((s, v) => s + v, 0) / vals.length);
        return {
          label: st.full_name,
          sub: `${st.account_id} · ${vals.length} assessment(s)`,
          value: avg,
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.value - b.value);

    const allScoreVals = [
      ...classMarks
        .filter((m) => Number(m.total_marks) > 0)
        .map((m) => Math.round((Number(m.obtained_marks) / Number(m.total_marks)) * 100)),
      ...clsQuizAttempts.map((a) => Number(a.percentage) || 0),
    ];
    const classAvgScore =
      allScoreVals.length > 0
        ? Math.round(allScoreVals.reduce((s, v) => s + v, 0) / allScoreVals.length)
        : 0;

    // 2) Date-bucketed Score % vs Attendance % trend for MultiSeriesLineChart
    const byDate = new Map();
    const touch = (ds) => {
      if (!ds) return null;
      const key = String(ds).slice(0, 10);
      if (!byDate.has(key)) byDate.set(key, { scores: [], attP: 0, attL: 0, attTotal: 0 });
      return byDate.get(key);
    };
    classAttendance.forEach((a) => {
      const b = touch(a.session_date);
      if (!b) return;
      if (a.status === 'present') b.attP += 1;
      if (a.status === 'late') b.attL += 1;
      b.attTotal += 1;
    });
    classMarks.forEach((m) => {
      if (Number(m.total_marks) <= 0) return;
      const b = touch(m.test_date || m.created_at);
      if (b) b.scores.push(Math.round((Number(m.obtained_marks) / Number(m.total_marks)) * 100));
    });
    clsQuizAttempts.forEach((a) => {
      const b = touch(a.submitted_at);
      if (b) b.scores.push(Number(a.percentage) || 0);
    });

    const trendSeries = Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-10)
      .map(([dateKey, b]) => {
        const d = new Date(`${dateKey}T00:00:00`);
        const lbl = Number.isNaN(d.getTime())
          ? dateKey.slice(5)
          : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        return {
          label: lbl,
          fullLabel: dateKey,
          scoreAvg:
            b.scores.length > 0
              ? Math.round(b.scores.reduce((s, v) => s + v, 0) / b.scores.length)
              : null,
          attendanceRate:
            b.attTotal > 0 ? Math.round(((b.attP + b.attL * 0.5) / b.attTotal) * 100) : null,
        };
      })
      .map((pt, _, arr) => ({
        ...pt,
        scoreAvg: pt.scoreAvg !== null ? pt.scoreAvg : classAvgScore,
        attendanceRate:
          pt.attendanceRate !== null
            ? pt.attendanceRate
            : arr.find((x) => x.attendanceRate !== null)?.attendanceRate ?? 0,
      }));

    // 3) Class health breakdown donut
    const scoreOnlyRisk = outOfTrackStudents.filter((s) => s.lowScores.length > 0 && !s.lowAttendance).length;
    const attRisk = outOfTrackStudents.filter((s) => s.lowAttendance).length;
    const onTrackCount = Math.max(0, classRoster.length - outOfTrackStudents.length);

    return {
      studentStandings,
      classAvgScore,
      hasScoreData: allScoreVals.length > 0,
      trendSeries,
      scoreSpark: trendSeries.map((t) => t.scoreAvg),
      attSpark: trendSeries.map((t) => t.attendanceRate),
      pendingGradingCount,
      scoreOnlyRisk,
      attRisk,
      onTrackCount,
    };
  }, [activeClass, workspace, classRoster, classAssignments, classMarks, classAttendance, outOfTrackStudents]);

  const availableMonths = useMemo(() => {
    const set = new Set([historyMonth, '2026-10', '2026-11', '2026-12']);
    classAttendance.forEach((a) => {
      if (a.session_date) set.add(String(a.session_date).slice(0, 7));
    });
    return Array.from(set).sort().reverse();
  }, [classAttendance, historyMonth]);

  const monthDates = useMemo(() => {
    const datesSet = new Set();
    classAttendance.forEach((a) => {
      const ds = String(a.session_date).slice(0, 10);
      if (ds.startsWith(historyMonth)) datesSet.add(ds);
    });
    return Array.from(datesSet)
      .sort()
      .map((dateStr) => ({
        dateStr,
        dayName: formatDayName(dateStr),
        shortDate: dateStr.slice(5),
      }));
  }, [classAttendance, historyMonth]);

  const filteredRosterForHistory = useMemo(() => {
    const q = attSearch.trim().toLowerCase();
    if (!q) return classRoster;
    return classRoster.filter(
      (st) =>
        st.full_name.toLowerCase().includes(q) || st.account_id.toLowerCase().includes(q)
    );
  }, [classRoster, attSearch]);

  const streamActivity = useMemo(() => {
    const items = [
      ...classMaterials.map((m) => ({
        key: `m-${m.id}`,
        type: 'material',
        title: m.title,
        subtitle: `${m.material_type} · ${m.description || 'Study resource'}`,
        date: m.created_at || '',
        icon: 'fa-book',
      })),
      ...classAssignments.map((a) => ({
        key: `a-${a.id}`,
        type: 'assignment',
        title: a.title,
        subtitle: `Due ${String(a.due_date).slice(0, 10)} · ${a.max_marks} marks`,
        date: a.created_at || a.due_date || '',
        icon: 'fa-clipboard-list',
      })),
      ...classQuizzes.map((q) => ({
        key: `q-${q.id}`,
        type: 'quiz',
        title: q.title,
        subtitle: `${q.questions?.length || 0} MCQs · ${formatMinutesAsHms(q.time_limit_minutes)} · ${q.mode} mode`,
        date: q.created_at || '',
        icon: 'fa-stopwatch',
      })),
    ];
    return items.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }, [classMaterials, classAssignments, classQuizzes]);

  const assessmentBarData = useMemo(() => {
    const grouped = new Map();
    classMarks.forEach((m) => {
      const key = m.test_title;
      const pct = Number(m.total_marks) > 0 ? (Number(m.obtained_marks) / Number(m.total_marks)) * 100 : 0;
      const cur = grouped.get(key) || { totalPct: 0, count: 0 };
      grouped.set(key, { totalPct: cur.totalPct + pct, count: cur.count + 1 });
    });
    return Array.from(grouped.entries()).map(([label, stat]) => ({
      label,
      value: Math.round(stat.totalPct / stat.count),
      meta: `${stat.count} score(s)`,
    }));
  }, [classMarks]);

  const classOverallAttendancePct = useMemo(() => {
    if (classAttendance.length === 0) return 0;
    const p = classAttendance.filter((a) => a.status === 'present').length;
    const l = classAttendance.filter((a) => a.status === 'late').length;
    return Math.round(((p + l * 0.5) / classAttendance.length) * 100);
  }, [classAttendance]);

  const latestAttendance = useMemo(() => {
    if (classAttendance.length === 0) return null;
    const dates = Array.from(
      new Set(
        classAttendance
          .map((a) => String(a.session_date || '').slice(0, 10))
          .filter(Boolean)
      )
    ).sort();
    const latestDate = dates[dates.length - 1];
    if (!latestDate) return null;
    const records = classAttendance.filter(
      (a) => String(a.session_date || '').slice(0, 10) === latestDate
    );
    const present = records.filter((r) => r.status === 'present').length;
    const late = records.filter((r) => r.status === 'late').length;
    const absent = records.filter((r) => r.status === 'absent').length;
    const total = records.length;
    const rate = total > 0 ? Math.round(((present + late * 0.5) / total) * 100) : 0;
    const statusByStudent = {};
    records.forEach((r) => {
      statusByStudent[r.student_account_id] = r.status;
    });
    return {
      date: latestDate,
      dayName: formatDayName(latestDate),
      present,
      late,
      absent,
      total,
      rate,
      statusByStudent,
      records,
    };
  }, [classAttendance]);

  if (!session || session.role !== 'teacher') return null;

  function getAttendanceStatus(studentId) {
    if (attDraft[studentId]) return attDraft[studentId];
    const saved = classAttendance.find(
      (a) => a.student_account_id === studentId && String(a.session_date).slice(0, 10) === sessionDate
    );
    return saved?.status || 'present';
  }

  async function handleDocFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const { name, url } = await fileToDataUrl(file);
    setDocForm((prev) => ({
      ...prev,
      fileName: name,
      resourceUrl: url,
      title: prev.title || name,
    }));
  }

  async function handleHwFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const { name, url } = await fileToDataUrl(file);
    setHwForm((prev) => ({ ...prev, attachmentName: name, attachmentUrl: url }));
  }

  async function handleUploadDoc(e) {
    e.preventDefault();
    if (!activeClass || !docForm.title || !docForm.resourceUrl) return;
    await postTeacherMaterial(session.accountId, {
      classCode: activeClass.class_code,
      subject: activeClass.subject,
      ...docForm,
    });
    setDocForm({ title: '', description: '', resourceUrl: '', fileName: '', materialType: 'PDF Notes' });
    await refreshWorkspace();
    showToast(`Material posted to ${activeClass.title}.`);
  }

  async function handleCreateAssignment(e) {
    e.preventDefault();
    if (!activeClass || !hwForm.title) return;
    await postTeacherAssignment(session.accountId, {
      classCode: activeClass.class_code,
      subject: activeClass.subject,
      ...hwForm,
    });
    setHwForm({
      title: '',
      instructions: '',
      dueDate: '2026-12-30',
      maxMarks: 25,
      attachmentUrl: '',
      attachmentName: '',
    });
    setShowAsnComposer(false);
    await refreshWorkspace();
    showToast(`Assignment published to ${activeClass.title}.`);
  }

  async function handleInlineReturnGrade(assignment, studentId) {
    const key = `${assignment.id}:${studentId}`;
    const draft = inlineGrades[key] || {};
    if (draft.marks === '' || draft.marks === undefined) return;
    await returnAssignmentMarks(assignment.id, {
      studentAccountId: studentId,
      obtainedMarks: Number(draft.marks),
      feedback: draft.feedback || '',
    });
    setInlineGrades((prev) => ({ ...prev, [key]: { marks: '', feedback: '' } }));
    await refreshWorkspace();
    showToast(`Returned marks for ${studentId}.`);
  }

  async function handleCreateQuiz(e) {
    e.preventDefault();
    if (!activeClass || !quizForm.title.trim()) return;
    const validQuestions = quizQuestions.filter(
      (q) => q.prompt.trim() && q.options.every((opt) => opt.trim())
    );
    if (validQuestions.length === 0) {
      showToast('Add at least one complete MCQ with all 4 options.');
      return;
    }
    const res = await createTeacherQuiz(session.accountId, {
      classCode: activeClass.class_code,
      subject: activeClass.subject,
      title: quizForm.title.trim(),
      instructions: quizForm.instructions.trim(),
      timeLimitMinutes: Math.min(360, Math.max(1, Number(quizForm.timeLimitMinutes) || 10)),
      mode: quizForm.mode,
      questions: validQuestions,
    });
    setQuizForm({ title: '', instructions: '', timeLimitMinutes: 10, mode: 'strict' });
    setQuizQuestions([makeEmptyQuestion()]);
    setShowQuizBuilder(false);
    if (res.quiz?.id) setSelectedQuizId(res.quiz.id);
    await refreshWorkspace();
    showToast(`Quiz published (${validQuestions.length} questions).`);
  }

  async function handleToggleQuiz(quiz) {
    await toggleQuizStatus(quiz.id, !quiz.is_active);
    await refreshWorkspace();
    showToast(quiz.is_active ? 'Quiz paused.' : 'Quiz activated.');
  }

  async function handleDeleteQuiz(quizId) {
    await deleteTeacherQuiz(quizId);
    if (selectedQuizId === quizId) setSelectedQuizId('');
    await refreshWorkspace();
    showToast('Quiz removed.');
  }

  async function handleSaveAttendance(e) {
    e.preventDefault();
    if (!activeClass) return;
    const records = classRoster.map((st) => ({
      studentAccountId: st.account_id,
      status: getAttendanceStatus(st.account_id),
    }));
    await saveTeacherAttendance({
      classCode: activeClass.class_code,
      sessionDate,
      records,
    });
    setHistoryMonth(sessionDate.slice(0, 7));
    await refreshWorkspace();
    showToast(`Attendance saved for ${sessionDate} (${formatDayName(sessionDate)}).`);
  }

  function handleMarkAllPresent() {
    const next = {};
    classRoster.forEach((st) => {
      next[st.account_id] = 'present';
    });
    setAttDraft(next);
  }

  async function handleUploadMarks(e) {
    e.preventDefault();
    if (!activeClass || !testTitle.trim()) return;
    const entries = classRoster
      .filter((st) => marksDraft[st.account_id] !== '' && marksDraft[st.account_id] !== undefined)
      .map((st) => ({
        studentAccountId: st.account_id,
        obtainedMarks: Number(marksDraft[st.account_id]),
      }));
    if (entries.length === 0) return;
    await saveTeacherMarks({
      classCode: activeClass.class_code,
      subject: activeClass.subject,
      testTitle: testTitle.trim(),
      testDate,
      totalMarks: Number(totalMarks),
      entries,
    });
    setTestTitle('');
    setMarksDraft({});
    await refreshWorkspace();
    showToast('Test marks published to student dashboards.');
  }

  const teacherNavGroups = [
    {
      label: 'Classroom',
      items: [
        { id: 'stream', label: 'Stream', icon: 'fa-bolt', count: streamActivity.length },
        {
          id: 'alerts',
          label: 'Out-of-Track Alerts',
          icon: 'fa-triangle-exclamation',
          count: outOfTrackStudents.length,
          isAlert: outOfTrackStudents.length > 0,
        },
        { id: 'assignments', label: 'Assignments', icon: 'fa-list-check', count: classAssignments.length },
        { id: 'materials', label: 'Materials History', icon: 'fa-book-open', count: classMaterials.length },
      ],
    },
    {
      label: 'Assessment',
      items: [
        ...(academicReviewEnabled ? [{ id: 'academic-review', label: 'Academic Review', icon: 'fa-shield-check' }] : []),
        {id:'learning-plan-review',label:'Learning Plan Review',icon:'fa-clipboard-check'},
        {id:'tutor-consent-review',label:'AI Consent Review',icon:'fa-shield-halved'},
        {id:'generated-practice',label:'Fresh Practice Lab',icon:'fa-flask'},
        ...(aptitudePlannerEnabled?[{id:'aptitude-planner',label:'Vanguard Day Planner',icon:'fa-calendar-day'}]:[]),
        { id: 'quizzes', label: 'Quizzes & Results', icon: 'fa-stopwatch', count: classQuizzes.length },
        { id: 'attendance', label: 'Attendance', icon: 'fa-calendar-check', count: classRoster.length },
        { id: 'history', label: 'History & Marks', icon: 'fa-chart-line', count: classMarks.length },
      ],
    },
  ];
  const activeTeacherNav =
    teacherNavGroups
      .flatMap((g) => g.items.map((item) => ({ ...item, group: g.label })))
      .find((item) => item.id === activeTab) || { group: 'Classroom', label: 'Stream' };

  return (
    <main className="bna-p-page is-sidebar-layout bna-portal-sidebar-page">
      {toast && (
        <div className="bna-p-toast" role="status">
          <i className="fa-solid fa-circle-check" aria-hidden="true"></i>
          <span>{toast}</span>
        </div>
      )}

      <div className="bna-admin-shell bna-portal-sidebar-layout">
        {/* Desktop Left Sidebar Navigation (Hidden on mobile <= 1120px) */}
        <aside className="bna-admin-sidebar" aria-label="Teacher Navigation">
          <div className="bna-sidebar-brand">
            <strong>BNA Faculty</strong>
            <span>Teacher Workspace</span>
          </div>

          {teacherNavGroups.map((group) => (
            <div key={group.label} className="bna-sidebar-group">
              <div className="bna-sidebar-label">{group.label}</div>
              {group.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={workspace.classes.length === 0}
                  className={`bna-sidebar-link ${activeTab === item.id ? 'is-active' : ''}`}
                  onClick={() => setActiveTab(item.id)}
                >
                  <span className="bna-sidebar-link-main">
                    <i className={`fa-solid ${item.icon}`} aria-hidden="true"></i>
                    <span>{item.label}</span>
                  </span>
                  <span className={`bna-sidebar-count ${item.isAlert ? 'is-alert' : ''}`}>
                    {item.count}
                  </span>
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
          <header className="bna-admin-topbar">
            <div className="bna-breadcrumb">
              <span>{activeTeacherNav.group}</span>
              <span aria-hidden="true">/</span>
              <strong>{activeTeacherNav.label}</strong>
              {activeClass?.class_code && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="bna-mono">{activeClass.class_code}</span>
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
        {/* Top Row: Faculty Identity + Sign Out (Mobile/Tablet view) */}
        <div className="bna-toolbar bna-portal-mobile-toolbar">
          <div>
            <div className="bna-meta-line">
              <span>Faculty Workspace</span>
              <span className="bna-meta-sep">·</span>
              <span className="bna-mono">{session.accountId}</span>
              <span className="bna-meta-sep">·</span>
              <span>{session.fullName}</span>
            </div>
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

        {workspace.classes.length === 0 ? (
          <div className="bna-surface bna-empty-state">
            No classes have been assigned to <strong className="bna-mono">{session.accountId}</strong> yet.
            Contact the Admin Console to provision your subject sections.
          </div>
        ) : (
          <>
            {/* Class Section Switcher */}
            <div className="bna-class-grid" role="tablist" aria-label="Assigned Subject Classes">
              {workspace.classes.map((cls) => {
                const count = workspace.roster.filter((r) => r.class_code === cls.class_code).length;
                return (
                  <button
                    key={cls.class_code}
                    type="button"
                    role="tab"
                    aria-selected={activeClass?.class_code === cls.class_code}
                    className={`bna-class-tile ${activeClass?.class_code === cls.class_code ? 'is-active' : ''}`}
                    onClick={() => {
                      setSelectedClassCode(cls.class_code);
                      setExpandedAsnId(null);
                      setSelectedQuizId('');
                      setAttDraft({});
                    }}
                  >
                    <div className="bna-meta-line">
                      <span className="bna-mono">{cls.class_code}</span>
                      <span className="bna-meta-sep">·</span>
                      <span>{cls.subject}</span>
                      <span className="bna-meta-sep">·</span>
                      <span>{count} students</span>
                    </div>
                    <strong>{cls.title}</strong>
                    <div className="bna-meta-line">
                      <span>{cls.grade}</span>
                      {cls.schedule_text && (
                        <>
                          <span className="bna-meta-sep">·</span>
                          <span>{cls.schedule_text}</span>
                        </>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Faculty Studio Header Banner with Real Imagery */}
            <section className="bna-studio-hero-banner">
              <img
                src={facultyStudioBanner}
                alt="Modern faculty teaching desk with cream lesson folios and brass pen"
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
                    BNA Faculty Studio · {activeClass.subject} · {activeClass.grade}
                  </div>
                  <h1 className="bna-studio-hero-title">{activeClass.title}</h1>
                  <p className="bna-studio-hero-sub">
                    <span className="bna-mono">{activeClass.class_code}</span> · {classRoster.length} enrolled
                    student(s)
                    {activeClass.schedule_text ? ` · ${activeClass.schedule_text}` : ''}
                  </p>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'flex-end' }}>
                  <div className="bna-studio-hero-metrics">
                    <div className="bna-studio-metric">
                      <span>Roster</span>
                      <strong>{classRoster.length}</strong>
                    </div>
                    <div className="bna-studio-metric">
                      <span>Quizzes</span>
                      <strong>{classQuizzes.length}</strong>
                    </div>
                    <div className="bna-studio-metric">
                      <span>Alerts</span>
                      <strong style={{ color: outOfTrackStudents.length > 0 ? '#fca5a5' : '#86efac' }}>
                        {outOfTrackStudents.length}
                      </strong>
                    </div>
                  </div>
                  <div className="bna-studio-hero-actions">
                    <button
                      type="button"
                      className="bna-btn bna-btn-gold bna-btn-sm"
                      onClick={() => {
                        setActiveTab('assignments');
                        setShowAsnComposer(true);
                      }}
                    >
                      <i className="fa-solid fa-plus" aria-hidden="true"></i> New Assignment
                    </button>
                    <button
                      type="button"
                      className="bna-btn bna-btn-crystal bna-btn-sm"
                      onClick={() => {
                        setActiveTab('quizzes');
                        setShowQuizBuilder(true);
                      }}
                    >
                      <i className="fa-solid fa-stopwatch" aria-hidden="true"></i> New Quiz
                    </button>
                    <button
                      type="button"
                      className="bna-btn bna-btn-crystal bna-btn-sm"
                      onClick={() => setActiveTab('alerts')}
                    >
                      <i className="fa-solid fa-bell" aria-hidden="true"></i> Alerts ({outOfTrackStudents.length})
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Out-of-Track Teacher Notification Banner (<80% Score or <75% Attendance) */}
            {outOfTrackAll.length > 0 && (
              <div className="bna-alert-banner" role="alert">
                <div className="bna-alert-banner-main">
                  <div className="bna-alert-icon-wrap" aria-hidden="true">
                    <i className="fa-solid fa-triangle-exclamation"></i>
                  </div>
                  <div>
                    <h4>
                      Out-of-Track Student Alert —{' '}
                      {outOfTrackStudents.length > 0
                        ? `${outOfTrackStudents.length} student(s) in ${activeClass.subject}`
                        : `${outOfTrackAll.length} student(s) across your other class(es)`}
                    </h4>
                    <p>
                      {outOfTrackStudents.length > 0
                        ? outOfTrackStudents
                            .slice(0, 3)
                            .map((s) => `${s.fullName} (${s.reasons.join(', ')})`)
                            .join(' · ')
                        : 'Switch to your affected class tab or open Alerts to inspect every student below 80% score or 75% attendance.'}
                      {outOfTrackStudents.length > 3 ? ` · +${outOfTrackStudents.length - 3} more` : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="bna-btn bna-btn-danger bna-btn-sm"
                  onClick={() => setActiveTab('alerts')}
                >
                  <i className="fa-solid fa-eye" aria-hidden="true"></i> Inspect Alerts
                </button>
              </div>
            )}

            {/* Section Tabs (Mobile/Tablet view; Desktop uses left sidebar) */}
            <nav className="bna-tabs-bar bna-portal-mobile-tabs" aria-label="Classroom Sections">
              {[
                { id: 'stream', label: 'Stream', count: streamActivity.length },
                { id: 'alerts', label: 'Out-of-Track Alerts', count: outOfTrackStudents.length, isAlert: outOfTrackStudents.length > 0 },
                { id: 'assignments', label: 'Assignments', count: classAssignments.length },
                { id: 'materials', label: 'Materials History', count: classMaterials.length },
                ...(academicReviewEnabled ? [{ id: 'academic-review', label: 'Academic Review', count: '' }] : []),
                {id:'learning-plan-review',label:'Learning Plan Review',count:''},
                {id:'tutor-consent-review',label:'AI Consent Review',count:''},
                {id:'generated-practice',label:'Fresh Practice Lab',count:''},
                ...(aptitudePlannerEnabled?[{id:'aptitude-planner',label:'Vanguard Day Planner',count:''}]:[]),
                { id: 'quizzes', label: 'Quizzes & Results', count: classQuizzes.length },
                { id: 'attendance', label: 'Attendance', count: classRoster.length },
                { id: 'history', label: 'History & Marks', count: classMarks.length },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`bna-tab-btn ${activeTab === tab.id ? 'is-active' : ''}`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  <span>{tab.label}</span>
                  <span className={tab.isAlert ? 'bna-alert-count-chip' : 'bna-tab-count'}>
                    {tab.count}
                  </span>
                </button>
              ))}
            </nav>

            {activeTab === 'academic-review' && academicReviewEnabled && <AcademicReview session={session} />}
            {activeTab === 'aptitude-planner' && <TeacherAptitudePlanner key={session?.token+':'+(activeClass?.class_code||'')} session={session} scope={aptitudeTeacherScope} classCode={activeClass?.class_code} classTitle={activeClass?.title||activeClass?.subject}/>}
            {activeTab === 'generated-practice' && <TeacherGeneratedPractice key={session?.token+':'+(activeClass?.class_code||'')} session={session} classCode={activeClass?.class_code} classTitle={activeClass?.title||activeClass?.subject}/>}
            {activeTab === 'tutor-consent-review' && <TeacherTutorConsent key={session?.token+':'+(activeClass?.class_code||'')} session={session} classCode={activeClass?.class_code} classTitle={activeClass?.title||activeClass?.subject} roster={classRoster}/>}
            {activeTab === 'learning-plan-review' && <TeacherLearningPlanReview key={session?.token+':'+(activeClass?.class_code||'')} session={session} classCode={activeClass?.class_code} classTitle={activeClass?.title||activeClass?.subject} roster={classRoster}/>}

            {/* TAB 1B: OUT-OF-TRACK STUDENT ALERTS */}
            {activeTab === 'alerts' && (
              <section className="bna-form-stack">
                <div className="bna-report-header-card">
                  <div className="bna-report-header-copy">
                    <div>
                      <div className="bna-studio-eyebrow" style={{ color: 'var(--p-accent)' }}>
                        Early Warning System · {activeClass.class_code}
                      </div>
                      <h2 style={{ margin: '2px 0 6px', fontFamily: 'var(--p-font-display)', fontSize: '1.5rem' }}>
                        Out-of-Track Students ({outOfTrackStudents.length})
                      </h2>
                      <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--p-text-secondary)' }}>
                        Automatically flags any student scoring below <strong>80%</strong> on any test, quiz, or
                        graded assignment, or falling below <strong>75%</strong> attendance in this class.
                      </p>
                    </div>
                    <div className="bna-toolbar-group">
                      <button
                        type="button"
                        className="bna-btn bna-btn-secondary bna-btn-sm"
                        onClick={() => setActiveTab('attendance')}
                      >
                        <i className="fa-solid fa-calendar-check" aria-hidden="true"></i> Open Attendance
                      </button>
                      <button
                        type="button"
                        className="bna-btn bna-btn-primary bna-btn-sm"
                        onClick={() => setActiveTab('history')}
                      >
                        <i className="fa-solid fa-pen-to-square" aria-hidden="true"></i> Open Marks Ledger
                      </button>
                    </div>
                  </div>
                  <div className="bna-report-header-media">
                    <img
                      src={reportVisualImg}
                      alt="Editorial academic reports and ruler on a dark desk"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  </div>
                </div>

                <div className="bna-gauge-grid">
                  <RadialGaugeCard
                    label="Class Average Score"
                    value={teacherAnalytics.classAvgScore}
                    target={80}
                    hasData={teacherAnalytics.hasScoreData}
                    subtitle={
                      teacherAnalytics.hasScoreData
                        ? `Target ≥80% across tests, quizzes & assignments`
                        : 'Log marks or publish quizzes to track class average'
                    }
                  />
                  <RadialGaugeCard
                    label="Class Attendance Rate"
                    value={classOverallAttendancePct}
                    target={75}
                    hasData={classAttendance.length > 0}
                    subtitle={`${classAttendance.length} logged attendance record(s)`}
                  />
                </div>

                {outOfTrackStudents.length === 0 ? (
                  <div className="bna-surface bna-empty-state">
                    <i
                      className="fa-solid fa-circle-check"
                      style={{ color: 'var(--p-green)', marginRight: 8 }}
                      aria-hidden="true"
                    ></i>
                    All students in <strong>{activeClass.subject}</strong> are currently on track (≥80% scores and
                    ≥75% attendance).
                  </div>
                ) : (
                  <div className="bna-surface-flush">
                    <div className="bna-table-wrap">
                      <table className="bna-table">
                        <thead>
                          <tr>
                            <th>Student</th>
                            <th>Trigger Reason(s)</th>
                            <th>Scores Below 80%</th>
                            <th className="is-num">Attendance</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {outOfTrackStudents.map((st) => (
                            <tr key={st.key} className="bna-flag-row">
                              <td>
                                <span className="bna-table-primary">{st.fullName}</span>
                                <span className="bna-table-sub bna-mono">{st.accountId}</span>
                              </td>
                              <td>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: '0.8rem' }}>
                                  {st.reasons.map((r, i) => (
                                    <span key={i}>{r}</span>
                                  ))}
                                </div>
                              </td>
                              <td>
                                {st.lowScores.length === 0 ? (
                                  <span style={{ color: 'var(--p-text-muted)', fontSize: '0.8rem' }}>None</span>
                                ) : (
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                                    {st.lowScores.map((ls, i) => (
                                      <div key={i} style={{ fontSize: '0.8rem' }}>
                                        <strong style={{ textTransform: 'capitalize' }}>{ls.type}:</strong>{' '}
                                        {ls.title} —{' '}
                                        <span className="bna-mono" style={{ color: 'var(--p-red)', fontWeight: 700 }}>
                                          {ls.obtained}/{ls.total} ({ls.percentage}%)
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </td>
                              <td className="is-num bna-mono">
                                {st.totalSessions > 0 ? (
                                  <span
                                    style={{
                                      color: st.lowAttendance ? 'var(--p-red)' : 'var(--p-green)',
                                      fontWeight: 700,
                                    }}
                                  >
                                    {st.attPct}% ({st.totalSessions - st.absent}/{st.totalSessions})
                                  </span>
                                ) : (
                                  <span style={{ color: 'var(--p-text-muted)' }}>—</span>
                                )}
                              </td>
                              <td>
                                <span className="bna-status-text is-red">
                                  <i className="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
                                  Out of Track
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {outOfTrackAll.length > outOfTrackStudents.length && (
                  <div className="bna-surface">
                    <div className="bna-surface-head">
                      <div>
                        <h3>Flagged Students in Other Assigned Classes ({outOfTrackAll.length - outOfTrackStudents.length})</h3>
                        <p>Switch to the class card above to open its attendance or marks directly</p>
                      </div>
                    </div>
                    <div className="bna-meta-line" style={{ gap: 12 }}>
                      {outOfTrackAll
                        .filter((s) => s.classCode !== activeClass.class_code)
                        .map((s) => (
                          <span key={s.key}>
                            <strong>{s.fullName}</strong> ({s.subject}: {s.reasons.join(', ')})
                          </span>
                        ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* TAB 1: CLASS STREAM & INTERACTIVE ANALYTICS OVERVIEW */}
            {activeTab === 'stream' && (
              <>
                <div className="bna-kpi-pro-grid">
                  <button
                    type="button"
                    className="bna-kpi-pro-card"
                    onClick={() => setActiveTab('attendance')}
                  >
                    <div className="bna-kpi-pro-top">
                      <span className="bna-kpi-pro-label">Class roster</span>
                      <span className="bna-kpi-pro-icon">
                        <i className="fa-solid fa-users" aria-hidden="true"></i>
                      </span>
                    </div>
                    <div className="bna-kpi-pro-mid">
                      <strong className="bna-kpi-pro-value">{classRoster.length}</strong>
                    </div>
                    <span className="bna-kpi-pro-foot">{activeClass.subject} batch</span>
                  </button>

                  <button
                    type="button"
                    className="bna-kpi-pro-card"
                    onClick={() => setActiveTab('history')}
                  >
                    <div className="bna-kpi-pro-top">
                      <span className="bna-kpi-pro-label">Avg score vs 80%</span>
                      <span className={`bna-kpi-pro-icon ${!teacherAnalytics.hasScoreData ? '' : teacherAnalytics.classAvgScore >= 80 ? 'is-green' : 'is-red'}`}>
                        <i className="fa-solid fa-chart-line" aria-hidden="true"></i>
                      </span>
                    </div>
                    <div className="bna-kpi-pro-mid">
                      <strong className="bna-kpi-pro-value">
                        {teacherAnalytics.hasScoreData ? `${teacherAnalytics.classAvgScore}%` : '—'}
                      </strong>
                      <SparklineMini values={teacherAnalytics.scoreSpark} color="var(--p-accent)" />
                    </div>
                    <span className={`bna-kpi-pro-foot ${!teacherAnalytics.hasScoreData ? '' : teacherAnalytics.classAvgScore >= 80 ? 'is-green' : 'is-red'}`}>
                      {teacherAnalytics.hasScoreData
                        ? teacherAnalytics.classAvgScore >= 80
                          ? 'On target (≥80%)'
                          : 'Below 80% target'
                        : 'No graded items yet'}
                    </span>
                  </button>

                  <button
                    type="button"
                    className="bna-kpi-pro-card"
                    onClick={() => setActiveTab('attendance')}
                  >
                    <div className="bna-kpi-pro-top">
                      <span className="bna-kpi-pro-label">Attendance vs 75%</span>
                      <span className={`bna-kpi-pro-icon ${classAttendance.length === 0 ? '' : classOverallAttendancePct >= 75 ? 'is-green' : 'is-red'}`}>
                        <i className="fa-solid fa-calendar-check" aria-hidden="true"></i>
                      </span>
                    </div>
                    <div className="bna-kpi-pro-mid">
                      <strong className="bna-kpi-pro-value">
                        {classAttendance.length > 0 ? `${classOverallAttendancePct}%` : '—'}
                      </strong>
                      <SparklineMini values={teacherAnalytics.attSpark} color="#15803d" />
                    </div>
                    <span className="bna-kpi-pro-foot">{classAttendance.length} logged record(s)</span>
                  </button>

                  <button
                    type="button"
                    className="bna-kpi-pro-card"
                    onClick={() => setActiveTab('alerts')}
                  >
                    <div className="bna-kpi-pro-top">
                      <span className="bna-kpi-pro-label">Out-of-track alerts</span>
                      <span className={`bna-kpi-pro-icon ${outOfTrackStudents.length > 0 ? 'is-red' : 'is-green'}`}>
                        <i className={`fa-solid ${outOfTrackStudents.length > 0 ? 'fa-triangle-exclamation' : 'fa-circle-check'}`} aria-hidden="true"></i>
                      </span>
                    </div>
                    <div className="bna-kpi-pro-mid">
                      <strong className="bna-kpi-pro-value">{outOfTrackStudents.length}</strong>
                    </div>
                    <span className={`bna-kpi-pro-foot ${outOfTrackStudents.length > 0 ? 'is-red' : 'is-green'}`}>
                      {outOfTrackStudents.length > 0 ? 'Needs teacher review' : 'All students on track'}
                    </span>
                  </button>
                </div>

                {/* Main Graphical Row: Dual-Series Class Performance vs Attendance + Non-AI Focus Brief */}
                <div className="bna-dash-grid-main">
                  <div className="bna-surface">
                    <div className="bna-surface-head">
                      <div>
                        <h3>Score &amp; attendance momentum</h3>
                        <p>Hover points to inspect values · click legend chips to toggle series</p>
                      </div>
                    </div>
                    <MultiSeriesLineChart
                      data={teacherAnalytics.trendSeries}
                      unit="%"
                      maxOverride={100}
                      targetValue={80}
                      targetLabel="Score Target"
                      series={[
                        { key: 'scoreAvg', label: 'Score Avg %', color: '#2563eb' },
                        { key: 'attendanceRate', label: 'Attendance %', color: '#c99a1e' },
                      ]}
                      ariaLabel="Class score average and attendance trend"
                    />
                  </div>

                  <aside className="bna-focus-card" aria-label="Faculty daily action brief">
                    <div>
                      <div className="bna-focus-top">
                        <span className="bna-focus-badge" aria-hidden="true">
                          <i className="fa-solid fa-compass"></i>
                        </span>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--p-text)' }}>
                            Class Focus Brief
                          </div>
                          <div className="bna-focus-kicker">LIVE CLASSROOM DATA</div>
                        </div>
                      </div>
                      <h3 className="bna-focus-title">Where should you focus today?</h3>
                      <p className="bna-focus-sub">Action items computed directly from roster, marks &amp; attendance.</p>
                    </div>

                    <div className="bna-focus-list">
                      <div className="bna-focus-item">
                        <span className="bna-focus-num">01</span>
                        <div>
                          <strong>
                            {outOfTrackStudents.length > 0
                              ? `${outOfTrackStudents.length} student(s) out of track`
                              : 'All students meet targets'}
                          </strong>
                          <span>
                            {outOfTrackStudents.length > 0
                              ? 'Scores under 80% or attendance under 75% detected.'
                              : 'Keep monitoring quizzes and weekly attendance.'}
                          </span>
                        </div>
                      </div>
                      <div className="bna-focus-item">
                        <span className="bna-focus-num">02</span>
                        <div>
                          <strong>
                            {teacherAnalytics.pendingGradingCount > 0
                              ? `${teacherAnalytics.pendingGradingCount} submission(s) to grade`
                              : 'Assignment grading caught up'}
                          </strong>
                          <span>
                            {classAssignments.length} assignment(s) assigned in {activeClass.subject}.
                          </span>
                        </div>
                      </div>
                      <div className="bna-focus-item">
                        <span className="bna-focus-num">03</span>
                        <div>
                          <strong>
                            {classQuizzes.length} active quiz(zes)
                          </strong>
                          <span>
                            {workspace.quizAttempts.filter((a) => a.class_code === activeClass.class_code).length}{' '}
                            student attempt(s) logged.
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="bna-btn bna-btn-gold"
                      style={{ width: '100%' }}
                      onClick={() =>
                        setActiveTab(
                          outOfTrackStudents.length > 0
                            ? 'alerts'
                            : teacherAnalytics.pendingGradingCount > 0
                              ? 'assignments'
                              : 'attendance'
                        )
                      }
                    >
                      <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>{' '}
                      {outOfTrackStudents.length > 0
                        ? 'Inspect out-of-track alerts'
                        : teacherAnalytics.pendingGradingCount > 0
                          ? 'Grade pending work'
                          : 'Take class attendance'}
                    </button>
                  </aside>
                </div>

                {/* Second Graphical Row: Student Standing Bar Chart + Health Donut */}
                <div className="bna-dash-grid-even">
                  <div className="bna-surface">
                    <div className="bna-surface-head">
                      <div>
                        <h3>Student score standing vs 80% target</h3>
                        <p>Click any student bar to inspect the marks &amp; history ledger</p>
                      </div>
                      <button
                        type="button"
                        className="bna-card-link-btn"
                        onClick={() => setActiveTab('history')}
                      >
                        Marks ledger
                      </button>
                    </div>
                    <HorizontalBarChart
                      data={teacherAnalytics.studentStandings.slice(0, 8)}
                      targetValue={80}
                      targetLabel="Target"
                      emptyText="No graded student scores logged in this class yet."
                      onItemClick={() => setActiveTab('history')}
                    />
                  </div>

                  <div className="bna-surface">
                    <div className="bna-surface-head">
                      <div>
                        <h3>Student tracking breakdown</h3>
                        <p>Hover slices to view exact counts</p>
                      </div>
                      <button
                        type="button"
                        className="bna-card-link-btn"
                        onClick={() => setActiveTab('alerts')}
                      >
                        Open alerts
                      </button>
                    </div>
                    <DonutRingChart
                      centerValue={classRoster.length}
                      centerLabel="Students"
                      segments={[
                        { label: 'On track (≥80%)', value: teacherAnalytics.onTrackCount, color: '#15803d' },
                        { label: 'Score <80%', value: teacherAnalytics.scoreOnlyRisk, color: '#c99a1e' },
                        { label: 'Attendance <75%', value: teacherAnalytics.attRisk, color: '#b91c1c' },
                      ]}
                    />
                  </div>
                </div>

                {latestAttendance && (
                  <div className="bna-surface bna-latest-att-card">
                    <div className="bna-toolbar">
                      <div>
                        <div className="bna-meta-line">
                          <span className="bna-latest-att-label">Latest Attendance Session</span>
                          <span className="bna-meta-sep">·</span>
                          <span className="bna-mono">{latestAttendance.date}</span>
                          <span className="bna-meta-sep">·</span>
                          <span>{latestAttendance.dayName}</span>
                        </div>
                        <div className="bna-latest-att-stats">
                          <span className="bna-status-text is-green bna-mono">
                            {latestAttendance.present} Present
                          </span>
                          <span className="bna-meta-sep">·</span>
                          <span className="bna-status-text is-amber bna-mono">
                            {latestAttendance.late} Late
                          </span>
                          <span className="bna-meta-sep">·</span>
                          <span className="bna-status-text is-red bna-mono">
                            {latestAttendance.absent} Absent
                          </span>
                          <span className="bna-meta-sep">·</span>
                          <strong className="bna-mono">{latestAttendance.rate}% rate</strong>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="bna-btn bna-btn-secondary bna-btn-sm"
                        onClick={() => {
                          setSessionDate(latestAttendance.date);
                          setHistoryMonth(latestAttendance.date.slice(0, 7));
                          setAttDraft({});
                          setActiveTab('attendance');
                        }}
                      >
                        Review Session
                      </button>
                    </div>
                  </div>
                )}

                <div className="bna-grid-asymmetric">
                  <div className="bna-surface">
                    <div className="bna-surface-head">
                      <div>
                        <h3>Class Stream Timeline</h3>
                        <p>Chronological feed of posted materials, assignments, and quizzes</p>
                      </div>
                    </div>
                    {streamActivity.length === 0 ? (
                      <p className="bna-p-empty-inline">No classroom activity posted yet.</p>
                    ) : (
                      <div className="bna-gcr-list">
                        {streamActivity.map((item) => (
                          <div key={item.key} className="bna-gcr-card">
                            <div
                              className="bna-gcr-card-top"
                              onClick={() =>
                                setActiveTab(
                                  item.type === 'material'
                                    ? 'materials'
                                    : item.type === 'quiz'
                                      ? 'quizzes'
                                      : 'assignments'
                                )
                              }
                            >
                              <div
                                className={`bna-gcr-icon ${
                                  item.type === 'material' ? 'is-material' : item.type === 'quiz' ? 'is-quiz' : ''
                                }`}
                              >
                                <i className={`fa-solid ${item.icon}`} aria-hidden="true"></i>
                              </div>
                              <div className="bna-gcr-summary">
                                <h4>{item.title}</h4>
                                <div className="bna-meta-line">
                                  <span>{item.subtitle}</span>
                                  {item.date && (
                                    <>
                                      <span className="bna-meta-sep">·</span>
                                      <span>{formatDateLabel(item.date)}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="bna-surface">
                    <div className="bna-surface-head">
                      <div>
                        <h3>Enrolled Roster</h3>
                        <p>Students scoped to {activeClass.class_code}</p>
                      </div>
                    </div>
                    <div className="bna-divider-list">
                      {classRoster.map((st) => {
                        const recs = classAttendance.filter((a) => a.student_account_id === st.account_id);
                        const p = recs.filter((a) => a.status === 'present').length;
                        const l = recs.filter((a) => a.status === 'late').length;
                        const pct = recs.length > 0 ? Math.round(((p + l * 0.5) / recs.length) * 100) : 0;
                        const latestStatus = latestAttendance?.statusByStudent?.[st.account_id];
                        return (
                          <div key={st.account_id} className="bna-divider-row">
                            <div>
                              <strong>{st.full_name}</strong>
                              <div className="bna-meta-line">
                                <span className="bna-mono">{st.account_id}</span>
                                <span className="bna-meta-sep">·</span>
                                <span>{st.email}</span>
                                {latestStatus && (
                                  <>
                                    <span className="bna-meta-sep">·</span>
                                    <span
                                      className={`bna-status-text ${
                                        latestStatus === 'present'
                                          ? 'is-green'
                                          : latestStatus === 'late'
                                            ? 'is-amber'
                                            : 'is-red'
                                      }`}
                                    >
                                      Latest: {latestStatus.charAt(0).toUpperCase() + latestStatus.slice(1)}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                            <span className="bna-mono" style={{ fontSize: '0.82rem', fontWeight: 600 }}>
                              {pct}% att.
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* TAB 2: GOOGLE CLASSROOM STYLE ASSIGNMENTS */}
            {activeTab === 'assignments' && (
              <section className="bna-form-stack">
                <div className="bna-toolbar">
                  <div>
                    <h2 style={{ margin: 0, fontFamily: 'var(--p-font-display)', fontWeight: 400, fontSize: '1.5rem' }}>
                      Classwork &amp; Assignments
                    </h2>
                    <p style={{ margin: '2px 0 0', fontSize: '0.82rem', color: 'var(--p-text-muted)' }}>
                      Expand any card to inspect student submissions, download files, and return grades.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="bna-btn bna-btn-primary"
                    onClick={() => setShowAsnComposer((v) => !v)}
                  >
                    <i className={`fa-solid ${showAsnComposer ? 'fa-xmark' : 'fa-plus'}`} aria-hidden="true"></i>
                    {showAsnComposer ? 'Close Composer' : 'Create Assignment'}
                  </button>
                </div>

                {showAsnComposer && (
                  <form className="bna-surface bna-form-stack" onSubmit={handleCreateAssignment}>
                    <div className="bna-surface-head" style={{ marginBottom: 4 }}>
                      <div>
                        <h3>New {activeClass.subject} Assignment</h3>
                        <p>Published directly to all {classRoster.length} enrolled students</p>
                      </div>
                    </div>
                    <div className="bna-field">
                      <label htmlFor="asn-title">Assignment Title *</label>
                      <input
                        id="asn-title"
                        className="bna-input"
                        type="text"
                        required
                        placeholder="e.g. Assignment #3: Trigonometry Identities"
                        value={hwForm.title}
                        onChange={(e) => setHwForm({ ...hwForm, title: e.target.value })}
                      />
                    </div>
                    <div className="bna-grid-3">
                      <div className="bna-field">
                        <label htmlFor="asn-due">Due Date *</label>
                        <input
                          id="asn-due"
                          className="bna-input"
                          type="date"
                          required
                          value={hwForm.dueDate}
                          onChange={(e) => setHwForm({ ...hwForm, dueDate: e.target.value })}
                        />
                      </div>
                      <div className="bna-field">
                        <label htmlFor="asn-marks">Total Marks *</label>
                        <input
                          id="asn-marks"
                          className="bna-input"
                          type="number"
                          min="1"
                          required
                          value={hwForm.maxMarks}
                          onChange={(e) => setHwForm({ ...hwForm, maxMarks: e.target.value })}
                        />
                      </div>
                      <div className="bna-field">
                        <label htmlFor="asn-file">Attach Worksheet (optional)</label>
                        <input id="asn-file" className="bna-input" type="file" onChange={handleHwFileChange} />
                      </div>
                    </div>
                    {hwForm.attachmentName && (
                      <div className="bna-meta-line">Attached: {hwForm.attachmentName}</div>
                    )}
                    <div className="bna-field">
                      <label htmlFor="asn-inst">Instructions</label>
                      <textarea
                        id="asn-inst"
                        className="bna-textarea"
                        placeholder="Include problem numbers, submission format, and grading notes..."
                        value={hwForm.instructions}
                        onChange={(e) => setHwForm({ ...hwForm, instructions: e.target.value })}
                      />
                    </div>
                    <div className="bna-toolbar-group" style={{ justifyContent: 'flex-end' }}>
                      <button type="button" className="bna-btn bna-btn-secondary" onClick={() => setShowAsnComposer(false)}>
                        Cancel
                      </button>
                      <button type="submit" className="bna-btn bna-btn-primary">
                        Publish Assignment
                      </button>
                    </div>
                  </form>
                )}

                <div className="bna-gcr-list">
                  {classAssignments.map((asn) => {
                    const subs = workspace.submissions.filter((s) => s.assignment_id === asn.id);
                    const gradedCount = subs.filter(
                      (s) => s.returned_marks !== null && s.returned_marks !== undefined
                    ).length;
                    const missingCount = Math.max(0, classRoster.length - subs.length);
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
                            <h4>{asn.title}</h4>
                            <div className="bna-meta-line">
                              <span>Due {String(asn.due_date).slice(0, 10)}</span>
                              <span className="bna-meta-sep">·</span>
                              <span className="bna-tabular">{asn.max_marks} marks</span>
                              <span className="bna-meta-sep">·</span>
                              <span>Posted {formatDateLabel(asn.created_at)}</span>
                            </div>
                          </div>
                          <div className="bna-gcr-stats">
                            <div className="bna-gcr-stat">
                              <strong>{subs.length}</strong>
                              <span>Turned in</span>
                            </div>
                            <div className="bna-gcr-stat">
                              <strong>{missingCount}</strong>
                              <span>Assigned</span>
                            </div>
                            <div className="bna-gcr-stat">
                              <strong>{gradedCount}</strong>
                              <span>Graded</span>
                            </div>
                          </div>
                          <i
                            className={`fa-solid ${isOpen ? 'fa-chevron-up' : 'fa-chevron-down'}`}
                            style={{ color: 'var(--p-text-muted)' }}
                            aria-hidden="true"
                          ></i>
                        </div>

                        {isOpen && (
                          <div className="bna-gcr-body">
                            {asn.instructions && (
                              <p className="bna-gcr-instructions">{asn.instructions}</p>
                            )}
                            {asn.attachment_name && asn.attachment_url && (
                              <a
                                href={asn.attachment_url}
                                download={asn.attachment_name}
                                className="bna-gcr-attachment"
                              >
                                <i className="fa-solid fa-paperclip" aria-hidden="true"></i>
                                <span>{asn.attachment_name}</span>
                              </a>
                            )}

                            <div className="bna-surface-flush">
                              <div className="bna-table-wrap">
                                <table className="bna-table">
                                  <thead>
                                    <tr>
                                      <th>Student</th>
                                      <th>Submission</th>
                                      <th>Status</th>
                                      <th>Return Marks (/{asn.max_marks})</th>
                                      <th>Feedback</th>
                                      <th className="is-num">Action</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {classRoster.map((st) => {
                                      const sub = subs.find((s) => s.student_account_id === st.account_id);
                                      const gKey = `${asn.id}:${st.account_id}`;
                                      const draft = inlineGrades[gKey] || {};
                                      return (
                                        <tr key={st.account_id}>
                                          <td>
                                            <span className="bna-table-primary">{st.full_name}</span>
                                            <span className="bna-table-sub bna-mono">{st.account_id}</span>
                                          </td>
                                          <td>
                                            {sub ? (
                                              <>
                                                <span>{sub.submission_note || 'Turned in'}</span>
                                                {sub.file_name && (
                                                  <span className="bna-table-sub">
                                                    {sub.file_url ? (
                                                      <a href={sub.file_url} download={sub.file_name} style={{ color: 'var(--p-accent)' }}>
                                                        {sub.file_name}
                                                      </a>
                                                    ) : (
                                                      sub.file_name
                                                    )}
                                                  </span>
                                                )}
                                              </>
                                            ) : (
                                              <span style={{ color: 'var(--p-text-muted)' }}>No file yet</span>
                                            )}
                                          </td>
                                          <td>
                                            {sub?.returned_marks !== undefined && sub?.returned_marks !== null ? (
                                              <span className="bna-status-text is-green bna-mono">
                                                {sub.returned_marks}/{asn.max_marks}
                                              </span>
                                            ) : sub ? (
                                              <span className="bna-status-text is-blue">Turned in</span>
                                            ) : (
                                              <span className="bna-status-text is-amber">Missing</span>
                                            )}
                                          </td>
                                          <td>
                                            <input
                                              type="number"
                                              step="0.5"
                                              min="0"
                                              max={asn.max_marks}
                                              className="bna-input bna-input-sm bna-mono"
                                              style={{ width: 90 }}
                                              placeholder={sub?.returned_marks ?? 'Marks'}
                                              value={draft.marks ?? ''}
                                              onChange={(e) =>
                                                setInlineGrades((prev) => ({
                                                  ...prev,
                                                  [gKey]: { ...draft, marks: e.target.value },
                                                }))
                                              }
                                            />
                                          </td>
                                          <td>
                                            <input
                                              type="text"
                                              className="bna-input bna-input-sm"
                                              style={{ minWidth: 150 }}
                                              placeholder={sub?.teacher_feedback || 'Comment...'}
                                              value={draft.feedback ?? ''}
                                              onChange={(e) =>
                                                setInlineGrades((prev) => ({
                                                  ...prev,
                                                  [gKey]: { ...draft, feedback: e.target.value },
                                                }))
                                              }
                                            />
                                          </td>
                                          <td className="is-num">
                                            <button
                                              type="button"
                                              className="bna-btn bna-btn-primary bna-btn-sm"
                                              onClick={() => handleInlineReturnGrade(asn, st.account_id)}
                                            >
                                              Return
                                            </button>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {classAssignments.length === 0 && (
                    <div className="bna-surface bna-empty-state">
                      No assignments posted for this class yet. Click <strong>Create Assignment</strong> above.
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* TAB 3: MATERIALS & HISTORY */}
            {activeTab === 'materials' && (
              <section className="bna-grid-asymmetric">
                <div className="bna-surface-flush">
                  <div style={{ padding: '18px 20px', borderBottom: '1px solid var(--p-border)' }}>
                    <div className="bna-toolbar">
                      <div>
                        <h3 style={{ margin: 0, fontFamily: 'var(--p-font-body)', fontSize: '1rem' }}>
                          Materials History ({filteredMaterials.length})
                        </h3>
                      </div>
                      <div className="bna-toolbar-group">
                        <select
                          className="bna-select bna-select-sm"
                          value={matTypeFilter}
                          onChange={(e) => setMatTypeFilter(e.target.value)}
                        >
                          <option value="all">All Types</option>
                          <option value="PDF Notes">PDF Notes</option>
                          <option value="Formula Sheet">Formula Sheet</option>
                          <option value="Past Paper">Past Paper</option>
                          <option value="Worksheet">Worksheet</option>
                          <option value="Lecture Guide">Lecture Guide</option>
                        </select>
                        <input
                          type="search"
                          className="bna-input bna-input-sm"
                          placeholder="Search materials..."
                          value={matSearch}
                          onChange={(e) => setMatSearch(e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="bna-table-wrap">
                    <table className="bna-table">
                      <thead>
                        <tr>
                          <th>Resource</th>
                          <th>Type</th>
                          <th>Uploaded</th>
                          <th className="is-num">File</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredMaterials.map((m) => (
                          <tr key={m.id}>
                            <td>
                              <span className="bna-table-primary">{m.title}</span>
                              <span className="bna-table-sub">{m.description || m.file_name || '—'}</span>
                            </td>
                            <td>{m.material_type}</td>
                            <td className="bna-mono">{formatDateLabel(m.created_at)}</td>
                            <td className="is-num">
                              <a
                                href={m.resource_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="bna-btn bna-btn-secondary bna-btn-sm"
                              >
                                Open
                              </a>
                            </td>
                          </tr>
                        ))}
                        {filteredMaterials.length === 0 && (
                          <tr>
                            <td colSpan={4} className="bna-empty-state">
                              No materials found for the selected filter.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <form className="bna-surface bna-form-stack" onSubmit={handleUploadDoc}>
                  <div className="bna-surface-head" style={{ marginBottom: 4 }}>
                    <div>
                      <h3>Upload {activeClass.subject} Material</h3>
                      <p>Saved permanently in class Materials History</p>
                    </div>
                  </div>
                  <div className="bna-field">
                    <label htmlFor="m-title">Title *</label>
                    <input
                      id="m-title"
                      className="bna-input"
                      type="text"
                      required
                      placeholder="e.g. Chapter 6 Solved Notes"
                      value={docForm.title}
                      onChange={(e) => setDocForm({ ...docForm, title: e.target.value })}
                    />
                  </div>
                  <div className="bna-field">
                    <label htmlFor="m-type">Category</label>
                    <select
                      id="m-type"
                      className="bna-select"
                      value={docForm.materialType}
                      onChange={(e) => setDocForm({ ...docForm, materialType: e.target.value })}
                    >
                      <option value="PDF Notes">PDF Notes</option>
                      <option value="Formula Sheet">Formula Sheet</option>
                      <option value="Past Paper">Past Paper</option>
                      <option value="Worksheet">Worksheet</option>
                      <option value="Lecture Guide">Lecture Guide</option>
                    </select>
                  </div>
                  <div className="bna-field">
                    <label htmlFor="m-file">Upload File (PDF / Image / DOC)</label>
                    <input id="m-file" className="bna-input" type="file" onChange={handleDocFileChange} />
                  </div>
                  <div className="bna-field">
                    <label htmlFor="m-url">Or Resource Link *</label>
                    <input
                      id="m-url"
                      className="bna-input"
                      type="text"
                      required
                      placeholder="https://..."
                      value={docForm.resourceUrl}
                      onChange={(e) => setDocForm({ ...docForm, resourceUrl: e.target.value })}
                    />
                  </div>
                  <div className="bna-field">
                    <label htmlFor="m-desc">Description</label>
                    <textarea
                      id="m-desc"
                      className="bna-textarea"
                      rows={3}
                      value={docForm.description}
                      onChange={(e) => setDocForm({ ...docForm, description: e.target.value })}
                    />
                  </div>
                  <button type="submit" className="bna-btn bna-btn-primary">
                    Publish Material
                  </button>
                </form>
              </section>
            )}

            {/* TAB 4: QUIZZES (MCQ BUILDER + STRICT/NORMAL + GRAPH & TABLE RESULTS) */}
            {activeTab === 'quizzes' && (
              <section className="bna-form-stack">
                <div className="bna-toolbar">
                  <div>
                    <h2 style={{ margin: 0, fontFamily: 'var(--p-font-display)', fontWeight: 400, fontSize: '1.5rem' }}>
                      MCQ Quizzes &amp; Results
                    </h2>
                    <p style={{ margin: '2px 0 0', fontSize: '0.82rem', color: 'var(--p-text-muted)' }}>
                      Configure timed quizzes with Strict (no tab switch) or Normal mode and analyze class results.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="bna-btn bna-btn-primary"
                    onClick={() => setShowQuizBuilder((v) => !v)}
                  >
                    <i className={`fa-solid ${showQuizBuilder ? 'fa-xmark' : 'fa-plus'}`} aria-hidden="true"></i>
                    {showQuizBuilder ? 'Close Builder' : 'Create MCQ Quiz'}
                  </button>
                </div>

                {showQuizBuilder && (
                  <form className="bna-surface bna-form-stack" onSubmit={handleCreateQuiz}>
                    <div className="bna-surface-head" style={{ marginBottom: 4 }}>
                      <div>
                        <h3>Quiz Builder — {activeClass.title}</h3>
                        <p>Mark exactly one correct answer per multiple choice question</p>
                      </div>
                    </div>

                    <div className="bna-grid-3">
                      <div className="bna-field">
                        <label htmlFor="qz-title">Quiz Title *</label>
                        <input
                          id="qz-title"
                          className="bna-input"
                          type="text"
                          required
                          placeholder="e.g. Linear Algebra Timed Quiz"
                          value={quizForm.title}
                          onChange={(e) => setQuizForm({ ...quizForm, title: e.target.value })}
                        />
                      </div>
                      <div className="bna-field">
                        <label htmlFor="qz-limit">Time Limit (Minutes, max 360 / 6h) *</label>
                        <input
                          id="qz-limit"
                          className="bna-input bna-mono"
                          type="number"
                          min="1"
                          max="360"
                          required
                          value={quizForm.timeLimitMinutes}
                          onChange={(e) => {
                            const raw = e.target.value;
                            if (raw === '') {
                              setQuizForm({ ...quizForm, timeLimitMinutes: '' });
                              return;
                            }
                            const n = Math.min(360, Math.max(1, Number(raw) || 1));
                            setQuizForm({ ...quizForm, timeLimitMinutes: n });
                          }}
                        />
                        <span className="bna-meta-line bna-mono">
                          Countdown: {formatMinutesAsHms(quizForm.timeLimitMinutes)} (H:M:S)
                        </span>
                      </div>
                      <div className="bna-field">
                        <label htmlFor="qz-mode">Attempt Mode *</label>
                        <select
                          id="qz-mode"
                          className="bna-select"
                          value={quizForm.mode}
                          onChange={(e) => setQuizForm({ ...quizForm, mode: e.target.value })}
                        >
                          <option value="strict">Strict (Stop quiz on tab switch)</option>
                          <option value="normal">Normal (Tab switch allowed)</option>
                          <option value="choice">Student Choice (Pick before start)</option>
                        </select>
                      </div>
                    </div>

                    {quizForm.mode === 'strict' && (
                      <div className="bna-notice is-warn">
                        <strong>Strict Mode Enabled:</strong> If a student switches browser tabs or leaves the quiz
                        window, the quiz immediately halts, auto-submits answered questions, and flags the attempt in
                        both the Teacher and Admin reports.
                      </div>
                    )}

                    <div className="bna-field">
                      <label htmlFor="qz-inst">Instructions (optional)</label>
                      <input
                        id="qz-inst"
                        className="bna-input"
                        type="text"
                        placeholder="Shown to students before they start the timer"
                        value={quizForm.instructions}
                        onChange={(e) => setQuizForm({ ...quizForm, instructions: e.target.value })}
                      />
                    </div>

                    {quizQuestions.map((q, qIdx) => (
                      <div key={q.id} className="bna-q-builder-item">
                        <div className="bna-toolbar">
                          <strong>Question {qIdx + 1}</strong>
                          <div className="bna-toolbar-group">
                            <label style={{ fontSize: '0.78rem', color: 'var(--p-text-secondary)' }}>
                              Marks:
                            </label>
                            <input
                              type="number"
                              min="1"
                              className="bna-input bna-input-sm bna-mono"
                              style={{ width: 68 }}
                              value={q.marks}
                              onChange={(e) =>
                                setQuizQuestions((prev) =>
                                  prev.map((item, i) =>
                                    i === qIdx ? { ...item, marks: Number(e.target.value) || 1 } : item
                                  )
                                )
                              }
                            />
                            {quizQuestions.length > 1 && (
                              <button
                                type="button"
                                className="bna-btn bna-btn-danger bna-btn-sm"
                                onClick={() =>
                                  setQuizQuestions((prev) => prev.filter((_, i) => i !== qIdx))
                                }
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        </div>

                        <input
                          className="bna-input"
                          type="text"
                          required
                          placeholder={`Enter question ${qIdx + 1} statement...`}
                          value={q.prompt}
                          onChange={(e) =>
                            setQuizQuestions((prev) =>
                              prev.map((item, i) =>
                                i === qIdx ? { ...item, prompt: e.target.value } : item
                              )
                            )
                          }
                        />

                        <div className="bna-grid-2">
                          {q.options.map((opt, optIdx) => (
                            <div key={optIdx} className="bna-q-option-row">
                              <label className="bna-q-radio">
                                <input
                                  type="radio"
                                  name={`correct-${q.id}`}
                                  checked={q.correctIndex === optIdx}
                                  onChange={() =>
                                    setQuizQuestions((prev) =>
                                      prev.map((item, i) =>
                                        i === qIdx ? { ...item, correctIndex: optIdx } : item
                                      )
                                    )
                                  }
                                />
                                <span>{String.fromCharCode(65 + optIdx)}</span>
                              </label>
                              <input
                                className="bna-input"
                                type="text"
                                required
                                placeholder={`Option ${String.fromCharCode(65 + optIdx)}${q.correctIndex === optIdx ? ' (Correct Answer)' : ''}`}
                                value={opt}
                                onChange={(e) =>
                                  setQuizQuestions((prev) =>
                                    prev.map((item, i) =>
                                      i === qIdx
                                        ? {
                                            ...item,
                                            options: item.options.map((o, oi) =>
                                              oi === optIdx ? e.target.value : o
                                            ),
                                          }
                                        : item
                                    )
                                  )
                                }
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}

                    <div className="bna-toolbar" style={{ paddingTop: 10, borderTop: '1px solid var(--p-border)' }}>
                      <button
                        type="button"
                        className="bna-btn bna-btn-secondary"
                        onClick={() => setQuizQuestions((prev) => [...prev, makeEmptyQuestion()])}
                      >
                        <i className="fa-solid fa-plus" aria-hidden="true"></i> Add Question
                      </button>
                      <button type="submit" className="bna-btn bna-btn-primary">
                        Publish Quiz ({quizQuestions.length} MCQ{quizQuestions.length > 1 ? 's' : ''})
                      </button>
                    </div>
                  </form>
                )}

                <div className="bna-grid-asymmetric">
                  <div className="bna-surface">
                    <div className="bna-surface-head">
                      <div>
                        <h3>Quiz Results — {activeQuiz?.title || 'Select a quiz'}</h3>
                        <p>
                          {activeQuiz
                            ? `${activeQuiz.questions?.length || 0} MCQs · ${formatMinutesAsHms(activeQuiz.time_limit_minutes)} · ${activeQuiz.mode} mode`
                            : 'Create a quiz to view student graphs and tables'}
                        </p>
                      </div>
                    </div>

                    {activeQuiz ? (
                      <div className="bna-form-stack">
                        <BarColumnChart
                          data={activeQuizChartData}
                          ariaLabel="Quiz score comparison by student"
                        />

                        <div className="bna-surface-flush">
                          <div className="bna-table-wrap">
                            <table className="bna-table">
                              <thead>
                                <tr>
                                  <th>Student</th>
                                  <th>Mode</th>
                                  <th className="is-num">Score</th>
                                  <th className="is-num">%</th>
                                  <th className="is-num">Time</th>
                                  <th>Status</th>
                                  <th>Recording</th>
                                </tr>
                              </thead>
                              <tbody>
                                {activeQuizAttempts.map((att) => (
                                  <tr key={att.id}>
                                    <td>
                                      <span className="bna-table-primary">{att.student_name}</span>
                                      <span className="bna-table-sub bna-mono">{att.student_account_id}</span>
                                    </td>
                                    <td style={{ textTransform: 'capitalize' }}>{att.mode_used}</td>
                                    <td className="is-num">
                                      {att.obtained_marks}/{att.total_marks}
                                    </td>
                                    <td className="is-num">{att.percentage}%</td>
                                    <td className="is-num">{formatDuration(att.time_taken_seconds)}</td>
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
                                        <button
                                          type="button"
                                          className="bna-btn bna-btn-secondary bna-btn-sm"
                                          onClick={async () => {
                                            const url = await getDbFileObjectUrl(att.recording_key);
                                            if (!url) {
                                              setToast('Recording file not found in this browser database.');
                                              setTimeout(() => setToast(''), 3200);
                                              return;
                                            }
                                            setRecordingPreview({ att, url });
                                          }}
                                        >
                                          <i className="fa-solid fa-video" aria-hidden="true"></i>{' '}
                                          Watch
                                          {att.recording_size_bytes
                                            ? ` (${formatBytes(att.recording_size_bytes)})`
                                            : ''}
                                        </button>
                                      ) : att.recording_status === 'camera_denied' ? (
                                        <span className="bna-status-text is-amber">Denied</span>
                                      ) : (
                                        <span className="bna-status-text is-muted">None</span>
                                      )}
                                    </td>
                                  </tr>
                                ))}
                                {activeQuizAttempts.length === 0 && (
                                  <tr>
                                    <td colSpan={7} className="bna-empty-state">
                                      No students have attempted this quiz yet.
                                    </td>
                                  </tr>
                                )}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="bna-p-empty-inline">No quizzes created yet for this class.</p>
                    )}
                  </div>

                  <div className="bna-surface">
                    <div className="bna-surface-head">
                      <div>
                        <h3>Class Quizzes ({classQuizzes.length})</h3>
                        <p>Select a quiz to inspect its results</p>
                      </div>
                    </div>
                    <div className="bna-divider-list">
                      {classQuizzes.map((quiz) => {
                        const attCount = workspace.quizAttempts.filter((a) => a.quiz_id === quiz.id).length;
                        const isSelected = activeQuiz?.id === quiz.id;
                        return (
                          <div key={quiz.id} className="bna-divider-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
                            <div
                              style={{ cursor: 'pointer' }}
                              onClick={() => setSelectedQuizId(quiz.id)}
                            >
                              <strong style={{ color: isSelected ? 'var(--p-accent)' : 'var(--p-text)' }}>
                                {quiz.title}
                              </strong>
                              <div className="bna-meta-line">
                                <span>{quiz.questions?.length || 0} MCQs</span>
                                <span className="bna-meta-sep">·</span>
                                <span className="bna-mono">{formatMinutesAsHms(quiz.time_limit_minutes)}</span>
                                <span className="bna-meta-sep">·</span>
                                <span style={{ textTransform: 'capitalize' }}>{quiz.mode}</span>
                                <span className="bna-meta-sep">·</span>
                                <span>{attCount} attempt(s)</span>
                              </div>
                            </div>
                            <div className="bna-toolbar-group">
                              <button
                                type="button"
                                className="bna-btn bna-btn-secondary bna-btn-sm"
                                onClick={() => setSelectedQuizId(quiz.id)}
                              >
                                Results
                              </button>
                              <button
                                type="button"
                                className="bna-btn bna-btn-secondary bna-btn-sm"
                                onClick={() => handleToggleQuiz(quiz)}
                              >
                                {quiz.is_active ? 'Pause' : 'Activate'}
                              </button>
                              <button
                                type="button"
                                className="bna-btn bna-btn-danger bna-btn-sm"
                                onClick={() => handleDeleteQuiz(quiz.id)}
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* TAB 5: IMPROVED ATTENDANCE SYSTEM + ALL STUDENTS MATRIX */}
            {activeTab === 'attendance' && (
              <section className="bna-form-stack">
                {latestAttendance && (
                  <div className="bna-surface bna-latest-att-card">
                    <div className="bna-toolbar">
                      <div>
                        <div className="bna-meta-line">
                          <span className="bna-latest-att-label">Latest Recorded Attendance</span>
                          <span className="bna-meta-sep">·</span>
                          <span className="bna-mono">{latestAttendance.date}</span>
                          <span className="bna-meta-sep">·</span>
                          <span>{latestAttendance.dayName}</span>
                          <span className="bna-meta-sep">·</span>
                          <span className="bna-mono">{latestAttendance.total} student(s)</span>
                        </div>
                        <div className="bna-latest-att-stats">
                          <span className="bna-status-text is-green bna-mono">
                            Present: {latestAttendance.present}
                          </span>
                          <span className="bna-meta-sep">·</span>
                          <span className="bna-status-text is-amber bna-mono">
                            Late: {latestAttendance.late}
                          </span>
                          <span className="bna-meta-sep">·</span>
                          <span className="bna-status-text is-red bna-mono">
                            Absent: {latestAttendance.absent}
                          </span>
                          <span className="bna-meta-sep">·</span>
                          <strong className="bna-mono">Rate: {latestAttendance.rate}%</strong>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="bna-btn bna-btn-secondary bna-btn-sm"
                        onClick={() => {
                          setSessionDate(latestAttendance.date);
                          setHistoryMonth(latestAttendance.date.slice(0, 7));
                          setAttDraft({});
                        }}
                      >
                        Load Latest Date
                      </button>
                    </div>
                  </div>
                )}

                <form className="bna-surface-flush" onSubmit={handleSaveAttendance}>
                  <div style={{ padding: '18px 20px', borderBottom: '1px solid var(--p-border)' }}>
                    <div className="bna-toolbar">
                      <div>
                        <h3 style={{ margin: 0, fontFamily: 'var(--p-font-body)', fontSize: '1.02rem' }}>
                          Daily Roll Call — {activeClass.title}
                        </h3>
                        <div className="bna-meta-line">
                          <span className="bna-mono">{sessionDate}</span>
                          <span className="bna-meta-sep">·</span>
                          <span>{formatDayName(sessionDate)}</span>
                        </div>
                      </div>
                      <div className="bna-toolbar-group">
                        <input
                          type="date"
                          className="bna-input bna-input-sm bna-mono"
                          value={sessionDate}
                          onChange={(e) => {
                            setSessionDate(e.target.value);
                            setAttDraft({});
                          }}
                        />
                        <button
                          type="button"
                          className="bna-btn bna-btn-secondary bna-btn-sm"
                          onClick={handleMarkAllPresent}
                        >
                          Mark All Present
                        </button>
                        <button type="submit" className="bna-btn bna-btn-primary bna-btn-sm">
                          Save Attendance
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="bna-table-wrap">
                    <table className="bna-table">
                      <thead>
                        <tr>
                          <th>Student ID</th>
                          <th>Student Name</th>
                          <th>Mark Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {classRoster.map((st) => {
                          const cur = getAttendanceStatus(st.account_id);
                          return (
                            <tr key={st.account_id}>
                              <td className="bna-mono">{st.account_id}</td>
                              <td className="bna-table-primary">{st.full_name}</td>
                              <td>
                                <div className="bna-att-toggle" role="group" aria-label={`Attendance for ${st.full_name}`}>
                                  {['present', 'late', 'absent'].map((status) => (
                                    <button
                                      key={status}
                                      type="button"
                                      className={`is-${status} ${cur === status ? 'is-selected' : ''}`}
                                      onClick={() =>
                                        setAttDraft((prev) => ({ ...prev, [st.account_id]: status }))
                                      }
                                    >
                                      {status.charAt(0).toUpperCase() + status.slice(1)}
                                    </button>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </form>

                {/* All Students Attendance History Matrix */}
                <div className="bna-surface-flush">
                  <div style={{ padding: '18px 20px', borderBottom: '1px solid var(--p-border)' }}>
                    <div className="bna-toolbar">
                      <div>
                        <h3 style={{ margin: 0, fontFamily: 'var(--p-font-body)', fontSize: '1.02rem' }}>
                          All Students Attendance History ({historyMonth})
                        </h3>
                        <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: 'var(--p-text-muted)' }}>
                          P = Present · L = Late (0.5 credit) · A = Absent
                        </p>
                      </div>
                      <div className="bna-toolbar-group">
                        <input
                          type="search"
                          className="bna-input bna-input-sm"
                          placeholder="Filter student..."
                          value={attSearch}
                          onChange={(e) => setAttSearch(e.target.value)}
                        />
                        <select
                          className="bna-select bna-select-sm bna-mono"
                          value={historyMonth}
                          onChange={(e) => setHistoryMonth(e.target.value)}
                        >
                          {availableMonths.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="bna-table-wrap">
                    <table className="bna-table bna-att-matrix">
                      <thead>
                        <tr>
                          <th className="is-sticky">Student</th>
                          {monthDates.map((d) => (
                            <th key={d.dateStr} style={{ textAlign: 'center' }}>
                              <div className="bna-mono">{d.shortDate}</div>
                              <div style={{ fontWeight: 400, opacity: 0.75 }}>{d.dayName}</div>
                            </th>
                          ))}
                          <th className="is-num">P / L / A</th>
                          <th className="is-num">Rate</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredRosterForHistory.map((st) => {
                          const row = monthDates.map((d) => {
                            const rec = classAttendance.find(
                              (a) =>
                                a.student_account_id === st.account_id &&
                                String(a.session_date).slice(0, 10) === d.dateStr
                            );
                            return rec?.status || '';
                          });
                          const pCount = row.filter((x) => x === 'present').length;
                          const lCount = row.filter((x) => x === 'late').length;
                          const aCount = row.filter((x) => x === 'absent').length;
                          const recorded = pCount + lCount + aCount;
                          const rate =
                            recorded > 0 ? Math.round(((pCount + lCount * 0.5) / recorded) * 100) : 0;

                          return (
                            <tr key={st.account_id} className={outOfTrackIdSet.has(st.account_id) ? 'bna-flag-row' : ''}>
                              <td className="is-sticky">
                                <span className="bna-table-primary">
                                  {st.full_name}
                                  {outOfTrackIdSet.has(st.account_id) && (
                                    <span
                                      className="bna-status-text is-red"
                                      style={{ marginLeft: 8, fontSize: '0.7rem' }}
                                    >
                                      · Out of Track
                                    </span>
                                  )}
                                </span>
                                <span className="bna-table-sub bna-mono">{st.account_id}</span>
                              </td>
                              {row.map((status, i) => (
                                <td key={i} style={{ textAlign: 'center' }}>
                                  <span
                                    className={`bna-att-code ${
                                      status === 'present'
                                        ? 'is-present'
                                        : status === 'late'
                                          ? 'is-late'
                                          : status === 'absent'
                                            ? 'is-absent'
                                            : 'is-empty'
                                    }`}
                                    title={status || 'No record'}
                                  >
                                    {status === 'present'
                                      ? 'P'
                                      : status === 'late'
                                        ? 'L'
                                        : status === 'absent'
                                          ? 'A'
                                          : '—'}
                                  </span>
                                </td>
                              ))}
                              <td className="is-num">
                                {pCount}/{lCount}/{aCount}
                              </td>
                              <td className="is-num">
                                <span
                                  className={`bna-status-text ${
                                    rate >= 80 ? 'is-green' : rate >= 60 ? 'is-amber' : 'is-red'
                                  }`}
                                >
                                  {recorded > 0 ? `${rate}%` : '—'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                        {monthDates.length === 0 && (
                          <tr>
                            <td colSpan={4} className="bna-empty-state">
                              No attendance sessions logged in {historyMonth}.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
            )}

            {/* TAB 6: ASSIGNMENT HISTORY + TEST MARKS */}
            {activeTab === 'history' && (
              <section className="bna-form-stack">
                <div className="bna-surface">
                  <div className="bna-surface-head">
                    <div>
                      <h3>Class Performance Overview</h3>
                      <p>Average percentage across all tests, returned assignments, and quizzes</p>
                    </div>
                  </div>
                  <BarColumnChart data={assessmentBarData} ariaLabel="Class assessment averages" />
                </div>

                <div className="bna-surface-flush">
                  <div style={{ padding: '18px 20px', borderBottom: '1px solid var(--p-border)' }}>
                    <h3 style={{ margin: 0, fontFamily: 'var(--p-font-body)', fontSize: '1rem' }}>
                      Assignment History ({classAssignments.length})
                    </h3>
                  </div>
                  <div className="bna-table-wrap">
                    <table className="bna-table">
                      <thead>
                        <tr>
                          <th>Assignment Title</th>
                          <th>Due Date</th>
                          <th className="is-num">Turned In</th>
                          <th className="is-num">Graded</th>
                          <th className="is-num">Avg Score</th>
                        </tr>
                      </thead>
                      <tbody>
                        {classAssignments.map((asn) => {
                          const subs = workspace.submissions.filter((s) => s.assignment_id === asn.id);
                          const graded = subs.filter(
                            (s) => s.returned_marks !== null && s.returned_marks !== undefined
                          );
                          const avg =
                            graded.length > 0
                              ? Math.round(
                                  (graded.reduce((s, g) => s + Number(g.returned_marks), 0) /
                                    (graded.length * Number(asn.max_marks || 1))) *
                                    100
                                )
                              : null;
                          return (
                            <tr key={asn.id}>
                              <td>
                                <span className="bna-table-primary">{asn.title}</span>
                                <span className="bna-table-sub">Posted {formatDateLabel(asn.created_at)}</span>
                              </td>
                              <td className="bna-mono">{String(asn.due_date).slice(0, 10)}</td>
                              <td className="is-num">
                                {subs.length}/{classRoster.length}
                              </td>
                              <td className="is-num">{graded.length}</td>
                              <td className="is-num">{avg !== null ? `${avg}%` : '—'}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <form className="bna-surface bna-form-stack" onSubmit={handleUploadMarks}>
                  <div className="bna-surface-head" style={{ marginBottom: 4 }}>
                    <div>
                      <h3>Record Class Test Marks</h3>
                      <p>Automatically syncs to student score graphs</p>
                    </div>
                  </div>
                  <div className="bna-grid-3">
                    <div className="bna-field">
                      <label htmlFor="tm-title">Test Title *</label>
                      <input
                        id="tm-title"
                        className="bna-input"
                        type="text"
                        required
                        placeholder="e.g. Monthly Test #4"
                        value={testTitle}
                        onChange={(e) => setTestTitle(e.target.value)}
                      />
                    </div>
                    <div className="bna-field">
                      <label htmlFor="tm-date">Date *</label>
                      <input
                        id="tm-date"
                        className="bna-input bna-mono"
                        type="date"
                        required
                        value={testDate}
                        onChange={(e) => setTestDate(e.target.value)}
                      />
                    </div>
                    <div className="bna-field">
                      <label htmlFor="tm-total">Total Marks *</label>
                      <input
                        id="tm-total"
                        className="bna-input bna-mono"
                        type="number"
                        min="1"
                        required
                        value={totalMarks}
                        onChange={(e) => setTotalMarks(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="bna-surface-flush">
                    <div className="bna-table-wrap">
                      <table className="bna-table">
                        <thead>
                          <tr>
                            <th>BNA ID</th>
                            <th>Student Name</th>
                            <th className="is-num">Obtained Marks (/{totalMarks})</th>
                          </tr>
                        </thead>
                        <tbody>
                          {classRoster.map((st) => (
                            <tr key={st.account_id}>
                              <td className="bna-mono">{st.account_id}</td>
                              <td className="bna-table-primary">{st.full_name}</td>
                              <td className="is-num">
                                <input
                                  type="number"
                                  step="0.5"
                                  min="0"
                                  max={totalMarks}
                                  className="bna-input bna-input-sm bna-mono"
                                  style={{ width: 110, marginLeft: 'auto' }}
                                  placeholder="Marks"
                                  value={marksDraft[st.account_id] ?? ''}
                                  onChange={(e) =>
                                    setMarksDraft((prev) => ({
                                      ...prev,
                                      [st.account_id]: e.target.value,
                                    }))
                                  }
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="bna-toolbar-group" style={{ justifyContent: 'flex-end' }}>
                    <button type="submit" className="bna-btn bna-btn-primary">
                      Publish Test Marks
                    </button>
                  </div>
                </form>
              </section>
            )}
          </>
        )}
      </div>
          </div>
        </div>
      </div>

      {recordingPreview && (
        <div
          className="bna-modal-backdrop"
          onClick={() => {
            if (recordingPreview.url) URL.revokeObjectURL(recordingPreview.url);
            setRecordingPreview(null);
          }}
        >
          <div className="bna-modal" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
            <div className="bna-toolbar">
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem' }}>
                  {recordingPreview.att.student_name} — Exam Recording
                </h3>
                <div className="bna-meta-line">
                  <span className="bna-mono">{recordingPreview.att.student_account_id}</span>
                  <span className="bna-meta-sep">·</span>
                  <span>{formatDuration(recordingPreview.att.recording_duration_seconds || recordingPreview.att.time_taken_seconds)}</span>
                  <span className="bna-meta-sep">·</span>
                  <span className="bna-mono">{formatBytes(recordingPreview.att.recording_size_bytes || 0)}</span>
                </div>
              </div>
              <button
                type="button"
                className="bna-btn bna-btn-secondary bna-btn-sm"
                onClick={() => {
                  if (recordingPreview.url) URL.revokeObjectURL(recordingPreview.url);
                  setRecordingPreview(null);
                }}
              >
                Close
              </button>
            </div>

            <video
              src={recordingPreview.url}
              controls
              className="bna-proctor-player"
            />

            <div className="bna-modal-foot" style={{ justifyContent: 'space-between' }}>
              <span className="bna-meta-line bna-mono">
                {recordingPreview.att.recording_mime || 'video/webm'} · 240p compressed
              </span>
              <a
                href={recordingPreview.url}
                download={recordingPreview.att.recording_name || `recording-${recordingPreview.att.student_account_id}.webm`}
                className="bna-btn bna-btn-primary bna-btn-sm"
              >
                <i className="fa-solid fa-download" aria-hidden="true"></i> Download Video
              </a>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
