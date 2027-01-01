import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from './config/env.js';
import {
  initDatabase,
  saveLocalDb,
  resetLocalDb,
  seedSupabaseDatabase,
  dbStatus,
  syncUserToSupabase,
  syncSkillToSupabase,
  syncUserSkillToSupabase,
  deleteUserSkillFromSupabase,
  syncVacancyToSupabase,
  deleteVacancyFromSupabase,
  syncQuestionToSupabase,
  syncWeeklyHistoryToSupabase,
  syncInterviewSessionToSupabase
} from './db/adapter.js';
import {
  APPROVAL_THRESHOLD,
  evaluateSkillWithForgetting,
  computeFlagMovement,
  selectAdaptiveDifficulty,
  calculateVacancyMatchAndRoadmap
} from './services/mathModel.js';
import {
  parseVacancyWithLLM,
  buildVacancyFactsText,
  evaluateCandidateAnswer,
  extractSkillsFromBio,
  generateCandidateCV,
  generateCvSummaryWithLLM,
  tailorCvForVacancyWithLLM,
  generateVacancyQuestionsWithLLM,
  generateCaseStudyWithLLM,
  evaluateCaseStudySubmission,
  generateInterviewDossierWithLLM
} from './services/geminiService.js';
import {
  hashPassword,
  verifyPassword,
  signToken,
  requireAuth,
  generateSkillVerificationCode
} from './services/authService.js';
import {
  createMeetSession,
  processMeetTurn,
  generateMeetSummary,
  generateProjectMeetQuestions
} from './services/meetService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = config.port;

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (
        config.corsOrigins.includes('*') ||
        config.corsOrigins.some((allowed) => origin.startsWith(allowed)) ||
        origin.startsWith('http://localhost:') ||
        origin.startsWith('http://127.0.0.1:')
      ) {
        return callback(null, true);
      }
      return callback(null, true);
    },
    credentials: true
  })
);
app.use(express.json({ limit: '10mb' }));

// Активні голосові сесії «Міту з рекрутером» у пам'яті
const activeMeetSessions = new Map();

// База даних ініціалізується при старті сервера з Supabase PostgreSQL (або локально)
let db = {
  users: [],
  skills: [],
  userSkills: [],
  vacancies: [],
  questions: [],
  weeklyHistory: [],
  interviewSessions: []
};

function getSkillsMap() {
  return new Map(db.skills.map((s) => [s.id, s]));
}

function getEvaluatedUserSkills(userId) {
  const user = db.users.find((u) => u.id === userId);
  if (!user) return [];
  const daysOffset = user.simulatedDaysOffset || 0;
  const skillsMap = getSkillsMap();

  return db.userSkills
    .filter((us) => us.userId === user.id)
    .map((us) => {
      const evaluated = evaluateSkillWithForgetting(us, skillsMap.get(us.skillId), daysOffset);
      const verificationCode =
        evaluated.effectiveStatus === 'verified' || evaluated.effectiveStatus === 'needs_reverification'
          ? generateSkillVerificationCode({
              userId: user.id,
              skillId: us.skillId,
              lastVerifiedAt: us.lastVerifiedAt || ''
            })
          : null;
      return {
        ...evaluated,
        verificationCode
      };
    });
}

function getUserWeeklyHistory(userId) {
  const rows = (db.weeklyHistory || [])
    .filter((w) => w.userId === userId)
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));

  if (rows.length > 0) return rows;

  // Якщо у користувача ще немає тижневої історії — створюємо початковий маршрут
  return [
    {
      id: `wh_${userId}_1`,
      userId,
      sortOrder: 1,
      weekLabel: 'Тиждень 1 (Зараз)',
      period: 'Старт підготовки',
      isCurrentStage: true,
      avgMastery: 45,
      matchScore: 45,
      completedTasks: 0,
      verifiedSkillsCount: 0,
      skillsImproved: ['Стартовий профіль'],
      summary: 'Початок тренувань: оберіть вакансію та пройдіть перші тести.'
    }
  ];
}

function buildPublicCatalogPayload() {
  return {
    authenticated: false,
    dbMode: dbStatus.mode,
    supabaseConnected: dbStatus.supabaseConnected,
    geminiConfigured: Boolean(config.geminiApiKey),
    skillsCatalog: db.skills,
    vacancies: db.vacancies.filter((v) => !v.isCustom),
    totalQuestionsCount: db.questions.length
  };
}

function getAccessibleVacanciesForUser(userId) {
  // Сувора приватність: користувач бачить тільки базові шаблони (!isCustom) + ВЛАСНІ приватні вакансії (userId === userId)
  return db.vacancies.filter((v) => !v.isCustom || v.userId === userId);
}

function findAccessibleVacancy(userId, vacancyId, fallbackTrack = null) {
  const accessible = getAccessibleVacanciesForUser(userId);
  return (
    accessible.find((v) => v.id === vacancyId) ||
    (fallbackTrack ? accessible.find((v) => v.track === fallbackTrack) : null) ||
    accessible[0] ||
    null
  );
}

function buildBootstrapPayload(userId, activeVacancyId = null) {
  const user = db.users.find((u) => u.id === userId);
  if (!user) return null;

  const skillsMap = getSkillsMap();
  const evaluatedSkills = getEvaluatedUserSkills(user.id);

  // Сувора приватність: чужі користувацькі вакансії НІКОЛИ не показуються іншим користувачам
  const visibleVacancies = getAccessibleVacanciesForUser(user.id);

  const vacanciesWithMatch = visibleVacancies.map((vac) => {
    const analysis = calculateVacancyMatchAndRoadmap(vac, evaluatedSkills, skillsMap, db.questions);
    return {
      ...vac,
      matchScore: analysis.currentMatchScore,
      verifiedOnlyMatchScore: analysis.verifiedOnlyMatchScore,
      projectedMatchScore: analysis.projectedMatchScore,
      roadmapCount: analysis.roadmapRecommendations.length
    };
  });

  const targetVacancy =
    vacanciesWithMatch.find((v) => v.id === activeVacancyId) ||
    vacanciesWithMatch.find((v) => v.track === user.targetRole) ||
    vacanciesWithMatch[0];

  const activeAnalysis = calculateVacancyMatchAndRoadmap(
    targetVacancy,
    evaluatedSkills,
    skillsMap,
    db.questions
  );

  const cvData = generateCandidateCV({
    user,
    evaluatedSkills,
    targetVacancy,
    matchAnalysis: activeAnalysis
  });

  const avgMasteryNow =
    evaluatedSkills.length > 0
      ? Math.round(
          evaluatedSkills.reduce((acc, s) => acc + s.effectiveMasteryScore, 0) /
            evaluatedSkills.length
        )
      : 50;
  const verifiedNow = evaluatedSkills.filter((s) => s.effectiveStatus === 'verified').length;

  const weeklyHistory = getUserWeeklyHistory(user.id).map((w) => {
    if (!w.isCurrentStage) return w;
    return {
      ...w,
      avgMastery: avgMasteryNow,
      matchScore: activeAnalysis?.currentMatchScore || w.matchScore,
      verifiedSkillsCount: verifiedNow
    };
  });

  return {
    authenticated: true,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      targetRole: user.targetRole,
      seniority: user.seniority,
      englishLevel: user.englishLevel,
      bio: user.bio,
      cvProfile: user.cvProfile || null,
      simulatedDaysOffset: user.simulatedDaysOffset || 0
    },
    dbMode: dbStatus.mode,
    supabaseConnected: dbStatus.supabaseConnected,
    geminiConfigured: Boolean(config.geminiApiKey),
    skillsCatalog: db.skills,
    userSkills: evaluatedSkills,
    vacancies: vacanciesWithMatch,
    activeVacancyId: targetVacancy?.id || null,
    activeAnalysis,
    weeklyHistory,
    questions: db.questions,
    cvData,
    interviewHistory: db.interviewSessions
      .filter(
        (s) =>
          s.userId === user.id &&
          s.mode !== 'cv_profile_snapshot' &&
          s.mode !== 'vacancy_dossier_snapshot'
      )
      .slice(-10)
      .reverse()
  };
}

