import 'dotenv/config';

/**
 * Централізована конфігурація всіх непублічних параметрів та ключів із .env
 * (Файл .env винесений у .gitignore і ніколи не потрапляє у публічний репозиторій)
 */
const rawCorsOrigins = process.env.CORS_ORIGIN || 'http://localhost:5173,https://zabolotnaanastasya.github.io';

export const config = {
  port: Number(process.env.PORT) || 3001,
  jwtSecret:
    process.env.JWT_SECRET && process.env.JWT_SECRET !== 'change_me_to_long_random_secret_string'
      ? process.env.JWT_SECRET
      : 'skyprep_fallback_dev_secret_do_not_use_in_prod',
  jwtExpiresInHours: Number(process.env.JWT_EXPIRES_IN_HOURS) || 168, // 7 днів
  geminiApiKey:
    process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'your_gemini_api_key_here'
      ? process.env.GEMINI_API_KEY
      : null,
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  supabaseUrl:
    process.env.SUPABASE_URL && !process.env.SUPABASE_URL.includes('your-project-id')
      ? process.env.SUPABASE_URL
      : null,
  supabaseKey:
    process.env.SUPABASE_KEY && !process.env.SUPABASE_KEY.includes('your_supabase')
      ? process.env.SUPABASE_KEY
      : null,
  corsOrigins: rawCorsOrigins
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)
};
