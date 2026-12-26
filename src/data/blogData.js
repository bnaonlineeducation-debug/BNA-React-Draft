// Central blog articles dataset (Admin Panel + Database will supply this via API later)

export const BLOG_CATEGORIES = [
  'All Posts',
  'Exam Strategy',
  'AKU-EB Updates',
  'Study Guides',
  'Academy News',
];

export const INITIAL_BLOG_POSTS = [
  {
    id: 'post-akueb-paper1-paper2-guide',
    title: 'How to Score Top Marks in AKU-EB Paper I (MCQs) & Paper II (CRQs / ERQs)',
    excerpt:
      'A practical breakdown of time management, SLO-focused revision, and how to avoid common traps in objective and structured AKU-EB questions.',
    category: 'Exam Strategy',
    gradeTag: 'SSC & HSSC',
    author: 'BNA Academic Team',
    publishedAt: 'Nov 18, 2026',
    readTime: '5 min read',
    featured: true,
    coverUrl: '/thumbnails/blog-exam-strategy.jpg',
    content: [
      'AKU-EB examinations test conceptual clarity and Student Learning Outcomes (SLOs) rather than rote memorization alone. Splitting your preparation between Paper I (MCQs) and Paper II (CRQs & ERQs) ensures you build both speed and analytical depth.',
      'For Paper I, practice timed past paper sets and track distractor patterns in every topic. Always re-read stems carefully for qualifiers like "except", "most likely", or "incorrect".',
      'For Paper II, structure CRQs with concise, labeled points and include clear diagrams, units, and step-by-step reasoning in ERQs so examiners can award full method and final marks effortlessly.',
    ],
  },
  {
    id: 'post-english-listening-practice',
    title: 'Mastering English Paper I Listening Comprehension for AKU-EB',
    excerpt:
      'Tips for active note-taking, catching tone and inference cues, and using past paper listening audio effectively during revision.',
    category: 'Study Guides',
    gradeTag: 'Grades 9–12',
    author: 'BNA English Faculty',
    publishedAt: 'Nov 04, 2026',
    readTime: '4 min read',
    featured: false,
    coverUrl: '/thumbnails/blog-english-listening.jpg',
    content: [
      'English Paper I listening sections reward calm focus and quick key-word capture. Before the audio begins, scan the questions to anticipate names, numbers, transitions, and speaker intent.',
      'Pair your listening practice with our Past Papers archive so you can listen to the audio track while reviewing the corresponding Paper I question structure.',
    ],
  },
  {
    id: 'post-hardcopy-notes-workflow',
    title: 'Why Structured Hardcopy Revision Notes Speed Up Last-Month Prep',
    excerpt:
      'How printed summary sheets, formula banks, and topical practice reduce screen fatigue and keep revision consistent.',
    category: 'Academy News',
    gradeTag: 'All Grades',
    author: 'Brilliance Nexus Academy',
    publishedAt: 'Oct 22, 2026',
    readTime: '4 min read',
    featured: false,
    coverUrl: '/thumbnails/blog-hardcopy-prep.jpg',
    content: [
      'During peak exam weeks, staring at screens for hours can cause eye strain and distraction. Having clean, well-organized hardcopy notes lets you highlight, annotate, and quiz yourself anywhere.',
      'Combine printed notes with BNA topical video lectures whenever a concept needs visual walkthroughs or past paper solutions.',
    ],
  },
];