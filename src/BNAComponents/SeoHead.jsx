import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { applyPageSeo } from '../utils/seo';
import { getPapersRouteSeo } from '../data/pastPapersData';
import { fetchPublicSettings, getSiteSettingsSync, SETTINGS_EVENT } from '../utils/bnaApi';

const SITE_NAME = 'Brilliance Nexus Academy';

const ROUTE_SEO = {
  '/': {
    title: 'Brilliance Nexus Academy — AKUEB Past Papers & Resources',
    description:
      'Prepare smarter with free AKUEB (AKU-EB) past papers for SSC I (Grade 9), SSC II, HSSC I & HSSC II, topical blueprints, revision notes, and expert coaching.',
    keywords:
      'AKUEB, AKU-EB, AKUEB Past Papers, SSC I Past Papers, Grade 9 Past Papers AKUEB, AKUEB Notes, AKUEB Blueprints, Brilliance Nexus Academy',
    robots: 'index, follow',
    ogType: 'website',
  },
  '/akueb': {
    title: 'AKUEB (AKU-EB) Study Resources for Classes 9-12',
    description:
      'Complete AKUEB (AKU-EB) study hub for Classes 9-12 (SSC-I to HSSC-II): past papers, model papers, solved blueprints, Paper I MCQs, Paper II CRQs/ERQs, and study notes.',
    keywords:
      'AKUEB, AKU-EB, AKUEB study resources, AKUEB past papers, SSC-I, SSC-II, HSSC-I, HSSC-II',
    robots: 'index, follow',
    ogType: 'website',
  },
  '/solved-past-papers': {
    title: 'Solved AKUEB Past Papers | Step-by-Step Solutions | BNA',
    description:
      'Explore teacher-reviewed solved AKUEB (AKU-EB) topical past papers and worked Paper I & II Blueprints with clear Free vs Premium labels.',
    keywords:
      'Solved AKUEB Past Papers, AKU-EB Solved Past Papers, Topical Solved Past Papers, AKUEB Worked Solutions',
    robots: 'index, follow',
    ogType: 'website',
  },
  '/past-papers': {
    title: 'AKUEB Past Papers | Classes 9-12 | BNA',
    description:
      'Free AKUEB (AKU-EB) yearly past papers and model papers for Classes 9, 10, 11, and 12 (SSC-I to HSSC-II). Filter by subject, year, Paper I MCQs, Paper II CRQs/ERQs, and English audio.',
    keywords:
      'AKUEB Past Papers, AKUEB Model Papers, Class 9 Past Papers AKUEB, SSC-I Past Papers, SSC-II Past Papers, HSSC-I Past Papers, HSSC-II Past Papers, AKUEB MCQs, AKUEB English Listening',
    robots: 'index, follow',
    ogType: 'website',
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'CollectionPage',
          name: 'AKUEB Past Papers & Model Papers Archive (SSC I to HSSC II)',
          description:
            'Organized archive of AKUEB (Aga Khan University Examination Board) yearly past papers and official-pattern model papers including SSC I (Grade 9), SSC II (Grade 10), HSSC I (Grade 11), and HSSC II (Grade 12).',
          educationalLevel: ['Grade 9 (SSC I)', 'Grade 10 (SSC II)', 'Grade 11 (HSSC I)', 'Grade 12 (HSSC II)'],
          provider: {
            '@type': 'EducationalOrganization',
            name: SITE_NAME,
          },
        },
        {
          '@type': 'FAQPage',
          mainEntity: [
            {
              '@type': 'Question',
              name: 'Where can I download free AKUEB SSC I (Grade 9) past papers?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'You can browse and download free AKUEB SSC I (Grade 9) past papers directly on Brilliance Nexus Academy, organized by subject, year, Paper I (MCQs), Paper II (CRQs/ERQs), and English listening audio.',
              },
            },
            {
              '@type': 'Question',
              name: 'Which grades are covered in the BNA AKUEB past papers library?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'The BNA archive covers SSC I (Grade 9), SSC II (Grade 10), HSSC I (Grade 11), and HSSC II (Grade 12) for AKUEB examinations.',
              },
            },
            {
              '@type': 'Question',
              name: 'Are Paper I MCQs and Paper II CRQs/ERQs separated?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'Yes. Each grade archive lets students filter by board, subject, year, and paper type (Paper I objective MCQs or Paper II structured CRQs and ERQs).',
              },
            },
          ],
        },
      ],
    },
  },
  '/resources': {
    title: 'AKUEB Study Notes, Formula Sheets & Resources | BNA',
    description:
      'Explore structured AKUEB study notes, formula sheets, topical worksheets, and exam revision packs for SSC I (Grade 9), SSC II, HSSC I, and HSSC II students.',
    keywords:
      'AKUEB Notes, AKUEB Study Resources, AKUEB Formula Sheets, SSC I Notes AKUEB, Grade 9 AKUEB Notes, HSSC Study Guides',
    robots: 'index, follow',
    ogType: 'website',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'AKUEB Study Notes & Academic Resources',
      description:
        'Subject-wise revision notes, formula handbooks, and hardcopy preparation resources tailored to AKUEB Student Learning Outcomes (SLOs).',
      provider: { '@type': 'EducationalOrganization', name: SITE_NAME },
    },
  },
  '/blueprints': {
    title: 'AKUEB Blueprints - Topical Solved Past Papers | BNA',
    description:
      'Master SLO-based exams with BNA AKUEB Exam Blueprints and topical solved past papers for Classes 9, 10, 11, and 12 (SSC-I to HSSC-II).',
    keywords:
      'AKUEB Blueprints, AKUEB Topical Solved Past Papers, Class 9 AKUEB Solved Papers, SSC-I Blueprint, HSSC Exam Blueprint',
    robots: 'index, follow',
    ogType: 'website',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'AKUEB Exam Blueprints & Topical Solved Papers',
      description:
        'Structured topic-by-topic solved past paper blueprints for AKUEB SSC I, SSC II, HSSC I, and HSSC II examinations.',
      provider: { '@type': 'EducationalOrganization', name: SITE_NAME },
    },
  },
  '/courses': {
    title: 'AKUEB Online Courses & Subject Classes | BNA',
    description:
      'Join structured AKUEB online courses and subject classes for SSC I (Grade 9), SSC II, HSSC I & HSSC II with live guidance, quizzes, and topical lectures.',
    keywords: 'AKUEB Courses, AKUEB Online Classes, Grade 9 AKUEB Tuition, SSC I Online Classes, HSSC Coaching',
    robots: 'index, follow',
    ogType: 'website',
  },
  '/programs': {
    title: 'AKUEB Academic Programs (SSC, HSSC, ECAT, MDCAT) | BNA',
    description:
      'Compare Brilliance Nexus Academy academic programs for AKUEB SSC I/II, HSSC I/II Science & Pre-Engineering, plus ECAT and MDCAT test preparation.',
    keywords: 'AKUEB Programs, SSC Science Group, HSSC Pre-Engineering, ECAT Preparation, MDCAT Preparation',
    robots: 'index, follow',
    ogType: 'website',
  },
  '/blog': {
    title: 'AKUEB Blog, Exam Strategies & Study Guides | BNA',
    description:
      'Read expert AKUEB exam strategies, Paper I MCQ & Paper II CRQ/ERQ guides, SSC I (Grade 9) prep tips, and academy updates from the BNA Editorial team.',
    keywords: 'AKUEB Blog, AKUEB Exam Tips, Grade 9 Study Guide, AKUEB SLO Preparation, BNA Editorial',
    robots: 'index, follow',
    ogType: 'website',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'Blog',
      name: 'Brilliance Nexus Academy Editorial & AKUEB Blog',
      description:
        'Study guides, exam strategies, syllabus insights, and cited educational articles for AKUEB students.',
      publisher: { '@type': 'EducationalOrganization', name: SITE_NAME },
    },
  },
  '/about': {
    title: 'About Brilliance Nexus Academy — AKUEB Specialists',
    description:
      'Learn about Brilliance Nexus Academy’s mission, faculty, student achievers, and commitment to clear SLO-focused AKUEB exam preparation across Pakistan.',
    keywords: 'About Brilliance Nexus Academy, BNA Faculty, AKUEB Academy Pakistan',
    robots: 'index, follow',
    ogType: 'website',
  },
  '/enrollment': {
    title: 'Student Enrollment — Join Brilliance Nexus Academy',
    description:
      'Apply for admission to Brilliance Nexus Academy’s AKUEB SSC I (Grade 9), SSC II, HSSC I, and HSSC II classes and receive your verified student portal ID.',
    keywords: 'BNA Enrollment, AKUEB Academy Admission, Grade 9 Online Tuition Enrollment',
    robots: 'index, follow',
    ogType: 'website',
  },
  '/cart': {
    title: 'Your Resource Cart | Brilliance Nexus Academy',
    description: 'Review your selected AKUEB exam blueprints and study notes before placing your order.',
    robots: 'noindex, nofollow',
    ogType: 'website',
  },
  '/account': {
    title: 'Portal Sign In | Brilliance Nexus Academy',
    description: 'Sign in to your BNA Student, Teacher, Editorial Studio, or Admin portal.',
    robots: 'noindex, nofollow',
    ogType: 'website',
  },
  '/account/student': {
    title: 'Student Portal | Brilliance Nexus Academy',
    description: 'Access your classes, assignments, quizzes, attendance, and grades.',
    robots: 'noindex, nofollow',
    ogType: 'website',
  },
  '/account/teacher': {
    title: 'Teacher Portal | Brilliance Nexus Academy',
    description: 'Manage classes, materials, assignments, MCQ quizzes, and student attendance.',
    robots: 'noindex, nofollow',
    ogType: 'website',
  },
  '/account/admin': {
    title: 'Admin Console | Brilliance Nexus Academy',
    description: 'Administrative console for enrollments, orders, catalog, faculty, and editorial IDs.',
    robots: 'noindex, nofollow',
    ogType: 'website',
  },
  '/account/editorial': {
    title: 'Editorial Studio | Brilliance Nexus Academy',
    description: 'BNA Blog writer workspace for composing, illustrating, and citing academic articles.',
    robots: 'noindex, nofollow',
    ogType: 'website',
  },
};

