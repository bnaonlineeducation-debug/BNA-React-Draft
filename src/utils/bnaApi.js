import { getActiveSession } from './authSession';
import { INITIAL_PAST_PAPERS } from '../data/pastPapersData';
import { INITIAL_RESOURCES } from '../data/resourcesData';
import { INITIAL_BLUEPRINTS } from '../data/blueprintsData';
import { INITIAL_BLOG_POSTS } from '../data/blogData';
import { deleteDbFile, notifyCatalogUpdated, saveDbFile } from './bnaCatalogStore';

async function saveLocalAttachmentDataUrl(key, dataUrl, fallbackName = 'attachment') {
  if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) return '';
  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const file = new File([blob], fallbackName, { type: blob.type || 'image/jpeg' });
    await saveDbFile(key, file);
    return `idb:${key}`;
  } catch {
    return '';
  }
}

export const BLOG_EVENT = 'bna:blog-updated';
export const SETTINGS_EVENT = 'bna:settings-updated';

export function notifyBlogUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(BLOG_EVENT));
  }
}

export function notifySettingsUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SETTINGS_EVENT));
  }
}

export const DEFAULT_SITE_SETTINGS = {
  site_name: 'Brilliance Nexus Academy',
  site_tagline: 'Structured AKUEB Past Papers, Notes & Live Academic Coaching',
  site_domain: 'https://brilliancenexus.academy',
  contact_email: 'info@bnaacademy.com',
  whatsapp_number: '0300-0000000',
  delivery_fee_pkr: 250,
  free_delivery_threshold_pkr: 3000,
  announcement_banner: '',
  google_site_verification: '',
  ai_assistant_enabled: true,
  ai_welcome_message:
    'Hi, I am **BNA AI**. Ask me anything about AKUEB (AKU-EB) concepts, past papers, formulas, courses, or Brilliance Nexus Academy.',
  ai_system_guidance:
    'Always align academic answers with official AKU-EB Student Learning Outcomes (SLOs) and separate Paper I (MCQs) from Paper II (CRQs/ERQs) when helpful.',
};

export const DEFAULT_SEO_ROUTES = [
  {
    route_path: '/',
    page_label: 'Home Page',
    meta_title: 'Brilliance Nexus Academy — AKUEB Past Papers & Resources',
    meta_description:
      'Prepare smarter with free AKUEB (AKU-EB) past papers for SSC I (Grade 9), SSC II, HSSC I & HSSC II, topical blueprints, revision notes, and expert coaching.',
    focus_keywords:
      'AKUEB, AKU-EB, AKUEB Past Papers, SSC I Past Papers, Grade 9 Past Papers AKUEB, AKUEB Notes, AKUEB Blueprints, Brilliance Nexus Academy',
    robots_directive: 'index, follow',
    og_image_url: '/assets/optimized/hero.webp',
    sitemap_priority: '1.0',
    sitemap_changefreq: 'weekly',
  },
  {
    route_path: '/past-papers',
    page_label: 'Past Papers & Model Papers',
    meta_title: 'AKUEB Past Papers & Model Papers (SSC I to HSSC II) | BNA',
    meta_description:
      'Free AKUEB (AKU-EB) yearly past papers and model papers for SSC I (Grade 9), SSC II (Grade 10), HSSC I & HSSC II. Filter by subject, year, Paper I MCQs, Paper II CRQs/ERQs, and English audio.',
    focus_keywords:
      'AKUEB Past Papers, AKUEB Model Papers, SSC I Past Papers, Grade 9 Past Papers AKUEB, SSC I Model Papers AKUEB, SSC II Past Papers AKUEB, HSSC I Past Papers, HSSC II Past Papers, AKUEB MCQs',
    robots_directive: 'index, follow',
    og_image_url: '/assets/optimized/topical.webp',
    sitemap_priority: '1.0',
    sitemap_changefreq: 'daily',
  },
  {
    route_path: '/past-papers/class-9',
    page_label: 'Past Papers — Class 9 (SSC-I)',
    meta_title: 'AKUEB Class 9 Past Papers (SSC-I) | BNA',
    meta_description:
      'Free Class 9 (SSC-I) AKUEB yearly past papers organized by subject, year, Paper I (MCQs), Paper II (CRQs/ERQs), and English listening audio.',
    focus_keywords: 'AKUEB Past Papers, Class 9 Past Papers AKUEB, SSC-I Past Papers AKUEB',
    robots_directive: 'index, follow',
    og_image_url: '/assets/optimized/topical.webp',
    sitemap_priority: '0.95',
    sitemap_changefreq: 'weekly',
  },
  {
    route_path: '/past-papers/class-10',
    page_label: 'Past Papers — Class 10 (SSC-II)',
    meta_title: 'AKUEB Class 10 Past Papers (SSC-II) | BNA',
    meta_description:
      'Free Class 10 (SSC-II) AKUEB yearly past papers organized by subject, year, Paper I (MCQs), Paper II (CRQs/ERQs), and English listening audio.',
    focus_keywords: 'AKUEB Past Papers, Class 10 Past Papers AKUEB, SSC-II Past Papers AKUEB',
    robots_directive: 'index, follow',
    og_image_url: '/assets/optimized/topical.webp',
    sitemap_priority: '0.95',
    sitemap_changefreq: 'weekly',
  },
  {
    route_path: '/past-papers/class-11',
    page_label: 'Past Papers — Class 11 (HSSC-I)',
    meta_title: 'AKUEB Class 11 Past Papers (HSSC-I) | BNA',
    meta_description:
      'Free Class 11 (HSSC-I) AKUEB yearly past papers organized by subject, year, Paper I (MCQs), Paper II (CRQs/ERQs), and English listening audio.',
    focus_keywords: 'AKUEB Past Papers, Class 11 Past Papers AKUEB, HSSC-I Past Papers AKUEB',
    robots_directive: 'index, follow',
    og_image_url: '/assets/optimized/topical.webp',
    sitemap_priority: '0.95',
    sitemap_changefreq: 'weekly',
  },
  {
    route_path: '/past-papers/class-12',
    page_label: 'Past Papers — Class 12 (HSSC-II)',
    meta_title: 'AKUEB Class 12 Past Papers (HSSC-II) | BNA',
    meta_description:
      'Free Class 12 (HSSC-II) AKUEB yearly past papers organized by subject, year, Paper I (MCQs), Paper II (CRQs/ERQs), and English listening audio.',
    focus_keywords: 'AKUEB Past Papers, Class 12 Past Papers AKUEB, HSSC-II Past Papers AKUEB',
    robots_directive: 'index, follow',
    og_image_url: '/assets/optimized/topical.webp',
    sitemap_priority: '0.95',
    sitemap_changefreq: 'weekly',
  },
  {
    route_path: '/model-papers/class-9',
    page_label: 'Model Papers — Class 9 (SSC-I)',
    meta_title: 'AKUEB Class 9 Model Papers (SSC-I) | BNA',
    meta_description:
      'Free Class 9 (SSC-I) AKUEB official-pattern model papers organized by subject, year, Paper I (MCQs), Paper II (CRQs/ERQs), and English listening audio.',
    focus_keywords: 'AKUEB Model Papers, Class 9 Model Papers AKUEB, SSC-I Model Papers AKUEB',
    robots_directive: 'index, follow',
    og_image_url: '/assets/optimized/topical.webp',
    sitemap_priority: '0.9',
    sitemap_changefreq: 'weekly',
  },
  {
    route_path: '/model-papers/class-10',
    page_label: 'Model Papers — Class 10 (SSC-II)',
    meta_title: 'AKUEB Class 10 Model Papers (SSC-II) | BNA',
    meta_description:
      'Free Class 10 (SSC-II) AKUEB official-pattern model papers organized by subject, year, Paper I (MCQs), Paper II (CRQs/ERQs), and English listening audio.',
    focus_keywords: 'AKUEB Model Papers, Class 10 Model Papers AKUEB, SSC-II Model Papers AKUEB',
    robots_directive: 'index, follow',
    og_image_url: '/assets/optimized/topical.webp',
    sitemap_priority: '0.9',
    sitemap_changefreq: 'weekly',
  },
  {
    route_path: '/model-papers/class-11',
    page_label: 'Model Papers — Class 11 (HSSC-I)',
    meta_title: 'AKUEB Class 11 Model Papers (HSSC-I) | BNA',
    meta_description:
      'Free Class 11 (HSSC-I) AKUEB official-pattern model papers organized by subject, year, Paper I (MCQs), Paper II (CRQs/ERQs), and English listening audio.',
    focus_keywords: 'AKUEB Model Papers, Class 11 Model Papers AKUEB, HSSC-I Model Papers AKUEB',
    robots_directive: 'index, follow',
    og_image_url: '/assets/optimized/topical.webp',
    sitemap_priority: '0.9',
    sitemap_changefreq: 'weekly',
  },
  {
    route_path: '/model-papers/class-12',
    page_label: 'Model Papers — Class 12 (HSSC-II)',
    meta_title: 'AKUEB Class 12 Model Papers (HSSC-II) | BNA',
    meta_description:
      'Free Class 12 (HSSC-II) AKUEB official-pattern model papers organized by subject, year, Paper I (MCQs), Paper II (CRQs/ERQs), and English listening audio.',
    focus_keywords: 'AKUEB Model Papers, Class 12 Model Papers AKUEB, HSSC-II Model Papers AKUEB',
    robots_directive: 'index, follow',
    og_image_url: '/assets/optimized/topical.webp',
    sitemap_priority: '0.9',
    sitemap_changefreq: 'weekly',
  },
  {
    route_path: '/resources',
    page_label: 'Study Notes & Resources',
    meta_title: 'AKUEB Study Notes, Formula Sheets & Resources | BNA',
    meta_description:
      'Explore structured AKUEB study notes, formula sheets, topical worksheets, and exam revision packs for SSC I (Grade 9), SSC II, HSSC I, and HSSC II students.',
    focus_keywords:
      'AKUEB Notes, AKUEB Study Resources, AKUEB Formula Sheets, SSC I Notes AKUEB, Grade 9 AKUEB Notes, HSSC Study Guides',
    robots_directive: 'index, follow',
    og_image_url: '/assets/optimized/notes.webp',
    sitemap_priority: '0.9',
    sitemap_changefreq: 'weekly',
  },
  {
    route_path: '/blueprints',
    page_label: 'Exam Blueprints',
    meta_title: 'AKUEB Exam Blueprints & Topical Solved Past Papers | BNA',
    meta_description:
      'Master SLO-based exams with BNA AKUEB Exam Blueprints and topical solved past papers for SSC I (Grade 9), SSC II, HSSC I, and HSSC II across key subjects.',
    focus_keywords:
      'AKUEB Blueprints, AKUEB Topical Solved Past Papers, Grade 9 AKUEB Solved Papers, SSC I Blueprint, HSSC Exam Blueprint',
    robots_directive: 'index, follow',
    og_image_url: '/assets/optimized/blueprint.webp',
    sitemap_priority: '0.9',
    sitemap_changefreq: 'weekly',
  },
  {
    route_path: '/courses',
    page_label: 'Courses & Playlists',
    meta_title: 'AKUEB Online Courses & Subject Classes | BNA',
    meta_description:
      'Join structured AKUEB online courses and subject classes for SSC I (Grade 9), SSC II, HSSC I & HSSC II with live guidance, quizzes, and topical lectures.',
    focus_keywords: 'AKUEB Courses, AKUEB Online Classes, Grade 9 AKUEB Tuition, SSC I Online Classes, HSSC Coaching',
    robots_directive: 'index, follow',
    og_image_url: '/assets/optimized/courses.webp',
    sitemap_priority: '0.8',
    sitemap_changefreq: 'weekly',
  },
  {
    route_path: '/programs',
    page_label: 'Academic Programs',
    meta_title: 'AKUEB Academic Programs (SSC, HSSC, ECAT, MDCAT) | BNA',
    meta_description:
      'Compare Brilliance Nexus Academy academic programs for AKUEB SSC I/II, HSSC I/II Science & Pre-Engineering, plus ECAT and MDCAT test preparation.',
    focus_keywords: 'AKUEB Programs, SSC Science Group, HSSC Pre-Engineering, ECAT Preparation, MDCAT Preparation',
    robots_directive: 'index, follow',
    og_image_url: '/assets/optimized/certified.webp',
    sitemap_priority: '0.8',
    sitemap_changefreq: 'monthly',
  },
  {
    route_path: '/blog',
    page_label: 'Blog & Editorial',
    meta_title: 'AKUEB Blog, Exam Strategies & Study Guides | BNA',
    meta_description:
      'Read expert AKUEB exam strategies, Paper I MCQ & Paper II CRQ/ERQ guides, SSC I (Grade 9) prep tips, and academy updates from the BNA Editorial team.',
    focus_keywords: 'AKUEB Blog, AKUEB Exam Tips, Grade 9 Study Guide, AKUEB SLO Preparation, BNA Editorial',
    robots_directive: 'index, follow',
    og_image_url: '/assets/optimized/blueprint.webp',
    sitemap_priority: '0.9',
    sitemap_changefreq: 'weekly',
  },
  {
    route_path: '/about',
    page_label: 'About BNA',
    meta_title: 'About Brilliance Nexus Academy — AKUEB Specialists',
    meta_description:
      'Learn about Brilliance Nexus Academy’s mission, faculty, student achievers, and commitment to clear SLO-focused AKUEB exam preparation across Pakistan.',
    focus_keywords: 'About Brilliance Nexus Academy, BNA Faculty, AKUEB Academy Pakistan',
    robots_directive: 'index, follow',
    og_image_url: '/assets/optimized/director.webp',
    sitemap_priority: '0.7',
    sitemap_changefreq: 'monthly',
  },
  {
    route_path: '/enrollment',
    page_label: 'Student Enrollment',
    meta_title: 'Student Enrollment — Join Brilliance Nexus Academy',
    meta_description:
      'Apply for admission to Brilliance Nexus Academy’s AKUEB SSC I (Grade 9), SSC II, HSSC I, and HSSC II classes and receive your verified student portal ID.',
    focus_keywords: 'BNA Enrollment, AKUEB Academy Admission, Grade 9 Online Tuition Enrollment',
    robots_directive: 'index, follow',
    og_image_url: '/assets/optimized/hero.webp',
    sitemap_priority: '0.8',
    sitemap_changefreq: 'monthly',
  },
];

