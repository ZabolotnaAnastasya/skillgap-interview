import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';
import { config } from '../config/env.js';
import { hashPassword } from '../services/authService.js';
import {
  SEED_SKILLS,
  SEED_QUESTIONS,
  SEED_VACANCIES,
  SEED_USERS,
  SEED_USER_SKILLS,
  SEED_WEEKLY_HISTORY
} from './seedData.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORAGE_FILE = path.join(__dirname, 'runtime_storage.json');

export const supabaseClient =
  config.supabaseUrl && config.supabaseKey
    ? createClient(config.supabaseUrl, config.supabaseKey, {
        auth: { persistSession: false, autoRefreshToken: false }
      })
    : null;

export const dbStatus = {
  mode: supabaseClient ? 'Supabase Cloud (Connecting...)' : 'Local JSON Storage',
  supabaseConnected: false,
  error: null
};

// ============================================================================
// Мапери між camelCase (JS) та snake_case (PostgreSQL / Supabase)
// ============================================================================

function toDbUser(u) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    password_hash: u.passwordHash,
    target_role: u.targetRole,
    seniority: u.seniority,
    english_level: u.englishLevel,
    bio: u.bio || '',
    cv_profile: u.cvProfile || {},
    simulated_days_offset: Number(u.simulatedDaysOffset || 0),
    created_at: u.createdAt || new Date().toISOString()
  };
}

function fromDbUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    targetRole: row.target_role,
    seniority: row.seniority,
    englishLevel: row.english_level,
    bio: row.bio || '',
    cvProfile: row.cv_profile && typeof row.cv_profile === 'object' ? row.cv_profile : null,
    simulatedDaysOffset: Number(row.simulated_days_offset || 0),
    createdAt: row.created_at
  };
}

function toDbSkill(s) {
  return {
    id: s.id,
    name: s.name,
    category: s.category,
    description: s.description,
    approval_threshold: Number(s.approvalThreshold ?? 75),
    base_decay_rate: Number(s.baseDecayRate ?? 0.0045)
  };
}

function fromDbSkill(row) {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    description: row.description,
    approvalThreshold: Number(row.approval_threshold ?? 75),
    baseDecayRate: Number(row.base_decay_rate ?? 0.0045)
  };
}

function toDbUserSkill(us) {
  return {
    id: us.id,
    user_id: us.userId,
    skill_id: us.skillId,
    mastery_score: Number(us.masteryScore ?? 35),
    status: us.status || 'claimed',
    season_confirmations: Number(us.seasonConfirmations || 0),
    passed_test: Boolean(us.passedTest),
    passed_theory: Boolean(us.passedTheory),
    passed_coding: Boolean(us.passedCoding),
    last_verified_at: us.lastVerifiedAt || null,
    last_practiced_at: us.lastPracticedAt || new Date().toISOString(),
    knowledge_gaps: us.knowledgeGaps || []
  };
}

function fromDbUserSkill(row) {
  return {
    id: row.id,
    userId: row.user_id,
    skillId: row.skill_id,
    masteryScore: Number(row.mastery_score ?? 35),
    status: row.status || 'claimed',
    seasonConfirmations: Number(row.season_confirmations || 0),
    passedTest: Boolean(row.passed_test),
    passedTheory: Boolean(row.passed_theory),
    passedCoding: Boolean(row.passed_coding),
    lastVerifiedAt: row.last_verified_at,
    lastPracticedAt: row.last_practiced_at,
    knowledgeGaps: Array.isArray(row.knowledge_gaps) ? row.knowledge_gaps : []
  };
}

function toDbVacancy(v) {
  return {
    id: v.id,
    user_id: v.userId || null,
    title: v.title,
    company: v.company,
    track: v.track,
    seniority: v.seniority,
    english_level: v.englishLevel,
    description: v.description,
    is_custom: Boolean(v.isCustom),
    parser_engine: v.parserEngine || 'seed',
    required_skills: v.requiredSkills || [],
    matched_question_ids: v.matchedQuestionIds || [],
    interview_dossier: v.interviewDossier || {},
    created_at: v.createdAt || new Date().toISOString()
  };
}

function fromDbVacancy(row) {
  const dossierObj =
    row.interview_dossier && typeof row.interview_dossier === 'object' ? row.interview_dossier : null;
  return {
    id: row.id,
    userId: row.user_id || null,
    title: row.title,
    company: row.company,
    track: row.track,
    seniority: row.seniority,
    englishLevel: row.english_level,
    description: row.description,
    isCustom: Boolean(row.is_custom),
    parserEngine: row.parser_engine || 'seed',
    requiredSkills: Array.isArray(row.required_skills) ? row.required_skills : [],
    matchedQuestionIds: Array.isArray(row.matched_question_ids) ? row.matched_question_ids : [],
    interviewDossier: dossierObj && Object.keys(dossierObj).length > 0 ? dossierObj : null,
    userNotes: dossierObj?.userNotes || '',
    createdAt: row.created_at
  };
}