// ============================================================================
// ПУБЛІЧНІ ЕНДПОІНТИ
// ============================================================================

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    dbMode: dbStatus.mode,
    supabaseConnected: dbStatus.supabaseConnected,
    supabaseError: dbStatus.error,
    geminiConfigured: Boolean(config.geminiApiKey),
    geminiModel: config.geminiModel,
    stats: {
      users: db.users.length,
      skills: db.skills.length,
      vacancies: db.vacancies.length,
      questions: db.questions.length
    }
  });
});

app.get('/api/public/catalog', (_req, res) => {
  res.json(buildPublicCatalogPayload());
});

// Публічна перевірка справжності підтвердженого скіла за унікальним кодом SKY-XXXX-XXXX
app.get('/api/verify/:code', (req, res) => {
  const normalizedCode = String(req.params.code || '').trim().toUpperCase();
  if (!normalizedCode) {
    return res.status(400).json({ valid: false, error: 'Вкажіть код перевірки (напр., SKY-XXXX-XXXX).' });
  }

  const skillsMap = getSkillsMap();
  for (const user of db.users) {
    const userSkillsList = db.userSkills.filter((us) => us.userId === user.id);
    for (const us of userSkillsList) {
      if (!us.lastVerifiedAt && us.status !== 'verified') continue;
      const code = generateSkillVerificationCode({
        userId: user.id,
        skillId: us.skillId,
        lastVerifiedAt: us.lastVerifiedAt || ''
      });
      if (code === normalizedCode) {
        const evaluated = evaluateSkillWithForgetting(
          us,
          skillsMap.get(us.skillId),
          user.simulatedDaysOffset || 0
        );
        return res.json({
          valid: true,
          code,
          candidateName: user.name,
          targetRole: user.targetRole,
          skillName: evaluated.skillName,
          category: evaluated.category,
          masteryScore: evaluated.effectiveMasteryScore,
          status: evaluated.effectiveStatus,
          verifiedAt: us.lastVerifiedAt,
          seasonConfirmations: us.seasonConfirmations || 0,
          passedStages: {
            test: Boolean(us.passedTest),
            theory: Boolean(us.passedTheory),
            coding: Boolean(us.passedCoding)
          }
        });
      }
    }
  }

  return res.status(404).json({
    valid: false,
    code: normalizedCode,
    error: 'Код перевірки не знайдено у реєстрі підтверджених компетенцій SkyPrep.'
  });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  const normalizedEmail = String(email || '').trim().toLowerCase();

  if (!normalizedEmail || !password) {
    return res.status(400).json({ error: 'Введіть email та пароль.' });
  }

  const user = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return res.status(401).json({
      error: 'Невірний email або пароль.'
    });
  }

  const token = signToken({ userId: user.id, email: user.email });
  res.json({ token, ...buildBootstrapPayload(user.id) });
});

app.post('/api/auth/demo', async (_req, res) => {
  const demoUser = db.users.find((u) => u.id === 'user_demo_1') || db.users[0];
  if (!demoUser) {
    return res.status(404).json({ error: 'Демо-профіль не знайдено.' });
  }
  let demoUpdated = false;
  if (demoUser.id === 'user_demo_1' && demoUser.name === 'Анастасія') {
    demoUser.name = 'Тестовий юзер';
    demoUpdated = true;
  }
  if (
    demoUser.id === 'user_demo_1' &&
    demoUser.email === 'anastasiia@skyprep.io' &&
    !db.users.some((u) => u.id !== demoUser.id && u.email === 'demo@skyprep.io')
  ) {
    demoUser.email = 'demo@skyprep.io';
    demoUpdated = true;
  }
  if (demoUpdated) {
    await syncUserToSupabase(demoUser);
    if (!dbStatus.supabaseConnected) saveLocalDb(db);
  }
  const token = signToken({ userId: demoUser.id, email: demoUser.email });
  res.json({ token, ...buildBootstrapPayload(demoUser.id) });
});

app.post('/api/auth/register', async (req, res) => {
  const { name, email, password, targetRole, seniority, englishLevel, bio } = req.body;
  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();

  if (cleanName.length < 2) {
    return res.status(400).json({ error: 'Вкажіть ім’я (мінімум 2 символи).' });
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return res.status(400).json({ error: 'Вкажіть коректний email.' });
  }
  if (!password || String(password).length < 6) {
    return res.status(400).json({ error: 'Пароль має містити щонайменше 6 символів.' });
  }

  const existing = db.users.find((u) => u.email.toLowerCase() === cleanEmail);
  if (existing) {
    return res.status(409).json({ error: 'Користувач із таким email вже зареєстрований.' });
  }

  const newUser = {
    id: `user_${Date.now()}`,
    name: cleanName,
    email: cleanEmail,
    passwordHash: hashPassword(password),
    targetRole: targetRole || 'Backend Developer',
    seniority: seniority || 'Junior',
    englishLevel: englishLevel || 'B1/B2',
    bio: String(bio || '').trim(),
    simulatedDaysOffset: 0,
    createdAt: new Date().toISOString()
  };

  db.users.push(newUser);
  await syncUserToSupabase(newUser);

  const extracted = extractSkillsFromBio(`${newUser.targetRole} ${newUser.bio}`, db.skills);
  const initialSkills = extracted.length > 0 ? extracted : db.skills.slice(0, 4);

  for (const sk of initialSkills) {
    const newSkill = {
      id: `us_${Date.now()}_${sk.id}`,
      userId: newUser.id,
      skillId: sk.id,
      masteryScore: 45,
      status: 'claimed',
      seasonConfirmations: 0,
      passedTest: false,
      passedTheory: false,
      passedCoding: false,
      lastVerifiedAt: null,
      lastPracticedAt: new Date().toISOString(),
      knowledgeGaps: []
    };
    db.userSkills.push(newSkill);
    await syncUserSkillToSupabase(newSkill);
  }

  const initialWeek = {
    id: `wh_${newUser.id}_1`,
    userId: newUser.id,
    sortOrder: 1,
    weekLabel: 'Тиждень 1 (Зараз)',
    period: 'Старт підготовки',
    isCurrentStage: true,
    avgMastery: 45,
    matchScore: 45,
    completedTasks: 0,
    verifiedSkillsCount: 0,
    skillsImproved: initialSkills.slice(0, 3).map((s) => `${s.name} (Заявлено)`),
    summary: 'Профіль створено — пройдіть першу співбесіду, щоб підтвердити скіли.'
  };
  db.weeklyHistory.push(initialWeek);
  await syncWeeklyHistoryToSupabase(initialWeek, 0);

  if (!dbStatus.supabaseConnected) saveLocalDb(db);

  const token = signToken({ userId: newUser.id, email: newUser.email });
  res.status(201).json({ token, ...buildBootstrapPayload(newUser.id) });
});