export function slugifyBlogTitle(input) {
  return String(input || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);
}

const LOCAL_DB_KEY = 'bna_portal_db_v3';
const LEGACY_DB_KEY = 'bna_portal_db_v2';

export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    if (!file) return resolve({ name: '', url: '' });
    const reader = new FileReader();
    reader.onload = () => resolve({ name: file.name, url: String(reader.result || '') });
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function buildSeedDb() {
  return {
    enrollments: [
      {
        id: 1,
        request_ref: 'ENR-202601',
        full_name: 'Areeba Fatima',
        email: 'areeba.student@gmail.com',
        whatsapp: '0300-1122334',
        grade: 'SSC II',
        program: 'AKU-EB Science Group',
        subjects: ['Mathematics', 'Physics'],
        status: 'pending',
        assigned_bna_id: null,
        assigned_class_code: null,
        emailed_at: null,
        created_at: '2026-12-18T09:15:00.000Z',
      },
      {
        id: 2,
        request_ref: 'ENR-202602',
        full_name: 'Muhammad Saad Khan',
        email: 'saad.khan@gmail.com',
        whatsapp: '0331-4455667',
        grade: 'HSSC I',
        program: 'AKU-EB Pre-Engineering',
        subjects: ['Mathematics'],
        status: 'pending',
        assigned_bna_id: null,
        assigned_class_code: null,
        emailed_at: null,
        created_at: '2026-12-20T14:20:00.000Z',
      },
      {
        id: 3,
        request_ref: 'ENR-202589',
        full_name: 'Zainab Raza',
        email: 'zainab.raza@gmail.com',
        whatsapp: '0321-7788990',
        grade: 'SSC II',
        program: 'AKU-EB Science Group',
        subjects: ['Mathematics'],
        status: 'approved',
        assigned_bna_id: 'BNA-26-1001',
        assigned_class_code: 'CLS-MATH-10A',
        emailed_at: '2026-10-01T11:00:00.000Z',
        created_at: '2026-09-28T16:40:00.000Z',
      },
    ],
    orders: [
      {
        id: 1,
        order_id: 'BNA-849201',
        student_name: 'Hamza Tariq',
        grade: 'SSC II',
        whatsapp: '0312-9988776',
        address: 'Gulshan-e-Iqbal Block 13-D, Karachi',
        payment_method: 'COD',
        items_json: [
          { title: 'Maths Blue Print (2027 Edition)', qty: 1, price: 1199, grade: 'SSC II', subject: 'Mathematics' },
        ],
        subtotal: 1199,
        delivery_fee: 250,
        total_amount: 1449,
        order_status: 'pending',
        created_at: '2026-12-21T10:30:00.000Z',
      },
      {
        id: 2,
        order_id: 'BNA-849154',
        student_name: 'Mariam Siddiqui',
        grade: 'HSSC I',
        whatsapp: '0301-5566112',
        address: 'PECHS Block 6, Karachi',
        payment_method: 'COD',
        items_json: [
          { title: 'Physics Formula Handbook', qty: 1, price: 850, grade: 'HSSC I', subject: 'Physics' },
          { title: 'Maths Blue Print (2027 Edition)', qty: 1, price: 1199, grade: 'HSSC I', subject: 'Mathematics' },
        ],
        subtotal: 2049,
        delivery_fee: 250,
        total_amount: 2299,
        order_status: 'dispatched',
        created_at: '2026-12-16T08:45:00.000Z',
      },
      {
        id: 3,
        order_id: 'BNA-848990',
        student_name: 'Zainab Raza',
        grade: 'SSC II',
        whatsapp: '0321-7788990',
        address: 'DHA Phase 5, Karachi',
        payment_method: 'Bank Transfer',
        items_json: [
          { title: 'AKU-EB Past Paper Pack', qty: 1, price: 1600, grade: 'SSC II', subject: 'Chemistry' },
        ],
        subtotal: 1600,
        delivery_fee: 0,
        total_amount: 1600,
        order_status: 'delivered',
        created_at: '2026-11-29T13:10:00.000Z',
      },
    ],
    users: [
      {
        id: 1,
        account_id: 'BNA-TCH-101',
        role: 'teacher',
        full_name: 'Sir Bilal Ahmed',
        email: 'bilal.maths@bnaacademy.com',
        password: 'Teacher@123',
        scope: 'Mathematics',
        status: 'active',
      },
      {
        id: 2,
        account_id: 'BNA-26-1001',
        role: 'student',
        full_name: 'Zainab Raza',
        email: 'zainab.raza@gmail.com',
        password: 'Student@123',
        scope: 'SSC II · Mathematics',
        status: 'active',
      },
      {
        id: 3,
        account_id: 'BNA-26-1002',
        role: 'student',
        full_name: 'Omar Farooq',
        email: 'omar.farooq@gmail.com',
        password: 'Student@123',
        scope: 'SSC II · Mathematics',
        status: 'active',
      },
      {
        id: 4,
        account_id: 'BNA-26-1003',
        role: 'student',
        full_name: 'Hira Nadeem',
        email: 'hira.nadeem@gmail.com',
        password: 'Student@123',
        scope: 'SSC II · Mathematics',
        status: 'active',
      },
    ],
    classes: [
      {
        id: 1,
        class_code: 'CLS-MATH-10A',
        title: 'Mathematics — SSC II (Batch A)',
        grade: 'SSC II',
        subject: 'Mathematics',
        teacher_account_id: 'BNA-TCH-101',
        schedule_text: 'Mon / Wed / Fri · 5:00 PM',
        room_note: 'AKU-EB Syllabus Track · Term II',
      },
      {
        id: 2,
        class_code: 'CLS-MATH-11B',
        title: 'Mathematics — HSSC I (Batch B)',
        grade: 'HSSC I',
        subject: 'Mathematics',
        teacher_account_id: 'BNA-TCH-101',
        schedule_text: 'Tue / Thu · 6:30 PM',
        room_note: 'Trigonometry & Calculus Track',
      },
    ],
    classStudents: [
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1001' },
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1002' },
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1003' },
      { class_code: 'CLS-MATH-11B', student_account_id: 'BNA-26-1002' },
    ],
    materials: [
      {
        id: 1,
        class_code: 'CLS-MATH-10A',
        subject: 'Mathematics',
        teacher_account_id: 'BNA-TCH-101',
        title: 'Quadratic Equations — SLO-Wise Solved Notes',
        description: 'Complete chapter notes with worked examples and examiner tips for SSC II.',
        resource_url: '/previews/chapter-15-slo-wise-solution.pdf',
        file_name: 'chapter-15-slo-wise-solution.pdf',
        material_type: 'PDF Notes',
        created_at: '2026-11-10T10:00:00.000Z',
      },
      {
        id: 2,
        class_code: 'CLS-MATH-10A',
        subject: 'Mathematics',
        teacher_account_id: 'BNA-TCH-101',
        title: 'Algebra & Matrices Formula Sheet',
        description: 'Condensed quick-revision formula sheet for midterm exam preparation.',
        resource_url: 'https://brilliancenexus.academy/blueprints',
        file_name: 'algebra-matrices-formulas.pdf',
        material_type: 'Formula Sheet',
        created_at: '2026-11-28T15:30:00.000Z',
      },
      {
        id: 3,
        class_code: 'CLS-MATH-10A',
        subject: 'Mathematics',
        teacher_account_id: 'BNA-TCH-101',
        title: 'Circle Geometry Past Paper Drill (2019–2025)',
        description: 'Topical AKU-EB structured questions with marking-scheme checkpoints.',
        resource_url: 'https://brilliancenexus.academy/past-papers',
        file_name: 'circle-geometry-drill.pdf',
        material_type: 'Past Paper',
        created_at: '2026-12-10T09:00:00.000Z',
      },
    ],
    assignments: [
      {
        id: 1,
        class_code: 'CLS-MATH-10A',
        subject: 'Mathematics',
        teacher_account_id: 'BNA-TCH-101',
        title: 'Assignment #1: Quadratic Formula & Discriminant',
        instructions: 'Solve Questions 1–8 from the attached worksheet showing full working steps.',
        due_date: '2026-11-24',
        max_marks: 25,
        attachment_url: '',
        attachment_name: '',
        created_at: '2026-11-14T08:00:00.000Z',
      },
      {
        id: 2,
        class_code: 'CLS-MATH-10A',
        subject: 'Mathematics',
        teacher_account_id: 'BNA-TCH-101',
        title: 'Assignment #2: Matrices & Determinants Drill',
        instructions: 'Complete inverse matrix proofs and submit a single clear PDF or photo.',
        due_date: '2026-12-28',
        max_marks: 30,
        attachment_url: '',
        attachment_name: '',
        created_at: '2026-12-16T11:30:00.000Z',
      },
    ],
    submissions: [
      {
        assignment_id: 1,
        student_account_id: 'BNA-26-1001',
        submission_note: 'Completed all 8 questions with discriminant verification.',
        file_name: 'zainab_quadratics_hw1.pdf',
        file_url: '',
        submitted_at: '2026-11-23T18:10:00.000Z',
        returned_marks: 23,
        max_marks: 25,
        teacher_feedback: 'Clear step-by-step working. Minor sign slip on Q7(b).',
        returned_at: '2026-11-26T12:00:00.000Z',
      },
      {
        assignment_id: 1,
        student_account_id: 'BNA-26-1002',
        submission_note: 'Uploaded full solution sheet.',
        file_name: 'omar_hw1.pdf',
        file_url: '',
        submitted_at: '2026-11-24T14:40:00.000Z',
        returned_marks: 20,
        max_marks: 25,
        teacher_feedback: 'Good effort. Review complex roots simplification.',
        returned_at: '2026-11-26T12:15:00.000Z',
      },
    ],
    attendance: [
      // Zainab Raza
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1001', session_date: '2026-10-05', status: 'present' },
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1001', session_date: '2026-10-12', status: 'present' },
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1001', session_date: '2026-10-19', status: 'late' },
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1001', session_date: '2026-11-02', status: 'present' },
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1001', session_date: '2026-11-09', status: 'absent' },
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1001', session_date: '2026-11-16', status: 'present' },
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1001', session_date: '2026-12-02', status: 'present' },
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1001', session_date: '2026-12-07', status: 'present' },
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1001', session_date: '2026-12-14', status: 'late' },
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1001', session_date: '2026-12-18', status: 'present' },
      // Omar Farooq
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1002', session_date: '2026-10-05', status: 'present' },
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1002', session_date: '2026-10-12', status: 'absent' },
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1002', session_date: '2026-10-19', status: 'present' },
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1002', session_date: '2026-11-02', status: 'late' },
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1002', session_date: '2026-11-09', status: 'present' },
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1002', session_date: '2026-11-16', status: 'present' },
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1002', session_date: '2026-12-02', status: 'present' },
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1002', session_date: '2026-12-07', status: 'absent' },
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1002', session_date: '2026-12-14', status: 'present' },
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1002', session_date: '2026-12-18', status: 'present' },
      // Hira Nadeem
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1003', session_date: '2026-10-05', status: 'present' },
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1003', session_date: '2026-10-12', status: 'present' },
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1003', session_date: '2026-10-19', status: 'present' },
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1003', session_date: '2026-11-02', status: 'present' },
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1003', session_date: '2026-11-09', status: 'present' },
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1003', session_date: '2026-11-16', status: 'late' },
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1003', session_date: '2026-12-02', status: 'present' },
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1003', session_date: '2026-12-07', status: 'present' },
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1003', session_date: '2026-12-14', status: 'present' },
      { class_code: 'CLS-MATH-10A', student_account_id: 'BNA-26-1003', session_date: '2026-12-18', status: 'present' },
    ],
    marks: [
      { id: 1, class_code: 'CLS-MATH-10A', subject: 'Mathematics', student_account_id: 'BNA-26-1001', test_title: 'Oct Maths Quiz', test_date: '2026-10-18', obtained_marks: 17, total_marks: 20, source_type: 'test' },
      { id: 2, class_code: 'CLS-MATH-10A', subject: 'Mathematics', student_account_id: 'BNA-26-1001', test_title: 'Nov Trigonometry Test', test_date: '2026-11-15', obtained_marks: 21, total_marks: 25, source_type: 'test' },
      { id: 3, class_code: 'CLS-MATH-10A', subject: 'Mathematics', student_account_id: 'BNA-26-1001', test_title: 'Assignment #1: Quadratic Formula', test_date: '2026-11-26', obtained_marks: 23, total_marks: 25, source_type: 'assignment' },
      { id: 4, class_code: 'CLS-MATH-10A', subject: 'Mathematics', student_account_id: 'BNA-26-1001', test_title: 'Dec Calculus Readiness Test', test_date: '2026-12-12', obtained_marks: 44, total_marks: 50, source_type: 'test' },
      { id: 5, class_code: 'CLS-MATH-10A', subject: 'Mathematics', student_account_id: 'BNA-26-1002', test_title: 'Nov Trigonometry Test', test_date: '2026-11-15', obtained_marks: 19, total_marks: 25, source_type: 'test' },
      { id: 6, class_code: 'CLS-MATH-10A', subject: 'Mathematics', student_account_id: 'BNA-26-1003', test_title: 'Nov Trigonometry Test', test_date: '2026-11-15', obtained_marks: 24, total_marks: 25, source_type: 'test' },
    ],
    quizzes: [
      {
        id: 'quiz-math-quad-01',
        class_code: 'CLS-MATH-10A',
        subject: 'Mathematics',
        teacher_account_id: 'BNA-TCH-101',
        title: 'Quadratic Equations & Roots Checkpoint',
        instructions: 'Select the single best answer for each question before the timer expires.',
        time_limit_minutes: 10,
        mode: 'strict', // 'strict' | 'normal' | 'choice'
        is_active: true,
        created_at: '2026-12-08T09:00:00.000Z',
        questions: [
          {
            id: 'q1',
            prompt: 'For ax² + bx + c = 0, when are the roots real and equal?',
            options: ['b² - 4ac > 0', 'b² - 4ac = 0', 'b² - 4ac < 0', 'b² + 4ac = 0'],
            correctIndex: 1,
            marks: 2,
          },
          {
            id: 'q2',
            prompt: 'What is the sum of the roots of 2x² - 7x + 3 = 0?',
            options: ['7/2', '-7/2', '3/2', '-3/2'],
            correctIndex: 0,
            marks: 2,
          },
          {
            id: 'q3',
            prompt: 'Which factorization corresponds to x² - 9 = 0?',
            options: ['(x - 9)(x + 1)', '(x - 3)(x - 3)', '(x - 3)(x + 3)', '(x + 9)(x - 1)'],
            correctIndex: 2,
            marks: 2,
          },
          {
            id: 'q4',
            prompt: 'What is the product of roots of 3x² + 5x - 12 = 0?',
            options: ['4', '-4', '-5/3', '5/3'],
            correctIndex: 1,
            marks: 2,
          },
        ],
      },
      {
        id: 'quiz-math-mat-02',
        class_code: 'CLS-MATH-10A',
        subject: 'Mathematics',
        teacher_account_id: 'BNA-TCH-101',
        title: 'Matrices & Determinants Practice Quiz',
        instructions: 'Practice quiz covering matrix orders, singular matrices, and determinants.',
        time_limit_minutes: 8,
        mode: 'normal',
        is_active: true,
        created_at: '2026-12-19T14:00:00.000Z',
        questions: [
          {
            id: 'mq1',
            prompt: 'A square matrix A is singular when:',
            options: ['|A| = 1', '|A| = 0', '|A| > 0', 'A = I'],
            correctIndex: 1,
            marks: 2,
          },
          {
            id: 'mq2',
            prompt: 'What is the order of a matrix with 2 rows and 3 columns?',
            options: ['3 × 2', '2 × 3', '6 × 1', '2 × 2'],
            correctIndex: 1,
            marks: 2,
          },
          {
            id: 'mq3',
            prompt: 'For A = [[4, 2], [1, 3]], what is det(A)?',
            options: ['14', '10', '6', '12'],
            correctIndex: 1,
            marks: 2,
          },
        ],
      },
    ],
    quizAttempts: [
      {
        id: 'att-1',
        quiz_id: 'quiz-math-quad-01',
        class_code: 'CLS-MATH-10A',
        student_account_id: 'BNA-26-1001',
        student_name: 'Zainab Raza',
        mode_used: 'strict',
        obtained_marks: 6,
        total_marks: 8,
        percentage: 75,
        correct_count: 3,
        total_questions: 4,
        tab_switch_violated: false,
        status: 'completed',
        time_taken_seconds: 265,
        answers: { q1: 1, q2: 0, q3: 2, q4: 0 },
        submitted_at: '2026-12-10T16:12:00.000Z',
      },
      {
        id: 'att-2',
        quiz_id: 'quiz-math-quad-01',
        class_code: 'CLS-MATH-10A',
        student_account_id: 'BNA-26-1002',
        student_name: 'Omar Farooq',
        mode_used: 'strict',
        obtained_marks: 4,
        total_marks: 8,
        percentage: 50,
        correct_count: 2,
        total_questions: 4,
        tab_switch_violated: true,
        status: 'stopped_tab_switch',
        time_taken_seconds: 118,
        answers: { q1: 1, q2: 0 },
        submitted_at: '2026-12-10T16:28:00.000Z',
      },
      {
        id: 'att-3',
        quiz_id: 'quiz-math-quad-01',
        class_code: 'CLS-MATH-10A',
        student_account_id: 'BNA-26-1003',
        student_name: 'Hira Nadeem',
        mode_used: 'strict',
        obtained_marks: 8,
        total_marks: 8,
        percentage: 100,
        correct_count: 4,
        total_questions: 4,
        tab_switch_violated: false,
        status: 'completed',
        time_taken_seconds: 204,
        answers: { q1: 1, q2: 0, q3: 2, q4: 1 },
        submitted_at: '2026-12-11T10:05:00.000Z',
      },
    ],
    pastPapers: INITIAL_PAST_PAPERS.map((p, idx) => ({
      ...p,
      paperCategory: p.paperCategory === 'model' ? 'model' : 'yearly',
      questionCount: p.questionCount ?? 0,
      pages: p.pages ?? 0,
      sortOrder: p.sortOrder ?? idx,
      fileKey: '',
      fileName: '',
      audioKey: '',
      audioName: '',
    })),
    resources: INITIAL_RESOURCES.map((r, idx) => ({
      ...r,
      description: r.description ?? '',
      ribbon: r.ribbon ?? '',
      featured: Boolean(r.featured),
      sortOrder: r.sortOrder ?? idx,
      previewKey: '',
      previewFileName: '',
      fileKey: '',
      fileName: '',
      fileUrl: r.fileUrl || '',
    })),
    blueprints: INITIAL_BLUEPRINTS.map((b, idx) => ({
      ...b,
      pages: b.pages ?? 0,
      featured: Boolean(b.featured),
      sortOrder: b.sortOrder ?? idx,
      previewKey: '',
      previewFileName: '',
      fileKey: '',
      fileName: '',
      fileUrl: b.fileUrl || '',
      imageKey: '',
      imageName: '',
    })),
    blogCreators: [
      {
        id: 1,
        editor_code: 'BNA-ED-101',
        username: 'editorial.desk',
        full_name: 'BNA Editorial Team',
        email: 'editorial@bnaacademy.com',
        password: 'Editor@123',
        bio: 'Academic writers covering AKUEB exam strategies, syllabus changes, and study guides.',
        status: 'active',
        last_login_at: null,
        created_at: '2026-11-01T09:00:00.000Z',
      },
    ],
    blogPosts: INITIAL_BLOG_POSTS.map((p, idx) => ({
      id: p.id,
      slug: slugifyBlogTitle(p.id.replace(/^post-/, '') || p.title),
      title: p.title,
      excerpt: p.excerpt,
      category: p.category || 'Study Guides',
      gradeTag: p.gradeTag || 'All Grades',
      authorName: p.author || 'BNA Editorial Team',
      authorId: 'BNA-ED-101',
      tags: p.category === 'Exam Strategy' ? 'AKUEB, Paper I, Paper II, Exam Tips' : 'AKUEB, Study Guide, Preparation',
      readTime: p.readTime || '4 min read',
      featured: Boolean(p.featured),
      status: 'published',
      publishedAt: p.publishedAt || 'Nov 18, 2026',
      coverUrl: p.coverUrl || '/assets/optimized/blueprint.webp',
      coverKey: '',
      coverFileName: '',
      coverAlt: p.title,
      contentBlocks: (p.content || []).map((text, bIdx) => ({
        id: `blk-${idx}-${bIdx}`,
        type: 'paragraph',
        text,
      })),
      sources: [
        {
          id: `src-${idx}-0`,
          title: 'AKU-EB Official Syllabus & Examination Guide',
          type: 'Official Syllabus',
          url: 'https://examinationboard.aku.edu/',
          note: 'Aligned with official Student Learning Outcomes (SLOs).',
          fileKey: '',
          fileName: '',
        },
      ],
      metaTitle: `${p.title}`.slice(0, 60),
      metaDescription: `${p.excerpt}`.slice(0, 158),
      focusKeywords: 'AKUEB, AKUEB Past Papers, SSC I Past Papers, Study Guide',
      createdAt: '2026-11-18T10:00:00.000Z',
      updatedAt: '2026-11-18T10:00:00.000Z',
    })),
    siteSettings: { ...DEFAULT_SITE_SETTINGS },
    seoRoutes: DEFAULT_SEO_ROUTES.map((r) => ({ ...r })),
  };
}

