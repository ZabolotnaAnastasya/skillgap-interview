import React, { useState, useEffect } from 'react';
import SkillFlagCard from '../components/SkillFlagCard.jsx';
import { apiFetch } from '../services/api.js';

const NOTES_STORAGE_KEY = 'skyprep_interview_notes';

export default function InterviewTrainerPage({
  appData,
  sessionConfig,
  onUpdateSessionConfig,
  onRefresh
}) {
  const { user, questions = [], vacancies = [], userSkills = [], skillsCatalog = [], activeVacancyId } = appData;

  const mode = sessionConfig?.mode || 'full_interview'; // 'full_interview' | 'case_study' | 'seasonal_reverify'
  const filterSkillId = sessionConfig?.skillId || 'ALL';
  const [filterType, setFilterType] = useState('ALL'); // 'ALL' | 'test' | 'english_test' | 'theory' | 'coding'
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState(null);
  const [textAnswer, setTextAnswer] = useState('');
  const [usedHint, setUsedHint] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [outcome, setOutcome] = useState(null);

  // Налаштування скілів для AI-генерації тестів / кейсу (додати або прибрати скіли)
  const activeVacancy = vacancies.find((v) => v.id === activeVacancyId) || vacancies[0];
  const [showSkillPicker, setShowSkillPicker] = useState(false);
  const [customSkillIds, setCustomSkillIds] = useState(() =>
    (activeVacancy?.requiredSkills || []).map((rs) => rs.skillId)
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateNotice, setGenerateNotice] = useState(null);
  const [generateError, setGenerateError] = useState(null);

  // Стан великої практичної технічної таски / бізнес-кейсу (Case Study з даними)
  const [caseStudy, setCaseStudy] = useState(null);
  const [isLoadingCase, setIsLoadingCase] = useState(false);
  const [caseAnswers, setCaseAnswers] = useState([]);
  const [caseCode, setCaseCode] = useState('');
  const [isEvaluatingCase, setIsEvaluatingCase] = useState(false);
  const [caseEvaluation, setCaseEvaluation] = useState(null);
  const [caseError, setCaseError] = useState(null);

  const savedInterviewNotes =
    typeof window !== 'undefined' ? localStorage.getItem(NOTES_STORAGE_KEY) || '' : '';

  // Синхронізуємо стартовий набір скілів при зміні активної вакансії
  useEffect(() => {
    const reqIds = (activeVacancy?.requiredSkills || []).map((rs) => rs.skillId);
    if (reqIds.length > 0) {
      setCustomSkillIds(reqIds);
    }
  }, [activeVacancy?.id]);

  // Автоматично завантажуємо бізнес-кейс при переході у вкладку case_study
  useEffect(() => {
    if (mode === 'case_study' && !caseStudy && !isLoadingCase) {
      handleGenerateCaseStudy();
    }
  }, [mode]);

  const toggleCustomSkill = (skillId) => {
    setCustomSkillIds((prev) =>
      prev.includes(skillId) ? prev.filter((id) => id !== skillId) : [...prev, skillId]
    );
  };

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
          mode: mode === 'seasonal_reverify' ? 'seasonal_reverify' : 'full_interview',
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

    const effectiveSelectedIds =
      customSkillIds.length > 0
        ? customSkillIds
        : filterSkillId !== 'ALL'
        ? [filterSkillId]
        : null;

    try {
      const data = await apiFetch('/api/questions/generate', {
        method: 'POST',
        body: JSON.stringify({
          vacancyId: activeVacancy?.id || null,
          skillId: filterSkillId !== 'ALL' ? filterSkillId : null,
          selectedSkillIds: effectiveSelectedIds,
          interviewContext: savedInterviewNotes,
          count: 4
        })
      });
      onRefresh(data);
      onUpdateSessionConfig({ ...sessionConfig, mode: 'full_interview', skillId: 'ALL' });
      setFilterType('ALL');
      setCurrentIndex(0);
      setOutcome(null);
      const createdCount = data.generatedQuestions?.length || 4;
      const engineLabel =
        data.generatorEngine === 'gemini-llm' ? 'Google Gemini AI' : 'Адаптивний генератор';
      setGenerateNotice(
        `✨ Згенеровано ${createdCount} нових завдань за обраними скілами (${engineLabel})${savedInterviewNotes ? ' із урахуванням ваших нотаток співбесіди' : ''}. Вони вже перші у черзі!`
      );
    } catch (err) {
      setGenerateError(
        err.status === 404
          ? 'Бекенд ще оновлюється після деплою — спробуйте ще раз через 1 хвилину.'
          : err.message || 'Не вдалося згенерувати питання.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateCaseStudy = async () => {
    setIsLoadingCase(true);
    setCaseError(null);
    setCaseEvaluation(null);

    try {
      const data = await apiFetch('/api/training/case-study/generate', {
        method: 'POST',
        body: JSON.stringify({
          vacancyId: activeVacancy?.id || null,
          selectedSkillIds: customSkillIds.length > 0 ? customSkillIds : null,
          interviewContext: savedInterviewNotes
        })
      });
      const cs = data.caseStudy;
      setCaseStudy(cs);
      setCaseAnswers((cs?.businessQuestions || []).map(() => ''));
      setCaseCode(cs?.starterCode || '');
    } catch (err) {
      setCaseError(
        err.status === 404
          ? 'Бекенд ще оновлюється після деплою функції бізнес-кейсу — спробуйте через 1 хвилину.'
          : err.message || 'Не вдалося завантажити бізнес-кейс.'
      );
    } finally {
      setIsLoadingCase(false);
    }
  };

  const handleSubmitCaseStudy = async (e) => {
    e.preventDefault();
    if (!caseStudy) return;
    setIsEvaluatingCase(true);
    setCaseError(null);

    try {
      const data = await apiFetch('/api/training/case-study/evaluate', {
        method: 'POST',
        body: JSON.stringify({
          caseStudy,
          businessAnswers: caseAnswers,
          codeOrQuery: caseCode,
          vacancyId: activeVacancy?.id || null
        })
      });
      onRefresh(data);
      setCaseEvaluation(data.caseEvaluation);
    } catch (err) {
      setCaseError(err.message || 'Помилка перевірки бізнес-кейсу.');
    } finally {
      setIsEvaluatingCase(false);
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
      {/* Панель налаштування режиму тренування */}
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
                : mode === 'case_study'
                ? `📊 Велика практична тех. таска з даними • Ціль: ${activeVacancy?.title || user?.targetRole}`
                : `📝 Адаптивне тренування навичок • Ціль: ${activeVacancy?.title || user?.targetRole}`}
            </span>
            <h1 style={{ margin: '4px 0 0', fontSize: '1.55rem', color: 'var(--heading-color)' }}>
              Тренування: тести, бізнес-кейси та рух флажка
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
              📝 Тести і теорія
            </button>
            <button
              type="button"
              className={mode === 'case_study' ? 'btn-primary' : 'btn-secondary'}
              onClick={() =>
                onUpdateSessionConfig({ ...sessionConfig, mode: 'case_study' })
              }
            >
              📊 Бізнес-кейс (Тех. таска)
            </button>
            <button
              type="button"
              className={mode === 'seasonal_reverify' ? 'btn-amber' : 'btn-secondary'}
              onClick={() =>
                onUpdateSessionConfig({ ...sessionConfig, mode: 'seasonal_reverify' })
              }
            >
              🔄 Сезонний тест
            </button>
          </div>
        </div>

        {/* Блок вибору скілів для AI-генерації (додати / прибрати скіли) */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '10px',
            padding: '10px 12px',
            borderRadius: '12px',
            background: 'var(--surface-subtle)',
            border: '1px solid var(--sky-200)',
            marginBottom: '12px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: '6px 12px', fontSize: '0.8rem' }}
              onClick={() => setShowSkillPicker((v) => !v)}
            >
              🎛️ Скіли для генерації ({customSkillIds.length}) {showSkillPicker ? '▲' : '▼'}
            </button>
            {savedInterviewNotes && (
              <span className="status-pill verified" style={{ fontSize: '0.74rem' }}>
                📎 Підключено нотатки з вкладки «Співбесіда»
              </span>
            )}
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {mode === 'case_study' ? (
              <button
                type="button"
                className="btn-primary"
                style={{ padding: '7px 14px', fontSize: '0.84rem' }}
                disabled={isLoadingCase}
                onClick={handleGenerateCaseStudy}
              >
                {isLoadingCase ? '⏳ Генеруємо новий кейс...' : '✨ Згенерувати новий бізнес-кейс (AI)'}
              </button>
            ) : (
              <button
                type="button"
                className="btn-primary"
                style={{ padding: '7px 14px', fontSize: '0.84rem' }}
                disabled={isGenerating}
                onClick={handleGenerateOnTheSpot}
              >
                {isGenerating ? '⏳ Генеруємо...' : '✨ Згенерувати тести під обрані скіли (AI)'}
              </button>
            )}
          </div>
        </div>

        {/* Інтерактивні чіпси скілів (додати / прибрати перед генерацією) */}
        {showSkillPicker && (
          <div
            style={{
              padding: '12px 14px',
              borderRadius: '12px',
              border: '1px dashed var(--sky-300)',
              marginBottom: '14px'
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
                Оберіть скіли, за якими AI згенерує питання або бізнес-кейс (клік — додати/прибрати):
              </span>
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                onClick={() =>
                  setCustomSkillIds((activeVacancy?.requiredSkills || []).map((rs) => rs.skillId))
                }
              >
                ↺ Скинути до вакансії
              </button>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {skillsCatalog.map((sk) => {
                const active = customSkillIds.includes(sk.id);
                return (
                  <button
                    key={sk.id}
                    type="button"
                    className={active ? 'btn-primary' : 'btn-secondary'}
                    style={{ padding: '5px 10px', fontSize: '0.78rem' }}
                    onClick={() => toggleCustomSkill(sk.id)}
                  >
                    {active ? '✓ ' : '+ '}
                    {sk.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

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

        {(generateError || caseError) && (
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
            ⚠️ {generateError || caseError}
          </div>
        )}

        {/* Фільтри за скілом та типом етапу (для режимів Тести і Сезонний тест) */}
        {mode !== 'case_study' && (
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
                { id: 'coding', label: '💻 Код-задача' }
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
        )}
      </div>

      {/* РЕЖИМ БІЗНЕС-КЕЙСУ / ВЕЛИКОЇ ТЕХНІЧНОЇ ТАСКИ З ДАНИМИ */}
      {mode === 'case_study' ? (
        <div>
          {isLoadingCase && !caseStudy ? (
            <div className="glass-card" style={{ textAlign: 'center', padding: '32px' }}>
              ⏳ Готуємо практичний бізнес-кейс із вхідними даними...
            </div>
          ) : (
            caseStudy && (
              <div className="grid-2" style={{ alignItems: 'start' }}>
                {/* Ліва колонка: Бізнес-умова + таблиця даних + форма відповідей */}
                <div className="glass-card glass-card-strong">
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '8px',
                      marginBottom: '10px'
                    }}
                  >
                    <span className="status-pill claimed">📊 {caseStudy.domain}</span>
                    {caseStudy.isAiGenerated && (
                      <span className="status-pill verified" style={{ fontSize: '0.76rem' }}>
                        ✨ AI Case Study
                      </span>
                    )}
                  </div>

                  <h2 style={{ margin: '0 0 10px', fontSize: '1.25rem', color: 'var(--heading-color)' }}>
                    {caseStudy.title}
                  </h2>
                  <p style={{ margin: '0 0 16px', fontSize: '0.92rem', color: 'var(--text-main)' }}>
                    {caseStudy.scenario}
                  </p>

                  {/* Таблиця вхідних даних (як у реальній тасці Data Scientist / Backend / AI) */}
                  <div style={{ marginBottom: '18px' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--sky-800)', marginBottom: '8px' }}>
                      📁 {caseStudy.datasetTitle}
                    </div>
                    <div style={{ width: '100%', overflowX: 'auto' }}>
                      <table
                        style={{
                          width: '100%',
                          borderCollapse: 'collapse',
                          fontSize: '0.82rem',
                          minWidth: '480px',
                          background: 'var(--bg-card)',
                          borderRadius: '10px'
                        }}
                      >
                        <thead>
                          <tr style={{ borderBottom: '2px solid var(--sky-300)', textAlign: 'left' }}>
                            {(caseStudy.datasetColumns || []).map((col, idx) => (
                              <th key={idx} style={{ padding: '8px 10px', color: 'var(--heading-color)' }}>
                                {col}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {(caseStudy.datasetRows || []).map((row, rIdx) => (
                            <tr key={rIdx} style={{ borderBottom: '1px solid var(--sky-200)' }}>
                              {row.map((cell, cIdx) => (
                                <td key={cIdx} style={{ padding: '8px 10px' }}>
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Питання бізнесу */}
                  <form onSubmit={handleSubmitCaseStudy} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    {(caseStudy.businessQuestions || []).map((bq, idx) => (
                      <div key={idx}>
                        <label
                          style={{
                            display: 'block',
                            fontSize: '0.86rem',
                            fontWeight: 700,
                            color: 'var(--heading-color)',
                            marginBottom: '6px'
                          }}
                        >
                          {idx + 1}. {bq}
                        </label>
                        <textarea
                          className="textarea-field"
                          rows={3}
                          placeholder="Опишіть ваші висновки на основі даних та рекомендації для бізнесу..."
                          value={caseAnswers[idx] || ''}
                          onChange={(e) =>
                            setCaseAnswers((prev) => {
                              const copy = [...prev];
                              copy[idx] = e.target.value;
                              return copy;
                            })
                          }
                        />
                      </div>
                    ))}

                    {/* Опціональне поле коду / SQL */}
                    <div>
                      <label
                        style={{
                          display: 'block',
                          fontSize: '0.84rem',
                          fontWeight: 700,
                          color: 'var(--heading-color)',
                          marginBottom: '6px'
                        }}
                      >
                        💻 {caseStudy.codePrompt}
                      </label>
                      <textarea
                        className="code-editor-field"
                        rows={5}
                        value={caseCode}
                        onChange={(e) => setCaseCode(e.target.value)}
                      />
                    </div>

                    <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                      <button
                        type="submit"
                        className="btn-primary"
                        disabled={isEvaluatingCase}
                      >
                        {isEvaluatingCase ? '⏳ Оцінюємо бізнес-кейс...' : '✅ Надіслати кейс на перевірку (AI)'}
                      </button>
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={isLoadingCase}
                        onClick={handleGenerateCaseStudy}
                      >
                        🔄 Інший кейс
                      </button>
                    </div>
                  </form>
                </div>

                {/* Права колонка: Скіли кейсу та розбір оцінювання */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {caseEvaluation && (
                    <div
                      className="glass-card glass-card-strong"
                      style={{
                        border:
                          caseEvaluation.scoreRatio >= 0.65
                            ? '2px solid var(--emerald-600)'
                            : '2px solid var(--amber-600)'
                      }}
                    >
                      <div className="page-header-row" style={{ marginBottom: '12px' }}>
                        <h3 style={{ margin: 0, color: 'var(--heading-color)' }}>
                          🎯 Оцінка практичного кейсу
                        </h3>
                        <span className="status-pill verified">
                          Загалом: {Math.round(caseEvaluation.scoreRatio * 100)}%
                        </span>
                      </div>

                      <div className="inline-action-row" style={{ marginBottom: '12px' }}>
                        <span className="stage-chip">
                          Бізнес-мислення: <strong>{caseEvaluation.businessScore}%</strong>
                        </span>
                        <span className="stage-chip">
                          Технічна глибина: <strong>{caseEvaluation.technicalScore}%</strong>
                        </span>
                      </div>

                      <p style={{ margin: '0 0 12px', fontSize: '0.9rem' }}>
                        {caseEvaluation.feedback}
                      </p>

                      {(caseEvaluation.updatedSkills || []).length > 0 && (
                        <div style={{ marginBottom: '12px', display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                          {caseEvaluation.updatedSkills.map((us) => (
                            <span
                              key={us.skillId}
                              className={`status-pill ${
                                us.flagMove.deltaMastery >= 0 ? 'verified' : 'needs_reverification'
                              }`}
                              style={{ fontSize: '0.78rem' }}
                            >
                              {us.skillName}: {us.flagMove.previousMastery}% → {us.flagMove.newMastery}%
                            </span>
                          ))}
                        </div>
                      )}

                      <div>
                        {(caseEvaluation.mentionedConcepts || []).map((c) => (
                          <span key={c} className="concept-tag hit">
                            ✅ {c}
                          </span>
                        ))}
                        {(caseEvaluation.missedConcepts || []).map((c) => (
                          <span key={c} className="concept-tag missed">
                            ❌ Варто додати: {c}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="glass-card">
                    <h3 style={{ margin: '0 0 10px', fontSize: '1.02rem', color: 'var(--heading-color)' }}>
                      🚩 Скіли, які прокачує цей бізнес-кейс:
                    </h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {(caseStudy.skillIds || []).slice(0, 3).map((sid) => {
                        const sk = userSkills.find((u) => u.skillId === sid) || {
                          skillId: sid,
                          skillName: skillsCatalog.find((s) => s.id === sid)?.name || sid,
                          category: skillsCatalog.find((s) => s.id === sid)?.category || 'Tech',
                          effectiveMasteryScore: 40,
                          approvalThreshold: 75,
                          effectiveStatus: 'claimed'
                        };
                        return (
                          <SkillFlagCard
                            key={sid}
                            skillName={sk.skillName}
                            category={sk.category}
                            masteryScore={sk.effectiveMasteryScore}
                            approvalThreshold={sk.approvalThreshold || 75}
                            status={sk.effectiveStatus}
                            passedTest={sk.passedTest}
                            passedTheory={sk.passedTheory}
                            passedCoding={sk.passedCoding}
                            compact
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )
          )}
        </div>
      ) : (
        /* РЕЖИМ ТЕСТІВ, ТЕОРІЇ ТА СЕЗОННОГО ТЕСТУ */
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
              <h2 style={{ margin: '0 0 12px', fontSize: '1.25rem', color: 'var(--heading-color)' }}>
                {currentQuestion.title}
              </h2>
              <p style={{ margin: '0 0 18px', fontSize: '0.96rem', color: 'var(--text-main)' }}>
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
              <h3 style={{ margin: '0 0 10px', fontSize: '1.05rem', color: 'var(--heading-color)' }}>
                🚩 Поточний скіл, що тренується:
              </h3>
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
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', color: 'var(--heading-color)' }}>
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

                <p style={{ margin: '0 0 14px', fontSize: '0.92rem', color: 'var(--text-main)' }}>
                  {outcome.feedback}
                </p>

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
      )}
    </div>
  );
}
