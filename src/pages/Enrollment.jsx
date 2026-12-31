import { useState } from 'react';
import '../styles/Enrollment.css';
import { generateEnrollmentPdf } from '../utils/generateEnrollmentPdf';
import { submitEnrollmentRequest } from '../utils/bnaApi';
import { prepareStudentPhotoDataUrl } from '../utils/imageUpload';

const STEPS = [
  { num: '01', title: 'Student Information' },
  { num: '02', title: 'Academic Information' },
  { num: '03', title: 'Program Selection' },
  { num: '04', title: 'Contact Information' },
  { num: '05', title: 'Address' },
  { num: '06', title: 'Parent / Guardian' },
  { num: '07', title: 'Learning Preferences' },
  { num: '08', title: 'Documents' },
  { num: '09', title: 'Declaration & Submit' },
];

const PROGRAM_SUBJECT_CONFIG = {
  'SSC I (Grade 9)': {
    programs: [
      {
        id: 'computer-science',
        title: 'COMPUTER SCIENCE',
        lines: ['Explore • Build', '• Innovate'],
        icon: 'fa-solid fa-code',
        subjects: ['Computer Science', 'Chemistry', 'Physics', 'Mathematics'],
      },
      {
        id: 'biology',
        title: 'BIOLOGY',
        lines: ['Discover • Analyze', '• Excel'],
        icon: 'fa-solid fa-dna',
        subjects: ['Biology', 'Chemistry', 'Physics', 'Mathematics'],
      },
    ],
    showSubjects: true,
    note: null,
  },
  'SSC II (Grade 10)': {
    programs: [
      {
        id: 'computer-science',
        title: 'COMPUTER SCIENCE',
        lines: ['Explore • Build', '• Innovate'],
        icon: 'fa-solid fa-code',
        subjects: ['Computer Science', 'Chemistry', 'Physics', 'Mathematics'],
      },
      {
        id: 'biology',
        title: 'BIOLOGY',
        lines: ['Discover • Analyze', '• Excel'],
        icon: 'fa-solid fa-dna',
        subjects: ['Biology', 'Chemistry', 'Physics', 'Mathematics'],
      },
    ],
    showSubjects: true,
    note: null,
  },
  'HSSC I (Grade 11)': {
    programs: [
      {
        id: 'science-general',
        title: 'SCIENCE GENERAL',
        lines: ['Compute • Model', '• Master'],
        icon: 'fa-solid fa-laptop-code',
        subjects: ['Computer Science', 'Physics', 'Mathematics'],
      },
      {
        id: 'pre-engineering',
        title: 'PRE ENGINEERING',
        lines: ['Design • Calculate', '• Achieve'],
        icon: 'fa-solid fa-compass-drafting',
        subjects: ['Chemistry', 'Physics', 'Mathematics'],
      },
    ],
    showSubjects: true,
    note: null,
  },
  'HSSC II (Grade 12)': {
    programs: [
      {
        id: 'science-general',
        title: 'SCIENCE GENERAL',
        lines: ['Compute • Model', '• Master'],
        icon: 'fa-solid fa-laptop-code',
        subjects: ['Computer Science', 'Physics', 'Mathematics'],
      },
      {
        id: 'pre-engineering',
        title: 'PRE ENGINEERING',
        lines: ['Design • Calculate', '• Achieve'],
        icon: 'fa-solid fa-compass-drafting',
        subjects: ['Chemistry', 'Physics', 'Mathematics'],
      },
    ],
    showSubjects: true,
    note: null,
  },
  ECAT: {
    programs: [
      {
        id: 'science-general',
        title: 'SCIENCE GENERAL',
        lines: ['Compute • Model', '• Master'],
        icon: 'fa-solid fa-laptop-code',
        subjects: ['Computer Science', 'English', 'Physics', 'Mathematics'],
      },
      {
        id: 'pre-engineering',
        title: 'PRE ENGINEERING',
        lines: ['Design • Calculate', '• Achieve'],
        icon: 'fa-solid fa-compass-drafting',
        subjects: ['Chemistry', 'English', 'Physics', 'Mathematics'],
      },
    ],
    showSubjects: true,
    note: null,
  },
  MDCAT: {
    programs: [
      {
        id: 'mdcat',
        title: 'MDCAT',
        lines: ['Prepare • Practice', '• Achieve'],
        icon: 'fa-solid fa-stethoscope',
        subjects: [],
      },
    ],
    showSubjects: false,
    note: 'MDCAT is offered as a dedicated track with no separate sub-program or subject selection required.',
  },
};

function getClassProgramConfig(currentClass) {
  return (
    PROGRAM_SUBJECT_CONFIG[currentClass] || {
      programs: [],
      showSubjects: false,
      note: 'Please select your Current Class in Step 02 to view available programs.',
    }
  );
}

const LEARNING_GOALS = [
  'Improve academic performance',
  'Prepare for examinations',
  'Prepare for MDCAT / ECAT',
  'Strengthen concepts',
  'Learn programming',
  'Develop new skills',
  'Other',
];