function readLocalDb() {
  try {
    const raw = localStorage.getItem(LOCAL_DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const seed = buildSeedDb();
      return {
        ...seed,
        ...parsed,
        quizzes: Array.isArray(parsed.quizzes) ? parsed.quizzes : seed.quizzes,
        quizAttempts: Array.isArray(parsed.quizAttempts) ? parsed.quizAttempts : seed.quizAttempts,
        submissions: Array.isArray(parsed.submissions) ? parsed.submissions : [],
        pastPapers: Array.isArray(parsed.pastPapers) ? parsed.pastPapers : seed.pastPapers,
        resources: Array.isArray(parsed.resources) ? parsed.resources : seed.resources,
        blueprints: Array.isArray(parsed.blueprints) ? parsed.blueprints : seed.blueprints,
        blogCreators: Array.isArray(parsed.blogCreators) ? parsed.blogCreators : seed.blogCreators,
        blogPosts: Array.isArray(parsed.blogPosts) ? parsed.blogPosts : seed.blogPosts,
        siteSettings:
          parsed.siteSettings && typeof parsed.siteSettings === 'object'
            ? { ...DEFAULT_SITE_SETTINGS, ...parsed.siteSettings }
            : seed.siteSettings,
        seoRoutes:
          Array.isArray(parsed.seoRoutes) && parsed.seoRoutes.length > 0
            ? parsed.seoRoutes
            : seed.seoRoutes,
      };
    }
    // Non-destructive migration from v2 if present (preserves existing enrollments, orders, users)
    const legacyRaw = localStorage.getItem(LEGACY_DB_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw);
      const seed = buildSeedDb();
      const merged = {
        ...seed,
        ...legacy,
        quizzes: seed.quizzes,
        quizAttempts: seed.quizAttempts,
        submissions: Array.isArray(legacy.submissions) ? legacy.submissions : [],
        pastPapers: seed.pastPapers,
        resources: seed.resources,
        blueprints: seed.blueprints,
        blogCreators: seed.blogCreators,
        blogPosts: seed.blogPosts,
        siteSettings: seed.siteSettings,
        seoRoutes: seed.seoRoutes,
      };
      writeLocalDb(merged);
      return merged;
    }
  } catch {
    // ignore storage errors
  }
  const seed = buildSeedDb();
  writeLocalDb(seed);
  return seed;
}