function toDbQuestion(q) {
  return {
    id: q.id,
    skill_id: q.skillId,
    type: q.type,
    difficulty: Number(q.difficulty || 2),
    title: q.title,
    prompt: q.prompt,
    hint: q.hint || '',
    options: q.options || [],
    correct_option: q.correctOption ?? null,
    expected_concepts: q.expectedConcepts || [],
    starter_code: q.starterCode || '',
    reference_solution: q.referenceSolution || '',
    subtopic: q.subtopic || ''
  };
}

function fromDbQuestion(row) {
  return {
    id: row.id,
    skillId: row.skill_id,
    type: row.type,
    difficulty: Number(row.difficulty || 2),
    title: row.title,
    prompt: row.prompt,
    hint: row.hint || '',
    options: Array.isArray(row.options) ? row.options : [],
    correctOption: row.correct_option,
    expectedConcepts: Array.isArray(row.expected_concepts) ? row.expected_concepts : [],
    starterCode: row.starter_code || '',
    referenceSolution: row.reference_solution || '',
    subtopic: row.subtopic || ''
  };
}

function toDbWeeklyRow(w, idx = 0) {
  return {
    id: w.id,
    user_id: w.userId || 'user_demo_1',
    sort_order: Number(w.sortOrder ?? idx + 1),
    week_label: w.weekLabel,
    period: w.period,
    is_current_stage: Boolean(w.isCurrentStage),
    avg_mastery: Number(w.avgMastery ?? 50),
    match_score: Number(w.matchScore ?? 50),
    completed_tasks: Number(w.completedTasks || 0),
    verified_skills_count: Number(w.verifiedSkillsCount || 0),
    skills_improved: w.skillsImproved || [],
    summary: w.summary || ''
  };
}

function fromDbWeeklyRow(row) {
  return {
    id: row.id,
    userId: row.user_id,
    sortOrder: Number(row.sort_order ?? 1),
    weekLabel: row.week_label,
    period: row.period,
    isCurrentStage: Boolean(row.is_current_stage),
    avgMastery: Number(row.avg_mastery ?? 50),
    matchScore: Number(row.match_score ?? 50),
    completedTasks: Number(row.completed_tasks || 0),
    verifiedSkillsCount: Number(row.verified_skills_count || 0),
    skillsImproved: Array.isArray(row.skills_improved) ? row.skills_improved : [],
    summary: row.summary || ''
  };
}

function toDbSession(s) {
  return {
    id: s.id,
    user_id: s.userId,
    vacancy_id: s.vacancyId || null,
    skill_id: s.skillId || null,
    question_id: s.questionId || null,
    mode: s.mode || 'full_interview',
    score: Number(s.score || 0),
    results: s.results || [],
    created_at: s.createdAt || new Date().toISOString()
  };
}

function fromDbSession(row) {
  return {
    id: row.id,
    userId: row.user_id,
    vacancyId: row.vacancy_id,
    skillId: row.skill_id,
    questionId: row.question_id,
    mode: row.mode,
    score: Number(row.score || 0),
    results: Array.isArray(row.results) ? row.results : [],
    createdAt: row.created_at
  };
}

// ============================================================================
// Початковий стан та локальне резервне сховище
// ============================================================================

export function createInitialState() {
  const users = structuredClone(SEED_USERS).map((u) => ({
    ...u,
    passwordHash: u.passwordHash.startsWith('scrypt$')
      ? u.passwordHash
      : hashPassword(u.passwordHash)
  }));
  const weeklyHistory = structuredClone(SEED_WEEKLY_HISTORY).map((w, idx) => ({
    ...w,
    userId: 'user_demo_1',
    sortOrder: idx + 1
  }));
  return {
    users,
    skills: structuredClone(SEED_SKILLS),
    userSkills: structuredClone(SEED_USER_SKILLS),
    vacancies: structuredClone(SEED_VACANCIES),
    questions: structuredClone(SEED_QUESTIONS),
    weeklyHistory,
    interviewSessions: []
  };
}