// ============================================================================
// ЗАХИЩЕНІ ЕНДПОІНТИ (Authorization: Bearer <JWT>)
// ============================================================================

app.get('/api/bootstrap', requireAuth, (req, res) => {
  const { vacancyId } = req.query;
  const payload = buildBootstrapPayload(req.authUser.userId, vacancyId || null);
  if (!payload) {
    return res.status(401).json({ error: 'Сесія недійсна. Увійдіть повторно.' });
  }
  res.json(payload);
});

app.put('/api/profile', requireAuth, async (req, res) => {
  const { name, targetRole, seniority, englishLevel, bio, extractFromBio } = req.body;
  const user = db.users.find((u) => u.id === req.authUser.userId);
  if (!user) return res.status(404).json({ error: 'Користувача не знайдено' });

  if (name) user.name = String(name).trim();
  if (targetRole) user.targetRole = targetRole;
  if (seniority) user.seniority = seniority;
  if (englishLevel) user.englishLevel = englishLevel;
  if (bio !== undefined) user.bio = String(bio);

  await syncUserToSupabase(user);

  const newlyExtractedSkills = [];
  if (extractFromBio && bio) {
    const matched = extractSkillsFromBio(bio, db.skills);
    for (const sk of matched) {
      const exists = db.userSkills.find((us) => us.userId === user.id && us.skillId === sk.id);
      if (!exists) {
        const created = {
          id: `us_${Date.now()}_${sk.id}`,
          userId: user.id,
          skillId: sk.id,
          masteryScore: 48,
          status: 'claimed',
          seasonConfirmations: 0,
          passedTest: false,
          passedTheory: false,
          passedCoding: false,
          lastVerifiedAt: null,
          lastPracticedAt: new Date().toISOString(),
          knowledgeGaps: []
        };
        db.userSkills.push(created);
        await syncUserSkillToSupabase(created);
        newlyExtractedSkills.push(sk.name);
      }
    }
  }

  if (!dbStatus.supabaseConnected) saveLocalDb(db);

  res.json({
    ...buildBootstrapPayload(user.id),
    extractedSkillsMessage:
      newlyExtractedSkills.length > 0
        ? `З вашого опису додано скіли у статус «Заявлено»: ${newlyExtractedSkills.join(', ')}`
        : null
  });
});

// Збереження повного CV-профілю користувача (включно з адаптаціями під конкретні вакансії) у БД / Supabase
app.put('/api/cv/profile', requireAuth, async (req, res) => {
  const { cvProfile, vacancyId = null } = req.body || {};
  const user = db.users.find((u) => u.id === req.authUser.userId);
  if (!user) return res.status(404).json({ error: 'Користувача не знайдено' });
  if (!cvProfile || typeof cvProfile !== 'object') {
    return res.status(400).json({ error: 'Передайте коректний об’єкт cvProfile.' });
  }

  user.cvProfile = {
    ...cvProfile,
    updatedAt: new Date().toISOString()
  };
  await syncUserToSupabase(user);
  if (!dbStatus.supabaseConnected) saveLocalDb(db);

  res.json({
    ...buildBootstrapPayload(user.id, vacancyId),
    savedAt: user.cvProfile.updatedAt
  });
});

// Автоматична генерація Summary по всіх заповнених полях CV + обраній вакансії
app.post('/api/cv/generate-summary', requireAuth, async (req, res) => {
  const { cvDraft = {}, vacancyId = null } = req.body || {};
  const user = db.users.find((u) => u.id === req.authUser.userId);
  if (!user) return res.status(404).json({ error: 'Користувача не знайдено' });

  const targetVacancy = findAccessibleVacancy(user.id, vacancyId, user.targetRole);
  const verifiedSkills = getEvaluatedUserSkills(user.id).filter(
    (s) => s.effectiveStatus === 'verified'
  );

  const result = await generateCvSummaryWithLLM({
    user,
    targetVacancy,
    cvDraft,
    verifiedSkills
  });

  res.json(result);
});

// Повна адаптація CV під конкретну збережену (включно з приватною) вакансію
app.post('/api/cv/tailor', requireAuth, async (req, res) => {
  const { cvDraft = {}, vacancyId = null } = req.body || {};
  const user = db.users.find((u) => u.id === req.authUser.userId);
  if (!user) return res.status(404).json({ error: 'Користувача не знайдено' });

  const targetVacancy = findAccessibleVacancy(user.id, vacancyId, user.targetRole);
  if (!targetVacancy) {
    return res.status(404).json({ error: 'Вакансію не знайдено або немає доступу.' });
  }

  const verifiedSkills = getEvaluatedUserSkills(user.id).filter(
    (s) => s.effectiveStatus === 'verified'
  );
  const tailored = await tailorCvForVacancyWithLLM({
    user,
    targetVacancy,
    cvDraft,
    verifiedSkills
  });

  res.json({
    vacancyId: targetVacancy.id,
    vacancyTitle: targetVacancy.title,
    ...tailored
  });
});

