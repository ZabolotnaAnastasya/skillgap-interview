/**
 * Скрипт ручної перевірки підключення та наповнення таблиць Supabase:
 * Запуск: npm run db:seed
 */
import { seedSupabaseDatabase, supabaseClient } from './adapter.js';

async function main() {
  if (!supabaseClient) {
    console.error(
      '❌ SUPABASE_URL або SUPABASE_KEY не заповнені у файлі .env.\n' +
        'Заповніть їх, виконайте SQL із server/db/supabase_schema.sql у Supabase SQL Editor і запустіть npm run db:seed ще раз.'
    );
    process.exit(1);
  }

  console.log('🌱 Підключаємося до Supabase та наповнюємо таблиці початковими даними...');
  const seeded = await seedSupabaseDatabase();
  console.log(
    `✅ Готово! Записано: ${seeded.skills.length} скілів, ${seeded.questions.length} питань, ${seeded.vacancies.length} вакансій, ${seeded.users.length} демо-користувач.`
  );
}

main().catch((err) => {
  console.error('❌ Помилка сидінгу Supabase:', err.message);
  process.exit(1);
});
