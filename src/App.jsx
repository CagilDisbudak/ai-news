import { lazy, Suspense } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar';
import MobileTabBar from './components/MobileTabBar';
import ScrollToTop from './components/ScrollToTop';
import ChatWidget from './components/ChatWidget';
import Footer from './components/Footer';
import BackToTop from './components/BackToTop';
import ErrorBoundary from './components/ErrorBoundary';
import OfflineBanner from './components/OfflineBanner';
import { PageSpinner } from './components/Skeletons';
import Home from './pages/Home';

const NewsDetail = lazy(() => import('./pages/NewsDetail'));
const Finance = lazy(() => import('./pages/Finance'));
const Sports = lazy(() => import('./pages/Sports'));
const Saved = lazy(() => import('./pages/Saved'));
const Team = lazy(() => import('./pages/Team'));
const Player = lazy(() => import('./pages/Player'));
const Match = lazy(() => import('./pages/Match'));
const NotFound = lazy(() => import('./pages/NotFound'));

// Kendi tam genişlik bantlarını çizen sayfalar; diğerleri ortak sayfa kabına girer
const isFullBleed = (path) => path === '/' || path === '/finans' || path === '/spor' || path.startsWith('/haber/');

function App() {
  const location = useLocation();
  const fullBleed = isFullBleed(location.pathname);

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:bg-hl focus:text-ink focus:px-4 focus:py-2 focus:font-bold"
      >
        İçeriğe geç
      </a>
      <ScrollToTop />
      <OfflineBanner />
      <Navbar />

      <main id="main-content" className={`flex-grow w-full ${fullBleed ? '' : 'wrap py-8 md:py-12'}`}>
        <ErrorBoundary key={location.pathname}>
          <Suspense fallback={<PageSpinner />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/haber/:id" element={<NewsDetail />} />
              <Route path="/finans" element={<Finance />} />
              <Route path="/spor" element={<Sports />} />
              <Route path="/spor/takim/:leagueId/:teamId" element={<Team />} />
              <Route path="/spor/oyuncu/:leagueId/:athleteId" element={<Player />} />
              <Route path="/spor/mac/:leagueId/:eventId" element={<Match />} />
              <Route path="/kaydedilenler" element={<Saved />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </main>

      <Footer />
      <BackToTop />
      <ChatWidget />
      <MobileTabBar />
    </>
  );
}

export default App;