export function loadLocalDb() {
  try {
    if (fs.existsSync(STORAGE_FILE)) {
      const raw = fs.readFileSync(STORAGE_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.skills) && Array.isArray(parsed.questions)) {
        if (!Array.isArray(parsed.weeklyHistory)) {
          parsed.weeklyHistory = createInitialState().weeklyHistory;
        }
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Помилка читання локального кешу БД, ініціалізуємо за замовчуванням:', err.message);
  }
  const initial = createInitialState();
  saveLocalDb(initial);
  return initial;
}

export function saveLocalDb(dbState) {
  try {
    fs.writeFileSync(STORAGE_FILE, JSON.stringify(dbState, null, 2), 'utf-8');
  } catch (err) {
    console.error('Помилка збереження локальної БД:', err.message);
  }
}

export function resetLocalDb() {
  const initial = createInitialState();
  saveLocalDb(initial);
  return initial;
}

// ============================================================================
// Повноцінна ініціалізація, сидінг та двостороння синхронізація із Supabase
// ============================================================================

export async function seedSupabaseDatabase(initialState = createInitialState()) {
  if (!supabaseClient) {
    throw new Error('Supabase не налаштовано: вкажіть SUPABASE_URL та SUPABASE_KEY у .env');
  }

  const ops = [
    supabaseClient.from('skills').upsert(initialState.skills.map(toDbSkill)),
    supabaseClient.from('users').upsert(initialState.users.map(toDbUser)),
    supabaseClient.from('questions').upsert(initialState.questions.map(toDbQuestion)),
    supabaseClient.from('vacancies').upsert(initialState.vacancies.map(toDbVacancy)),
    supabaseClient.from('user_skills').upsert(initialState.userSkills.map(toDbUserSkill)),
    supabaseClient
      .from('weekly_history')
      .upsert(initialState.weeklyHistory.map((w, i) => toDbWeeklyRow(w, i)))
  ];

  // Спочатку батьківські таблиці (skills, users), потім залежні (questions, vacancies, user_skills, weekly_history)
  const [skillsRes, usersRes] = await Promise.all([ops[0], ops[1]]);
  if (skillsRes.error) throw new Error(`skills seed failed: ${skillsRes.error.message}`);
  if (usersRes.error) throw new Error(`users seed failed: ${usersRes.error.message}`);

  const [qRes, vRes, usRes, whRes] = await Promise.all([ops[2], ops[3], ops[4], ops[5]]);
  if (qRes.error) throw new Error(`questions seed failed: ${qRes.error.message}`);
  if (vRes.error) throw new Error(`vacancies seed failed: ${vRes.error.message}`);
  if (usRes.error) throw new Error(`user_skills seed failed: ${usRes.error.message}`);
  if (whRes.error) throw new Error(`weekly_history seed failed: ${whRes.error.message}`);

  return initialState;
}

/**
 * Завантажує базу при старті сервера:
 * Якщо Supabase підключено — читає актуальні дані з PostgreSQL (і автоматично засіває порожню БД).
 * Якщо Supabase не підключено — працює з локальним сховищем.
 */
export async function initDatabase() {
  if (!supabaseClient) {
    dbStatus.mode = config.supabaseConfigWarning
      ? 'Local JSON Storage (Invalid SUPABASE_URL)'
      : 'Local JSON Storage';
    dbStatus.supabaseConnected = false;
    dbStatus.error = config.supabaseConfigWarning || null;
    if (config.supabaseConfigWarning) {
      console.warn(`⚠️ ${config.supabaseConfigWarning}`);
    }
    return loadLocalDb();
  }

  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const { data: existingSkills, error: probeError } = await supabaseClient
        .from('skills')
        .select('id')
        .limit(1);

      if (probeError) {
        throw new Error(probeError.message);
      }

      // Якщо таблиця skills порожня — автоматично наповнюємо БД початковими даними
      if (!existingSkills || existingSkills.length === 0) {
        console.log('🌱 Supabase порожній — виконуємо початкове наповнення таблиць (seed)...');
        await seedSupabaseDatabase();
      }

      const [usersRes, skillsRes, userSkillsRes, vacanciesRes, questionsRes, weeklyRes, sessionsRes] =
        await Promise.all([
          supabaseClient.from('users').select('*'),
          supabaseClient.from('skills').select('*'),
          supabaseClient.from('user_skills').select('*'),
          supabaseClient.from('vacancies').select('*').order('created_at', { ascending: false }),
          supabaseClient.from('questions').select('*'),
          supabaseClient.from('weekly_history').select('*').order('sort_order', { ascending: true }),
          supabaseClient
            .from('interview_sessions')
            .select('*')
            .order('created_at', { ascending: true })
        ]);

      const firstError = [
        usersRes.error,
        skillsRes.error,
        userSkillsRes.error,
        vacanciesRes.error,
        questionsRes.error,
        weeklyRes.error,
        sessionsRes.error
      ].find(Boolean);

      if (firstError) {
        throw new Error(firstError.message);
      }

      const allSessions = (sessionsRes.data || []).map(fromDbSession);
      const cvSnapshotsByUser = new Map();
      const vacDossiersById = new Map();
      const regularSessions = [];

      for (const sess of allSessions) {
        if (sess.mode === 'cv_profile_snapshot' && Array.isArray(sess.results) && sess.results[0]) {
          cvSnapshotsByUser.set(sess.userId, sess.results[0]);
        } else if (
          sess.mode === 'vacancy_dossier_snapshot' &&
          sess.vacancyId &&
          Array.isArray(sess.results) &&
          sess.results[0]
        ) {
          vacDossiersById.set(sess.vacancyId, sess.results[0]);
        } else {
          regularSessions.push(sess);
        }
      }

      const loadedUsers = (usersRes.data || []).map((row) => {
        const u = fromDbUser(row);
        const snap = cvSnapshotsByUser.get(u.id);
        if ((!u.cvProfile || Object.keys(u.cvProfile).length === 0) && snap) {
          u.cvProfile = snap;
        }
        return u;
      });

      const loadedVacancies = (vacanciesRes.data || []).map((row) => {
        const v = fromDbVacancy(row);
        const snap = vacDossiersById.get(v.id);
        if ((!v.interviewDossier || Object.keys(v.interviewDossier).length === 0) && snap) {
          v.interviewDossier = snap;
          v.userNotes = snap.userNotes || v.userNotes || '';
        }
        return v;
      });

      const loaded = {
        users: loadedUsers,
        skills: (skillsRes.data || []).map(fromDbSkill),
        userSkills: (userSkillsRes.data || []).map(fromDbUserSkill),
        vacancies: loadedVacancies,
        questions: (questionsRes.data || []).map(fromDbQuestion),
        weeklyHistory: (weeklyRes.data || []).map(fromDbWeeklyRow),
        interviewSessions: regularSessions
      };

      // Додаємо нові базові питання з SEED_QUESTIONS, якщо їх ще немає в БД (не чіпаючи дані користувачів)
      const existingQIds = new Set(loaded.questions.map((q) => q.id));
      const missingSeedQuestions = SEED_QUESTIONS.filter((q) => !existingQIds.has(q.id));
      if (missingSeedQuestions.length > 0) {
        const { error: qSeedErr } = await supabaseClient
          .from('questions')
          .upsert(missingSeedQuestions.map(toDbQuestion));
        if (!qSeedErr) {
          loaded.questions.push(...missingSeedQuestions);
        }
      }

      dbStatus.mode = 'Supabase Cloud (PostgreSQL)';
      dbStatus.supabaseConnected = true;
      dbStatus.error = null;
      console.log(
        `✅ Підключено до Supabase PostgreSQL (users: ${loaded.users.length}, skills: ${loaded.skills.length}, vacancies: ${loaded.vacancies.length}, questions: ${loaded.questions.length})`
      );
      return loaded;
    } catch (err) {
      lastErr = err;
      const causeCode = err?.cause?.code || err?.cause?.message || '';
      const detailedMsg = causeCode ? `${err.message} (${causeCode})` : err.message;
      console.warn(`⚠️ Спроба ${attempt}/3 підключення до Supabase не вдалася: ${detailedMsg}`);
      if (attempt < 3) {
        await new Promise((r) => setTimeout(r, attempt * 1500));
      }
    }
  }

  const causeCode = lastErr?.cause?.code || lastErr?.cause?.message || '';
  const finalError = causeCode
    ? `${lastErr?.message || 'Supabase error'} (${causeCode})`
    : lastErr?.message || 'Supabase недоступний';
  console.warn(`⚠️ Supabase недоступний (${finalError}), працюємо в локальному режимі.`);
  dbStatus.mode = 'Local JSON Storage (Supabase fallback)';
  dbStatus.supabaseConnected = false;
  dbStatus.error = finalError;
  return loadLocalDb();
}

