import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Navbar from './BNAComponents/Navbar';
import Footer from './BNAComponents/Footer';
import ConstellationBg from './BNAComponents/ConstellationBg';
import GlassEnhancer from './BNAComponents/GlassEnhancer';
import BnaAiWidget from './BNAComponents/BnaAiWidget';
import LoadingScreen from './BNAComponents/LoadingScreen';
import { CartProvider } from './context/CartContext';
import Home from './pages/Home';
import PastPapers from './pages/PastPapers';
import SeoHead from './BNAComponents/SeoHead';
import './styles/variables.css';
import './styles/BnaAiWidget.css';
import './styles/Glass2027.css';

// Lazy-load secondary and heavy portal routes so initial page loads stay fast
const Courses = lazy(() => import('./pages/Courses'));
const Programs = lazy(() => import('./pages/Programs'));
const Account = lazy(() => import('./pages/Account'));
const Resources = lazy(() => import('./pages/Resources'));
const Blueprint = lazy(() => import('./pages/Blueprint'));
const Cart = lazy(() => import('./pages/Cart'));
const BnaAiPage = lazy(() => import('./pages/BnaAiPage'));
const AkuebHub = lazy(() => import('./pages/AkuebHub'));
const SolvedPastPapers = lazy(() => import('./pages/SolvedPastPapers'));
const NotFound = lazy(() => import('./pages/NotFound'));
const Blog = lazy(() => import('./pages/Blog'));
const About = lazy(() => import('./pages/About'));
const Enrollment = lazy(() => import('./pages/Enrollment'));
const StudentPortal = lazy(() => import('./pages/StudentPortal'));
const TeacherPortal = lazy(() => import('./pages/TeacherPortal'));
const AdminPortal = lazy(() => import('./pages/AdminPortal'));
const EditorialStudio = lazy(() => import('./pages/EditorialStudio'));
const LegalPage = lazy(() => import('./pages/LegalPage'));

function AppShell() {
  const { pathname } = useLocation();
  const isFullAiPage = pathname === '/bna-ai';
  const isStudentJournal=pathname==='/account/student';

  // Ensure route transitions start at the top of the page
  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    document.documentElement.classList.toggle('bna-ai-route-active', isFullAiPage);
    document.body.classList.toggle('bna-ai-route-active', isFullAiPage);
    return () => {
      document.documentElement.classList.remove('bna-ai-route-active');
      document.body.classList.remove('bna-ai-route-active');
    };
  }, [isFullAiPage]);

  return (
    <>
      <LoadingScreen />
      {!isStudentJournal&&<GlassEnhancer />}
      {!isStudentJournal&&<ConstellationBg />}
      <SeoHead />
      {!isFullAiPage && !isStudentJournal && <Navbar />}
      <Suspense fallback={<div className="bna-route-fallback" aria-hidden="true" style={{ minHeight: '60vh' }} />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/courses" element={<Courses />} />
          <Route path="/programs" element={<Programs />} />
          <Route path="/blog" element={<Blog />} />
          <Route path="/blog/:slug" element={<Blog />} />
          <Route path="/about" element={<About />} />
          <Route path="/account" element={<Account />} />
          <Route path="/account/student" element={<StudentPortal />} />
          <Route path="/account/teacher" element={<TeacherPortal />} />
          <Route path="/account/admin" element={<AdminPortal />} />
          <Route path="/account/editorial" element={<EditorialStudio />} />
          <Route path="/resources" element={<Resources />} />
          <Route path="/akueb" element={<AkuebHub />} />
          <Route path="/solved-past-papers" element={<SolvedPastPapers />} />
          <Route path="/blueprints" element={<Blueprint />} />
          <Route path="/blueprint" element={<Navigate to="/blueprints" replace />} />
          <Route path="/past-papers" element={<PastPapers />} />
          <Route path="/past-papers/:gradeSlug" element={<PastPapers category="yearly" />} />
          <Route path="/past-papers/:gradeSlug/:subjectSlug" element={<PastPapers category="yearly" />} />
          <Route path="/model-papers" element={<Navigate to="/past-papers" replace />} />
          <Route path="/model-papers/:gradeSlug" element={<PastPapers category="model" />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/bna-ai" element={<BnaAiPage />} />
          <Route path="/enrollment" element={<Enrollment />} />
          <Route path="/privacy" element={<LegalPage type="privacy" />} />
          <Route path="/terms" element={<LegalPage type="terms" />} />
          <Route path="/cookies" element={<LegalPage type="cookies" />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      {!isFullAiPage && !isStudentJournal && <Footer />}
      {!isFullAiPage && !isStudentJournal && <BnaAiWidget key={/^\/account\/(student|teacher|editorial|admin)(?:\/|$)/.test(pathname) ? pathname : 'public-ai'} pathname={pathname} />}
    </>
  );
}

export default function App() {
  return (
    <CartProvider>
      <Router>
        <AppShell />
      </Router>
    </CartProvider>
  );
}