import 'dotenv/config';

/**
 * Централізована конфігурація всіх непублічних параметрів та ключів із .env
 * (Файл .env винесений у .gitignore і ніколи не потрапляє у публічний репозиторій)
 */
const rawCorsOrigins = process.env.CORS_ORIGIN || 'http://localhost:5173,https://zabolotnaanastasya.github.io';

function normalizeSupabaseUrl(rawValue) {
  if (!rawValue) return { url: null, warning: null };
  const cleaned = String(rawValue).trim().replace(/^['"]|['"]$/g, '').replace(/\/+$/, '');
  if (!cleaned || cleaned.includes('your-project-id')) {
    return { url: null, warning: null };
  }
  if (/^postgres(ql)?:\/\//i.test(cleaned)) {
    return {
      url: null,
      warning:
        'SUPABASE_URL має бути HTTPS Project URL (https://<ref>.supabase.co із Settings -> API), а не рядок підключення postgresql://'
    };
  }
  const withProtocol = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
  try {
    const parsed = new URL(withProtocol);
    return { url: parsed.origin, warning: null };
  } catch {
    return {
      url: null,
      warning: 'Некоректний формат SUPABASE_URL — перевірте Project URL у Supabase Settings -> API'
    };
  }
}

const rawSupabaseKey =
  process.env.SUPABASE_KEY ||
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  '';
const cleanSupabaseKey = String(rawSupabaseKey).trim().replace(/^['"]|['"]$/g, '');
const { url: supabaseUrl, warning: supabaseConfigWarning } = normalizeSupabaseUrl(
  process.env.SUPABASE_URL
);

export const config = {
  port: Number(process.env.PORT) || 3001,
  jwtSecret:
    process.env.JWT_SECRET && process.env.JWT_SECRET !== 'change_me_to_long_random_secret_string'
      ? process.env.JWT_SECRET.trim()
      : 'skyprep_fallback_dev_secret_do_not_use_in_prod',
  jwtExpiresInHours: Number(process.env.JWT_EXPIRES_IN_HOURS) || 168, // 7 днів
  geminiApiKey:
    process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'your_gemini_api_key_here'
      ? process.env.GEMINI_API_KEY.trim()
      : null,
  geminiModel: (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim(),
  supabaseUrl,
  supabaseKey:
    cleanSupabaseKey && !cleanSupabaseKey.includes('your_supabase') ? cleanSupabaseKey : null,
  supabaseConfigWarning,
  corsOrigins: rawCorsOrigins
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)
};