export async function syncUserToSupabase(user) {
  if (!supabaseClient || !dbStatus.supabaseConnected) return;
  const fullPayload = toDbUser(user);
  const { error } = await supabaseClient.from('users').upsert(fullPayload);
  if (error) {
    if (String(error.message || '').includes('cv_profile')) {
      const { cv_profile: _ignored, ...legacyPayload } = fullPayload;
      const { error: retryErr } = await supabaseClient.from('users').upsert(legacyPayload);
      if (retryErr) console.warn('Supabase user sync warning:', retryErr.message);
    } else {
      console.warn('Supabase user sync warning:', error.message);
    }
  }

  if (user.cvProfile && Object.keys(user.cvProfile).length > 0) {
    const snapRow = {
      id: `cv_snap_${user.id}`,
      user_id: user.id,
      vacancy_id: null,
      skill_id: null,
      question_id: null,
      mode: 'cv_profile_snapshot',
      score: 100,
      results: [user.cvProfile],
      created_at: new Date().toISOString()
    };
    const { error: snapErr } = await supabaseClient.from('interview_sessions').upsert(snapRow);
    if (snapErr) console.warn('Supabase cv_profile snapshot warning:', snapErr.message);
  }
}

export async function syncSkillToSupabase(skill) {
  if (!supabaseClient || !dbStatus.supabaseConnected) return;
  const { error } = await supabaseClient.from('skills').upsert(toDbSkill(skill));
  if (error) console.warn('Supabase skill sync warning:', error.message);
}

