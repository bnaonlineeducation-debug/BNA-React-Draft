// Central past papers dataset (Admin Panel + Database will supply this via API later)

export const GRADE_THEMES = {
  'SSC I': {
    code: '01',
    gradeLabel: 'SSC I',
    className: 'Grade 9',
    badgeCode: 'SSC-1',
    accent: '#0f5fd7',
    accentSoft: '#eff6ff',
    accentBorder: '#bfdbfe',
    tintBg: 'linear-gradient(135deg, #ffffff 0%, #f4f8ff 100%)',
    darkAccent: '#f0d27a',
  },
  'SSC II': {
    code: '02',
    gradeLabel: 'SSC II',
    className: 'Grade 10',
    badgeCode: 'SSC-2',
    accent: '#7c3aed',
    accentSoft: '#f5f3ff',
    accentBorder: '#ddd6fe',
    tintBg: 'linear-gradient(135deg, #ffffff 0%, #f8f6ff 100%)',
    darkAccent: '#f3dc98',
  },
  'HSSC I': {
    code: '03',
    gradeLabel: 'HSSC I',
    className: 'Grade 11',
    badgeCode: 'HSSC-1',
    accent: '#d97706',
    accentSoft: '#fffbeb',
    accentBorder: '#fde68a',
    tintBg: 'linear-gradient(135deg, #ffffff 0%, #fffdf5 100%)',
    darkAccent: '#e9c46a',
  },
  'HSSC II': {
    code: '04',
    gradeLabel: 'HSSC II',
    className: 'Grade 12',
    badgeCode: 'HSSC-2',
    accent: '#072f78',
    accentSoft: '#eef2ff',
    accentBorder: '#c7d2fe',
    tintBg: 'linear-gradient(135deg, #ffffff 0%, #f3f6fc 100%)',
    darkAccent: '#f6e4ae',
  },
};

export const SUBJECT_ICONS = {
  Biology: 'fa-solid fa-dna',
  Chemistry: 'fa-solid fa-flask-vial',
  Physics: 'fa-solid fa-atom',
  Mathematics: 'fa-solid fa-calculator',
  English: 'fa-solid fa-book-open-reader',
  'Computer Science': 'fa-solid fa-laptop-code',
};

export const PAPER_CATEGORIES = {
  yearly: {
    id: 'yearly',
    eyebrow: 'YEARLY PAST PAPERS',
    heading: 'Yearly Past Papers',
    subtitle: 'Open the dedicated yearly examination archive for your AKU-EB class.',
    shortLabel: 'Past Papers',
    singular: 'Past Paper',
    heroTitleSuffix: 'Past Papers',
    emptyTitle: 'No past papers match these filters',
  },
  model: {
    id: 'model',
    eyebrow: 'MODEL PAPERS',
    heading: 'Model Papers',
    subtitle: 'Open official-pattern AKU-EB model papers for your class.',
    shortLabel: 'Model Papers',
    singular: 'Model Paper',
    heroTitleSuffix: 'Model Papers',
    emptyTitle: 'No model papers match these filters',
  },
};

export const GRADE_SLUGS = {
  'SSC I': 'grade-9',
  'SSC II': 'grade-10',
  'HSSC I': 'grade-11',
  'HSSC II': 'grade-12',
};

export const SLUG_TO_GRADE = {
  'grade-9': 'SSC I',
  'grade-10': 'SSC II',
  'grade-11': 'HSSC I',
  'grade-12': 'HSSC II',
};

export function getPapersPath(grade, category = 'yearly') {
  if (!grade) return '/past-papers';
  const slug = GRADE_SLUGS[grade];
  if (!slug) return '/past-papers';
  return category === 'model' ? `/model-papers/${slug}` : `/past-papers/${slug}`;
}

