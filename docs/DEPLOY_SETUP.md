# Підключення Supabase, Google Gemini API, Render.com та GitHub Pages

Ця інструкція описує, як за 5 хвилин підключити всі хмарні сервіси до живого сайту `https://zabolotnaanastasya.github.io/skillgap-interview/`.

---

## Крок 1. База даних у Supabase (PostgreSQL)

1. Перейдіть на [https://supabase.com](https://supabase.com) → **New Project** (наприклад, `skyprep-db`, регіон `Frankfurt` або `Stockholm`).
2. Відкрийте **SQL Editor** → **New query** → скопіюйте весь вміст файлу `server/db/supabase_schema.sql` та натисніть **Run**.
3. Перейдіть у **Project Settings → API** та скопіюйте два значення:
   - `Project URL` → це ваш **`SUPABASE_URL`**
   - `service_role` key (або `anon` key, якщо RLS вимкнено) → це ваш **`SUPABASE_KEY`**
   > *Порада*: оскільки наш Express-сервер працює на бекенді (не в браузері), найкраще використовувати **`service_role`** ключ (він надійно зберігається тільки в `.env` та на Render і обходить RLS-обмеження).
4. *(Опціонально для локальної перевірки)* Вставте `SUPABASE_URL` і `SUPABASE_KEY` у локальний `.env` та запустіть:
   ```bash
   npm run db:seed
   ```
   *(Також сервер автоматично засіває порожній Supabase при першому запуску!)*

---

## Крок 2. Ключ Google Gemini API

1. Перейдіть у [Google AI Studio](https://aistudio.google.com/apikey) → **Create API key**.
2. Скопіюйте ключ → це ваш **`GEMINI_API_KEY`**.
3. Рекомендована модель: `GEMINI_MODEL=gemini-2.5-flash` (швидка й підтримує Structured JSON Outputs та аудіо для майбутнього «Міту з рекрутером»).

---

## Крок 3. Хостинг бекенду на Render.com (безкоштовно)

У корені проєкту вже є файл `render.yaml`, тому Render усе налаштує автоматично:

1. Зайдіть на [https://render.com](https://render.com) (увійдіть через GitHub).
2. Натисніть **New + → Blueprint** (або **Web Service** → оберіть репозиторій `ZabolotnaAnastasya/skillgap-interview`).
3. Render підхопить `render.yaml` (`skyprep-api`) і попросить заповнити 3 секретні змінні:
   - `GEMINI_API_KEY` = ваш ключ із Кроку 2
   - `SUPABASE_URL` = ваш URL із Кроку 1
   - `SUPABASE_KEY` = ваш ключ із Кроку 1
   *(Змінні `JWT_SECRET`, `CORS_ORIGIN`, `GEMINI_MODEL` заповняться автоматично!)*
4. Натисніть **Apply / Create Web Service** і дочекайтеся статусу **Live**.
5. Перевірте роботу бекенду, відкривши в браузері:
   `https://<ваш-сервіс>.onrender.com/api/health`
   У відповіді має бути `"supabaseConnected": true` та `"geminiConfigured": true` ✅.

---

## Крок 4. З’єднати GitHub Pages із живим бекендом

1. Скопіюйте URL вашого сервера з Render (наприклад, `https://skyprep-api.onrender.com`, без `/` в кінці).
2. У репозиторії GitHub відкрийте:
   **Settings → Secrets and variables → Actions → вкладка Variables → New repository variable**
3. Створіть змінну:
   - **Name**: `VITE_API_URL`
   - **Value**: `https://skyprep-api.onrender.com` *(ваш реальний URL з Render)*
4. Перейдіть у вкладку **Actions → Deploy SkyPrep Frontend to GitHub Pages → Run workflow → Run workflow**.
5. Через ~40 секунд відкрийте `https://zabolotnaanastasya.github.io/skillgap-interview/` — тепер на сайті працюють реєстрація, вхід, збереження в Supabase та реальний Gemini-парсер вакансій!
