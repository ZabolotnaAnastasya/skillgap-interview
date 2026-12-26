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
  const [isEditingVacancy, setIsEditingVacancy] = useState(false);
  const [isSavingVacancyEdit, setIsSavingVacancyEdit] = useState(false);
  const [isResearchingCompany, setIsResearchingCompany] = useState(false);
  const [addingSkillName, setAddingSkillName] = useState(null);
  const [editNotice, setEditNotice] = useState(null);
  const [editForm, setEditForm] = useState(null);

  const privateVacancies = vacancies.filter((v) => v.isCustom);
  const publicBaseVacancies = vacancies.filter((v) => !v.isCustom);

  const filteredVacancies =
    selectedTrack === 'ALL'
      ? publicBaseVacancies
      : publicBaseVacancies.filter((v) => v.track === selectedTrack);

  const currentVacancy =
    vacancies.find((v) => v.id === activeVacancyId) || vacancies[0];

  const openVacancyEditor = (vac) => {
    if (!vac || !vac.isCustom) return;
    const cp = vac.interviewDossier?.companyProfile || {};
    setEditForm({
      id: vac.id,
      title: vac.title || '',
      company: vac.company || '',
      track: vac.track || 'Fullstack Developer',
      seniority: vac.seniority || 'Junior / Middle',
      englishLevel: vac.englishLevel || 'B2',
      description: vac.description || '',
      userNotes: vac.userNotes || vac.interviewDossier?.userNotes || '',
      companyProfile: {
        companyOverview: cp.companyOverview || '',
        typicalInterviewFormat: cp.typicalInterviewFormat || '',
        interviewerSpecialization: cp.interviewerSpecialization || '',
        openSourceInsights: cp.openSourceInsights || ''
      }
    });
    setEditNotice(null);
    setIsEditingVacancy(true);
  };

  const handleSaveVacancyEdit = async (e) => {
    e.preventDefault();
    if (!editForm?.id) return;
    setIsSavingVacancyEdit(true);
    setEditNotice(null);
    try {
      const normalizeNullable = (v) => (String(v || '').trim() ? String(v).trim() : null);
      const data = await apiFetch(`/api/vacancies/${encodeURIComponent(editForm.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editForm.title,
          company: editForm.company,
          track: editForm.track,
          seniority: editForm.seniority,
          englishLevel: editForm.englishLevel,
          description: editForm.description,
          userNotes: editForm.userNotes,
          companyProfile: {
            companyOverview: normalizeNullable(editForm.companyProfile.companyOverview),
            typicalInterviewFormat: normalizeNullable(editForm.companyProfile.typicalInterviewFormat),
            interviewerSpecialization: normalizeNullable(editForm.companyProfile.interviewerSpecialization),
            openSourceInsights: normalizeNullable(editForm.companyProfile.openSourceInsights)
          }
        })
      });
      onRefresh(data);
      setIsEditingVacancy(false);
      setEditNotice('✅ Зміни вакансії, факти компанії та нотатки збережено! Тепер вони автоматично враховуються у Тестах, Співбесіді та CV.');
    } catch (err) {
      setEditNotice(`⚠️ Помилка збереження: ${err.message}`);
    } finally {
      setIsSavingVacancyEdit(false);
    }
  };

  // Пошук / оновлення інфи про компанію та можливі проєкти для вже розпарсеної вакансії
  const handleResearchCompanyForVacancy = async (vac) => {
    if (!vac) return;
    setIsResearchingCompany(true);
    setEditNotice(null);
    try {
      const data = await apiFetch('/api/meet/dossier', {
        method: 'POST',
        body: JSON.stringify({
          vacancyId: vac.id,
          companyName: vac.company,
          interviewerInfo: vac.interviewDossier?.companyProfile?.interviewerSpecialization || '',
          previousInterviewNotes: vac.userNotes || vac.interviewDossier?.userNotes || ''
        })
      });
      // Перезавантажуємо bootstrap, щоб оновити збережене досьє на картці вакансії
      const refreshed = await apiFetch(`/api/bootstrap?vacancyId=${encodeURIComponent(vac.id)}`);
      onRefresh(refreshed);
      const cp = data.dossier?.companyProfile || {};
      const filledCount = Object.values(cp).filter(Boolean).length;
      setEditNotice(
        `🔎 Досьє компанії оновлено (${
          data.engine === 'gemini-llm' ? 'Google Gemini AI' : 'Адаптивний аналіз'
        }): заповнено ${filledCount} полів профілю, згенеровано ${
          data.dossier?.possibleProjects?.length || 0
        } можливих проєктів (невідоме чесно позначено N/A).`
      );
    } catch (err) {
      setEditNotice(`⚠️ Не вдалося оновити інфу про компанію: ${err.message}`);
    } finally {
      setIsResearchingCompany(false);
    }
  };

  // Додавання нового скіла, витягнутого парсером із вакансії, прямо в каталог і «Мої скіли»
  const handleAddExtractedSkillToProfile = async (skillItem) => {
    if (!skillItem?.name) return;
    setAddingSkillName(skillItem.name);
    setEditNotice(null);
    try {
      const data = await apiFetch('/api/skills/custom', {
        method: 'POST',
        body: JSON.stringify({
          name: skillItem.name,
          category: skillItem.category || 'Domain',
          initialEstimate: 45
        })
      });
      onRefresh(data);
      setEditNotice(`✅ Скіл «${skillItem.name}» додано у ваш профіль та каталог скілів!`);
    } catch (err) {
      setEditNotice(`⚠️ Не вдалося додати скіл: ${err.message}`);
    } finally {
      setAddingSkillName(null);
    }
  };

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

      <div className="grid-2" style={{ alignItems: 'stretch', marginBottom: '26px' }}>
        {/* Ліва колонка: LLM Парсер чужої вакансії (розтягується до висоти профілю вакансії справа!) */}
        <div
          className="glass-card"
          style={{ display: 'flex', flexDirection: 'column', height: '100%' }}
        >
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

          {/* Відображення згенерованого JSON об'єкта парсера (розтягується по всій висоті картки!) */}
          {parsedJsonResult && (
            <div style={{ marginTop: '18px', flex: '1 1 auto', display: 'flex', flexDirection: 'column', minHeight: '260px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--sky-800)' }}>
                  🔒 Збережено у «Мої приватні вакансії» ({parsedJsonResult.requiredSkills?.length || 0} скілів • рушій: {parsedJsonResult.parserEngine}):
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
                  flex: '1 1 260px',
                  minHeight: '260px',
                  maxHeight: 'none',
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
                disabled={isResearchingCompany}
                onClick={() => handleResearchCompanyForVacancy(currentVacancy)}
                title="Пошукати або оновити інформацію про компанію та можливі проєкти через AI"
              >
                {isResearchingCompany ? '⏳ Шукаємо інфу...' : '🔎 Пошукати інфу про компанію (AI)'}
              </button>
              {currentVacancy.isCustom && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() =>
                    isEditingVacancy && editForm?.id === currentVacancy.id
                      ? setIsEditingVacancy(false)
                      : openVacancyEditor(currentVacancy)
                  }
                >
                  ✏️ Редагувати вакансію / факти
                </button>
              )}
              <button
                type="button"
                className="btn-secondary"
                onClick={() => navigate('/roadmap')}
              >
                ✈️ Roadmap
              </button>
            </div>

            {editNotice && (
              <div
                style={{
                  background: editNotice.startsWith('⚠️') ? 'var(--rose-100)' : 'var(--emerald-100)',
                  color: editNotice.startsWith('⚠️') ? '#9f1239' : '#065f46',
                  borderRadius: '10px',
                  padding: '9px 12px',
                  marginBottom: '12px',
                  fontSize: '0.84rem',
                  fontWeight: 600
                }}
              >
                {editNotice}
              </div>
            )}

            {/* Інлайн-редактор власної приватної вакансії + фактів про компанію + нотаток Read AI */}
            {isEditingVacancy && editForm && editForm.id === currentVacancy.id && (
              <form
                onSubmit={handleSaveVacancyEdit}
                style={{
                  padding: '14px',
                  borderRadius: '14px',
                  border: '1px solid var(--sky-400)',
                  background: 'var(--surface-subtle)',
                  marginBottom: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}
              >
                <div className="page-header-row">
                  <strong style={{ fontSize: '0.9rem', color: 'var(--heading-color)' }}>
                    ✏️ Редагування вакансії, профілю компанії та фактів
                  </strong>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ padding: '3px 9px', fontSize: '0.74rem' }}
                    onClick={() => setIsEditingVacancy(false)}
                  >
                    ✕ Закрити
                  </button>
                </div>

                <div className="grid-2">
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '3px' }}>
                      Назва позиції:
                    </label>
                    <input
                      className="input-field"
                      style={{ fontSize: '0.84rem' }}
                      value={editForm.title}
                      onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '3px' }}>
                      Компанія:
                    </label>
                    <input
                      className="input-field"
                      style={{ fontSize: '0.84rem' }}
                      value={editForm.company}
                      onChange={(e) => setEditForm({ ...editForm, company: e.target.value })}
                    />
                  </div>
                </div>

                <div className="form-grid-3">
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '3px' }}>
                      Напрямок:
                    </label>
                    <select
                      className="select-field"
                      style={{ fontSize: '0.82rem' }}
                      value={editForm.track}
                      onChange={(e) => setEditForm({ ...editForm, track: e.target.value })}
                    >
                      <option value="Backend Developer">Backend Developer</option>
                      <option value="Fullstack Developer">Fullstack Developer</option>
                      <option value="Data Scientist">Data Scientist</option>
                      <option value="AI Engineer">AI Engineer</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '3px' }}>
                      Рівень:
                    </label>
                    <input
                      className="input-field"
                      style={{ fontSize: '0.82rem' }}
                      value={editForm.seniority}
                      onChange={(e) => setEditForm({ ...editForm, seniority: e.target.value })}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '3px' }}>
                      English:
                    </label>
                    <input
                      className="input-field"
                      style={{ fontSize: '0.82rem' }}
                      value={editForm.englishLevel}
                      onChange={(e) => setEditForm({ ...editForm, englishLevel: e.target.value })}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '3px' }}>
                    Опис вакансії:
                  </label>
                  <textarea
                    className="textarea-field"
                    rows={3}
                    style={{ fontSize: '0.82rem' }}
                    value={editForm.description}
                    onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                  />
                </div>

                <div className="grid-2">
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '3px' }}>
                      Чим займається компанія (N/A якщо порожньо):
                    </label>
                    <textarea
                      className="textarea-field"
                      rows={2}
                      style={{ fontSize: '0.8rem' }}
                      placeholder="N/A — допишіть факти про компанію..."
                      value={editForm.companyProfile.companyOverview}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          companyProfile: { ...editForm.companyProfile, companyOverview: e.target.value }
                        })
                      }
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '3px' }}>
                      Інсайти з відкритих джерел / відгуки:
                    </label>
                    <textarea
                      className="textarea-field"
                      rows={2}
                      style={{ fontSize: '0.8rem' }}
                      placeholder="N/A — допишіть знайдене в open-source..."
                      value={editForm.companyProfile.openSourceInsights}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          companyProfile: { ...editForm.companyProfile, openSourceInsights: e.target.value }
                        })
                      }
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '3px' }}>
                      Типовий формат співбесід:
                    </label>
                    <input
                      className="input-field"
                      style={{ fontSize: '0.8rem' }}
                      placeholder="N/A — напр., Case study + Live SQL"
                      value={editForm.companyProfile.typicalInterviewFormat}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          companyProfile: { ...editForm.companyProfile, typicalInterviewFormat: e.target.value }
                        })
                      }
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '3px' }}>
                      Інтерв’юер (ім’я / спеціалізація):
                    </label>
                    <input
                      className="input-field"
                      style={{ fontSize: '0.8rem' }}
                      placeholder="N/A — напр., Lead DS"
                      value={editForm.companyProfile.interviewerSpecialization}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          companyProfile: { ...editForm.companyProfile, interviewerSpecialization: e.target.value }
                        })
                      }
                    />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '3px' }}>
                    📝 Додаткові факти / нотатки від рекрутера / Read AI (ідуть у Співбесіду, Тести і CV):
                  </label>
                  <textarea
                    className="textarea-field"
                    rows={3}
                    style={{ fontSize: '0.82rem' }}
                    placeholder="Допишіть усе, що дізнались на скрінінгу або з Read AI..."
                    value={editForm.userNotes}
                    onChange={(e) => setEditForm({ ...editForm, userNotes: e.target.value })}
                  />
                </div>

                <div className="inline-action-row" style={{ gap: '8px' }}>
                  <button type="submit" className="btn-primary" disabled={isSavingVacancyEdit}>
                    {isSavingVacancyEdit ? '⏳ Зберігаємо...' : '💾 Зберегти зміни вакансії в БД'}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setIsEditingVacancy(false)}
                  >
                    Скасувати
                  </button>
                </div>
              </form>
            )}

            {/* Компактний перегляд уже розпарсеного досьє та можливих проєктів вакансії */}
            {currentVacancy.interviewDossier?.possibleProjects?.length > 0 && !isEditingVacancy && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: '12px',
                  background: 'var(--surface-subtle)',
                  border: '1px solid var(--sky-200)',
                  marginBottom: '14px',
                  fontSize: '0.8rem'
                }}
              >
                <div style={{ fontWeight: 700, color: 'var(--heading-color)', marginBottom: '4px' }}>
                  🔮 Розпарсене досьє та можливі проєкти ({currentVacancy.interviewDossier.possibleProjects.length}):
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginBottom: currentVacancy.userNotes ? '6px' : 0 }}>
                  {currentVacancy.interviewDossier.possibleProjects.map((p) => (
                    <span key={p.id} className="stage-chip" style={{ fontSize: '0.74rem' }}>
                      🚀 {p.title}
                    </span>
                  ))}
                </div>
                {currentVacancy.userNotes && (
                  <div style={{ color: 'var(--sky-800)', fontSize: '0.78rem' }}>
                    <strong>📝 Ваші нотатки:</strong> {currentVacancy.userNotes.slice(0, 180)}
                    {currentVacancy.userNotes.length > 180 ? '…' : ''}
                  </div>
                )}
              </div>
            )}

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

            {/* Нові скіли з вакансії, яких ще не було в базовій БД — 1 клік додати в профіль! */}
            {(currentVacancy.requiredSkills || []).some((rs) => rs.isExternalSkill) && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: '12px',
                  background: 'var(--amber-100)',
                  border: '1px solid rgba(217, 119, 6, 0.35)',
                  marginBottom: '12px',
                  fontSize: '0.8rem',
                  color: '#92400e'
                }}
              >
                <div style={{ fontWeight: 700, marginBottom: '6px' }}>
                  ✨ Нові скіли з вакансії (ще немає у вашому профілі — натисніть, щоб додати):
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {(currentVacancy.requiredSkills || [])
                    .filter((rs) => rs.isExternalSkill)
                    .map((rs) => (
                      <button
                        key={rs.skillId}
                        type="button"
                        className="btn-secondary"
                        style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                        disabled={addingSkillName === rs.name}
                        onClick={() => handleAddExtractedSkillToProfile(rs)}
                      >
                        {addingSkillName === rs.name ? '⏳...' : `+ ${rs.name}`}
                      </button>
                    ))}
                </div>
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
                      style={{ padding: '5px 10px', fontSize: '0.76rem' }}
                      onClick={() => {
                        onSelectVacancy(vac.id);
                        openVacancyEditor(vac);
                      }}
                    >
                      ✏️ Правити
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
