import React, { useEffect, useState } from 'react';
import {
  HashRouter,
  Routes,
  Route,
  NavLink,
  Navigate,
  useLocation,
  useNavigate
} from 'react-router-dom';
import CloudParallax from './components/CloudParallax.jsx';
import DashboardProfilePage from './pages/DashboardProfilePage.jsx';
import VacanciesParserPage from './pages/VacanciesParserPage.jsx';
import InterviewTrainerPage from './pages/InterviewTrainerPage.jsx';
import RecruiterMeetPage from './pages/RecruiterMeetPage.jsx';
import RoadmapPage from './pages/RoadmapPage.jsx';
import CvAndReportsPage from './pages/CvAndReportsPage.jsx';
import GuestVacanciesPage from './pages/GuestVacanciesPage.jsx';
import AuthPage from './pages/AuthPage.jsx';
import {
  apiFetch,
  getStoredToken,
  setStoredToken,
  clearStoredToken,
  PUBLIC_FALLBACK_VACANCIES
} from './services/api.js';

function ProtectedRoute({ isAuthenticated, reason, children }) {
  const location = useLocation();
  if (!isAuthenticated) {
    return (
      <Navigate
        to="/auth"
        replace
        state={{
          from: location.pathname,
          reason:
            reason || 'Увійдіть або зареєструйтеся, щоб отримати доступ до цього розділу.'
        }}
      />
    );
  }
  return children;
}

