export const BNA_PAGE_CONTEXT = {
  '/': {
    pageName: 'Home',
    summary:
      'Brilliance Nexus Academy (BNA) overview: what BNA offers, live stats, the BNA learning system, Wall of Honour achievements, student reviews, founder note, and BNA YouTube channel.',
  },
  '/programs': {
    pageName: 'Programs',
    summary:
      'Academic and exam programs offered by BNA (such as HSSC / Grade XI and entry tests like ECAT).',
  },
  '/courses': {
    pageName: 'Courses',
    summary:
      'Subject-wise and track-wise courses at BNA, including concept-first teaching and interactive classes.',
  },
  '/account': {
    pageName: 'Account',
    summary:
      'Student sign-in, registration, and profile/account management page.',
  },
};

export function getPageContext(pathname) {
  return (
    BNA_PAGE_CONTEXT[pathname] || {
      pageName: pathname.replace('/', '') || 'Page',
      summary: `Student is currently viewing the "${pathname}" page of Brilliance Nexus Academy.`,
    }
  );
}