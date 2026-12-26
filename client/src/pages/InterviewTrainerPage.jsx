import React, { useState, useEffect } from 'react';
import SkillFlagCard from '../components/SkillFlagCard.jsx';
import { apiFetch } from '../services/api.js';

export default function InterviewTrainerPage({
  appData,
  sessionConfig,
  onUpdateSessionConfig,
  onRefresh
}) {
  const { user, questions = [], vacancies = [], userSkills = [], skillsCatalog = [], activeVacancyId } = appData;

  const mode = sessionConfig?.mode || 'full_interview'; // 'full_interview' | 'seasonal_reverify'
  const filterSkillId = sessionConfig?.skillId || 'ALL';
  const [filterType, setFilterType] = useState('ALL'); // 'ALL' | 'test' | 'english_test' | 'theory' | 'coding'
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState(null);
  const [textAnswer, setTextAnswer] = useState('');
  const [usedHint, setUsedHint] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [outcome, setOutcome] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateNotice, setGenerateNotice] = useState(null);
  const [generateError, setGenerateError] = useState(null);

  const activeVacancy = vacancies.find((v) => v.id === activeVacancyId) || vacancies[0];

  // Формуємо пул питань залежно від обраного режиму, вакансії, скіла та типу завдання
  const filteredQuestions = questions.filter((q) => {
    if (filterSkillId !== 'ALL' && q.skillId !== filterSkillId) return false;
    if (
      filterSkillId === 'ALL' &&
      activeVacancy?.matchedQuestionIds?.length > 0 &&
      mode === 'full_interview'
    ) {
      if (!activeVacancy.matchedQuestionIds.includes(q.id)) return false;
    }
    if (mode === 'seasonal_reverify' && filterType === 'ALL') {
      // Для сезонного експрес-підтвердження достатньо пройти тест або коротке питання
      return q.type === 'test' || q.type === 'english_test' || q.type === 'theory';
    }
    if (filterType !== 'ALL' && q.type !== filterType) return false;
    return true;
  });

  const activePool = filteredQuestions.length > 0 ? filteredQuestions : questions;
  const currentQuestion = activePool[currentIndex % activePool.length] || questions[0];

  const currentSkillObj =
    userSkills.find((us) => us.skillId === currentQuestion?.skillId) || {
      skillId: currentQuestion?.skillId,
      skillName:
        skillsCatalog.find((s) => s.id === currentQuestion?.skillId)?.name ||
        currentQuestion?.skillId,
      category:
        skillsCatalog.find((s) => s.id === currentQuestion?.skillId)?.category || 'Tech',
      effectiveMasteryScore: 40,
      approvalThreshold: 75,
      effectiveStatus: 'claimed',
      passedTest: false,
      passedTheory: false,
      passedCoding: false,
      knowledgeGaps: []
    };

  useEffect(() => {
    setSelectedOption(null);
    setTextAnswer(currentQuestion?.starterCode || '');
    setUsedHint(false);
    setOutcome(null);
  }, [currentQuestion?.id]);

  const handleSubmitAnswer = async (e) => {
    e.preventDefault();
    if (!currentQuestion) return;
    setIsSubmitting(true);

    try {
      const data = await apiFetch('/api/interview/answer', {
        method: 'POST',
        body: JSON.stringify({
          questionId: currentQuestion.id,
          selectedOption,
          textAnswer,
          usedHint,
          mode,
          vacancyId: activeVacancy?.id
        })
      });
      onRefresh(data);
      setOutcome(data.lastAnswerOutcome);
    } catch (err) {
      console.error('Answer submission failed:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleNextQuestion = () => {
    setCurrentIndex((prev) => (prev + 1) % activePool.length);
  };

  const handleGenerateOnTheSpot = async () => {
    setIsGenerating(true);
    setGenerateNotice(null);
    setGenerateError(null);

    try {
      const data = await apiFetch('/api/questions/generate', {
        method: 'POST',
        body: JSON.stringify({
          vacancyId: activeVacancy?.id || null,
          skillId: filterSkillId !== 'ALL' ? filterSkillId : null,
          count: 4
        })
      });
      onRefresh(data);
      setFilterType('ALL');
      setCurrentIndex(0);
      setOutcome(null);
      const createdCount = data.generatedQuestions?.length || 4;
      const engineLabel =
        data.generatorEngine === 'gemini-llm' ? 'Google Gemini AI' : 'Адаптивний генератор';
      setGenerateNotice(
        `✨ Згенеровано ${createdCount} нових завдань під вакансію «${activeVacancy?.title || user?.targetRole}» (${engineLabel}). Вони вже перші у черзі!`
      );
    } catch (err) {
      setGenerateError(
        err.status === 404
          ? 'Бекенд ще оновлюється після деплою нової функції генерації — спробуйте ще раз через 1 хвилину.'
          : err.message || 'Не вдалося згенерувати питання.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const typeBadgeMap = {
    test: '📝 Технічний тест',
    english_test: '🇬🇧 Тест IT English',
    theory: '💬 Теоретичне питання (Пояснення)',
    coding: '💻 Технічне завдання (Код)'
  };

  const difficultyLabelMap = {
    1: 'Рівень 1 (Easy)',
    2: 'Рівень 2 (Medium)',
    3: 'Рівень 3 (Hard)'
  };

  return (
    <div>
      {/* Панель налаштування режиму тренажера */}
      <div className="glass-card" style={{ marginBottom: '22px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
            marginBottom: '14px'
          }}
        >
          <div>
            <span className="skill-category-tag">
              {mode === 'seasonal_reverify'
                ? '🔄 Режим сезонного перепідтвердження скіла (раз на 90 днів)'
                : `🎯 Адаптивний тренажер тех. співбесіди • Ціль: ${activeVacancy?.title || user?.targetRole}`}
            </span>
            <h1 style={{ margin: '4px 0 0', fontSize: '1.55rem', color: 'var(--sky-900)' }}>
              Перевірка знань та рух флажка успішності
            </h1>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className={mode === 'full_interview' ? 'btn-primary' : 'btn-secondary'}
              onClick={() =>
                onUpdateSessionConfig({ ...sessionConfig, mode: 'full_interview' })
              }
            >
              🎯 Повна співбесіда
            </button>
            <button
              type="button"
              className={mode === 'seasonal_reverify' ? 'btn-amber' : 'btn-secondary'}
              onClick={() =>
                onUpdateSessionConfig({ ...sessionConfig, mode: 'seasonal_reverify' })
              }
            >
              🔄 Сезонний експрес-тест
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={isGenerating}
              onClick={handleGenerateOnTheSpot}
              title="Згенерувати свіжі тести, теорію та кодинг-завдання саме під обрану вакансію"
            >
              {isGenerating ? '⏳ Генеруємо під вакансію...' : '✨ Згенерувати питання під вакансію (AI)'}
            </button>
          </div>
        </div>

        {generateNotice && (
          <div
            style={{
              background: 'var(--emerald-100)',
              border: '1px solid rgba(5, 150, 105, 0.35)',
              color: '#065f46',
              borderRadius: '12px',
              padding: '10px 14px',
              marginBottom: '12px',
              fontSize: '0.86rem',
              fontWeight: 600
            }}
          >
            {generateNotice}
          </div>
        )}

        {generateError && (
          <div
            style={{
              background: 'var(--rose-100)',
              border: '1px solid rgba(225, 29, 72, 0.35)',
              color: '#9f1239',
              borderRadius: '12px',
              padding: '10px 14px',
              marginBottom: '12px',
              fontSize: '0.86rem',
              fontWeight: 600
            }}
          >
            ⚠️ {generateError}
          </div>
        )}

        {/* Фільтри за скілом та типом етапу */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px'
          }}
        >
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {[
              { id: 'ALL', label: `Усі етапи (${activePool.length})` },
              { id: 'test', label: '📝 Тести' },
              { id: 'english_test', label: '🇬🇧 IT English' },
              { id: 'theory', label: '💬 Пояснення теорії' },
              { id: 'coding', label: '💻 Тех. завдання' }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={filterType === tab.id ? 'btn-primary' : 'btn-secondary'}
                style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                onClick={() => {
                  setFilterType(tab.id);
                  setCurrentIndex(0);
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="inline-action-row">
            <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Фокус на скілі:</label>
            <select
              className="select-field select-responsive"
              style={{ padding: '7px 12px', fontSize: '0.84rem' }}
              value={filterSkillId}
              onChange={(e) => {
                onUpdateSessionConfig({ ...sessionConfig, skillId: e.target.value });
                setCurrentIndex(0);
              }}
            >
              <option value="ALL">Усі скіли вакансії</option>
              {skillsCatalog.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Основна робоча зона: Питання ліворуч, Живий Флажок Скіла + Фідбек праворуч */}
      <div className="grid-2" style={{ alignItems: 'start' }}>
        {/* Ліва колонка: Картка поточного питання / тесту / коду */}
        {currentQuestion && (
          <div className="glass-card glass-card-strong">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '12px',
                flexWrap: 'wrap',
                gap: '8px'
              }}
            >
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                <span className="status-pill claimed">
                  {typeBadgeMap[currentQuestion.type] || currentQuestion.type}
                </span>
                {(currentQuestion.isAiGenerated || currentQuestion.id?.startsWith('q_ai_gen_')) && (
                  <span className="status-pill verified" style={{ fontSize: '0.76rem' }}>
                    ✨ AI On-the-Spot
                  </span>
                )}
              </div>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--sky-700)' }}>
                {difficultyLabelMap[currentQuestion.difficulty]} • Питання {(currentIndex % activePool.length) + 1} із {activePool.length}
              </span>
            </div>

            <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--slate-500)', marginBottom: '4px' }}>
              Підтема: {currentQuestion.subtopic}
            </div>
            <h2 style={{ margin: '0 0 12px', fontSize: '1.25rem', color: 'var(--sky-900)' }}>
              {currentQuestion.title}
            </h2>
            <p style={{ margin: '0 0 18px', fontSize: '0.96rem', color: 'var(--slate-900)' }}>
              {currentQuestion.prompt}
            </p>

            {/* Блок Підказки 💡 */}
            <div style={{ marginBottom: '16px' }}>
              {!usedHint ? (
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ fontSize: '0.82rem' }}
                  onClick={() => setUsedHint(true)}
                >
                  💡 Попросити підказку
                </button>
              ) : (
                <div
                  style={{
                    background: 'var(--amber-100)',
                    border: '1px solid rgba(217, 119, 6, 0.35)',
                    borderRadius: '12px',
                    padding: '12px 14px',
                    fontSize: '0.88rem',
                    color: '#92400e'
                  }}
                >
                  <strong>💡 Підказка:</strong> {currentQuestion.hint}
                </div>
              )}
            </div>

            <form onSubmit={handleSubmitAnswer}>
              {/* Варіанти відповіді для 'test' та 'english_test' */}
              {(currentQuestion.type === 'test' || currentQuestion.type === 'english_test') && (
                <div style={{ marginBottom: '16px' }}>
                  {(currentQuestion.options || []).map((opt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className={`option-button ${selectedOption === idx ? 'selected' : ''}`}
                      onClick={() => setSelectedOption(idx)}
                    >
                      <span
                        style={{
                          width: '26px',
                          height: '26px',
                          borderRadius: '50%',
                          background: selectedOption === idx ? 'var(--sky-600)' : 'var(--sky-100)',
                          color: selectedOption === idx ? '#fff' : 'var(--sky-800)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 700,
                          fontSize: '0.8rem',
                          flexShrink: 0
                        }}
                      >
                        {String.fromCharCode(65 + idx)}
                      </span>
                      <span>{opt}</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Поле для теоретичного пояснення ('theory') */}
              {currentQuestion.type === 'theory' && (
                <div style={{ marginBottom: '16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>
                      Ваше пояснення:
                    </label>
                    {currentQuestion.referenceSolution && (
                      <button
                        type="button"
                        className="btn-secondary"
                        style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                        onClick={() => setTextAnswer(currentQuestion.referenceSolution)}
                      >
                        Заповнити приклад
                      </button>
                    )}
                  </div>
                  <textarea
                    className="textarea-field"
                    rows={5}
                    placeholder="Напишіть відповідь..."
                    value={textAnswer}
                    onChange={(e) => setTextAnswer(e.target.value)}
                  />
                </div>
              )}

              {/* Редактор коду для практичного тех. завдання ('coding') */}
              {currentQuestion.type === 'coding' && (
                <div style={{ marginBottom: '16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>
                      Код рішення:
                    </label>
                    {currentQuestion.referenceSolution && (
                      <button
                        type="button"
                        className="btn-secondary"
                        style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                        onClick={() => setTextAnswer(currentQuestion.referenceSolution)}
                      >
                        Заповнити рішення
                      </button>
                    )}
                  </div>
                  <textarea
                    className="code-editor-field"
                    rows={8}
                    value={textAnswer}
                    onChange={(e) => setTextAnswer(e.target.value)}
                  />
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={
                    isSubmitting ||
                    ((currentQuestion.type === 'test' || currentQuestion.type === 'english_test') &&
                      selectedOption === null)
                  }
                >
                  {isSubmitting ? '⏳ Перевіряємо відповідь...' : '✅ Відповісти та оновити флажок скіла'}
                </button>

                <button type="button" className="btn-secondary" onClick={handleNextQuestion}>
                  Наступне питання →
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Права колонка: Живий стан скіла (<SkillFlagCard /> — Місце #3) та детальний розбір відповіді */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div className="glass-card">
            <h3 style={{ margin: '0 0 10px', fontSize: '1.05rem', color: 'var(--sky-900)' }}>
              🚩 Поточний скіл, що перевіряється:
            </h3>
            {/* Перевикористання <SkillFlagCard /> — Місце #3 */}
            <SkillFlagCard
              skillName={currentSkillObj.skillName}
              category={currentSkillObj.category}
              masteryScore={currentSkillObj.effectiveMasteryScore}
              approvalThreshold={currentSkillObj.approvalThreshold || 75}
              status={currentSkillObj.effectiveStatus}
              forgottenPoints={currentSkillObj.forgottenPoints}
              seasonConfirmations={currentSkillObj.seasonConfirmations}
              daysUntilSeasonExpiry={currentSkillObj.daysUntilSeasonExpiry}
              passedTest={currentSkillObj.passedTest}
              passedTheory={currentSkillObj.passedTheory}
              passedCoding={currentSkillObj.passedCoding}
              knowledgeGaps={currentSkillObj.knowledgeGaps}
            />
          </div>

          {/* Результат перевірки останньої відповіді + Очікувані ключові концепти */}
          {outcome && (
            <div
              className="glass-card glass-card-strong"
              style={{
                border:
                  outcome.flagMove?.deltaMastery >= 0
                    ? '2px solid var(--emerald-600)'
                    : '2px solid var(--rose-600)'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <h3 style={{ margin: 0, fontSize: '1.1rem', color: 'var(--sky-900)' }}>
                  {outcome.flagMove?.deltaMastery >= 0
                    ? '🎉 Флажок успішності рухається вперед!'
                    : '📉 Виявлено прогалину — флажок змістився вліво'}
                </h3>
                <span
                  className={`status-pill ${
                    outcome.flagMove?.deltaMastery >= 0 ? 'verified' : 'needs_reverification'
                  }`}
                  style={{ fontSize: '0.9rem' }}
                >
                  {outcome.flagMove?.previousMastery}% → {outcome.flagMove?.newMastery}% (
                  {outcome.flagMove?.deltaMastery >= 0
                    ? `+${outcome.flagMove?.deltaMastery}%`
                    : `${outcome.flagMove?.deltaMastery}%`}
                  )
                </span>
              </div>

              <p style={{ margin: '0 0 14px', fontSize: '0.92rem', color: 'var(--slate-900)' }}>
                {outcome.feedback}
              </p>

              {/* Блок "Очікувані ключові концепти" (п. 5 узгодженого ТЗ) */}
              <div style={{ marginBottom: '12px' }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--slate-700)', marginBottom: '6px' }}>
                  Ключові інженерні концепти у вашій відповіді:
                </div>
                <div>
                  {(outcome.mentionedConcepts || []).map((c) => (
                    <span key={c} className="concept-tag hit">
                      ✅ {c}
                    </span>
                  ))}
                  {(outcome.missedConcepts || []).map((c) => (
                    <span key={c} className="concept-tag missed">
                      ❌ Пропущено: {c}
                    </span>
                  ))}
                </div>
              </div>

              <div style={{ fontSize: '0.82rem', color: 'var(--sky-800)', background: 'var(--sky-50)', padding: '10px 12px', borderRadius: '10px' }}>
                <strong>Адаптивний алгоритм:</strong> для наступного кроку рекомендовано складність{' '}
                <strong>Рівень {outcome.nextRecommendedDifficulty}</strong>. Поточний статус скіла:{' '}
                <strong>
                  {outcome.newStatus === 'verified' ? 'Підтверджено ✅' : 'У процесі верифікації'}
                </strong>
                .
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
