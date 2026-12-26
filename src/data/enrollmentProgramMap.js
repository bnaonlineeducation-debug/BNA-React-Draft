export const PROGRAM_SUBJECT_CONFIG = {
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

export function getClassProgramConfig(currentClass) {
  return PROGRAM_SUBJECT_CONFIG[currentClass] || {
    programs: [],
    showSubjects: false,
    note: 'Please select your Current Class in Step 02 to view available programs.',
  };
}