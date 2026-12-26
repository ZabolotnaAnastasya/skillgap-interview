import React, { useEffect, useMemo, useState } from 'react';
import SkillFlagCard from '../components/SkillFlagCard.jsx';
import { apiFetch } from '../services/api.js';
import {
  downloadCvDocxFile,
  normalizeSkillCapitalization,
  splitTextWithBoldKeywords
} from '../utils/cvDocxExporter.js';

const CV_DRAFT_STORAGE_KEY = 'skyprep_cv_builder_draft_v2';

function HighlightedText({ text, keywords }) {
  const parts = useMemo(() => splitTextWithBoldKeywords(text, keywords), [text, keywords]);
  return (
    <>
      {parts.map((part, idx) =>
        part.bold ? (
          <strong key={idx} style={{ color: 'var(--heading-color)', fontWeight: 800 }}>
            {part.text}
          </strong>
        ) : (
          <React.Fragment key={idx}>{part.text}</React.Fragment>
        )
      )}
    </>
  );
}

function buildInitialCvDraft({ user, generatedCv, userSkills }) {
  const defaultSkills = [
    ...new Set(
      (userSkills || [])
        .map((s) => normalizeSkillCapitalization(s.skillName))
        .filter(Boolean)
    )
  ];

  const defaultExperience = (generatedCv?.suggestedProjectsSection || []).map((proj, idx) => ({
    id: `exp_${idx + 1}`,
    enabled: true,
    roleTitle: proj.title || `${user?.targetRole || 'Software Engineer'} Project`,
    period: proj.period || '2025 – Present',
    bulletsText: (proj.bullets || []).join('\n'),
    techStack: proj.techStack || defaultSkills.slice(0, 5).join(', ')
  }));

  return {
    headline: generatedCv?.targetHeadline || `${user?.seniority || 'Junior'} ${user?.targetRole || 'Developer'}`,
    githubUrl: '',
    linkedinUrl: '',
    photoDataUrl: '',
    summary: generatedCv?.summary || '',
    sections: {
      summary: true,
      hardSkills: true,
      experience: true,
      education: true,
      publications: false,
      achievements: true,
      softSkills: false
    },
    includedHardSkills: defaultSkills,
    experienceItems: defaultExperience,
    educationItems: [
      {
        id: 'edu_1',
        enabled: true,
        text: 'B.Sc. in Computer Science — Lviv Polytechnic National University (Specialty 122)'
      },
      {
        id: 'edu_2',
        enabled: true,
        text: 'Relevant Tech Courses & Certificates (add Genesis Tech / Data Science School / AI courses)'
      }
    ],
    publications: [
      {
        id: 'pub_1',
        enabled: true,
        title: 'Co-author of research publication in AI/ML & applied systems (2025)',
        link: ''
      }
    ],
    achievements: [
      {
        id: 'ach_1',
        enabled: true,
        text: 'Completed specialized technical training & verified core competencies via SkyPrep AI'
      }
    ],
    softSkills: (
      generatedCv?.defaultSoftSkills || [
        {
          name: 'Collaboration & Teamwork',
          proof: 'Effective collaboration across cross-functional engineering and product teams'
        },
        {
          name: 'Adaptability & Flexibility',
          proof: 'Ability to adjust quickly to changing priorities and requirements'
        },
        {
          name: 'Resilience & Composure',
          proof: 'Ability to stay focused and productive under pressure'
        }
      ]
    ).map((s, idx) => ({ id: `soft_${idx + 1}`, enabled: true, ...s }))
  };
}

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

  const targetVacancy = vacancies.find((v) => v.id === activeVacancyId) || vacancies[0];
  const generatedCv = cvData?.generatedCv || {};
  const recommendations = cvData?.recommendations || [];
  const verifiedSkills = userSkills.filter((s) => s.effectiveStatus === 'verified');
  const lastThreeInterviews = interviewHistory.slice(0, 3);

  const skillNameById = useMemo(
    () => new Map(skillsCatalog.map((s) => [s.id, s.name])),
    [skillsCatalog]
  );

  const modeLabelMap = {
    full_interview: '📝 Тренування',
    case_study: '📊 Бізнес-кейс',
    seasonal_reverify: '🔄 Сезонний тест',
    recruiter_meet: '🎥 Співбесіда (Міт)'
  };

  // Ключові слова обраної вакансії для автоматичного жирного виділення в CV та .docx
  const vacancyKeywords = useMemo(() => {
    const base = [
      ...(generatedCv?.vacancyKeywords || []),
      ...(targetVacancy?.requiredSkills || []).map((rs) => rs.name),
      ...(targetVacancy?.requiredSkills || [])
        .map((rs) => rs.name.split(/[&,(]/)[0].trim())
        .filter((w) => w.length >= 2)
    ];
    return [...new Set(base.filter(Boolean))];
  }, [generatedCv?.vacancyKeywords, targetVacancy?.id]);

  // Стан конструктора CV (зберігається в localStorage для конкретного користувача)
  const storageKey = `${CV_DRAFT_STORAGE_KEY}_${user?.id || 'guest'}`;
  const [cvDraft, setCvDraft] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(storageKey);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed && parsed.sections) return parsed;
        }
      } catch {
        // ігноруємо пошкоджений кеш
      }
    }
    return buildInitialCvDraft({ user, generatedCv, userSkills });
  });

  const [showBuilder, setShowBuilder] = useState(true);
  const [showRecruiterTips, setShowRecruiterTips] = useState(false);
  const [extraHardSkillInput, setExtraHardSkillInput] = useState('');
  const [photoError, setPhotoError] = useState(null);

  // Верифікація коду справжності скіла SKY-XXXX-XXXX
  const [verifyCodeInput, setVerifyCodeInput] = useState('');
  const [verifyResult, setVerifyResult] = useState(null);
  const [isVerifying, setIsVerifying] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(storageKey, JSON.stringify(cvDraft));
      } catch {
        // якщо фото перевищило квоту localStorage — не ламаємо роботу
      }
    }
  }, [cvDraft, storageKey]);

  // Усі доступні Hard Skills для вибору (профільні + додані вручну у CV)
  const allCandidateHardSkills = useMemo(() => {
    const fromProfile = userSkills.map((s) => normalizeSkillCapitalization(s.skillName));
    const fromVacancy = (targetVacancy?.requiredSkills || []).map((rs) =>
      normalizeSkillCapitalization(rs.name)
    );
    return [...new Set([...fromProfile, ...fromVacancy, ...(cvDraft.includedHardSkills || [])])].filter(
      Boolean
    );
  }, [userSkills, targetVacancy?.id, cvDraft.includedHardSkills]);

  const toggleSection = (key) => {
    setCvDraft((prev) => ({
      ...prev,
      sections: { ...prev.sections, [key]: !prev.sections[key] }
    }));
  };

  const toggleHardSkillInCv = (skillLabel) => {
    const normalized = normalizeSkillCapitalization(skillLabel);
    setCvDraft((prev) => {
      const exists = prev.includedHardSkills.includes(normalized);
      return {
        ...prev,
        includedHardSkills: exists
          ? prev.includedHardSkills.filter((s) => s !== normalized)
          : [...prev.includedHardSkills, normalized]
      };
    });
  };

  const handleAddCustomCvSkill = (e) => {
    e.preventDefault();
    const normalized = normalizeSkillCapitalization(extraHardSkillInput);
    if (normalized.length < 2) return;
    setCvDraft((prev) => ({
      ...prev,
      includedHardSkills: prev.includedHardSkills.includes(normalized)
        ? prev.includedHardSkills
        : [...prev.includedHardSkills, normalized]
    }));
    setExtraHardSkillInput('');
  };

  const handlePhotoUpload = (e) => {
    setPhotoError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg)$/i.test(file.type)) {
      setPhotoError('Підтримуються зображення формату PNG або JPG (для коректного вбудовування у PDF та Word .docx).');
      return;
    }
    if (file.size > 1.8 * 1024 * 1024) {
      setPhotoError('Оберіть фото до 1.8 МБ.');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      setCvDraft((prev) => ({ ...prev, photoDataUrl: String(reader.result || '') }));
    };
    reader.readAsDataURL(file);
  };

  const handleVerifyCode = async (codeOverride = null) => {
    const code = String(codeOverride ?? verifyCodeInput).trim().toUpperCase();
    if (!code) return;
    setVerifyCodeInput(code);
    setIsVerifying(true);
    setVerifyResult(null);
    try {
      const data = await apiFetch(`/api/verify/${encodeURIComponent(code)}`);
      setVerifyResult(data);
    } catch (err) {
      // Якщо бекенд ще не має /api/verify/:code — перевіряємо по локальному списку користувача
      const localMatch = userSkills.find((s) => s.verificationCode === code);
      if (localMatch) {
        setVerifyResult({
          valid: true,
          code,
          candidateName: user?.name,
          targetRole: user?.targetRole,
          skillName: localMatch.skillName,
          masteryScore: localMatch.effectiveMasteryScore,
          status: localMatch.effectiveStatus,
          verifiedAt: localMatch.lastVerifiedAt
        });
      } else {
        setVerifyResult({
          valid: false,
          code,
          error: err.message || 'Код підтвердження не знайдено.'
        });
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const buildStructuredCvForExport = () => ({
    fullName: user?.name || generatedCv.fullName || 'Candidate',
    email: user?.email || generatedCv.email || '',
    englishLevel: user?.englishLevel || generatedCv.englishLevel || 'B2',
    headline: cvDraft.headline,
    githubUrl: cvDraft.githubUrl,
    linkedinUrl: cvDraft.linkedinUrl,
    photoDataUrl: cvDraft.photoDataUrl,
    summary: cvDraft.summary,
    sections: cvDraft.sections,
    includedHardSkills: cvDraft.includedHardSkills,
    experienceItems: (cvDraft.experienceItems || []).map((item) => ({
      ...item,
      bullets: String(item.bulletsText || '')
        .split('\n')
        .map((line) => line.trim().replace(/^[-•*]\s*/, ''))
        .filter(Boolean)
    })),
    educationItems: cvDraft.educationItems || [],
    publications: cvDraft.publications || [],
    achievements: cvDraft.achievements || [],
    softSkills: cvDraft.softSkills || []
  });

  const handleDownloadDocx = () => {
    const safeName = (user?.name || 'Candidate').replace(/\s+/g, '_');
    downloadCvDocxFile(
      {
        cvState: buildStructuredCvForExport(),
        keywords: vacancyKeywords,
        userSkills,
        lastThreeInterviews,
        skillNameById,
        modeLabelMap
      },
      `CV_and_SkyPrep_Report_${safeName}.docx`
    );
  };

  const handleDownloadJson = () => {
    const payload = {
      generatedAt: new Date().toISOString(),
      candidate: user,
      targetVacancy: targetVacancy?.title,
      matchScore: activeAnalysis?.currentMatchScore,
      cv: buildStructuredCvForExport(),
      skillsCertificate: userSkills.map((s) => ({
        skillName: s.skillName,
        score: s.effectiveMasteryScore,
        status: s.effectiveStatus,
        verificationCode: s.verificationCode || null
      })),
      lastThreeInterviews
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `CV_and_Skill_Report_${(user?.name || 'Candidate').replace(/\s+/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportReadyCv = buildStructuredCvForExport();

  return (
    <div style={{ width: '100%', maxWidth: '100%' }}>
      {/* Верхня панель експорту та керування конструктором (не друкується) */}
      <div className="glass-card no-print" style={{ marginBottom: '18px' }}>
        <div className="page-header-row" style={{ marginBottom: '12px' }}>
          <div style={{ minWidth: 0, flex: '1 1 260px' }}>
            <span className="skill-category-tag">Резюме та 4-сторінкова звітність</span>
            <h1 style={{ margin: '4px 0 6px', fontSize: '1.55rem', color: 'var(--heading-color)' }}>
              Конструктор CV, Сертифікат та Журнал
            </h1>
            <p style={{ margin: 0, color: 'var(--slate-700)', fontSize: '0.88rem' }}>
              Структура PDF / Word: <strong>Стор. 1–2</strong> — одноколонкове CV із жирними ключовими словами під вакансію «{targetVacancy?.title}» • <strong>Стор. 3</strong> — офіційне підтвердження SkyPrep із кодами • <strong>Стор. 4</strong> — останні 3 співбесіди.
            </p>
          </div>

          <div className="inline-action-row" style={{ gap: '8px' }}>
            <button type="button" className="btn-primary" onClick={() => window.print()}>
              🖨️ Друк / PDF
            </button>
            <button type="button" className="btn-amber" onClick={handleDownloadDocx}>
              📝 Зберегти .docx (Word)
            </button>
            <button type="button" className="btn-secondary" onClick={handleDownloadJson}>
              📥 JSON
            </button>
          </div>
        </div>

        <div className="inline-action-row" style={{ gap: '8px' }}>
          <button
            type="button"
            className={showBuilder ? 'btn-primary' : 'btn-secondary'}
            style={{ padding: '6px 12px', fontSize: '0.82rem' }}
            onClick={() => setShowBuilder((v) => !v)}
          >
            ⚙️ Редактор і перемикачі CV {showBuilder ? '▲' : '▼'}
          </button>
          <button
            type="button"
            className={showRecruiterTips ? 'btn-primary' : 'btn-secondary'}
            style={{ padding: '6px 12px', fontSize: '0.82rem' }}
            onClick={() => setShowRecruiterTips((v) => !v)}
          >
            💡 Поради рекрутерів ({recommendations.length}) {showRecruiterTips ? '▲' : '▼'}
          </button>
          <button
            type="button"
            className="btn-secondary"
            style={{ padding: '6px 12px', fontSize: '0.82rem' }}
            onClick={() => setCvDraft(buildInitialCvDraft({ user, generatedCv, userSkills }))}
          >
            ↺ Скинути шаблон CV
          </button>
        </div>
      </div>

      {/* Панель порад рекрутерів (не друкується) */}
      {showRecruiterTips && (
        <div className="glass-card no-print" style={{ marginBottom: '18px' }}>
          <h3 style={{ margin: '0 0 12px', color: 'var(--heading-color)' }}>
            💡 Персональні рекомендації для сильного ATS-резюме
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: '100%' }}>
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
        </div>
      )}

      {/* Панель редагування та вибору пунктів CV (не друкується) */}
      {showBuilder && (
        <div className="glass-card no-print" style={{ marginBottom: '20px' }}>
          <h3 style={{ margin: '0 0 12px', color: 'var(--heading-color)' }}>
            ⚙️ Налаштування CV: фото, розділи, скіли та контент
          </h3>

          {/* Перемикачі розділів */}
          <div style={{ marginBottom: '16px' }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--slate-700)', marginBottom: '6px' }}>
              Які розділи включити у резюме (натисніть, щоб показати або приховати):
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {[
                { key: 'summary', label: 'Summary' },
                { key: 'hardSkills', label: 'Hard Skills' },
                { key: 'experience', label: 'Experience & Projects' },
                { key: 'education', label: 'Education & Certifications' },
                { key: 'publications', label: 'Publications & Conferences' },
                { key: 'achievements', label: 'Achievements' },
                { key: 'softSkills', label: 'Soft Skills (Компетенція — доказ)' }
              ].map((sec) => (
                <button
                  key={sec.key}
                  type="button"
                  className={cvDraft.sections[sec.key] ? 'btn-primary' : 'btn-secondary'}
                  style={{ padding: '5px 11px', fontSize: '0.78rem' }}
                  onClick={() => toggleSection(sec.key)}
                >
                  {cvDraft.sections[sec.key] ? '✓ ' : '+ '}
                  {sec.label}
                </button>
              ))}
            </div>
          </div>

          {/* Шапка: фото, тайтл, GitHub, LinkedIn */}
          <div className="grid-2" style={{ marginBottom: '14px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>
                Тайтл під іменем (для рекрутерів та ATS):
              </label>
              <input
                type="text"
                className="input-field"
                placeholder="Напр., AI/ML Engineer Intern | Data Science Student"
                value={cvDraft.headline}
                onChange={(e) => setCvDraft({ ...cvDraft, headline: e.target.value })}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>
                Фото для CV (опціонально, PNG/JPG):
              </label>
              <div className="inline-action-row" style={{ gap: '8px' }}>
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  className="input-field"
                  style={{ flex: '1 1 180px', padding: '7px' }}
                  onChange={handlePhotoUpload}
                />
                {cvDraft.photoDataUrl && (
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ padding: '7px 10px', fontSize: '0.78rem' }}
                    onClick={() => setCvDraft({ ...cvDraft, photoDataUrl: '' })}
                  >
                    ✕ Прибрати
                  </button>
                )}
              </div>
              {photoError && (
                <div style={{ fontSize: '0.76rem', color: 'var(--rose-600)', marginTop: '4px' }}>
                  ⚠️ {photoError}
                </div>
              )}
            </div>
          </div>

          <div className="grid-2" style={{ marginBottom: '14px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>
                GitHub URL (pet-проєкти, ноутбуки):
              </label>
              <input
                type="url"
                className="input-field"
                placeholder="https://github.com/username"
                value={cvDraft.githubUrl}
                onChange={(e) => setCvDraft({ ...cvDraft, githubUrl: e.target.value })}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>
                LinkedIn URL (опціонально):
              </label>
              <input
                type="url"
                className="input-field"
                placeholder="https://linkedin.com/in/username"
                value={cvDraft.linkedinUrl}
                onChange={(e) => setCvDraft({ ...cvDraft, linkedinUrl: e.target.value })}
              />
            </div>
          </div>

          {/* Summary */}
          {cvDraft.sections.summary && (
            <div style={{ marginBottom: '14px' }}>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>
                Summary (ключові слова під вакансію автоматично виділяться жирним у CV):
              </label>
              <textarea
                className="textarea-field"
                rows={3}
                value={cvDraft.summary}
                onChange={(e) => setCvDraft({ ...cvDraft, summary: e.target.value })}
              />
            </div>
          )}

          {/* Hard Skills — вибір/додавання/прибирання інструментів */}
          {cvDraft.sections.hardSkills && (
            <div
              style={{
                marginBottom: '14px',
                padding: '12px',
                borderRadius: '12px',
                background: 'var(--surface-subtle)',
                border: '1px solid var(--sky-200)'
              }}
            >
              <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: '8px', color: 'var(--heading-color)' }}>
                Hard Skills у CV (обирайте тільки релевантні або додайте потрібний інструмент — перша літера нормалізується автоматично):
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
                {allCandidateHardSkills.map((sk) => {
                  const active = cvDraft.includedHardSkills.includes(sk);
                  return (
                    <button
                      key={sk}
                      type="button"
                      className={active ? 'btn-primary' : 'btn-secondary'}
                      style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                      onClick={() => toggleHardSkillInCv(sk)}
                    >
                      {active ? '✓ ' : '+ '}
                      {sk}
                    </button>
                  );
                })}
              </div>
              <form onSubmit={handleAddCustomCvSkill} className="inline-action-row" style={{ gap: '8px' }}>
                <input
                  type="text"
                  className="input-field"
                  style={{ flex: '1 1 200px', padding: '7px 10px', fontSize: '0.82rem' }}
                  placeholder="Додати інструмент у CV (напр., TensorFlow, Operating Systems, Azure, dbt)..."
                  value={extraHardSkillInput}
                  onChange={(e) => setExtraHardSkillInput(e.target.value)}
                />
                <button type="submit" className="btn-secondary" style={{ padding: '7px 12px', fontSize: '0.8rem' }}>
                  + Додати в CV
                </button>
              </form>
            </div>
          )}

          {/* Досвід / Проєкти */}
          {cvDraft.sections.experience && (
            <div style={{ marginBottom: '14px' }}>
              <div className="page-header-row" style={{ marginBottom: '8px' }}>
                <label style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--heading-color)' }}>
                  Experience & Projects (action-oriented, кожен пункт із нового рядка):
                </label>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                  onClick={() =>
                    setCvDraft((prev) => ({
                      ...prev,
                      experienceItems: [
                        ...prev.experienceItems,
                        {
                          id: `exp_${Date.now()}`,
                          enabled: true,
                          roleTitle: 'Research Assistant / Project Role | Organization',
                          period: '2024 – Present',
                          bulletsText:
                            'Developed data preprocessing pipeline using Python and Pandas.\nBuilt predictive model and evaluated results with cross-validation.',
                          techStack: 'Python, Pandas, scikit-learn'
                        }
                      ]
                    }))
                  }
                >
                  + Додати досвід / проєкт
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {(cvDraft.experienceItems || []).map((item, idx) => (
                  <div
                    key={item.id}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '10px',
                      border: '1px solid var(--sky-200)',
                      background: 'var(--bg-card)'
                    }}
                  >
                    <div className="inline-action-row" style={{ marginBottom: '8px', justifyContent: 'space-between' }}>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: 700 }}>
                        <input
                          type="checkbox"
                          checked={item.enabled !== false}
                          onChange={(e) =>
                            setCvDraft((prev) => {
                              const copy = [...prev.experienceItems];
                              copy[idx] = { ...copy[idx], enabled: e.target.checked };
                              return { ...prev, experienceItems: copy };
                            })
                          }
                        />
                        Включити блок #{idx + 1} у CV
                      </label>
                      {cvDraft.experienceItems.length > 1 && (
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                          onClick={() =>
                            setCvDraft((prev) => ({
                              ...prev,
                              experienceItems: prev.experienceItems.filter((x) => x.id !== item.id)
                            }))
                          }
                        >
                          Видалити
                        </button>
                      )}
                    </div>
                    <div className="grid-2" style={{ marginBottom: '6px' }}>
                      <input
                        type="text"
                        className="input-field"
                        style={{ fontSize: '0.82rem' }}
                        placeholder="Посада / Назва проєкту"
                        value={item.roleTitle}
                        onChange={(e) =>
                          setCvDraft((prev) => {
                            const copy = [...prev.experienceItems];
                            copy[idx] = { ...copy[idx], roleTitle: e.target.value };
                            return { ...prev, experienceItems: copy };
                          })
                        }
                      />
                      <input
                        type="text"
                        className="input-field"
                        style={{ fontSize: '0.82rem' }}
                        placeholder="Період (напр., Sep 2024 – Present)"
                        value={item.period}
                        onChange={(e) =>
                          setCvDraft((prev) => {
                            const copy = [...prev.experienceItems];
                            copy[idx] = { ...copy[idx], period: e.target.value };
                            return { ...prev, experienceItems: copy };
                          })
                        }
                      />
                    </div>
                    <textarea
                      className="textarea-field"
                      rows={3}
                      style={{ fontSize: '0.82rem', marginBottom: '6px' }}
                      placeholder="Кожне досягнення з нового рядка (Action Verb + Tech + Result)..."
                      value={item.bulletsText}
                      onChange={(e) =>
                        setCvDraft((prev) => {
                          const copy = [...prev.experienceItems];
                          copy[idx] = { ...copy[idx], bulletsText: e.target.value };
                          return { ...prev, experienceItems: copy };
                        })
                      }
                    />
                    <input
                      type="text"
                      className="input-field"
                      style={{ fontSize: '0.8rem' }}
                      placeholder="Tech stack (напр., Python, Pandas, TensorFlow, SQL)"
                      value={item.techStack}
                      onChange={(e) =>
                        setCvDraft((prev) => {
                          const copy = [...prev.experienceItems];
                          copy[idx] = { ...copy[idx], techStack: e.target.value };
                          return { ...prev, experienceItems: copy };
                        })
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Додаткові компактні секції: Education, Publications, Achievements, Soft Skills */}
          <div className="grid-2">
            {cvDraft.sections.education && (
              <div>
                <div className="page-header-row" style={{ marginBottom: '6px' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700 }}>Education & Certifications:</label>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                    onClick={() =>
                      setCvDraft((prev) => ({
                        ...prev,
                        educationItems: [...prev.educationItems, { id: `edu_${Date.now()}`, enabled: true, text: '' }]
                      }))
                    }
                  >
                    + Додати
                  </button>
                </div>
                {(cvDraft.educationItems || []).map((ed, idx) => (
                  <div key={ed.id} className="inline-action-row" style={{ gap: '6px', marginBottom: '6px' }}>
                    <input
                      type="checkbox"
                      checked={ed.enabled !== false}
                      onChange={(e) =>
                        setCvDraft((prev) => {
                          const copy = [...prev.educationItems];
                          copy[idx] = { ...copy[idx], enabled: e.target.checked };
                          return { ...prev, educationItems: copy };
                        })
                      }
                    />
                    <input
                      type="text"
                      className="input-field"
                      style={{ flex: 1, fontSize: '0.8rem', padding: '6px 9px' }}
                      placeholder="Університет або сертифікат (напр., Genesis Tech)..."
                      value={ed.text}
                      onChange={(e) =>
                        setCvDraft((prev) => {
                          const copy = [...prev.educationItems];
                          copy[idx] = { ...copy[idx], text: e.target.value };
                          return { ...prev, educationItems: copy };
                        })
                      }
                    />
                  </div>
                ))}
              </div>
            )}

            {cvDraft.sections.achievements && (
              <div>
                <div className="page-header-row" style={{ marginBottom: '6px' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700 }}>Achievements (2–4 ключових):</label>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                    onClick={() =>
                      setCvDraft((prev) => ({
                        ...prev,
                        achievements: [...prev.achievements, { id: `ach_${Date.now()}`, enabled: true, text: '' }]
                      }))
                    }
                  >
                    + Додати
                  </button>
                </div>
                {(cvDraft.achievements || []).map((ach, idx) => (
                  <div key={ach.id} className="inline-action-row" style={{ gap: '6px', marginBottom: '6px' }}>
                    <input
                      type="checkbox"
                      checked={ach.enabled !== false}
                      onChange={(e) =>
                        setCvDraft((prev) => {
                          const copy = [...prev.achievements];
                          copy[idx] = { ...copy[idx], enabled: e.target.checked };
                          return { ...prev, achievements: copy };
                        })
                      }
                    />
                    <input
                      type="text"
                      className="input-field"
                      style={{ flex: 1, fontSize: '0.8rem', padding: '6px 9px' }}
                      placeholder="Напр., Data Science School, DES-2026..."
                      value={ach.text}
                      onChange={(e) =>
                        setCvDraft((prev) => {
                          const copy = [...prev.achievements];
                          copy[idx] = { ...copy[idx], text: e.target.value };
                          return { ...prev, achievements: copy };
                        })
                      }
                    />
                  </div>
                ))}
              </div>
            )}

            {cvDraft.sections.publications && (
              <div>
                <div className="page-header-row" style={{ marginBottom: '6px' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700 }}>
                    Publications & Conferences (додавайте лінк якщо є):
                  </label>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                    onClick={() =>
                      setCvDraft((prev) => ({
                        ...prev,
                        publications: [
                          ...prev.publications,
                          { id: `pub_${Date.now()}`, enabled: true, title: '', link: '' }
                        ]
                      }))
                    }
                  >
                    + Додати
                  </button>
                </div>
                {(cvDraft.publications || []).map((pub, idx) => (
                  <div key={pub.id} style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '8px' }}>
                    <div className="inline-action-row" style={{ gap: '6px' }}>
                      <input
                        type="checkbox"
                        checked={pub.enabled !== false}
                        onChange={(e) =>
                          setCvDraft((prev) => {
                            const copy = [...prev.publications];
                            copy[idx] = { ...copy[idx], enabled: e.target.checked };
                            return { ...prev, publications: copy };
                          })
                        }
                      />
                      <input
                        type="text"
                        className="input-field"
                        style={{ flex: 1, fontSize: '0.8rem', padding: '6px 9px' }}
                        placeholder="Назва публікації (Scopus/WoS) або конференції..."
                        value={pub.title}
                        onChange={(e) =>
                          setCvDraft((prev) => {
                            const copy = [...prev.publications];
                            copy[idx] = { ...copy[idx], title: e.target.value };
                            return { ...prev, publications: copy };
                          })
                        }
                      />
                    </div>
                    <input
                      type="url"
                      className="input-field"
                      style={{ fontSize: '0.76rem', padding: '5px 9px', marginLeft: '22px' }}
                      placeholder="Посилання (опціонально — якщо немає, залиште порожнім)"
                      value={pub.link || ''}
                      onChange={(e) =>
                        setCvDraft((prev) => {
                          const copy = [...prev.publications];
                          copy[idx] = { ...copy[idx], link: e.target.value };
                          return { ...prev, publications: copy };
                        })
                      }
                    />
                  </div>
                ))}
              </div>
            )}

            {cvDraft.sections.softSkills && (
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                  Soft Skills (формат: Компетенція — підтвердження):
                </label>
                {(cvDraft.softSkills || []).map((sf, idx) => (
                  <div key={sf.id} className="inline-action-row" style={{ gap: '6px', marginBottom: '6px' }}>
                    <input
                      type="checkbox"
                      checked={sf.enabled !== false}
                      onChange={(e) =>
                        setCvDraft((prev) => {
                          const copy = [...prev.softSkills];
                          copy[idx] = { ...copy[idx], enabled: e.target.checked };
                          return { ...prev, softSkills: copy };
                        })
                      }
                    />
                    <input
                      type="text"
                      className="input-field"
                      style={{ flex: '0 1 160px', fontSize: '0.78rem', padding: '6px 8px' }}
                      value={sf.name}
                      onChange={(e) =>
                        setCvDraft((prev) => {
                          const copy = [...prev.softSkills];
                          copy[idx] = { ...copy[idx], name: e.target.value };
                          return { ...prev, softSkills: copy };
                        })
                      }
                    />
                    <input
                      type="text"
                      className="input-field"
                      style={{ flex: '1 1 200px', fontSize: '0.78rem', padding: '6px 8px' }}
                      value={sf.proof}
                      onChange={(e) =>
                        setCvDraft((prev) => {
                          const copy = [...prev.softSkills];
                          copy[idx] = { ...copy[idx], proof: e.target.value };
                          return { ...prev, softSkills: copy };
                        })
                      }
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* СТОРІНКИ 1–2 PDF: ПОВНЕ ОДНОКОЛОНКОВЕ CV (без кількох колонок тексту!) */}
      {/* ===================================================================== */}
      <div className="glass-card glass-card-strong" style={{ marginBottom: '22px' }}>
        <div className="cv-single-column-sheet">
          {/* Шапка CV (Фото + ПІБ + Тайтл + Контакти) */}
          <div className="cv-header-flex">
            {exportReadyCv.photoDataUrl && (
              <img
                src={exportReadyCv.photoDataUrl}
                alt={exportReadyCv.fullName}
                className="cv-avatar-photo"
              />
            )}
            <div style={{ minWidth: 0, flex: '1 1 240px' }}>
              <span className="skill-category-tag no-print">
                Стор. 1–2 PDF • Одноколонкове ATS-резюме (ключові слова під вакансію виділені жирним)
              </span>
              <h2 style={{ margin: '4px 0 2px', fontSize: '1.6rem', color: 'var(--heading-color)' }}>
                {exportReadyCv.fullName}
              </h2>
              <div style={{ fontWeight: 700, color: 'var(--sky-700)', fontSize: '1.02rem' }}>
                {exportReadyCv.headline}
              </div>
              <div
                style={{
                  fontSize: '0.84rem',
                  color: 'var(--slate-500)',
                  marginTop: '6px',
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '10px',
                  wordBreak: 'break-word'
                }}
              >
                <span>📧 {exportReadyCv.email}</span>
                <span>🌐 English: {exportReadyCv.englishLevel}</span>
                {exportReadyCv.githubUrl && (
                  <a
                    href={exportReadyCv.githubUrl}
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: 'var(--sky-700)', fontWeight: 700 }}
                  >
                    💻 GitHub
                  </a>
                )}
                {exportReadyCv.linkedinUrl && (
                  <a
                    href={exportReadyCv.linkedinUrl}
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: 'var(--sky-700)', fontWeight: 700 }}
                  >
                    🔗 LinkedIn
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* SUMMARY */}
          {exportReadyCv.sections.summary && exportReadyCv.summary && (
            <section className="cv-section-block">
              <h3 className="cv-section-heading">Summary</h3>
              <p style={{ margin: 0, fontSize: '0.92rem', lineHeight: 1.6, color: 'var(--text-main)' }}>
                <HighlightedText text={exportReadyCv.summary} keywords={vacancyKeywords} />
              </p>
            </section>
          )}

          {/* HARD SKILLS */}
          {exportReadyCv.sections.hardSkills && exportReadyCv.includedHardSkills.length > 0 && (
            <section className="cv-section-block">
              <h3 className="cv-section-heading">Hard Skills</h3>
              <p style={{ margin: 0, fontSize: '0.9rem', lineHeight: 1.7, color: 'var(--text-main)' }}>
                <HighlightedText
                  text={exportReadyCv.includedHardSkills
                    .map((s) => normalizeSkillCapitalization(s))
                    .join('  •  ')}
                  keywords={vacancyKeywords}
                />
              </p>
            </section>
          )}

          {/* EXPERIENCE & PROJECTS (збільшені відступи для легкої читабельності!) */}
          {exportReadyCv.sections.experience &&
            exportReadyCv.experienceItems.some((e) => e.enabled !== false) && (
              <section className="cv-section-block">
                <h3 className="cv-section-heading">Experience & Projects</h3>
                {exportReadyCv.experienceItems
                  .filter((e) => e.enabled !== false)
                  .map((proj) => (
                    <div key={proj.id} className="cv-exp-entry">
                      <div className="page-header-row" style={{ marginBottom: '6px' }}>
                        <strong style={{ fontSize: '0.98rem', color: 'var(--heading-color)' }}>
                          {proj.roleTitle}
                        </strong>
                        {proj.period && (
                          <span style={{ fontSize: '0.82rem', color: 'var(--slate-500)', fontWeight: 600 }}>
                            {proj.period}
                          </span>
                        )}
                      </div>
                      <ul
                        style={{
                          margin: '0 0 8px',
                          paddingLeft: '20px',
                          fontSize: '0.89rem',
                          lineHeight: 1.6,
                          color: 'var(--text-main)'
                        }}
                      >
                        {(proj.bullets || []).map((b, j) => (
                          <li key={j} style={{ marginBottom: '5px' }}>
                            <HighlightedText text={b} keywords={vacancyKeywords} />
                          </li>
                        ))}
                      </ul>
                      {proj.techStack && (
                        <div style={{ fontSize: '0.83rem', color: 'var(--sky-800)' }}>
                          <strong>Tech stack: </strong>
                          <HighlightedText text={proj.techStack} keywords={vacancyKeywords} />
                        </div>
                      )}
                    </div>
                  ))}
              </section>
            )}

          {/* EDUCATION & CERTIFICATIONS */}
          {exportReadyCv.sections.education &&
            exportReadyCv.educationItems.some((e) => e.enabled !== false && e.text.trim()) && (
              <section className="cv-section-block">
                <h3 className="cv-section-heading">Education & Certifications</h3>
                <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '0.89rem', lineHeight: 1.6 }}>
                  {exportReadyCv.educationItems
                    .filter((e) => e.enabled !== false && e.text.trim())
                    .map((ed) => (
                      <li key={ed.id} style={{ marginBottom: '4px' }}>
                        <HighlightedText text={ed.text} keywords={vacancyKeywords} />
                      </li>
                    ))}
                </ul>
              </section>
            )}

          {/* PUBLICATIONS & CONFERENCES */}
          {exportReadyCv.sections.publications &&
            exportReadyCv.publications.some((p) => p.enabled !== false && p.title.trim()) && (
              <section className="cv-section-block">
                <h3 className="cv-section-heading">Publications & Conferences</h3>
                <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '0.89rem', lineHeight: 1.6 }}>
                  {exportReadyCv.publications
                    .filter((p) => p.enabled !== false && p.title.trim())
                    .map((pub) => (
                      <li key={pub.id} style={{ marginBottom: '4px' }}>
                        <HighlightedText text={pub.title} keywords={vacancyKeywords} />
                        {pub.link && (
                          <>
                            {' — '}
                            <a
                              href={pub.link}
                              target="_blank"
                              rel="noreferrer"
                              style={{ color: 'var(--sky-700)', fontWeight: 600 }}
                            >
                              Посилання
                            </a>
                          </>
                        )}
                      </li>
                    ))}
                </ul>
              </section>
            )}

          {/* ACHIEVEMENTS */}
          {exportReadyCv.sections.achievements &&
            exportReadyCv.achievements.some((a) => a.enabled !== false && a.text.trim()) && (
              <section className="cv-section-block">
                <h3 className="cv-section-heading">Achievements</h3>
                <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '0.89rem', lineHeight: 1.6 }}>
                  {exportReadyCv.achievements
                    .filter((a) => a.enabled !== false && a.text.trim())
                    .map((ach) => (
                      <li key={ach.id} style={{ marginBottom: '4px' }}>
                        <HighlightedText text={ach.text} keywords={vacancyKeywords} />
                      </li>
                    ))}
                </ul>
              </section>
            )}

          {/* SOFT SKILLS (Компетенція — одразу підтвердження) */}
          {exportReadyCv.sections.softSkills &&
            exportReadyCv.softSkills.some((s) => s.enabled !== false && s.name.trim()) && (
              <section className="cv-section-block">
                <h3 className="cv-section-heading">Soft Skills</h3>
                <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '0.89rem', lineHeight: 1.6 }}>
                  {exportReadyCv.softSkills
                    .filter((s) => s.enabled !== false && s.name.trim())
                    .map((sf) => (
                      <li key={sf.id} style={{ marginBottom: '5px' }}>
                        <strong>{sf.name}</strong>
                        {sf.proof ? ` — ${sf.proof}` : ''}
                      </li>
                    ))}
                </ul>
              </section>
            )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* СТОРІНКА 3 PDF: ОФІЦІЙНЕ ПІДТВЕРДЖЕННЯ САЙТУ З КОДАМИ ПЕРЕВІРКИ      */}
      {/* ===================================================================== */}
      <div className="glass-card cv-print-page-break" style={{ marginBottom: '22px' }}>
        <div className="page-header-row" style={{ marginBottom: '14px' }}>
          <div style={{ minWidth: 0 }}>
            <span className="skill-category-tag">Стор. 3 PDF • Офіційне підтвердження SkyPrep AI</span>
            <h3 style={{ margin: '4px 0 0', color: 'var(--heading-color)' }}>
              📊 Офіційний звіт-сертифікат технічних компетенцій кандидата
            </h3>
            <p style={{ margin: '3px 0 0', fontSize: '0.82rem', color: 'var(--slate-500)' }}>
              Кандидат: <strong>{user?.name}</strong> • Станом на {new Date().toLocaleDateString('uk-UA')} • Верифіковано скілів: {verifiedSkills.length} із {userSkills.length}
            </p>
          </div>
          {generatedCv.matchScoreWithTarget !== null && (
            <span className="status-pill verified" style={{ fontSize: '0.82rem' }}>
              Match Score: {generatedCv.matchScoreWithTarget}%
            </span>
          )}
        </div>

        {/* Сітка всіх підтверджених та активних скілів із унікальними кодами перевірки */}
        <div className="grid-3" style={{ marginBottom: '16px' }}>
          {userSkills.map((sk) => (
            <div key={sk.id} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <SkillFlagCard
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
              {sk.verificationCode && (
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '6px',
                    flexWrap: 'wrap'
                  }}
                >
                  <span className="cv-verify-code-pill" title="Унікальний код перевірки справжності підтвердження">
                    🔐 {sk.verificationCode}
                  </span>
                  <button
                    type="button"
                    className="btn-secondary no-print"
                    style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                    onClick={() => handleVerifyCode(sk.verificationCode)}
                  >
                    Перевірити
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Інтерактивна перевірка справжності коду (не друкується) */}
        <div
          className="no-print"
          style={{
            borderTop: '1px solid var(--sky-200)',
            paddingTop: '14px'
          }}
        >
          <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--heading-color)', marginBottom: '8px' }}>
            🔍 Перевірка справжності підтвердженого скіла за кодом (для рекрутера):
          </div>
          <div className="inline-action-row" style={{ gap: '8px', marginBottom: verifyResult ? '10px' : 0 }}>
            <input
              type="text"
              className="input-field"
              style={{ flex: '1 1 220px', maxWidth: '320px', fontFamily: 'JetBrains Mono, monospace', fontSize: '0.84rem' }}
              placeholder="Введіть код, напр. SKY-A1B2-C3D4"
              value={verifyCodeInput}
              onChange={(e) => setVerifyCodeInput(e.target.value)}
            />
            <button
              type="button"
              className="btn-primary"
              disabled={isVerifying || !verifyCodeInput.trim()}
              onClick={() => handleVerifyCode()}
            >
              {isVerifying ? '⏳ Перевіряємо...' : 'Перевірити код'}
            </button>
          </div>

          {verifyResult && (
            <div
              style={{
                padding: '10px 14px',
                borderRadius: '12px',
                fontSize: '0.84rem',
                background: verifyResult.valid ? 'var(--emerald-100)' : 'var(--rose-100)',
                color: verifyResult.valid ? '#065f46' : '#9f1239',
                border: verifyResult.valid
                  ? '1px solid rgba(5, 150, 105, 0.35)'
                  : '1px solid rgba(225, 29, 72, 0.35)'
              }}
            >
              {verifyResult.valid ? (
                <div>
                  <strong>✅ Підтвердження дійсне ({verifyResult.code})</strong> — Кандидат:{' '}
                  <strong>{verifyResult.candidateName}</strong> • Скіл:{' '}
                  <strong>{verifyResult.skillName}</strong> ({verifyResult.masteryScore}%) • Статус:{' '}
                  <strong>
                    {verifyResult.status === 'verified' ? 'Підтверджено' : 'Сезонне оновлення'}
                  </strong>
                  {verifyResult.verifiedAt
                    ? ` • Дата верифікації: ${new Date(verifyResult.verifiedAt).toLocaleDateString('uk-UA')}`
                    : ''}
                </div>
              ) : (
                <div>
                  <strong>❌ Код не підтверджено:</strong> {verifyResult.error}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* СТОРІНКА 4 PDF: ЖУРНАЛ ОСТАННІХ 3-Х СПІВБЕСІД ТА ТРЕНУВАНЬ           */}
      {/* ===================================================================== */}
      <div className="glass-card cv-print-page-break">
        <div className="page-header-row" style={{ marginBottom: '14px' }}>
          <div style={{ minWidth: 0 }}>
            <span className="skill-category-tag">Стор. 4 PDF • Останні 3 проходження</span>
            <h3 style={{ margin: '4px 0 0', color: 'var(--heading-color)' }}>
              📋 Журнал пройдених співбесід та тренувань
            </h3>
            <p style={{ margin: '3px 0 0', fontSize: '0.82rem', color: 'var(--slate-500)' }}>
              Відображаються не більше останніх 3-х зафіксованих сесій ({lastThreeInterviews.length} із {interviewHistory.length})
            </p>
          </div>
        </div>

        {lastThreeInterviews.length === 0 ? (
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
            Журнал поки порожній. Пройдіть хоча б одне питання в <strong>Тренуванні</strong> або раунд у{' '}
            <strong>Співбесіді</strong> — останні 3 результати автоматично з’являться на 4-й сторінці звіту.
          </div>
        ) : (
          <div style={{ width: '100%', overflowX: 'auto' }}>
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: '0.84rem',
                minWidth: '520px'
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
                {lastThreeInterviews.map((item) => {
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
