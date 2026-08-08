import { useEffect, useState } from 'react';
import { NavLink, Route, Routes } from 'react-router-dom';
import CheckerPage from './pages/CheckerPage.jsx';
import WinnersPage from './pages/WinnersPage.jsx';
import AboutPage from './pages/AboutPage.jsx';
import { fetchStatus } from './lib/api.js';
import { formatTimestamp } from './lib/format.js';

const OFFICIAL_URL = 'https://prize.ird.gov.np/';

export default function App() {
  const [status, setStatus] = useState(null);

  useEffect(() => {
    let active = true;
    fetchStatus().then((s) => {
      if (active) setStatus(s);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="app">
      <p className="banner">
        Unofficial, independent tool. Not affiliated with the Inland Revenue Department.
        Always confirm on{' '}
        <a href={OFFICIAL_URL} target="_blank" rel="noreferrer noopener">
          prize.ird.gov.np
        </a>
        .
      </p>

      <header className="site-header">
        <div className="site-header__inner">
          <h1 className="site-title">IRD Prize Coupon Checker</h1>
          <p className="site-subtitle">
            करदाता प्रोत्साहन उपहार कार्यक्रम — check your coupon numbers against published winners.
          </p>
          <nav className="nav">
            <NavLink to="/" end>
              Check coupons
            </NavLink>
            <NavLink to="/winners">Winners</NavLink>
            <NavLink to="/about">About</NavLink>
          </nav>
        </div>
      </header>

      <main>
        <Routes>
          <Route path="/" element={<CheckerPage />} />
          <Route path="/winners" element={<WinnersPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="*" element={<CheckerPage />} />
        </Routes>
      </main>

      <footer className="site-footer">
        <p>
          Results last updated:{' '}
          {status?.lastScrapedAt ? formatTimestamp(status.lastScrapedAt) : 'unknown'}
          {status?.winnerCount ? ` · ${status.winnerCount} winners stored` : ''}
        </p>
        <p>
          Data mirrored from{' '}
          <a href={OFFICIAL_URL} target="_blank" rel="noreferrer noopener">
            prize.ird.gov.np
          </a>
          . Prize claims must go through IRD&apos;s official process.
        </p>
      </footer>
    </div>
  );
}