export function getPapersRouteSeo(pathname) {
  const match = String(pathname || '').match(/^\/(past-papers|model-papers)\/(grade-(?:9|10|11|12))\/?$/);
  if (!match) return null;
  const categoryKey = match[1] === 'model-papers' ? 'model' : 'yearly';
  const gradeKey = SLUG_TO_GRADE[match[2]];
  if (!gradeKey) return null;

  const theme = GRADE_THEMES[gradeKey];
  const catMeta = PAPER_CATEGORIES[categoryKey];
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const path = `/${match[1]}/${match[2]}`;

  return {
    title: `${theme.className} (${theme.gradeLabel}) AKUEB ${catMeta.heroTitleSuffix} | BNA`,
    description: `Free ${theme.className} (${theme.gradeLabel}) AKUEB ${catMeta.shortLabel.toLowerCase()} organized by subject, year, Paper I (MCQs), Paper II (CRQs/ERQs), and English listening audio.`,
    keywords: `AKUEB, AKUEB ${catMeta.shortLabel}, ${theme.className} ${catMeta.shortLabel}, ${theme.gradeLabel} ${catMeta.shortLabel} AKUEB, ${theme.className} ${theme.gradeLabel} AKUEB`,
    robots: 'index, follow',
    ogType: 'website',
    ogImage: '/assets/optimized/topical.webp',
    canonicalUrl: origin ? `${origin}${path}` : undefined,
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'CollectionPage',
          name: `AKUEB ${theme.className} (${theme.gradeLabel}) ${catMeta.heroTitleSuffix}`,
          description: `Free ${theme.className} (${theme.gradeLabel}) AKUEB ${catMeta.shortLabel.toLowerCase()} filtered by board, subject, year, Paper I MCQs, and Paper II CRQs/ERQs.`,
          educationalLevel: `${theme.className} (${theme.gradeLabel})`,
          provider: {
            '@type': 'EducationalOrganization',
            name: 'Brilliance Nexus Academy',
          },
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            {
              '@type': 'ListItem',
              position: 1,
              name: 'Home',
              item: origin ? `${origin}/` : '/',
            },
            {
              '@type': 'ListItem',
              position: 2,
              name: 'Past Papers & Model Papers',
              item: origin ? `${origin}/past-papers` : '/past-papers',
            },
            {
              '@type': 'ListItem',
              position: 3,
              name: `${theme.className} ${catMeta.shortLabel}`,
              item: origin ? `${origin}${path}` : path,
            },
          ],
        },
      ],
    },
  };
}

