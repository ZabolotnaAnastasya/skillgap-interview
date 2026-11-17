import React, { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, NavLink } from 'react-router-dom';
import CloudParallax from './components/CloudParallax.jsx';
import DashboardProfilePage from './pages/DashboardProfilePage.jsx';
import VacanciesParserPage from './pages/VacanciesParserPage.jsx';
import InterviewTrainerPage from './pages/InterviewTrainerPage.jsx';
import RoadmapPage from './pages/RoadmapPage.jsx';
import CvAndReportsPage from './pages/CvAndReportsPage.jsx';

export default function App() {
  const [appData, setAppData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState(() => localStorage.getItem('skyprep_theme') || 'light');
  const [sessionConfig, setSessionConfig] = useState({
    mode: 'full_interview',
    skillId: 'ALL'
  });

  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    localStorage.setItem('skyprep_theme', next);
  };

  const fetchBootstrap = async (vacancyId = null) => {
    try {
      const query = vacancyId ? `?vacancyId=${encodeURIComponent(vacancyId)}` : '';
      const res = await fetch(`/api/bootstrap${query}`);
      const data = await res.json();
      setAppData(data);
    } catch (err) {
      console.error('Failed to load bootstrap state:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBootstrap();
  }, []);

  const handleTimeSimulation = async (daysOffset) => {
    if (!appData?.user) return;
    const res = await fetch('/api/time-simulation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: appData.user.id,
        daysOffset,
        vacancyId: appData.activeVacancyId
      })
    });
    const data = await res.json();
    setAppData(data);
  };

  const handleSelectVacancy = async (vacancyId) => {
    await fetchBootstrap(vacancyId);
  };

  if (loading || !appData) {
    return (
      <div className={`app-shell ${theme === 'dark' ? 'theme-dark' : ''}`}>
        <CloudParallax theme={theme} />
        <div className="main-container" style={{ textAlign: 'center', paddingTop: '120px' }}>
          <div className="glass-card" style={{ display: 'inline-block', padding: '32px 48px' }}>
            <h2 style={{ margin: '0 0 8px' }}>☁️ Завантаження SkyPrep...</h2>
          </div>
        </div>
      </div>
    );
  }

  const currentOffset = appData.user?.simulatedDaysOffset || 0;

  return (
    <BrowserRouter>
      <div className={`app-shell ${theme === 'dark' ? 'theme-dark' : ''}`}>
        <CloudParallax theme={theme} />

        <header className="top-navbar">
          <NavLink to="/" className="brand-logo">
            <span className="brand-icon">{theme === 'dark' ? '🌙' : '☁️'}</span>
            <div>
              <div>SkyPrep</div>
              <div style={{ fontSize: '0.68rem', fontWeight: 600, color: 'var(--sky-600)' }}>
                Тренажер співбесід
              </div>
            </div>
          </NavLink>

          <nav className="nav-links">
            <NavLink
              to="/"
              end
              className={({ isActive }) => `nav-link-item ${isActive ? 'active' : ''}`}
            >
              🚩 Профіль
            </NavLink>
            <NavLink
              to="/vacancies"
              className={({ isActive }) => `nav-link-item ${isActive ? 'active' : ''}`}
            >
              💼 Вакансії
            </NavLink>
            <NavLink
              to="/interview"
              className={({ isActive }) => `nav-link-item ${isActive ? 'active' : ''}`}
            >
              🎯 Співбесіда
            </NavLink>
            <NavLink
              to="/roadmap"
              className={({ isActive }) => `nav-link-item ${isActive ? 'active' : ''}`}
            >
              ✈️ Roadmap
            </NavLink>
            <NavLink
              to="/cv-builder"
              className={({ isActive }) => `nav-link-item ${isActive ? 'active' : ''}`}
            >
              📄 CV & Звіти
            </NavLink>
          </nav>

          <div className="navbar-controls">
            {/* Перемикач теми: Денне небо (хмари) / Нічне небо (золоті зорі під рухомими хмарами) */}
            <button
              type="button"
              className="theme-toggle-btn"
              onClick={toggleTheme}
              title="Перемкнути денне / нічне зоряне небо"
            >
              {theme === 'dark' ? '☀️ День' : '🌙 Ніч (Зорі)'}
            </button>

            <div className="time-sim-bar" title="Перевірка забування та сезонного тесту">
              <span style={{ fontWeight: 700, color: 'var(--heading-color)' }}>⏳</span>
              {[
                { days: 0, label: 'Зараз' },
                { days: 30, label: '+30д' },
                { days: 95, label: '+Сезон' }
              ].map((btn) => (
                <button
                  key={btn.days}
                  type="button"
                  className={`time-sim-btn ${currentOffset === btn.days ? 'active' : ''}`}
                  onClick={() => handleTimeSimulation(btn.days)}
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>
        </header>

        <main className="main-container">
          <Routes>
            <Route
              path="/"
              element={
                <DashboardProfilePage
                  appData={appData}
                  onRefresh={setAppData}
                  onStartSkillSession={(cfg) => setSessionConfig(cfg)}
                />
              }
            />
            <Route
              path="/vacancies"
              element={
                <VacanciesParserPage
                  appData={appData}
                  onRefresh={setAppData}
                  onSelectVacancy={handleSelectVacancy}
                  onStartVacancyInterview={(vacId) => {
                    handleSelectVacancy(vacId);
                    setSessionConfig({ mode: 'full_interview', skillId: 'ALL' });
                  }}
                />
              }
            />
            <Route
              path="/interview"
              element={
                <InterviewTrainerPage
                  appData={appData}
                  sessionConfig={sessionConfig}
                  onUpdateSessionConfig={setSessionConfig}
                  onRefresh={setAppData}
                />
              }
            />
            <Route
              path="/roadmap"
              element={
                <RoadmapPage
                  appData={appData}
                  onSelectVacancy={handleSelectVacancy}
                  onStartSkillSession={(cfg) => setSessionConfig(cfg)}
                />
              }
            />
            <Route path="/cv-builder" element={<CvAndReportsPage appData={appData} />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