app.post('/api/skills/claim', requireAuth, async (req, res) => {
  const { skillId, initialEstimate = 45 } = req.body;
  const user = db.users.find((u) => u.id === req.authUser.userId);
  if (!user) return res.status(404).json({ error: 'Користувача не знайдено' });

  const existing = db.userSkills.find((us) => us.userId === user.id && us.skillId === skillId);
  if (!existing) {
    const newSkill = {
      id: `us_${Date.now()}_${skillId}`,
      userId: user.id,
      skillId,
      masteryScore: Math.min(70, Math.max(20, Number(initialEstimate) || 45)),
      status: 'claimed',
      seasonConfirmations: 0,
      passedTest: false,
      passedTheory: false,
      passedCoding: false,
      lastVerifiedAt: null,
      lastPracticedAt: new Date().toISOString(),
      knowledgeGaps: []
    };
    db.userSkills.push(newSkill);
    await syncUserSkillToSupabase(newSkill);
    if (!dbStatus.supabaseConnected) saveLocalDb(db);
  }

  res.json(buildBootstrapPayload(user.id));
});

app.post('/api/skills/custom', requireAuth, async (req, res) => {
  const { name, category = 'Custom', description = '', initialEstimate = 45 } = req.body || {};
  const cleanName = String(name || '').trim();
  if (cleanName.length < 2 || cleanName.length > 60) {
    return res.status(400).json({ error: 'Назва скіла має містити від 2 до 60 символів.' });
  }

  const user = db.users.find((u) => u.id === req.authUser.userId);
  if (!user) return res.status(404).json({ error: 'Користувача не знайдено' });

  // Якщо такий скіл уже є в каталозі (без урахування регістру) — перевикористовуємо його
  let skillObj = db.skills.find((s) => s.name.toLowerCase() === cleanName.toLowerCase());
  if (!skillObj) {
    const slug = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9а-яіїєґ]+/gi, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 28);
    skillObj = {
      id: `custom_${slug || 'skill'}_${Date.now().toString(36).slice(-4)}`,
      name: cleanName,
      category: String(category || 'Custom').trim() || 'Custom',
      description: String(description || `Власна технічна навичка кандидата: ${cleanName}`).trim(),
      approvalThreshold: 75,
      baseDecayRate: 0.0045
    };
    db.skills.push(skillObj);
    await syncSkillToSupabase(skillObj);
  }

  let existingUserSkill = db.userSkills.find(
    (us) => us.userId === user.id && us.skillId === skillObj.id
  );
  if (!existingUserSkill) {
    existingUserSkill = {
      id: `us_${Date.now()}_${skillObj.id}`,
      userId: user.id,
      skillId: skillObj.id,
      masteryScore: Math.min(70, Math.max(20, Number(initialEstimate) || 45)),
      status: 'claimed',
      seasonConfirmations: 0,
      passedTest: false,
      passedTheory: false,
      passedCoding: false,
      lastVerifiedAt: null,
      lastPracticedAt: new Date().toISOString(),
      knowledgeGaps: []
    };
    db.userSkills.push(existingUserSkill);
    await syncUserSkillToSupabase(existingUserSkill);
  }

  if (!dbStatus.supabaseConnected) saveLocalDb(db);

  res.status(201).json({
    ...buildBootstrapPayload(user.id),
    createdSkill: skillObj
  });
});

app.delete('/api/skills/:skillId', requireAuth, async (req, res) => {
  const { skillId } = req.params;
  const user = db.users.find((u) => u.id === req.authUser.userId);
  if (!user) return res.status(404).json({ error: 'Користувача не знайдено' });

  const idx = db.userSkills.findIndex(
    (us) => us.userId === user.id && us.skillId === skillId
  );
  if (idx === -1) {
    return res.status(404).json({ error: 'Скіл не знайдено у вашому профілі.' });
  }

  const skillMeta = db.skills.find((s) => s.id === skillId);
  db.userSkills.splice(idx, 1);
  await deleteUserSkillFromSupabase(user.id, skillId);
  if (!dbStatus.supabaseConnected) saveLocalDb(db);

  res.json({
    ...buildBootstrapPayload(user.id),
    removedSkillId: skillId,
    removedSkillName: skillMeta?.name || skillId
  });
});

app.post('/api/time-simulation', requireAuth, async (req, res) => {
  const { daysOffset = 0, vacancyId = null } = req.body;
  const user = db.users.find((u) => u.id === req.authUser.userId);
  if (!user) return res.status(404).json({ error: 'Користувача не знайдено' });

  user.simulatedDaysOffset = Math.max(0, Number(daysOffset) || 0);
  await syncUserToSupabase(user);
  if (!dbStatus.supabaseConnected) saveLocalDb(db);
  res.json(buildBootstrapPayload(user.id, vacancyId));
});

app.post('/api/vacancies/parse', requireAuth, async (req, res) => {
  const { rawText } = req.body;
  if (!rawText || String(rawText).trim().length < 15) {
    return res.status(400).json({ error: 'Вставте текст вакансії (щонайменше кілька речень).' });
  }

  const user = db.users.find((u) => u.id === req.authUser.userId);
  const evaluatedSkills = user ? getEvaluatedUserSkills(user.id) : [];

  const parsedVacancy = await parseVacancyWithLLM(rawText, db.skills, db.questions, {
    user,
    userSkills: evaluatedSkills
  });
  parsedVacancy.userId = req.authUser.userId;
  parsedVacancy.createdAt = new Date().toISOString();

  db.vacancies.unshift(parsedVacancy);
  await syncVacancyToSupabase(parsedVacancy);
  if (!dbStatus.supabaseConnected) saveLocalDb(db);

  const payload = buildBootstrapPayload(req.authUser.userId, parsedVacancy.id);
  res.json({
    ...payload,
    parsedVacancyJson: parsedVacancy
  });
});

// Редагування власної приватної вакансії: текст, компанія, факти, досьє компанії (N/A -> реальні факти) та нотатки Read AI
app.patch('/api/vacancies/:id', requireAuth, async (req, res) => {
  const vacId = String(req.params.id || '');
  const vac = db.vacancies.find((v) => v.id === vacId);
  if (!vac) {
    return res.status(404).json({ error: 'Вакансію не знайдено.' });
  }
  if (!vac.isCustom || vac.userId !== req.authUser.userId) {
    return res.status(403).json({ error: 'Редагувати можна лише власні приватні вакансії.' });
  }

  const {
    title,
    company,
    track,
    seniority,
    englishLevel,
    description,
    userNotes,
    companyProfile,
    interviewDossier,
    selectedProjectId
  } = req.body || {};

  if (title !== undefined && String(title).trim()) vac.title = String(title).trim();
  if (company !== undefined) vac.company = String(company).trim();
  if (track !== undefined && String(track).trim()) vac.track = String(track).trim();
  if (seniority !== undefined && String(seniority).trim()) vac.seniority = String(seniority).trim();
  if (englishLevel !== undefined && String(englishLevel).trim()) {
    vac.englishLevel = String(englishLevel).trim();
  }
  if (description !== undefined) vac.description = String(description).trim();

  const existingDossier = vac.interviewDossier || {};
  const mergedDossier = {
    ...existingDossier,
    ...(interviewDossier && typeof interviewDossier === 'object' ? interviewDossier : {}),
    companyProfile: {
      ...(existingDossier.companyProfile || {}),
      ...(interviewDossier?.companyProfile || {}),
      ...(companyProfile && typeof companyProfile === 'object' ? companyProfile : {})
    },
    ...(selectedProjectId !== undefined ? { selectedProjectId } : {}),
    userNotes:
      userNotes !== undefined
        ? String(userNotes)
        : interviewDossier?.userNotes !== undefined
        ? String(interviewDossier.userNotes)
        : existingDossier.userNotes || vac.userNotes || ''
  };

  vac.interviewDossier = mergedDossier;
  vac.userNotes = mergedDossier.userNotes;

  await syncVacancyToSupabase(vac);
  if (!dbStatus.supabaseConnected) saveLocalDb(db);

  res.json({
    ...buildBootstrapPayload(req.authUser.userId, vac.id),
    updatedVacancy: vac
  });
});