export async function syncUserSkillToSupabase(userSkill) {
  if (!supabaseClient || !dbStatus.supabaseConnected) return;
  const { error } = await supabaseClient.from('user_skills').upsert(toDbUserSkill(userSkill));
  if (error) console.warn('Supabase user_skill sync warning:', error.message);
}

export async function deleteUserSkillFromSupabase(userId, skillId) {
  if (!supabaseClient || !dbStatus.supabaseConnected) return;
  const { error } = await supabaseClient
    .from('user_skills')
    .delete()
    .eq('user_id', userId)
    .eq('skill_id', skillId);
  if (error) console.warn('Supabase user_skill delete warning:', error.message);
}

export async function syncVacancyToSupabase(vacancy) {
  if (!supabaseClient || !dbStatus.supabaseConnected) return;
  const fullPayload = toDbVacancy(vacancy);
  const { error } = await supabaseClient.from('vacancies').upsert(fullPayload);
  if (error) {
    if (String(error.message || '').includes('interview_dossier')) {
      const { interview_dossier: _ignored, ...legacyPayload } = fullPayload;
      const { error: retryErr } = await supabaseClient.from('vacancies').upsert(legacyPayload);
      if (retryErr) console.warn('Supabase vacancy sync warning:', retryErr.message);
    } else {
      console.warn('Supabase vacancy sync warning:', error.message);
    }
  }

  // Надійно зберігаємо досьє та нотатки вакансії також у JSONB-снепшоті (працює навіть без ALTER TABLE)
  if (vacancy.userId && (vacancy.interviewDossier || vacancy.userNotes)) {
    const dossierSnap = {
      ...(vacancy.interviewDossier || {}),
      userNotes: vacancy.userNotes ?? vacancy.interviewDossier?.userNotes ?? ''
    };
    const snapRow = {
      id: `vac_dossier_${vacancy.id}`,
      user_id: vacancy.userId,
      vacancy_id: vacancy.id,
      skill_id: null,
      question_id: null,
      mode: 'vacancy_dossier_snapshot',
      score: 100,
      results: [dossierSnap],
      created_at: new Date().toISOString()
    };
    const { error: snapErr } = await supabaseClient.from('interview_sessions').upsert(snapRow);
    if (snapErr) console.warn('Supabase vacancy dossier snapshot warning:', snapErr.message);
  }
}

export async function deleteVacancyFromSupabase(vacancyId) {
  if (!supabaseClient || !dbStatus.supabaseConnected) return;
  await supabaseClient.from('interview_sessions').delete().eq('id', `vac_dossier_${vacancyId}`);
  const { error } = await supabaseClient.from('vacancies').delete().eq('id', vacancyId);
  if (error) console.warn('Supabase vacancy delete warning:', error.message);
}

export async function syncQuestionToSupabase(question) {
  if (!supabaseClient || !dbStatus.supabaseConnected) return;
  const { error } = await supabaseClient.from('questions').upsert(toDbQuestion(question));
  if (error) console.warn('Supabase question sync warning:', error.message);
}

export async function syncWeeklyHistoryToSupabase(weekRow, idx = 0) {
  if (!supabaseClient || !dbStatus.supabaseConnected) return;
  const { error } = await supabaseClient
    .from('weekly_history')
    .upsert(toDbWeeklyRow(weekRow, idx));
  if (error) console.warn('Supabase weekly_history sync warning:', error.message);
}

export async function syncInterviewSessionToSupabase(session) {
  if (!supabaseClient || !dbStatus.supabaseConnected) return;
  const { error } = await supabaseClient.from('interview_sessions').insert(toDbSession(session));
  if (error) console.warn('Supabase session sync warning:', error.message);
}
