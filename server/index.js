import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  loadLocalDb,
  saveLocalDb,
  resetLocalDb,
  supabaseClient,
  syncUserSkillToSupabase,
  syncVacancyToSupabase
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
  evaluateCandidateAnswer,
  extractSkillsFromBio,
  generateCandidateCV
} from './services/geminiService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Поточна база даних у пам'яті (синхронізується з файлом та Supabase)
let db = loadLocalDb();

function getSkillsMap() {
  return new Map(db.skills.map((s) => [s.id, s]));
}

function getEvaluatedUserSkills(userId) {
  const user = db.users.find((u) => u.id === userId) || db.users[0];
  const daysOffset = user?.simulatedDaysOffset || 0;
  const skillsMap = getSkillsMap();

  return db.userSkills
    .filter((us) => us.userId === user.id)
    .map((us) => evaluateSkillWithForgetting(us, skillsMap.get(us.skillId), daysOffset));
}

function buildBootstrapPayload(userId = 'user_demo_1', activeVacancyId = null) {
  const user = db.users.find((u) => u.id === userId) || db.users[0];
  const skillsMap = getSkillsMap();
  const evaluatedSkills = getEvaluatedUserSkills(user.id);

  const vacanciesWithMatch = db.vacancies.map((vac) => {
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

  // Оновлюємо поточний тиждень (Тиждень 4 — стейдж із літачком) актуальними агрегованими даними
  const avgMasteryNow =
    evaluatedSkills.length > 0
      ? Math.round(
          evaluatedSkills.reduce((acc, s) => acc + s.effectiveMasteryScore, 0) /
            evaluatedSkills.length
        )
      : 50;
  const verifiedNow = evaluatedSkills.filter((s) => s.effectiveStatus === 'verified').length;

  const weeklyHistory = (db.weeklyHistory || []).map((w) => {
    if (!w.isCurrentStage) return w;
    return {
      ...w,
      avgMastery: avgMasteryNow,
      matchScore: activeAnalysis?.currentMatchScore || w.matchScore,
      verifiedSkillsCount: verifiedNow
    };
  });

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      targetRole: user.targetRole,
      seniority: user.seniority,
      englishLevel: user.englishLevel,
      bio: user.bio,
      simulatedDaysOffset: user.simulatedDaysOffset || 0
    },
    dbMode: supabaseClient ? 'Supabase Cloud' : 'Local Storage',
    geminiConfigured: Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'your_gemini_api_key_here'
    ),
    skillsCatalog: db.skills,
    userSkills: evaluatedSkills,
    vacancies: vacanciesWithMatch,
    activeVacancyId: targetVacancy?.id || null,
    activeAnalysis,
    weeklyHistory,
    questions: db.questions,
    cvData,
    interviewHistory: db.interviewSessions.filter((s) => s.userId === user.id).slice(-10).reverse()
  };
}

// 1. Отримання всього стану системи
app.get('/api/bootstrap', (req, res) => {
  const { userId, vacancyId } = req.query;
  res.json(buildBootstrapPayload(userId || 'user_demo_1', vacancyId || null));
});

// 2. Авторизація та Реєстрація
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  const user = db.users.find(
    (u) => u.email.toLowerCase() === String(email || '').trim().toLowerCase()
  );
  if (!user) {
    return res.status(404).json({ error: 'Користувача з таким email не знайдено. Зареєструйтесь або увійдіть у демо-профіль.' });
  }
  if (password && user.passwordHash && user.passwordHash !== password) {
    return res.status(401).json({ error: 'Невірний пароль (для демо-профілю: demo123)' });
  }
  res.json(buildBootstrapPayload(user.id));
});

app.post('/api/auth/register', (req, res) => {
  const { name, email, password, targetRole, seniority, englishLevel, bio } = req.body;
  if (!name || !email) {
    return res.status(400).json({ error: 'Вкажіть ім’я та email' });
  }
  const existing = db.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
  if (existing) {
    return res.status(400).json({ error: 'Користувач із цим email вже зареєстрований' });
  }

  const newUser = {
    id: `user_${Date.now()}`,
    name: name.trim(),
    email: email.trim(),
    passwordHash: password || 'demo123',
    targetRole: targetRole || 'Backend Developer',
    seniority: seniority || 'Junior',
    englishLevel: englishLevel || 'B1/B2',
    bio: bio || '',
    simulatedDaysOffset: 0,
    createdAt: new Date().toISOString()
  };

  db.users.push(newUser);

  // Автоматично витягуємо початкові скіли з опису досвіду (якщо заповнено) або додаємо базові для треку
  const extracted = extractSkillsFromBio(`${targetRole} ${bio || ''}`, db.skills);
  const initialSkills = extracted.length > 0 ? extracted : db.skills.slice(0, 4);

  for (const sk of initialSkills) {
    db.userSkills.push({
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
    });
  }

  saveLocalDb(db);
  res.json(buildBootstrapPayload(newUser.id));
});

// 3. Оновлення профілю користувача + витягнення скілів із тексту резюме/біо
app.put('/api/profile', (req, res) => {
  const { userId = 'user_demo_1', name, targetRole, seniority, englishLevel, bio, extractFromBio } = req.body;
  const user = db.users.find((u) => u.id === userId) || db.users[0];

  if (name) user.name = name;
  if (targetRole) user.targetRole = targetRole;
  if (seniority) user.seniority = seniority;
  if (englishLevel) user.englishLevel = englishLevel;
  if (bio !== undefined) user.bio = bio;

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
        newlyExtractedSkills.push(sk.name);
      }
    }
  }

  saveLocalDb(db);
  res.json({
    ...buildBootstrapPayload(user.id),
    extractedSkillsMessage:
      newlyExtractedSkills.length > 0
        ? `З вашого опису автоматично додано скіли у статус «Заявлено»: ${newlyExtractedSkills.join(', ')}`
        : null
  });
});