function writeLocalDb(db) {
  try {
    localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(db));
  } catch {
    // ignore quota errors
  }
}

export function exportLocalDbSnapshot() {
  return readLocalDb();
}

async function apiRequest(path, options = {}) {
  const session = getActiveSession();
  const headers = {
    'Content-Type': 'application/json',
    ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {}),
    ...(options.headers || {}),
  };
  const res = await fetch(path, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  if (!res.ok) {
    const errBody = isJson ? await res.json().catch(() => ({})) : {};
    const err = new Error(errBody.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.isServerResponse = isJson;
    throw err;
  }
  if (!isJson) {
    const err = new Error('Offline mode');
    err.isOffline = true;
    throw err;
  }
  return res.json();
}

export async function fetchAdminStatus() {
  try {
    return await apiRequest('/api/auth/admin-status');
  } catch {
    return { needsSetup: false, envManaged: false, dbConnected: false, offline: true };
  }
}

export async function claimInitialAdminAccount({ adminCode, fullName, email, password }) {
  return apiRequest('/api/auth/setup-admin', {
    method: 'POST',
    body: JSON.stringify({ adminCode, fullName, email, password }),
  });
}

export async function authenticatePortalUser({ role, identifier, password }) {
  try {
    return await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ role, identifier, password }),
    });
  } catch (err) {
    // Always surface real server responses (401/403/429/500/503) — never mask them
    if (err?.isServerResponse && err.status !== 404) {
      throw err;
    }
    // Admin credentials are NEVER stored in browser JS; require live backend / server .env
    const rawId = String(identifier || '').trim();
    const db = readLocalDb();
    const clean = rawId.toLowerCase();
    if (role === 'editor') {
      const creator = (db.blogCreators || []).find(
        (c) =>
          (c.editor_code || '').toLowerCase() === clean ||
          (c.username || '').toLowerCase() === clean ||
          (c.email || '').toLowerCase() === clean
      );
      if (!creator) {
        throw new Error('No matching Editorial Studio ID, username, or email found.', { cause: err });
      }
      if (creator.status !== 'active') {
        throw new Error('This Editorial Studio ID has been disabled by the Administrator.', { cause: err });
      }
      if (creator.password && creator.password !== password) {
        throw new Error('Incorrect Editorial Studio password.', { cause: err });
      }
      creator.last_login_at = new Date().toISOString();
      writeLocalDb(db);
      return {
        token: 'local-editor-token',
        user: {
          accountId: creator.editor_code,
          role: 'editor',
          fullName: creator.full_name,
          email: creator.email || creator.username,
          scope: 'Editorial Studio',
          bio: creator.bio || '',
        },
      };
    }
    const matched = db.users.find(
      (u) =>
        u.role === role &&
        (u.email.toLowerCase() === clean || u.account_id.toLowerCase() === clean)
    );
    if (!matched) {
      throw new Error('No matching account found for that role and ID/email.', { cause: err });
    }
    if (matched.password && matched.password !== password) {
      throw new Error('Incorrect password.', { cause: err });
    }
    return {
      token: `local-${role}-token`,
      user: {
        accountId: matched.account_id,
        role: matched.role,
        fullName: matched.full_name,
        email: matched.email,
        scope: matched.scope || '',
      },
    };
  }
}

export async function fetchAdminOverview() {
  try {
    return await apiRequest('/api/admin/overview');
  } catch (err) {
    if (err?.isServerResponse && err.status !== 404) {
      throw err;
    }
    return readLocalDb();
  }
}

export async function submitEnrollmentRequest(payload) {
  try {
    return await apiRequest('/api/enrollments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch (err) {
    // Never hide real server errors (400/429/500/503) — let the form show them clearly
    if (err?.isServerResponse && err.status !== 404) {
      throw err;
    }
    const isLocalHost =
      typeof window !== 'undefined' &&
      /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname || '');
    if (!isLocalHost) {
      throw new Error(
        'Could not reach the enrollment server (/api/enrollments). Please verify the website backend is running and try again.',
        { cause: err }
      );
    }
    // Pure offline localhost preview fallback: save into the same local store AdminPortal reads
    const db = readLocalDb();
    const requestRef = `BNA-26-${Date.now().toString().slice(-6)}`;
    const localPhotoRef = await saveLocalAttachmentDataUrl(
      `enr-photo-${requestRef.toLowerCase()}`,
      payload.photoDataUrl || payload.docPhotoDataUrl || '',
      payload.photoName || payload.docPhotoName || 'student-photo.jpg'
    );
    const newRow = {
      id: Date.now(),
      request_ref: requestRef,
      full_name: String(payload.fullName || '').trim(),
      father_guardian_name: String(payload.fatherGuardianName || payload.guardianName || '').trim(),
      date_of_birth: payload.dob || '',
      gender: payload.gender || '',
      email: String(payload.email || '').trim().toLowerCase(),
      whatsapp: String(payload.studentPhone || payload.whatsapp || '').trim(),
      guardian_phone: String(payload.parentPhone || '').trim(),
      school_college: String(payload.schoolCollege || '').trim(),
      board: String(payload.board || '').trim(),
      ssc_result: String(payload.sscResult || '').trim(),
      hssc_result: String(payload.hsscResult || '').trim(),
      grade: String(payload.currentClass || payload.grade || '').trim(),
      program: String(payload.program || 'AKU-EB Science Group')
        .replace(/-/g, ' ')
        .trim(),
      subjects_json: Array.isArray(payload.selectedSubjects) ? payload.selectedSubjects : [],
      residential_address: String(payload.residentialAddress || '').trim(),
      area_town: String(payload.areaTown || '').trim(),
      address_city: String(payload.addressCity || '').trim(),
      guardian_name: String(payload.guardianName || payload.fatherGuardianName || '').trim(),
      guardian_relationship: String(payload.guardianRelationship || '').trim(),
      guardian_occupation: String(payload.guardianOccupation || '').trim(),
      guardian_contact: String(payload.guardianContact || '').trim(),
      learning_goals: Array.isArray(payload.goals) ? payload.goals.join(', ') : '',
      declaration_accepted: payload.declared ? 1 : 0,
      student_photo_url: localPhotoRef,
      student_photo_name: String(payload.photoName || payload.docPhotoName || '').trim(),
      status: 'pending',
      assigned_bna_id: null,
      assigned_class_code: null,
      created_at: new Date().toISOString(),
    };
    db.enrollments.unshift(newRow);
    writeLocalDb(db);
    return {
      ok: true,
      id: newRow.id,
      requestRef,
      status: 'pending',
      studentPhotoUrl: localPhotoRef,
      offline: true,
    };
  }
}