// Видалення власної приватної вакансії користувача (інші користувачі не мають доступу)
app.delete('/api/vacancies/:id', requireAuth, async (req, res) => {
  const vacId = String(req.params.id || '');
  const idx = db.vacancies.findIndex((v) => v.id === vacId);
  if (idx === -1) {
    return res.status(404).json({ error: 'Вакансію не знайдено.' });
  }
  const vac = db.vacancies[idx];
  if (!vac.isCustom || vac.userId !== req.authUser.userId) {
    return res.status(403).json({ error: 'Можна видаляти лише власні додані вакансії.' });
  }

  db.vacancies.splice(idx, 1);
  await deleteVacancyFromSupabase(vacId);
  if (!dbStatus.supabaseConnected) saveLocalDb(db);

  res.json(buildBootstrapPayload(req.authUser.userId));
});

app.post('/api/questions/generate', requireAuth, async (req, res) => {
  const {
    vacancyId = null,
    skillId = null,
    selectedSkillIds = null,
    interviewContext = '',
    count = 4
  } = req.body || {};
  const user = db.users.find((u) => u.id === req.authUser.userId);
  if (!user) return res.status(404).json({ error: 'Користувача не знайдено' });

  const vacancy = findAccessibleVacancy(user.id, vacancyId, user.targetRole);

  if (!vacancy) {
    return res.status(404).json({ error: 'Вакансію для генерації питань не знайдено.' });
  }

  const targetSkill =
    skillId && skillId !== 'ALL' ? db.skills.find((s) => s.id === skillId) || null : null;

  const evaluatedSkills = getEvaluatedUserSkills(user.id);
  const combinedContext = buildVacancyFactsText(vacancy, interviewContext);
  const { questions: generatedQuestions, engine } = await generateVacancyQuestionsWithLLM({
    vacancy,
    targetSkill,
    selectedSkillIds: Array.isArray(selectedSkillIds) && selectedSkillIds.length > 0 ? selectedSkillIds : null,
    userSkills: evaluatedSkills,
    skillsCatalog: db.skills,
    existingQuestions: db.questions,
    interviewContext: combinedContext,
    count
  });

  // Додаємо згенеровані питання на початок пулу та прив'язуємо до вакансії
  db.questions.unshift(...generatedQuestions);
  const newIds = generatedQuestions.map((q) => q.id);
  vacancy.matchedQuestionIds = [
    ...newIds,
    ...(vacancy.matchedQuestionIds || []).filter((id) => !newIds.includes(id))
  ];

  await Promise.all([
    ...generatedQuestions.map((q) => syncQuestionToSupabase(q)),
    syncVacancyToSupabase(vacancy)
  ]);
  if (!dbStatus.supabaseConnected) saveLocalDb(db);

  res.status(201).json({
    ...buildBootstrapPayload(user.id, vacancy.id),
    generatedQuestions,
    generatorEngine: engine
  });
});

// ============================================================================
// ВЕЛИКА ПРАКТИЧНА ТЕХНІЧНА ТАСКА / БІЗНЕС-КЕЙС (Case Study з даними)
// ============================================================================

app.post('/api/training/case-study/generate', requireAuth, async (req, res) => {
  const { vacancyId = null, selectedSkillIds = null, interviewContext = '' } = req.body || {};
  const user = db.users.find((u) => u.id === req.authUser.userId);
  if (!user) return res.status(404).json({ error: 'Користувача не знайдено' });

  const vacancy = findAccessibleVacancy(user.id, vacancyId, user.targetRole);

  const evaluatedSkills = getEvaluatedUserSkills(user.id);
  const combinedContext = buildVacancyFactsText(vacancy, interviewContext);
  const result = await generateCaseStudyWithLLM({
    vacancy,
    selectedSkillIds,
    userSkills: evaluatedSkills,
    skillsCatalog: db.skills,
    interviewContext: combinedContext
  });

  res.json(result);
});

app.post('/api/training/case-study/evaluate', requireAuth, async (req, res) => {
  const { caseStudy, businessAnswers = [], codeOrQuery = '', vacancyId = null } = req.body || {};
  const user = db.users.find((u) => u.id === req.authUser.userId);
  if (!user) return res.status(404).json({ error: 'Користувача не знайдено' });
  if (!caseStudy || !caseStudy.title) {
    return res.status(400).json({ error: 'Не передано дані практичного кейсу.' });
  }

  const evaluation = await evaluateCaseStudySubmission({
    caseStudy,
    businessAnswers,
    codeOrQuery
  });

  const skillsMap = getSkillsMap();
  const targetSkillIds = (caseStudy.skillIds || []).filter((id) => skillsMap.has(id)).slice(0, 3);
  const simulatedNowIso = new Date(
    Date.now() + Number(user.simulatedDaysOffset || 0) * 24 * 60 * 60 * 1000
  ).toISOString();

  const updatedSkills = [];
  for (const sid of targetSkillIds) {
    let userSkill = db.userSkills.find((us) => us.userId === user.id && us.skillId === sid);
    if (!userSkill) {
      userSkill = {
        id: `us_${Date.now()}_${sid}`,
        userId: user.id,
        skillId: sid,
        masteryScore: 38,
        status: 'claimed',
        seasonConfirmations: 0,
        passedTest: false,
        passedTheory: false,
        passedCoding: false,
        lastVerifiedAt: null,
        lastPracticedAt: simulatedNowIso,
        knowledgeGaps: []
      };
      db.userSkills.push(userSkill);
    }

    const before = evaluateSkillWithForgetting(
      userSkill,
      skillsMap.get(sid),
      user.simulatedDaysOffset || 0
    );
    const flagMove = computeFlagMovement({
      currentMastery: before.effectiveMasteryScore,
      scoreRatio: evaluation.scoreRatio,
      difficulty: 3,
      questionType: 'coding',
      usedHint: false,
      mode: 'full_interview'
    });

    userSkill.masteryScore = flagMove.newMastery;
    userSkill.lastPracticedAt = simulatedNowIso;
    if (evaluation.scoreRatio >= 0.65) {
      userSkill.passedTheory = true;
      if (String(codeOrQuery || '').trim().length > 25) userSkill.passedCoding = true;
    }

    await syncUserSkillToSupabase(userSkill);
    updatedSkills.push({
      skillId: sid,
      skillName: skillsMap.get(sid)?.name || sid,
      flagMove
    });
  }

  const newSession = {
    id: `sess_case_${Date.now()}`,
    userId: user.id,
    vacancyId: vacancyId || caseStudy.vacancyId || null,
    mode: 'case_study',
    score: Math.round(evaluation.scoreRatio * 100),
    questionId: caseStudy.id || 'case_study',
    skillId: targetSkillIds[0] || null,
    results: [
      {
        mentionedConcepts: evaluation.mentionedConcepts || [],
        missedConcepts: evaluation.missedConcepts || [],
        deltaMastery: updatedSkills[0]?.flagMove?.deltaMastery ?? 0
      }
    ],
    createdAt: simulatedNowIso
  };
  db.interviewSessions.push(newSession);
  await syncInterviewSessionToSupabase(newSession);
  if (!dbStatus.supabaseConnected) saveLocalDb(db);

  res.json({
    ...buildBootstrapPayload(user.id, vacancyId || caseStudy.vacancyId || null),
    caseEvaluation: {
      ...evaluation,
      updatedSkills
    }
  });
});

