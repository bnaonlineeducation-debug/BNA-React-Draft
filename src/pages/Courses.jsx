import { useState, useMemo } from 'react';
import { INITIAL_PLAYLISTS } from '../data/coursesData';
import '../styles/Courses.css';

const GRADE_TABS = [
  { key: 'All Grades', sub: '' },
  { key: 'SSC I', sub: 'Grade 9' },
  { key: 'SSC II', sub: 'Grade 10' },
  { key: 'HSSC I', sub: 'Grade 11' },
  { key: 'HSSC II', sub: 'Grade 12' },
];

export default function Courses() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGrade, setSelectedGrade] = useState('All Grades');
  const [selectedSubject, setSelectedSubject] = useState('All Subjects');
  const [selectedChapter, setSelectedChapter] = useState('All Chapters');
  const [activePlaylist, setActivePlaylist] = useState(null);
  const [selectedLessonId, setSelectedLessonId] = useState(null);

  const subjects = useMemo(() => {
    const base =
      selectedGrade === 'All Grades'
        ? INITIAL_PLAYLISTS
        : INITIAL_PLAYLISTS.filter((p) => p.grade === selectedGrade);
    return ['All Subjects', ...Array.from(new Set(base.map((p) => p.subject)))];
  }, [selectedGrade]);

  const chapters = useMemo(() => {
    const base = INITIAL_PLAYLISTS.filter((p) => {
      const gradeOk = selectedGrade === 'All Grades' || p.grade === selectedGrade;
      const subjOk = selectedSubject === 'All Subjects' || p.subject === selectedSubject;
      return gradeOk && subjOk;
    });
    return ['All Chapters', ...Array.from(new Set(base.map((p) => p.chapter)))];
  }, [selectedGrade, selectedSubject]);

  const filteredPlaylists = useMemo(() => {
    return INITIAL_PLAYLISTS.filter((pl) => {
      const matchesGrade = selectedGrade === 'All Grades' || pl.grade === selectedGrade;
      const matchesSubject = selectedSubject === 'All Subjects' || pl.subject === selectedSubject;
      const matchesChapter = selectedChapter === 'All Chapters' || pl.chapter === selectedChapter;
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        pl.title.toLowerCase().includes(q) ||
        pl.subject.toLowerCase().includes(q) ||
        pl.chapter.toLowerCase().includes(q) ||
        pl.grade.toLowerCase().includes(q) ||
        pl.gradeLabel.toLowerCase().includes(q);

      return matchesGrade && matchesSubject && matchesChapter && matchesSearch;
    });
  }, [searchQuery, selectedGrade, selectedSubject, selectedChapter]);

  function handleGradeSelect(gradeKey) {
    setSelectedGrade(gradeKey);
    setSelectedSubject('All Subjects');
    setSelectedChapter('All Chapters');
  }

  function handleSubjectSelect(subj) {
    setSelectedSubject(subj);
    setSelectedChapter('All Chapters');
  }

  function handleResetFilters() {
    setSearchQuery('');
    setSelectedGrade('All Grades');
    setSelectedSubject('All Subjects');
    setSelectedChapter('All Chapters');
  }

  function openPlaylistModal(playlist) {
    setActivePlaylist(playlist);
    setSelectedLessonId(playlist.lessons?.[0]?.id || null);
  }

  const activeLesson =
    activePlaylist?.lessons?.find((l) => l.id === selectedLessonId) ||
    activePlaylist?.lessons?.[0] ||
    null;

  return (
    <main className="bna-crs-page">
      {/* Hero Section */}
      <section className="bna-crs-hero">
        <div className="bna-crs-container">
          <div className="bna-crs-badge">
            <i className="fa-brands fa-youtube" aria-hidden="true"></i>
            <span>Public Video Lectures</span>
          </div>

          <h1 className="bna-crs-hero-title">
            AKU-EB Video Lectures
            <br />
            for Classes 9–12
          </h1>

          <p className="bna-crs-hero-subtitle">
            Explore organized BNA video lectures and playlists without signing in. Lessons are
            arranged for structured learning, practice and exam preparation.
          </p>

          <div className="bna-crs-search-box">
            <i className="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chapter, subject or grade..."
              aria-label="Search chapter, subject or grade"
            />
          </div>

          {/* Summary Bar */}
          <div className="bna-crs-stats-bar">
            <div className="bna-crs-stat-cell">
              <strong>{INITIAL_PLAYLISTS.length}</strong>
              <span>Playlists</span>
            </div>
            <div className="bna-crs-stat-cell">
              <strong>{new Set(INITIAL_PLAYLISTS.map((p) => p.subject)).size}</strong>
              <span>Subjects</span>
            </div>
            <div className="bna-crs-stat-cell">
              <strong>100%</strong>
              <span>Public Access</span>
            </div>
          </div>
        </div>
      </section>

      {/* Grade Tabs + Subject/Chapter Filter Bar */}
      <section className="bna-crs-filters-sec">
        <div className="bna-crs-container">
          <div className="bna-crs-grade-bar" role="tablist" aria-label="Filter lectures by grade">
            {GRADE_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={selectedGrade === tab.key}
                className={`bna-crs-grade-btn ${selectedGrade === tab.key ? 'is-active' : ''}`}
                onClick={() => handleGradeSelect(tab.key)}
              >
                <strong>{tab.key}</strong>
                {tab.sub && <small>{tab.sub}</small>}
              </button>
            ))}
          </div>

          <div className="bna-crs-filter-card">
            <div className="bna-crs-filter-group">
              <label htmlFor="crs-subject">
                <i className="fa-solid fa-book" aria-hidden="true"></i> SUBJECT
              </label>
              <select
                id="crs-subject"
                value={selectedSubject}
                onChange={(e) => handleSubjectSelect(e.target.value)}
              >
                {subjects.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </div>

            <div className="bna-crs-filter-group">
              <label htmlFor="crs-chapter">
                <i className="fa-solid fa-layer-group" aria-hidden="true"></i> CHAPTER
              </label>
              <select
                id="crs-chapter"
                value={selectedChapter}
                onChange={(e) => setSelectedChapter(e.target.value)}
              >
                {chapters.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
            </div>

            <button type="button" className="bna-crs-reset-btn" onClick={handleResetFilters}>
              <i className="fa-solid fa-rotate-left" aria-hidden="true"></i> Reset Filters
            </button>
          </div>
        </div>
      </section>

      {/* Available Video Lectures Grid */}
      <section className="bna-crs-list-sec">
        <div className="bna-crs-container">
          <div className="bna-crs-list-head">
            <h2>Available Video Lectures</h2>
            <span>
              Showing {filteredPlaylists.length} of {INITIAL_PLAYLISTS.length} playlists
            </span>
          </div>

          {filteredPlaylists.length === 0 ? (
            <div className="bna-crs-empty">
              <i className="fa-solid fa-video-slash" aria-hidden="true"></i>
              <h3>No matching playlists found</h3>
              <p>Try clearing your search or resetting the grade, subject, and chapter filters.</p>
              <button type="button" className="bna-crs-reset-btn" onClick={handleResetFilters}>
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="bna-crs-grid">
              {filteredPlaylists.map((playlist) => (
                <article key={playlist.id} className="bna-crs-card">
                  <div className="bna-crs-thumb-wrap">
                    <img
                      src={playlist.thumbnailUrl}
                      alt={playlist.title}
                      className="bna-crs-thumb-img"
                      loading="lazy"
                    />
                  </div>

                  <div className="bna-crs-card-body">
                    <div className="bna-crs-tags">
                      <span className="bna-crs-tag-grade">{playlist.grade}</span>
                      <span className="bna-crs-tag-subject">{playlist.subject}</span>
                    </div>

                    <h3 className="bna-crs-card-title">{playlist.title}</h3>

                    <p className="bna-crs-card-desc">{playlist.description}</p>

                    <div className="bna-crs-card-meta">
                      <span>
                        <i className="fa-solid fa-video" aria-hidden="true"></i> {playlist.videoCount}{' '}
                        Videos
                      </span>
                      <span>
                        <i className="fa-regular fa-clock" aria-hidden="true"></i> {playlist.duration}
                      </span>
                      <span>
                        <i className="fa-regular fa-user" aria-hidden="true"></i> {playlist.instructor}
                      </span>
                    </div>

                    <button
                      type="button"
                      className="bna-crs-watch-btn"
                      onClick={() => openPlaylistModal(playlist)}
                    >
                      <i className="fa-solid fa-play" aria-hidden="true"></i> Watch Playlist
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Playlist Player Modal */}
      {activePlaylist && (
        <div
          className="bna-crs-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bna-playlist-modal-title"
          onClick={() => setActivePlaylist(null)}
        >
          <div className="bna-crs-modal" onClick={(e) => e.stopPropagation()}>
            <div className="bna-crs-modal-head">
              <div>
                <span className="bna-crs-tag-grade">
                  {activePlaylist.grade} • {activePlaylist.subject}
                </span>
                <h3 id="bna-playlist-modal-title">{activePlaylist.title}</h3>
              </div>
              <button
                type="button"
                className="bna-crs-modal-close"
                onClick={() => setActivePlaylist(null)}
                aria-label="Close playlist viewer"
              >
                <i className="fa-solid fa-xmark" aria-hidden="true"></i>
              </button>
            </div>

            <div className="bna-crs-modal-grid">
              <div className="bna-crs-player-pane">
                <img
                  src={activePlaylist.thumbnailUrl}
                  alt={activePlaylist.title}
                  className="bna-crs-player-preview"
                />
                <div className="bna-crs-now-playing">
                  <small>Selected Lesson</small>
                  <h4>{activeLesson ? activeLesson.title : activePlaylist.title}</h4>
                  <p>{activePlaylist.description}</p>
                  <a
                    href={activePlaylist.youtubePlaylistUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bna-crs-watch-btn"
                  >
                    <i className="fa-brands fa-youtube" aria-hidden="true"></i> Open Full Playlist on
                    YouTube
                  </a>
                </div>
              </div>

              <div className="bna-crs-lesson-list">
                <strong>
                  Playlist Lessons ({activePlaylist.lessons?.length || 0} featured •{' '}
                  {activePlaylist.videoCount} total)
                </strong>
                <ul>
                  {(activePlaylist.lessons || []).map((lesson, index) => (
                    <li key={lesson.id}>
                      <button
                        type="button"
                        className={`bna-crs-lesson-item ${
                          activeLesson?.id === lesson.id ? 'is-selected' : ''
                        }`}
                        onClick={() => setSelectedLessonId(lesson.id)}
                      >
                        <span className="bna-crs-lesson-num">{index + 1}</span>
                        <span className="bna-crs-lesson-title">{lesson.title}</span>
                        <small>{lesson.duration}</small>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}