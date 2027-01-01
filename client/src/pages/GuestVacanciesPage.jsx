import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';

/**
 * Гостьова сторінка (доступна без входу):
 * Можна переглядати всі вакансії, напрямки та вимоги, а при бажанні тренуватися,
 * подати власну вакансію чи відкрити Roadmap — система веде на вхід/реєстрацію.
 */
export default function GuestVacanciesPage({ publicVacancies = [], backendConnected = true }) {
  const navigate = useNavigate();
  const [selectedTrack, setSelectedTrack] = useState('ALL');

  const filtered =
    selectedTrack === 'ALL'
      ? publicVacancies
      : publicVacancies.filter((v) => v.track === selectedTrack);

  const requireLoginToTrain = (vacancy) => {
    navigate('/auth', {
      state: {
        from: '/interview',
        vacancyId: vacancy?.id,
        reason: vacancy
          ? `Увійдіть або зареєструйтеся, щоб розпочати тренувальну співбесіду на позицію «${vacancy.title}».`
          : 'Увійдіть або зареєструйтеся, щоб тренуватися та зберігати прогрес скілів.'
      }
    });
  };

  return (
    <div>
      {/* Вітальний банер для гостей */}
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
          <div style={{ maxWidth: '700px' }}>
            <span className="skill-category-tag">☁️ SkyPrep • Адаптивна підготовка до ІТ-співбесід</span>
            <h1 style={{ margin: '6px 0 8px', fontSize: '1.75rem', color: 'var(--heading-color)' }}>
              Обирай вакансію та тренуй технічні скіли без стресу
            </h1>
            <p style={{ margin: 0, color: 'var(--slate-700)', fontSize: '0.94rem' }}>
              Переглядай вимоги реальних ІТ-напрямків (Backend, Fullstack, Data Science, AI Engineer). Щоб проходити адаптивні співбесіди, парсити власні вакансії та отримувати персональний Roadmap — увійди або створи профіль.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-primary"
              onClick={() => navigate('/auth', { state: { initialMode: 'login' } })}
            >
              🔑 Увійти
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => navigate('/auth', { state: { initialMode: 'register' } })}
            >
              ✨ Реєстрація
            </button>
          </div>
        </div>

        {!backendConnected && (
          <div
            style={{
              marginTop: '14px',
              padding: '9px 14px',
              borderRadius: '10px',
              background: 'var(--surface-subtle)',
              border: '1px solid var(--sky-200)',
              fontSize: '0.82rem',
              color: 'var(--slate-700)'
            }}
          >
            ℹ️ Відкрито статичний перегляд каталогу вакансій. Для входу та тренувань підключіть сервер (`npm run dev` локально або `VITE_API_URL` на Render.com).
          </div>
        )}
      </div>

      {/* Каталог вакансій */}
      <div className="glass-card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '18px',
            flexWrap: 'wrap',
            gap: '10px'
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: '1.2rem', color: 'var(--heading-color)' }}>
              💼 Доступні вакансії ({filtered.length})
            </h2>
            <span style={{ fontSize: '0.8rem', color: 'var(--slate-500)' }}>
              Перегляд відкритий для всіх • Тренування доступне після входу
            </span>
          </div>

          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {['ALL', 'Backend Developer', 'Fullstack Developer', 'Data Scientist', 'AI Engineer'].map(
              (track) => (
                <button
                  key={track}
                  type="button"
                  className={selectedTrack === track ? 'btn-primary' : 'btn-secondary'}
                  style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                  onClick={() => setSelectedTrack(track)}
                >
                  {track === 'ALL' ? 'Усі напрямки' : track}
                </button>
              )
            )}
          </div>
        </div>

        <div className="grid-2">
          {filtered.map((vac) => (
            <div key={vac.id} className="skill-flag-card">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  flexWrap: 'wrap',
                  gap: '10px'
                }}
              >
                <div style={{ minWidth: 0, flex: '1 1 200px' }}>
                  <span className="skill-category-tag">
                    {vac.track} • {vac.seniority}
                  </span>
                  <h3 style={{ margin: '4px 0', fontSize: '1.08rem', color: 'var(--heading-color)' }}>
                    {vac.title}
                  </h3>
                  <div style={{ fontSize: '0.8rem', color: 'var(--slate-500)' }}>
                    {vac.company} • English: {vac.englishLevel}
                  </div>
                </div>

                <span
                  className="status-pill claimed"
                  style={{ whiteSpace: 'nowrap', wordBreak: 'normal', flexShrink: 0 }}
                >
                  {vac.matchedQuestionIds?.length || 0}{'\u00A0'}завдань
                </span>
              </div>

              <p style={{ margin: '4px 0', fontSize: '0.86rem', color: 'var(--slate-700)' }}>
                {vac.description}
              </p>

              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {(vac.requiredSkills || []).map((rs) => (
                  <span key={rs.skillId} className="stage-chip">
                    {rs.name} ({rs.targetScore}%)
                  </span>
                ))}
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginTop: '8px',
                  gap: '10px',
                  flexWrap: 'wrap'
                }}
              >
                <span style={{ fontSize: '0.78rem', color: 'var(--slate-500)' }}>
                  🔒 Увійдіть, щоб перевірити свій Match Score
                </span>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => requireLoginToTrain(vac)}
                >
                  🎯 Тренуватись →
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Блок-запрошення для парсера власної вакансії */}
        <div
          style={{
            marginTop: '22px',
            padding: '18px 20px',
            borderRadius: '16px',
            background: 'var(--surface-subtle)',
            border: '1px dashed var(--sky-300)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px'
          }}
        >
          <div>
            <div style={{ fontWeight: 700, color: 'var(--heading-color)', marginBottom: '2px' }}>
              ✨ Хочеш завантажити власну вакансію у LLM-парсер?
            </div>
            <div style={{ fontSize: '0.84rem', color: 'var(--slate-700)' }}>
              Авторизуйся, встав текст будь-якої вакансії — і система автоматично збере скіли в JSON та підбере питання з бази.
            </div>
          </div>
          <button
            type="button"
            className="btn-secondary"
            onClick={() =>
              navigate('/auth', {
                state: {
                  from: '/vacancies',
                  reason: 'Увійдіть, щоб розпарсити власну вакансію через LLM та отримати персональний Match Score.'
                }
              })
            }
          >
            🔓 Увійти до парсера
          </button>
        </div>
      </div>
    </div>
  );
}