// 4. Ручне додавання (заявлення) скіла у профіль або видалення
app.post('/api/skills/claim', async (req, res) => {
  const { userId = 'user_demo_1', skillId, initialEstimate = 45 } = req.body;
  const user = db.users.find((u) => u.id === userId) || db.users[0];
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
    saveLocalDb(db);
  }

  res.json(buildBootstrapPayload(user.id));
});

// 5. Демо-симуляція плину часу (крива забування Еббінгауза + сезонне підтвердження раз на 90 днів)
app.post('/api/time-simulation', (req, res) => {
  const { userId = 'user_demo_1', daysOffset = 0, vacancyId = null } = req.body;
  const user = db.users.find((u) => u.id === userId) || db.users[0];
  user.simulatedDaysOffset = Math.max(0, Number(daysOffset) || 0);
  saveLocalDb(db);
  res.json(buildBootstrapPayload(user.id, vacancyId));
});

// 6. Парсер чужої вакансії через LLM у строгий JSON
app.post('/api/vacancies/parse', async (req, res) => {
  const { userId = 'user_demo_1', rawText } = req.body;
  if (!rawText || String(rawText).trim().length < 15) {
    return res.status(400).json({ error: 'Вставте текст вакансії (щонайменше кілька речень).' });
  }

  const parsedVacancy = await parseVacancyWithLLM(rawText, db.skills, db.questions);
  db.vacancies.unshift(parsedVacancy);
  await syncVacancyToSupabase(parsedVacancy);
  saveLocalDb(db);

  const payload = buildBootstrapPayload(userId, parsedVacancy.id);
  res.json({
    ...payload,
    parsedVacancyJson: parsedVacancy
  });
});

// 7. Перевірка відповіді в адаптивному тренажері співбесіди та рух флажка успішності
app.post('/api/interview/answer', async (req, res) => {
  const {
    userId = 'user_demo_1',
    questionId,
    selectedOption,
    textAnswer,
    usedHint = false,
    mode = 'full_interview',
    vacancyId = null
  } = req.body;

  const user = db.users.find((u) => u.id === userId) || db.users[0];
  const question = db.questions.find((q) => q.id === questionId);
  if (!question) {
    return res.status(404).json({ error: 'Питання не знайдено в БД' });
  }

  // Знаходимо або створюємо запис скіла користувача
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

  // Розрахунок руху флажка за математичною моделлю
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

  // Оновлення пройдених етапів верифікації
  const passedThisStep = evaluationResult.scoreRatio >= 0.65;
  if (passedThisStep) {
    if (question.type === 'test' || question.type === 'english_test') userSkill.passedTest = true;
    if (question.type === 'theory') userSkill.passedTheory = true;
    if (question.type === 'coding') userSkill.passedCoding = true;

    // Видаляємо підтему зі списку прогалин, якщо на неї дано успішну відповідь
    userSkill.knowledgeGaps = (userSkill.knowledgeGaps || []).filter(
      (g) => g !== question.subtopic
    );
  } else if (question.subtopic) {
    const gaps = new Set(userSkill.knowledgeGaps || []);
    gaps.add(question.subtopic);
    userSkill.knowledgeGaps = [...gaps];
  }

  // Логіка затвердження скіла або сезонного підтвердження
  if (mode === 'seasonal_reverify' && passedThisStep && userSkill.masteryScore >= APPROVAL_THRESHOLD) {
    userSkill.status = 'verified';
    userSkill.seasonConfirmations = (userSkill.seasonConfirmations || 0) + 1;
    userSkill.lastVerifiedAt = simulatedNowIso;
  } else if (
    userSkill.masteryScore >= APPROVAL_THRESHOLD &&
    userSkill.passedTest &&
    (userSkill.passedTheory || question.skillId === 'it_english' || question.skillId === 'css_layout') &&
    (userSkill.passedCoding || question.skillId === 'it_english' || question.skillId === 'css_layout' || question.skillId === 'stats_probability')
  ) {
    if (userSkill.status !== 'verified') {
      userSkill.seasonConfirmations = Math.max(1, userSkill.seasonConfirmations || 0);
    }
    userSkill.status = 'verified';
    userSkill.lastVerifiedAt = simulatedNowIso;
  }

  // Адаптивний підбір рекомендованої складності наступного питання
  const nextRecommendedDifficulty = selectAdaptiveDifficulty(userSkill.masteryScore);

  // Оновлюємо агрегацію поточного тижня (Тиждень 4 — стейдж із літачком)
  const currentWeek = (db.weeklyHistory || []).find((w) => w.isCurrentStage);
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
  }

  await syncUserSkillToSupabase(userSkill);
  saveLocalDb(db);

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

// 8. Скидання демо-даних до початкового стану
app.post('/api/reset-demo', (req, res) => {
  db = resetLocalDb();
  res.json(buildBootstrapPayload('user_demo_1'));
});

// Статичні файли збірки фронтенду (для production запуску npm start)
const distPath = path.join(__dirname, '../client/dist');
app.use(express.static(distPath));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api')) return next();
  res.sendFile(path.join(distPath, 'index.html'), (err) => {
    if (err) res.status(200).send('API Server is running. Run npm run dev for frontend.');
  });
});

app.listen(PORT, () => {
  console.log(`🚀 Сервер адаптивного тренування запущено: http://localhost:${PORT}`);
});