const INITIAL_FORM = {
  // 01 Student Information
  fullName: '',
  fatherGuardianName: '',
  dob: '',
  gender: '',
  photoName: '',

  // 02 Academic Information
  currentClass: '',
  schoolCollege: '',
  board: '',
  sscResult: '',
  hsscResult: '',

  // 03 Program / Course Selection
  program: '',
  selectedSubjects: [],
  heardAbout: '',

  // 04 Contact Information
  studentPhone: '',
  parentPhone: '',
  email: '',
  contactCity: '',
  preferredContact: '',

  // 05 Address
  residentialAddress: '',
  areaTown: '',
  addressCity: '',

  // 06 Parent / Guardian Information
  guardianName: '',
  guardianRelationship: '',
  guardianOccupation: '',
  guardianContact: '',

  // 07 Learning Preferences
  goals: [],

  // 08 Documents (If Required)
  docResultName: '',
  docPhotoName: '',
  docIdName: '',

  // 09 Declaration
  declared: false,
};

export default function Enrollment() {
  const [currentStep, setCurrentStep] = useState(0); // 0..8
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [stepError, setStepError] = useState('');
  const [submittedRecord, setSubmittedRecord] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [mobileStepsOpen, setMobileStepsOpen] = useState(false);
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [docPhotoDataUrl, setDocPhotoDataUrl] = useState('');

  function updateField(name, value) {
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (stepError) setStepError('');
  }

  function handleClassChange(nextClass) {
    const nextConfig = getClassProgramConfig(nextClass);
    const autoProgram = nextConfig.programs.length === 1 ? nextConfig.programs[0].id : '';
    setFormData((prev) => ({
      ...prev,
      currentClass: nextClass,
      program: autoProgram,
      selectedSubjects: [],
    }));
    if (stepError) setStepError('');
  }

  function handleProgramSelect(progId) {
    setFormData((prev) => ({
      ...prev,
      program: progId,
      selectedSubjects: [],
    }));
    if (stepError) setStepError('');
  }

  function toggleSubject(subjectName) {
    setFormData((prev) => {
      const exists = prev.selectedSubjects.includes(subjectName);
      return {
        ...prev,
        selectedSubjects: exists
          ? prev.selectedSubjects.filter((s) => s !== subjectName)
          : [...prev.selectedSubjects, subjectName],
      };
    });
    if (stepError) setStepError('');
  }

  function toggleGoal(goal) {
    setFormData((prev) => {
      const exists = prev.goals.includes(goal);
      return {
        ...prev,
        goals: exists ? prev.goals.filter((g) => g !== goal) : [...prev.goals, goal],
      };
    });
    if (stepError) setStepError('');
  }

  async function handleFileChange(fieldName, event) {
    const file = event.target.files?.[0];
    if (!file) {
      updateField(fieldName, '');
      if (fieldName === 'photoName') setPhotoDataUrl('');
      if (fieldName === 'docPhotoName') setDocPhotoDataUrl('');
      return;
    }
    if (fieldName === 'photoName' || fieldName === 'docPhotoName') {
      const prepared = await prepareStudentPhotoDataUrl(file);
      if (prepared.error) {
        setStepError(prepared.error);
        event.target.value = '';
        return;
      }
      updateField(fieldName, prepared.name);
      if (fieldName === 'photoName') setPhotoDataUrl(prepared.dataUrl);
      if (fieldName === 'docPhotoName') setDocPhotoDataUrl(prepared.dataUrl);
      if (stepError) setStepError('');
      return;
    }
    updateField(fieldName, file.name);
  }

  function clearPhotoField(fieldName) {
    updateField(fieldName, '');
    if (fieldName === 'photoName') setPhotoDataUrl('');
    if (fieldName === 'docPhotoName') setDocPhotoDataUrl('');
  }

  function validateStep(stepIndex) {
    if (stepIndex === 0) {
      if (!formData.fullName.trim() || !formData.fatherGuardianName.trim() || !formData.dob) {
        return 'Please fill in Full Name of Student, Father / Guardian Name, and Date of Birth.';
      }
    }
    if (stepIndex === 1) {
      if (!formData.currentClass || !formData.schoolCollege.trim() || !formData.board) {
        return 'Please select Current Class, enter School / College, and select a Board.';
      }
    }
    if (stepIndex === 2) {
      const cfg = getClassProgramConfig(formData.currentClass);
      if (!formData.currentClass) {
        return 'Please select your Current Class in Step 02 first.';
      }
      if (!formData.program) {
        return 'Please select a Program / Course.';
      }
      if (cfg.showSubjects && formData.selectedSubjects.length === 0) {
        return 'Please select at least one subject for your chosen program.';
      }
    }
    if (stepIndex === 3) {
      if (!formData.studentPhone.trim() || !formData.email.trim()) {
        return 'Please enter Student Phone Number and Email Address.';
      }
    }
    if (stepIndex === 4) {
      if (!formData.residentialAddress.trim() || !formData.addressCity.trim()) {
        return 'Please enter your Residential Address and City.';
      }
    }
    if (stepIndex === 5) {
      if (!formData.guardianName.trim() || !formData.guardianContact.trim()) {
        return 'Please enter Parent / Guardian Name and Contact Number.';
      }
    }
    if (stepIndex === 8) {
      if (!formData.declared) {
        return 'Please check the declaration box to confirm your information is accurate.';
      }
    }
    return '';
  }

  function handleNextStep() {
    const err = validateStep(currentStep);
    if (err) {
      setStepError(err);
      return;
    }
    setStepError('');
    setMobileStepsOpen(false);
    setCurrentStep((prev) => Math.min(STEPS.length - 1, prev + 1));
    const formEl = document.getElementById('bna-enrollment-workbench');
    if (formEl) formEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function handlePrevStep() {
    setStepError('');
    setMobileStepsOpen(false);
    setCurrentStep((prev) => Math.max(0, prev - 1));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;
    const err = validateStep(8);
    if (err) {
      setStepError(err);
      return;
    }

    setStepError('');
    setIsSubmitting(true);
    const activePhotoDataUrl = photoDataUrl || docPhotoDataUrl || '';
    try {
      const saved = await submitEnrollmentRequest({
        ...formData,
        photoDataUrl: activePhotoDataUrl,
        docPhotoDataUrl,
      });
      const applicationId = saved?.requestRef || `BNA-26-${Date.now().toString().slice(-6)}`;
      const record = {
        applicationId,
        emailed: Boolean(saved?.emailed),
        submittedAt: new Date().toLocaleString('en-PK', {
          dateStyle: 'medium',
          timeStyle: 'short',
        }),
        data: { ...formData },
      };

      try {
        const existing = JSON.parse(localStorage.getItem('bna_enrollment_submissions_v1') || '[]');
        localStorage.setItem('bna_enrollment_submissions_v1', JSON.stringify([record, ...existing]));
      } catch {
        // ignore storage errors
      }

      setSubmittedRecord(record);
      generateEnrollmentPdf(record, { photoDataUrl: activePhotoDataUrl });
      window.scrollTo({ top: 180, behavior: 'smooth' });
    } catch (submitErr) {
      setStepError(
        submitErr?.message ||
          'Could not submit your application right now. Please check your connection and try again.'
      );
      const formEl = document.getElementById('bna-enrollment-workbench');
      if (formEl) formEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleNewApplication() {
    setFormData(INITIAL_FORM);
    setPhotoDataUrl('');
    setDocPhotoDataUrl('');
    setSubmittedRecord(null);
    setCurrentStep(0);
    setStepError('');
    setMobileStepsOpen(false);
  }

  const activeStepMeta = STEPS[currentStep];
  const classCfg = getClassProgramConfig(formData.currentClass);
  const chosenProgramObj = classCfg.programs.find((p) => p.id === formData.program) || null;
  const availableSubjects = chosenProgramObj ? chosenProgramObj.subjects : [];

  return (
    <main className="bna-enr-page">
      {/* HERO SECTION */}
      <section className="bna-enr-hero">
        <div className="bna-enr-container">
          <div className="bna-enr-hero-grid">
            <div className="bna-enr-hero-left">
              <div className="bna-enr-year-pill">
                <i className="fa-solid fa-graduation-cap" aria-hidden="true"></i>
                <span>Academic Year 2026–27</span>
              </div>

              <h1 className="bna-enr-hero-title">
                BNA <span>Enrollment Form</span>
              </h1>

              <p className="bna-enr-hero-desc">
                Begin your journey with Brilliance Nexus Academy. Submit accurate information so the
                academic team can review your application and issue a BNA ID after approval.
              </p>

              <div className="bna-enr-pillars-row">
                <div className="bna-enr-pillar-tile">
                  <div className="bna-enr-tile-icon" aria-hidden="true">
                    <i className="fa-solid fa-chalkboard-user"></i>
                  </div>
                  <div>
                    <strong>Expert Mentoring</strong>
                    <small>Structured academic guidance</small>
                  </div>
                </div>

                <div className="bna-enr-pillar-tile">
                  <div className="bna-enr-tile-icon" aria-hidden="true">
                    <i className="fa-solid fa-book-open"></i>
                  </div>
                  <div>
                    <strong>Quality Education</strong>
                    <small>Concepts that build foundations</small>
                  </div>
                </div>

                <div className="bna-enr-pillar-tile">
                  <div className="bna-enr-tile-icon" aria-hidden="true">
                    <i className="fa-solid fa-arrow-trend-up"></i>
                  </div>
                  <div>
                    <strong>Bright Future</strong>
                    <small>Progress with accountability</small>
                  </div>
                </div>
              </div>
            </div>

            <aside className="bna-enr-review-card" aria-label="Application Review">
              <div className="bna-enr-review-badge" aria-hidden="true">
                <i className="fa-solid fa-file-signature"></i>
              </div>
              <h2>Application Review</h2>
              <p>
                Your submission is saved securely in the BNA enrollment system for review by the
                academic team.
              </p>
              <div className="bna-enr-pipeline">
                <span>Submit</span>
                <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
                <span>Review</span>
                <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
                <span>BNA ID</span>
              </div>
            </aside>
          </div>
        </div>
      </section>

      {/* DYNAMIC 9-STEP FORM WORKBENCH */}
      <section id="bna-enrollment-workbench" className="bna-enr-form-sec">
        <div className="bna-enr-container">
          {submittedRecord ? (
            <div className="bna-enr-success-card">
              <div className="bna-enr-success-top">
                <div>
                  <span className="bna-enr-step-tag">APPLICATION SUBMITTED</span>
                  <h2>Application Received for Review</h2>
                  <p>
                    Submitted on {submittedRecord.submittedAt} • Status:{' '}
                    <strong>Pending Academic Review</strong>
                    {submittedRecord.emailed && (
                      <>
                        {' '}
                        • Confirmation email sent to <strong>{submittedRecord.data.email}</strong>
                      </>
                    )}
                  </p>
                </div>
                <div className="bna-enr-app-id">{submittedRecord.applicationId}</div>
              </div>

              <div className="bna-enr-summary-grid">
                <div>
                  <strong>Student Name:</strong> {submittedRecord.data.fullName}
                </div>
                <div>
                  <strong>Father / Guardian:</strong> {submittedRecord.data.fatherGuardianName}
                </div>
                <div>
                  <strong>Class &amp; Board:</strong> {submittedRecord.data.currentClass} (
                  {submittedRecord.data.board})
                </div>
                <div>
                  <strong>Program:</strong>{' '}
                  {(submittedRecord.data.program || '—').replace(/-/g, ' ').toUpperCase()}
                </div>
                <div>
                  <strong>Selected Subjects:</strong>{' '}
                  {submittedRecord.data.selectedSubjects?.length > 0
                    ? submittedRecord.data.selectedSubjects.join(', ')
                    : submittedRecord.data.currentClass === 'MDCAT'
                      ? 'N/A (MDCAT Track Only)'
                      : '—'}
                </div>
                <div>
                  <strong>Phone &amp; Email:</strong> {submittedRecord.data.studentPhone} •{' '}
                  {submittedRecord.data.email}
                </div>
                <div>
                  <strong>City:</strong> {submittedRecord.data.addressCity}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="bna-enr-btn-next"
                  onClick={() => generateEnrollmentPdf(submittedRecord)}
                >
                  <i className="fa-solid fa-file-pdf" aria-hidden="true"></i> Download Enrollment PDF
                </button>

                <button
                  type="button"
                  className="bna-enr-btn-submit"
                  onClick={handleNewApplication}
                >
                  <i className="fa-solid fa-plus" aria-hidden="true"></i> Start Another Application
                </button>
              </div>
            </div>
          ) : (
            <div className="bna-enr-sheet">
              {/* Mobile-Only Compact Wizard Header (Hidden on Desktop) */}
              <div className="bna-enr-mobile-stepper" aria-label="Mobile application progress">
                <div className="bna-enr-ms-top">
                  <div className="bna-enr-ms-title-wrap">
                    <span className="bna-enr-ms-badge">{activeStepMeta.num}</span>
                    <div className="bna-enr-ms-copy">
                      <small>STEP {activeStepMeta.num} OF 09</small>
                      <strong>{activeStepMeta.title}</strong>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`bna-enr-ms-toggle ${mobileStepsOpen ? 'is-open' : ''}`}
                    aria-expanded={mobileStepsOpen}
                    aria-controls="bna-enr-ms-drawer"
                    onClick={() => setMobileStepsOpen((prev) => !prev)}
                  >
                    <span>Steps</span>
                    <i className="fa-solid fa-chevron-down" aria-hidden="true"></i>
                  </button>
                </div>

                <div className="bna-enr-ms-progress-track" aria-hidden="true">
                  <span
                    className="bna-enr-ms-progress-fill"
                    style={{ width: `${Math.round(((currentStep + 1) / STEPS.length) * 100)}%` }}
                  />
                </div>

                <div className="bna-enr-ms-chips" role="tablist" aria-label="Jump to completed step">
                  {STEPS.map((st, idx) => {
                    const isCurrent = idx === currentStep;
                    const isDone = idx < currentStep;
                    const isLocked = idx > currentStep;
                    return (
                      <button
                        key={st.num}
                        type="button"
                        role="tab"
                        aria-selected={isCurrent}
                        disabled={isLocked}
                        className={`bna-enr-ms-chip ${isCurrent ? 'is-current' : ''} ${
                          isDone ? 'is-done' : ''
                        }`}
                        onClick={() => {
                          if (!isLocked) {
                            setStepError('');
                            setCurrentStep(idx);
                            setMobileStepsOpen(false);
                          }
                        }}
                        aria-label={`Step ${st.num}: ${st.title}`}
                      >
                        {isDone ? <i className="fa-solid fa-check" aria-hidden="true"></i> : st.num}
                      </button>
                    );
                  })}
                </div>

                {mobileStepsOpen && (
                  <ol id="bna-enr-ms-drawer" className="bna-enr-ms-drawer">
                    {STEPS.map((st, idx) => {
                      const isCurrent = idx === currentStep;
                      const isDone = idx < currentStep;
                      const isLocked = idx > currentStep;
                      return (
                        <li key={st.num}>
                          <button
                            type="button"
                            disabled={isLocked}
                            className={`bna-enr-ms-row ${isCurrent ? 'is-current' : ''} ${
                              isDone ? 'is-done' : ''
                            }`}
                            onClick={() => {
                              if (!isLocked) {
                                setStepError('');
                                setCurrentStep(idx);
                                setMobileStepsOpen(false);
                              }
                            }}
                          >
                            <span className="bna-enr-ms-row-num">
                              {isDone ? <i className="fa-solid fa-check" aria-hidden="true"></i> : st.num}
                            </span>
                            <span className="bna-enr-ms-row-title">{st.title}</span>
                            {isCurrent && <small className="bna-enr-ms-row-tag">Current</small>}
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>

              {/* Left 01-09 Stepper Sidebar (Desktop) */}
              <aside className="bna-enr-sidebar" aria-label="9-Step Application Progress">
                <div className="bna-enr-sidebar-head">
                  <span>APPLICATION STEPS</span>
                  <small>
                    Step {activeStepMeta.num} of 09
                  </small>
                </div>

                <ol className="bna-enr-step-list">
                  {STEPS.map((st, idx) => {
                    const isCurrent = idx === currentStep;
                    const isDone = idx < currentStep;
                    return (
                      <li key={st.num}>
                        <button
                          type="button"
                          className={`bna-enr-step-btn ${isCurrent ? 'is-current' : ''} ${
                            isDone ? 'is-done' : ''
                          }`}
                          onClick={() => {
                            if (idx <= currentStep) {
                              setStepError('');
                              setCurrentStep(idx);
                            }
                          }}
                        >
                          <span className="bna-enr-step-circle">
                            {isDone ? '✓' : st.num}
                          </span>
                          <span className="bna-enr-step-text">
                            <small>STEP {st.num}</small>
                            <strong>{st.title}</strong>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>

                <div className="bna-enr-help-box">
                  <div className="bna-enr-help-title">
                    <i className="fa-solid fa-headset" aria-hidden="true"></i>
                    <div>
                      <strong>NEED HELP?</strong>
                      <small>We&apos;re here for you!</small>
                    </div>
                  </div>
                  <div className="bna-enr-help-contact">
                    <span>
                      <i className="fa-solid fa-phone" aria-hidden="true"></i> 0316-2527814
                    </span>
                    <span>
                      <i className="fa-regular fa-envelope" aria-hidden="true"></i>{' '}
                      info@bnaacademy.com
                    </span>
                  </div>
                </div>
              </aside>

              {/* Right Active Step Panel */}
              <form className="bna-enr-main-panel" onSubmit={handleSubmit}>
                <div className="bna-enr-panel-banner">
                  <span className="bna-enr-num-pill">{activeStepMeta.num}</span>
                  <h2>{activeStepMeta.title.toUpperCase()}</h2>
                </div>

                {stepError && (
                  <div className="bna-enr-error" role="alert">
                    <i className="fa-solid fa-circle-exclamation" aria-hidden="true"></i>
                    <span>{stepError}</span>
                  </div>
                )}

                {/* STEP 01: STUDENT INFORMATION */}
                {currentStep === 0 && (
                  <div className="bna-enr-panel-body">
                    <div className="bna-enr-grid-3">
                      <div className="bna-enr-field">
                        <label htmlFor="enr-fullname">Full Name of Student *</label>
                        <input
                          id="enr-fullname"
                          type="text"
                          value={formData.fullName}
                          onChange={(e) => updateField('fullName', e.target.value)}
                          placeholder="Enter full name"
                        />
                      </div>

                      <div className="bna-enr-field">
                        <label htmlFor="enr-father">Father / Guardian Name *</label>
                        <input
                          id="enr-father"
                          type="text"
                          value={formData.fatherGuardianName}
                          onChange={(e) => updateField('fatherGuardianName', e.target.value)}
                          placeholder="Enter name"
                        />
                      </div>

                      <div className="bna-enr-field">
                        <label htmlFor="enr-dob">Date of Birth *</label>
                        <input
                          id="enr-dob"
                          type="date"
                          value={formData.dob}
                          onChange={(e) => updateField('dob', e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="bna-enr-grid-2 mt-1">
                      <div className="bna-enr-field">
                        <label>Gender</label>
                        <div className="bna-enr-inline-options">
                          {['Male', 'Female', 'Prefer not to say'].map((g) => (
                            <label key={g} className="bna-enr-radio-label">
                              <input
                                type="radio"
                                name="gender"
                                checked={formData.gender === g}
                                onChange={() => updateField('gender', g)}
                              />
                              <span>{g}</span>
                            </label>
                          ))}
                        </div>
                      </div>

                      <div className="bna-enr-field">
                        <label>Student Photo (Recommended)</label>
                        {photoDataUrl ? (
                          <div className="bna-enr-photo-preview-card">
                            <img src={photoDataUrl} alt="Student portrait preview" />
                            <div className="bna-enr-photo-preview-meta">
                              <strong>{formData.photoName || 'Photo attached'}</strong>
                              <small>Saved securely for Admin review &amp; slip</small>
                              <div className="bna-enr-photo-preview-actions">
                                <label className="bna-enr-photo-action-btn">
                                  Change
                                  <input
                                    type="file"
                                    accept=".jpg,.jpeg,.png,.webp"
                                    hidden
                                    onChange={(e) => handleFileChange('photoName', e)}
                                  />
                                </label>
                                <button
                                  type="button"
                                  className="bna-enr-photo-action-btn is-danger"
                                  onClick={() => clearPhotoField('photoName')}
                                >
                                  Remove
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <label className="bna-enr-upload-box is-compact">
                            <i className="fa-solid fa-camera" aria-hidden="true"></i>
                            <span>
                              {formData.photoName ? formData.photoName : 'Click to upload JPG / PNG / WebP'}
                            </span>
                            <input
                              type="file"
                              accept=".jpg,.jpeg,.png,.webp"
                              hidden
                              onChange={(e) => handleFileChange('photoName', e)}
                            />
                          </label>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 02: ACADEMIC INFORMATION */}
                {currentStep === 1 && (
                  <div className="bna-enr-panel-body">
                    <div className="bna-enr-grid-3">
                      <div className="bna-enr-field">
                        <label htmlFor="enr-class">Current Class *</label>
                        <select
                          id="enr-class"
                          value={formData.currentClass}
                          onChange={(e) => handleClassChange(e.target.value)}
                        >
                          <option value="">Select Class</option>
                          <option value="SSC I (Grade 9)">SSC I (Grade 9)</option>
                          <option value="SSC II (Grade 10)">SSC II (Grade 10)</option>
                          <option value="HSSC I (Grade 11)">HSSC I (Grade 11)</option>
                          <option value="HSSC II (Grade 12)">HSSC II (Grade 12)</option>
                          <option value="ECAT">ECAT</option>
                          <option value="MDCAT">MDCAT</option>
                        </select>
                      </div>

                      <div className="bna-enr-field">
                        <label htmlFor="enr-school">School / College *</label>
                        <input
                          id="enr-school"
                          type="text"
                          value={formData.schoolCollege}
                          onChange={(e) => updateField('schoolCollege', e.target.value)}
                          placeholder="Enter institution name"
                        />
                      </div>

                      <div className="bna-enr-field">
                        <label htmlFor="enr-board">Board *</label>
                        <select
                          id="enr-board"
                          value={formData.board}
                          onChange={(e) => updateField('board', e.target.value)}
                        >
                          <option value="">Select Board</option>
                          <option value="AKU-EB">AKU-EB</option>
                          <option value="Karachi Board (BIEK / BSEK)">
                            Karachi Board (BIEK / BSEK)
                          </option>
                          <option value="Federal Board (FBISE)">Federal Board (FBISE)</option>
                          <option value="Cambridge / Other">Cambridge / Other</option>
                        </select>
                      </div>
                    </div>

                    <div className="bna-enr-results-table-wrap">
                      <label>Previous Academic Results</label>
                      <table className="bna-enr-results-table">
                        <thead>
                          <tr>
                            <th>Examination</th>
                            <th>Percentage / GPA</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <td>SSC / Grade</td>
                            <td>
                              <input
                                type="text"
                                value={formData.sscResult}
                                onChange={(e) => updateField('sscResult', e.target.value)}
                                placeholder="Enter Percentage / GPA"
                              />
                            </td>
                          </tr>
                          <tr>
                            <td>HSSC / Grade</td>
                            <td>
                              <input
                                type="text"
                                value={formData.hsscResult}
                                onChange={(e) => updateField('hsscResult', e.target.value)}
                                placeholder="Enter Percentage / GPA"
                              />
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* STEP 03: PROGRAM / COURSE SELECTION */}
                {currentStep === 2 && (
                  <div className="bna-enr-panel-body">
                    <div className="bna-enr-prog-header-row">
                      <label className="bna-enr-block-label">
                        Available Programs for{' '}
                        <strong>{formData.currentClass || 'Selected Class'}</strong> *
                      </label>
                    </div>

                    {classCfg.programs.length === 0 ? (
                      <div className="bna-enr-info-banner">
                        <i className="fa-solid fa-circle-info" aria-hidden="true"></i>
                        <span>{classCfg.note}</span>
                      </div>
                    ) : (
                      <div className="bna-enr-programs-grid is-dynamic">
                        {classCfg.programs.map((prog) => {
                          const selected = formData.program === prog.id;
                          return (
                            <button
                              key={prog.id}
                              type="button"
                              className={`bna-enr-prog-card ${selected ? 'is-selected' : ''}`}
                              onClick={() => handleProgramSelect(prog.id)}
                            >
                              {selected && (
                                <span className="bna-enr-prog-check" aria-hidden="true">
                                  ✓
                                </span>
                              )}
                              <i className={prog.icon} aria-hidden="true"></i>
                              <strong>{prog.title}</strong>
                              <span>
                                {prog.lines.map((line, i) => (
                                  <span key={i} className="bna-enr-prog-line">
                                    {line}
                                  </span>
                                ))}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {formData.currentClass === 'MDCAT' && (
                      <div className="bna-enr-info-banner mt-1">
                        <i className="fa-solid fa-stethoscope" aria-hidden="true"></i>
                        <span>{classCfg.note}</span>
                      </div>
                    )}

                    {classCfg.showSubjects &&
                      chosenProgramObj &&
                      availableSubjects.length > 0 && (
                        <div className="bna-enr-subjects-box mt-1">
                          <div className="bna-enr-subjects-head">
                            <label className="bna-enr-block-label">
                              Select Subjects for {chosenProgramObj.title} *
                            </label>
                            <button
                              type="button"
                              className="bna-enr-select-all-btn"
                              onClick={() =>
                                updateField(
                                  'selectedSubjects',
                                  formData.selectedSubjects.length === availableSubjects.length
                                    ? []
                                    : [...availableSubjects]
                                )
                              }
                            >
                              {formData.selectedSubjects.length === availableSubjects.length
                                ? 'Clear All'
                                : 'Select All'}
                            </button>
                          </div>

                          <div className="bna-enr-goals-grid">
                            {availableSubjects.map((subj, idx) => {
                              const checked = formData.selectedSubjects.includes(subj);
                              return (
                                <label
                                  key={subj}
                                  className={`bna-enr-check-card ${checked ? 'is-checked' : ''}`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleSubject(subj)}
                                  />
                                  <span>
                                    {idx + 1}. {subj}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}

                    <div className="mt-1">
                      <div className="bna-enr-field">
                        <label htmlFor="enr-heard">How did you hear about BNA?</label>
                        <select
                          id="enr-heard"
                          value={formData.heardAbout}
                          onChange={(e) => updateField('heardAbout', e.target.value)}
                        >
                          <option value="">Select an option</option>
                          <option value="YouTube">YouTube</option>
                          <option value="Instagram / TikTok">Instagram / TikTok</option>
                          <option value="Friend / Classmate">Friend / Classmate</option>
                          <option value="School / Teacher">School / Teacher</option>
                          <option value="WhatsApp">WhatsApp</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 04: CONTACT INFORMATION */}
                {currentStep === 3 && (
                  <div className="bna-enr-panel-body">
                    <div className="bna-enr-grid-2">
                      <div className="bna-enr-field">
                        <label htmlFor="enr-st-phone">Student&apos;s Phone Number *</label>
                        <input
                          id="enr-st-phone"
                          type="tel"
                          value={formData.studentPhone}
                          onChange={(e) => updateField('studentPhone', e.target.value)}
                          placeholder="03XX XXXXXXX"
                        />
                      </div>

                      <div className="bna-enr-field">
                        <label htmlFor="enr-pa-phone">Parent / Guardian Phone</label>
                        <input
                          id="enr-pa-phone"
                          type="tel"
                          value={formData.parentPhone}
                          onChange={(e) => updateField('parentPhone', e.target.value)}
                          placeholder="03XX XXXXXXX"
                        />
                      </div>

                      <div className="bna-enr-field">
                        <label htmlFor="enr-email">Email Address *</label>
                        <input
                          id="enr-email"
                          type="email"
                          value={formData.email}
                          onChange={(e) => updateField('email', e.target.value)}
                          placeholder="example@email.com"
                        />
                      </div>

                      <div className="bna-enr-field">
                        <label htmlFor="enr-city">City</label>
                        <select
                          id="enr-city"
                          value={formData.contactCity}
                          onChange={(e) => updateField('contactCity', e.target.value)}
                        >
                          <option value="">Select City</option>
                          <option value="Karachi">Karachi</option>
                          <option value="Lahore">Lahore</option>
                          <option value="Islamabad / Rawalpindi">Islamabad / Rawalpindi</option>
                          <option value="Other City">Other City</option>
                        </select>
                      </div>
                    </div>

                    <div className="bna-enr-field mt-1">
                      <label>Preferred Contact Method</label>
                      <div className="bna-enr-inline-options">
                        {['WhatsApp', 'Phone Call', 'Email'].map((method) => (
                          <label key={method} className="bna-enr-radio-label">
                            <input
                              type="radio"
                              name="preferredContact"
                              checked={formData.preferredContact === method}
                              onChange={() => updateField('preferredContact', method)}
                            />
                            <span>{method}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 05: ADDRESS */}
                {currentStep === 4 && (
                  <div className="bna-enr-panel-body">
                    <div className="bna-enr-field">
                      <label htmlFor="enr-address">Residential Address *</label>
                      <textarea
                        id="enr-address"
                        rows="3"
                        value={formData.residentialAddress}
                        onChange={(e) => updateField('residentialAddress', e.target.value)}
                        placeholder="Enter full address"
                      />
                    </div>

                    <div className="bna-enr-grid-2 mt-1">
                      <div className="bna-enr-field">
                        <label htmlFor="enr-area">Area / Town</label>
                        <input
                          id="enr-area"
                          type="text"
                          value={formData.areaTown}
                          onChange={(e) => updateField('areaTown', e.target.value)}
                          placeholder="Enter area"
                        />
                      </div>

                      <div className="bna-enr-field">
                        <label htmlFor="enr-addr-city">City *</label>
                        <input
                          id="enr-addr-city"
                          type="text"
                          value={formData.addressCity}
                          onChange={(e) => updateField('addressCity', e.target.value)}
                          placeholder="Enter city"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 06: PARENT / GUARDIAN INFORMATION */}
                {currentStep === 5 && (
                  <div className="bna-enr-panel-body">
                    <div className="bna-enr-grid-2">
                      <div className="bna-enr-field">
                        <label htmlFor="enr-g-name">Guardian Name *</label>
                        <input
                          id="enr-g-name"
                          type="text"
                          value={formData.guardianName}
                          onChange={(e) => updateField('guardianName', e.target.value)}
                          placeholder="Enter full name"
                        />
                      </div>

                      <div className="bna-enr-field">
                        <label htmlFor="enr-g-rel">Relationship</label>
                        <select
                          id="enr-g-rel"
                          value={formData.guardianRelationship}
                          onChange={(e) => updateField('guardianRelationship', e.target.value)}
                        >
                          <option value="">Select Relationship</option>
                          <option value="Father">Father</option>
                          <option value="Mother">Mother</option>
                          <option value="Guardian">Guardian</option>
                        </select>
                      </div>

                      <div className="bna-enr-field">
                        <label htmlFor="enr-g-occ">Occupation</label>
                        <input
                          id="enr-g-occ"
                          type="text"
                          value={formData.guardianOccupation}
                          onChange={(e) => updateField('guardianOccupation', e.target.value)}
                          placeholder="Enter occupation"
                        />
                      </div>

                      <div className="bna-enr-field">
                        <label htmlFor="enr-g-phone">Contact Number *</label>
                        <input
                          id="enr-g-phone"
                          type="tel"
                          value={formData.guardianContact}
                          onChange={(e) => updateField('guardianContact', e.target.value)}
                          placeholder="03XX XXXXXXX"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 07: LEARNING PREFERENCES */}
                {currentStep === 6 && (
                  <div className="bna-enr-panel-body">
                    <label className="bna-enr-block-label">
                      What do you want to achieve at BNA? (Select all that apply)
                    </label>
                    <div className="bna-enr-goals-grid">
                      {LEARNING_GOALS.map((goal) => {
                        const checked = formData.goals.includes(goal);
                        return (
                          <label key={goal} className="bna-enr-check-card">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleGoal(goal)}
                            />
                            <span>{goal}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* STEP 08: DOCUMENTS (IF REQUIRED) */}
                {currentStep === 7 && (
                  <div className="bna-enr-panel-body">
                    <div className="bna-enr-grid-3">
                      {[
                        { label: 'Academic Result', field: 'docResultName', icon: 'fa-file-lines', accept: '.jpg,.jpeg,.png,.pdf' },
                        { label: 'Student Photograph', field: 'docPhotoName', icon: 'fa-id-badge', accept: '.jpg,.jpeg,.png,.webp' },
                        { label: 'CNIC / B-Form', field: 'docIdName', icon: 'fa-address-card', accept: '.jpg,.jpeg,.png,.pdf' },
                      ].map((doc) => {
                        const isDocPhoto = doc.field === 'docPhotoName';
                        const activePreview = isDocPhoto ? docPhotoDataUrl || photoDataUrl : '';
                        return (
                          <div key={doc.field} className="bna-enr-field">
                            <label>{doc.label}</label>
                            {isDocPhoto && activePreview ? (
                              <div className="bna-enr-photo-preview-card is-stacked">
                                <img src={activePreview} alt="Student photograph preview" />
                                <strong>{formData.docPhotoName || formData.photoName || 'Photo attached'}</strong>
                                <div className="bna-enr-photo-preview-actions">
                                  <label className="bna-enr-photo-action-btn">
                                    Replace
                                    <input
                                      type="file"
                                      accept={doc.accept}
                                      hidden
                                      onChange={(e) => handleFileChange(doc.field, e)}
                                    />
                                  </label>
                                  {docPhotoDataUrl && (
                                    <button
                                      type="button"
                                      className="bna-enr-photo-action-btn is-danger"
                                      onClick={() => clearPhotoField(doc.field)}
                                    >
                                      Remove
                                    </button>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <label className="bna-enr-upload-box">
                                <i className={`fa-regular ${doc.icon}`} aria-hidden="true"></i>
                                <strong>{formData[doc.field] || 'Upload File'}</strong>
                                <small>{isDocPhoto ? 'JPG / PNG / WebP' : 'JPG / PNG / PDF'}</small>
                                <input
                                  type="file"
                                  accept={doc.accept}
                                  hidden
                                  onChange={(e) => handleFileChange(doc.field, e)}
                                />
                              </label>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* STEP 09: DECLARATION & SUBMIT */}
                {currentStep === 8 && (
                  <div className="bna-enr-panel-body">
                    <label className="bna-enr-declaration-box">
                      <input
                        type="checkbox"
                        checked={formData.declared}
                        onChange={(e) => updateField('declared', e.target.checked)}
                      />
                      <span>
                        I confirm that the information provided in this application is accurate to the
                        best of my knowledge.
                      </span>
                    </label>

                    <div className="bna-enr-review-snapshot">
                      <strong>Application Summary</strong>
                      <p>
                        <span>
                          <b>Student:</b> {formData.fullName || '—'}
                        </span>
                        <span>
                          <b>Class:</b> {formData.currentClass || '—'}
                        </span>
                        <span>
                          <b>Program:</b> {(formData.program || '—').replace(/-/g, ' ').toUpperCase()}
                        </span>
                        <span>
                          <b>Subjects:</b>{' '}
                          {formData.selectedSubjects.length > 0
                            ? formData.selectedSubjects.join(', ')
                            : formData.currentClass === 'MDCAT'
                              ? 'N/A (MDCAT)'
                              : '—'}
                        </span>
                        <span>
                          <b>Contact:</b> {formData.studentPhone || '—'}
                        </span>
                      </p>
                    </div>
                  </div>
                )}

                {/* DYNAMIC STEP NAVIGATION FOOTER */}
                <div className="bna-enr-nav-bar">
                  {currentStep > 0 ? (
                    <button
                      type="button"
                      className="bna-enr-btn-back"
                      onClick={handlePrevStep}
                    >
                      <i className="fa-solid fa-arrow-left" aria-hidden="true"></i>
                      <span className="bna-enr-desktop-txt"> Previous Step</span>
                      <span className="bna-enr-mobile-txt"> Back</span>
                    </button>
                  ) : (
                    <span className="bna-enr-nav-spacer"></span>
                  )}

                  {currentStep < STEPS.length - 1 ? (
                    <button
                      type="button"
                      className="bna-enr-btn-next"
                      onClick={handleNextStep}
                    >
                      <span className="bna-enr-desktop-txt">
                        Save &amp; Continue to Step {STEPS[currentStep + 1].num}
                      </span>
                      <span className="bna-enr-mobile-txt">
                        Continue ({STEPS[currentStep + 1].num}/09)
                      </span>{' '}
                      <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
                    </button>
                  ) : (
                    <button type="submit" className="bna-enr-btn-submit" disabled={isSubmitting}>
                      <i
                        className={isSubmitting ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-paper-plane'}
                        aria-hidden="true"
                      ></i>{' '}
                      {isSubmitting ? 'SUBMITTING...' : 'SUBMIT APPLICATION'}
                    </button>
                  )}
                </div>
              </form>

              {/* Mobile-Only Compact Help Bar (Hidden on Desktop) */}
              <div className="bna-enr-mobile-help">
                <div className="bna-enr-mobile-help-head">
                  <span className="bna-enr-mobile-help-icon" aria-hidden="true">
                    <i className="fa-solid fa-headset"></i>
                  </span>
                  <div>
                    <strong>Need help with your application?</strong>
                    <small>Reach the BNA admissions desk anytime.</small>
                  </div>
                </div>
                <div className="bna-enr-mobile-help-links">
                  <a href="tel:03162527814">
                    <i className="fa-solid fa-phone" aria-hidden="true"></i>
                    <span>0316-2527814</span>
                  </a>
                  <a href="mailto:info@bnaacademy.com">
                    <i className="fa-regular fa-envelope" aria-hidden="true"></i>
                    <span>info@bnaacademy.com</span>
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}