app.post('/api/interview/answer', requireAuth, async (req, res) => {
  const {
    questionId,
    selectedOption,
    textAnswer,
    usedHint = false,
    mode = 'full_interview',
    vacancyId = null
  } = req.body;

  const user = db.users.find((u) => u.id === req.authUser.userId);
  if (!user) return res.status(404).json({ error: 'Користувача не знайдено' });

  const question = db.questions.find((q) => q.id === questionId);
  if (!question) {
    return res.status(404).json({ error: 'Питання не знайдено в БД' });
  }

  let userSkill = db.userSkills.find(
    (us) => us.userId === user.id && us.skillId === question.skillId
  );
  if (!userSkill) {
    userSkill = {
      id: `us_${Date.now()}_${question.skillId}`,
      userId: user.id,
      skillId: question.skillId,
      masteryScore: 35,
      status: 'claimed',
      seasonConfirmations: 0,
      passedTest: false,
      passedTheory: false,
      passedCoding: false,
      lastVerifiedAt: null,
      lastPracticedAt: new Date().toISOString(),
      knowledgeGaps: []
    };
    db.userSkills.push(userSkill);
  }

  const skillsMap = getSkillsMap();
  const evaluatedBefore = evaluateSkillWithForgetting(
    userSkill,
    skillsMap.get(userSkill.skillId),
    user.simulatedDaysOffset || 0
  );

  let evaluationResult;
  if (question.type === 'test' || question.type === 'english_test') {
    const isCorrect = Number(selectedOption) === Number(question.correctOption);
    evaluationResult = {
      scoreRatio: isCorrect ? 1.0 : 0.0,
      isCorrect,
      mentionedConcepts: isCorrect ? question.expectedConcepts || [] : [],
      missedConcepts: isCorrect ? [] : question.expectedConcepts || [],
      feedback: isCorrect
        ? `Правильна відповідь! Ви підтвердили знання підтеми «${question.subtopic}».`
        : `Неправильна відповідь. Правильний варіант: «${question.options[question.correctOption]}». Підтему «${question.subtopic}» додано до списку прогалин.`
    };
  } else {
    evaluationResult = await evaluateCandidateAnswer({
      question,
      userAnswer: textAnswer,
      usedHint
    });
  }

  const flagMove = computeFlagMovement({
    currentMastery: evaluatedBefore.effectiveMasteryScore,
    scoreRatio: evaluationResult.scoreRatio,
    difficulty: question.difficulty,
    questionType: question.type,
    usedHint,
    mode
  });

  const simulatedNowIso = new Date(
    Date.now() + Number(user.simulatedDaysOffset || 0) * 24 * 60 * 60 * 1000
  ).toISOString();

  userSkill.masteryScore = flagMove.newMastery;
  userSkill.lastPracticedAt = simulatedNowIso;

  const passedThisStep = evaluationResult.scoreRatio >= 0.65;
  if (passedThisStep) {
    if (question.type === 'test' || question.type === 'english_test') userSkill.passedTest = true;
    if (question.type === 'theory') userSkill.passedTheory = true;
    if (question.type === 'coding') userSkill.passedCoding = true;

    userSkill.knowledgeGaps = (userSkill.knowledgeGaps || []).filter(
      (g) => g !== question.subtopic
    );
  } else if (question.subtopic) {
    const gaps = new Set(userSkill.knowledgeGaps || []);
    gaps.add(question.subtopic);
    userSkill.knowledgeGaps = [...gaps];
  }

  if (mode === 'seasonal_reverify' && passedThisStep && userSkill.masteryScore >= APPROVAL_THRESHOLD) {
    userSkill.status = 'verified';
    userSkill.seasonConfirmations = (userSkill.seasonConfirmations || 0) + 1;
    userSkill.lastVerifiedAt = simulatedNowIso;
  } else if (
    userSkill.masteryScore >= APPROVAL_THRESHOLD &&
    userSkill.passedTest &&
    (userSkill.passedTheory || question.skillId === 'it_english' || question.skillId === 'css_layout') &&
    (userSkill.passedCoding ||
      question.skillId === 'it_english' ||
      question.skillId === 'css_layout' ||
      question.skillId === 'stats_probability')
  ) {
    if (userSkill.status !== 'verified') {
      userSkill.seasonConfirmations = Math.max(1, userSkill.seasonConfirmations || 0);
    }
    userSkill.status = 'verified';
    userSkill.lastVerifiedAt = simulatedNowIso;
  }

  const nextRecommendedDifficulty = selectAdaptiveDifficulty(userSkill.masteryScore);

  const currentWeek = (db.weeklyHistory || []).find(
    (w) => w.userId === user.id && w.isCurrentStage
  );
  if (currentWeek) {
    currentWeek.completedTasks = (currentWeek.completedTasks || 0) + 1;
    const skillTitle = skillsMap.get(question.skillId)?.name || question.skillId;
    const deltaSign =
      flagMove.deltaMastery >= 0 ? `+${flagMove.deltaMastery}%` : `${flagMove.deltaMastery}%`;
    const tag = `${skillTitle} (${deltaSign})`;
    currentWeek.skillsImproved = [
      tag,
      ...(currentWeek.skillsImproved || []).filter((t) => !t.startsWith(skillTitle))
    ].slice(0, 4);
    await syncWeeklyHistoryToSupabase(currentWeek, currentWeek.sortOrder || 4);
  }

  const newSession = {
    id: `sess_${Date.now()}`,
    userId: user.id,
    vacancyId: vacancyId || null,
    mode,
    score: Math.round(evaluationResult.scoreRatio * 100),
    questionId: question.id,
    skillId: question.skillId,
    results: [
      {
        mentionedConcepts: evaluationResult.mentionedConcepts || [],
        missedConcepts: evaluationResult.missedConcepts || [],
        deltaMastery: flagMove.deltaMastery
      }
    ],
    createdAt: simulatedNowIso
  };
  db.interviewSessions.push(newSession);

  await Promise.all([
    syncUserSkillToSupabase(userSkill),
    syncInterviewSessionToSupabase(newSession)
  ]);
  if (!dbStatus.supabaseConnected) saveLocalDb(db);

  const bootstrap = buildBootstrapPayload(user.id, vacancyId);
  res.json({
    ...bootstrap,
    lastAnswerOutcome: {
      questionId: question.id,
      skillId: question.skillId,
      skillName: skillsMap.get(question.skillId)?.name || question.skillId,
      subtopic: question.subtopic,
      ...evaluationResult,
      flagMove,
      newStatus: userSkill.status,
      nextRecommendedDifficulty,
      referenceSolution: question.referenceSolution || null
    }
  });
});

