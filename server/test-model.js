import assert from 'node:assert/strict';
import {
  computeEffectiveDecayRate,
  evaluateSkillWithForgetting,
  computeFlagMovement,
  calculateVacancyMatchAndRoadmap
} from './services/mathModel.js';
import {
  parseVacancyWithLLM,
  evaluateCandidateAnswer,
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
  verifyToken,
  generateSkillVerificationCode
} from './services/authService.js';
import {
  createMeetSession,
  processMeetTurn,
  generateMeetSummary
} from './services/meetService.js';
import { SEED_SKILLS, SEED_VACANCIES, SEED_QUESTIONS, SEED_USERS } from './db/seedData.js';

console.log('🧪 Запуск модульних тестів математичної моделі та LLM-парсера...');

// Тест 1: Зменшення коефіцієнта забування після повторних сезонних підтверджень (SM-2)
const lambda0 = computeEffectiveDecayRate(0.0045, 0);
const lambda2 = computeEffectiveDecayRate(0.0045, 2);
assert.ok(lambda2 < lambda0, 'Коефіцієнт забування має зменшуватись після сезонних підтверджень');
console.log(`✅ Тест 1 пройдено: lambda(0)=${lambda0.toFixed(5)} > lambda(2)=${lambda2.toFixed(5)}`);

// Тест 2: Рух флажка з підказкою та без підказки
const moveWithoutHint = computeFlagMovement({
  currentMastery: 65,
  scoreRatio: 1.0,
  difficulty: 2,
  questionType: 'theory',
  usedHint: false
});
const moveWithHint = computeFlagMovement({
  currentMastery: 65,
  scoreRatio: 1.0,
  difficulty: 2,
  questionType: 'theory',
  usedHint: true
});
assert.ok(
  moveWithoutHint.deltaMastery > moveWithHint.deltaMastery,
  'Приріст флажка без підказки має бути більшим, ніж із підказкою'
);
console.log(
  `✅ Тест 2 пройдено: рух флажка без підказки (+${moveWithoutHint.deltaMastery}%) > з підказкою (+${moveWithHint.deltaMastery}%)`
);

// Тест 3: Сезонне перепідтвердження через 90 днів
const sampleSkill = {
  id: 'us_test',
  userId: 'u1',
  skillId: 'nodejs_backend',
  masteryScore: 84,
  status: 'verified',
  seasonConfirmations: 1,
  passedTest: true,
  passedTheory: true,
  passedCoding: true,
  lastVerifiedAt: new Date().toISOString(),
  lastPracticedAt: new Date().toISOString()
};
const afterSeason = evaluateSkillWithForgetting(sampleSkill, SEED_SKILLS[0], 95);
assert.equal(
  afterSeason.effectiveStatus,
  'needs_reverification',
  'Через 95 днів скіл має перейти у статус needs_reverification'
);
console.log(
  `✅ Тест 3 пройдено: через 95 днів статус змінився на "${afterSeason.effectiveStatus}", рівень із забуванням: ${afterSeason.effectiveMasteryScore}%`
);

// Тест 4: Розрахунок Match Score та побудова Roadmap
const skillsMap = new Map(SEED_SKILLS.map((s) => [s.id, s]));
const analysis = calculateVacancyMatchAndRoadmap(
  SEED_VACANCIES[0],
  [afterSeason],
  skillsMap,
  SEED_QUESTIONS
);
assert.ok(analysis.roadmapRecommendations.length > 0, 'Мають бути згенеровані рекомендації Roadmap');
console.log(
  `✅ Тест 4 пройдено: Match Score=${analysis.currentMatchScore}%, Projected=${analysis.projectedMatchScore}%`
);

// Тест 5: LLM/Семантичний парсер вакансії з непрямо сформульованими вимогами
const trickyVacancyText = `
Middle AI Engineer
Шукаємо розробника для побудови семантичного пошуку по документах без галюцинацій та оптимізації повільних запитів у реляційних таблицях.
`;
const parsedVac = await parseVacancyWithLLM(trickyVacancyText, SEED_SKILLS, SEED_QUESTIONS);
assert.ok(
  parsedVac.requiredSkills.some((s) => s.skillId === 'rag_vector_db'),
  'Парсер має розпізнати непряму вимогу до RAG та векторних БД'
);
assert.ok(
  parsedVac.requiredSkills.some((s) => s.skillId === 'sql_postgres'),
  'Парсер має розпізнати непряму вимогу до SQL оптимізації'
);
assert.ok(
  parsedVac.interviewDossier && Array.isArray(parsedVac.interviewDossier.possibleProjects) && parsedVac.interviewDossier.possibleProjects.length >= 3,
  'Парсер вакансії має одразу формувати досьє компанії та можливі проєкти команди'
);
console.log(
  `✅ Тест 5 пройдено: Парсер виділив ${parsedVac.requiredSkills.length} скілів, ${parsedVac.matchedQuestionIds.length} питань та ${parsedVac.interviewDossier.possibleProjects.length} можливі проєкти`
);

