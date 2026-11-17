import React, { useState } from 'react';
import SkillFlagCard from '../components/SkillFlagCard.jsx';

export default function CvAndReportsPage({ appData }) {
  const { user, userSkills = [], cvData, vacancies = [], activeVacancyId, activeAnalysis } = appData;
  const [customSummary, setCustomSummary] = useState('');

  const targetVacancy =
    vacancies.find((v) => v.id === activeVacancyId) || vacancies[0];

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
    <div>
      {/* Заголовок та кнопки експорту / друку */}
      <div className="glass-card no-print" style={{ marginBottom: '24px' }}>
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
            <span className="skill-category-tag">Резюме та звітність</span>
            <h1 style={{ margin: '4px 0 6px', fontSize: '1.55rem', color: 'var(--heading-color)' }}>
              Генератор CV та Звіт скілів
            </h1>
            <p style={{ margin: 0, color: 'var(--slate-700)', maxWidth: '680px', fontSize: '0.9rem' }}>
              Рекомендації для резюме та автоматично сформоване CV на основі ваших підтверджених навичок.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button type="button" className="btn-primary" onClick={() => window.print()}>
              🖨️ Друк / Зберегти CV та Звіт у PDF
            </button>
            <button type="button" className="btn-secondary" onClick={handleDownloadJson}>
              📥 Завантажити JSON-профіль
            </button>
          </div>
        </div>
      </div>

      <div className="grid-2" style={{ alignItems: 'start', marginBottom: '24px' }}>
        {/* Ліва колонка: Рекомендації для покращення CV */}
        <div className="glass-card no-print">
          <h3 style={{ margin: '0 0 14px', color: 'var(--sky-900)' }}>
            💡 Персональні рекомендації для написання CV
          </h3>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {recommendations.map((rec, index) => (
              <div
                key={index}
                style={{
                  background:
                    rec.type === 'warning'
                      ? 'var(--amber-100)'
                      : rec.type === 'strength'
                      ? 'var(--emerald-100)'
                      : 'var(--sky-50)',
                  border: '1px solid var(--sky-200)',
                  borderRadius: '14px',
                  padding: '14px 16px'
                }}
              >
                <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--slate-900)', marginBottom: '4px' }}>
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

          <div style={{ marginTop: '18px' }}>
            <label style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--sky-900)' }}>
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
            style={{
              borderBottom: '2px solid var(--sky-500)',
              paddingBottom: '14px',
              marginBottom: '16px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              flexWrap: 'wrap',
              gap: '10px'
            }}
          >
            <div>
              <span className="skill-category-tag">GENERATED CURRICULUM VITAE (CV)</span>
              <h2 style={{ margin: '4px 0', fontSize: '1.55rem', color: 'var(--sky-900)' }}>
                {generatedCv.fullName}
              </h2>
              <div style={{ fontWeight: 700, color: 'var(--sky-700)', fontSize: '0.98rem' }}>
                {generatedCv.targetHeadline}
              </div>
              <div style={{ fontSize: '0.84rem', color: 'var(--slate-500)', marginTop: '3px' }}>
                📧 {generatedCv.email} • 🌐 English: {generatedCv.englishLevel}
              </div>
            </div>

            {generatedCv.matchScoreWithTarget !== null && (
              <div className="status-pill verified" style={{ fontSize: '0.82rem' }}>
                SkyPrep Verified • Match {generatedCv.matchScoreWithTarget}%
              </div>
            )}
          </div>

          {/* Summary */}
          <div style={{ marginBottom: '16px' }}>
            <h4 style={{ margin: '0 0 6px', fontSize: '0.86rem', textTransform: 'uppercase', color: 'var(--sky-800)' }}>
              Professional Summary
            </h4>
            <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--slate-900)' }}>
              {customSummary || generatedCv.summary}
            </p>
          </div>

          {/* Верифіковані навички */}
          <div style={{ marginBottom: '16px' }}>
            <h4 style={{ margin: '0 0 8px', fontSize: '0.86rem', textTransform: 'uppercase', color: 'var(--sky-800)' }}>
              Підтверджені технічні навички (Verified on Technical Simulation ≥75%)
            </h4>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {(generatedCv.verifiedCompetencies || []).map((vc) => (
                <span key={vc.name} className="status-pill verified" style={{ fontSize: '0.82rem' }}>
                  ✅ {vc.name} ({vc.score}%)
                </span>
              ))}
            </div>
          </div>

          {/* Додаткові навички в процесі освоєння */}
          {(generatedCv.inProgressCompetencies || []).length > 0 && (
            <div style={{ marginBottom: '16px' }}>
              <h4 style={{ margin: '0 0 8px', fontSize: '0.86rem', textTransform: 'uppercase', color: 'var(--sky-800)' }}>
                Додатковий технічний стек (Additional / In Progress)
              </h4>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {(generatedCv.inProgressCompetencies || []).map((ic) => (
                  <span key={ic.name} className="status-pill claimed" style={{ fontSize: '0.8rem' }}>
                    {ic.name} ({ic.score}% — {ic.statusLabel})
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Профільний проєктний досвід */}
          <div>
            <h4 style={{ margin: '0 0 8px', fontSize: '0.86rem', textTransform: 'uppercase', color: 'var(--sky-800)' }}>
              Ключовий інженерний досвід та проєкти
            </h4>
            {(generatedCv.suggestedProjectsSection || []).map((proj, i) => (
              <div key={i} style={{ marginBottom: '10px' }}>
                <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--slate-900)' }}>
                  {proj.title}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--sky-700)', fontWeight: 600, marginBottom: '4px' }}>
                  Стек: {proj.techStack}
                </div>
                <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.86rem', color: 'var(--slate-700)' }}>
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
      <div className="glass-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
          <div>
            <h3 style={{ margin: 0, color: 'var(--sky-900)' }}>
              📊 Офіційний звіт-сертифікат технічних компетенцій кандидата
            </h3>
            <p style={{ margin: '3px 0 0', fontSize: '0.82rem', color: 'var(--slate-500)' }}>
              Звітна форма системи адаптивного тренування станом на {new Date().toLocaleDateString('uk-UA')} • Верифіковано скілів: {verifiedSkills.length} із {userSkills.length}
            </p>
          </div>
        </div>

        {/* Перевикористання <SkillFlagCard /> — Місце #5 */}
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
    </div>
  );
}