export default function SeoHead() {
  const { pathname } = useLocation();
  const [settingsTick, setSettingsTick] = useState(0);

  useEffect(() => {
    let active = true;
    fetchPublicSettings().then(() => {
      if (active) setSettingsTick((t) => t + 1);
    });
    const onSettingsUpdated = () => setSettingsTick((t) => t + 1);
    window.addEventListener(SETTINGS_EVENT, onSettingsUpdated);
    return () => {
      active = false;
      window.removeEventListener(SETTINGS_EVENT, onSettingsUpdated);
    };
  }, []);

  useEffect(() => {
    const { siteSettings, seoRoutes } = getSiteSettingsSync();
    const override =
      seoRoutes.find((r) => r.route_path === pathname) ||
      (pathname.startsWith('/blog/') ? seoRoutes.find((r) => r.route_path === '/blog') : null);

    const dynamicPapersSeo = getPapersRouteSeo(pathname);
    const matched =
      ROUTE_SEO[pathname] ||
      dynamicPapersSeo ||
      (pathname.startsWith('/blog/') ? ROUTE_SEO['/blog'] : ROUTE_SEO['/']);

    const merged = override
      ? {
          ...matched,
          title: override.meta_title || matched.title,
          description: override.meta_description || matched.description,
          keywords: override.focus_keywords || matched.keywords,
          robots: override.robots_directive || matched.robots,
          ogImage: override.og_image_url || matched.ogImage,
        }
      : matched;

    applyPageSeo(merged);

    if (siteSettings.google_site_verification) {
      let meta = document.querySelector('meta[name="google-site-verification"]');
      if (!meta) {
        meta = document.createElement('meta');
        meta.setAttribute('name', 'google-site-verification');
        document.head.appendChild(meta);
      }
      meta.setAttribute('content', String(siteSettings.google_site_verification).trim());
    }
  }, [pathname, settingsTick]);

  return null;
}