// Тест 6: Перевірка відкритої відповіді за ключовими концептами
const evalRes = await evaluateCandidateAnswer({
  question: SEED_QUESTIONS[1],
  userAnswer: 'У Node.js один потік Event Loop, тому важкі синхронні обчислення викликають блокування потоку. Для вирішення використовують Worker Threads або чергу задач.',
  usedHint: false
});
assert.ok(evalRes.mentionedConcepts.length >= 2, 'Мають бути розпізнані згадані ключові концепти');
console.log(
  `✅ Тест 6 пройдено: Оцінка відповіді=${evalRes.scoreRatio}, знайдено концепти: ${evalRes.mentionedConcepts.join(', ')}`
);

// Тест 7: Хешування паролів scrypt + підпис/перевірка JWT-токенів
const hashed = hashPassword('MySecurePass123');
assert.ok(hashed.startsWith('scrypt$'), 'Пароль має зберігатися у форматі scrypt$<salt>$<hash>');
assert.equal(verifyPassword('MySecurePass123', hashed), true, 'Правильний пароль має пройти перевірку');
assert.equal(verifyPassword('WrongPass', hashed), false, 'Невірний пароль має бути відхилений');

const jwt = signToken({ userId: 'user_42', email: 'test@skyprep.io' });
const decoded = verifyToken(jwt);
assert.equal(decoded?.userId, 'user_42', 'JWT-токен має коректно декодувати userId');
assert.equal(verifyToken(`${jwt}tampered`), null, 'Підроблений JWT-токен має бути відхилений');
console.log('✅ Тест 7 пройдено: scrypt-хешування та HS256 JWT перевірка працюють коректно');

// Тест 8: Голосовий «Міт із рекрутером» (старт сесії, раунд із follow-up/оцінкою, підсумок)
const meetSess = createMeetSession({
  user: SEED_USERS[0],
  vacancy: SEED_VACANCIES[3],
  language: 'uk',
  skillsCatalog: SEED_SKILLS,
  questions: SEED_QUESTIONS
});
assert.ok(meetSess.plan.length > 0, 'План міту має містити питання під обрану вакансію');
const turn1 = await processMeetTurn({
  session: meetSess,
  transcript: 'Для RAG ми робимо chunking з overlap, будуємо embeddings, шукаємо cosine similarity і додаємо grounded prompting щоб уникнути галюцинацій.',
  usedHint: false
});
assert.ok(turn1.recruiterReply.length > 10, 'Рекрутер має повернути природну репліку для TTS');
assert.ok(turn1.mentionedConcepts.length >= 2, 'Мають бути виділені згадані концепти');
const summary = generateMeetSummary({ session: meetSess });
assert.equal(summary.turnsCount, 1, 'У підсумку має бути враховано 1 відповідь');
assert.equal(summary.questionReviews.length, 1, 'Звіт має містити детальний розбір кожного питання');
assert.ok(
  summary.questionReviews[0].candidateAnswer && summary.questionReviews[0].referenceSolution,
  'Розбір питання має містити відповідь кандидата та зразок сильної відповіді'
);
console.log(
  `✅ Тест 8 пройдено: Міт з рекрутером працює (Точність=${summary.technicalAccuracy}%, Комунікація=${summary.communicationScore}%, звіт по ${summary.questionReviews.length} питанню)`
);