// ============================================================================
// ГОЛОСОВИЙ «МІТ ІЗ РЕКРУТЕРОМ» (STT + TTS + Gemini Audio + Follow-ups)
// ============================================================================

app.post('/api/meet/dossier', requireAuth, async (req, res) => {
  const {
    vacancyId = null,
    companyName = '',
    interviewerInfo = '',
    previousInterviewNotes = '',
    selectedSkillIds = null
  } = req.body || {};

  const user = db.users.find((u) => u.id === req.authUser.userId);
  if (!user) return res.status(404).json({ error: 'Користувача не знайдено' });

  const vacancy = findAccessibleVacancy(user.id, vacancyId, user.targetRole);

  const evaluatedSkills = getEvaluatedUserSkills(user.id);
  const result = await generateInterviewDossierWithLLM({
    vacancy,
    user,
    userSkills: evaluatedSkills,
    skillsCatalog: db.skills,
    selectedSkillIds,
    companyName,
    interviewerInfo,
    previousInterviewNotes
  });

  // Якщо це приватна вакансія користувача — одразу оновлюємо збережене досьє та нотатки в БД!
  if (vacancy && vacancy.isCustom && vacancy.userId === user.id) {
    vacancy.interviewDossier = {
      ...result.dossier,
      engine: result.engine,
      userNotes: previousInterviewNotes || vacancy.userNotes || ''
    };
    if (companyName && companyName.trim()) vacancy.company = companyName.trim();
    vacancy.userNotes = vacancy.interviewDossier.userNotes;
    await syncVacancyToSupabase(vacancy);
    if (!dbStatus.supabaseConnected) saveLocalDb(db);
  }

  res.json(result);
});

app.post('/api/meet/start', requireAuth, async (req, res) => {
  const {
    vacancyId = null,
    language = 'uk',
    interviewContext = null,
    selectedProject = null,
    selectedSkillIds = null
  } = req.body || {};
  const user = db.users.find((u) => u.id === req.authUser.userId);
  if (!user) return res.status(404).json({ error: 'Користувача не знайдено' });

  const vacancy = findAccessibleVacancy(user.id, vacancyId, user.targetRole);

  const hasCustomSelection = Array.isArray(selectedSkillIds) && selectedSkillIds.length > 0;
  const customPlan =
    selectedProject || interviewContext?.previousInterviewNotes || hasCustomSelection
      ? await generateProjectMeetQuestions({
          vacancy,
          selectedProject,
          selectedSkillIds: hasCustomSelection ? selectedSkillIds : null,
          interviewContext,
          skillsCatalog: db.skills,
          language: language === 'en' ? 'en' : 'uk'
        })
      : [];

  const session = createMeetSession({
    user,
    vacancy,
    language: language === 'en' ? 'en' : 'uk',
    skillsCatalog: db.skills,
    questions: db.questions,
    interviewContext,
    selectedProject,
    selectedSkillIds: hasCustomSelection ? selectedSkillIds : null,
    customPlan
  });

  activeMeetSessions.set(session.id, session);

  res.json({
    sessionId: session.id,
    recruiterName: session.recruiterName,
    vacancyId: session.vacancyId,
    vacancyTitle: session.vacancyTitle,
    company: session.company,
    selectedProject: session.selectedProject,
    language: session.language,
    totalSteps: session.plan.length,
    currentStepIndex: session.currentStepIndex,
    activeStep: session.plan[0],
    messages: session.messages
  });
});

