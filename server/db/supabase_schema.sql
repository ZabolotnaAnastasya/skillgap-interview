-- ============================================================================
-- Схема бази даних Supabase (PostgreSQL)
-- Вебсистема адаптивного тренування до технічних співбесід із виявленням прогалин у знаннях
-- Інструкція: Скопіюйте весь цей файл у Supabase -> SQL Editor -> New Query -> Run
-- ============================================================================

-- 1. Таблиця користувачів (кандидатів)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  target_role TEXT NOT NULL DEFAULT 'Backend Developer',
  seniority TEXT NOT NULL DEFAULT 'Junior',
  english_level TEXT NOT NULL DEFAULT 'B1',
  bio TEXT DEFAULT '',
  cv_profile JSONB DEFAULT '{}'::jsonb,
  simulated_days_offset INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Довідник скілів (компетенцій)
CREATE TABLE IF NOT EXISTS skills (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL, -- 'Backend', 'Fullstack', 'Data Science', 'AI Engineering', 'IT English'
  description TEXT NOT NULL,
  approval_threshold NUMERIC NOT NULL DEFAULT 75,
  base_decay_rate NUMERIC NOT NULL DEFAULT 0.0045 -- Базовий коефіцієнт забування \lambda_0
);

-- 3. Матриця скілів користувача (із динамічним флажком успішності та кривою забування)
CREATE TABLE IF NOT EXISTS user_skills (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  skill_id TEXT NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  mastery_score NUMERIC NOT NULL DEFAULT 35, -- Поточне положення флажка [0..100]
  status TEXT NOT NULL DEFAULT 'claimed', -- 'claimed' | 'verified' | 'needs_reverification'
  season_confirmations INTEGER NOT NULL DEFAULT 0, -- Кількість успішних сезонних підтверджень (k у SM-2)
  passed_test BOOLEAN NOT NULL DEFAULT FALSE,
  passed_theory BOOLEAN NOT NULL DEFAULT FALSE,
  passed_coding BOOLEAN NOT NULL DEFAULT FALSE,
  last_verified_at TIMESTAMPTZ,
  last_practiced_at TIMESTAMPTZ DEFAULT NOW(),
  knowledge_gaps JSONB DEFAULT '[]'::jsonb,
  UNIQUE(user_id, skill_id)
);

-- 4. Таблиця вакансій (еталонні та розпарсені користувацькі вакансії)
CREATE TABLE IF NOT EXISTS vacancies (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  company TEXT NOT NULL,
  track TEXT NOT NULL, -- 'Backend Developer' | 'Fullstack Developer' | 'Data Scientist' | 'AI Engineer'
  seniority TEXT NOT NULL,
  english_level TEXT NOT NULL,
  description TEXT NOT NULL,
  is_custom BOOLEAN NOT NULL DEFAULT FALSE,
  parser_engine TEXT DEFAULT 'seed',
  required_skills JSONB NOT NULL DEFAULT '[]'::jsonb, -- [{ skillId, name, targetScore, weight, implicitReason }]
  matched_question_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  interview_dossier JSONB NOT NULL DEFAULT '{}'::jsonb, -- Профіль компанії (з чесним N/A), можливі проєкти, пастки, нотатки Read AI
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Єдина база питань, тестів (вкл. англійську) та технічних завдань
CREATE TABLE IF NOT EXISTS questions (
  id TEXT PRIMARY KEY,
  skill_id TEXT NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  type TEXT NOT NULL, -- 'test' | 'english_test' | 'theory' | 'coding'
  difficulty INTEGER NOT NULL DEFAULT 2, -- 1 (Easy), 2 (Medium), 3 (Hard)
  title TEXT NOT NULL,
  prompt TEXT NOT NULL,
  hint TEXT NOT NULL, -- Підказка, використання якої зменшує приріст флажка
  options JSONB DEFAULT '[]'::jsonb, -- Для 'test' та 'english_test'
  correct_option INTEGER, -- Індекс правильної відповіді
  expected_concepts JSONB DEFAULT '[]'::jsonb, -- Ключові концепти для перевірки пояснення/коду
  starter_code TEXT DEFAULT '', -- Початковий шаблон для 'coding'
  reference_solution TEXT DEFAULT '', -- Еталонне пояснення або рішення
  subtopic TEXT NOT NULL -- Конкретна підтема (для точкового виявлення прогалин у Roadmap)
);

-- 6. Історія розвитку по тижнях (агрегація за останній місяць для кривої Roadmap з літачком)
CREATE TABLE IF NOT EXISTS weekly_history (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 1,
  week_label TEXT NOT NULL,
  period TEXT NOT NULL,
  is_current_stage BOOLEAN NOT NULL DEFAULT FALSE,
  avg_mastery NUMERIC NOT NULL DEFAULT 50,
  match_score NUMERIC NOT NULL DEFAULT 50,
  completed_tasks INTEGER NOT NULL DEFAULT 0,
  verified_skills_count INTEGER NOT NULL DEFAULT 0,
  skills_improved JSONB NOT NULL DEFAULT '[]'::jsonb,
  summary TEXT NOT NULL DEFAULT ''
);

-- 7. Історія сесій співбесід та тренувань
CREATE TABLE IF NOT EXISTS interview_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  vacancy_id TEXT,
  skill_id TEXT,
  question_id TEXT,
  mode TEXT NOT NULL, -- 'full_interview' | 'seasonal_reverify' | 'skill_practice'
  score NUMERIC NOT NULL DEFAULT 0,
  results JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Індекси для швидкої вибірки
CREATE INDEX IF NOT EXISTS idx_user_skills_user ON user_skills(user_id);
CREATE INDEX IF NOT EXISTS idx_questions_skill ON questions(skill_id);
CREATE INDEX IF NOT EXISTS idx_weekly_history_user ON weekly_history(user_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON interview_sessions(user_id, created_at DESC);