function AppContent() {
  const navigate = useNavigate();
  const [appData, setAppData] = useState(null);
  const [publicVacancies, setPublicVacancies] = useState(PUBLIC_FALLBACK_VACANCIES);
  const [backendConnected, setBackendConnected] = useState(true);
  const [wakingServer, setWakingServer] = useState(false);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState(() => localStorage.getItem('skyprep_theme') || 'light');
  const [sessionConfig, setSessionConfig] = useState({
    mode: 'full_interview',
    skillId: 'ALL'
  });

  const isAuthenticated = Boolean(appData?.authenticated && appData?.user);

  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    localStorage.setItem('skyprep_theme', next);
  };

  // Синхронізуємо тему з <html>, <body> та theme-color браузера,
  // щоб на телефоні при гортанні ніколи не проглядав синій фон у нічній темі
  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('theme-dark', isDark);
    document.body.classList.toggle('theme-dark', isDark);
    let metaTheme = document.querySelector('meta[name="theme-color"]');
    if (!metaTheme) {
      metaTheme = document.createElement('meta');
      metaTheme.name = 'theme-color';
      document.head.appendChild(metaTheme);
    }
    metaTheme.content = isDark ? '#07112b' : '#1565c0';
  }, [theme]);

  const loadPublicCatalog = async () => {
    try {
      const data = await apiFetch('/api/public/catalog');
      if (Array.isArray(data?.vacancies) && data.vacancies.length > 0) {
        setPublicVacancies(data.vacancies);
      }
      setBackendConnected(true);
    } catch {
      setPublicVacancies(PUBLIC_FALLBACK_VACANCIES);
      setBackendConnected(false);
    }
  };

  const fetchAuthenticatedBootstrap = async (vacancyId = null) => {
    const query = vacancyId ? `?vacancyId=${encodeURIComponent(vacancyId)}` : '';
    const data = await apiFetch(`/api/bootstrap${query}`);
    setAppData(data);
    setBackendConnected(true);
    return data;
  };

  useEffect(() => {
    const wakeTimer = setTimeout(() => setWakingServer(true), 2500);
    const init = async () => {
      const token = getStoredToken();
      if (token) {
        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            await fetchAuthenticatedBootstrap();
            clearTimeout(wakeTimer);
            setWakingServer(false);
            setLoading(false);
            return;
          } catch (err) {
            if (err.status === 401) {
              clearStoredToken();
              break;
            }
            // Якщо Render прокидається або повертає тимчасовий 502/503 — повторюємо спробу перед виходом у гостьовий режим
            if (attempt < 2) {
              setWakingServer(true);
              await new Promise((r) => setTimeout(r, 2500));
            }
          }
        }
      }
      await loadPublicCatalog();
      clearTimeout(wakeTimer);
      setWakingServer(false);
      setLoading(false);
    };
    init();
    return () => clearTimeout(wakeTimer);
  }, []);

  const handleAuthSuccess = async (authResponse, targetVacancyId = null) => {
    if (authResponse?.token) {
      setStoredToken(authResponse.token);
    }
    setAppData(authResponse);
    setBackendConnected(true);

    if (targetVacancyId) {
      setSessionConfig({ mode: 'full_interview', skillId: 'ALL' });
      try {
        await fetchAuthenticatedBootstrap(targetVacancyId);
      } catch {
        // залишаємо вже завантажений стан
      }
    }
  };

  const handleLogout = async () => {
    clearStoredToken();
    setAppData(null);
    setSessionConfig({ mode: 'full_interview', skillId: 'ALL' });
    await loadPublicCatalog();
    navigate('/');
  };

  const handleTimeSimulation = async (daysOffset) => {
    if (!isAuthenticated) return;
    try {
      const data = await apiFetch('/api/time-simulation', {
        method: 'POST',
        body: JSON.stringify({
          daysOffset,
          vacancyId: appData.activeVacancyId
        })
      });
      setAppData(data);
    } catch (err) {
      if (err.status === 401) handleLogout();
    }
  };

  const handleSelectVacancy = async (vacancyId) => {
    if (!isAuthenticated) return;
    try {
      await fetchAuthenticatedBootstrap(vacancyId);
    } catch (err) {
      if (err.status === 401) handleLogout();
    }
  };

  if (loading) {
    return (
      <div className={`app-shell ${theme === 'dark' ? 'theme-dark' : ''}`}>
        <CloudParallax theme={theme} />
        <div className="main-container" style={{ textAlign: 'center', paddingTop: '120px' }}>
          <div className="glass-card" style={{ display: 'inline-block', padding: '32px 48px', maxWidth: '480px' }}>
            <h2 style={{ margin: '0 0 8px' }}>☁️ Завантаження SkyPrep...</h2>
            {wakingServer && (
              <p style={{ margin: '8px 0 0', fontSize: '0.88rem', color: 'var(--slate-700)' }}>
                ⏳ Прокидається сервер бекенду на Render (~15–25 секунд після паузи)...
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  const currentOffset = appData?.user?.simulatedDaysOffset || 0;

  return (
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
          {isAuthenticated && (
            <NavLink
              to="/profile"
              className={({ isActive }) => `nav-link-item ${isActive ? 'active' : ''}`}
            >
              🚩 Профіль
            </NavLink>
          )}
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
            📝 Тренування
          </NavLink>
          <NavLink
            to="/meet"
            className={({ isActive }) => `nav-link-item ${isActive ? 'active' : ''}`}
          >
            🎥 Співбесіда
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
          <button
            type="button"
            className="theme-toggle-btn"
            onClick={toggleTheme}
            title="Перемкнути денне / нічне зоряне небо"
          >
            {theme === 'dark' ? '☀️ День' : '🌙 Ніч (Зорі)'}
          </button>

          {isAuthenticated ? (
            <>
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

              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '6px 12px', fontSize: '0.82rem' }}
                onClick={handleLogout}
                title={`Вийти з акаунта (${appData.user.email})`}
              >
                🚪 Вийти ({appData.user.name.split(' ')[0]})
              </button>
            </>
          ) : (
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '7px 14px', fontSize: '0.82rem' }}
                onClick={() => navigate('/auth', { state: { initialMode: 'login' } })}
              >
                🔑 Увійти
              </button>
              <button
                type="button"
                className="btn-primary"
                style={{ padding: '7px 14px', fontSize: '0.82rem' }}
                onClick={() => navigate('/auth', { state: { initialMode: 'register' } })}
              >
                Реєстрація
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="main-container">
        <Routes>
          {/* Головна: гостям показує публічний каталог вакансій, авторизованим — профіль і скіли */}
          <Route
            path="/"
            element={
              isAuthenticated ? (
                <DashboardProfilePage
                  appData={appData}
                  onRefresh={setAppData}
                  onStartSkillSession={(cfg) => setSessionConfig(cfg)}
                />
              ) : (
                <GuestVacanciesPage
                  publicVacancies={publicVacancies}
                  backendConnected={backendConnected}
                />
              )
            }
          />

          <Route
            path="/auth"
            element={
              isAuthenticated ? (
                <Navigate to="/profile" replace />
              ) : (
                <AuthPage onAuthSuccess={handleAuthSuccess} />
              )
            }
          />

          <Route
            path="/vacancies"
            element={
              isAuthenticated ? (
                <VacanciesParserPage
                  appData={appData}
                  onRefresh={setAppData}
                  onSelectVacancy={handleSelectVacancy}
                  onStartVacancyInterview={(vacId) => {
                    handleSelectVacancy(vacId);
                    setSessionConfig({ mode: 'full_interview', skillId: 'ALL' });
                  }}
                />
              ) : (
                <GuestVacanciesPage
                  publicVacancies={publicVacancies}
                  backendConnected={backendConnected}
                />
              )
            }
          />

          <Route
            path="/profile"
            element={
              <ProtectedRoute
                isAuthenticated={isAuthenticated}
                reason="Увійдіть або зареєструйтеся, щоб переглядати свій профіль та матрицю скілів."
              >
                <DashboardProfilePage
                  appData={appData}
                  onRefresh={setAppData}
                  onStartSkillSession={(cfg) => setSessionConfig(cfg)}
                />
              </ProtectedRoute>
            }
          />

          <Route
            path="/interview"
            element={
              <ProtectedRoute
                isAuthenticated={isAuthenticated}
                reason="Увійдіть або зареєструйтеся, щоб проходити адаптивну технічну співбесіду та рухати флажки скілів."
              >
                <InterviewTrainerPage
                  appData={appData}
                  sessionConfig={sessionConfig}
                  onUpdateSessionConfig={setSessionConfig}
                  onSelectVacancy={handleSelectVacancy}
                  onRefresh={setAppData}
                />
              </ProtectedRoute>
            }
          />

          <Route
            path="/meet"
            element={
              <ProtectedRoute
                isAuthenticated={isAuthenticated}
                reason="Увійдіть або зареєструйтеся, щоб приєднатися до голосового міту з AI-рекрутером."
              >
                <RecruiterMeetPage
                  appData={appData}
                  onSelectVacancy={handleSelectVacancy}
                  onRefresh={setAppData}
                />
              </ProtectedRoute>
            }
          />

          <Route
            path="/roadmap"
            element={
              <ProtectedRoute
                isAuthenticated={isAuthenticated}
                reason="Увійдіть або зареєструйтеся, щоб побачити свою криву розвитку та персональний Roadmap."
              >
                <RoadmapPage
                  appData={appData}
                  onSelectVacancy={handleSelectVacancy}
                  onStartSkillSession={(cfg) => setSessionConfig(cfg)}
                />
              </ProtectedRoute>
            }
          />

          <Route
            path="/cv-builder"
            element={
              <ProtectedRoute
                isAuthenticated={isAuthenticated}
                reason="Увійдіть або зареєструйтеся, щоб згенерувати CV та звіт підтверджених скілів."
              >
                <CvAndReportsPage
                  appData={appData}
                  onRefresh={setAppData}
                  onSelectVacancy={handleSelectVacancy}
                />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <HashRouter>
      <AppContent />
    </HashRouter>
  );
}