app.post('/api/meet/turn', requireAuth, async (req, res) => {
  const {
    sessionId,
    transcript = '',
    codeAnswer = '',
    audioBase64 = null,
    audioMimeType = 'audio/webm',
    usedHint = false
  } = req.body;

  const user = db.users.find((u) => u.id === req.authUser.userId);
  if (!user) return res.status(404).json({ error: 'Користувача не знайдено' });

  const session = activeMeetSessions.get(sessionId);
  if (!session || session.userId !== user.id) {
    return res.status(404).json({ error: 'Активну сесію дзвінка не знайдено. Почніть міт заново.' });
  }

  const turnOutcome = await processMeetTurn({
    session,
    transcript,
    codeAnswer,
    audioBase64,
    audioMimeType,
    usedHint
  });

  // Рухаємо флажок оціненого скіла та синхронізуємо зі сховищем / Supabase
  let userSkill = db.userSkills.find(
    (us) => us.userId === user.id && us.skillId === turnOutcome.evaluatedSkillId
  );
  if (!userSkill) {
    userSkill = {
      id: `us_${Date.now()}_${turnOutcome.evaluatedSkillId}`,
      userId: user.id,
      skillId: turnOutcome.evaluatedSkillId,
      masteryScore: 35,
      status: 'claimed',
      seasonConfirmations: 0,
      passedTest: false,
      passedTheory: false,
      passedCoding: false,
      lastVerifiedAt: null,
      lastPracticedAt: new Date().toISOString(),
      knowledgeGaps: []
    };
    db.userSkills.push(userSkill);
  }

  const skillsMap = getSkillsMap();
  const evaluatedBefore = evaluateSkillWithForgetting(
    userSkill,
    skillsMap.get(userSkill.skillId),
    user.simulatedDaysOffset || 0
  );

  const flagMove = computeFlagMovement({
    currentMastery: evaluatedBefore.effectiveMasteryScore,
    scoreRatio: turnOutcome.scoreRatio,
    difficulty: 2,
    questionType: turnOutcome.evaluatedType === 'coding' ? 'coding' : 'theory',
    usedHint,
    mode: 'full_interview'
  });

  const simulatedNowIso = new Date(
    Date.now() + Number(user.simulatedDaysOffset || 0) * 24 * 60 * 60 * 1000
  ).toISOString();

  userSkill.masteryScore = flagMove.newMastery;
  userSkill.lastPracticedAt = simulatedNowIso;

  if (turnOutcome.scoreRatio >= 0.65) {
    if (turnOutcome.evaluatedType === 'coding') {
      userSkill.passedCoding = true;
    } else {
      userSkill.passedTheory = true;
    }
    userSkill.knowledgeGaps = (userSkill.knowledgeGaps || []).filter(
      (g) => g !== turnOutcome.evaluatedSubtopic
    );
  } else if (turnOutcome.evaluatedSubtopic) {
    const gaps = new Set(userSkill.knowledgeGaps || []);
    gaps.add(turnOutcome.evaluatedSubtopic);
    userSkill.knowledgeGaps = [...gaps];
  }

  if (
    userSkill.masteryScore >= APPROVAL_THRESHOLD &&
    userSkill.passedTest &&
    userSkill.passedTheory &&
    (userSkill.passedCoding || userSkill.skillId === 'it_english' || userSkill.skillId === 'css_layout')
  ) {
    if (userSkill.status !== 'verified') {
      userSkill.seasonConfirmations = Math.max(1, userSkill.seasonConfirmations || 0);
    }
    userSkill.status = 'verified';
    userSkill.lastVerifiedAt = simulatedNowIso;
  }

  const currentWeek = (db.weeklyHistory || []).find(
    (w) => w.userId === user.id && w.isCurrentStage
  );
  if (currentWeek) {
    currentWeek.completedTasks = (currentWeek.completedTasks || 0) + 1;
    const deltaSign =
      flagMove.deltaMastery >= 0 ? `+${flagMove.deltaMastery}%` : `${flagMove.deltaMastery}%`;
    const tag = `${turnOutcome.evaluatedSkillName} (${deltaSign})`;
    currentWeek.skillsImproved = [
      tag,
      ...(currentWeek.skillsImproved || []).filter((t) => !t.startsWith(turnOutcome.evaluatedSkillName))
    ].slice(0, 4);
    await syncWeeklyHistoryToSupabase(currentWeek, currentWeek.sortOrder || 4);
  }

  const newSession = {
    id: `sess_meet_${Date.now()}`,
    userId: user.id,
    vacancyId: session.vacancyId,
    mode: 'recruiter_meet',
    score: Math.round(turnOutcome.scoreRatio * 100),
    questionId: turnOutcome.evaluatedQuestionId,
    skillId: turnOutcome.evaluatedSkillId,
    results: [
      {
        mentionedConcepts: turnOutcome.mentionedConcepts,
        missedConcepts: turnOutcome.missedConcepts,
        communicationScore: turnOutcome.communicationScore,
        deltaMastery: flagMove.deltaMastery
      }
    ],
    createdAt: simulatedNowIso
  };
  db.interviewSessions.push(newSession);

  await Promise.all([
    syncUserSkillToSupabase(userSkill),
    syncInterviewSessionToSupabase(newSession)
  ]);
  if (!dbStatus.supabaseConnected) saveLocalDb(db);

  const bootstrap = buildBootstrapPayload(user.id, session.vacancyId);
  res.json({
    ...bootstrap,
    meetState: {
      sessionId: session.id,
      recruiterName: session.recruiterName,
      language: session.language,
      totalSteps: session.plan.length,
      currentStepIndex: session.currentStepIndex,
      activeStep: turnOutcome.activeStep,
      messages: session.messages,
      isCompleted: turnOutcome.isCompleted,
      lastTurn: {
        candidateTranscript: turnOutcome.candidateTranscript,
        recruiterReply: turnOutcome.recruiterReply,
        scoreRatio: turnOutcome.scoreRatio,
        communicationScore: turnOutcome.communicationScore,
        mentionedConcepts: turnOutcome.mentionedConcepts,
        missedConcepts: turnOutcome.missedConcepts,
        feedback: turnOutcome.feedback,
        askedFollowUp: turnOutcome.askedFollowUp,
        engine: turnOutcome.engine,
        evaluatedSkillId: turnOutcome.evaluatedSkillId,
        evaluatedSkillName: turnOutcome.evaluatedSkillName,
        flagMove
      }
    }
  });
});

app.post('/api/meet/finish', requireAuth, (req, res) => {
  const { sessionId } = req.body;
  const user = db.users.find((u) => u.id === req.authUser.userId);
  if (!user) return res.status(404).json({ error: 'Користувача не знайдено' });

  const session = activeMeetSessions.get(sessionId);
  if (!session || session.userId !== user.id) {
    return res.status(404).json({ error: 'Сесію міту не знайдено.' });
  }

  const summary = generateMeetSummary({ session });
  activeMeetSessions.delete(sessionId);

  const bootstrap = buildBootstrapPayload(user.id, session.vacancyId);
  res.json({
    ...bootstrap,
    meetSummary: summary
  });
});

app.post('/api/reset-demo', requireAuth, async (_req, res) => {
  if (dbStatus.supabaseConnected) {
    await seedSupabaseDatabase();
    db = await initDatabase();
  } else {
    db = resetLocalDb();
  }
  const demoUser = db.users.find((u) => u.id === 'user_demo_1') || db.users[0];
  const token = signToken({ userId: demoUser.id, email: demoUser.email });
  res.json({ token, ...buildBootstrapPayload(demoUser.id) });
});

// Статичні файли збірки фронтенду (для production запуску npm start)
const distPath = path.join(__dirname, '../client/dist');
app.use(express.static(distPath));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api')) return next();
  res.sendFile(path.join(distPath, 'index.html'), (err) => {
    if (err) res.status(200).send('SkyPrep API Server is running.');
  });
});

// Асинхронний старт сервера після підключення до Supabase / локального сховища
async function startServer() {
  db = await initDatabase();
  app.listen(PORT, () => {
    console.log(`🚀 Сервер SkyPrep запущено: http://localhost:${PORT}`);
    console.log(`🗄️ Режим БД: ${dbStatus.mode}`);
    console.log(`✨ Google Gemini API: ${config.geminiApiKey ? `Підключено (${config.geminiModel})` : 'Fallback-режим (додайте GEMINI_API_KEY у .env)'}`);
  });
}

startServer();
