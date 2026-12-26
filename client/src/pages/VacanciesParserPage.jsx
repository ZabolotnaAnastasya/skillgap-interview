import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import SkillFlagCard from '../components/SkillFlagCard.jsx';
import { apiFetch } from '../services/api.js';

const TRICKY_VACANCY_SAMPLES = [
  {
    label: '🤖 Приклад 1: Прихований стек AI Engineer / RAG',
    text: `Middle GenAI Solutions Engineer (Product Team)
Шукаємо інженера для створення корпоративного ко-пілота, який має відповідати на запитання юристів виключно за внутрішньою базою договорів без вигадування фактів (галюцинацій).
Що потрібно робити:
- Будувати пайплайни нарізки довгих PDF-документів та семантичного пошуку найбільш близьких за змістом фрагментів;
- Налаштовувати керовану генерацію відповідей великих мовних моделей зі строгим дотриманням JSON-схеми;
- Оптимізувати швидкодію асинхронного серверного шлюзу та захищати ендпоінти від спаму запитів;
- Спілкуватися з продуктовою командою із США (Upper-Intermediate).`
  },
  {
    label: '📊 Приклад 2: Прихований стек Data Scientist + Backend SQL',
    text: `Data Scientist / Risk Modeling Specialist (FinTech)
Команда антифроду шукає спеціаліста для побудови системи раннього виявлення підозрілих транзакцій, де частка шахрайства становить менше 0.4%.
Вимоги до кандидата:
- Вміння будувати моделі класифікації на сильно скошених (незбалансованих) вибірках та уникати протікання майбутньої інформації у навчальний набір;
- Математичне обґрунтування результатів продуктових експериментів та перевірка статистичної значущості змін;
- Написання швидких аналітичних вибірок із багатомільйонних реляційних таблиць без повного сканування диска (Seq Scan);
- Очищення сирих табличних масивів у Python.`
  }
];

