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
    ? createClient(config.supabaseUrl, config.supabaseKey)
    : null;

function createInitialState() {
  const users = structuredClone(SEED_USERS).map((u) => ({
    ...u,
    passwordHash: u.passwordHash.startsWith('scrypt$')
      ? u.passwordHash
      : hashPassword(u.passwordHash)
  }));
  return {
    users,
    skills: structuredClone(SEED_SKILLS),
    userSkills: structuredClone(SEED_USER_SKILLS),
    vacancies: structuredClone(SEED_VACANCIES),
    questions: structuredClone(SEED_QUESTIONS),
    weeklyHistory: structuredClone(SEED_WEEKLY_HISTORY),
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
          parsed.weeklyHistory = structuredClone(SEED_WEEKLY_HISTORY);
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
    console.error('Помилка збереження БД:', err.message);
  }
}

export function resetLocalDb() {
  const initial = createInitialState();
  saveLocalDb(initial);
  return initial;
}

/**
 * Опціональна фонова синхронізація із Supabase (якщо підключено ключі в .env)
 */
export async function syncUserSkillToSupabase(userSkill) {
  if (!supabaseClient) return;
  try {
    await supabaseClient.from('user_skills').upsert({
      id: userSkill.id,
      user_id: userSkill.userId,
      skill_id: userSkill.skillId,
      mastery_score: userSkill.masteryScore,
      status: userSkill.status,
      season_confirmations: userSkill.seasonConfirmations,
      passed_test: userSkill.passedTest,
      passed_theory: userSkill.passedTheory,
      passed_coding: userSkill.passedCoding,
      last_verified_at: userSkill.lastVerifiedAt,
      last_practiced_at: userSkill.lastPracticedAt,
      knowledge_gaps: userSkill.knowledgeGaps
    });
  } catch (err) {
    console.warn('Supabase sync warning:', err.message);
  }
}

export async function syncVacancyToSupabase(vacancy) {
  if (!supabaseClient) return;
  try {
    await supabaseClient.from('vacancies').upsert({
      id: vacancy.id,
      title: vacancy.title,
      company: vacancy.company,
      track: vacancy.track,
      seniority: vacancy.seniority,
      english_level: vacancy.englishLevel,
      description: vacancy.description,
      is_custom: vacancy.isCustom,
      required_skills: vacancy.requiredSkills,
      matched_question_ids: vacancy.matchedQuestionIds
    });
  } catch (err) {
    console.warn('Supabase vacancy sync warning:', err.message);
  }
}