// Тест 9: On-the-spot AI генерація питань під обрану вакансію
const genResult = await generateVacancyQuestionsWithLLM({
  vacancy: SEED_VACANCIES[3],
  userSkills: [],
  skillsCatalog: SEED_SKILLS,
  existingQuestions: SEED_QUESTIONS,
  count: 4
});
assert.equal(genResult.questions.length, 4, 'Генератор має повернути рівно 4 нових питання');
const allowedVacancySkillIds = new Set(SEED_VACANCIES[3].requiredSkills.map((rs) => rs.skillId));
for (const gq of genResult.questions) {
  assert.ok(gq.id.startsWith('q_ai_gen_'), 'Згенероване питання має мати префікс q_ai_gen_');
  assert.ok(allowedVacancySkillIds.has(gq.skillId), 'Скіл питання має відповідати вимогам вакансії');
  assert.ok(gq.title && gq.prompt && gq.hint, 'Питання має містити заголовок, умову та підказку');
  if (gq.type === 'test' || gq.type === 'english_test') {
    assert.ok(Array.isArray(gq.options) && gq.options.length >= 2, 'Тест має містити варіанти відповіді');
  }
}
console.log(
  `✅ Тест 9 пройдено: On-the-spot генерація створила ${genResult.questions.length} унікальних питань (${genResult.engine})`
);

// Тест 10: Велика практична бізнес-таска (Case Study) — генерація з таблицею даних та оцінювання
const caseGen = await generateCaseStudyWithLLM({
  vacancy: SEED_VACANCIES[2], // Data Scientist
  selectedSkillIds: ['ml_algorithms', 'stats_probability', 'sql_postgres'],
  userSkills: [],
  skillsCatalog: SEED_SKILLS
});
assert.ok(caseGen.caseStudy.datasetRows.length >= 3, 'Кейс має містити таблицю з даними (>=3 рядки)');
assert.ok(caseGen.caseStudy.businessQuestions.length >= 2, 'Кейс має містити бізнес-питання');
const caseEval = await evaluateCaseStudySubmission({
  caseStudy: caseGen.caseStudy,
  businessAnswers: [
    'На Mobile виріс Churn, тому варто орієнтуватись на LTV та Retention замість лише конверсії, сегментуючи Mobile vs Web.',
    'На Web p-value 0.41 не статистично значуще, а для ML-моделі варто зробити time-based split проти Data Leakage та обрати PR-AUC.'
  ],
  codeOrQuery: 'SELECT platform, variant, AVG(churned_30d) FROM user_cohorts GROUP BY 1, 2;'
});
assert.ok(caseEval.scoreRatio >= 0.6, 'Розгорнута бізнес-відповідь має отримати scoreRatio >= 0.6');
console.log(
  `✅ Тест 10 пройдено: Бізнес-кейс DS працює (Business=${caseEval.businessScore}%, Tech=${caseEval.technicalScore}%)`
);

// Тест 11: Підготовче досьє співбесіди (можливі проєкти + чесний null/N/A для невідомої компанії)
const dossierRes = await generateInterviewDossierWithLLM({
  vacancy: SEED_VACANCIES[2],
  user: SEED_USERS[0],
  userSkills: [],
  companyName: 'UnknownStealthStartup_XYZ_999',
  previousInterviewNotes: 'Рекрутер сказав що буде акцент на A/B тестах і бізнес-метриках'
});
assert.ok(dossierRes.dossier.possibleProjects.length >= 3, 'Досьє має згенерувати >=3 можливі проєкти компанії');
assert.ok(dossierRes.dossier.trapQuestions.length >= 2, 'Досьє має містити питання-пастки');
assert.ok(dossierRes.dossier.pitchOptions.length >= 3, 'Досьє має містити варіанти самопрезентації');
assert.equal(
  dossierRes.dossier.companyProfile.openSourceInsights,
  null,
  'Для невідомої компанії невідомі факти мають залишатись null (N/A), без галюцинацій'
);
console.log(
  `✅ Тест 11 пройдено: Досьє згенерувало ${dossierRes.dossier.possibleProjects.length} проєкти, невідомі поля чесно = null (N/A)`
);

// Тест 12: Власний (кастомний) скіл у плані співбесіди навіть без базових питань у БД
const customSkill = {
  id: 'custom_dbt_test',
  name: 'dbt & Data Modeling',
  category: 'Data Science',
  description: 'Власна навичка кандидата: dbt',
  approvalThreshold: 75,
  baseDecayRate: 0.0045
};
const customMeet = createMeetSession({
  user: SEED_USERS[0],
  vacancy: SEED_VACANCIES[2],
  language: 'uk',
  skillsCatalog: [...SEED_SKILLS, customSkill],
  questions: SEED_QUESTIONS,
  selectedSkillIds: ['custom_dbt_test', 'sql_postgres']
});
assert.ok(
  customMeet.plan.some((step) => step.skillId === 'custom_dbt_test'),
  'План співбесіди має включати власний доданий скіл кандидата'
);
console.log(
  `✅ Тест 12 пройдено: Співбесіда автоматично включила власний скіл "${customSkill.name}" у план (${customMeet.plan.length} етапи)`
);

