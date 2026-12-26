import { useState } from 'react';
import { Link } from 'react-router-dom';
import LazyImage from '../BNAComponents/LazyImage';
import '../styles/Courses.css';

/**
 * Programs Component
 * Renders Brilliance Nexus Academy's academic programs catalog
 * with category filtering for Board Exams and Entry Tests.
 */
export default function Programs() {
  const [selectedCategory, setSelectedCategory] = useState('all');

  const programsList = [
    {
      id: 'ssc-matric',
      title: 'SSC / Matriculation (Classes 9 & 10)',
      category: 'board',
      board: 'AKUEB & Federal Board',
      description:
        'Strong conceptual foundation in Physics, Chemistry, Mathematics, and Biology designed for high board scores.',
      image: '/assets/optimized/courses.webp',
      badge: 'Board Prep',
    },
    {
      id: 'hssc-intermediate',
      title: 'HSSC / Intermediate (Classes 11 & 12)',
      category: 'board',
      board: 'AKUEB & Pre-Engineering/Pre-Medical',
      description:
        'Rigorous intermediate coaching focusing on advanced problem-solving, derivations, and board excellence.',
      image: '/assets/optimized/notes.webp',
      badge: 'Intermediate',
    },
    {
      id: 'ecat-prep',
      title: 'ECAT Engineering Entry Test',
      category: 'entry',
      board: 'NUST, NED, FAST, UET',
      description:
        'High-speed mathematical shortcuts, conceptual physics problem drills, and extensive mock testing.',
      image: '/assets/optimized/formula.webp',
      badge: 'Entry Test',
    },
    {
      id: 'mdcat-prep',
      title: 'MDCAT Medical Entry Test',
      category: 'entry',
      board: 'DUHS, JSMU, National MDCAT',
      description:
        'In-depth biology and chemistry masterclasses aligned precisely with the latest PMDC syllabus guidelines.',
      image: '/assets/optimized/certified.webp',
      badge: 'Entry Test',
    },
  ];

  const visiblePrograms =
    selectedCategory === 'all'
      ? programsList
      : programsList.filter((program) => program.category === selectedCategory);

  return (
    <main className="bna-courses-page">
      <header className="bna-courses-header">
        <h1>Academic Programs</h1>
        <p>Targeted coaching built on conceptual clarity, structured notes, and past-paper mastery.</p>

        <div className="bna-filter-buttons" role="group" aria-label="Filter academic programs">
          <button
            type="button"
            className={`bna-filter-btn ${selectedCategory === 'all' ? 'active' : ''}`}
            onClick={() => setSelectedCategory('all')}
          >
            All Programs
          </button>
          <button
            type="button"
            className={`bna-filter-btn ${selectedCategory === 'board' ? 'active' : ''}`}
            onClick={() => setSelectedCategory('board')}
          >
            Board Exams (SSC/HSSC)
          </button>
          <button
            type="button"
            className={`bna-filter-btn ${selectedCategory === 'entry' ? 'active' : ''}`}
            onClick={() => setSelectedCategory('entry')}
          >
            Entry Tests (ECAT/MDCAT)
          </button>
        </div>
      </header>

      <section className="bna-courses-grid" aria-label="Programs list">
        {visiblePrograms.map((program) => (
          <article key={program.id} className="bna-course-card">
            <div className="bna-course-img-wrapper">
              <LazyImage
                src={program.image}
                alt={program.title}
                width="360"
                height="180"
                className="bna-course-img"
              />
              <span className="bna-course-badge">{program.badge}</span>
            </div>

            <div className="bna-course-content">
              <span className="bna-course-board">{program.board}</span>
              <h2>{program.title}</h2>
              <p>{program.description}</p>

              <div className="bna-course-footer">
                <Link to="/enrollment" className="bna-btn-primary">
                  Enroll Now
                </Link>
                <Link to="/contact" className="bna-text-link">
                  Inquire &rarr;
                </Link>
              </div>
            </div>
          </article>
        ))}
      </section>
    </main>
  );
}