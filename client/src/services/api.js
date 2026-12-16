/**
 * Централізований клієнт для запитів до бекенду (localhost через Vite proxy або Render через VITE_API_URL).
 * Автоматично додає JWT-токен (Authorization: Bearer ...) до всіх захищених запитів.
 */

const TOKEN_KEY = 'skyprep_auth_token';

// Якщо задано VITE_API_URL (наприклад, URL бекенду на Render.com) — використовуємо його,
// інакше працюємо через відносний шлях /api (локально через Vite proxy або npm start).
export const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY) || null;
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export function clearStoredToken() {
  localStorage.removeItem(TOKEN_KEY);
}

export async function apiFetch(endpoint, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const url = `${API_BASE_URL}${endpoint}`;
  const response = await fetch(url, {
    ...options,
    headers
  });

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    const error = new Error(
      data?.error ||
        (response.status === 404
          ? 'Сервер API недоступний. Перевірте, чи запущений бекенд або налаштований VITE_API_URL.'
          : `Помилка запиту (${response.status})`)
    );
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

// Статичний резервний каталог вакансій для гостьового режиму на GitHub Pages
// (дозволяє переглядати базові вакансії миттєво, навіть поки Render-сервер прокидається або ще не підключений)
export const PUBLIC_FALLBACK_VACANCIES = [
  {
    id: 'vac_backend_node',
    title: 'Backend Engineer (Node.js / Highload API)',
    company: 'SkyScale FinTech',
    track: 'Backend Developer',
    seniority: 'Junior / Middle',
    englishLevel: 'B2',
    description:
      'Розробка надійних платіжних мікросервісів: неблокуючі REST API на Node.js, складні транзакційні запити в PostgreSQL з індексами, кешування та захист від перевантажень (Rate Limiting).',
    requiredSkills: [
      { skillId: 'nodejs_backend', name: 'Node.js & Event Loop', targetScore: 80, weight: 1.0 },
      { skillId: 'sql_postgres', name: 'SQL & PostgreSQL Optimization', targetScore: 78, weight: 0.95 },
      { skillId: 'rest_microservices', name: 'REST API & Архітектура Мікросервісів', targetScore: 75, weight: 0.9 },
      { skillId: 'it_english', name: 'IT English (Technical & Interview Communication)', targetScore: 75, weight: 0.7 }
    ],
    matchedQuestionIds: ['q_node_test_1', 'q_node_theory_1', 'q_node_coding_1', 'q_sql_test_1', 'q_sql_theory_1', 'q_rest_test_1', 'q_eng_test_1']
  },
  {
    id: 'vac_fullstack_react',
    title: 'Fullstack Web Developer (React + Node.js)',
    company: 'CloudFlow Product Studio',
    track: 'Fullstack Developer',
    seniority: 'Junior / Middle',
    englishLevel: 'B1/B2',
    description:
      'Розробка інтерактивної SaaS-платформи аналітики: React (оптимізація рендерів, хуки), JavaScript/TypeScript, адаптивна верстка на Flexbox та CSS Grid, серверний API на Node.js/Express.',
    requiredSkills: [
      { skillId: 'react_frontend', name: 'React & State Management', targetScore: 80, weight: 1.0 },
      { skillId: 'typescript_js', name: 'JavaScript & TypeScript Core', targetScore: 78, weight: 0.95 },
      { skillId: 'css_layout', name: 'Modern CSS (Flexbox, Grid & Паралакс)', targetScore: 75, weight: 0.8 },
      { skillId: 'nodejs_backend', name: 'Node.js & Event Loop', targetScore: 75, weight: 0.85 },
      { skillId: 'it_english', name: 'IT English (Technical & Interview Communication)', targetScore: 75, weight: 0.65 }
    ],
    matchedQuestionIds: ['q_react_test_1', 'q_react_theory_1', 'q_react_coding_1', 'q_ts_test_1', 'q_css_test_1', 'q_node_test_1', 'q_eng_test_1']
  },
  {
    id: 'vac_data_scientist',
    title: 'Data Scientist (Predictive Analytics & ML)',
    company: 'InsightPulse Analytics',
    track: 'Data Scientist',
    seniority: 'Junior / Middle',
    englishLevel: 'B2',
    description:
      'Моделі прогнозування відтоку та скорингу: робота з незбалансованими вибірками, метрики ROC-AUC/PR-AUC/F1, запобігання Data Leakage, A/B-тестування, SQL та Python/Pandas.',
    requiredSkills: [
      { skillId: 'ml_algorithms', name: 'Machine Learning & Валідація моделей', targetScore: 80, weight: 1.0 },
      { skillId: 'python_data', name: 'Python, Pandas & Векторні обчислення', targetScore: 78, weight: 0.95 },
      { skillId: 'stats_probability', name: 'Статистика, A/B-тести та Ймовірність', targetScore: 75, weight: 0.9 },
      { skillId: 'sql_postgres', name: 'SQL & PostgreSQL Optimization', targetScore: 75, weight: 0.8 },
      { skillId: 'it_english', name: 'IT English (Technical & Interview Communication)', targetScore: 75, weight: 0.7 }
    ],
    matchedQuestionIds: ['q_ds_test_1', 'q_ds_theory_1', 'q_ds_coding_1', 'q_stats_test_1', 'q_sql_coding_1', 'q_eng_test_2']
  },
  {
    id: 'vac_ai_engineer',
    title: 'AI / LLM Engineer (RAG & Intelligent Agents)',
    company: 'AetherAI Research Lab',
    track: 'AI Engineer',
    seniority: 'Middle',
    englishLevel: 'B2',
    description:
      'Створення інтелектуальних асистентів і корпоративних систем пошуку знань: RAG-пайплайни, векторні БД та косинусна подібність, LLM Structured JSON Outputs та архітектура трансформерів.',
    requiredSkills: [
      { skillId: 'rag_vector_db', name: 'RAG-пайплайни та Векторні БД', targetScore: 82, weight: 1.0 },
      { skillId: 'llm_prompt_eng', name: 'LLM Engineering & Structured Outputs', targetScore: 80, weight: 0.95 },
      { skillId: 'deep_learning_nlp', name: 'Deep Learning & Архітектура Трансформерів', targetScore: 75, weight: 0.85 },
      { skillId: 'python_data', name: 'Python, Pandas & Векторні обчислення', targetScore: 75, weight: 0.8 },
      { skillId: 'it_english', name: 'IT English (Technical & Interview Communication)', targetScore: 75, weight: 0.75 }
    ],
    matchedQuestionIds: ['q_ai_test_1', 'q_ai_theory_1', 'q_ai_coding_1', 'q_llm_test_1', 'q_dl_test_1', 'q_eng_test_1']
  }
];