export default function VacanciesParserPage({
  appData,
  onRefresh,
  onSelectVacancy,
  onStartVacancyInterview
}) {
  const navigate = useNavigate();
  const { user, vacancies = [], activeVacancyId, activeAnalysis } = appData;

  const [selectedTrack, setSelectedTrack] = useState('ALL');
  const [rawVacancyText, setRawVacancyText] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [parsedJsonResult, setParsedJsonResult] = useState(null);
  const [parseError, setParseError] = useState(null);
  const [isGeneratingForId, setIsGeneratingForId] = useState(null);
  const [generateError, setGenerateError] = useState(null);
  const [deletingVacancyId, setDeletingVacancyId] = useState(null);

  const privateVacancies = vacancies.filter((v) => v.isCustom);
  const publicBaseVacancies = vacancies.filter((v) => !v.isCustom);

  const filteredVacancies =
    selectedTrack === 'ALL'
      ? publicBaseVacancies
      : publicBaseVacancies.filter((v) => v.track === selectedTrack);

  const currentVacancy =
    vacancies.find((v) => v.id === activeVacancyId) || vacancies[0];

  const handleDeletePrivateVacancy = async (vacId) => {
    setDeletingVacancyId(vacId);
    try {
      const data = await apiFetch(`/api/vacancies/${encodeURIComponent(vacId)}`, {
        method: 'DELETE'
      });
      onRefresh(data);
    } catch (err) {
      setParseError(err.message || 'Не вдалося видалити вакансію.');
    } finally {
      setDeletingVacancyId(null);
    }
  };

  const handleParseVacancy = async (e) => {
    e.preventDefault();
    if (!rawVacancyText.trim()) return;
    setIsParsing(true);
    setParseError(null);

    try {
      const data = await apiFetch('/api/vacancies/parse', {
        method: 'POST',
        body: JSON.stringify({
          rawText: rawVacancyText
        })
      });
      setParsedJsonResult(data.parsedVacancyJson);
      onRefresh(data);
    } catch (err) {
      setParseError(err.message || 'Помилка парсингу вакансії');
    } finally {
      setIsParsing(false);
    }
  };

  const handleGenerateVacancyTests = async (vacancyId) => {
    if (!vacancyId) return;
    setIsGeneratingForId(vacancyId);
    setGenerateError(null);

    try {
      const data = await apiFetch('/api/questions/generate', {
        method: 'POST',
        body: JSON.stringify({
          vacancyId,
          count: 4
        })
      });
      onRefresh(data);
      onStartVacancyInterview(vacancyId);
      navigate('/interview');
    } catch (err) {
      setGenerateError(
        err.status === 404
          ? 'Бекенд ще оновлюється після деплою нової функції генерації — спробуйте ще раз через 1 хвилину.'
          : err.message || 'Не вдалося згенерувати питання під вакансію.'
      );
    } finally {
      setIsGeneratingForId(null);
    }
  };

  return (
    <div>
      {/* Заголовок сторінки */}
      <div className="glass-card" style={{ marginBottom: '22px' }}>
        <span className="skill-category-tag">Вакансії та парсер</span>
        <h1 style={{ margin: '4px 0 6px', fontSize: '1.55rem', color: 'var(--heading-color)' }}>
          Вакансії для тренування
        </h1>
        <p style={{ margin: 0, color: 'var(--slate-700)', fontSize: '0.9rem' }}>
          Оберіть позицію зі списку або вставте текст власної вакансії — LLM-парсер виділить потрібні скіли у JSON і підбере питання з бази.
        </p>
      </div>

      <div className="grid-2" style={{ alignItems: 'start', marginBottom: '26px' }}>
        {/* Ліва колонка: LLM Парсер чужої вакансії */}
        <div className="glass-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
            <h3 style={{ margin: 0, color: 'var(--sky-900)' }}>
              ✨ Подати власну вакансію (LLM JSON Парсер)
            </h3>
            <span className="status-pill verified">Google Gemini + Semantic NLP</span>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
            {TRICKY_VACANCY_SAMPLES.map((sample, idx) => (
              <button
                key={idx}
                type="button"
                className="btn-secondary"
                style={{ fontSize: '0.78rem', padding: '6px 10px' }}
                onClick={() => setRawVacancyText(sample.text)}
              >
                {sample.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleParseVacancy} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <textarea
              className="textarea-field"
              rows={5}
              placeholder="Вставте текст вакансії сюди..."
              value={rawVacancyText}
              onChange={(e) => setRawVacancyText(e.target.value)}
            />

            {parseError && (
              <div style={{ color: 'var(--rose-600)', fontSize: '0.85rem', fontWeight: 600 }}>
                ⚠️ {parseError}
              </div>
            )}

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button type="submit" className="btn-primary" disabled={isParsing || !rawVacancyText.trim()}>
                {isParsing ? '⏳ Аналізуємо контекст вакансії...' : '🔍 Розпарсити у JSON та підібрати питання'}
              </button>
              {rawVacancyText && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setRawVacancyText('');
                    setParsedJsonResult(null);
                  }}
                >
                  Очистити
                </button>
              )}
            </div>
          </form>

          {/* Відображення згенерованого JSON об'єкта парсера */}
          {parsedJsonResult && (
            <div style={{ marginTop: '18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--sky-800)' }}>
                  🔒 Збережено у «Мої приватні вакансії» ({parsedJsonResult.matchedQuestionIds?.length || 0} питань підтягнуто з БД):
                </span>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn-primary"
                    style={{ padding: '6px 11px', fontSize: '0.78rem' }}
                    disabled={Boolean(isGeneratingForId)}
                    onClick={() => handleGenerateVacancyTests(parsedJsonResult.id)}
                  >
                    {isGeneratingForId === parsedJsonResult.id
                      ? '⏳ Генеруємо...'
                      : '✨ Згенерувати тести (AI)'}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ padding: '6px 11px', fontSize: '0.78rem' }}
                    onClick={() => {
                      onSelectVacancy(parsedJsonResult.id);
                      navigate('/meet');
                    }}
                  >
                    🎥 Співбесіда
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ padding: '6px 11px', fontSize: '0.78rem' }}
                    onClick={() => {
                      onSelectVacancy(parsedJsonResult.id);
                      navigate('/cv-builder');
                    }}
                  >
                    📄 CV під неї
                  </button>
                </div>
              </div>
              <pre
                className="code-editor-field"
                style={{
                  maxHeight: '240px',
                  overflowY: 'auto',
                  margin: 0,
                  fontSize: '0.78rem'
                }}
              >
                {JSON.stringify(parsedJsonResult, null, 2)}
              </pre>
            </div>
          )}
        </div>

        {/* Права колонка: Детальний розбір обраної вакансії + Match Score + <SkillFlagCard /> (Місце #2) */}
        {currentVacancy && (
          <div className="glass-card">
            <div className="page-header-row" style={{ alignItems: 'flex-start', marginBottom: '12px' }}>
              <div>
                <span className="skill-category-tag">
                  {currentVacancy.track} • {currentVacancy.seniority} • English {currentVacancy.englishLevel}
                </span>
                <h3 style={{ margin: '4px 0', color: 'var(--sky-900)' }}>{currentVacancy.title}</h3>
                <div style={{ fontSize: '0.84rem', color: 'var(--slate-500)' }}>
                  Компанія: <strong>{currentVacancy.company}</strong> • Підібрано питань у БД:{' '}
                  <strong>{currentVacancy.matchedQuestionIds?.length || 0}</strong>
                </div>
              </div>

              <div
                style={{
                  background: 'var(--sky-50)',
                  border: '2px solid var(--sky-400)',
                  borderRadius: '16px',
                  padding: '10px 16px',
                  textAlign: 'center',
                  minWidth: '115px'
                }}
              >
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--sky-700)', textTransform: 'uppercase' }}>
                  Match Score
                </div>
                <div style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--sky-800)' }}>
                  {activeAnalysis?.currentMatchScore || currentVacancy.matchScore || 0}%
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--emerald-600)', fontWeight: 700 }}>
                  Після Roadmap: {activeAnalysis?.projectedMatchScore || 92}%
                </div>
              </div>
            </div>

            <p style={{ fontSize: '0.88rem', color: 'var(--slate-700)', marginBottom: '16px' }}>
              {currentVacancy.description}
            </p>

            <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  onStartVacancyInterview(currentVacancy.id);
                  navigate('/interview');
                }}
              >
                📝 Тести
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  onSelectVacancy(currentVacancy.id);
                  navigate('/meet');
                }}
              >
                🎥 Співбесіда
              </button>
              <button
                type="button"
                className="btn-amber"
                disabled={Boolean(isGeneratingForId)}
                onClick={() => handleGenerateVacancyTests(currentVacancy.id)}
              >
                {isGeneratingForId === currentVacancy.id
                  ? '⏳ Генеруємо...'
                  : '✨ Нові тести (AI)'}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  onSelectVacancy(currentVacancy.id);
                  navigate('/cv-builder');
                }}
              >
                📄 CV під вакансію
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => navigate('/roadmap')}
              >
                ✈️ Roadmap
              </button>
            </div>

            {generateError && (
              <div
                style={{
                  background: 'var(--rose-100)',
                  border: '1px solid rgba(225, 29, 72, 0.35)',
                  color: '#9f1239',
                  borderRadius: '12px',
                  padding: '9px 12px',
                  marginBottom: '14px',
                  fontSize: '0.84rem',
                  fontWeight: 600
                }}
              >
                ⚠️ {generateError}
              </div>
            )}

            <h4 style={{ margin: '0 0 10px', fontSize: '0.94rem', color: 'var(--sky-900)' }}>
              Необхідні скіли вакансії та положення ваших флажків:
            </h4>

            {/* Перевикористання <SkillFlagCard /> — Місце #2 */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {(activeAnalysis?.skillBreakdown || []).map((sb) => (
                <SkillFlagCard
                  key={sb.skillId}
                  skillName={`${sb.skillName} (Вага: ${Math.round(sb.weight * 100)}%)`}
                  category={sb.category}
                  masteryScore={sb.currentMastery}
                  approvalThreshold={sb.targetScore}
                  status={sb.status}
                  passedTest={sb.passedStages?.test}
                  passedTheory={sb.passedStages?.theory}
                  passedCoding={sb.passedStages?.coding}
                  implicitReason={sb.implicitReason}
                  knowledgeGaps={sb.knowledgeGaps}
                  compact
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Блок приватних збережених вакансій користувача (тільки для цього акаунта!) */}
      <div className="glass-card" style={{ marginBottom: '22px' }}>
        <div className="page-header-row" style={{ marginBottom: '12px' }}>
          <div>
            <h3 style={{ margin: '0 0 3px', color: 'var(--heading-color)' }}>
              🔒 Мої приватні вакансії ({privateVacancies.length})
            </h3>
            <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--slate-500)' }}>
              Збережені лише у вашому акаунті (інші користувачі їх не бачать). Парсите вакансію 1 раз — і проходите під неї Тести, Співбесіду, Roadmap та адаптуєте CV!
            </p>
          </div>
        </div>

        {privateVacancies.length === 0 ? (
          <div
            style={{
              padding: '12px 14px',
              borderRadius: '12px',
              background: 'var(--surface-subtle)',
              border: '1px dashed var(--sky-300)',
              fontSize: '0.84rem',
              color: 'var(--slate-700)'
            }}
          >
            Ви ще не додали жодної власної вакансії. Вставте текст вакансії у форму парсера вище — вона збережеться тут приватно.
          </div>
        ) : (
          <div className="grid-2">
            {privateVacancies.map((vac) => {
              const isSelected = vac.id === currentVacancy?.id;
              return (
                <div
                  key={vac.id}
                  className="skill-flag-card"
                  style={{
                    border: isSelected ? '2px solid var(--sky-600)' : '1px solid var(--sky-300)',
                    background: isSelected ? 'var(--sky-50)' : 'var(--bg-card)'
                  }}
                >
                  <div className="page-header-row" style={{ alignItems: 'flex-start', gap: '8px' }}>
                    <div>
                      <span className="skill-category-tag">
                        🔒 Приватна • {vac.track} • {vac.seniority}
                      </span>
                      <h4 style={{ margin: '4px 0', fontSize: '1.02rem', color: 'var(--heading-color)' }}>
                        {vac.title}
                      </h4>
                      <div style={{ fontSize: '0.78rem', color: 'var(--slate-500)' }}>
                        {vac.company} • English: {vac.englishLevel}
                      </div>
                    </div>
                    <span className="status-pill verified" style={{ fontSize: '0.8rem' }}>
                      Match: {vac.matchScore}%
                    </span>
                  </div>

                  <p style={{ margin: '4px 0', fontSize: '0.82rem', color: 'var(--slate-700)' }}>
                    {String(vac.description || '').slice(0, 170)}
                    {String(vac.description || '').length > 170 ? '…' : ''}
                  </p>

                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px' }}>
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ padding: '5px 10px', fontSize: '0.76rem' }}
                      onClick={() => {
                        onStartVacancyInterview(vac.id);
                        navigate('/interview');
                      }}
                    >
                      📝 Тести
                    </button>
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ padding: '5px 10px', fontSize: '0.76rem' }}
                      onClick={() => {
                        onSelectVacancy(vac.id);
                        navigate('/meet');
                      }}
                    >
                      🎥 Співбесіда
                    </button>
                    <button
                      type="button"
                      className="btn-amber"
                      style={{ padding: '5px 10px', fontSize: '0.76rem' }}
                      onClick={() => {
                        onSelectVacancy(vac.id);
                        navigate('/cv-builder');
                      }}
                    >
                      📄 CV під неї
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ padding: '5px 10px', fontSize: '0.76rem' }}
                      onClick={() => onSelectVacancy(vac.id)}
                    >
                      {isSelected ? '✓ Активна' : 'Аналізувати'}
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ padding: '5px 9px', fontSize: '0.74rem', color: 'var(--rose-600)' }}
                      disabled={deletingVacancyId === vac.id}
                      onClick={() => handleDeletePrivateVacancy(vac.id)}
                      title="Видалити цю приватну вакансію"
                    >
                      {deletingVacancyId === vac.id ? '⏳' : '🗑️'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Нижній блок: Каталог базових шаблонів вакансій за 4 напрямками */}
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
          <h3 style={{ margin: 0, color: 'var(--heading-color)' }}>
            🌐 Базові шаблони напрямків ({filteredVacancies.length})
          </h3>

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
          {filteredVacancies.map((vac) => {
            const isSelected = vac.id === currentVacancy?.id;
            return (
              <div
                key={vac.id}
                className="skill-flag-card"
                style={{
                  border: isSelected ? '2px solid var(--sky-500)' : '1px solid var(--sky-200)',
                  background: isSelected ? 'var(--sky-50)' : 'var(--white)'
                }}
              >
                <div className="page-header-row" style={{ alignItems: 'flex-start', gap: '10px' }}>
                  <div>
                    <span className="skill-category-tag">
                      {vac.track} • {vac.seniority}
                    </span>
                    <h4 style={{ margin: '4px 0', fontSize: '1.05rem', color: 'var(--sky-900)' }}>
                      {vac.title}
                    </h4>
                    <div style={{ fontSize: '0.8rem', color: 'var(--slate-500)' }}>
                      {vac.company} • English: {vac.englishLevel}
                    </div>
                  </div>

                  <span className="status-pill verified" style={{ fontSize: '0.84rem' }}>
                    Match: {vac.matchScore}%
                  </span>
                </div>

                <p style={{ margin: '4px 0', fontSize: '0.85rem', color: 'var(--slate-700)' }}>
                  {vac.description}
                </p>

                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {(vac.requiredSkills || []).map((rs) => (
                    <span key={rs.skillId} className="stage-chip">
                      {rs.name} ({rs.targetScore}%)
                    </span>
                  ))}
                </div>

                <div className="page-header-row" style={{ marginTop: '6px', gap: '10px' }}>
                  <span style={{ fontSize: '0.78rem', color: 'var(--slate-500)' }}>
                    Питань у пулі: {vac.matchedQuestionIds?.length || 0}
                  </span>
                  <div className="inline-action-row">
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => onSelectVacancy(vac.id)}
                    >
                      {isSelected ? '✓ Обрана' : 'Аналізувати'}
                    </button>
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => {
                        onStartVacancyInterview(vac.id);
                        navigate('/interview');
                      }}
                    >
                      Тренуватись →
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
