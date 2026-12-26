import React from 'react';

/**
 * Перевикористовуваний вибір цільової вакансії з чітким розділенням:
 * 1) 🔒 Мої приватні вакансії (збережені в БД тільки для цього користувача)
 * 2) 🌐 Базові напрямки (шаблони доменів)
 */
export default function VacancySelect({
  vacancies = [],
  value = '',
  onChange,
  savedCvVariantIds = null,
  style = {},
  className = 'select-field select-responsive'
}) {
  const privateVacancies = vacancies.filter((v) => v.isCustom);
  const baseVacancies = vacancies.filter((v) => !v.isCustom);

  const renderOptionLabel = (v) => {
    const cvTag = savedCvVariantIds?.has(v.id) ? ' ✓ CV' : '';
    const prefix = v.isCustom ? '🔒 ' : `[${v.track}] `;
    const companyPart = v.isCustom && v.company ? ` (${v.company})` : '';
    return `${prefix}${v.title}${companyPart}${cvTag}`;
  };

  return (
    <select
      className={className}
      style={style}
      value={value}
      onChange={(e) => onChange && onChange(e.target.value)}
    >
      {privateVacancies.length > 0 && (
        <optgroup label={`🔒 Мої приватні вакансії (${privateVacancies.length} — тільки для мене)`}>
          {privateVacancies.map((v) => (
            <option key={v.id} value={v.id}>
              {renderOptionLabel(v)}
            </option>
          ))}
        </optgroup>
      )}
      {baseVacancies.length > 0 && (
        <optgroup label="🌐 Базові напрямки (шаблони)">
          {baseVacancies.map((v) => (
            <option key={v.id} value={v.id}>
              {renderOptionLabel(v)}
            </option>
          ))}
        </optgroup>
      )}
    </select>
  );
}
