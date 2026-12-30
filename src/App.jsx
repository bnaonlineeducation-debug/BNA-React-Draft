import { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Navbar from './BNAComponents/Navbar';
import Footer from './BNAComponents/Footer';
import ConstellationBg from './BNAComponents/ConstellationBg';
import GlassEnhancer from './BNAComponents/GlassEnhancer';
import BnaAiWidget from './BNAComponents/BnaAiWidget';
import LoadingScreen from './BNAComponents/LoadingScreen';
import { CartProvider } from './context/CartContext';
import Home from './pages/Home';
import Courses from './pages/Courses';
import Programs from './pages/Programs';
import Account from './pages/Account';
import Resources from './pages/Resources';
import Blueprint from './pages/Blueprint';
import Cart from './pages/Cart';
import BnaAiPage from './pages/BnaAiPage';
import './styles/variables.css';
import './styles/BnaAiWidget.css';
import PastPapers from './pages/PastPapers';
import AkuebHub from './pages/AkuebHub';
import SolvedPastPapers from './pages/SolvedPastPapers';
import NotFound from './pages/NotFound';
import Blog from './pages/Blog';
import About from './pages/About';
import Enrollment from './pages/Enrollment';
import StudentPortal from './pages/StudentPortal';
import TeacherPortal from './pages/TeacherPortal';
import AdminPortal from './pages/AdminPortal';
import EditorialStudio from './pages/EditorialStudio';
import LegalPage from './pages/LegalPage';
import SeoHead from './BNAComponents/SeoHead';
import './styles/Glass2027.css';

function AppShell() {
  const { pathname } = useLocation();
  const isFullAiPage = pathname === '/bna-ai';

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
      <GlassEnhancer />
      <ConstellationBg />
      <SeoHead />
      {!isFullAiPage && <Navbar />}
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
      {!isFullAiPage && <Footer />}
      {!isFullAiPage && <BnaAiWidget pathname={pathname} />}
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