export const INITIAL_PAST_PAPERS = [
  // SSC I (Grade 9)
  {
    id: 'pp-ssc1-bio-2025-p1',
    grade: 'SSC I',
    subject: 'Biology',
    board: 'AKUEB',
    year: 2025,
    paperType: 'Paper I', // 'Paper I' (MCQs only) | 'Paper II' (CRQs and ERQs)
    paperLabel: 'Unsolved Paper',
    status: 'available', // 'available' | 'coming_soon'
    fileUrl: '/past-papers/ssc1-biology-2025-p1.pdf',
    audioUrl: '',
  },
  {
    id: 'pp-ssc1-bio-2025-p2',
    grade: 'SSC I',
    subject: 'Biology',
    board: 'AKUEB',
    year: 2025,
    paperType: 'Paper II',
    paperLabel: 'Unsolved Paper',
    status: 'available',
    fileUrl: '/past-papers/ssc1-biology-2025-p2.pdf',
    audioUrl: '',
  },
  {
    id: 'pp-ssc1-eng-2025-p1',
    grade: 'SSC I',
    subject: 'English',
    board: 'AKUEB',
    year: 2025,
    paperType: 'Paper I',
    paperLabel: 'Unsolved Paper',
    status: 'available',
    fileUrl: '/past-papers/ssc1-english-2025-p1.pdf',
    audioUrl: '/audio/ssc1-english-2025-p1-listening.mp3',
  },
  {
    id: 'pp-ssc1-eng-2025-p2',
    grade: 'SSC I',
    subject: 'English',
    board: 'AKUEB',
    year: 2025,
    paperType: 'Paper II',
    paperLabel: 'Unsolved Paper',
    status: 'available',
    fileUrl: '/past-papers/ssc1-english-2025-p2.pdf',
    audioUrl: '',
  },
  {
    id: 'pp-ssc1-chem-2024-p1',
    grade: 'SSC I',
    subject: 'Chemistry',
    board: 'AKUEB',
    year: 2024,
    paperType: 'Paper I',
    paperLabel: 'Unsolved Paper',
    status: 'coming_soon',
    fileUrl: '',
    audioUrl: '',
  },

  // SSC II (Grade 10)
  {
    id: 'pp-ssc2-math-2025-p1',
    grade: 'SSC II',
    subject: 'Mathematics',
    board: 'AKUEB',
    year: 2025,
    paperType: 'Paper I',
    paperLabel: 'Unsolved Paper',
    status: 'available',
    fileUrl: '/past-papers/ssc2-math-2025-p1.pdf',
    audioUrl: '',
  },
  {
    id: 'pp-ssc2-math-2025-p2',
    grade: 'SSC II',
    subject: 'Mathematics',
    board: 'AKUEB',
    year: 2025,
    paperType: 'Paper II',
    paperLabel: 'Unsolved Paper',
    status: 'available',
    fileUrl: '/past-papers/ssc2-math-2025-p2.pdf',
    audioUrl: '',
  },
  {
    id: 'pp-ssc2-eng-2024-p1',
    grade: 'SSC II',
    subject: 'English',
    board: 'AKUEB',
    year: 2024,
    paperType: 'Paper I',
    paperLabel: 'Unsolved Paper',
    status: 'available',
    fileUrl: '/past-papers/ssc2-english-2024-p1.pdf',
    audioUrl: '/audio/ssc2-english-2024-p1-listening.mp3',
  },
  {
    id: 'pp-ssc2-phy-2024-p2',
    grade: 'SSC II',
    subject: 'Physics',
    board: 'AKUEB',
    year: 2024,
    paperType: 'Paper II',
    paperLabel: 'Unsolved Paper',
    status: 'coming_soon',
    fileUrl: '',
    audioUrl: '',
  },

  // HSSC I (Grade 11)
  {
    id: 'pp-hssc1-phy-2025-p1',
    grade: 'HSSC I',
    subject: 'Physics',
    board: 'AKUEB',
    year: 2025,
    paperType: 'Paper I',
    paperLabel: 'Unsolved Paper',
    status: 'available',
    fileUrl: '/past-papers/hssc1-physics-2025-p1.pdf',
    audioUrl: '',
  },
  {
    id: 'pp-hssc1-eng-2025-p1',
    grade: 'HSSC I',
    subject: 'English',
    board: 'AKUEB',
    year: 2025,
    paperType: 'Paper I',
    paperLabel: 'Unsolved Paper',
    status: 'available',
    fileUrl: '/past-papers/hssc1-english-2025-p1.pdf',
    audioUrl: '/audio/hssc1-english-2025-p1-listening.mp3',
  },
  {
    id: 'pp-hssc1-cs-2024-p2',
    grade: 'HSSC I',
    subject: 'Computer Science',
    board: 'AKUEB',
    year: 2024,
    paperType: 'Paper II',
    paperLabel: 'Unsolved Paper',
    status: 'available',
    fileUrl: '/past-papers/hssc1-cs-2024-p2.pdf',
    audioUrl: '',
  },

  // HSSC II (Grade 12)
  {
    id: 'pp-hssc2-chem-2025-p1',
    grade: 'HSSC II',
    subject: 'Chemistry',
    board: 'AKUEB',
    year: 2025,
    paperType: 'Paper I',
    paperLabel: 'Unsolved Paper',
    status: 'available',
    fileUrl: '/past-papers/hssc2-chemistry-2025-p1.pdf',
    audioUrl: '',
  },
  {
    id: 'pp-hssc2-eng-2025-p1',
    grade: 'HSSC II',
    subject: 'English',
    board: 'AKUEB',
    year: 2025,
    paperType: 'Paper I',
    paperLabel: 'Unsolved Paper',
    status: 'available',
    fileUrl: '/past-papers/hssc2-english-2025-p1.pdf',
    audioUrl: '/audio/hssc2-english-2025-p1-listening.mp3',
  },
  {
    id: 'pp-hssc2-math-2025-p2',
    grade: 'HSSC II',
    subject: 'Mathematics',
    board: 'AKUEB',
    year: 2025,
    paperType: 'Paper II',
    paperLabel: 'Unsolved Paper',
    status: 'coming_soon',
    fileUrl: '',
    audioUrl: '',
  },

  // ==================== MODEL PAPERS (SSC I – HSSC II) ====================
  {
    id: 'mp-ssc1-bio-2026-p1',
    paperCategory: 'model',
    grade: 'SSC I',
    subject: 'Biology',
    board: 'AKUEB',
    year: 2026,
    paperType: 'Paper I',
    paperLabel: 'Model Paper',
    status: 'coming_soon',
    fileUrl: '',
    audioUrl: '',
  },
  {
    id: 'mp-ssc1-eng-2026-p1',
    paperCategory: 'model',
    grade: 'SSC I',
    subject: 'English',
    board: 'AKUEB',
    year: 2026,
    paperType: 'Paper I',
    paperLabel: 'Model Paper',
    status: 'coming_soon',
    fileUrl: '',
    audioUrl: '',
  },
  {
    id: 'mp-ssc2-math-2026-p1',
    paperCategory: 'model',
    grade: 'SSC II',
    subject: 'Mathematics',
    board: 'AKUEB',
    year: 2026,
    paperType: 'Paper I',
    paperLabel: 'Model Paper',
    status: 'coming_soon',
    fileUrl: '',
    audioUrl: '',
  },
  {
    id: 'mp-ssc2-phy-2026-p2',
    paperCategory: 'model',
    grade: 'SSC II',
    subject: 'Physics',
    board: 'AKUEB',
    year: 2026,
    paperType: 'Paper II',
    paperLabel: 'Model Paper',
    status: 'coming_soon',
    fileUrl: '',
    audioUrl: '',
  },
  {
    id: 'mp-hssc1-phy-2026-p1',
    paperCategory: 'model',
    grade: 'HSSC I',
    subject: 'Physics',
    board: 'AKUEB',
    year: 2026,
    paperType: 'Paper I',
    paperLabel: 'Model Paper',
    status: 'coming_soon',
    fileUrl: '',
    audioUrl: '',
  },
  {
    id: 'mp-hssc1-cs-2026-p2',
    paperCategory: 'model',
    grade: 'HSSC I',
    subject: 'Computer Science',
    board: 'AKUEB',
    year: 2026,
    paperType: 'Paper II',
    paperLabel: 'Model Paper',
    status: 'coming_soon',
    fileUrl: '',
    audioUrl: '',
  },
  {
    id: 'mp-hssc2-chem-2026-p1',
    paperCategory: 'model',
    grade: 'HSSC II',
    subject: 'Chemistry',
    board: 'AKUEB',
    year: 2026,
    paperType: 'Paper I',
    paperLabel: 'Model Paper',
    status: 'coming_soon',
    fileUrl: '',
    audioUrl: '',
  },
  {
    id: 'mp-hssc2-math-2026-p2',
    paperCategory: 'model',
    grade: 'HSSC II',
    subject: 'Mathematics',
    board: 'AKUEB',
    year: 2026,
    paperType: 'Paper II',
    paperLabel: 'Model Paper',
    status: 'coming_soon',
    fileUrl: '',
    audioUrl: '',
  },
].map((item) => ({
  ...item,
  paperCategory: item.paperCategory === 'model' ? 'model' : 'yearly',
}));