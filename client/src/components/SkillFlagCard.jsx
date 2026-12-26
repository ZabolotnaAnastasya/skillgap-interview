import React from 'react';

/**
 * Універсальна перевикористовувана компонента <SkillFlagCard />
 * Використовується у 5 місцях додатку (вимога КР: >= 3 місць):
 * 1) Дашборд / Профіль скілів
 * 2) Деталі та LLM-парсер вакансій
 * 3) Адаптивний тренажер співбесіди
 * 4) Персональний Roadmap
 * 5) Модуль генерації CV та звітності
 */
export default function SkillFlagCard({
  skillName,
  category,
  masteryScore = 40,
  approvalThreshold = 75,
  status = 'claimed',
  forgottenPoints = 0,
  seasonConfirmations = 0,
  daysUntilSeasonExpiry = null,
  passedTest = false,
  passedTheory = false,
  passedCoding = false,
  knowledgeGaps = [],
  implicitReason = null,
  actionLabel = null,
  onAction = null,
  onDelete = null,
  deleteLabel = '🗑️ Видалити',
  compact = false
}) {
  const clampedScore = Math.max(0, Math.min(100, Math.round(masteryScore)));
  const clampedThreshold = Math.max(50, Math.min(95, Math.round(approvalThreshold)));

  const statusMeta = {
    verified: {
      label: 'Підтверджено ✅',
      className: 'verified'
    },
    needs_reverification: {
      label: 'Сезонне підтвердження 🔄',
      className: 'needs_reverification'
    },
    claimed: {
      label: 'Заявлено / В процесі',
      className: 'claimed'
    },
    missing: {
      label: 'Не додано у профіль',
      className: 'missing'
    }
  }[status] || { label: 'Заявлено', className: 'claimed' };

  return (
    <div className="skill-flag-card">
      <div className="skill-flag-header">
        <div className="skill-title-group">
          {category && <span className="skill-category-tag">{category}</span>}
          <h4 className="skill-name-title">{skillName}</h4>
        </div>
        <span className={`status-pill ${statusMeta.className}`}>{statusMeta.label}</span>
      </div>

      {/* Візуальна шкала з рухомим флажком успішності та лінією порогу затвердження */}
      <div className="flag-track-wrapper">
        <div className="flag-track-bar">
          <div
            className={`flag-track-fill ${statusMeta.className}`}
            style={{ width: `${clampedScore}%` }}
          />

          {/* Лінія порогу затвердження (75% або цільовий бал вакансії) */}
          <div
            className="threshold-marker"
            style={{ left: `${clampedThreshold}%` }}
            title={`Поріг затвердження: ${clampedThreshold}%`}
          >
            <span className="threshold-label">Поріг {clampedThreshold}%</span>
          </div>

          {/* Динамічний Флажок Успішності */}
          <div className="mastery-flag-pin" style={{ left: `${clampedScore}%` }}>
            <div className="mastery-flag-bubble">
              <span>🚩</span>
              <span>{clampedScore}%</span>
            </div>
            <div className="mastery-flag-pole" />
          </div>
        </div>
      </div>

      {/* Інформація про криву забування та сезонний цикл */}
      {!compact && (
        <div className="stage-checks-row">
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <span className={`stage-chip ${passedTest ? 'done' : ''}`}>
              {passedTest ? '✓' : '○'} Тест
            </span>
            <span className={`stage-chip ${passedTheory ? 'done' : ''}`}>
              {passedTheory ? '✓' : '○'} Пояснення
            </span>
            <span className={`stage-chip ${passedCoding ? 'done' : ''}`}>
              {passedCoding ? '✓' : '○'} Практика
            </span>
          </div>

          <div style={{ fontSize: '0.75rem', color: 'var(--slate-500)', textAlign: 'right' }}>
            {forgottenPoints > 0 && (
              <span style={{ color: 'var(--amber-600)', fontWeight: 600, marginRight: '8px' }}>
                📉 Забування: -{forgottenPoints}%
              </span>
            )}
            {seasonConfirmations > 0 && (
              <span title="Кількість сезонних закріплень у довготривалій пам'яті (SM-2)">
                🏅 Сезонів: {seasonConfirmations}
              </span>
            )}
            {daysUntilSeasonExpiry !== null && status === 'verified' && (
              <span style={{ marginLeft: '8px' }}>⏳ {daysUntilSeasonExpiry} дн.</span>
            )}
          </div>
        </div>
      )}

      {/* Пояснення від LLM-парсера (якщо скіл витягнуто з непрямого опису у вакансії) */}
      {implicitReason && (
        <div
          style={{
            fontSize: '0.79rem',
            background: 'var(--sky-50)',
            padding: '7px 10px',
            borderRadius: '8px',
            color: 'var(--sky-800)',
            borderLeft: '3px solid var(--sky-500)'
          }}
        >
          {implicitReason}
        </div>
      )}

      {/* Виявлені прогалини у знаннях по цьому скілу */}
      {!compact && knowledgeGaps && knowledgeGaps.length > 0 && (
        <div style={{ fontSize: '0.78rem', color: 'var(--rose-600)' }}>
          <strong>Виявлені прогалини:</strong> {knowledgeGaps.join(' • ')}
        </div>
      )}

      {((actionLabel && onAction) || onDelete) && (
        <div
          style={{
            marginTop: 'auto',
            paddingTop: '4px',
            display: 'flex',
            justifyContent: onDelete ? 'space-between' : 'flex-end',
            alignItems: 'center',
            gap: '8px',
            flexWrap: 'wrap'
          }}
        >
          {onDelete && (
            <button
              type="button"
              onClick={onDelete}
              className="btn-danger-ghost"
              title={`Видалити скіл «${skillName}»`}
            >
              {deleteLabel}
            </button>
          )}
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className={status === 'needs_reverification' ? 'btn-amber' : 'btn-secondary'}
            >
              {actionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