// Тест 13: Детермінований криптографічний код верифікації скіла (SKY-XXXX-XXXX)
const code1 = generateSkillVerificationCode({
  userId: 'user_demo_1',
  skillId: 'nodejs_backend',
  lastVerifiedAt: '2026-12-01T10:00:00.000Z'
});
const code2 = generateSkillVerificationCode({
  userId: 'user_demo_1',
  skillId: 'nodejs_backend',
  lastVerifiedAt: '2026-12-01T10:00:00.000Z'
});
const codeOther = generateSkillVerificationCode({
  userId: 'user_demo_1',
  skillId: 'sql_postgres',
  lastVerifiedAt: '2026-12-01T10:00:00.000Z'
});
assert.match(code1, /^SKY-[A-F0-9]{4}-[A-F0-9]{4}$/, 'Код має відповідати формату SKY-XXXX-XXXX');
assert.equal(code1, code2, 'Код має бути детермінованим для однакових даних');
assert.notEqual(code1, codeOther, 'Різні скіли мають отримувати різні коди підтвердження');
console.log(`✅ Тест 13 пройдено: Код верифікації скіла працює (${code1} ≠ ${codeOther})`);

// Тест 14: Автоматична генерація Summary по заповнених полях CV (пет-проєкти, мови, скіли)
const summaryRes = await generateCvSummaryWithLLM({
  user: SEED_USERS[0],
  targetVacancy: SEED_VACANCIES[2],
  cvDraft: {
    headline: 'AI/ML Engineer Intern | Data Science Student',
    includedHardSkills: ['Python', 'Pandas', 'LSTM', 'SQL'],
    petProjects: [
      { enabled: true, title: 'Trajectory Reconstruction Demo', techStack: 'Python, Kalman Filter, LSTM', description: 'IMU modeling' }
    ],
    languages: [
      { enabled: true, name: 'Ukrainian', level: 'Native' },
      { enabled: true, name: 'English', level: 'Upper-Intermediate (B2)' }
    ]
  },
  verifiedSkills: []
});
assert.ok(summaryRes.summary.includes('Python'), 'Згенероване Summary має враховувати вказані скіли');
assert.ok(summaryRes.summary.includes('Trajectory Reconstruction Demo'), 'Summary має враховувати пет-проєкти');
console.log(`✅ Тест 14 пройдено: Автогенерація Summary по полях CV працює (${summaryRes.engine})`);

// Тест 15: Повна адаптація CV під конкретну збережену приватну вакансію (підбір скілів та пет-проєктів)
const privateVacancy = {
  id: 'vac_custom_private_1',
  userId: 'user_demo_1',
  isCustom: true,
  title: 'Junior Data Scientist (Churn & A/B)',
  company: 'Sweet Analytics',
  track: 'Data Scientist',
  seniority: 'Junior',
  description: 'Looking for Data Scientist skilled in Python, Pandas, SQL, A/B testing and ML.',
  requiredSkills: [
    { skillId: 'python_data', name: 'Python & Pandas' },
    { skillId: 'stats_probability', name: 'Statistics & A/B' },
    { skillId: 'sql_postgres', name: 'SQL' }
  ]
};
const tailoredCv = await tailorCvForVacancyWithLLM({
  user: SEED_USERS[0],
  targetVacancy: privateVacancy,
  cvDraft: {
    headline: 'Software Student',
    includedHardSkills: ['Python', 'SQL', 'React', 'CSS'],
    petProjects: [
      { id: 'pet_ml', title: 'Churn Predictor', techStack: 'Python, Pandas, SQL', description: 'ML churn model' },
      { id: 'pet_css', title: 'CSS Parallax Site', techStack: 'HTML, CSS', description: 'Static landing' }
    ]
  },
  verifiedSkills: []
});
assert.ok(tailoredCv.selectedPetProjectIds.includes('pet_ml'), 'Адаптація має вибрати релевантний DS пет-проєкт');
assert.ok(tailoredCv.summary.length > 30, 'Має бути згенероване Summary під конкретну вакансію');
console.log(
  `✅ Тест 15 пройдено: Адаптація CV під приватну вакансію обрала ${tailoredCv.selectedPetProjectIds.length} релевантний проєкт (${tailoredCv.engine})`
);