export async function approveEnrollmentRequest(enrollmentId, payload) {
  try {
    return await apiRequest(`/api/admin/enrollments/${enrollmentId}/approve`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch (err) {
    if (err?.isServerResponse && err.status !== 404) throw err;
    const db = readLocalDb();
    const enr = db.enrollments.find((e) => e.id === enrollmentId);
    if (!enr) throw new Error('Enrollment not found.', { cause: err });
    const bnaId = (payload.bnaId || `BNA-26-${Math.floor(1000 + Math.random() * 9000)}`).trim();
    const password = (payload.password || `Bna@${Math.floor(1000 + Math.random() * 9000)}`).trim();
    enr.status = 'approved';
    enr.assigned_bna_id = bnaId;
    enr.assigned_class_code = payload.classCode || null;
    enr.emailed_at = new Date().toISOString();

    const existingIdx = db.users.findIndex((u) => u.account_id === bnaId);
    const userRecord = {
      id: Date.now(),
      account_id: bnaId,
      role: 'student',
      full_name: enr.full_name,
      email: enr.email,
      password,
      scope: `${enr.grade} · ${enr.program}`,
      status: 'active',
    };
    if (existingIdx > -1) db.users[existingIdx] = userRecord;
    else db.users.unshift(userRecord);

    if (payload.classCode) {
      const exists = db.classStudents.some(
        (cs) => cs.class_code === payload.classCode && cs.student_account_id === bnaId
      );
      if (!exists) {
        db.classStudents.push({ class_code: payload.classCode, student_account_id: bnaId });
      }
    }
    writeLocalDb(db);
    return { ok: true, bnaId, password, emailed: false, studentEmail: enr.email, studentName: enr.full_name };
  }
}

export async function createTeacherAccount(payload) {
  try {
    return await apiRequest('/api/admin/teachers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch (err) {
    if (err?.isServerResponse && err.status !== 404) throw err;
    const db = readLocalDb();
    const accountId = (payload.teacherId || `BNA-TCH-${Math.floor(100 + Math.random() * 900)}`).trim();
    db.users.unshift({
      id: Date.now(),
      account_id: accountId,
      role: 'teacher',
      full_name: payload.fullName,
      email: payload.email,
      password: payload.password,
      scope: payload.department || 'Faculty',
      status: 'active',
    });
    writeLocalDb(db);
    return { ok: true, accountId };
  }
}

export async function createClassAssignment(payload) {
  try {
    return await apiRequest('/api/admin/classes', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch (err) {
    if (err?.isServerResponse && err.status !== 404) throw err;
    const db = readLocalDb();
    const classCode = (payload.classCode || `CLS-${Date.now().toString().slice(-5)}`).trim().toUpperCase();
    db.classes.unshift({
      id: Date.now(),
      class_code: classCode,
      title: payload.title,
      grade: payload.grade,
      subject: payload.subject,
      teacher_account_id: payload.teacherAccountId,
      schedule_text: payload.scheduleText || '',
      room_note: payload.roomNote || '',
    });
    writeLocalDb(db);
    return { ok: true, classCode };
  }
}

export async function enrollStudentInClass(classCode, studentAccountId) {
  try {
    return await apiRequest(`/api/admin/classes/${classCode}/students`, {
      method: 'POST',
      body: JSON.stringify({ studentAccountId }),
    });
  } catch (err) {
    if (err?.isServerResponse && err.status !== 404) throw err;
    const db = readLocalDb();
    const exists = db.classStudents.some(
      (s) => s.class_code === classCode && s.student_account_id === studentAccountId
    );
    if (!exists) {
      db.classStudents.push({ class_code: classCode, student_account_id: studentAccountId });
      writeLocalDb(db);
    }
    return { ok: true };
  }
}

export async function removeStudentFromClass(classCode, studentAccountId) {
  try {
    return await apiRequest(`/api/admin/classes/${classCode}/students/${studentAccountId}`, {
      method: 'DELETE',
    });
  } catch (err) {
    if (err?.isServerResponse && err.status !== 404) throw err;
    const db = readLocalDb();
    db.classStudents = db.classStudents.filter(
      (s) => !(s.class_code === classCode && s.student_account_id === studentAccountId)
    );
    writeLocalDb(db);
    return { ok: true };
  }
}

export async function updateResourceOrderStatus(orderId, orderStatus) {
  try {
    return await apiRequest(`/api/admin/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ orderStatus }),
    });
  } catch (err) {
    if (err?.isServerResponse && err.status !== 404) throw err;
    const db = readLocalDb();
    const order = db.orders.find((o) => o.order_id === orderId || o.id === orderId);
    if (order) {
      order.order_status = orderStatus;
      writeLocalDb(db);
    }
    return { ok: true };
  }
}

export async function fetchTeacherWorkspace(teacherId) {
  try {
    return await apiRequest('/api/teacher/workspace');
  } catch {
    const db = readLocalDb();
    const classes = db.classes.filter((c) => c.teacher_account_id === teacherId);
    const codes = classes.map((c) => c.class_code);
    const roster = db.classStudents
      .filter((cs) => codes.includes(cs.class_code))
      .map((cs) => {
        const u = db.users.find((usr) => usr.account_id === cs.student_account_id);
        return {
          class_code: cs.class_code,
          account_id: cs.student_account_id,
          full_name: u?.full_name || cs.student_account_id,
          email: u?.email || '',
          scope: u?.scope || '',
        };
      });
    const assignmentIds = db.assignments.filter((a) => codes.includes(a.class_code)).map((a) => a.id);
    const quizzes = (db.quizzes || []).filter((q) => codes.includes(q.class_code));
    const quizIds = quizzes.map((q) => q.id);
    return {
      classes,
      roster,
      materials: db.materials.filter((m) => codes.includes(m.class_code)),
      assignments: db.assignments.filter((a) => codes.includes(a.class_code)),
      submissions: (db.submissions || []).filter((s) => assignmentIds.includes(s.assignment_id)),
      attendance: db.attendance.filter((a) => codes.includes(a.class_code)),
      marks: db.marks.filter((m) => codes.includes(m.class_code)),
      quizzes,
      quizAttempts: (db.quizAttempts || []).filter((a) => quizIds.includes(a.quiz_id)),
    };
  }
}

export async function postTeacherMaterial(teacherId, payload) {
  try {
    return await apiRequest('/api/teacher/materials', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch {
    const db = readLocalDb();
    db.materials.unshift({
      id: Date.now(),
      class_code: payload.classCode,
      subject: payload.subject || '',
      teacher_account_id: teacherId,
      title: payload.title,
      description: payload.description || '',
      resource_url: payload.resourceUrl,
      file_name: payload.fileName || '',
      material_type: payload.materialType || 'PDF Notes',
      created_at: new Date().toISOString(),
    });
    writeLocalDb(db);
    return { ok: true };
  }
}

export async function postTeacherAssignment(teacherId, payload) {
  try {
    return await apiRequest('/api/teacher/assignments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch {
    const db = readLocalDb();
    db.assignments.unshift({
      id: Date.now(),
      class_code: payload.classCode,
      subject: payload.subject || '',
      teacher_account_id: teacherId,
      title: payload.title,
      instructions: payload.instructions || '',
      due_date: payload.dueDate,
      max_marks: Number(payload.maxMarks) || 20,
      attachment_url: payload.attachmentUrl || '',
      attachment_name: payload.attachmentName || '',
      created_at: new Date().toISOString(),
    });
    writeLocalDb(db);
    return { ok: true };
  }
}

export async function returnAssignmentMarks(assignmentId, payload) {
  try {
    return await apiRequest(`/api/teacher/assignments/${assignmentId}/return-marks`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch {
    const db = readLocalDb();
    const assignment = db.assignments.find((a) => a.id === assignmentId);
    if (!assignment) throw new Error('Assignment not found');

    db.submissions = db.submissions || [];
    const idx = db.submissions.findIndex(
      (s) => s.assignment_id === assignmentId && s.student_account_id === payload.studentAccountId
    );
    const rec = {
      ...(idx > -1 ? db.submissions[idx] : {}),
      assignment_id: assignmentId,
      student_account_id: payload.studentAccountId,
      submission_note: idx > -1 ? db.submissions[idx].submission_note : 'Graded by Teacher',
      submitted_at: idx > -1 ? db.submissions[idx].submitted_at : new Date().toISOString(),
      returned_marks: Number(payload.obtainedMarks),
      max_marks: Number(assignment.max_marks),
      teacher_feedback: payload.feedback || '',
      returned_at: new Date().toISOString(),
    };
    if (idx > -1) db.submissions[idx] = rec;
    else db.submissions.push(rec);

    const markId = `asn-${assignmentId}-${payload.studentAccountId}`;
    const mIdx = db.marks.findIndex((m) => m.id === markId);
    const markRow = {
      id: markId,
      class_code: assignment.class_code,
      subject: assignment.subject || '',
      student_account_id: payload.studentAccountId,
      test_title: `${assignment.title} (Assignment)`,
      test_date: new Date().toISOString().slice(0, 10),
      obtained_marks: Number(payload.obtainedMarks),
      total_marks: Number(assignment.max_marks) || 25,
      source_type: 'assignment',
    };
    if (mIdx > -1) db.marks[mIdx] = markRow;
    else db.marks.push(markRow);

    writeLocalDb(db);
    return { ok: true };
  }
}

export async function createTeacherQuiz(teacherId, payload) {
  try {
    return await apiRequest('/api/teacher/quizzes', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch {
    const db = readLocalDb();
    db.quizzes = db.quizzes || [];
    const quizId = `quiz-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const sanitizedQuestions = (payload.questions || []).map((q, idx) => ({
      id: q.id || `q-${Date.now()}-${idx}`,
      prompt: String(q.prompt || '').trim(),
      options: (q.options || []).map((o) => String(o || '').trim()),
      correctIndex: Math.max(0, Math.min(Number(q.correctIndex) || 0, (q.options?.length || 1) - 1)),
      marks: Math.max(1, Number(q.marks) || 1),
    }));
    const newQuiz = {
      id: quizId,
      class_code: payload.classCode,
      subject: payload.subject || '',
      teacher_account_id: teacherId,
      title: payload.title,
      instructions: payload.instructions || '',
      time_limit_minutes: Math.min(360, Math.max(1, Number(payload.timeLimitMinutes) || 10)),
      mode: payload.mode || 'strict', // 'strict' | 'normal' | 'choice'
      is_active: true,
      created_at: new Date().toISOString(),
      questions: sanitizedQuestions,
    };
    db.quizzes.unshift(newQuiz);
    writeLocalDb(db);
    return { ok: true, quiz: newQuiz };
  }
}

export async function toggleQuizStatus(quizId, isActive) {
  try {
    return await apiRequest(`/api/teacher/quizzes/${quizId}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    });
  } catch {
    const db = readLocalDb();
    const quiz = (db.quizzes || []).find((q) => q.id === quizId);
    if (quiz) {
      quiz.is_active = Boolean(isActive);
      writeLocalDb(db);
    }
    return { ok: true };
  }
}

export async function deleteTeacherQuiz(quizId) {
  try {
    return await apiRequest(`/api/teacher/quizzes/${quizId}`, {
      method: 'DELETE',
    });
  } catch {
    const db = readLocalDb();
    db.quizzes = (db.quizzes || []).filter((q) => q.id !== quizId);
    writeLocalDb(db);
    return { ok: true };
  }
}

export async function saveTeacherAttendance(payload) {
  try {
    return await apiRequest('/api/teacher/attendance', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch {
    const db = readLocalDb();
    for (const r of payload.records || []) {
      const idx = db.attendance.findIndex(
        (a) =>
          a.class_code === payload.classCode &&
          a.student_account_id === r.studentAccountId &&
          a.session_date === payload.sessionDate
      );
      const entry = {
        class_code: payload.classCode,
        student_account_id: r.studentAccountId,
        session_date: payload.sessionDate,
        status: r.status,
      };
      if (idx > -1) db.attendance[idx] = entry;
      else db.attendance.push(entry);
    }
    writeLocalDb(db);
    return { ok: true };
  }
}

export async function saveTeacherMarks(payload) {
  try {
    return await apiRequest('/api/teacher/marks', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch {
    const db = readLocalDb();
    for (const item of payload.entries || []) {
      db.marks.push({
        id: `${Date.now()}-${Math.random()}`,
        class_code: payload.classCode,
        subject: payload.subject || '',
        student_account_id: item.studentAccountId,
        test_title: payload.testTitle,
        test_date: payload.testDate,
        obtained_marks: Number(item.obtainedMarks),
        total_marks: Number(payload.totalMarks),
        source_type: 'test',
      });
    }
    writeLocalDb(db);
    return { ok: true };
  }
}

export async function fetchStudentDashboard(studentId,{verifiedOnly=false}={}) {
  try {
    return await apiRequest('/api/student/dashboard');
  } catch (error) {
    if(verifiedOnly)throw error;
    const db = readLocalDb();
    const codes = db.classStudents
      .filter((cs) => cs.student_account_id === studentId)
      .map((cs) => cs.class_code);
    const classes = db.classes
      .filter((c) => codes.includes(c.class_code))
      .map((c) => {
        const t = db.users.find((u) => u.account_id === c.teacher_account_id);
        return { ...c, teacher_name: t?.full_name || c.teacher_account_id };
      });
    const assignments = db.assignments
      .filter((a) => codes.includes(a.class_code))
      .map((a) => {
        const sub = (db.submissions || []).find(
          (s) => s.assignment_id === a.id && s.student_account_id === studentId
        );
        return {
          ...a,
          submitted_at: sub?.submitted_at || null,
          submission_note: sub?.submission_note || '',
          submission_file_name: sub?.file_name || '',
          submission_file_url: sub?.file_url || '',
          returned_marks: sub?.returned_marks ?? null,
          teacher_feedback: sub?.teacher_feedback || '',
        };
      });
    const quizzes = (db.quizzes || []).filter((q) => codes.includes(q.class_code) && q.is_active !== false);
    const quizAttempts = (db.quizAttempts || []).filter((a) => a.student_account_id === studentId);
    return {
      classes,
      materials: db.materials.filter((m) => codes.includes(m.class_code)),
      assignments,
      attendance: db.attendance
        .filter((a) => a.student_account_id === studentId)
        .sort((a, b) => String(a.session_date).localeCompare(String(b.session_date))),
      marks: db.marks
        .filter((m) => m.student_account_id === studentId)
        .sort((a, b) => String(a.test_date).localeCompare(String(b.test_date))),
      quizzes,
      quizAttempts,
    };
  }
}

export async function submitStudentAssignment(studentId, assignmentId, payload) {
  const body = typeof payload === 'string' ? { submissionNote: payload } : payload;
  try {
    return await apiRequest(`/api/student/assignments/${assignmentId}/submit`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  } catch {
    const db = readLocalDb();
    db.submissions = db.submissions || [];
    const idx = db.submissions.findIndex(
      (s) => s.assignment_id === assignmentId && s.student_account_id === studentId
    );
    const prev = idx > -1 ? db.submissions[idx] : {};
    const rec = {
      ...prev,
      assignment_id: assignmentId,
      student_account_id: studentId,
      submission_note: body.submissionNote || prev.submission_note || 'Submitted',
      file_name: body.fileName || prev.file_name || '',
      file_url: body.fileUrl || prev.file_url || '',
      submitted_at: new Date().toISOString(),
    };
    if (idx > -1) db.submissions[idx] = rec;
    else db.submissions.push(rec);
    writeLocalDb(db);
    return { ok: true };
  }
}

export async function submitStudentQuizAttempt(studentId, studentName, quizId, payload) {
  try {
    return await apiRequest(`/api/student/quizzes/${quizId}/attempt`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch {
    const db = readLocalDb();
    db.quizAttempts = db.quizAttempts || [];
    const quiz = (db.quizzes || []).find((q) => q.id === quizId);
    if (!quiz) throw new Error('Quiz not found.');

    const answers = payload.answers || {};
    let obtained = 0;
    let totalMarks = 0;
    let correctCount = 0;

    for (const q of quiz.questions || []) {
      const qMarks = Number(q.marks) || 1;
      totalMarks += qMarks;
      if (answers[q.id] !== undefined && Number(answers[q.id]) === Number(q.correctIndex)) {
        obtained += qMarks;
        correctCount += 1;
      }
    }

    const percentage = totalMarks > 0 ? Math.round((obtained / totalMarks) * 100) : 0;
    const violated = Boolean(payload.tabSwitchViolated);
    const status = violated
      ? 'stopped_tab_switch'
      : payload.timedOut
        ? 'timed_out'
        : 'completed';

    const attempt = {
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      quiz_id: quizId,
      class_code: quiz.class_code,
      student_account_id: studentId,
      student_name: studentName || studentId,
      mode_used: payload.modeUsed || (quiz.mode === 'strict' ? 'strict' : 'normal'),
      obtained_marks: obtained,
      total_marks: totalMarks,
      percentage,
      correct_count: correctCount,
      total_questions: (quiz.questions || []).length,
      tab_switch_violated: violated,
      status,
      time_taken_seconds: Number(payload.timeTakenSeconds) || 0,
      recording_key: payload.recording_key || '',
      recording_name: payload.recording_name || '',
      recording_mime: payload.recording_mime || '',
      recording_size_bytes: Number(payload.recording_size_bytes) || 0,
      recording_duration_seconds: Number(payload.recording_duration_seconds) || 0,
      recording_status: payload.recording_status || 'none',
      answers,
      submitted_at: new Date().toISOString(),
    };

    db.quizAttempts.unshift(attempt);

    // Sync to student's unified marks table
    const markId = `quiz-${quizId}-${studentId}`;
    const existingMarkIdx = db.marks.findIndex((m) => m.id === markId);
    const markRow = {
      id: markId,
      class_code: quiz.class_code,
      subject: quiz.subject || '',
      student_account_id: studentId,
      test_title: `${quiz.title} (Quiz)`,
      test_date: new Date().toISOString().slice(0, 10),
      obtained_marks: obtained,
      total_marks: totalMarks || 1,
      source_type: 'quiz',
    };
    if (existingMarkIdx > -1) db.marks[existingMarkIdx] = markRow;
    else db.marks.push(markRow);

    writeLocalDb(db);
    return { ok: true, attempt };
  }
}

/* ==========================================================================
   CATALOG MANAGEMENT (Past Papers, Resources, Blueprints) + ORDER PERSISTENCE
   ========================================================================== */

export function getCatalogSnapshotSync() {
  const db = readLocalDb();
  return {
    pastPapers: Array.isArray(db.pastPapers)
      ? db.pastPapers.map((p) => ({
          ...p,
          paperCategory: p.paperCategory === 'model' ? 'model' : 'yearly',
        }))
      : [],
    resources: Array.isArray(db.resources) ? db.resources : [],
    blueprints: Array.isArray(db.blueprints) ? db.blueprints : [],
  };
}

export async function fetchCatalogData() {
  try {
    const data = await apiRequest('/api/catalog');
    if (data && (Array.isArray(data.pastPapers) || Array.isArray(data.resources) || Array.isArray(data.blueprints))) {
      const db = readLocalDb();
      db.pastPapers = Array.isArray(data.pastPapers) ? data.pastPapers : [];
      db.resources = Array.isArray(data.resources) ? data.resources : [];
      db.blueprints = Array.isArray(data.blueprints) ? data.blueprints : [];
      writeLocalDb(db);
      return {
        pastPapers: db.pastPapers,
        resources: db.resources,
        blueprints: db.blueprints,
        live: true,
      };
    }
    return getCatalogSnapshotSync();
  } catch (err) {
    if (err?.isServerResponse && err.status !== 404) {
      return { ...getCatalogSnapshotSync(), liveError: err.message };
    }
    return getCatalogSnapshotSync();
  }
}

export async function syncDefaultCatalogToDb() {
  const payload = {
    pastPapers: INITIAL_PAST_PAPERS.map((p, idx) => ({
      ...p,
      paperCategory: p.paperCategory === 'model' ? 'model' : 'yearly',
      sortOrder: idx,
    })),
    resources: INITIAL_RESOURCES.map((r, idx) => ({ ...r, sortOrder: idx })),
    blueprints: INITIAL_BLUEPRINTS.map((b, idx) => ({ ...b, sortOrder: idx })),
  };
  return apiRequest('/api/admin/catalog/sync-defaults', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function slugifySeoDocName(raw, fallback = 'bna-document') {
  const cleaned = String(raw || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120)
    .replace(/-+$/g, '');
  return cleaned || fallback;
}

export function buildPastPaperSeoSlug(paper, suffix = '') {
  const p = paper || {};
  const catLabel = p.paperCategory === 'model' ? 'model-paper' : 'past-paper';
  const parts = [p.board || 'akueb', p.grade, p.subject, p.year, p.paperType, catLabel, suffix]
    .filter(Boolean)
    .join(' ');
  return slugifySeoDocName(parts, 'akueb-past-paper');
}

export async function uploadCatalogFile(file, { slugBase, category = 'catalog', scope = 'public' } = {}) {
  if (!file) throw new Error('No file selected.');
  const maxBytes = 40 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error('File is larger than 40 MB. Please compress the MP3 (e.g., 64–96 kbps) and try again.');
  }
  const session = getActiveSession();
  const safeSlug = slugifySeoDocName(slugBase || file?.name || 'bna-document');
  const res = await fetch('/api/admin/files/upload', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/octet-stream',
      ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {}),
      'X-BNA-Slug': encodeURIComponent(safeSlug),
      'X-BNA-Category': encodeURIComponent(String(category || 'catalog')),
      'X-BNA-Scope': encodeURIComponent(scope === 'protected' ? 'protected' : 'public'),
      'X-BNA-Filename': encodeURIComponent(String(file?.name || 'document.pdf')),
      'X-BNA-Mimetype': encodeURIComponent(String(file?.type || '')),
    },
    body: file,
  });

  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  if (!res.ok) {
    if (res.status === 413) {
      throw new Error(
        'Upload rejected as too large by the server (413). Compress the MP3 to 64–96 kbps or host it externally and paste the link.'
      );
    }
    const errBody = isJson ? await res.json().catch(() => ({})) : {};
    throw new Error(errBody.error || `File upload failed (${res.status}).`);
  }
  if (!isJson) {
    throw new Error('Upload service returned an unexpected response. Make sure the live Node.js server is running.');
  }
  return res.json();
}

export async function fetchAdminProtectedFileBlobUrl(url) {
  const session = getActiveSession();
  const headers = session?.token ? { Authorization: `Bearer ${session.token}` } : {};
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error('Could not load protected PDF.');
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export async function saveCatalogPastPaper(paper) {
  try {
    const res = await apiRequest('/api/admin/catalog/past-papers', {
      method: 'POST',
      body: JSON.stringify(paper),
    });
    notifyCatalogUpdated();
    return res;
  } catch (err) {
    if (err?.isServerResponse && err.status !== 404) throw err;
    const db = readLocalDb();
    db.pastPapers = Array.isArray(db.pastPapers) ? db.pastPapers : [];
    const paperCategory = paper.paperCategory === 'model' ? 'model' : 'yearly';
    const prefix = paperCategory === 'model' ? 'mp' : 'pp';
    const id =
      paper.id ||
      `${prefix}-${String(paper.grade || 'g').toLowerCase().replace(/\s+/g, '')}-${String(
        paper.subject || 'sub'
      )
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '')}-${paper.year || 2026}-${Date.now().toString(36)}`;
    const record = {
      ...paper,
      id,
      paperCategory,
      year: Number(paper.year) || new Date().getFullYear(),
      pages: Number(paper.pages) || 0,
      questionCount: Number(paper.questionCount) || 0,
      sortOrder: Number(paper.sortOrder) || 0,
      updatedAt: new Date().toISOString(),
    };
    const idx = db.pastPapers.findIndex((p) => p.id === id);
    if (idx > -1) db.pastPapers[idx] = { ...db.pastPapers[idx], ...record };
    else db.pastPapers.unshift(record);
    writeLocalDb(db);
    notifyCatalogUpdated();
    return { ok: true, item: record };
  }
}

export async function deleteCatalogPastPaper(id) {
  try {
    const res = await apiRequest(`/api/admin/catalog/past-papers/${encodeURIComponent(id)}`, { method: 'DELETE' });
    notifyCatalogUpdated();
    return res;
  } catch (err) {
    if (err?.isServerResponse && err.status !== 404) throw err;
    const db = readLocalDb();
    const target = (db.pastPapers || []).find((p) => p.id === id);
    if (target?.fileKey) await deleteDbFile(target.fileKey);
    if (target?.audioKey) await deleteDbFile(target.audioKey);
    db.pastPapers = (db.pastPapers || []).filter((p) => p.id !== id);
    writeLocalDb(db);
    notifyCatalogUpdated();
    return { ok: true };
  }
}

export async function saveCatalogResource(resource) {
  try {
    const res = await apiRequest('/api/admin/catalog/resources', {
      method: 'POST',
      body: JSON.stringify(resource),
    });
    notifyCatalogUpdated();
    return res;
  } catch (err) {
    if (err?.isServerResponse && err.status !== 404) throw err;
    const db = readLocalDb();
    db.resources = Array.isArray(db.resources) ? db.resources : [];
    const id = resource.id || `res-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const record = {
      ...resource,
      id,
      pages: Number(resource.pages) || 0,
      views: Number(resource.views) || 0,
      rating: Math.min(5, Math.max(0, Number(resource.rating) || 0)),
      price: Math.max(0, Number(resource.price) || 0),
      popularity: Number(resource.popularity) || 50,
      sortOrder: Number(resource.sortOrder) || 0,
      featured: Boolean(resource.featured),
      updatedAt: new Date().toISOString(),
    };
    const idx = db.resources.findIndex((r) => r.id === id);
    if (idx > -1) db.resources[idx] = { ...db.resources[idx], ...record };
    else db.resources.unshift(record);
    writeLocalDb(db);
    notifyCatalogUpdated();
    return { ok: true, item: record };
  }
}

export async function deleteCatalogResource(id) {
  try {
    const res = await apiRequest(`/api/admin/catalog/resources/${encodeURIComponent(id)}`, { method: 'DELETE' });
    notifyCatalogUpdated();
    return res;
  } catch (err) {
    if (err?.isServerResponse && err.status !== 404) throw err;
    const db = readLocalDb();
    const target = (db.resources || []).find((r) => r.id === id);
    if (target?.previewKey) await deleteDbFile(target.previewKey);
    if (target?.fileKey) await deleteDbFile(target.fileKey);
    db.resources = (db.resources || []).filter((r) => r.id !== id);
    writeLocalDb(db);
    notifyCatalogUpdated();
    return { ok: true };
  }
}

export async function saveCatalogBlueprint(blueprint) {
  try {
    const res = await apiRequest('/api/admin/catalog/blueprints', {
      method: 'POST',
      body: JSON.stringify(blueprint),
    });
    notifyCatalogUpdated();
    return res;
  } catch (err) {
    if (err?.isServerResponse && err.status !== 404) throw err;
    const db = readLocalDb();
    db.blueprints = Array.isArray(db.blueprints) ? db.blueprints : [];
    const id = blueprint.id || `bp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const record = {
      ...blueprint,
      id,
      pages: Number(blueprint.pages) || 0,
      price: Math.max(0, Number(blueprint.price) || 0),
      popularity: Number(blueprint.popularity) || 50,
      sortOrder: Number(blueprint.sortOrder) || 0,
      featured: Boolean(blueprint.featured),
      hasPreview: Boolean(blueprint.hasPreview || blueprint.previewKey || blueprint.previewUrl),
      updatedAt: new Date().toISOString(),
    };
    const idx = db.blueprints.findIndex((b) => b.id === id);
    if (idx > -1) db.blueprints[idx] = { ...db.blueprints[idx], ...record };
    else db.blueprints.unshift(record);
    writeLocalDb(db);
    notifyCatalogUpdated();
    return { ok: true, item: record };
  }
}

export async function deleteCatalogBlueprint(id) {
  try {
    const res = await apiRequest(`/api/admin/catalog/blueprints/${encodeURIComponent(id)}`, { method: 'DELETE' });
    notifyCatalogUpdated();
    return res;
  } catch (err) {
    if (err?.isServerResponse && err.status !== 404) throw err;
    const db = readLocalDb();
    const target = (db.blueprints || []).find((b) => b.id === id);
    if (target?.previewKey) await deleteDbFile(target.previewKey);
    if (target?.fileKey) await deleteDbFile(target.fileKey);
    if (target?.imageKey) await deleteDbFile(target.imageKey);
    db.blueprints = (db.blueprints || []).filter((b) => b.id !== id);
    writeLocalDb(db);
    notifyCatalogUpdated();
    return { ok: true };
  }
}

export async function createResourceOrder(receipt) {
  try {
    return await apiRequest('/api/orders', {
      method: 'POST',
      body: JSON.stringify(receipt),
    });
  } catch (err) {
    if (err?.isServerResponse && err.status !== 404) throw err;
    const db = readLocalDb();
    const exists = db.orders.some((o) => o.order_id === receipt.orderId);
    if (exists) return { ok: true };
    const safeRef = String(receipt.orderId || Date.now()).toLowerCase().replace(/[^a-z0-9-]+/g, '-');
    const localPhotoRef = await saveLocalAttachmentDataUrl(
      `ord-photo-${safeRef}`,
      receipt.studentPhotoDataUrl || '',
      receipt.studentPhotoName || 'student-photo.jpg'
    );
    const localSlipRef = await saveLocalAttachmentDataUrl(
      `ord-slip-${safeRef}`,
      receipt.paymentSlipDataUrl || '',
      receipt.paymentSlipName || 'payment-slip.jpg'
    );
    const record = {
      id: Date.now(),
      order_id: receipt.orderId,
      student_name: receipt.student?.fullName || '',
      grade: receipt.student?.grade || '',
      whatsapp: receipt.student?.whatsapp || '',
      address: receipt.student?.address || '',
      payment_method: receipt.student?.paymentMethod || 'COD',
      student_photo_url: localPhotoRef,
      payment_slip_url: localSlipRef,
      payment_slip_name: receipt.paymentSlipName || '',
      payment_slip_mime: receipt.paymentSlipMime || '',
      items_json: (receipt.items || []).map((it) => ({
        id: it.id || '',
        title: it.title,
        qty: Number(it.qty) || 1,
        price: Number(it.price) || 0,
        grade: it.grade || receipt.student?.grade || '',
        subject: it.subject || '',
        category: it.category || '',
      })),
      subtotal: Number(receipt.subtotal) || 0,
      delivery_fee: Number(receipt.deliveryFee) || 0,
      total_amount: Number(receipt.totalAmount) || 0,
      order_status: 'pending',
      created_at: new Date().toISOString(),
    };
    db.orders.unshift(record);
    writeLocalDb(db);
    return { ok: true, order: record };
  }
}

/* ==========================================================================
   BLOG & EDITORIAL STUDIO API (SYNCED WITH HOSTINGER blog_* TABLES)
   ========================================================================== */
export function getBlogSnapshotSync() {
  const db = readLocalDb();
  return {
    blogCreators: db.blogCreators || [],
    blogPosts: db.blogPosts || [],
  };
}

export async function fetchBlogSnapshot() {
  try {
    const data = await apiRequest('/api/blog/snapshot');
    if (data && Array.isArray(data.blogPosts)) {
      const db = readLocalDb();
      db.blogPosts = data.blogPosts;
      if (Array.isArray(data.blogCreators) && data.blogCreators.length > 0) {
        db.blogCreators = data.blogCreators;
      }
      writeLocalDb(db);
      return {
        blogPosts: data.blogPosts,
        blogCreators: Array.isArray(data.blogCreators) ? data.blogCreators : db.blogCreators || [],
        live: true,
      };
    }
    return getBlogSnapshotSync();
  } catch {
    return getBlogSnapshotSync();
  }
}

export async function saveBlogCreator(payload) {
  try {
    const res = await apiRequest('/api/admin/editorial/creators', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    notifyBlogUpdated();
    return res;
  } catch (err) {
    if (err?.isServerResponse && err.status !== 404) throw err;
    const db = readLocalDb();
    db.blogCreators = Array.isArray(db.blogCreators) ? db.blogCreators : [];
    const existingIdx = payload.id
      ? db.blogCreators.findIndex((c) => c.id === payload.id)
      : db.blogCreators.findIndex(
          (c) => (c.editor_code || '').toLowerCase() === String(payload.editor_code || '').trim().toLowerCase()
        );
    const editorCode =
      String(payload.editor_code || '').trim() ||
      `BNA-ED-${Math.floor(100 + Math.random() * 900)}`;
    const username =
      String(payload.username || '').trim() ||
      editorCode.toLowerCase().replace(/[^a-z0-9]+/g, '.');
    const record = {
      id: existingIdx > -1 ? db.blogCreators[existingIdx].id : Date.now(),
      editor_code: editorCode,
      username,
      full_name: String(payload.full_name || 'BNA Editorial Writer').trim(),
      email: String(payload.email || '').trim(),
      password:
        payload.password && String(payload.password).trim()
          ? String(payload.password).trim()
          : existingIdx > -1
            ? db.blogCreators[existingIdx].password
            : `Ed@${Math.floor(1000 + Math.random() * 9000)}`,
      bio: String(payload.bio || '').trim(),
      status: payload.status === 'disabled' ? 'disabled' : 'active',
      last_login_at: existingIdx > -1 ? db.blogCreators[existingIdx].last_login_at : null,
      created_at:
        existingIdx > -1
          ? db.blogCreators[existingIdx].created_at
          : new Date().toISOString(),
    };
    if (existingIdx > -1) db.blogCreators[existingIdx] = record;
    else db.blogCreators.unshift(record);
    writeLocalDb(db);
    notifyBlogUpdated();
    return { ok: true, creator: record };
  }
}

export async function toggleBlogCreatorStatus(id, status) {
  try {
    const res = await apiRequest(`/api/admin/editorial/creators/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    notifyBlogUpdated();
    return res;
  } catch (err) {
    if (err?.isServerResponse && err.status !== 404) throw err;
    const db = readLocalDb();
    db.blogCreators = (db.blogCreators || []).map((c) =>
      c.id === id ? { ...c, status: status === 'disabled' ? 'disabled' : 'active' } : c
    );
    writeLocalDb(db);
    notifyBlogUpdated();
    return { ok: true };
  }
}

export async function deleteBlogCreator(id) {
  try {
    const res = await apiRequest(`/api/admin/editorial/creators/${encodeURIComponent(id)}`, { method: 'DELETE' });
    notifyBlogUpdated();
    return res;
  } catch (err) {
    if (err?.isServerResponse && err.status !== 404) throw err;
    const db = readLocalDb();
    db.blogCreators = (db.blogCreators || []).filter((c) => c.id !== id);
    writeLocalDb(db);
    notifyBlogUpdated();
    return { ok: true };
  }
}

export async function saveBlogPost(post) {
  try {
    const res = await apiRequest('/api/editorial/posts', {
      method: 'POST',
      body: JSON.stringify(post),
    });
    notifyBlogUpdated();
    return res;
  } catch (err) {
    if (err?.isServerResponse && err.status !== 404) throw err;
    const db = readLocalDb();
    db.blogPosts = Array.isArray(db.blogPosts) ? db.blogPosts : [];
    const nowIso = new Date().toISOString();
    const id = post.id || `post-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const slug = slugifyBlogTitle(post.slug || post.title || id) || id;
    const isPublished = post.status === 'published';
    const existingIdx = db.blogPosts.findIndex((p) => p.id === id);
    const prev = existingIdx > -1 ? db.blogPosts[existingIdx] : null;
    const record = {
      ...prev,
      ...post,
      id,
      slug,
      status: isPublished ? 'published' : 'draft',
      featured: Boolean(post.featured),
      publishedAt:
        isPublished
          ? prev?.publishedAt && prev?.status === 'published'
            ? prev.publishedAt
            : new Date().toLocaleDateString('en-US', {
                month: 'short',
                day: '2-digit',
                year: 'numeric',
              })
          : prev?.publishedAt || '',
      contentBlocks: Array.isArray(post.contentBlocks) ? post.contentBlocks : [],
      sources: Array.isArray(post.sources) ? post.sources : [],
      createdAt: prev?.createdAt || nowIso,
      updatedAt: nowIso,
    };
    if (existingIdx > -1) db.blogPosts[existingIdx] = record;
    else db.blogPosts.unshift(record);
    writeLocalDb(db);
    notifyBlogUpdated();
    return { ok: true, post: record };
  }
}

export async function deleteBlogPost(id) {
  try {
    const res = await apiRequest(`/api/editorial/posts/${encodeURIComponent(id)}`, { method: 'DELETE' });
    notifyBlogUpdated();
    return res;
  } catch (err) {
    if (err?.isServerResponse && err.status !== 404) throw err;
    const db = readLocalDb();
    const target = (db.blogPosts || []).find((p) => p.id === id);
    if (target) {
      if (target.coverKey) await deleteDbFile(target.coverKey);
      for (const blk of target.contentBlocks || []) {
        if (blk.imageKey) await deleteDbFile(blk.imageKey);
      }
      for (const src of target.sources || []) {
        if (src.fileKey) await deleteDbFile(src.fileKey);
      }
    }
    db.blogPosts = (db.blogPosts || []).filter((p) => p.id !== id);
    writeLocalDb(db);
    notifyBlogUpdated();
    return { ok: true };
  }
}

export function getSiteSettingsSync() {
  const db = readLocalDb();
  return {
    siteSettings: { ...DEFAULT_SITE_SETTINGS, ...(db.siteSettings || {}) },
    seoRoutes:
      Array.isArray(db.seoRoutes) && db.seoRoutes.length > 0
        ? db.seoRoutes
        : DEFAULT_SEO_ROUTES.map((r) => ({ ...r })),
  };
}

export async function fetchPublicSettings() {
  try {
    const data = await apiRequest('/api/settings/public');
    const remoteSettings = data?.siteSettings || data?.settings || {};
    const remoteRoutes = Array.isArray(data?.seoRoutes) ? data.seoRoutes : [];
    const mergedSettings = { ...DEFAULT_SITE_SETTINGS, ...remoteSettings };
    const mergedRoutes = remoteRoutes.length > 0 ? remoteRoutes : DEFAULT_SEO_ROUTES.map((r) => ({ ...r }));
    const db = readLocalDb();
    db.siteSettings = mergedSettings;
    db.seoRoutes = mergedRoutes;
    writeLocalDb(db);
    return { siteSettings: mergedSettings, seoRoutes: mergedRoutes, live: true };
  } catch {
    return getSiteSettingsSync();
  }
}

export async function saveSiteSettings(patch) {
  try {
    const res = await apiRequest('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
    if (res?.siteSettings) {
      const db = readLocalDb();
      db.siteSettings = { ...DEFAULT_SITE_SETTINGS, ...res.siteSettings };
      writeLocalDb(db);
    }
    notifySettingsUpdated();
    return res;
  } catch (err) {
    if (err?.isServerResponse && err.status !== 404) throw err;
    const db = readLocalDb();
    const next = {
      ...DEFAULT_SITE_SETTINGS,
      ...(db.siteSettings || {}),
      ...patch,
    };
    db.siteSettings = next;
    writeLocalDb(db);
    notifySettingsUpdated();
    return { ok: true, siteSettings: next };
  }
}

export async function saveSeoRoute(routeObj) {
  try {
    const res = await apiRequest('/api/admin/seo-routes', {
      method: 'PUT',
      body: JSON.stringify(routeObj),
    });
    if (Array.isArray(res?.seoRoutes)) {
      const db = readLocalDb();
      db.seoRoutes = res.seoRoutes;
      writeLocalDb(db);
    }
    notifySettingsUpdated();
    return res;
  } catch (err) {
    if (err?.isServerResponse && err.status !== 404) throw err;
    const db = readLocalDb();
    const list = Array.isArray(db.seoRoutes)
      ? [...db.seoRoutes]
      : DEFAULT_SEO_ROUTES.map((r) => ({ ...r }));
    const normalizedPath = String(routeObj.route_path || '/').trim() || '/';
    const clean = {
      ...routeObj,
      route_path: normalizedPath.startsWith('/') ? normalizedPath : `/${normalizedPath}`,
    };
    const idx = list.findIndex((r) => r.route_path === clean.route_path);
    if (idx > -1) list[idx] = { ...list[idx], ...clean };
    else list.push(clean);
    db.seoRoutes = list;
    writeLocalDb(db);
    notifySettingsUpdated();
    return { ok: true, seoRoutes: list };
  }
}

export async function resetSeoRoutes() {
  try {
    const res = await apiRequest('/api/admin/seo-routes/reset', {
      method: 'POST',
      body: JSON.stringify({ routes: DEFAULT_SEO_ROUTES }),
    });
    if (Array.isArray(res?.seoRoutes)) {
      const db = readLocalDb();
      db.seoRoutes = res.seoRoutes;
      writeLocalDb(db);
    }
    notifySettingsUpdated();
    return res;
  } catch (err) {
    if (err?.isServerResponse && err.status !== 404) throw err;
    const db = readLocalDb();
    db.seoRoutes = DEFAULT_SEO_ROUTES.map((r) => ({ ...r }));
    writeLocalDb(db);
    notifySettingsUpdated();
    return { ok: true, seoRoutes: db.seoRoutes };
  }
}
