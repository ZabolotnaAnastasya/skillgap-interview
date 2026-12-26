import React, { useState } from 'react';
import SkillFlagCard from '../components/SkillFlagCard.jsx';

export default function CvAndReportsPage({ appData }) {
  const {
    user,
    userSkills = [],
    skillsCatalog = [],
    cvData,
    vacancies = [],
    activeVacancyId,
    activeAnalysis,
    interviewHistory = []
  } = appData;
  const [customSummary, setCustomSummary] = useState('');

  const targetVacancy =
    vacancies.find((v) => v.id === activeVacancyId) || vacancies[0];

  const skillNameById = new Map(skillsCatalog.map((s) => [s.id, s.name]));
  const modeLabelMap = {
    full_interview: '📝 Тренування',
    case_study: '📊 Бізнес-кейс',
    seasonal_reverify: '🔄 Сезонний тест',
    recruiter_meet: '🎥 Співбесіда (Міт)'
  };

  const generatedCv = cvData?.generatedCv || {};
  const recommendations = cvData?.recommendations || [];
  const verifiedSkills = userSkills.filter((s) => s.effectiveStatus === 'verified');

  const handleDownloadJson = () => {
    const payload = {
      generatedAt: new Date().toISOString(),
      candidate: user,
      targetVacancy: targetVacancy?.title,
      matchScore: activeAnalysis?.currentMatchScore,
      cv: {
        ...generatedCv,
        summary: customSummary || generatedCv.summary
      },
      skillsReport: userSkills
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `CV_and_Skill_Report_${(user?.name || 'Candidate').replace(/\s+/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ width: '100%', maxWidth: '100%' }}>
      {/* Заголовок та кнопки експорту / друку */}
      <div className="glass-card no-print" style={{ marginBottom: '20px' }}>
        <div className="page-header-row">
          <div style={{ minWidth: 0, flex: '1 1 260px' }}>
            <span className="skill-category-tag">Резюме та звітність</span>
            <h1 style={{ margin: '4px 0 6px', fontSize: '1.55rem', color: 'var(--heading-color)' }}>
              Генератор CV та Звіт скілів
            </h1>
            <p style={{ margin: 0, color: 'var(--slate-700)', maxWidth: '100%', fontSize: '0.9rem' }}>
              Рекомендації для резюме та автоматично сформоване CV на основі ваших підтверджених навичок.
            </p>
          </div>

          <div className="inline-action-row" style={{ gap: '10px' }}>
            <button type="button" className="btn-primary" onClick={() => window.print()}>
              🖨️ Друк / PDF
            </button>
            <button type="button" className="btn-secondary" onClick={handleDownloadJson}>
              📥 JSON-профіль
            </button>
          </div>
        </div>
      </div>

      <div className="grid-2" style={{ alignItems: 'start', marginBottom: '20px' }}>
        {/* Ліва колонка: Рекомендації для покращення CV */}
        <div className="glass-card no-print">
          <h3 style={{ margin: '0 0 14px', color: 'var(--heading-color)' }}>
            💡 Персональні рекомендації для написання CV
          </h3>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', width: '100%' }}>
            {recommendations.map((rec, index) => (
              <div key={index} className={`cv-rec-card rec-${rec.type || 'structure'}`}>
                <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--heading-color)', marginBottom: '4px' }}>
                  {rec.type === 'strength' && '✅ '}
                  {rec.type === 'warning' && '🔄 '}
                  {rec.type === 'ats_keyword' && '🎯 '}
                  {rec.type === 'structure' && '📐 '}
                  {rec.title}
                </div>
                <div style={{ fontSize: '0.84rem', color: 'var(--slate-700)' }}>{rec.detail}</div>
              </div>
            ))}
          </div>

          <div style={{ marginTop: '18px', width: '100%' }}>
            <label style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--heading-color)' }}>
              Відредагувати Summary для CV перед друком (опціонально):
            </label>
            <textarea
              className="textarea-field"
              rows={3}
              style={{ marginTop: '6px' }}
              placeholder={generatedCv.summary}
              value={customSummary}
              onChange={(e) => setCustomSummary(e.target.value)}
            />
          </div>
        </div>

        {/* Права колонка: Згенерована базова версія CV (Друкована форма #1) */}
        <div className="glass-card glass-card-strong">
          <div
            className="page-header-row"
            style={{
              borderBottom: '2px solid var(--sky-500)',
              paddingBottom: '14px',
              marginBottom: '16px',
              alignItems: 'flex-start',
              gap: '10px'
            }}
          >
            <div style={{ minWidth: 0, flex: '1 1 200px' }}>
              <span className="skill-category-tag">GENERATED CURRICULUM VITAE (CV)</span>
              <h2 style={{ margin: '4px 0', fontSize: '1.45rem', color: 'var(--heading-color)' }}>
                {generatedCv.fullName}
              </h2>
              <div style={{ fontWeight: 700, color: 'var(--sky-700)', fontSize: '0.95rem' }}>
                {generatedCv.targetHeadline}
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--slate-500)', marginTop: '3px', wordBreak: 'break-word' }}>
                📧 {generatedCv.email} • 🌐 English: {generatedCv.englishLevel}
              </div>
            </div>

            {generatedCv.matchScoreWithTarget !== null && (
              <div className="status-pill verified" style={{ fontSize: '0.8rem' }}>
                SkyPrep Verified • Match {generatedCv.matchScoreWithTarget}%
              </div>
            )}
          </div>

          {/* Summary */}
          <div style={{ marginBottom: '16px' }}>
            <h4 style={{ margin: '0 0 6px', fontSize: '0.84rem', textTransform: 'uppercase', color: 'var(--sky-700)' }}>
              Professional Summary
            </h4>
            <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-main)' }}>
              {customSummary || generatedCv.summary}
            </p>
          </div>

          {/* Верифіковані навички */}
          <div style={{ marginBottom: '16px' }}>
            <h4 style={{ margin: '0 0 8px', fontSize: '0.84rem', textTransform: 'uppercase', color: 'var(--sky-700)' }}>
              Підтверджені технічні навички (≥75%)
            </h4>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', width: '100%' }}>
              {(generatedCv.verifiedCompetencies || []).map((vc) => (
                <span key={vc.name} className="status-pill verified" style={{ fontSize: '0.8rem' }}>
                  ✅ {vc.name} ({vc.score}%)
                </span>
              ))}
            </div>
          </div>

          {/* Додаткові навички в процесі освоєння */}
          {(generatedCv.inProgressCompetencies || []).length > 0 && (
            <div style={{ marginBottom: '16px' }}>
              <h4 style={{ margin: '0 0 8px', fontSize: '0.84rem', textTransform: 'uppercase', color: 'var(--sky-700)' }}>
                Додатковий технічний стек
              </h4>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', width: '100%' }}>
                {(generatedCv.inProgressCompetencies || []).map((ic) => (
                  <span key={ic.name} className="status-pill claimed" style={{ fontSize: '0.78rem' }}>
                    {ic.name} ({ic.score}% — {ic.statusLabel})
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Профільний проєктний досвід */}
          <div>
            <h4 style={{ margin: '0 0 8px', fontSize: '0.84rem', textTransform: 'uppercase', color: 'var(--sky-700)' }}>
              Ключовий інженерний досвід та проєкти
            </h4>
            {(generatedCv.suggestedProjectsSection || []).map((proj, i) => (
              <div key={i} style={{ marginBottom: '10px' }}>
                <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--heading-color)' }}>
                  {proj.title}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--sky-700)', fontWeight: 600, marginBottom: '4px' }}>
                  Стек: {proj.techStack}
                </div>
                <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.85rem', color: 'var(--slate-700)' }}>
                  {(proj.bullets || []).map((b, j) => (
                    <li key={j} style={{ marginBottom: '3px' }}>
                      {b}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Нижній блок: Офіційна звітна форма підтверджених скілів із флажками (Місце #5 <SkillFlagCard />) */}
      <div className="glass-card" style={{ marginBottom: '20px' }}>
        <div className="page-header-row" style={{ marginBottom: '14px' }}>
          <div style={{ minWidth: 0 }}>
            <h3 style={{ margin: 0, color: 'var(--heading-color)' }}>
              📊 Офіційний звіт-сертифікат технічних компетенцій кандидата
            </h3>
            <p style={{ margin: '3px 0 0', fontSize: '0.82rem', color: 'var(--slate-500)' }}>
              Станом на {new Date().toLocaleDateString('uk-UA')} • Верифіковано скілів: {verifiedSkills.length} із {userSkills.length}
            </p>
          </div>
        </div>

        <div className="grid-3">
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
              compact
            />
          ))}
        </div>
      </div>

      {/* Звітна форма #3: Журнал пройдених співбесід та тренувань */}
      <div className="glass-card">
        <div className="page-header-row" style={{ marginBottom: '14px' }}>
          <div style={{ minWidth: 0 }}>
            <h3 style={{ margin: 0, color: 'var(--heading-color)' }}>
              📋 Журнал пройдених співбесід та тренувань
            </h3>
            <p style={{ margin: '3px 0 0', fontSize: '0.82rem', color: 'var(--slate-500)' }}>
              Останні зафіксовані відповіді в тренажері та голосовому міті з рекрутером ({interviewHistory.length})
            </p>
          </div>
        </div>

        {interviewHistory.length === 0 ? (
          <div
            style={{
              padding: '14px 16px',
              borderRadius: '12px',
              background: 'var(--sky-50)',
              border: '1px dashed var(--sky-300)',
              fontSize: '0.86rem',
              color: 'var(--slate-700)'
            }}
          >
            Журнал поки порожній. Пройдіть хоча б одне питання в <strong>Тренажері</strong> або раунд у{' '}
            <strong>Міті з рекрутером</strong> — результати, оцінка та зміна флажка автоматично з’являться у цьому звіті.
          </div>
        ) : (
          <div style={{ width: '100%', overflowX: 'auto' }}>
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: '0.84rem',
                minWidth: '560px'
              }}
            >
              <thead>
                <tr
                  style={{
                    borderBottom: '2px solid var(--sky-300)',
                    textAlign: 'left',
                    color: 'var(--sky-800)'
                  }}
                >
                  <th style={{ padding: '8px 10px' }}>Дата</th>
                  <th style={{ padding: '8px 10px' }}>Режим</th>
                  <th style={{ padding: '8px 10px' }}>Скіл</th>
                  <th style={{ padding: '8px 10px' }}>Оцінка</th>
                  <th style={{ padding: '8px 10px' }}>Зміна флажка / Концепти</th>
                </tr>
              </thead>
              <tbody>
                {interviewHistory.map((item) => {
                  const detail = Array.isArray(item.results) ? item.results[0] || {} : {};
                  const delta = detail.deltaMastery;
                  const hits = Array.isArray(detail.mentionedConcepts) ? detail.mentionedConcepts : [];
                  const misses = Array.isArray(detail.missedConcepts) ? detail.missedConcepts : [];
                  const scoreVal = Number(item.score || 0);
                  const pillClass =
                    scoreVal >= 75 ? 'verified' : scoreVal >= 50 ? 'claimed' : 'needs_reverification';
                  const formattedDate = item.createdAt
                    ? new Date(item.createdAt).toLocaleString('uk-UA', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit'
                      })
                    : '—';

                  return (
                    <tr
                      key={item.id}
                      style={{
                        borderBottom: '1px solid var(--sky-200)',
                        verticalAlign: 'top'
                      }}
                    >
                      <td style={{ padding: '10px', whiteSpace: 'nowrap', color: 'var(--slate-500)' }}>
                        {formattedDate}
                      </td>
                      <td style={{ padding: '10px', whiteSpace: 'nowrap', fontWeight: 600 }}>
                        {modeLabelMap[item.mode] || item.mode}
                      </td>
                      <td style={{ padding: '10px', fontWeight: 700, color: 'var(--heading-color)' }}>
                        {skillNameById.get(item.skillId) || item.skillId || '—'}
                      </td>
                      <td style={{ padding: '10px' }}>
                        <span className={`status-pill ${pillClass}`} style={{ fontSize: '0.78rem' }}>
                          {scoreVal}%
                        </span>
                      </td>
                      <td style={{ padding: '10px' }}>
                        {typeof delta === 'number' && (
                          <div
                            style={{
                              fontWeight: 700,
                              marginBottom: '4px',
                              color: delta >= 0 ? 'var(--emerald-600)' : 'var(--rose-600)'
                            }}
                          >
                            Флажок: {delta >= 0 ? `+${delta}%` : `${delta}%`}
                          </div>
                        )}
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                          {hits.slice(0, 3).map((c) => (
                            <span key={`h-${c}`} className="concept-tag hit" style={{ fontSize: '0.72rem' }}>
                              ✅ {c}
                            </span>
                          ))}
                          {misses.slice(0, 2).map((c) => (
                            <span key={`m-${c}`} className="concept-tag missed" style={{ fontSize: '0.72rem' }}>
                              ❌ {c}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
