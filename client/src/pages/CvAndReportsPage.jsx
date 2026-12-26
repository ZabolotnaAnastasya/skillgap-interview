import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import SkillFlagCard from '../components/SkillFlagCard.jsx';
import VacancySelect from '../components/VacancySelect.jsx';
import { apiFetch } from '../services/api.js';
import {
  computeSmartCvSectionOrder,
  downloadCvDocxFile,
  formatDisplayUrl,
  normalizeSkillCapitalization,
  splitTextWithBoldKeywords
} from '../utils/cvDocxExporter.js';

const CV_DRAFT_STORAGE_KEY = 'skyprep_cv_profile_v3';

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

function parseTechTags(techStackStr) {
  return String(techStackStr || '')
    .split(/[,•|;/]+/)
    .map((t) => normalizeSkillCapitalization(t))
    .filter((t) => t.length >= 2);
}

function buildDefaultMasterCv({ user, generatedCv, userSkills }) {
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
    roleTitle: proj.title || `${user?.targetRole || 'Software Engineer'} | Project`,
    period: proj.period || '2025 – Present',
    bulletsText: (proj.bullets || []).join('\n'),
    techStack: proj.techStack || defaultSkills.slice(0, 5).join(', ')
  }));

  return {
    headline:
      generatedCv?.targetHeadline ||
      `${user?.seniority || 'Junior'} ${user?.targetRole || 'Developer'}`,
    location: 'Lviv, Ukraine',
    workFormat: 'Open to Remote / Hybrid / Full-time or Internship',
    phoneOrTelegram: '',
    githubUrl: '',
    linkedinUrl: '',
    portfolioUrl: '',
    photoDataUrl: '',
    summary: generatedCv?.summary || '',
    sections: {
      summary: true,
      hardSkills: true,
      experience: true,
      petProjects: true,
      education: true,
      languages: true,
      publications: false,
      achievements: true,
      volunteering: false,
      softSkills: false
    },
    includedHardSkills: defaultSkills,
    experienceItems: defaultExperience,
    petProjects: [
      {
        id: 'pet_1',
        enabled: true,
        title: 'SkyPrep AI — Adaptive Technical Interview Trainer',
        description:
          'Built a fullstack SPA web platform with LLM vacancy parsing, adaptive mastery tracking (Ebbinghaus + SM-2), voice mock interviews, and automated CV generation.',
        techStack: 'React, Node.js, Express, PostgreSQL, Supabase, Gemini API',
        repoUrl: 'https://github.com/ZabolotnaAnastasya/skillgap-interview',
        demoUrl: 'https://zabolotnaanastasya.github.io/skillgap-interview/'
      }
    ],
    educationItems: [
      {
        id: 'edu_1',
        enabled: true,
        text: 'B.Sc. in Computer Science — Lviv Polytechnic National University (Specialty 122)',
        link: ''
      },
      {
        id: 'edu_2',
        enabled: true,
        text: 'Relevant Tech Certificates & Courses (e.g., Genesis Tech / Data Science School)',
        link: ''
      }
    ],
    languages: [
      { id: 'lang_1', enabled: true, name: 'Ukrainian', level: 'Native' },
      {
        id: 'lang_2',
        enabled: true,
        name: 'English',
        level:
          user?.englishLevel === 'C1'
            ? 'Advanced (C1)'
            : user?.englishLevel === 'B1'
            ? 'Intermediate (B1)'
            : 'Upper-Intermediate (B2)'
      }
    ],
    publications: [
      {
        id: 'pub_1',
        enabled: true,
        title: 'Co-author of research publication in AI/ML and applied data systems (2025)',
        link: ''
      }
    ],
    achievements: [
      {
        id: 'ach_1',
        enabled: true,
        text: 'Verified core engineering competencies via SkyPrep AI technical simulations'
      }
    ],
    volunteering: [
      {
        id: 'vol_1',
        enabled: true,
        text: 'Student tech community & peer mentoring in Computer Science'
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
    ).map((s, idx) => ({ id: `soft_${idx + 1}`, enabled: true, ...s })),
    vacancyVariants: {}
  };
}

function hydrateStoredCvProfile(savedObj, fallbackMaster) {
  if (!savedObj || typeof savedObj !== 'object') return fallbackMaster;
  return {
    ...fallbackMaster,
    ...savedObj,
    sections: { ...fallbackMaster.sections, ...(savedObj.sections || {}) },
    vacancyVariants: savedObj.vacancyVariants || {}
  };
}