// Тест 16: Накопичені факти вакансії (companyProfile + userNotes) автоматично враховуються при генерації CV
const vacWithFacts = {
  ...privateVacancy,
  userNotes: 'Рекрутер наголосив що команді критично важливий досвід із dbt та Snowflake.',
  interviewDossier: {
    companyProfile: {
      companyOverview: 'Product analytics platform for e-commerce'
    }
  }
};
const tailoredWithFacts = await tailorCvForVacancyWithLLM({
  user: SEED_USERS[0],
  targetVacancy: vacWithFacts,
  cvDraft: {
    headline: 'Data Student',
    includedHardSkills: ['Python', 'SQL', 'dbt', 'Snowflake', 'CSS'],
    petProjects: [
      { id: 'pet_dbt', title: 'E-commerce dbt Warehouse', techStack: 'dbt, Snowflake, SQL', description: 'Data modeling' }
    ]
  },
  verifiedSkills: []
});
assert.ok(
  tailoredWithFacts.selectedHardSkills.includes('dbt') && tailoredWithFacts.selectedHardSkills.includes('Snowflake'),
  'Адаптація CV має враховувати дописані користувачем факти вакансії (dbt, Snowflake)'
);
console.log(
  `✅ Тест 16 пройдено: Адаптація CV врахувала дописані факти вакансії (${tailoredWithFacts.selectedHardSkills.join(', ')})`
);

// Тест 17: Реальний Ctrl+A копіпаст вакансії з DOU (шум опитування + компанія NDA Recruitment + Financial analyst + футер зі схожими вакансіями)
const rawDouPaste = `76%
Зарплатне опитування DOU10 571 із 14 000 анкетЗаповнити анкету
×
 Форум Стрічка Зарплати Робота Календар Спільноти 
пошук
Вакансії Перша робота Тренди Компанії Рейтинг Топ-50 Відгуки Додати компанію

NDA Recruitment Всі вакансії компанії
No Doubts Ahead is a next-generation recruiting agency that combines technological efficiency with fast, precise talent delivery.
Всі вакансії / Analyst / Київ
17 грудня 2026 deftech бронювання
Financial analyst
Київ
Шукаємо фахівця з бюджетування та фінансової аналітики.
Розробка, автоматизація та супровід фінансових дашбордів і звітів у Power BI, Excel або інших BI-системах.
Навички проведення факторного аналізу фінансових відхилень.
Знання управлінського обліку та принципів формування собівартості.
Відгукнутися на вакансію Правила відгуків
Гарячі Analyst вакансії
Senior BI Engineer with Fabric experience в Intellias, віддалено
Схожі вакансії
Business Analyst Senior в Uklon, Київ, віддалено
авто
світла
темна
Українська  English
© 2005—2026 DOU.ua`;

const parsedDou = await parseVacancyWithLLM(rawDouPaste, SEED_SKILLS, SEED_QUESTIONS);
assert.equal(parsedDou.title, 'Financial analyst', 'Парсер має вирізати шум DOU і знайти точний title');
assert.equal(parsedDou.company, 'NDA Recruitment', 'Парсер має витягнути реальну назву компанії NDA Recruitment');
assert.notEqual(parsedDou.seniority, 'Senior', 'Парсер НЕ має чіпляти Senior зі «Схожих вакансій» у футері');
assert.equal(parsedDou.englishLevel, 'Не вказано', 'Парсер НЕ має чіпляти English із перемикача мов DOU');
assert.ok(
  parsedDou.requiredSkills.some((s) => /power\s*bi/i.test(s.name)),
  'Парсер має витягнути новий скіл Power BI, якого немає в 13 базових'
);
assert.ok(
  parsedDou.requiredSkills.some((s) => /excel/i.test(s.name)),
  'Парсер має витягнути новий скіл Excel'
);
assert.ok(
  parsedDou.interviewDossier?.companyProfile?.companyOverview?.includes('No Doubts Ahead'),
  'Парсер має одразу підтягнути опис компанії з тексту в companyOverview'
);
console.log(
  `✅ Тест 17 пройдено: Реальний DOU Ctrl+A розпарсено чисто (Title="${parsedDou.title}", Company="${parsedDou.company}", NewSkills=${parsedDou.requiredSkills.map((s) => s.name).join(', ')})`
);

console.log('🎉 Усі тести системи успішно пройдено!');
