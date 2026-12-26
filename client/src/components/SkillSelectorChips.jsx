import React, { useState } from 'react';
import { apiFetch } from '../services/api.js';

/**
 * Перевикористовувана компонента вибору скілів для генерації питань/кейсів/співбесіди
 * + миттєве додавання власних (кастомних) скілів користувача у БД.
 */
export default function SkillSelectorChips({
  skillsCatalog = [],
  selectedSkillIds = [],
  onToggleSkill,
  onResetToVacancy,
  onRefresh,
  onSkillAdded,
  label = 'Оберіть скіли для генерації (клік — додати/прибрати):'
}) {
  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillCategory, setNewSkillCategory] = useState('Custom');
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState(null);
  const [createSuccess, setCreateSuccess] = useState(null);

  const handleCreateCustomSkill = async (e) => {
    e.preventDefault();
    const clean = newSkillName.trim();
    if (clean.length < 2) return;
    setIsCreating(true);
    setCreateError(null);
    setCreateSuccess(null);

    try {
      const data = await apiFetch('/api/skills/custom', {
        method: 'POST',
        body: JSON.stringify({
          name: clean,
          category: newSkillCategory,
          initialEstimate: 48
        })
      });
      if (onRefresh) onRefresh(data);
      if (data.createdSkill?.id && onSkillAdded) {
        onSkillAdded(data.createdSkill.id);
      }
      setNewSkillName('');
      setCreateSuccess(`Скіл «${data.createdSkill?.name || clean}» додано та обрано!`);
    } catch (err) {
      setCreateError(
        err.status === 404
          ? 'Бекенд іще оновлюється — функція власних скілів запрацює після деплою бекенду.'
          : err.message || 'Не вдалося додати власний скіл.'
      );
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div
      style={{
        padding: '12px 14px',
        borderRadius: '12px',
        border: '1px dashed var(--sky-300)',
        background: 'var(--bg-card)',
        width: '100%'
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '8px',
          marginBottom: '8px'
        }}
      >
        <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--heading-color)' }}>
          {label}
        </span>
        {onResetToVacancy && (
          <button
            type="button"
            className="btn-secondary"
            style={{ padding: '4px 10px', fontSize: '0.75rem' }}
            onClick={onResetToVacancy}
          >
            ↺ Скинути до вакансії
          </button>
        )}
      </div>

      {/* Клікабельні чіпси усіх доступних та власних скілів */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '12px' }}>
        {skillsCatalog.map((sk) => {
          const active = selectedSkillIds.includes(sk.id);
          const isCustom = String(sk.id).startsWith('custom_');
          return (
            <button
              key={sk.id}
              type="button"
              className={active ? 'btn-primary' : 'btn-secondary'}
              style={{ padding: '5px 10px', fontSize: '0.78rem' }}
              onClick={() => onToggleSkill(sk.id)}
            >
              {active ? '✓ ' : '+ '}
              {isCustom ? '★ ' : ''}
              {sk.name}
            </button>
          );
        })}
      </div>

      {/* Форма миттєвого додавання власного скіла */}
      <form
        onSubmit={handleCreateCustomSkill}
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '8px',
          alignItems: 'center',
          borderTop: '1px solid var(--sky-200)',
          paddingTop: '10px'
        }}
      >
        <input
          type="text"
          className="input-field"
          style={{ flex: '1 1 200px', padding: '7px 10px', fontSize: '0.82rem' }}
          placeholder="Свій скіл (напр., dbt, Power BI, Snowflake, FastAPI, Docker...)"
          value={newSkillName}
          onChange={(e) => setNewSkillName(e.target.value)}
        />
        <select
          className="select-field"
          style={{ flex: '0 1 150px', padding: '7px 10px', fontSize: '0.82rem' }}
          value={newSkillCategory}
          onChange={(e) => setNewSkillCategory(e.target.value)}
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
          className="btn-secondary"
          style={{ padding: '7px 12px', fontSize: '0.8rem' }}
          disabled={isCreating || newSkillName.trim().length < 2}
        >
          {isCreating ? '⏳...' : '+ Додати свій скіл'}
        </button>
      </form>

      {createSuccess && (
        <div style={{ marginTop: '6px', fontSize: '0.78rem', fontWeight: 600, color: 'var(--emerald-600)' }}>
          ✅ {createSuccess}
        </div>
      )}
      {createError && (
        <div style={{ marginTop: '6px', fontSize: '0.78rem', fontWeight: 600, color: 'var(--rose-600)' }}>
          ⚠️ {createError}
        </div>
      )}
    </div>
  );
}