export default function CvAndReportsPage({ appData, onRefresh, onSelectVacancy }) {
  const navigate = useNavigate();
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

  const storageKey = `${CV_DRAFT_STORAGE_KEY}_${user?.id || 'guest'}`;

  const [cvDraft, setCvDraft] = useState(() => {
    const fallbackMaster = buildDefaultMasterCv({ user, generatedCv, userSkills });
    // Пріоритет #1: збережений CV-профіль користувача з БД (Supabase)!
    if (user?.cvProfile && Object.keys(user.cvProfile).length > 0) {
      return hydrateStoredCvProfile(user.cvProfile, fallbackMaster);
    }
    // Пріоритет #2: локальний кеш браузера
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(storageKey);
        if (saved) {
          return hydrateStoredCvProfile(JSON.parse(saved), fallbackMaster);
        }
      } catch {
        // ignore
      }
    }
    return fallbackMaster;
  });

  // Якщо прийшов оновлений user.cvProfile після перелогіну/завантаження з БД
  useEffect(() => {
    if (user?.cvProfile && Object.keys(user.cvProfile).length > 0) {
      setCvDraft((prev) => {
        if (prev.updatedAt === user.cvProfile.updatedAt) return prev;
        const fallbackMaster = buildDefaultMasterCv({ user, generatedCv, userSkills });
        return hydrateStoredCvProfile(user.cvProfile, fallbackMaster);
      });
    }
  }, [user?.id, user?.cvProfile?.updatedAt]);

  // Автопідвантаження збереженого варіанту CV для обраної вакансії (якщо користувач раніше його зберіг)
  useEffect(() => {
    if (!targetVacancy?.id) return;
    const savedVariant = cvDraft.vacancyVariants?.[targetVacancy.id];
    if (savedVariant) {
      setCvDraft((prev) => ({
        ...prev,
        headline: savedVariant.headline ?? prev.headline,
        summary: savedVariant.summary ?? prev.summary,
        includedHardSkills: savedVariant.includedHardSkills ?? prev.includedHardSkills,
        petProjects: (prev.petProjects || []).map((p) =>
          Array.isArray(savedVariant.enabledPetProjectIds)
            ? { ...p, enabled: savedVariant.enabledPetProjectIds.includes(p.id) }
            : p
        ),
        experienceItems: (prev.experienceItems || []).map((e) =>
          Array.isArray(savedVariant.enabledExperienceIds)
            ? { ...e, enabled: savedVariant.enabledExperienceIds.includes(e.id) }
            : e
        )
      }));
    }
  }, [targetVacancy?.id]);

  // Локальна синхронізація чернетки
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(storageKey, JSON.stringify(cvDraft));
      } catch {
        // ignore quota errors
      }
    }
  }, [cvDraft, storageKey]);

  const [showBuilder, setShowBuilder] = useState(true);
  const [showRecruiterTips, setShowRecruiterTips] = useState(false);
  const [autoPackPages, setAutoPackPages] = useState(true);
  const [extraHardSkillInput, setExtraHardSkillInput] = useState('');
  const [photoError, setPhotoError] = useState(null);
  const [petTechFilter, setPetTechFilter] = useState('ALL');

  const [isSavingDb, setIsSavingDb] = useState(false);
  const [saveNotice, setSaveNotice] = useState(null);
  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false);
  const [isTailoringForVacancy, setIsTailoringForVacancy] = useState(false);
  const [customTailoredKeywords, setCustomTailoredKeywords] = useState([]);

  // Ключові слова (базові + витягнуті AI при адаптації під конкретну вакансію)
  const effectiveKeywords = useMemo(
    () => [...new Set([...vacancyKeywords, ...customTailoredKeywords])],
    [vacancyKeywords, customTailoredKeywords]
  );

  const savedCvVariantIds = useMemo(
    () => new Set(Object.keys(cvDraft.vacancyVariants || {})),
    [cvDraft.vacancyVariants]
  );

  // Повна 1-клік адаптація CV під конкретну збережену вакансію (Headline + Summary + Hard Skills + Pet Projects + Keywords)
  const handleTailorCvForSelectedVacancy = async () => {
    if (!targetVacancy) return;
    setIsTailoringForVacancy(true);
    setSaveNotice(null);
    try {
      const data = await apiFetch('/api/cv/tailor', {
        method: 'POST',
        body: JSON.stringify({
          cvDraft,
          vacancyId: targetVacancy.id
        })
      });
      setCvDraft((prev) => ({
        ...prev,
        headline: data.headline || prev.headline,
        summary: data.summary || prev.summary,
        includedHardSkills:
          Array.isArray(data.selectedHardSkills) && data.selectedHardSkills.length > 0
            ? data.selectedHardSkills.map((s) => normalizeSkillCapitalization(s))
            : prev.includedHardSkills,
        petProjects: (prev.petProjects || []).map((p) =>
          Array.isArray(data.selectedPetProjectIds)
            ? { ...p, enabled: data.selectedPetProjectIds.includes(p.id) }
            : p
        )
      }));
      if (Array.isArray(data.vacancyKeywords)) {
        setCustomTailoredKeywords(data.vacancyKeywords);
      }
      setSaveNotice(
        `✨ CV адаптовано під «${targetVacancy.title}» (${
          data.engine === 'gemini-llm' ? 'Google Gemini AI' : 'Адаптивний матчер'
        }): оновлено тайтл, Summary, релевантні скіли, пет-проєкти та ключові слова! Натисніть «💾 Зберегти CV в БД», щоб зафіксувати версію.`
      );
    } catch {
      // Клієнтський фолбек адаптації, якщо бекенд оновлюється
      handleAutoSelectPetProjectsByVacancy();
      await handleGenerateSummaryFromFields();
    } finally {
      setIsTailoringForVacancy(false);
    }
  };

  // Верифікація коду справжності скіла SKY-XXXX-XXXX
  const [verifyCodeInput, setVerifyCodeInput] = useState('');
  const [verifyResult, setVerifyResult] = useState(null);
  const [isVerifying, setIsVerifying] = useState(false);

  // Усі унікальні технології з пет-проєктів для фільтрації та вибору проєктів у CV
  const allPetTechTags = useMemo(() => {
    const tags = new Set();
    for (const p of cvDraft.petProjects || []) {
      for (const t of parseTechTags(p.techStack)) tags.add(t);
    }
    return [...tags];
  }, [cvDraft.petProjects]);

  const allCandidateHardSkills = useMemo(() => {
    const fromProfile = userSkills.map((s) => normalizeSkillCapitalization(s.skillName));
    const fromVacancy = (targetVacancy?.requiredSkills || []).map((rs) =>
      normalizeSkillCapitalization(rs.name)
    );
    const fromPets = allPetTechTags;
    return [
      ...new Set([...fromProfile, ...fromVacancy, ...fromPets, ...(cvDraft.includedHardSkills || [])])
    ].filter(Boolean);
  }, [userSkills, targetVacancy?.id, allPetTechTags, cvDraft.includedHardSkills]);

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
    if (file.size > 1.5 * 1024 * 1024) {
      setPhotoError('Оберіть фото до 1.5 МБ для швидкого збереження в БД.');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      setCvDraft((prev) => ({ ...prev, photoDataUrl: String(reader.result || '') }));
    };
    reader.readAsDataURL(file);
  };

  // Автовибір пет-проєктів, чий стек технологій перетинається з обраною вакансією
  const handleAutoSelectPetProjectsByVacancy = () => {
    const vacTerms = vacancyKeywords.map((k) => k.toLowerCase());
    setCvDraft((prev) => {
      const updated = (prev.petProjects || []).map((proj) => {
        const stackLower = `${proj.techStack || ''} ${proj.title || ''} ${proj.description || ''}`.toLowerCase();
        const matches = vacTerms.some((term) => term.length >= 2 && stackLower.includes(term));
        return { ...proj, enabled: matches };
      });
      // Якщо жоден не збігся — залишаємо хоча б перший увімкненим
      const anyEnabled = updated.some((p) => p.enabled);
      return {
        ...prev,
        petProjects: anyEnabled
          ? updated
          : updated.map((p, i) => (i === 0 ? { ...p, enabled: true } : p))
      };
    });
    setSaveNotice(`🎯 Пет-проєкти відібрано за стеком вакансії «${targetVacancy?.title || ''}»!`);
  };

  // Вибір пет-проєктів за конкретною технологією зі стеку
  const handleSelectPetProjectsByTech = (tech) => {
    setPetTechFilter(tech);
    if (tech === 'ALL') return;
    const tLow = tech.toLowerCase();
    setCvDraft((prev) => ({
      ...prev,
      petProjects: (prev.petProjects || []).map((p) => ({
        ...p,
        enabled: parseTechTags(p.techStack).some((tag) => tag.toLowerCase() === tLow)
      }))
    }));
  };

  // Автоматична генерація Summary по всіх заповнених полях CV
  const handleGenerateSummaryFromFields = async () => {
    setIsGeneratingSummary(true);
    setSaveNotice(null);
    try {
      const data = await apiFetch('/api/cv/generate-summary', {
        method: 'POST',
        body: JSON.stringify({
          cvDraft,
          vacancyId: targetVacancy?.id || null
        })
      });
      if (data?.summary) {
        setCvDraft((prev) => ({ ...prev, summary: data.summary }));
        setSaveNotice(
          `✨ Summary оновлено по всіх заповнених полях CV (${
            data.engine === 'gemini-llm' ? 'Google Gemini AI' : 'Адаптивний синтезатор'
          })!`
        );
      }
    } catch {
      // Клієнтський резервний синтез Summary по полях, якщо бекенд ще деплоїться
      const enabledPets = (cvDraft.petProjects || []).filter((p) => p.enabled !== false && p.title);
      const enabledLangs = (cvDraft.languages || []).filter((l) => l.enabled !== false && l.name);
      const localSummary = `${cvDraft.headline} targeting ${
        targetVacancy?.title || user?.targetRole || 'IT'
      } roles. Skilled in ${(cvDraft.includedHardSkills || []).slice(0, 6).join(', ')}.${
        enabledPets.length > 0
          ? ` Hands-on projects: ${enabledPets
              .slice(0, 2)
              .map((p) => `${p.title} (${p.techStack})`)
              .join('; ')}.`
          : ''
      }${
        enabledLangs.length > 0
          ? ` Languages: ${enabledLangs.map((l) => `${l.name} (${l.level})`).join(', ')}.`
          : ''
      }`;
      setCvDraft((prev) => ({ ...prev, summary: localSummary }));
      setSaveNotice('✨ Summary згенеровано по ваших полях CV!');
    } finally {
      setIsGeneratingSummary(false);
    }
  };

  // Збереження повного CV-профілю + адаптації під поточну вакансію в БД (Supabase)
  const handleSaveCvToDatabase = async () => {
    setIsSavingDb(true);
    setSaveNotice(null);

    const vacancyIdKey = targetVacancy?.id || 'default';
    const payloadToSave = {
      ...cvDraft,
      vacancyVariants: {
        ...(cvDraft.vacancyVariants || {}),
        [vacancyIdKey]: {
          vacancyTitle: targetVacancy?.title || '',
          headline: cvDraft.headline,
          summary: cvDraft.summary,
          includedHardSkills: cvDraft.includedHardSkills,
          enabledPetProjectIds: (cvDraft.petProjects || [])
            .filter((p) => p.enabled !== false)
            .map((p) => p.id),
          enabledExperienceIds: (cvDraft.experienceItems || [])
            .filter((e) => e.enabled !== false)
            .map((e) => e.id),
          savedAt: new Date().toISOString()
        }
      }
    };

    try {
      const data = await apiFetch('/api/cv/profile', {
        method: 'PUT',
        body: JSON.stringify({
          cvProfile: payloadToSave,
          vacancyId: targetVacancy?.id || null
        })
      });
      setCvDraft({ ...payloadToSave, updatedAt: data.savedAt });
      if (onRefresh) onRefresh(data);
      setSaveNotice(
        `💾 CV та адаптацію під «${targetVacancy?.title || 'вакансію'}» збережено в базі даних (${
          appData.supabaseConnected ? 'Supabase Cloud' : 'Локальна БД'
        })!`
      );
    } catch (err) {
      setCvDraft(payloadToSave);
      setSaveNotice(
        err.status === 404
          ? '⚠️ Бекенд ще оновлюється — чернетку збережено локально в браузері, натисніть «Зберегти в БД» ще раз після деплою.'
          : `⚠️ Помилка збереження в БД: ${err.message}`
      );
    } finally {
      setIsSavingDb(false);
    }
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
    location: cvDraft.location,
    workFormat: cvDraft.workFormat,
    phoneOrTelegram: cvDraft.phoneOrTelegram,
    githubUrl: cvDraft.githubUrl,
    linkedinUrl: cvDraft.linkedinUrl,
    portfolioUrl: cvDraft.portfolioUrl,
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
    petProjects: cvDraft.petProjects || [],
    educationItems: cvDraft.educationItems || [],
    languages: cvDraft.languages || [],
    publications: cvDraft.publications || [],
    achievements: cvDraft.achievements || [],
    volunteering: cvDraft.volunteering || [],
    softSkills: cvDraft.softSkills || [],
    autoPackPages
  });

  const handleDownloadDocx = () => {
    const safeName = (user?.name || 'Candidate').replace(/\s+/g, '_');
    downloadCvDocxFile(
      {
        cvState: buildStructuredCvForExport(),
        keywords: effectiveKeywords,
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
      {/* Верхня панель експорту, вибору вакансії та збереження в БД (не друкується) */}
      <div className="glass-card no-print" style={{ marginBottom: '18px' }}>
        <div className="page-header-row" style={{ marginBottom: '12px' }}>
          <div style={{ minWidth: 0, flex: '1 1 260px' }}>
            <span className="skill-category-tag">Резюме та 4-сторінкова звітність</span>
            <h1 style={{ margin: '4px 0 6px', fontSize: '1.55rem', color: 'var(--heading-color)' }}>
              Конструктор CV, Сертифікат та Журнал
            </h1>
            <p style={{ margin: 0, color: 'var(--slate-700)', fontSize: '0.88rem' }}>
              <strong>Стор. 1–2:</strong> одноколонкове CV із полями та жирними ключовими словами • <strong>Стор. 3:</strong> підтвердження SkyPrep із кодами • <strong>Стор. 4:</strong> останні 3 співбесіди.
            </p>
          </div>

          <div className="inline-action-row" style={{ gap: '8px' }}>
            <button
              type="button"
              className="btn-primary"
              disabled={isSavingDb}
              onClick={handleSaveCvToDatabase}
            >
              {isSavingDb ? '⏳ Зберігаємо...' : '💾 Зберегти CV в БД'}
            </button>
            <button type="button" className="btn-secondary" onClick={() => window.print()}>
              🖨️ Друк / PDF
            </button>
            <button type="button" className="btn-amber" onClick={handleDownloadDocx}>
              📝 .docx (Word)
            </button>
            <button type="button" className="btn-secondary" onClick={handleDownloadJson}>
              📥 JSON
            </button>
          </div>
        </div>

        {/* Перемикач цільової вакансії (🔒 Приватні / 🌐 Шаблони) + 1-клік AI адаптація CV */}
        <div className="page-header-row" style={{ gap: '10px' }}>
          <div className="inline-action-row" style={{ gap: '8px', flex: '1 1 320px' }}>
            <label style={{ fontSize: '0.82rem', fontWeight: 700, whiteSpace: 'nowrap' }}>
              🎯 Вакансія для CV:
            </label>
            <VacancySelect
              vacancies={vacancies}
              value={targetVacancy?.id || ''}
              savedCvVariantIds={savedCvVariantIds}
              onChange={(vacId) => {
                setCustomTailoredKeywords([]);
                if (onSelectVacancy) onSelectVacancy(vacId);
              }}
              style={{ padding: '7px 10px', fontSize: '0.84rem', maxWidth: '350px' }}
            />
            <button
              type="button"
              className="btn-primary"
              style={{ padding: '7px 12px', fontSize: '0.8rem' }}
              disabled={isTailoringForVacancy || !targetVacancy}
              onClick={handleTailorCvForSelectedVacancy}
            >
              {isTailoringForVacancy
                ? '⏳ Адаптуємо CV...'
                : '✨ Адаптувати CV під вакансію (AI)'}
            </button>
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: '7px 10px', fontSize: '0.78rem' }}
              onClick={() => navigate('/vacancies')}
              title="Додати нову приватну вакансію"
            >
              + Нова вакансія
            </button>
          </div>

          <div className="inline-action-row" style={{ gap: '8px' }}>
            {targetVacancy?.isCustom && (
              <span className="status-pill verified" style={{ fontSize: '0.74rem' }}>
                🔒 Приватна
                {targetVacancy.userNotes || targetVacancy.interviewDossier?.companyProfile?.companyOverview
                  ? ' • 📎 з фактами'
                  : ''}
              </span>
            )}
            <button
              type="button"
              className={autoPackPages ? 'btn-primary' : 'btn-secondary'}
              style={{ padding: '6px 11px', fontSize: '0.78rem' }}
              onClick={() => setAutoPackPages((v) => !v)}
              title="Якщо великий блок не влазить на 1-шу сторінку — підтягує наступний компактний блок, щоб не лишати пів сторінки порожніми"
            >
              📐 Автокомпоновка: {autoPackPages ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              className={showBuilder ? 'btn-primary' : 'btn-secondary'}
              style={{ padding: '6px 12px', fontSize: '0.82rem' }}
              onClick={() => setShowBuilder((v) => !v)}
            >
              ⚙️ Редактор CV {showBuilder ? '▲' : '▼'}
            </button>
            <button
              type="button"
              className={showRecruiterTips ? 'btn-primary' : 'btn-secondary'}
              style={{ padding: '6px 12px', fontSize: '0.82rem' }}
              onClick={() => setShowRecruiterTips((v) => !v)}
            >
              💡 Поради ({recommendations.length}) {showRecruiterTips ? '▲' : '▼'}
            </button>
          </div>
        </div>

        {saveNotice && (
          <div
            style={{
              marginTop: '12px',
              padding: '9px 13px',
              borderRadius: '10px',
              background: saveNotice.startsWith('⚠️') ? 'var(--amber-100)' : 'var(--emerald-100)',
              color: saveNotice.startsWith('⚠️') ? '#92400e' : '#065f46',
              fontSize: '0.84rem',
              fontWeight: 600
            }}
          >
            {saveNotice}
          </div>
        )}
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
          <div className="page-header-row" style={{ marginBottom: '12px' }}>
            <h3 style={{ margin: 0, color: 'var(--heading-color)' }}>
              ⚙️ Профіль CV (LinkedIn-поля, пет-проєкти, мови, фото, збереження в БД)
            </h3>
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: '5px 10px', fontSize: '0.76rem' }}
              onClick={() => setCvDraft(buildDefaultMasterCv({ user, generatedCv, userSkills }))}
            >
              ↺ Скинути шаблон
            </button>
          </div>

          {/* Перемикачі розділів */}
          <div style={{ marginBottom: '16px' }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--slate-700)', marginBottom: '6px' }}>
              Розділи резюме (клік — додати / прибрати):
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {[
                { key: 'summary', label: 'Summary' },
                { key: 'hardSkills', label: 'Hard Skills' },
                { key: 'experience', label: 'Experience' },
                { key: 'petProjects', label: 'Pet Projects & Demos' },
                { key: 'education', label: 'Education & Certificates' },
                { key: 'languages', label: 'Languages' },
                { key: 'publications', label: 'Publications & Conferences' },
                { key: 'achievements', label: 'Achievements' },
                { key: 'volunteering', label: 'Volunteering (LinkedIn)' },
                { key: 'softSkills', label: 'Soft Skills' }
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

          {/* LinkedIn-шапка: Тайтл, Фото, Локація, Формат роботи, Контакти */}
          <div className="grid-2" style={{ marginBottom: '12px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>
                Тайтл під іменем (Headline як у LinkedIn):
              </label>
              <input
                type="text"
                className="input-field"
                placeholder="Напр., AI/ML Engineer Intern | Data Science Student | Research Assistant"
                value={cvDraft.headline}
                onChange={(e) => setCvDraft({ ...cvDraft, headline: e.target.value })}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>
                Фото для CV (PNG / JPG):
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

          <div className="form-grid-3" style={{ marginBottom: '12px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>
                Локація (LinkedIn):
              </label>
              <input
                type="text"
                className="input-field"
                placeholder="Lviv, Ukraine"
                value={cvDraft.location || ''}
                onChange={(e) => setCvDraft({ ...cvDraft, location: e.target.value })}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>
                Формат роботи / Open to Work:
              </label>
              <input
                type="text"
                className="input-field"
                placeholder="Remote / Hybrid • Full-time / Part-time"
                value={cvDraft.workFormat || ''}
                onChange={(e) => setCvDraft({ ...cvDraft, workFormat: e.target.value })}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>
                Телефон / Telegram (опц.):
              </label>
              <input
                type="text"
                className="input-field"
                placeholder="@username або +380..."
                value={cvDraft.phoneOrTelegram || ''}
                onChange={(e) => setCvDraft({ ...cvDraft, phoneOrTelegram: e.target.value })}
              />
            </div>
          </div>

          <div className="form-grid-3" style={{ marginBottom: '16px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>
                GitHub URL (виводиться текстом у PDF):
              </label>
              <input
                type="url"
                className="input-field"
                placeholder="https://github.com/username"
                value={cvDraft.githubUrl || ''}
                onChange={(e) => setCvDraft({ ...cvDraft, githubUrl: e.target.value })}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>
                LinkedIn URL:
              </label>
              <input
                type="url"
                className="input-field"
                placeholder="https://linkedin.com/in/username"
                value={cvDraft.linkedinUrl || ''}
                onChange={(e) => setCvDraft({ ...cvDraft, linkedinUrl: e.target.value })}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>
                Portfolio / Website URL (опц.):
              </label>
              <input
                type="url"
                className="input-field"
                placeholder="https://myportfolio.dev"
                value={cvDraft.portfolioUrl || ''}
                onChange={(e) => setCvDraft({ ...cvDraft, portfolioUrl: e.target.value })}
              />
            </div>
          </div>

          {/* Summary з кнопкою АВТОГЕНЕРАЦІЇ по всіх заповнених полях */}
          {cvDraft.sections.summary && (
            <div style={{ marginBottom: '16px' }}>
              <div className="page-header-row" style={{ marginBottom: '6px' }}>
                <label style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--heading-color)' }}>
                  Summary (генерується автоматично з ваших полів CV під обрану вакансію):
                </label>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                  disabled={isGeneratingSummary}
                  onClick={handleGenerateSummaryFromFields}
                >
                  {isGeneratingSummary
                    ? '⏳ Генеруємо Summary...'
                    : '✨ Згенерувати Summary по полях CV (AI)'}
                </button>
              </div>
              <textarea
                className="textarea-field"
                rows={3}
                value={cvDraft.summary}
                onChange={(e) => setCvDraft({ ...cvDraft, summary: e.target.value })}
              />
            </div>
          )}

          {/* Hard Skills */}
          {cvDraft.sections.hardSkills && (
            <div
              style={{
                marginBottom: '16px',
                padding: '12px',
                borderRadius: '12px',
                background: 'var(--surface-subtle)',
                border: '1px solid var(--sky-200)'
              }}
            >
              <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: '8px', color: 'var(--heading-color)' }}>
                Hard Skills у CV (обирайте тільки релевантні або додайте потрібний інструмент):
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

          {/* PET PROJECTS & DEMOS + фільтр та автовибір за стеком технологій! */}
          {cvDraft.sections.petProjects && (
            <div
              style={{
                marginBottom: '16px',
                padding: '12px 14px',
                borderRadius: '12px',
                border: '1px solid var(--sky-300)',
                background: 'var(--bg-card)'
              }}
            >
              <div className="page-header-row" style={{ marginBottom: '10px' }}>
                <div>
                  <strong style={{ fontSize: '0.88rem', color: 'var(--heading-color)' }}>
                    🚀 Pet Projects & Live Demos (відбір у резюме за стеком технологій):
                  </strong>
                </div>
                <div className="inline-action-row" style={{ gap: '6px' }}>
                  <button
                    type="button"
                    className="btn-primary"
                    style={{ padding: '5px 10px', fontSize: '0.76rem' }}
                    onClick={handleAutoSelectPetProjectsByVacancy}
                  >
                    🎯 Автовибір під вакансію
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ padding: '5px 10px', fontSize: '0.76rem' }}
                    onClick={() =>
                      setCvDraft((prev) => ({
                        ...prev,
                        petProjects: [
                          ...(prev.petProjects || []),
                          {
                            id: `pet_${Date.now()}`,
                            enabled: true,
                            title: 'New Pet Project / Notebook Demo',
                            description: 'Implemented end-to-end solution and measured key performance metrics.',
                            techStack: 'Python, Pandas, scikit-learn',
                            repoUrl: 'https://github.com/username/project',
                            demoUrl: ''
                          }
                        ]
                      }))
                    }
                  >
                    + Додати пет-проєкт
                  </button>
                </div>
              </div>

              {/* Чіпси фільтрації/вибору проєктів за технологією зі стеку */}
              {allPetTechTags.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginBottom: '10px', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--slate-500)' }}>
                    Обрати проєкти зі стеком:
                  </span>
                  <button
                    type="button"
                    className={petTechFilter === 'ALL' ? 'btn-primary' : 'btn-secondary'}
                    style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                    onClick={() => setPetTechFilter('ALL')}
                  >
                    Усі
                  </button>
                  {allPetTechTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      className={petTechFilter === tag ? 'btn-primary' : 'btn-secondary'}
                      style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                      onClick={() => handleSelectPetProjectsByTech(tag)}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {(cvDraft.petProjects || []).map((proj, idx) => (
                  <div
                    key={proj.id}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '10px',
                      border: proj.enabled !== false ? '1px solid var(--sky-400)' : '1px dashed var(--sky-200)',
                      background: 'var(--surface-subtle)'
                    }}
                  >
                    <div className="inline-action-row" style={{ justifyContent: 'space-between', marginBottom: '6px' }}>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: 700 }}>
                        <input
                          type="checkbox"
                          checked={proj.enabled !== false}
                          onChange={(e) =>
                            setCvDraft((prev) => {
                              const copy = [...prev.petProjects];
                              copy[idx] = { ...copy[idx], enabled: e.target.checked };
                              return { ...prev, petProjects: copy };
                            })
                          }
                        />
                        Включити пет-проєкт у CV
                      </label>
                      {(cvDraft.petProjects || []).length > 1 && (
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ padding: '2px 8px', fontSize: '0.72rem' }}
                          onClick={() =>
                            setCvDraft((prev) => ({
                              ...prev,
                              petProjects: prev.petProjects.filter((x) => x.id !== proj.id)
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
                        placeholder="Назва пет-проєкту"
                        value={proj.title}
                        onChange={(e) =>
                          setCvDraft((prev) => {
                            const copy = [...prev.petProjects];
                            copy[idx] = { ...copy[idx], title: e.target.value };
                            return { ...prev, petProjects: copy };
                          })
                        }
                      />
                      <input
                        type="text"
                        className="input-field"
                        style={{ fontSize: '0.82rem' }}
                        placeholder="Стек технологій (через кому: Python, LSTM, Kalman Filter)"
                        value={proj.techStack || ''}
                        onChange={(e) =>
                          setCvDraft((prev) => {
                            const copy = [...prev.petProjects];
                            copy[idx] = { ...copy[idx], techStack: e.target.value };
                            return { ...prev, petProjects: copy };
                          })
                        }
                      />
                    </div>
                    <textarea
                      className="textarea-field"
                      rows={2}
                      style={{ fontSize: '0.82rem', marginBottom: '6px' }}
                      placeholder="Короткий опис задачі та результату (1–2 речення)..."
                      value={proj.description || ''}
                      onChange={(e) =>
                        setCvDraft((prev) => {
                          const copy = [...prev.petProjects];
                          copy[idx] = { ...copy[idx], description: e.target.value };
                          return { ...prev, petProjects: copy };
                        })
                      }
                    />
                    <div className="grid-2">
                      <input
                        type="url"
                        className="input-field"
                        style={{ fontSize: '0.78rem' }}
                        placeholder="GitHub Repo URL (виводиться текстом у PDF)"
                        value={proj.repoUrl || ''}
                        onChange={(e) =>
                          setCvDraft((prev) => {
                            const copy = [...prev.petProjects];
                            copy[idx] = { ...copy[idx], repoUrl: e.target.value };
                            return { ...prev, petProjects: copy };
                          })
                        }
                      />
                      <input
                        type="url"
                        className="input-field"
                        style={{ fontSize: '0.78rem' }}
                        placeholder="Live Demo URL (опціонально)"
                        value={proj.demoUrl || ''}
                        onChange={(e) =>
                          setCvDraft((prev) => {
                            const copy = [...prev.petProjects];
                            copy[idx] = { ...copy[idx], demoUrl: e.target.value };
                            return { ...prev, petProjects: copy };
                          })
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Досвід */}
          {cvDraft.sections.experience && (
            <div style={{ marginBottom: '16px' }}>
              <div className="page-header-row" style={{ marginBottom: '8px' }}>
                <label style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--heading-color)' }}>
                  Experience (action-oriented, кожне досягнення з нового рядка):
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
                          roleTitle: 'Scientific Research Assistant | Lviv Polytechnic',
                          period: 'Sep 2024 – Present',
                          bulletsText:
                            'Developed pipelines for sensor data collection and preprocessing using Python.\nBuilt time-series forecasting models with LSTM networks.',
                          techStack: 'Python, NumPy, Pandas, TensorFlow, scikit-learn'
                        }
                      ]
                    }))
                  }
                >
                  + Додати досвід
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
                        Включити досвід #{idx + 1} у CV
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
                        placeholder="Посада | Організація"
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
                      placeholder="Кожне досягнення з нового рядка..."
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
                      placeholder="Tech stack"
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

          {/* Мови, Освіта, Досягнення, Публікації, Волонтерство, Soft Skills */}
          <div className="grid-2">
            {cvDraft.sections.languages && (
              <div>
                <div className="page-header-row" style={{ marginBottom: '6px' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700 }}>🌐 Мови (Languages):</label>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                    onClick={() =>
                      setCvDraft((prev) => ({
                        ...prev,
                        languages: [
                          ...(prev.languages || []),
                          { id: `lang_${Date.now()}`, enabled: true, name: 'Polish', level: 'Intermediate (B1)' }
                        ]
                      }))
                    }
                  >
                    + Додати мову
                  </button>
                </div>
                {(cvDraft.languages || []).map((lang, idx) => (
                  <div key={lang.id} className="inline-action-row" style={{ gap: '6px', marginBottom: '6px' }}>
                    <input
                      type="checkbox"
                      checked={lang.enabled !== false}
                      onChange={(e) =>
                        setCvDraft((prev) => {
                          const copy = [...prev.languages];
                          copy[idx] = { ...copy[idx], enabled: e.target.checked };
                          return { ...prev, languages: copy };
                        })
                      }
                    />
                    <input
                      type="text"
                      className="input-field"
                      style={{ flex: '1 1 110px', fontSize: '0.8rem', padding: '6px 8px' }}
                      placeholder="Мова (English, Ukrainian...)"
                      value={lang.name}
                      onChange={(e) =>
                        setCvDraft((prev) => {
                          const copy = [...prev.languages];
                          copy[idx] = { ...copy[idx], name: e.target.value };
                          return { ...prev, languages: copy };
                        })
                      }
                    />
                    <input
                      type="text"
                      className="input-field"
                      style={{ flex: '1 1 140px', fontSize: '0.8rem', padding: '6px 8px' }}
                      placeholder="Рівень (Native, B2, C1...)"
                      value={lang.level}
                      onChange={(e) =>
                        setCvDraft((prev) => {
                          const copy = [...prev.languages];
                          copy[idx] = { ...copy[idx], level: e.target.value };
                          return { ...prev, languages: copy };
                        })
                      }
                    />
                  </div>
                ))}
              </div>
            )}

            {cvDraft.sections.education && (
              <div>
                <div className="page-header-row" style={{ marginBottom: '6px' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700 }}>Education & Certificates:</label>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                    onClick={() =>
                      setCvDraft((prev) => ({
                        ...prev,
                        educationItems: [
                          ...prev.educationItems,
                          { id: `edu_${Date.now()}`, enabled: true, text: '', link: '' }
                        ]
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
                      placeholder="Університет або сертифікат (Genesis Tech, Data Science School...)"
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
                    Publications & Conferences (лінк виводиться текстом):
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
                      placeholder="DOI / URL (опціонально — якщо немає, залиште порожнім)"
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

            {cvDraft.sections.volunteering && (
              <div>
                <div className="page-header-row" style={{ marginBottom: '6px' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700 }}>Volunteering & Community:</label>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                    onClick={() =>
                      setCvDraft((prev) => ({
                        ...prev,
                        volunteering: [...(prev.volunteering || []), { id: `vol_${Date.now()}`, enabled: true, text: '' }]
                      }))
                    }
                  >
                    + Додати
                  </button>
                </div>
                {(cvDraft.volunteering || []).map((vol, idx) => (
                  <div key={vol.id} className="inline-action-row" style={{ gap: '6px', marginBottom: '6px' }}>
                    <input
                      type="checkbox"
                      checked={vol.enabled !== false}
                      onChange={(e) =>
                        setCvDraft((prev) => {
                          const copy = [...prev.volunteering];
                          copy[idx] = { ...copy[idx], enabled: e.target.checked };
                          return { ...prev, volunteering: copy };
                        })
                      }
                    />
                    <input
                      type="text"
                      className="input-field"
                      style={{ flex: 1, fontSize: '0.8rem', padding: '6px 9px' }}
                      value={vol.text}
                      onChange={(e) =>
                        setCvDraft((prev) => {
                          const copy = [...prev.volunteering];
                          copy[idx] = { ...copy[idx], text: e.target.value };
                          return { ...prev, volunteering: copy };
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
      {/* СТОРІНКИ 1–2 PDF: ПОВНЕ ОДНОКОЛОНКОВЕ CV (з полями і текстом URL!)    */}
      {/* ===================================================================== */}
      <div className="glass-card glass-card-strong" style={{ marginBottom: '22px' }}>
        <div className="cv-single-column-sheet">
          {/* Шапка CV (Фото + ПІБ + Тайтл + Контакти + видимі текстові URL!) */}
          <div className="cv-header-flex">
            {exportReadyCv.photoDataUrl && (
              <img
                src={exportReadyCv.photoDataUrl}
                alt={exportReadyCv.fullName}
                className="cv-avatar-photo"
              />
            )}
            <div style={{ minWidth: 0, flex: '1 1 260px' }}>
              <span className="skill-category-tag no-print">
                Стор. 1–2 PDF • Одноколонкове ATS-резюме (усі посилання видимі текстом)
              </span>
              <h2 style={{ margin: '4px 0 2px', fontSize: '1.65rem', color: 'var(--heading-color)' }}>
                {exportReadyCv.fullName}
              </h2>
              <div style={{ fontWeight: 700, color: 'var(--sky-700)', fontSize: '1.02rem' }}>
                {exportReadyCv.headline}
              </div>

              <div
                style={{
                  fontSize: '0.84rem',
                  color: 'var(--slate-700)',
                  marginTop: '6px',
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '10px'
                }}
              >
                {exportReadyCv.location && <span>📍 {exportReadyCv.location}</span>}
                <span>📧 {exportReadyCv.email}</span>
                {exportReadyCv.phoneOrTelegram && <span>💬 {exportReadyCv.phoneOrTelegram}</span>}
                {exportReadyCv.workFormat && <span>💼 {exportReadyCv.workFormat}</span>}
              </div>

              {(exportReadyCv.githubUrl || exportReadyCv.linkedinUrl || exportReadyCv.portfolioUrl) && (
                <div
                  style={{
                    marginTop: '6px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '3px',
                    fontSize: '0.82rem'
                  }}
                >
                  {exportReadyCv.githubUrl && (
                    <div>
                      <strong>GitHub: </strong>
                      <span className="cv-plain-url">{formatDisplayUrl(exportReadyCv.githubUrl)}</span>
                    </div>
                  )}
                  {exportReadyCv.linkedinUrl && (
                    <div>
                      <strong>LinkedIn: </strong>
                      <span className="cv-plain-url">{formatDisplayUrl(exportReadyCv.linkedinUrl)}</span>
                    </div>
                  )}
                  {exportReadyCv.portfolioUrl && (
                    <div>
                      <strong>Portfolio: </strong>
                      <span className="cv-plain-url">{formatDisplayUrl(exportReadyCv.portfolioUrl)}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Рендеримо розділи у розумному порядку First-Fit (якщо великий блок не влазить — підтягується компактний наступний!) */}
          {(() => {
            const orderedKeys = computeSmartCvSectionOrder(exportReadyCv, autoPackPages);
            const sectionNodes = {
              summary: exportReadyCv.sections.summary && exportReadyCv.summary && (
                <section key="summary" className="cv-section-block cv-section-keep-together">
                  <h3 className="cv-section-heading">Summary</h3>
                  <p style={{ margin: 0, fontSize: '0.92rem', lineHeight: 1.65, color: 'var(--text-main)' }}>
                    <HighlightedText text={exportReadyCv.summary} keywords={effectiveKeywords} />
                  </p>
                </section>
              ),
              hardSkills: exportReadyCv.sections.hardSkills && exportReadyCv.includedHardSkills.length > 0 && (
                <section key="hardSkills" className="cv-section-block cv-section-keep-together">
                  <h3 className="cv-section-heading">Hard Skills</h3>
                  <p style={{ margin: 0, fontSize: '0.9rem', lineHeight: 1.75, color: 'var(--text-main)' }}>
                    <HighlightedText
                      text={exportReadyCv.includedHardSkills
                        .map((s) => normalizeSkillCapitalization(s))
                        .join('  •  ')}
                      keywords={effectiveKeywords}
                    />
                  </p>
                </section>
              ),
              experience: exportReadyCv.sections.experience &&
                exportReadyCv.experienceItems.some((e) => e.enabled !== false) && (
                  <section key="experience" className="cv-section-block">
                    <h3 className="cv-section-heading">Experience</h3>
                    {exportReadyCv.experienceItems
                      .filter((e) => e.enabled !== false)
                      .map((proj) => (
                        <div key={proj.id} className="cv-exp-entry">
                          <div className="page-header-row cv-exp-header" style={{ marginBottom: '6px' }}>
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
                              lineHeight: 1.65,
                              color: 'var(--text-main)'
                            }}
                          >
                            {(proj.bullets || []).map((b, j) => (
                              <li key={j} style={{ marginBottom: '5px' }}>
                                <HighlightedText text={b} keywords={effectiveKeywords} />
                              </li>
                            ))}
                          </ul>
                          {proj.techStack && (
                            <div style={{ fontSize: '0.83rem', color: 'var(--sky-800)' }}>
                              <strong>Tech stack: </strong>
                              <HighlightedText text={proj.techStack} keywords={effectiveKeywords} />
                            </div>
                          )}
                        </div>
                      ))}
                  </section>
                ),
              petProjects: exportReadyCv.sections.petProjects &&
                exportReadyCv.petProjects.some((p) => p.enabled !== false && p.title.trim()) && (
                  <section key="petProjects" className="cv-section-block">
                    <h3 className="cv-section-heading">Pet Projects & Live Demos</h3>
                    {exportReadyCv.petProjects
                      .filter((p) => p.enabled !== false && p.title.trim())
                      .map((proj) => (
                        <div key={proj.id} className="cv-exp-entry">
                          <strong
                            className="cv-exp-header"
                            style={{ display: 'block', fontSize: '0.96rem', color: 'var(--heading-color)', marginBottom: '4px' }}
                          >
                            {proj.title}
                          </strong>
                          {proj.description && (
                            <p style={{ margin: '0 0 6px', fontSize: '0.89rem', lineHeight: 1.6, color: 'var(--text-main)' }}>
                              <HighlightedText text={proj.description} keywords={effectiveKeywords} />
                            </p>
                          )}
                          {proj.techStack && (
                            <div style={{ fontSize: '0.83rem', color: 'var(--sky-800)', marginBottom: '4px' }}>
                              <strong>Tech stack: </strong>
                              <HighlightedText text={proj.techStack} keywords={effectiveKeywords} />
                            </div>
                          )}
                          {(proj.repoUrl || proj.demoUrl) && (
                            <div style={{ fontSize: '0.8rem', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                              {proj.repoUrl && (
                                <div>
                                  <strong>GitHub: </strong>
                                  <span className="cv-plain-url">{formatDisplayUrl(proj.repoUrl)}</span>
                                </div>
                              )}
                              {proj.demoUrl && (
                                <div>
                                  <strong>Live Demo: </strong>
                                  <span className="cv-plain-url">{formatDisplayUrl(proj.demoUrl)}</span>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                  </section>
                ),
              education: exportReadyCv.sections.education &&
                exportReadyCv.educationItems.some((e) => e.enabled !== false && e.text.trim()) && (
                  <section key="education" className="cv-section-block">
                    <h3 className="cv-section-heading">Education & Certifications</h3>
                    <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '0.89rem', lineHeight: 1.65 }}>
                      {exportReadyCv.educationItems
                        .filter((e) => e.enabled !== false && e.text.trim())
                        .map((ed) => (
                          <li key={ed.id} style={{ marginBottom: '5px' }}>
                            <HighlightedText text={ed.text} keywords={effectiveKeywords} />
                            {ed.link && <span className="cv-plain-url"> — {formatDisplayUrl(ed.link)}</span>}
                          </li>
                        ))}
                    </ul>
                  </section>
                ),
              languages: exportReadyCv.sections.languages &&
                exportReadyCv.languages.some((l) => l.enabled !== false && l.name.trim()) && (
                  <section key="languages" className="cv-section-block cv-section-keep-together">
                    <h3 className="cv-section-heading">Languages</h3>
                    <p style={{ margin: 0, fontSize: '0.9rem', lineHeight: 1.65, color: 'var(--text-main)' }}>
                      {exportReadyCv.languages
                        .filter((l) => l.enabled !== false && l.name.trim())
                        .map((l) => `${l.name} — ${l.level}`)
                        .join('   •   ')}
                    </p>
                  </section>
                ),
              publications: exportReadyCv.sections.publications &&
                exportReadyCv.publications.some((p) => p.enabled !== false && p.title.trim()) && (
                  <section key="publications" className="cv-section-block">
                    <h3 className="cv-section-heading">Publications & Conferences</h3>
                    <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '0.89rem', lineHeight: 1.65 }}>
                      {exportReadyCv.publications
                        .filter((p) => p.enabled !== false && p.title.trim())
                        .map((pub) => (
                          <li key={pub.id} style={{ marginBottom: '5px' }}>
                            <HighlightedText text={pub.title} keywords={effectiveKeywords} />
                            {pub.link && <span className="cv-plain-url"> — {formatDisplayUrl(pub.link)}</span>}
                          </li>
                        ))}
                    </ul>
                  </section>
                ),
              achievements: exportReadyCv.sections.achievements &&
                exportReadyCv.achievements.some((a) => a.enabled !== false && a.text.trim()) && (
                  <section key="achievements" className="cv-section-block">
                    <h3 className="cv-section-heading">Achievements</h3>
                    <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '0.89rem', lineHeight: 1.65 }}>
                      {exportReadyCv.achievements
                        .filter((a) => a.enabled !== false && a.text.trim())
                        .map((ach) => (
                          <li key={ach.id} style={{ marginBottom: '5px' }}>
                            <HighlightedText text={ach.text} keywords={effectiveKeywords} />
                          </li>
                        ))}
                    </ul>
                  </section>
                ),
              volunteering: exportReadyCv.sections.volunteering &&
                exportReadyCv.volunteering.some((v) => v.enabled !== false && v.text.trim()) && (
                  <section key="volunteering" className="cv-section-block">
                    <h3 className="cv-section-heading">Volunteering & Community</h3>
                    <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '0.89rem', lineHeight: 1.65 }}>
                      {exportReadyCv.volunteering
                        .filter((v) => v.enabled !== false && v.text.trim())
                        .map((vol) => (
                          <li key={vol.id} style={{ marginBottom: '5px' }}>
                            <HighlightedText text={vol.text} keywords={effectiveKeywords} />
                          </li>
                        ))}
                    </ul>
                  </section>
                ),
              softSkills: exportReadyCv.sections.softSkills &&
                exportReadyCv.softSkills.some((s) => s.enabled !== false && s.name.trim()) && (
                  <section key="softSkills" className="cv-section-block">
                    <h3 className="cv-section-heading">Soft Skills</h3>
                    <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '0.89rem', lineHeight: 1.65 }}>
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
                )
            };
            return orderedKeys.map((k) => sectionNodes[k]).filter(Boolean);
          })()}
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

        <div className="grid-3" style={{ marginBottom: '16px' }}>
          {userSkills.map((sk) => (
            <div key={sk.id} className="cv-cert-card-wrap">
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
