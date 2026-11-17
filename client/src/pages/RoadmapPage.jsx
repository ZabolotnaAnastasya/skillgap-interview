import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import SkillFlagCard from '../components/SkillFlagCard.jsx';

export default function RoadmapPage({
  appData,
  onSelectVacancy,
  onStartSkillSession
}) {
  const navigate = useNavigate();
  const { vacancies = [], activeVacancyId, activeAnalysis, weeklyHistory = [] } = appData;

  const currentVacancy =
    vacancies.find((v) => v.id === activeVacancyId) || vacancies[0];

  const recommendations = activeAnalysis?.roadmapRecommendations || [];
  const [selectedStopIndex, setSelectedStopIndex] = useState(
    Math.max(0, weeklyHistory.length - 1)
  );

  // Точки зупинок на кривій: 4 тижні за останній місяць + фінальна ціль після Roadmap
  const projectedScore = activeAnalysis?.projectedMatchScore || 92;
  const stops = [
    ...weeklyHistory.map((w, idx) => ({
      ...w,
      x: 90 + idx * 190,
      y: 205 - Math.min(155, Math.max(25, (w.matchScore - 30) * 2.2))
    })),
    {
      id: 'target_goal',
      weekLabel: 'Цільовий рубіж',
      period: 'План на наступний спринт',
      isTargetGoal: true,
      avgMastery: projectedScore,
      matchScore: projectedScore,
      completedTasks: recommendations.length,
      verifiedSkillsCount: (weeklyHistory[weeklyHistory.length - 1]?.verifiedSkillsCount || 4) + recommendations.slice(0, 2).length,
      skillsImproved: recommendations.slice(0, 3).map((r) => `${r.skillName} (до ${r.targetScore}%)`),
      summary: 'Закриття ключових прогалин під обрану вакансію.',
      x: 90 + weeklyHistory.length * 190,
      y: 205 - Math.min(165, Math.max(30, (projectedScore - 30) * 2.2))
    }
  ];

  // Побудова плавної кривої Безьє через точки історії (до літачка) та пунктирної кривої вперед
  const currentStageIdx = Math.max(0, stops.findIndex((s) => s.isCurrentStage));
  const airplaneStop = stops[currentStageIdx] || stops[0];
  const targetStop = stops[stops.length - 1];

  const buildSmoothPath = (pts) => {
    if (pts.length < 2) return '';
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const midX = (p0.x + p1.x) / 2;
      d += ` C ${midX} ${p0.y}, ${midX} ${p1.y}, ${p1.x} ${p1.y}`;
    }
    return d;
  };

  const completedCurvePath = buildSmoothPath(stops.slice(0, currentStageIdx + 1));
  const futureCurvePath = buildSmoothPath(stops.slice(currentStageIdx));
  const activeStop = stops[selectedStopIndex] || airplaneStop;

  return (
    <div>
      {/* Верхній блок: Заголовок + Вибір вакансії */}
      <div className="glass-card" style={{ marginBottom: '20px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '14px'
          }}
        >
          <div>
            <span className="skill-category-tag">✈️ Історія розвитку та маршрут підготовки</span>
            <h1 style={{ margin: '4px 0 6px', fontSize: '1.55rem', color: 'var(--heading-color)' }}>
              Roadmap: Крива польоту за останній місяць
            </h1>
            <p style={{ margin: 0, color: 'var(--slate-700)', fontSize: '0.9rem' }}>
              Зупинки показують агреговані дані вашого прогресу по тижнях, поточний стейдж із літачком та наступні цілі.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <label style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--heading-color)' }}>
              Вакансія:
            </label>
            <select
              className="select-field"
              style={{ width: 'auto', minWidth: '250px' }}
              value={currentVacancy?.id || ''}
              onChange={(e) => onSelectVacancy(e.target.value)}
            >
              {vacancies.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.title} ({v.matchScore}%)
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* ВІЗУАЛЬНА КРИВА ПОЛЬОТУ З ЛІТАЧКОМ ТА ЗУПИНКАМИ ПО ТИЖНЯХ */}
      <div className="glass-card" style={{ marginBottom: '22px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '6px' }}>
          <h3 style={{ margin: 0, color: 'var(--heading-color)', fontSize: '1.08rem' }}>
            📈 Траєкторія росту (агреговано по тижнях за останній місяць)
          </h3>
          <span style={{ fontSize: '0.8rem', color: 'var(--slate-500)' }}>
            Натисніть на будь-яку зупинку на кривій, щоб переглянути тижневий звіт
          </span>
        </div>

        <div className="flight-roadmap-box">
          <svg
            className="flight-svg-canvas"
            viewBox="0 0 960 250"
            preserveAspectRatio="xMidYMid meet"
          >
            <defs>
              <linearGradient id="flightLineGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#38bdf8" />
                <stop offset="100%" stopColor="#0284c7" />
              </linearGradient>
              <linearGradient id="flightAreaGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="rgba(14, 165, 233, 0.28)" />
                <stop offset="100%" stopColor="rgba(14, 165, 233, 0.0)" />
              </linearGradient>
            </defs>

            {/* Горизонтальні лінії висоти (сітка) */}
            {[60, 115, 170, 215].map((gy, idx) => (
              <line
                key={idx}
                x1="40"
                y1={gy}
                x2="910"
                y2={gy}
                stroke="rgba(148, 163, 184, 0.22)"
                strokeDasharray="4 6"
              />
            ))}

            {/* Зафарбована область під пройденим маршрутом */}
            {completedCurvePath && (
              <path
                d={`${completedCurvePath} L ${airplaneStop.x} 225 L ${stops[0].x} 225 Z`}
                fill="url(#flightAreaGrad)"
              />
            )}

            {/* Пройдена крива за останній місяць */}
            <path
              d={completedCurvePath}
              fill="none"
              stroke="url(#flightLineGrad)"
              strokeWidth="5"
              strokeLinecap="round"
            />

            {/* Прогнозована пунктирна траєкторія вперед від літачка */}
            <path
              d={futureCurvePath}
              fill="none"
              stroke="#38bdf8"
              strokeWidth="3.5"
              strokeDasharray="8 8"
              opacity="0.8"
            />

            {/* Зупинки по тижнях */}
            {stops.map((st, idx) => {
              const isSelected = idx === selectedStopIndex;
              const isCurrent = Boolean(st.isCurrentStage);
              return (
                <g
                  key={st.id}
                  style={{ cursor: 'pointer' }}
                  onClick={() => setSelectedStopIndex(idx)}
                >
                  {/* Підсвітка обраної зупинки */}
                  {isSelected && (
                    <circle
                      cx={st.x}
                      cy={st.y}
                      r="20"
                      fill="rgba(14, 165, 233, 0.18)"
                    />
                  )}

                  <circle
                    cx={st.x}
                    cy={st.y}
                    r={isCurrent ? 11 : 8}
                    fill={st.isTargetGoal ? '#10b981' : isCurrent ? '#0284c7' : '#38bdf8'}
                    stroke="#ffffff"
                    strokeWidth="3"
                  />

                  {/* Позначка Match Score зверху над точкою */}
                  <text
                    x={st.x}
                    y={st.y - (isCurrent ? 38 : 16)}
                    textAnchor="middle"
                    fill="currentColor"
                    fontSize="13"
                    fontWeight="800"
                  >
                    {st.matchScore}%
                  </text>

                  {/* Підпис тижня знизу */}
                  <text
                    x={st.x}
                    y={238}
                    textAnchor="middle"
                    fill="currentColor"
                    fontSize="12"
                    fontWeight={isSelected || isCurrent ? '800' : '600'}
                  >
                    {st.weekLabel}
                  </text>
                </g>
              );
            })}

            {/* ЛІТАЧОК ✈️ на поточному стейджі */}
            {airplaneStop && (
              <g
                className="airplane-pulse-group"
                style={{ cursor: 'pointer' }}
                onClick={() => setSelectedStopIndex(currentStageIdx)}
              >
                <g transform={`translate(${airplaneStop.x - 18}, ${airplaneStop.y - 34}) rotate(-12 18 18)`}>
                  <circle cx="18" cy="18" r="17" fill="#0284c7" stroke="#ffffff" strokeWidth="2.5" />
                  <path
                    d="M10 20 L26 14 L22 25 L17 21 L13 24 L14 19 Z"
                    fill="#ffffff"
                  />
                  <path
                    d="M27 12L9 17.5L14.5 20L22.5 15L17 21.2L21.5 24.5L27 12Z"
                    fill="#ffffff"
                  />
                </g>
              </g>
            )}
          </svg>
        </div>

        {/* Деталі обраної тижневої зупинки */}
        {activeStop && (
          <div className="week-stops-grid">
            {stops.map((st, idx) => (
              <div
                key={st.id}
                className={`week-stop-card ${idx === selectedStopIndex ? 'active' : ''}`}
                onClick={() => setSelectedStopIndex(idx)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <span style={{ fontWeight: 800, fontSize: '0.9rem', color: 'var(--heading-color)' }}>
                    {st.isCurrentStage ? '✈️ ' : st.isTargetGoal ? '🎯 ' : '📍 '}
                    {st.weekLabel}
                  </span>
                  <span className="status-pill verified">{st.matchScore}% Match</span>
                </div>

                <div style={{ fontSize: '0.76rem', color: 'var(--slate-500)', marginBottom: '6px' }}>
                  {st.period} • Завдань: <strong>{st.completedTasks}</strong> • Верифіковано скілів:{' '}
                  <strong>{st.verifiedSkillsCount}</strong>
                </div>

                <p style={{ margin: '0 0 8px', fontSize: '0.82rem', color: 'var(--slate-700)' }}>
                  {st.summary}
                </p>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                  {(st.skillsImproved || []).map((tag) => (
                    <span key={tag} className="stage-chip" style={{ fontSize: '0.73rem' }}>
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Нижній блок: Що варто довчити далі (Наступні зупинки маршруту) */}
      <div className="glass-card">
        <h3 style={{ margin: '0 0 14px', color: 'var(--heading-color)' }}>
          🎯 Що варто довчити для максимального покращення кандидатури
        </h3>

        {recommendations.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '24px' }}>
            <h3 style={{ color: 'var(--emerald-600)' }}>
              Усі ключові скіли для цієї вакансії вже підтверджено!
            </h3>
            <button type="button" className="btn-primary" onClick={() => navigate('/cv-builder')}>
              Перейти до CV
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {recommendations.map((item, idx) => (
              <div
                key={item.skillId}
                style={{
                  background: 'var(--surface-subtle)',
                  border: '1px solid var(--sky-200)',
                  borderRadius: '16px',
                  padding: '16px'
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '10px',
                    marginBottom: '12px'
                  }}
                >
                  <div style={{ fontWeight: 800, fontSize: '1.02rem', color: 'var(--heading-color)' }}>
                    Крок #{idx + 1}: {item.skillName}
                  </div>
                  <span className="status-pill verified">
                    +{item.potentialMatchGainPercent}% до Match Score
                  </span>
                </div>

                <div className="grid-2" style={{ alignItems: 'center' }}>
                  {/* Перевикористання <SkillFlagCard /> — Місце #4 */}
                  <SkillFlagCard
                    skillName={item.skillName}
                    category={item.category}
                    masteryScore={item.currentMastery}
                    approvalThreshold={item.targetScore}
                    status={item.status}
                    passedTest={item.passedStages?.test}
                    passedTheory={item.passedStages?.theory}
                    passedCoding={item.passedStages?.coding}
                    knowledgeGaps={item.knowledgeGaps}
                  />

                  <div>
                    <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--heading-color)', marginBottom: '6px' }}>
                      {item.actionLabel}
                    </div>
                    <ul style={{ margin: '0 0 12px', paddingLeft: '18px', fontSize: '0.82rem', color: 'var(--slate-700)' }}>
                      {(item.recommendedSubtopics || []).map((sub) => (
                        <li key={sub}>{sub}</li>
                      ))}
                    </ul>
                    <button
                      type="button"
                      className={
                        item.actionType === 'seasonal_reverify' ? 'btn-amber' : 'btn-primary'
                      }
                      onClick={() => {
                        onStartSkillSession({
                          skillId: item.skillId,
                          mode:
                            item.actionType === 'seasonal_reverify'
                              ? 'seasonal_reverify'
                              : 'full_interview'
                        });
                        navigate('/interview');
                      }}
                    >
                      {item.actionType === 'seasonal_reverify'
                        ? '🔄 Пройти сезонний тест'
                        : '🎯 Тренувати скіл'}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
