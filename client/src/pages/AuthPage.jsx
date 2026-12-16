import React, { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { apiFetch } from '../services/api.js';

export default function AuthPage({ onAuthSuccess }) {
  const navigate = useNavigate();
  const location = useLocation();
  const redirectState = location.state || {};
  const redirectPath = redirectState.from || '/profile';
  const promptReason = redirectState.reason || null;

  const [mode, setMode] = useState(redirectState.initialMode || 'login'); // 'login' | 'register'
  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [registerForm, setRegisterForm] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    targetRole: 'AI Engineer',
    seniority: 'Junior / Middle',
    englishLevel: 'B2',
    bio: ''
  });
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const finishAuth = (data) => {
    onAuthSuccess(data, redirectState.vacancyId || null);
    navigate(redirectPath, { replace: true });
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(loginForm)
      });
      finishAuth(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError(null);
    if (registerForm.password.length < 6) {
      setError('Пароль має містити щонайменше 6 символів.');
      return;
    }
    if (registerForm.password !== registerForm.confirmPassword) {
      setError('Паролі не співпадають.');
      return;
    }

    setLoading(true);
    try {
      const data = await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: registerForm.name,
          email: registerForm.email,
          password: registerForm.password,
          targetRole: registerForm.targetRole,
          seniority: registerForm.seniority,
          englishLevel: registerForm.englishLevel,
          bio: registerForm.bio
        })
      });
      finishAuth(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      const data = await apiFetch('/api/auth/demo', { method: 'POST' });
      finishAuth(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: '520px', margin: '18px auto 0' }}>
      <div className="glass-card glass-card-strong">
        <div style={{ textAlign: 'center', marginBottom: '18px' }}>
          <span className="skill-category-tag">🔐 Авторизація SkyPrep</span>
          <h1 style={{ margin: '6px 0 6px', fontSize: '1.55rem', color: 'var(--heading-color)' }}>
            {mode === 'login' ? 'Вхід у кабінет кандидата' : 'Створення акаунта'}
          </h1>
          <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--slate-700)' }}>
            {promptReason ||
              'Увійдіть, щоб проходити адаптивні співбесіди, парсити власні вакансії та відстежувати прогрес скілів.'}
          </p>
        </div>

        {/* Перемикач Вхід / Реєстрація */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '8px',
            marginBottom: '18px',
            background: 'var(--surface-subtle)',
            padding: '5px',
            borderRadius: '12px',
            border: '1px solid var(--sky-200)'
          }}
        >
          <button
            type="button"
            className={mode === 'login' ? 'btn-primary' : 'btn-secondary'}
            style={{ justifyContent: 'center', border: 'none' }}
            onClick={() => {
              setMode('login');
              setError(null);
            }}
          >
            Вхід
          </button>
          <button
            type="button"
            className={mode === 'register' ? 'btn-primary' : 'btn-secondary'}
            style={{ justifyContent: 'center', border: 'none' }}
            onClick={() => {
              setMode('register');
              setError(null);
            }}
          >
            Реєстрація
          </button>
        </div>

        {error && (
          <div
            style={{
              background: 'var(--rose-100)',
              color: 'var(--rose-600)',
              padding: '10px 14px',
              borderRadius: '10px',
              fontSize: '0.86rem',
              fontWeight: 600,
              marginBottom: '14px'
            }}
          >
            ⚠️ {error}
          </div>
        )}

        {mode === 'login' ? (
          <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Email</label>
              <input
                className="input-field"
                type="email"
                placeholder="you@example.com"
                value={loginForm.email}
                onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                required
              />
            </div>

            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Пароль</label>
              <input
                className="input-field"
                type="password"
                placeholder="••••••"
                value={loginForm.password}
                onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                required
              />
            </div>

            <button
              type="submit"
              className="btn-primary"
              style={{ justifyContent: 'center', marginTop: '4px' }}
              disabled={loading}
            >
              {loading ? '⏳ Входимо...' : '🔑 Увійти'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegister} style={{ display: 'flex', flexDirection: 'column', gap: '11px' }}>
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Ім’я</label>
              <input
                className="input-field"
                placeholder="Ваше ім’я"
                value={registerForm.name}
                onChange={(e) => setRegisterForm({ ...registerForm, name: e.target.value })}
                required
              />
            </div>

            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Email</label>
              <input
                className="input-field"
                type="email"
                placeholder="you@example.com"
                value={registerForm.email}
                onChange={(e) => setRegisterForm({ ...registerForm, email: e.target.value })}
                required
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div>
                <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Пароль (від 6 символів)</label>
                <input
                  className="input-field"
                  type="password"
                  placeholder="••••••"
                  value={registerForm.password}
                  onChange={(e) => setRegisterForm({ ...registerForm, password: e.target.value })}
                  required
                />
              </div>
              <div>
                <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Повторіть пароль</label>
                <input
                  className="input-field"
                  type="password"
                  placeholder="••••••"
                  value={registerForm.confirmPassword}
                  onChange={(e) =>
                    setRegisterForm({ ...registerForm, confirmPassword: e.target.value })
                  }
                  required
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Напрямок</label>
                <select
                  className="select-field"
                  value={registerForm.targetRole}
                  onChange={(e) =>
                    setRegisterForm({ ...registerForm, targetRole: e.target.value })
                  }
                >
                  <option value="Backend Developer">Backend</option>
                  <option value="Fullstack Developer">Fullstack</option>
                  <option value="Data Scientist">Data Science</option>
                  <option value="AI Engineer">AI Engineer</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Грейд</label>
                <select
                  className="select-field"
                  value={registerForm.seniority}
                  onChange={(e) => setRegisterForm({ ...registerForm, seniority: e.target.value })}
                >
                  <option value="Junior">Junior</option>
                  <option value="Junior / Middle">Junior / Middle</option>
                  <option value="Middle">Middle</option>
                  <option value="Senior">Senior</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>English</label>
                <select
                  className="select-field"
                  value={registerForm.englishLevel}
                  onChange={(e) =>
                    setRegisterForm({ ...registerForm, englishLevel: e.target.value })
                  }
                >
                  <option value="B1">B1</option>
                  <option value="B1/B2">B1/B2</option>
                  <option value="B2">B2</option>
                  <option value="C1">C1</option>
                </select>
              </div>
            </div>

            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>
                Ваші навички (опціонально — автоматично додамо у профіль)
              </label>
              <textarea
                className="textarea-field"
                rows={2}
                placeholder="Наприклад: Python, Node.js, React, SQL, RAG..."
                value={registerForm.bio}
                onChange={(e) => setRegisterForm({ ...registerForm, bio: e.target.value })}
              />
            </div>

            <button
              type="submit"
              className="btn-primary"
              style={{ justifyContent: 'center', marginTop: '4px' }}
              disabled={loading}
            >
              {loading ? '⏳ Створюємо акаунт...' : '🚀 Зареєструватися'}
            </button>
          </form>
        )}

        <hr style={{ border: 'none', borderTop: '1px solid var(--sky-200)', margin: '18px 0 14px' }} />

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'center' }}>
          <button
            type="button"
            className="btn-secondary"
            style={{ width: '100%', justifyContent: 'center' }}
            onClick={handleDemoLogin}
            disabled={loading}
          >
            ✨ Швидкий демо-вхід (Анастасія • AI Engineer)
          </button>
          <Link
            to="/"
            style={{ fontSize: '0.84rem', color: 'var(--sky-700)', fontWeight: 600, textDecoration: 'none' }}
          >
            ← Повернутися до каталогу вакансій
          </Link>
        </div>
      </div>
    </div>
  );
}
