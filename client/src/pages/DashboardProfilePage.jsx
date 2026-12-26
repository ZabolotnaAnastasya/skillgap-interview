import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import SkillFlagCard from '../components/SkillFlagCard.jsx';
import { apiFetch } from '../services/api.js';

export default function DashboardProfilePage({ appData, onRefresh, onStartSkillSession }) {
  const navigate = useNavigate();
  const { user, userSkills = [], skillsCatalog = [], activeAnalysis, vacancies = [], activeVacancyId } = appData;

  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    targetRole: user?.targetRole || 'AI Engineer',
    seniority: user?.seniority || 'Junior / Middle',
    englishLevel: user?.englishLevel || 'B2',
    bio: user?.bio || ''
  });
  const [selectedNewSkillId, setSelectedNewSkillId] = useState('');
  const [customSkillName, setCustomSkillName] = useState('');
  const [customSkillCategory, setCustomSkillCategory] = useState('Custom');
  const [isAddingCustomSkill, setIsAddingCustomSkill] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null);

  useEffect(() => {
    if (user) {
      setProfileForm({
        name: user.name || '',
        targetRole: user.targetRole || 'AI Engineer',
        seniority: user.seniority || 'Junior / Middle',
        englishLevel: user.englishLevel || 'B2',
        bio: user.bio || ''
      });
    }
  }, [user?.id]);

  const verifiedCount = userSkills.filter((s) => s.effectiveStatus === 'verified').length;
  const needsReverifyCount = userSkills.filter((s) => s.effectiveStatus === 'needs_reverification').length;
  const claimedCount = userSkills.filter((s) => s.effectiveStatus === 'claimed').length;

  const activeVacancy = vacancies.find((v) => v.id === activeVacancyId) || vacancies[0];

  const unclaimedSkills = skillsCatalog.filter(
    (sc) => !userSkills.some((us) => us.skillId === sc.id)
  );

  const handleSaveProfile = async (extractFromBio = false) => {
    try {
      const data = await apiFetch('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({
          ...profileForm,
          extractFromBio
        })
      });
      onRefresh(data);
      setStatusMessage(data.extractedSkillsMessage || 'Профіль збережено.');
    } catch (err) {
      setStatusMessage('Помилка збереження: ' + err.message);
    }
  };

  const handleClaimSkill = async () => {
    if (!selectedNewSkillId) return;
    try {
      const data = await apiFetch('/api/skills/claim', {
        method: 'POST',
        body: JSON.stringify({
          skillId: selectedNewSkillId,
          initialEstimate: 48
        })
      });
      onRefresh(data);
      setSelectedNewSkillId('');
      setStatusMessage('Скіл додано у ваш список.');
    } catch (err) {
      setStatusMessage('Помилка додавання скіла: ' + err.message);
    }
  };

  const handleCreateCustomSkill = async (e) => {
    e.preventDefault();
    const clean = customSkillName.trim();
    if (clean.length < 2) return;
    setIsAddingCustomSkill(true);
    try {
      const data = await apiFetch('/api/skills/custom', {
        method: 'POST',
        body: JSON.stringify({
          name: clean,
          category: customSkillCategory,
          initialEstimate: 48
        })
      });
      onRefresh(data);
      setCustomSkillName('');
      setStatusMessage(`Власний скіл «${data.createdSkill?.name || clean}» створено та додано у ваш профіль!`);
    } catch (err) {
      setStatusMessage('Помилка створення власного скіла: ' + err.message);
    } finally {
      setIsAddingCustomSkill(false);
    }
  };

  return (
    <div>
      {/* Вітальний банер */}
      <div className="glass-card" style={{ marginBottom: '22px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '16px'
          }}
        >
          <div>
            <span className="skill-category-tag">
              {user?.targetRole} • {user?.seniority}
            </span>
            <h1 style={{ margin: '4px 0 6px', fontSize: '1.65rem', color: 'var(--heading-color)' }}>
              Привіт, {user?.name}!
            </h1>
            <p style={{ margin: 0, color: 'var(--slate-700)', maxWidth: '680px', fontSize: '0.92rem' }}>
              Тренуйся проходити технічні співбесіди, рухай флажки скілів за поріг 75% та підтримуй знання у тонусі щосезону.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-primary"
              onClick={() => navigate('/interview')}
            >
              🎯 Почати співбесіду
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => navigate('/vacancies')}
            >
              📄 Завантажити вакансію
            </button>
          </div>
        </div>
      </div>

      {/* 4 плитки статистики */}
      <div className="grid-4-stats">
        <div className="stat-tile">
          <span className="stat-tile-label">Підтверджені скіли</span>
          <span className="stat-tile-value" style={{ color: 'var(--emerald-600)' }}>
            {verifiedCount} / {userSkills.length}
          </span>
          <span style={{ fontSize: '0.78rem', color: 'var(--slate-500)' }}>
            Рівень ≥ 75% (Тест + Теорія + Код)
          </span>
        </div>

        <div className="stat-tile">
          <span className="stat-tile-label">Сезонна перевірка</span>
          <span
            className="stat-tile-value"
            style={{ color: needsReverifyCount > 0 ? 'var(--amber-600)' : 'var(--sky-700)' }}
          >
            {needsReverifyCount}
          </span>
          <span style={{ fontSize: '0.78rem', color: 'var(--slate-500)' }}>
            {needsReverifyCount > 0 ? 'Потрібен експрес-тест 🔄' : 'Усі скіли актуальні'}
          </span>
        </div>

        <div className="stat-tile">
          <span className="stat-tile-label">Match Score</span>
          <span className="stat-tile-value">{activeAnalysis?.currentMatchScore || 0}%</span>
          <span style={{ fontSize: '0.78rem', color: 'var(--slate-500)' }}>
            {activeVacancy?.title || user?.targetRole}
          </span>
        </div>

        <div className="stat-tile">
          <span className="stat-tile-label">Після Roadmap</span>
          <span className="stat-tile-value" style={{ color: 'var(--sky-600)' }}>
            {activeAnalysis?.projectedMatchScore || 0}%
          </span>
          <span style={{ fontSize: '0.78rem', color: 'var(--slate-500)' }}>
            В процесі: {claimedCount} скілів
          </span>
        </div>
      </div>

      {statusMessage && (
        <div
          className="glass-card"
          style={{
            marginBottom: '18px',
            padding: '10px 16px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}
        >
          <span style={{ fontWeight: 600 }}>{statusMessage}</span>
          <button
            type="button"
            className="btn-secondary"
            style={{ padding: '4px 10px' }}
            onClick={() => setStatusMessage(null)}
          >
            ✕
          </button>
        </div>
      )}

      {/* Основна сітка: Профіль ліворуч, Скіли праворуч */}
      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div className="glass-card">
          <div style={{ marginBottom: '14px' }}>
            <h3 style={{ margin: 0, color: 'var(--heading-color)' }}>👤 Профіль кандидата</h3>
            <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: 'var(--slate-500)' }}>
              {user?.email}
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Ім’я</label>
              <input
                className="input-field"
                value={profileForm.name}
                onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
              />
            </div>

            <div className="form-grid-3">
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Напрямок</label>
                <select
                  className="select-field"
                  value={profileForm.targetRole}
                  onChange={(e) => setProfileForm({ ...profileForm, targetRole: e.target.value })}
                >
                  <option value="Backend Developer">Backend Developer</option>
                  <option value="Fullstack Developer">Fullstack Developer</option>
                  <option value="Data Scientist">Data Scientist</option>
                  <option value="AI Engineer">AI Engineer</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Грейд</label>
                <select
                  className="select-field"
                  value={profileForm.seniority}
                  onChange={(e) => setProfileForm({ ...profileForm, seniority: e.target.value })}
                >
                  <option value="Junior">Junior</option>
                  <option value="Junior / Middle">Junior / Middle</option>
                  <option value="Middle">Middle</option>
                  <option value="Senior">Senior</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>English</label>
                <select
                  className="select-field"
                  value={profileForm.englishLevel}
                  onChange={(e) => setProfileForm({ ...profileForm, englishLevel: e.target.value })}
                >
                  <option value="B1">B1</option>
                  <option value="B1/B2">B1/B2</option>
                  <option value="B2">B2</option>
                  <option value="C1">C1</option>
                </select>
              </div>
            </div>

            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                Про себе / Навички з резюме
              </label>
              <textarea
                className="textarea-field"
                rows={3}
                placeholder="Напишіть технології, з якими працювали..."
                value={profileForm.bio}
                onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
              />
            </div>

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-primary"
                onClick={() => handleSaveProfile(false)}
              >
                Зберегти
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => handleSaveProfile(true)}
              >
                ✨ Розпізнати скіли з тексту
              </button>
            </div>

            <hr style={{ border: 'none', borderTop: '1px solid var(--sky-200)', margin: '6px 0' }} />

            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                Додати скіл із каталогу
              </label>
              <div className="inline-action-row" style={{ marginTop: '6px' }}>
                <select
                  className="select-field"
                  style={{ flex: '1 1 200px' }}
                  value={selectedNewSkillId}
                  onChange={(e) => setSelectedNewSkillId(e.target.value)}
                >
                  <option value="">Оберіть скіл...</option>
                  {unclaimedSkills.map((s) => (
                    <option key={s.id} value={s.id}>
                      [{s.category}] {s.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={!selectedNewSkillId}
                  onClick={handleClaimSkill}
                >
                  + Додати
                </button>
              </div>
            </div>

            <form onSubmit={handleCreateCustomSkill}>
              <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                ✨ Або створити власний скіл (будь-яка технологія)
              </label>
              <div className="inline-action-row" style={{ marginTop: '6px' }}>
                <input
                  type="text"
                  className="input-field"
                  style={{ flex: '1 1 180px' }}
                  placeholder="Напр., dbt, Snowflake, Power BI, FastAPI..."
                  value={customSkillName}
                  onChange={(e) => setCustomSkillName(e.target.value)}
                />
                <select
                  className="select-field"
                  style={{ flex: '0 1 140px' }}
                  value={customSkillCategory}
                  onChange={(e) => setCustomSkillCategory(e.target.value)}
                >
                  <option value="Custom">Власний</option>
                  <option value="Data Science">Data Science</option>
                  <option value="AI Engineering">AI Engineering</option>
                  <option value="Backend">Backend</option>
                  <option value="Fullstack">Fullstack</option>
                  <option value="IT English">IT English</option>
                </select>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={isAddingCustomSkill || customSkillName.trim().length < 2}
                >
                  {isAddingCustomSkill ? '⏳...' : '+ Створити'}
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Блок 2: Мої скіли */}
        <div className="glass-card">
          <div style={{ marginBottom: '12px' }}>
            <h3 style={{ margin: 0, color: 'var(--heading-color)' }}>🚩 Мої скіли</h3>
            <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: 'var(--slate-500)' }}>
              Поріг затвердження — 75%
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {userSkills.map((sk) => (
              <SkillFlagCard
                key={sk.id}
                skillName={sk.skillName}
                category={sk.category}
                masteryScore={sk.effectiveMasteryScore}
                approvalThreshold={sk.approvalThreshold}
                status={sk.effectiveStatus}
                forgottenPoints={sk.forgottenPoints}
                seasonConfirmations={sk.seasonConfirmations}
                daysUntilSeasonExpiry={sk.daysUntilSeasonExpiry}
                passedTest={sk.passedTest}
                passedTheory={sk.passedTheory}
                passedCoding={sk.passedCoding}
                knowledgeGaps={sk.knowledgeGaps}
                actionLabel={
                  sk.effectiveStatus === 'needs_reverification'
                    ? '🔄 Сезонний тест'
                    : sk.effectiveStatus === 'verified'
                    ? '⚡ Практикувати'
                    : '🎯 Підтвердити'
                }
                onAction={() => {
                  onStartSkillSession({
                    skillId: sk.skillId,
                    mode:
                      sk.effectiveStatus === 'needs_reverification'
                        ? 'seasonal_reverify'
                        : 'full_interview'
                  });
                  navigate('/interview');
                }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
