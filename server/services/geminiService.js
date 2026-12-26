/**
 * Сервіс інтеграції з Google Gemini API + інтелектуальний семантичний аналізатор
 * Забезпечує:
 * 1) Парсинг тексту вакансії у строгий JSON (включно з непрямими/хитро сформульованими вимогами)
 * 2) Перевірку відкритих теоретичних відповідей та коду з виділенням ключових концептів (✅ / ❌)
 * 3) Витягнення скілів із тексту резюме/біо для швидкого заповнення профілю
 * 4) Генерацію рекомендацій для CV та базового резюме кандидата
 */

import { GoogleGenerativeAI } from '@google/generative-ai';
import { config } from '../config/env.js';

function getGeminiModel() {
  if (!config.geminiApiKey) {
    return null;
  }
  try {
    const genAI = new GoogleGenerativeAI(config.geminiApiKey);
    return genAI.getGenerativeModel({
      model: config.geminiModel,
      generationConfig: { responseMimeType: 'application/json' }
    });
  } catch {
    return null;
  }
}

// Словник явних та непрямих («хитро сформульованих») індикаторів для семантичного розпізнавання скілів
const SEMANTIC_SKILL_RULES = [
  {
    skillId: 'nodejs_backend',
    explicitKeywords: ['node.js', 'nodejs', 'express', 'nestjs', 'event loop', 'worker_threads', 'streams'],
    implicitPatterns: [
      { regex: /асинхронн|неблокуюч|високонавантажен.*сервер|rate\s*limit|черг.*запит|real-?time\s*backend/i, reason: 'Розпізнано з вимоги побудови асинхронного/неблокуючого серверного бекенду' }
    ]
  },
  {
    skillId: 'sql_postgres',
    explicitKeywords: ['sql', 'postgresql', 'postgres', 'реляційн', 'індекс', 'acid', 'транзакц'],
    implicitPatterns: [
      { regex: /оптимізаці.*запит|складн.*вибірк|цілісн.*даних|збережен.*фінансов|повільн.*запит|n\+1/i, reason: 'Непряма вказівка на оптимізацію реляційних вибірок, індексів та транзакцій БД' }
    ]
  },
  {
    skillId: 'rest_microservices',
    explicitKeywords: ['rest', 'api', 'мікросервіс', 'microservices', 'redis', 'кешуван', 'jwt', 'oauth', 'docker'],
    implicitPatterns: [
      { regex: /розподілен.*систем|міжсервісн|ідемпотент|стійк.*до.*збоїв|інтеграці.*зовнішніх|шлюз/i, reason: 'Виявлено архітектурні вимоги до розподілених API та кешування' }
    ]
  },
  {
    skillId: 'react_frontend',
    explicitKeywords: ['react', 'redux', 'hooks', 'spa', 'usememo', 'usecallback', 'jsx', 'next.js'],
    implicitPatterns: [
      { regex: /інтерактивн.*інтерфейс|клієнтськ.*частин|компонентн.*підхід|односторінков|динамічн.*дашборд/i, reason: 'Непряма вимога до побудови компонентного SPA-інтерфейсу' }
    ]
  },
  {
    skillId: 'typescript_js',
    explicitKeywords: ['typescript', 'javascript', 'es6', 'closures', 'promises', 'async/await', 'generics'],
    implicitPatterns: [
      { regex: /сувор.*типізац|безпечн.*код.*клієнт|асинхронн.*логік.*браузер/i, reason: 'Мається на увазі глибоке знання JS/TypeScript та типізації' }
    ]
  },
  {
    skillId: 'css_layout',
    explicitKeywords: ['css', 'flexbox', 'grid', 'адаптивн', 'верстк', 'анімац', 'паралакс', 'responsive'],
    implicitPatterns: [
      { regex: /кросбраузерн|мобільн.*екран|піксель-перфект|плавн.*переход|сучасн.*ui/i, reason: 'Вимога до сучасної адаптивної верстки (Flexbox / CSS Grid)' }
    ]
  },
  {
    skillId: 'python_data',
    explicitKeywords: ['python', 'pandas', 'numpy', 'scipy', 'dataframe', 'etl', 'часові ряди'],
    implicitPatterns: [
      { regex: /очищен.*сирих.*даних|обробк.*табличн|векторн.*обчислен|агрегаці.*великих.*масив/i, reason: 'Непряма вказівка на пайплайни обробки даних у Python / Pandas' }
    ]
  },
  {
    skillId: 'ml_algorithms',
    explicitKeywords: ['machine learning', 'ml', ' класифікац', 'регресі', 'xgboost', 'lightgbm', 'scikit-learn', 'overfitting', 'roc-auc', 'f1'],
    implicitPatterns: [
      { regex: /прогнозуван.*відтоку|виявлен.*шахрайств|незбалансован|скоринг|передбачен.*поведінк|ансамбл/i, reason: 'Прихована вимога до побудови та валідації моделей класифікації/скорингу' }
    ]
  },
  {
    skillId: 'stats_probability',
    explicitKeywords: ['статистик', 'a/b', 'гіпотез', 'p-value', 'баєс', 'ймовірн', 'дисперсі', 'довірч'],
    implicitPatterns: [
      { regex: /експеримент|оцінк.*ефекту.*релізу|значущ.*різниц|математичн.*обґрунтуван/i, reason: 'Мається на увазі статистична перевірка гіпотез та A/B-тестування' }
    ]
  },
  {
    skillId: 'llm_prompt_eng',
    explicitKeywords: ['llm', 'gemini', 'openai', 'gpt', 'prompt', 'json schema', 'structured output', 'function calling', 'langchain', 'агент'],
    implicitPatterns: [
      { regex: /генеративн.*модел|інтелектуальн.*асистент|автоматичн.*екстракц.*з.*тексту|керован.*генерац/i, reason: 'Непряма вимога до LLM-інжинірингу та структурованої генерації' }
    ]
  },
  {
    skillId: 'rag_vector_db',
    explicitKeywords: ['rag', 'vector', 'векторн', 'embeddings', 'ембеддинг', 'pinecone', 'pgvector', 'faiss', 'qdrant', 'chunking', 'cosine'],
    implicitPatterns: [
      { regex: /пошук.*по.*базі.*знань|відповіді.*за.*документами|семантичн.*пошук|без.*галюцинац|корпоративн.*вікі/i, reason: 'Прихована вимога до архітектури RAG та векторних баз даних' }
    ]
  },
  {
    skillId: 'deep_learning_nlp',
    explicitKeywords: ['deep learning', 'pytorch', 'transformer', 'attention', 'bert', 'lora', 'fine-tuning', 'нейронн', 'nlp'],
    implicitPatterns: [
      { regex: /донавчання.*модел|адаптаці.*ваг|розуміння.*природної.*мови|семантичн.*аналіз.*текст/i, reason: 'Непряма вказівка на роботу з трансформерами та методами Deep Learning / NLP' }
    ]
  },
  {
    skillId: 'it_english',
    explicitKeywords: ['english', 'англійськ', 'b1', 'b2', 'c1', 'upper-intermediate', 'intermediate'],
    implicitPatterns: [
      { regex: /іноземн.*замовник|міжнародн.*команд|комунікаці.*з.*клієнтом.*зі.*сша|захист.*рішень.*перед.*стейкхолдерами/i, reason: 'Непряма вимога до впевненої технічної англійської (IT English)' }
    ]
  }
];

/**
 * Хелпер збирання всіх накопичених фактів вакансії (профіль компанії, проєкти, нотатки рекрутера / Read AI)
 */
export function buildVacancyFactsText(vacancy, extraNotes = '') {
  if (!vacancy && !extraNotes) return '';
  const dossier = vacancy?.interviewDossier || {};
  const cp = dossier.companyProfile || {};
  const notes = String(extraNotes || vacancy?.userNotes || dossier.userNotes || '').trim();
  const projects = Array.isArray(dossier.possibleProjects) ? dossier.possibleProjects : [];

  return [
    cp.companyOverview ? `Про компанію: ${cp.companyOverview}` : '',
    cp.typicalInterviewFormat ? `Формат співбесід: ${cp.typicalInterviewFormat}` : '',
    cp.interviewerSpecialization ? `Спеціалізація інтерв'юера: ${cp.interviewerSpecialization}` : '',
    cp.openSourceInsights ? `Інсайти з відкритих джерел: ${cp.openSourceInsights}` : '',
    projects.length > 0
      ? `Можливі проєкти команди: ${projects.map((p) => `${p.title} (${p.businessGoal})`).join('; ')}`
      : '',
    notes ? `Факти та нотатки від кандидата / рекрутера / Read AI: ${notes}` : ''
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * 1. Парсинг вакансії у строгий JSON (Gemini API + семантичне розпізнавання непрямих вимог)
 * Одразу формує також досьє компанії (з чесним null/N/A, якщо невідомо) та можливі проєкти команди!
 */
export async function parseVacancyWithLLM(rawText, availableSkills, availableQuestions, userContext = null) {
  const model = getGeminiModel();

  if (model) {
    try {
      const skillCatalogText = availableSkills
        .map((s) => `- ${s.id}: ${s.name} (${s.category}) — ${s.description}`)
        .join('\n');

      const prompt = `Ти — експертний технічний рекрутер та AI-парсер ІТ-вакансій.
Проаналізуй текст вакансії (уважно шукай як прямі згадки технологій, так і непрямо чи хитро сформульовані інженерні вимоги!).
Зістав вимоги зі списком доступних скілів у нашій БД:
${skillCatalogText}

Поверни СТРОГО валідний JSON об'єкт без markdown-обгорток за такою схемою:
{
  "title": "Назва позиції",
  "company": "Назва компанії (або 'Custom Tech Company')",
  "track": "Один із: 'Backend Developer' | 'Fullstack Developer' | 'Data Scientist' | 'AI Engineer'",
  "seniority": "Junior | Middle | Senior",
  "englishLevel": "B1 | B2 | C1",
  "summary": "Короткий зміст вакансії (1-2 речення українською)",
  "requiredSkills": [
    {
      "skillId": "id зі списку доступних скілів",
      "targetScore": 78,
      "weight": 0.95,
      "implicitReason": "Пояснення, як саме вимога була знайдена в тексті (особливо якщо вона сформульована непрямо)"
    }
  ]
}

Текст вакансії:
"""
${rawText}
"""`;

      const result = await model.generateContent(prompt);
      const parsed = JSON.parse(result.response.text());
      if (parsed && Array.isArray(parsed.requiredSkills) && parsed.requiredSkills.length > 0) {
        const enriched = enrichParsedVacancy(parsed, rawText, availableSkills, availableQuestions, 'gemini-llm');
        const dossierOut = await generateInterviewDossierWithLLM({
          vacancy: enriched,
          user: userContext?.user || { targetRole: enriched.track, seniority: enriched.seniority },
          userSkills: userContext?.userSkills || [],
          skillsCatalog: availableSkills,
          companyName: enriched.company,
          previousInterviewNotes: ''
        });
        enriched.interviewDossier = {
          ...dossierOut.dossier,
          engine: dossierOut.engine,
          userNotes: ''
        };
        enriched.userNotes = '';
        return enriched;
      }
    } catch (err) {
      console.warn('Gemini vacancy parse fallback triggered:', err.message);
    }
  }

  // Інтелектуальний локальний семантичний парсер (працює миттєво навіть без API-ключа)
  const textLower = String(rawText || '').toLowerCase();
  const detectedSkills = [];

  for (const rule of SEMANTIC_SKILL_RULES) {
    const skillObj = availableSkills.find((s) => s.id === rule.skillId);
    if (!skillObj) continue;

    const matchedExplicit = rule.explicitKeywords.filter((kw) => textLower.includes(kw));
    const matchedImplicit = rule.implicitPatterns.find((p) => p.regex.test(rawText));

    if (matchedExplicit.length > 0 || matchedImplicit) {
      const isCore = matchedExplicit.length >= 2 || Boolean(matchedImplicit);
      detectedSkills.push({
        skillId: skillObj.id,
        name: skillObj.name,
        targetScore: isCore ? 80 : 75,
        weight: isCore ? 1.0 : 0.8,
        implicitReason: matchedImplicit
          ? `🧠 LLM-інференс: ${matchedImplicit.reason}`
          : `Знайдено ключові маркери: ${matchedExplicit.slice(0, 3).join(', ')}`
      });
    }
  }

  // Завжди включаємо IT English, якщо його ще не додано
  if (!detectedSkills.some((s) => s.skillId === 'it_english')) {
    const engSkill = availableSkills.find((s) => s.id === 'it_english');
    if (engSkill) {
      detectedSkills.push({
        skillId: 'it_english',
        name: engSkill.name,
        targetScore: 75,
        weight: 0.7,
        implicitReason: 'Стандартна вимога технічної комунікації на ІТ-співбесідах'
      });
    }
  }

  // Визначення треку за домінуючою категорією скілів
  let track = 'Fullstack Developer';
  if (/rag|llm|ai\s*engineer|prompt|ембеддинг|трансформер|нейрон|агент/i.test(rawText)) {
    track = 'AI Engineer';
  } else if (/data\s*scien|ml|machine\s*learning|pandas|статист|a\/b|прогнозуван|скоринг/i.test(rawText)) {
    track = 'Data Scientist';
  } else if (/backend|бекенд|мікросервіс|highload|node\.js|postgres/i.test(rawText) && !/react|frontend|верстк/i.test(rawText)) {
    track = 'Backend Developer';
  }

  // Якщо текст дуже короткий і жоден специфічний скіл не спрацював — підтягуємо базові скіли треку
  if (detectedSkills.length <= 1) {
    const fallbackIds =
      track === 'AI Engineer'
        ? ['rag_vector_db', 'llm_prompt_eng', 'python_data', 'it_english']
        : track === 'Data Scientist'
        ? ['ml_algorithms', 'python_data', 'stats_probability', 'it_english']
        : track === 'Backend Developer'
        ? ['nodejs_backend', 'sql_postgres', 'rest_microservices', 'it_english']
        : ['react_frontend', 'typescript_js', 'nodejs_backend', 'it_english'];

    for (const fid of fallbackIds) {
      if (!detectedSkills.some((s) => s.skillId === fid)) {
        const sk = availableSkills.find((x) => x.id === fid);
        if (sk) {
          detectedSkills.push({
            skillId: sk.id,
            name: sk.name,
            targetScore: 75,
            weight: 0.85,
            implicitReason: `Базова компетенція напрямку ${track}`
          });
        }
      }
    }
  }

  const seniority = /senior|сеньйор|lead|5\+\s*рок|4\+\s*years/i.test(rawText)
    ? 'Senior'
    : /middle|мідл|2\+\s*рок|2\+\s*years/i.test(rawText)
    ? 'Middle'
    : 'Junior / Middle';

  const englishLevel = /c1|advanced|fluent/i.test(rawText)
    ? 'C1'
    : /b2|upper/i.test(rawText)
    ? 'B2'
    : 'B1/B2';

  const firstLine = rawText
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.length > 4 && l.length < 90);

  const fallbackParsed = {
    title: firstLine || `${seniority} ${track}`,
    company: 'Розпізнана Вакансія (LLM JSON Parser)',
    track,
    seniority,
    englishLevel,
    summary: rawText.slice(0, 260).trim(),
    requiredSkills: detectedSkills
  };

  const fallbackVacancy = enrichParsedVacancy(
    fallbackParsed,
    rawText,
    availableSkills,
    availableQuestions,
    'hybrid-semantic-llm'
  );
  const fallbackDossierOut = await generateInterviewDossierWithLLM({
    vacancy: fallbackVacancy,
    user: userContext?.user || { targetRole: fallbackVacancy.track, seniority: fallbackVacancy.seniority },
    userSkills: userContext?.userSkills || [],
    skillsCatalog: availableSkills,
    companyName: fallbackVacancy.company,
    previousInterviewNotes: ''
  });
  fallbackVacancy.interviewDossier = {
    ...fallbackDossierOut.dossier,
    engine: fallbackDossierOut.engine,
    userNotes: ''
  };
  fallbackVacancy.userNotes = '';
  return fallbackVacancy;
}

function enrichParsedVacancy(parsed, rawText, availableSkills, availableQuestions, parserEngine) {
  const validSkillsMap = new Map(availableSkills.map((s) => [s.id, s]));
  const normalizedSkills = [];

  for (const item of parsed.requiredSkills || []) {
    const meta = validSkillsMap.get(item.skillId);
    if (!meta) continue;
    normalizedSkills.push({
      skillId: meta.id,
      name: meta.name,
      targetScore: Math.max(70, Math.min(95, Number(item.targetScore) || 78)),
      weight: Number(item.weight || 0.9),
      implicitReason: item.implicitReason || 'Виділено парсером із контексту вакансії'
    });
  }

  const skillIdsSet = new Set(normalizedSkills.map((s) => s.skillId));
  const matchedQuestionIds = availableQuestions
    .filter((q) => skillIdsSet.has(q.skillId))
    .map((q) => q.id);

  const cleanSummary = String(parsed.summary || '').trim();
  const fullContextDesc =
    cleanSummary && cleanSummary.length >= 120
      ? cleanSummary
      : String(rawText || '').trim().slice(0, 1800);

  return {
    id: `vac_custom_${Date.now()}`,
    title: parsed.title || 'Цільова ІТ-вакансія',
    company: parsed.company || 'IT Company',
    track: parsed.track || 'Fullstack Developer',
    seniority: parsed.seniority || 'Junior / Middle',
    englishLevel: parsed.englishLevel || 'B2',
    description: fullContextDesc,
    isCustom: true,
    parserEngine,
    requiredSkills: normalizedSkills,
    matchedQuestionIds
  };
}

/**
 * 2. Перевірка відкритої теоретичної відповіді або коду кандидата
 */
export async function evaluateCandidateAnswer({ question, userAnswer, usedHint }) {
  const cleanAnswer = String(userAnswer || '').trim();
  const expectedConcepts = question.expectedConcepts || [];

  if (!cleanAnswer) {
    return {
      scoreRatio: 0,
      mentionedConcepts: [],
      missedConcepts: expectedConcepts,
      feedback: 'Відповідь порожня. Спробуйте пояснити основну ідею або скористайтеся підказкою 💡.'
    };
  }

  const model = getGeminiModel();

  if (model) {
    try {
      const prompt = `Ти — доброзичливий, але об'єктивний технічний інтерв'юер.
Оціни відповідь кандидата на питання співбесіди.
Питання (${question.type}): "${question.title}" — ${question.prompt}
Очікувані ключові концепти: ${JSON.stringify(expectedConcepts)}
Еталонне рішення: ${question.referenceSolution || ''}
Відповідь кандидата:
"""
${cleanAnswer}
"""

Поверни СТРОГО JSON за схемою:
{
  "scoreRatio": 0.85,
  "mentionedConcepts": ["концепти зі списку очікуваних, які кандидат розкрив (навіть своїми словами)"],
  "missedConcepts": ["концепти зі списку очікуваних, які кандидат упустив"],
  "feedback": "Короткий конструктивний розбір відповіді українською мовою (2-3 речення)"
}`;

      const result = await model.generateContent(prompt);
      const parsed = JSON.parse(result.response.text());
      if (typeof parsed.scoreRatio === 'number') {
        return {
          scoreRatio: Math.max(0, Math.min(1, parsed.scoreRatio)),
          mentionedConcepts: parsed.mentionedConcepts || [],
          missedConcepts: parsed.missedConcepts || [],
          feedback: parsed.feedback
        };
      }
    } catch (err) {
      console.warn('Gemini evaluation fallback:', err.message);
    }
  }

  // Алгоритмічна перевірка за ключовими концептами та синонімами
  const answerLower = cleanAnswer.toLowerCase();
  const mentionedConcepts = [];
  const missedConcepts = [];

  const CONCEPT_SYNONYMS = {
    'event loop': ['event loop', 'евент луп', 'цикл подій', 'однопоток'],
    'блокування потоку': ['блокуван', 'block', 'зависан', 'синхронн'],
    'worker threads': ['worker', 'воркер', 'поток', 'thread'],
    'cluster / child process': ['cluster', 'кластер', 'child_process', 'процес'],
    'асинхронна черга': ['черга', 'queue', 'bull', 'rabbit', 'фонов'],
    'map / кеш за ключем': ['map', 'get(', 'set(', 'об\'єкт', '{}'],
    'фільтрація часового вікна': ['filter', 'windowms', 'now -', 'час'],
    'перевірка ліміту': ['length', '>=', 'limit', '<'],
    'повернення boolean': ['return true', 'return false'],
    atomicity: ['атомарн', 'atomicity', 'все або нічого'],
    isolation: ['ізоляц', 'isolation', 'паралельн'],
    durability: ['довговічн', 'durability', 'збережен', 'коміт'],
    'join / eager loading': ['join', 'in (', 'eager', 'об\'єднан'],
    'n+1 query problem': ['n+1', 'цикл', 'багато запитів'],
    'higher-order middleware': ['return (req, res, next)', 'return function'],
    '401 unauthorized': ['401'],
    '403 forbidden': ['403'],
    'next()': ['next()'],
    reconciliation: ['reconciliation', 'узгоджен', 'порівнян', 'віртуальний'],
    'virtual dom diffing': ['virtual dom', 'diff', 'дерев'],
    'унікальний key': ['key', 'id', 'унікальн'],
    'зміщення індексів масиву': ['індекс', 'index', 'зміщ', 'порядок'],
    'некоректний стан інпутів': ['state', 'стан', 'перемальов', 'рендер'],
    'closure (замикання)': ['timerid', 'let ', 'return function', 'return (...'],
    cleartimeout: ['cleartimeout'],
    settimeout: ['settimeout'],
    'передача аргументів (...args)': ['args', 'apply'],
    'data leakage': ['leakage', 'витік', 'тестов', 'train'],
    'train/test split': ['train', 'test', 'split', 'вибірк'],
    'l1 lasso (відбір ознак / розрідженість)': ['l1', 'lasso', 'зануля', 'модул', 'відбір'],
    'l2 ridge (штраф за квадрат ваг)': ['l2', 'ridge', 'квадрат'],
    overfitting: ['перенавчан', 'overfit'],
    precision: ['precision', 'tp + fp', 'точн'],
    recall: ['recall', 'tp + fn', 'повнот'],
    'harmonic mean (f1)': ['2 *', 'precision * recall', 'f1'],
    'захист від ділення на нуль': ['=== 0', '> 0', 'if ('],
    'chunking & overlap': ['chunk', 'чанк', 'фрагмент', 'overlap', 'розбитт'],
    embeddings: ['embedding', 'ембеддинг', 'вектор'],
    'vector similarity (cosine)': ['cosine', 'косинус', 'подібн', 'top-k', 'пошук'],
    reranker: ['rerank', 'реранк', 'ранжуван'],
    'grounded prompting / citations': ['промпт', 'контекст', 'джерел', 'цитуван', 'галюцинац'],
    temperature: ['temperature', 'температур'],
    'dot product (скалярний добуток)': ['dot', '* vecb', '+=', 'reduce'],
    'l2 norm (евклідова норма)': ['sqrt', 'norm'],
    'ділення на добуток норм': ['/', 'math.sqrt']
  };

  for (const concept of expectedConcepts) {
    const key = concept.toLowerCase();
    const synonyms = CONCEPT_SYNONYMS[key] || key.split(/[\s/(),]+/).filter((w) => w.length > 2);
    const hit = synonyms.some((syn) => answerLower.includes(syn.toLowerCase()));
    if (hit) {
      mentionedConcepts.push(concept);
    } else {
      missedConcepts.push(concept);
    }
  }

  const conceptCoverage =
    expectedConcepts.length > 0 ? mentionedConcepts.length / expectedConcepts.length : 0.7;
  const lengthBonus = cleanAnswer.length >= 90 ? 0.15 : cleanAnswer.length >= 45 ? 0.08 : 0;
  const rawScore = Math.min(1, Number((conceptCoverage * 0.88 + lengthBonus).toFixed(2)));

  let feedback = '';
  if (rawScore >= 0.8) {
    feedback = `Чудова та ґрунтовна відповідь! Ви розкрили ключові аспекти теми (${mentionedConcepts.join(', ')}).`;
  } else if (rawScore >= 0.55) {
    feedback = `Хороша базова відповідь, флажок скіла рухається вперед. Проте на реальній співбесіді варто також згадати: ${missedConcepts.join(', ')}.`;
  } else {
    feedback = `Відповідь занадто поверхнева або не покриває ключові механізми. Рекомендуємо повторити концепти: ${missedConcepts.join(', ')}.`;
  }

  if (usedHint) {
    feedback += ' (Враховано використання підказки 💡 — приріст флажка скориговано).';
  }

  return {
    scoreRatio: rawScore,
    mentionedConcepts,
    missedConcepts,
    feedback
  };
}

/**
 * 3. Швидке витягнення скілів із тексту біо/резюме користувача для заповнення профілю
 */
export function extractSkillsFromBio(bioText, availableSkills) {
  const text = String(bioText || '');
  const foundSkillIds = new Set();

  for (const rule of SEMANTIC_SKILL_RULES) {
    const hasKeyword = rule.explicitKeywords.some((kw) => text.toLowerCase().includes(kw));
    const hasPattern = rule.implicitPatterns.some((p) => p.regex.test(text));
    if (hasKeyword || hasPattern) {
      foundSkillIds.add(rule.skillId);
    }
  }

  return availableSkills.filter((s) => foundSkillIds.has(s.id));
}

/**
 * 4. Генерація рекомендацій для написання CV та базової версії резюме на основі профілю
 */
export function generateCandidateCV({ user, evaluatedSkills, targetVacancy, matchAnalysis }) {
  const verifiedSkills = evaluatedSkills.filter((s) => s.effectiveStatus === 'verified');
  const needsReverifySkills = evaluatedSkills.filter((s) => s.effectiveStatus === 'needs_reverification');
  const claimedSkills = evaluatedSkills.filter((s) => s.effectiveStatus === 'claimed');

  const recommendations = [];

  if (verifiedSkills.length > 0) {
    recommendations.push({
      type: 'strength',
      title: 'Винесіть верифіковані скіли у верхній блок Summary та Core Tech Stack',
      detail: `У вас є ${verifiedSkills.length} офіційно підтверджених на симуляції співбесіди компетенцій (${verifiedSkills.map((s) => `${s.skillName} — ${s.effectiveMasteryScore}%`).join(', ')}). Додайте їх у перші 3 рядки CV для проходження ATS-скринінгу.`
    });
  }

  if (needsReverifySkills.length > 0) {
    recommendations.push({
      type: 'warning',
      title: 'Оновіть сезонно застарілі навички перед відправкою резюме',
      detail: `Навички (${needsReverifySkills.map((s) => s.skillName).join(', ')}) потребують сезонного підтвердження. Пройдіть короткий експрес-тест, щоб впевнено захистити їх на тех. інтерв’ю.`
    });
  }

  if (targetVacancy && matchAnalysis) {
    const missingHighWeight = matchAnalysis.roadmapRecommendations.slice(0, 2);
    if (missingHighWeight.length > 0) {
      recommendations.push({
        type: 'ats_keyword',
        title: `Адаптація CV під вакансію «${targetVacancy.title}» (Поточний Match: ${matchAnalysis.currentMatchScore}%)`,
        detail: `Рекрутер та ATS шукатимуть у вашому резюме практичні кейси з: ${missingHighWeight.map((m) => m.skillName).join(' та ')}. Після закриття цих тем ваш Match Score зросте до ${matchAnalysis.projectedMatchScore}%.`
      });
    }
  }

  recommendations.push({
    type: 'structure',
    title: 'Одноколонкове CV, тайтл під іменем та активний GitHub',
    detail:
      'Використовуйте одноколонкову структуру без перевантаження: додайте під ім’ям точний тайтл (напр., «AI/ML Engineer Intern | Data Science Student»), активне посилання на GitHub (pet-проєкти, ноутбуки) та замініть «Personal Statements» на короткий «Summary».'
  });

  recommendations.push({
    type: 'structure',
    title: 'Action-oriented досвід, охайні Hard/Soft Skills та сертифікати',
    detail:
      'У Hard Skills дотримуйтесь єдиного регістру (з великої літери) і прибирайте загальні фрази на кшталт «Strong foundation in math». Soft Skills подавайте у форматі «Компетенція — її практичне підтвердження», публікації скоротіть до ключових із посиланням, а сертифікати профільних курсів обов’язково винесіть у блок Education & Certifications.'
  });

  const roleTitle = targetVacancy ? targetVacancy.title : `${user.seniority} ${user.targetRole}`;

  // Ключові слова обраної вакансії для автоматичного жирного виділення в CV
  const vacancyKeywords = [
    ...(targetVacancy?.requiredSkills || []).map((rs) => rs.name),
    ...(targetVacancy?.requiredSkills || [])
      .map((rs) => rs.name.split(/[&,(]/)[0].trim())
      .filter((w) => w.length >= 2),
    targetVacancy?.track,
    'Python',
    'SQL',
    'PostgreSQL',
    'Node.js',
    'React',
    'TypeScript',
    'Machine Learning',
    'RAG',
    'LLM',
    'Pandas',
    'A/B',
    'REST API',
    'Docker'
  ].filter(Boolean);

  const uniqueKeywords = [...new Set(vacancyKeywords)];

  const generatedCv = {
    fullName: user.name,
    email: user.email,
    targetHeadline: roleTitle,
    englishLevel: user.englishLevel,
    matchScoreWithTarget: matchAnalysis ? matchAnalysis.currentMatchScore : null,
    vacancyKeywords: uniqueKeywords,
    summary:
      user.bio ||
      `Results-oriented ${roleTitle} (${user.seniority}) with hands-on verified experience in ${
        verifiedSkills
          .slice(0, 3)
          .map((s) => s.skillName)
          .join(', ') || user.targetRole
      }. Experienced in building data-driven and web engineering solutions, with English level ${
        user.englishLevel
      } and proven readiness for commercial team projects.`,
    verifiedCompetencies: verifiedSkills.map((s) => ({
      skillId: s.skillId,
      name: s.skillName,
      category: s.category,
      score: s.effectiveMasteryScore,
      verificationCode: s.verificationCode || null,
      lastVerifiedAt: s.lastVerifiedAt || null,
      badge: `Підтверджено на тех. співбесіді (${s.effectiveMasteryScore}%)`
    })),
    inProgressCompetencies: [...needsReverifySkills, ...claimedSkills].map((s) => ({
      skillId: s.skillId,
      name: s.skillName,
      category: s.category,
      score: s.effectiveMasteryScore,
      statusLabel:
        s.effectiveStatus === 'needs_reverification'
          ? 'Сезонне оновлення'
          : 'Базовий практичний досвід'
    })),
    suggestedProjectsSection: [
      {
        title: `${roleTitle} — Профільний інженерний проєкт`,
        period: '2025 – Present',
        techStack:
          verifiedSkills
            .slice(0, 5)
            .map((s) => s.skillName)
            .join(', ') || 'Python, SQL, Node.js, React, LLM API',
        bullets: [
          'Developed end-to-end client-server architecture and relational PostgreSQL schema with clean modular code.',
          'Implemented algorithmic data processing, vacancy parsing pipelines, and automated verification of engineering hypotheses.',
          'Optimized query latency and covered critical business logic with automated unit and functional tests.'
        ]
      }
    ],
    defaultSoftSkills: [
      {
        name: 'Collaboration & Teamwork',
        proof: 'Effective collaboration across cross-functional engineering and product teams'
      },
      {
        name: 'Adaptability & Flexibility',
        proof: 'Ability to adjust quickly to changing technical priorities and business requirements'
      },
      {
        name: 'Resilience & Composure',
        proof: 'Ability to stay focused and productive under tight deadlines and technical interview pressure'
      }
    ]
  };

  return {
    recommendations,
    generatedCv
  };
}

/**
 * 4.5. Автоматична генерація Summary для CV на основі всіх заповнених полів користувача та обраної вакансії
 */
export async function generateCvSummaryWithLLM({
  user,
  targetVacancy = null,
  cvDraft = {},
  verifiedSkills = []
}) {
  const headline = cvDraft.headline || targetVacancy?.title || `${user?.seniority || 'Junior'} ${user?.targetRole || 'Engineer'}`;
  const hardSkills = (cvDraft.includedHardSkills || []).slice(0, 10);
  const enabledExp = (cvDraft.experienceItems || []).filter((e) => e.enabled !== false);
  const enabledProjects = (cvDraft.petProjects || []).filter((p) => p.enabled !== false);
  const enabledEdu = (cvDraft.educationItems || []).filter((e) => e.enabled !== false && e.text);
  const enabledLangs = (cvDraft.languages || []).filter((l) => l.enabled !== false && l.name);
  const enabledPubs = (cvDraft.publications || []).filter((p) => p.enabled !== false && p.title);
  const enabledAch = (cvDraft.achievements || []).filter((a) => a.enabled !== false && a.text);

  const vacancyFacts = buildVacancyFactsText(targetVacancy);

  const model = getGeminiModel();
  if (model) {
    try {
      const prompt = `Ти — Senior Tech Recruiter (як у TechMagic / продуктових ІТ-компаніях).
Напиши стисле, сильне, action-oriented **Summary** для резюме (3–4 речення, без кліше і води), згенероване СТРОГО на основі заповнених полів кандидата та адаптованого під цільову вакансію і всі зібрані факти про компанію/рекрутера.

ЗАПОВНЕНІ ПОЛЯ КАНДИДАТА:
- Тайтл: "${headline}"
- Локація / формат: "${cvDraft.location || 'Не вказано'}"
- Цільова вакансія: "${targetVacancy?.title || user?.targetRole || ''}" (${targetVacancy?.track || ''}, ${targetVacancy?.seniority || ''})
- Опис вакансії: "${targetVacancy?.description || ''}"
${vacancyFacts ? `- Додаткові факти про компанію, проєкти та нотатки рекрутера (ОБОВ'ЯЗКОВО врахуй акценти!):\n${vacancyFacts}\n` : ''}
- Обрані Hard Skills: ${hardSkills.join(', ') || 'не вказано'}
- Верифіковані скіли на SkyPrep: ${verifiedSkills.map((s) => `${s.skillName} (${s.effectiveMasteryScore}%)`).join(', ') || 'немає'}
- Досвід: ${enabledExp.map((e) => `${e.roleTitle} (${e.period}) — ${e.techStack}; ${e.bulletsText || ''}`).join(' | ') || 'не вказано'}
- Pet-проєкти та демо: ${enabledProjects.map((p) => `${p.title} [${p.techStack}]: ${p.description}`).join(' | ') || 'не вказано'}
- Освіта та сертифікати: ${enabledEdu.map((e) => e.text).join('; ') || 'не вказано'}
- Мови: ${enabledLangs.map((l) => `${l.name} (${l.level})`).join(', ') || `English (${user?.englishLevel || 'B2'})`}
- Публікації / Досягнення: ${[...enabledPubs.map((p) => p.title), ...enabledAch.map((a) => a.text)].join('; ') || 'немає'}

Вимоги:
- Пиши професійною англійською мовою (стандарт міжнародного ІТ-резюме), якщо поля переважно англійською або технічні; якщо кандидат заповнив досвід українською — можна сформулювати англійською з точними ключовими словами вакансії.
- НЕ вигадуй досвід, якого немає у вхідних полях.
- Природно включи ключові технології з Hard Skills, досвіду та пет-проєктів.

Поверни СТРОГО JSON:
{
  "summary": "Готовий текст Summary (3-4 речення)"
}`;

      const result = await model.generateContent(prompt);
      const parsed = JSON.parse(result.response.text());
      if (parsed?.summary && String(parsed.summary).trim().length > 30) {
        return {
          summary: String(parsed.summary).trim(),
          engine: 'gemini-llm'
        };
      }
    } catch (err) {
      console.warn('Gemini CV summary fallback:', err.message);
    }
  }

  // Адаптивний шаблонний генератор строго по заповнених полях користувача
  const eduHint = enabledEdu[0]?.text ? ` (${enabledEdu[0].text.split('—')[0].trim()})` : '';
  const skillsStr =
    hardSkills.slice(0, 6).join(', ') ||
    verifiedSkills.slice(0, 4).map((s) => s.skillName).join(', ') ||
    user?.targetRole ||
    'Software Engineering';
  const expPart =
    enabledExp.length > 0
      ? ` Practical background as ${enabledExp[0].roleTitle.split('|')[0].trim()} using ${enabledExp[0].techStack || skillsStr}.`
      : '';
  const projPart =
    enabledProjects.length > 0
      ? ` Built hands-on projects including ${enabledProjects
          .slice(0, 2)
          .map((p) => `"${p.title}"`)
          .join(' and ')} (${enabledProjects[0].techStack || skillsStr}).`
      : '';
  const pubPart =
    enabledPubs.length > 0
      ? ' Backed by research experience and scientific publications.'
      : enabledAch.length > 0
      ? ` Recognized through ${enabledAch[0].text}.`
      : '';
  const langStr =
    enabledLangs.length > 0
      ? enabledLangs.map((l) => `${l.name} (${l.level})`).join(', ')
      : `English (${user?.englishLevel || 'B2'})`;

  const generated = `${headline}${eduHint} focused on ${
    targetVacancy?.title || user?.targetRole || 'engineering'
  } roles. Skilled in ${skillsStr}.${expPart}${projPart}${pubPart} Languages: ${langStr}.`;

  return {
    summary: generated.replace(/\s+/g, ' ').trim(),
    engine: 'field-composer-fallback'
  };
}

/**
 * 4.6. Повна адаптація CV під конкретну збережену вакансію (Headline + Summary + ключові слова + релевантні скіли та пет-проєкти)
 */
export async function tailorCvForVacancyWithLLM({
  user,
  targetVacancy,
  cvDraft = {},
  verifiedSkills = []
}) {
  const allHardSkills = [...new Set([
    ...(cvDraft.includedHardSkills || []),
    ...(verifiedSkills || []).map((s) => s.skillName),
    ...(targetVacancy?.requiredSkills || []).map((rs) => rs.name)
  ])].filter(Boolean);

  const allPetProjects = Array.isArray(cvDraft.petProjects) ? cvDraft.petProjects : [];
  const vacancyFacts = buildVacancyFactsText(targetVacancy);
  const baseKeywords = [
    ...(targetVacancy?.requiredSkills || []).map((rs) => rs.name),
    ...(targetVacancy?.requiredSkills || [])
      .map((rs) => rs.name.split(/[&,(]/)[0].trim())
      .filter((w) => w.length >= 2),
    targetVacancy?.track
  ].filter(Boolean);

  const model = getGeminiModel();
  if (model && targetVacancy) {
    try {
      const prompt = `Ти — Senior Tech Recruiter та ATS-експерт. Адаптуй резюме кандидата СТРОГО під конкретну вакансію, використовуючи реальні дані кандидата та ВСІ зібрані факти про компанію, можливі проєкти й нотатки з попередніх співбесід (нічого не вигадуй про досвід кандидата!).

ЦІЛЬОВА ВАКАНСІЯ:
- Назва: "${targetVacancy.title}" (${targetVacancy.seniority || ''}, ${targetVacancy.track || ''})
- Компанія: "${targetVacancy.company || ''}"
- Опис вакансії: "${String(targetVacancy.description || '').slice(0, 1800)}"
- Вимоги вакансії: ${(targetVacancy.requiredSkills || []).map((rs) => `${rs.name} (${rs.implicitReason || ''})`).join('; ')}
${vacancyFacts ? `\nНАКОПИЧЕНІ ФАКТИ ПРО КОМПАНІЮ, ПРОЄКТИ ТА НОТАТКИ РЕКРУТЕРА (ОБОВ'ЯЗКОВО врахуй при підборі акцентів і ключових слів!):\n${vacancyFacts}\n` : ''}

ПРОФІЛЬ І ПОЛЯ КАНДИДАТА:
- Поточний тайтл: "${cvDraft.headline || user?.targetRole || ''}"
- Доступні Hard Skills кандидата: ${allHardSkills.join(', ')}
- Досвід: ${(cvDraft.experienceItems || []).map((e) => `${e.roleTitle} (${e.techStack}): ${e.bulletsText || ''}`).join(' | ') || 'не вказано'}
- Pet-проєкти кандидата (id + назва + стек): ${allPetProjects.map((p) => `[${p.id}] ${p.title} (${p.techStack}) — ${p.description}`).join(' | ') || 'немає'}
- Освіта: ${(cvDraft.educationItems || []).map((e) => e.text).join('; ') || 'не вказано'}
- Мови: ${(cvDraft.languages || []).map((l) => `${l.name} (${l.level})`).join(', ') || user?.englishLevel || 'B2'}

Поверни СТРОГО JSON:
{
  "headline": "Точний ATS-тайтл під цю вакансію (напр., 'Data Science Intern | ML & Predictive Analytics')",
  "summary": "Сильне 3-4 речення Summary англійською під цю вакансію з ключовими словами та фактами кандидата",
  "selectedHardSkills": ["Тільки найрелевантніші скіли зі списку кандидата під цю вакансію (5-10 шт.)"],
  "selectedPetProjectIds": ["id пет-проєктів кандидата, які найбільше підходять під вакансію"],
  "vacancyKeywords": ["8-14 точних ключових слів/технологій із вакансії для жирного виділення в CV"]
}`;

      const result = await model.generateContent(prompt);
      const parsed = JSON.parse(result.response.text());
      if (parsed?.headline && parsed?.summary) {
        const validPetIds = new Set(allPetProjects.map((p) => p.id));
        const chosenPetIds = Array.isArray(parsed.selectedPetProjectIds)
          ? parsed.selectedPetProjectIds.filter((id) => validPetIds.has(id))
          : allPetProjects.map((p) => p.id);

        return {
          headline: String(parsed.headline).trim(),
          summary: String(parsed.summary).trim(),
          selectedHardSkills:
            Array.isArray(parsed.selectedHardSkills) && parsed.selectedHardSkills.length > 0
              ? parsed.selectedHardSkills.map((s) => String(s).trim()).filter(Boolean)
              : allHardSkills.slice(0, 8),
          selectedPetProjectIds:
            chosenPetIds.length > 0 ? chosenPetIds : allPetProjects.slice(0, 2).map((p) => p.id),
          vacancyKeywords: [
            ...new Set([
              ...(Array.isArray(parsed.vacancyKeywords) ? parsed.vacancyKeywords : []),
              ...baseKeywords
            ])
          ].filter(Boolean),
          engine: 'gemini-llm'
        };
      }
    } catch (err) {
      console.warn('Gemini CV vacancy tailor fallback:', err.message);
    }
  }

  // Детермінований фолбек адаптації під конкретну вакансію (враховує і факти компанії + нотатки рекрутера!)
  const vacTextLower = `${targetVacancy?.title || ''} ${targetVacancy?.description || ''} ${vacancyFacts} ${baseKeywords.join(' ')}`.toLowerCase();
  const matchedSkills = allHardSkills.filter((sk) => {
    const token = sk.split(/[&,(]/)[0].trim().toLowerCase();
    return token.length >= 2 && vacTextLower.includes(token);
  });
  const finalSkills = matchedSkills.length >= 3 ? matchedSkills : allHardSkills.slice(0, 8);

  const matchedPets = allPetProjects
    .filter((p) => {
      const stackText = `${p.techStack || ''} ${p.title || ''} ${p.description || ''}`.toLowerCase();
      return (
        baseKeywords.some((kw) => kw.length >= 2 && stackText.includes(kw.toLowerCase())) ||
        matchedSkills.some((sk) => stackText.includes(sk.split(/[&,(]/)[0].trim().toLowerCase()))
      );
    })
    .map((p) => p.id);
  const finalPetIds = matchedPets.length > 0 ? matchedPets : allPetProjects.slice(0, 2).map((p) => p.id);

  // Витягуємо додаткові ключові слова з нотаток рекрутера / фактів компанії, якщо вони є у скілах кандидата
  const extraMatchedKeywords = matchedSkills.filter((s) => !baseKeywords.includes(s));

  const summaryOut = await generateCvSummaryWithLLM({
    user,
    targetVacancy,
    cvDraft: {
      ...cvDraft,
      headline: targetVacancy?.title || cvDraft.headline,
      includedHardSkills: finalSkills,
      petProjects: allPetProjects.map((p) => ({ ...p, enabled: finalPetIds.includes(p.id) }))
    },
    verifiedSkills
  });

  return {
    headline: targetVacancy
      ? `${targetVacancy.title} | ${targetVacancy.seniority || user?.seniority || 'Junior'}`
      : cvDraft.headline,
    summary: summaryOut.summary,
    selectedHardSkills: finalSkills,
    selectedPetProjectIds: finalPetIds,
    vacancyKeywords: [...new Set([...baseKeywords, ...extraMatchedKeywords])],
    engine: 'adaptive-vacancy-matcher'
  };
}

/**
 * 5. Генерація унікальних тестів, теоретичних питань та тех. завдань «on-the-spot» під конкретну вакансію
 */
export async function generateVacancyQuestionsWithLLM({
  vacancy,
  targetSkill = null,
  selectedSkillIds = null,
  userSkills = [],
  skillsCatalog = [],
  existingQuestions = [],
  interviewContext = '',
  count = 4
}) {
  const safeCount = Math.max(1, Math.min(6, Number(count) || 4));
  const skillsMap = new Map(skillsCatalog.map((s) => [s.id, s]));
  const userSkillMap = new Map(userSkills.map((us) => [us.skillId, us]));
  const cleanContext = String(interviewContext || '').trim().slice(0, 1800);

  // Визначаємо пріоритетні скіли: або вручну обраний користувачем список, або скіли вакансії
  let focusSkills = [];
  if (Array.isArray(selectedSkillIds) && selectedSkillIds.length > 0) {
    focusSkills = selectedSkillIds
      .filter((id) => skillsMap.has(id))
      .map((id) => {
        const meta = skillsMap.get(id);
        const vacReq = (vacancy?.requiredSkills || []).find((rs) => rs.skillId === id);
        return {
          skillId: id,
          name: meta?.name || id,
          category: meta?.category || 'Tech',
          targetScore: vacReq?.targetScore || 78,
          implicitReason:
            vacReq?.implicitReason || `Обрано кандидатом вручну для тренування («${meta?.name || id}»)`
        };
      });
  } else if (targetSkill && skillsMap.has(targetSkill.id)) {
    focusSkills = [
      {
        skillId: targetSkill.id,
        name: targetSkill.name,
        category: targetSkill.category,
        targetScore: 78,
        implicitReason: `Цільовий фокус на навичці «${targetSkill.name}»`
      }
    ];
  } else {
    const reqs = (vacancy?.requiredSkills || []).filter((rs) => skillsMap.has(rs.skillId));
    focusSkills = [...reqs]
      .sort((a, b) => {
        const aScore = userSkillMap.get(a.skillId)?.effectiveMasteryScore ?? 40;
        const bScore = userSkillMap.get(b.skillId)?.effectiveMasteryScore ?? 40;
        return aScore - bScore;
      })
      .map((rs) => {
        const meta = skillsMap.get(rs.skillId);
        return {
          skillId: rs.skillId,
          name: meta?.name || rs.name || rs.skillId,
          category: meta?.category || 'Tech',
          targetScore: rs.targetScore || 78,
          implicitReason: rs.implicitReason || 'Ключова вимога обраної вакансії'
        };
      });
  }

  if (focusSkills.length === 0 && skillsCatalog.length > 0) {
    focusSkills = skillsCatalog.slice(0, 3).map((s) => ({
      skillId: s.id,
      name: s.name,
      category: s.category,
      targetScore: 75,
      implicitReason: 'Базовий технічний стек'
    }));
  }

  const allowedSkillIds = new Set(focusSkills.map((s) => s.skillId));
  const recentTitles = existingQuestions
    .filter((q) => allowedSkillIds.has(q.skillId))
    .slice(0, 12)
    .map((q) => `- ${q.title}`)
    .join('\n');

  const model = getGeminiModel();
  if (model) {
    try {
      const skillsContext = focusSkills
        .map((fs) => {
          const us = userSkillMap.get(fs.skillId);
          const mastery = us?.effectiveMasteryScore ?? 40;
          const gaps = (us?.knowledgeGaps || []).join(', ') || 'немає зафіксованих';
          return `- ${fs.skillId} (${fs.name}): поточний рівень=${mastery}%, ціль=${fs.targetScore}%, прогалини=[${gaps}], контекст="${fs.implicitReason}"`;
        })
        .join('\n');

      const prompt = `Ти — Senior Technical Interviewer. Згенеруй ${safeCount} НОВИХ, практичних і реалістичних завдань для підготовки до співбесіди на вакансію:
Назва: "${vacancy?.title || 'IT Engineer'}" (${vacancy?.seniority || 'Middle'}, ${vacancy?.track || 'Software Engineering'}, компанія: ${vacancy?.company || 'Tech Company'}).
Опис вакансії: "${vacancy?.description || ''}"
${cleanContext ? `\nДодатковий контекст від рекрутера / попередніх співбесід / Read AI (ОБОВ'ЯЗКОВО врахуй ці акценти!):\n"""\n${cleanContext}\n"""\n` : ''}
Цільові скіли для перевірки:
${skillsContext}

Уникай повторення вже існуючих питань:
${recentTitles || '- (поки немає)'}

Розподіли типи завдань різноманітно: включи 'test' (4 варіанти відповіді), 'theory' (відкрите архітектурне пояснення), 'coding' (коротке практичне кодинг-завдання з starterCode) та 'english_test' (якщо серед скілів є it_english).
Усі тексти українською мовою (крім 'english_test' та термінів/коду).

Поверни СТРОГО JSON об'єкт за схемою:
{
  "questions": [
    {
      "skillId": "один із дозволених skillId вище",
      "type": "test | english_test | theory | coding",
      "difficulty": 2,
      "subtopic": "Коротка назва підтеми",
      "title": "Чіткий заголовок завдання",
      "prompt": "Повне формулювання питання або бізнес-кейсу із контексту вакансії",
      "options": ["Варіант A", "Варіант B", "Варіант C", "Варіант D"],
      "correctOption": 1,
      "starterCode": null,
      "hint": "Коротка підказка без прямої відповіді",
      "expectedConcepts": ["Концепт 1", "Концепт 2", "Концепт 3"],
      "referenceSolution": "Коротке еталонне пояснення або код рішення"
    }
  ]
}
Для типів 'theory' та 'coding' став "options": null, "correctOption": null. Для 'coding' обов'язково заповни "starterCode".`;

      const result = await model.generateContent(prompt);
      const parsed = JSON.parse(result.response.text());
      const rawList = Array.isArray(parsed) ? parsed : parsed?.questions;

      if (Array.isArray(rawList) && rawList.length > 0) {
        const normalized = rawList
          .slice(0, safeCount)
          .map((item, idx) =>
            normalizeGeneratedQuestion(item, idx, focusSkills, allowedSkillIds, vacancy?.id, 'gemini-llm')
          )
          .filter(Boolean);

        if (normalized.length > 0) {
          return {
            questions: normalized,
            engine: 'gemini-llm'
          };
        }
      }
    } catch (err) {
      console.warn('Gemini on-the-spot question generation fallback:', err.message);
    }
  }

  // Інтелектуальний офлайн-генератор унікальних питань під контекст вакансії
  const fallbackQuestions = buildAdaptiveFallbackQuestions({
    vacancy,
    focusSkills,
    userSkillMap,
    count: safeCount
  });

  return {
    questions: fallbackQuestions,
    engine: 'adaptive-template-fallback'
  };
}

function normalizeGeneratedQuestion(item, idx, focusSkills, allowedSkillIds, vacancyId, engine) {
  if (!item || !item.title || !item.prompt) return null;

  const fallbackSkill = focusSkills[idx % focusSkills.length];
  const skillId = allowedSkillIds.has(item.skillId) ? item.skillId : fallbackSkill.skillId;
  const allowedTypes = ['test', 'english_test', 'theory', 'coding'];
  let type = allowedTypes.includes(item.type) ? item.type : 'test';
  if (skillId === 'it_english' && type === 'coding') type = 'english_test';

  const isChoice = type === 'test' || type === 'english_test';
  let options = null;
  let correctOption = null;

  if (isChoice) {
    const rawOpts = Array.isArray(item.options)
      ? item.options.map((o) => String(o || '').trim()).filter(Boolean)
      : [];
    if (rawOpts.length < 2) {
      type = 'theory';
    } else {
      options = rawOpts.slice(0, 4);
      const parsedIdx = Number(item.correctOption);
      correctOption =
        Number.isInteger(parsedIdx) && parsedIdx >= 0 && parsedIdx < options.length ? parsedIdx : 0;
    }
  }

  const difficulty = Math.max(1, Math.min(3, Math.round(Number(item.difficulty) || 2)));
  const expectedConcepts =
    Array.isArray(item.expectedConcepts) && item.expectedConcepts.length > 0
      ? item.expectedConcepts.map((c) => String(c).trim()).filter(Boolean).slice(0, 5)
      : [item.subtopic || fallbackSkill.name, 'архітектурна доцільність', 'edge cases'];

  return {
    id: `q_ai_gen_${Date.now()}_${idx}`,
    skillId,
    type,
    difficulty,
    subtopic: String(item.subtopic || fallbackSkill.name).trim(),
    title: String(item.title).trim(),
    prompt: String(item.prompt).trim(),
    options,
    correctOption,
    starterCode: type === 'coding' ? String(item.starterCode || '// Реалізуйте рішення нижче\n') : null,
    hint: String(item.hint || 'Спирайтеся на ключові інженерні компроміси та контекст вакансії.').trim(),
    expectedConcepts,
    referenceSolution: String(
      item.referenceSolution || (options && correctOption !== null ? options[correctOption] : '')
    ).trim(),
    isAiGenerated: true,
    generatedForVacancyId: vacancyId || null,
    generatorEngine: engine
  };
}

function buildAdaptiveFallbackQuestions({ vacancy, focusSkills, userSkillMap, count }) {
  const vacTitle = vacancy?.title || 'Цільова ІТ-вакансія';
  const company = vacancy?.company || 'Tech Team';
  const ts = Date.now();
  const typeCycle = ['test', 'theory', 'coding', 'test', 'theory', 'english_test'];
  const generated = [];

  for (let i = 0; i < count; i++) {
    const target = focusSkills[i % focusSkills.length];
    const us = userSkillMap.get(target.skillId);
    const mastery = us?.effectiveMasteryScore ?? 45;
    const difficulty = mastery >= 72 ? 3 : mastery >= 52 ? 2 : 1;
    const gapHint = us?.knowledgeGaps?.[0] || target.subtopic || target.name;

    let type = typeCycle[i % typeCycle.length];
    if (target.skillId === 'it_english') {
      type = 'english_test';
    } else if (type === 'english_test') {
      type = 'test';
    }

    if (type === 'english_test') {
      generated.push({
        id: `q_ai_gen_${ts}_${i}`,
        skillId: target.skillId,
        type: 'english_test',
        difficulty,
        subtopic: `Vacancy Communication (${vacancy?.englishLevel || 'B2'})`,
        title: `[AI On-the-Spot] Interview pitch for ${vacTitle}`,
        prompt: `You are interviewing at ${company} for "${vacTitle}". Choose the most concise and professional way to explain a technical trade-off to stakeholders:`,
        options: [
          'The code was messy so we rewrote everything yesterday without testing.',
          'We opted for incremental caching to cut p95 latency by 40%, while keeping memory overhead predictable.',
          'It works on my machine, so latency is probably a network issue on the client side.',
          'We should postpone the release indefinitely until all hypothetical edge cases disappear.'
        ],
        correctOption: 1,
        starterCode: null,
        hint: 'Focus on measurable impact, clear engineering reasoning, and trade-offs.',
        expectedConcepts: ['measurable impact', 'trade-off explanation', 'professional tone'],
        referenceSolution:
          'We opted for incremental caching to cut p95 latency by 40%, while keeping memory overhead predictable.',
        isAiGenerated: true,
        generatedForVacancyId: vacancy?.id || null,
        generatorEngine: 'adaptive-template-fallback'
      });
    } else if (type === 'test') {
      generated.push({
        id: `q_ai_gen_${ts}_${i}`,
        skillId: target.skillId,
        type: 'test',
        difficulty,
        subtopic: `Кейс вакансії: ${target.name}`,
        title: `[AI On-the-Spot] Архітектурний вибір для «${vacTitle}» (${target.name})`,
        prompt: `У проєкті ${company} («${vacTitle}») виникла вимога: «${target.implicitReason}». Який інженерний підхід у напрямку ${target.name} найкраще забезпечить надійність у продакшені?`,
        options: [
          `Ігнорувати профілювання та збільшувати таймаути запитів у 10 разів`,
          `Застосувати вимірювання вузьких місць, валідацію граничних кейсів і модульне покриття ключової логіки в ${target.name}`,
          `Перенести всю бізнес-логіку в один глобальний синхронний файл без обробки помилок`,
          `Відмовитися від моніторингу та логування задля економії пам'яті`
        ],
        correctOption: 1,
        starterCode: null,
        hint: `Подумайте, як команда ${company} зможе підтримувати та масштабувати рішення за напрямом ${target.name}.`,
        expectedConcepts: [target.name, 'профілювання та метрики', 'обробка граничних випадків'],
        referenceSolution: `Застосувати вимірювання вузьких місць, валідацію граничних кейсів і модульне покриття ключової логіки в ${target.name}.`,
        isAiGenerated: true,
        generatedForVacancyId: vacancy?.id || null,
        generatorEngine: 'adaptive-template-fallback'
      });
    } else if (type === 'theory') {
      generated.push({
        id: `q_ai_gen_${ts}_${i}`,
        skillId: target.skillId,
        type: 'theory',
        difficulty,
        subtopic: `Глибокий розбір: ${gapHint}`,
        title: `[AI On-the-Spot] Проєктування рішення «${target.name}» для ${company}`,
        prompt: `На співбесіді на позицію «${vacTitle}» тімлід запитує: як би ви організували підсистему з опорою на «${target.name}» з огляду на вимогу «${target.implicitReason}»? Опишіть архітектуру, потенційні вузькі місця (bottlenecks) та способи тестування.`,
        options: null,
        correctOption: null,
        starterCode: null,
        hint: `Згадайте про масштабування, обробку помилок, моніторинг та компроміси (trade-offs) у ${target.name}.`,
        expectedConcepts: ['архітектура рішення', 'вузькі місця (bottlenecks)', 'обробка помилок', 'тестування та метрики'],
        referenceSolution: `Для «${vacTitle}» варто декомпозувати модуль ${target.name}, визначити критичні вузькі місця через метрики/профілювання, закласти коректну обробку помилок та покрити граничні сценарії автоматизованими тестами.`,
        isAiGenerated: true,
        generatedForVacancyId: vacancy?.id || null,
        generatorEngine: 'adaptive-template-fallback'
      });
    } else {
      generated.push({
        id: `q_ai_gen_${ts}_${i}`,
        skillId: target.skillId,
        type: 'coding',
        difficulty,
        subtopic: `Практичний кейс: ${target.name}`,
        title: `[AI On-the-Spot] Практичне завдання для «${vacTitle}» (${target.name})`,
        prompt: `Реалізуйте функцію evaluateVacancySignal(items, threshold), яка фільтрує метрики модуля «${target.name}» вище порогу threshold, повертає відсортовані за спаданням елементи та безпечно обробляє порожній масив (захист від edge cases).`,
        options: null,
        correctOption: null,
        starterCode: `function evaluateVacancySignal(items = [], threshold = 0.75) {\n  // TODO: перевірте вхідний масив, відфільтруйте score >= threshold\n  // та відсортуйте за спаданням score без мутації вихідного масиву\n}`,
        hint: 'Перевірте Array.isArray(items), використайте .filter() і [...filtered].sort((a, b) => b.score - a.score).',
        expectedConcepts: ['перевірка вхідних даних', 'filter за порогом', 'sort без мутації', 'повернення результату'],
        referenceSolution: `function evaluateVacancySignal(items = [], threshold = 0.75) {\n  if (!Array.isArray(items) || items.length === 0) return [];\n  return items\n    .filter((item) => Number(item?.score) >= threshold)\n    .sort((a, b) => b.score - a.score);\n}`,
        isAiGenerated: true,
        generatedForVacancyId: vacancy?.id || null,
        generatorEngine: 'adaptive-template-fallback'
      });
    }
  }

  return generated;
}

/**
 * 6. Генерація великої практичної технічної таски / бізнес-кейсу з реальними даними
 * (Case Study: таблиця даних або логи + бізнес-питання + опціональний SQL/Python/JS код)
 */
const DEFAULT_CASE_STUDIES = {
  'Data Scientist': {
    title: 'Аналіз відтоку клієнтів (Churn) та A/B-тесту підписки у SaaS-продукту',
    domain: 'Product Analytics & Predictive ML',
    scenario:
      'Продуктова команда помітила падіння утримання (Retention) на 2-й місяць після запуску нового онбордингу. Вам передали агрегований зріз по когортах та результати 14-денного A/B-експерименту. Дайте чіткі відповіді на питання бізнесу та запропонуйте рішення.',
    datasetTitle: 'Зріз когорт користувачів та результатів A/B-тесту (N = 24 000)',
    datasetColumns: ['Когорта / Група', 'Користувачів', 'Конверсія в оплату', 'Churn 30д (%)', 'ARPU ($)', 'p-value'],
    datasetRows: [
      ['Control (Старий онбординг, Mobile)', '6 000', '8.4%', '14.2%', '$24.5', '—'],
      ['Variant B (Новий онбординг, Mobile)', '6 000', '9.8%', '22.6%', '$21.0', '0.012'],
      ['Control (Старий онбординг, Web)', '6 000', '11.2%', '9.1%', '$31.0', '—'],
      ['Variant B (Новий онбординг, Web)', '6 000', '11.5%', '8.9%', '$31.4', '0.410']
    ],
    businessQuestions: [
      'Чому на Mobile зросла первинна конверсія (8.4% → 9.8%), але різко виріс Churn (14.2% → 22.6%) та впав ARPU? Яку бізнес-метрику варто зробити головною (North Star / OEC) замість простої конверсії?',
      'Чи варто викочувати Variant B на 100% трафіку для Web і Mobile окремо? Обґрунтуйте через p-value та статистичну потужність.',
      'Якщо ви будуватимете ML-модель прогнозування Churn на цих даних, як уникнути Data Leakage та яку метрику (ROC-AUC / PR-AUC / F1) обрати при незбалансованому класі?'
    ],
    codePrompt: 'Опціонально: напишіть SQL-запит або Python/Pandas фрагмент для розрахунку 30-денного Churn Rate по сегментах (platform, variant).',
    starterCode: `-- SQL або Python (Pandas) фрагмент для сегментного аналізу\nSELECT platform, variant,\n       COUNT(*) AS users,\n       AVG(CASE WHEN churned_30d = 1 THEN 1.0 ELSE 0.0 END) AS churn_rate\nFROM user_cohorts\nGROUP BY platform, variant;`,
    expectedInsights: [
      'LTV / Retention замість лише конверсії',
      'сегментація Mobile vs Web (ефект Сімпсона)',
      'p-value 0.41 на Web не статистично значуще',
      'захист від Data Leakage (time-based split)',
      'PR-AUC або F1 при дисбалансі класів'
    ],
    skillIds: ['ml_algorithms', 'stats_probability', 'python_data', 'sql_postgres']
  },
  'Backend Developer': {
    title: 'Деградація платіжного Checkout API під піковим навантаженням (Highload Case)',
    domain: 'FinTech Backend & PostgreSQL Performance',
    scenario:
      'Під час розпродажу p95 затримка ендпоінта POST /api/checkout зросла з 140 мс до 4 800 мс, а частина користувачів отримала подвійні списання після повторного натискання кнопки оплати. Проаналізуйте телеметрію та дайте архітектурні й кодові рекомендації.',
    datasetTitle: 'Телеметрія продакшену за останні 30 хвилин піку',
    datasetColumns: ['Компонент / Метрика', 'Норма', 'Пік', 'Деталі з логів'],
    datasetRows: [
      ['Node.js Event Loop Lag', '8 мс', '940 мс', 'Синхронна генерація PDF-чека у request-потоці'],
      ['PostgreSQL orders query', '12 мс', '2 350 мс', 'Seq Scan on orders (4.2M rows) WHERE user_id = $1 AND status = $2'],
      ['External Bank Webhook', '180 мс', '1 500 мс', 'Клієнти шлють 2-3 retry без Idempotency-Key'],
      ['DB Pool Connections', '18 / 50', '50 / 50', 'Connection timeout errors (503)']
    ],
    businessQuestions: [
      'Як усунути подвійні списання з бізнес-точки зору та на рівні REST API / транзакцій PostgreSQL?',
      'Які конкретні кроки знімуть Event Loop Lag у Node.js та приберуть Seq Scan у PostgreSQL?',
      'Як організувати захист від перевантаження (Rate Limiting / Backpressure / Queue) без втрати оплачених замовлень?'
    ],
    codePrompt: 'Опціонально: напишіть SQL для створення правильного композитного індексу або псевдокод ідемпотентного checkout-обробника.',
    starterCode: `-- 1. Композитний індекс для PostgreSQL:\nCREATE INDEX CONCURRENTLY idx_orders_user_status ON orders (user_id, status);\n\n// 2. Ідея перевірки Idempotency-Key перед списанням:\n`,
    expectedInsights: [
      'Idempotency-Key + UNIQUE constraint у БД',
      'винесення генерації PDF у фонову чергу / Worker Threads',
      'композитний індекс (user_id, status) замість Seq Scan',
      'транзакція ACID та контроль пулу з\'єднань',
      'Rate Limiting та graceful degradation'
    ],
    skillIds: ['nodejs_backend', 'sql_postgres', 'rest_microservices']
  },
  'Fullstack Developer': {
    title: 'Оптимізація аналітичного React-дашборду з 10 000 рядків і високим Bounce Rate',
    domain: 'SaaS Product Engineering (React + Node.js)',
    scenario:
      'Після релізу нового фільтра таблиці замовлень бізнес зафіксував +19% відмов на мобільних пристроях: інтерфейс підвисає на 2–3 секунди при кожному вводі символу в пошук, а сервер отримує шквал зайвих запитів.',
    datasetTitle: 'Профілювання клієнта та API під час введення пошукового запиту (8 символів)',
    datasetColumns: ['Метрика', 'Поточне значення', 'Цільове SLA', 'Спостереження DevTools'],
    datasetRows: [
      ['API-запитів на 1 пошук', '8 запитів', '1–2 запити', 'Немає debounce та AbortController (race condition)'],
      ['Ререндерів рядків таблиці', '80 000 рендерів', '< 500 рендерів', 'Індекс масиву як key + відсутній memo/virtualization'],
      ['Largest Contentful Paint (Mobile)', '4.9 с', '< 2.2 с', 'Неоптимізовані бандли + перекриття сітки на 375px'],
      ['Response Payload Size', '3.8 МБ JSON', '< 120 КБ', 'Віддаються всі 10 000 записів без пагінації']
    ],
    businessQuestions: [
      'Які 3 зміни дадуть найбільший миттєвий ефект для користувачів на мобільних і знизять навантаження на бекенд?',
      'Як вирішити проблему race condition, коли відповідь від старого запиту приходить пізніше за новий?',
      'Як поєднати серверу пагінацію з плавним UI-досвідом у React та адаптивною версткою CSS Grid/Flexbox?'
    ],
    codePrompt: 'Опціонально: накидайте кастомний хук useDebouncedSearch з AbortController або приклад серверної пагінації.',
    starterCode: `// Приклад debounce + AbortController для пошуку\nfunction useDebouncedValue(value, delay = 300) {\n  // TODO\n}`,
    expectedInsights: [
      'debounce + AbortController проти race condition',
      'серверна пагінація / cursor pagination',
      'унікальні key + React.memo / віртуалізація списку',
      'адаптивна сітка CSS Grid/Flexbox для mobile',
      'code splitting / зменшення payload'
    ],
    skillIds: ['react_frontend', 'typescript_js', 'css_layout', 'nodejs_backend']
  },
  'AI Engineer': {
    title: 'Зниження галюцинацій та вартості корпоративного RAG-асистента юристів',
    domain: 'Enterprise GenAI & RAG Systems',
    scenario:
      'Корпоративний AI-асистент відповідає на питання за 1 200 договорами, але під час пілоту юристи виявили 18% неточних посилань на пункти контрактів і високу затримку відповіді (7.5 с). Проаналізуйте результати оцінки пайплайну та запропонуйте архітектурний план покращення.',
    datasetTitle: 'Метрики оцінювання поточного RAG-пайплайну (Eval Set = 200 запитів)',
    datasetColumns: ['Параметр пайплайну', 'Поточна конфігурація', 'Проблема у логах'],
    datasetRows: [
      ['Chunking', 'Fixed 2 000 chars, overlap = 0', 'Ріже таблиці й пункти договору посеред речення'],
      ['Retrieval', 'Top-15 Dense Vector only', 'Плутає номери договорів (точні коди не знаходяться)'],
      ['Reranking', 'Вимкнено', 'Релевантний фрагмент часто на позиціях 8–14'],
      ['Generation', 'temperature = 0.7, без JSON-схеми', 'Модель додумує номери статей при нестачі контексту']
    ],
    businessQuestions: [
      'Чому чистий векторний пошук (Dense Embeddings) погано шукає точні номери договорів і як Hybrid Search (BM25 + Vector) + Reranker вирішують це?',
      'Як перебудувати стратегію чанкінгу та системний промпт (Grounded Prompting + citations + temperature), щоб звести галюцинації до мінімуму?',
      'Які автоматичні метрики якості RAG (Faithfulness, Context Recall, Answer Relevance) ви впровадите в CI-оцінку перед релізами?'
    ],
    codePrompt: 'Опціонально: опишіть JSON-схему структурованої відповіді з цитуванням джерел або функцію гібридного скорингу.',
    starterCode: `// Приклад структурованого виводу RAG із обов'язковим цитуванням\nconst ragResponseSchema = {\n  answer: 'string',\n  citations: [{ docId: 'string', clause: 'string' }],\n  confidence: 'high | low | insufficient_context'\n};`,
    expectedInsights: [
      'Hybrid Search (BM25 + Vector) для точних номерів',
      'семантичний chunking з overlap та збереженням заголовків',
      'Cross-encoder Reranker (Top-20 -> Top-5)',
      'Grounded prompting + temperature 0-0.2 + відмова при браку контексту',
      'метрики Faithfulness / Recall@K / Groundedness'
    ],
    skillIds: ['rag_vector_db', 'llm_prompt_eng', 'deep_learning_nlp', 'python_data']
  }
};

export async function generateCaseStudyWithLLM({
  vacancy,
  selectedSkillIds = null,
  userSkills = [],
  skillsCatalog = [],
  interviewContext = ''
}) {
  const track = vacancy?.track || 'Data Scientist';
  const fallbackBase = DEFAULT_CASE_STUDIES[track] || DEFAULT_CASE_STUDIES['Data Scientist'];
  const skillsMap = new Map(skillsCatalog.map((s) => [s.id, s]));

  const targetSkillIds =
    Array.isArray(selectedSkillIds) && selectedSkillIds.length > 0
      ? selectedSkillIds.filter((id) => skillsMap.has(id)).slice(0, 4)
      : (vacancy?.requiredSkills || [])
          .map((rs) => rs.skillId)
          .filter((id) => skillsMap.has(id))
          .slice(0, 4);

  const effectiveSkillIds = targetSkillIds.length > 0 ? targetSkillIds : fallbackBase.skillIds;
  const cleanContext = String(interviewContext || '').trim().slice(0, 1500);
  const model = getGeminiModel();

  if (model) {
    try {
      const skillNames = effectiveSkillIds.map((id) => `${id} (${skillsMap.get(id)?.name || id})`).join(', ');
      const prompt = `Ти — Lead Technical Interviewer. Створи РЕАЛІСТИЧНУ велику практичну технічну таску / бізнес-кейс (Take-Home / Case Study) для кандидата на вакансію:
Вакансія: "${vacancy?.title || track}" (${vacancy?.seniority || 'Middle'}, компанія: ${vacancy?.company || 'Tech Company'}).
Опис вакансії: "${vacancy?.description || ''}"
Скіли у фокусі: ${skillNames}.
${cleanContext ? `Контекст від рекрутера / попередніх співбесід:\n"""\n${cleanContext}\n"""\n` : ''}

Завдання має включати реалістичний набір даних у вигляді компактної таблиці (4-5 рядків, 4-6 колонок: метрики, когорти, логи або приклади запитів) та 3 глибоких бізнес-інженерних питання, на які кандидат має відповісти, проаналізувавши ці дані.
Мова: українська (терміни та код — англійською).

Поверни СТРОГО JSON:
{
  "title": "Назва практичного кейсу",
  "domain": "Предметна галузь",
  "scenario": "Опис бізнес-ситуації та задачі (2-4 речення)",
  "datasetTitle": "Назва таблиці даних",
  "datasetColumns": ["Колонка 1", "Колонка 2", "Колонка 3", "Колонка 4"],
  "datasetRows": [
    ["...", "...", "...", "..."],
    ["...", "...", "...", "..."],
    ["...", "...", "...", "..."],
    ["...", "...", "...", "..."]
  ],
  "businessQuestions": [
    "Бізнес-питання 1...",
    "Бізнес-питання 2...",
    "Бізнес-питання 3..."
  ],
  "codePrompt": "Опціональне практичне завдання на SQL/Python/JS",
  "starterCode": "// Стартовий шаблон коду або SQL",
  "expectedInsights": ["Ключовий інсайт 1", "Ключовий інсайт 2", "Ключовий інсайт 3", "Ключовий інсайт 4"]
}`;

      const result = await model.generateContent(prompt);
      const parsed = JSON.parse(result.response.text());
      if (
        parsed?.title &&
        Array.isArray(parsed.datasetColumns) &&
        Array.isArray(parsed.datasetRows) &&
        Array.isArray(parsed.businessQuestions) &&
        parsed.businessQuestions.length >= 2
      ) {
        return {
          caseStudy: {
            id: `case_ai_${Date.now()}`,
            vacancyId: vacancy?.id || null,
            vacancyTitle: vacancy?.title || track,
            track,
            skillIds: effectiveSkillIds,
            title: parsed.title,
            domain: parsed.domain || track,
            scenario: parsed.scenario || '',
            datasetTitle: parsed.datasetTitle || 'Вхідні дані кейсу',
            datasetColumns: parsed.datasetColumns.slice(0, 6),
            datasetRows: parsed.datasetRows.slice(0, 6),
            businessQuestions: parsed.businessQuestions.slice(0, 4),
            codePrompt: parsed.codePrompt || 'Опціонально: наведіть SQL / Python / JS фрагмент для підтвердження гіпотези.',
            starterCode: parsed.starterCode || '',
            expectedInsights: Array.isArray(parsed.expectedInsights) ? parsed.expectedInsights.slice(0, 6) : [],
            isAiGenerated: true
          },
          engine: 'gemini-llm'
        };
      }
    } catch (err) {
      console.warn('Gemini case study generation fallback:', err.message);
    }
  }

  return {
    caseStudy: {
      id: `case_tpl_${Date.now()}`,
      vacancyId: vacancy?.id || null,
      vacancyTitle: vacancy?.title || track,
      track,
      ...fallbackBase,
      skillIds: effectiveSkillIds,
      isAiGenerated: false
    },
    engine: 'curated-case-template'
  };
}

/**
 * 7. Перевірка відповідей кандидата на велику бізнес-таску (Case Study)
 */
export async function evaluateCaseStudySubmission({
  caseStudy,
  businessAnswers = [],
  codeOrQuery = ''
}) {
  const joinedAnswers = (Array.isArray(businessAnswers) ? businessAnswers : [businessAnswers])
    .map((ans, idx) => `Питання ${idx + 1}: ${String(ans || '').trim()}`)
    .filter((line) => line.length > 12)
    .join('\n\n');
  const cleanCode = String(codeOrQuery || '').trim();
  const combined = [joinedAnswers, cleanCode ? `Код / запит:\n${cleanCode}` : ''].filter(Boolean).join('\n\n');

  if (!combined || combined.length < 20) {
    return {
      scoreRatio: 0.1,
      businessScore: 15,
      technicalScore: 10,
      mentionedConcepts: [],
      missedConcepts: caseStudy?.expectedInsights || [],
      feedback: 'Відповідь занадто коротка. Проаналізуйте таблицю даних і дайте розгорнуті висновки хоча б на 2 бізнес-питання.',
      engine: 'validation'
    };
  }

  const model = getGeminiModel();
  if (model) {
    try {
      const prompt = `Ти — Lead Technical Interviewer & Hiring Manager. Оціни розв'язок практичного бізнес-кейсу кандидата.
Кейс: "${caseStudy.title}" (${caseStudy.domain})
Сценарій: ${caseStudy.scenario}
Дані таблиці (${caseStudy.datasetTitle}):
Колонки: ${JSON.stringify(caseStudy.datasetColumns)}
Рядки: ${JSON.stringify(caseStudy.datasetRows)}
Бізнес-питання: ${JSON.stringify(caseStudy.businessQuestions)}
Очікувані інсайти: ${JSON.stringify(caseStudy.expectedInsights || [])}

Відповіді кандидата:
"""
${combined}
"""

Оціни окремо бізнес-мислення (businessScore 0..100), технічну глибину (technicalScore 0..100) та сумарний scoreRatio (0.0..1.0).
Поверни СТРОГО JSON:
{
  "scoreRatio": 0.82,
  "businessScore": 85,
  "technicalScore": 79,
  "mentionedConcepts": ["Інсайти/концепти, які кандидат влучно помітив"],
  "missedConcepts": ["Важливі бізнес або технічні моменти, які варто додати"],
  "feedback": "Конструктивний розбір рішення українською мовою (3-4 речення)"
}`;

      const result = await model.generateContent(prompt);
      const parsed = JSON.parse(result.response.text());
      if (typeof parsed.scoreRatio === 'number') {
        return {
          scoreRatio: Math.max(0, Math.min(1, parsed.scoreRatio)),
          businessScore: Math.max(0, Math.min(100, Math.round(parsed.businessScore ?? parsed.scoreRatio * 100))),
          technicalScore: Math.max(0, Math.min(100, Math.round(parsed.technicalScore ?? parsed.scoreRatio * 100))),
          mentionedConcepts: Array.isArray(parsed.mentionedConcepts) ? parsed.mentionedConcepts : [],
          missedConcepts: Array.isArray(parsed.missedConcepts) ? parsed.missedConcepts : [],
          feedback: parsed.feedback || 'Рішення проаналізовано.',
          engine: 'gemini-llm'
        };
      }
    } catch (err) {
      console.warn('Gemini case study eval fallback:', err.message);
    }
  }

  // Fallback оцінювання за покриттям ключових інсайтів та повнотою бізнес-аргументації
  const lower = combined.toLowerCase();
  const insights = caseStudy?.expectedInsights || [];
  const mentioned = [];
  const missed = [];

  for (const ins of insights) {
    const words = ins
      .toLowerCase()
      .split(/[\s/(),\-–]+/)
      .filter((w) => w.length > 3);
    const matched = words.some((w) => lower.includes(w));
    if (matched) mentioned.push(ins);
    else missed.push(ins);
  }

  const coverage = insights.length > 0 ? mentioned.length / insights.length : 0.65;
  const depthBonus = combined.length > 260 ? 0.22 : combined.length > 130 ? 0.14 : 0.05;
  const codeBonus = cleanCode.length > 35 ? 0.08 : 0;
  const scoreRatio = Math.min(0.98, Number((coverage * 0.72 + depthBonus + codeBonus).toFixed(2)));
  const businessScore = Math.min(100, Math.round(scoreRatio * 100 + 3));
  const technicalScore = Math.min(100, Math.round((scoreRatio - 0.03 + codeBonus) * 100));

  return {
    scoreRatio,
    businessScore,
    technicalScore,
    mentionedConcepts: mentioned,
    missedConcepts: missed,
    feedback:
      scoreRatio >= 0.75
        ? `Сильний аналітичний розбір кейсу! Ви поєднали дані з бізнес-висновками та закрили ключові аспекти (${mentioned.join(', ') || 'структурний аналіз'}).`
        : `Хороший старт, але на реальному захисті тех. таски варто глибше розкрити: ${missed.slice(0, 3).join(', ')}.`,
    engine: 'hybrid-semantic'
  };
}

/**
 * 8. Підготовче досьє співбесіди (за менторським 4-кроковим процесом):
 * - Автозаповнення профілю компанії та інтерв'юера через Gemini із суворою забороною вигадування (null / N/A якщо невідомо!)
 * - Генерація 3-4 можливих проєктів команди, на які наймають
 * - Аналіз пасток по резюме/прогалинах + Read AI нотатках та 3-5 варіантів самопрезентації
 */
function normalizeNullableField(val) {
  if (val === null || val === undefined) return null;
  const str = String(val).trim();
  if (!str || /^(null|n\/a|none|unknown|невідомо|немає даних|-|—)$/i.test(str)) {
    return null;
  }
  return str;
}

export async function generateInterviewDossierWithLLM({
  vacancy,
  user,
  userSkills = [],
  skillsCatalog = [],
  selectedSkillIds = null,
  companyName = '',
  interviewerInfo = '',
  previousInterviewNotes = ''
}) {
  const effectiveCompany = String(companyName || vacancy?.company || '').trim();
  const effectiveInterviewer = String(interviewerInfo || '').trim();
  const cleanNotes = String(previousInterviewNotes || '').trim().slice(0, 3500);
  const track = vacancy?.track || user?.targetRole || 'Software Engineering';

  const skillsMap = new Map(skillsCatalog.map((s) => [s.id, s]));
  const focusedSkillNames =
    Array.isArray(selectedSkillIds) && selectedSkillIds.length > 0
      ? selectedSkillIds.map((id) => skillsMap.get(id)?.name || id)
      : (vacancy?.requiredSkills || []).map((rs) => rs.name);

  const verifiedList = userSkills
    .filter((s) => s.effectiveStatus === 'verified')
    .map((s) => `${s.skillName} (${s.effectiveMasteryScore}%)`);
  const claimedOrGapList = userSkills
    .filter((s) => s.effectiveStatus !== 'verified')
    .map((s) => `${s.skillName} (${s.effectiveMasteryScore}%, прогалини: ${(s.knowledgeGaps || []).join(', ') || 'не перевірено'})`);

  const model = getGeminiModel();
  if (model) {
    try {
      const prompt = `Ти — досвідчений ментор і технічний інтерв’юер, який готує кандидата до технічної співбесіди на основі конкретної вакансії, профілю/резюме кандидата та інсайтів із попереднього скрінінгу (включно зі звітом Read AI).

ВХІДНІ ДАНІ:
- Компанія: "${effectiveCompany || 'Не вказано'}"
- Вакансія: "${vacancy?.title || track}" (${vacancy?.seniority || user?.seniority || 'Middle'}, трек: ${track}, English: ${vacancy?.englishLevel || 'B2'})
- Опис вакансії: "${vacancy?.description || ''}"
- Обрані кандидатом скіли у фокусі співбесіди: ${focusedSkillNames.join(', ') || track}
- Інформація про інтерв'юера (якщо відома): "${effectiveInterviewer || 'Не вказано'}"
- Профіль/резюме кандидата: ${user?.name || 'Кандидат'}, ${user?.seniority || 'Junior/Middle'}, біо: "${user?.bio || 'Не заповнено'}"
- Верифіковані скіли: ${verifiedList.join('; ') || 'поки немає'}
- Заявлені скіли та прогалини: ${claimedOrGapList.join('; ') || 'поки немає'}
- Нотатки з попередніх співбесід / Read AI:
"""
${cleanNotes || 'Немає додаткових нотаток'}
"""

КРИТИЧНЕ ПРАВИЛО ЩОДО ПОЛЯ companyProfile (ЗАБОРОНА ГАЛЮЦИНАЦІЙ):
- Якщо компанія "${effectiveCompany}" реальна і ти справді знаєш перевірені факти про неї з відкритих джерел — заповни відповідні поля коротко й по суті українською.
- Якщо компанія вигадана, маловідома, або ти НЕ впевнений у конкретному факті (особливо щодо конкретної особи інтерв'юера чи відгуків!) — КАТЕГОРИЧНО НЕ ВИГАДУЙ! Поверни строго null у цьому полі, щоб кандидат побачив "N/A" і за потреби вписав вручну.
- Якщо частину інформації вже вказав сам кандидат в описі вакансії або нотатках — можеш спиратися на неї.

Поверни СТРОГО JSON за схемою:
{
  "companyProfile": {
    "companyOverview": "Чим займається компанія або null якщо невідомо",
    "domain": "Галузь / домен або null якщо невідомо",
    "techStackAndCulture": "Стек та інженерна культура або null якщо невідомо",
    "typicalInterviewFormat": "Типовий формат співбесід у компанії або null якщо невідомо",
    "interviewerSpecialization": "Посада/спеціалізація інтерв'юера або null якщо невідомо",
    "openSourceInsights": "Перевірені інсайти з відкритих джерел/відгуків або null якщо невідомо"
  },
  "possibleProjects": [
    {
      "id": "proj_1",
      "title": "Реалістична назва проєкту команди (1)",
      "businessGoal": "Головна бізнес-ціль проєкту (1 речення)",
      "stackOrData": "Технології або типи даних проєкту",
      "mainChallenge": "Ключовий інженерний виклик, про який питатимуть на співбесіді"
    }
  ],
  "priorityTopics": ["Тема 1", "Тема 2", "Тема 3", "Тема 4", "Тема 5"],
  "pitchOptions": [
    "Варіант 1 формулювання презентації досвіду кандидата саме під цю посаду...",
    "Варіант 2...",
    "Варіант 3..."
  ],
  "trapQuestions": [
    "Прискіпливе питання-пастка по резюме/прогалинах/Read AI 1...",
    "Питання-пастка 2...",
    "Питання-пастка 3..."
  ]
}
У possibleProjects згенеруй рівно 3–4 реалістичні проєкти, на які ця команда може шукати спеціаліста.`;

      const result = await model.generateContent(prompt);
      const parsed = JSON.parse(result.response.text());

      if (parsed && Array.isArray(parsed.possibleProjects) && parsed.possibleProjects.length > 0) {
        const cp = parsed.companyProfile || {};
        return {
          dossier: {
            companyName: effectiveCompany,
            companyProfile: {
              companyOverview: normalizeNullableField(cp.companyOverview),
              domain: normalizeNullableField(cp.domain),
              techStackAndCulture: normalizeNullableField(cp.techStackAndCulture),
              typicalInterviewFormat: normalizeNullableField(cp.typicalInterviewFormat),
              interviewerSpecialization: normalizeNullableField(cp.interviewerSpecialization),
              openSourceInsights: normalizeNullableField(cp.openSourceInsights)
            },
            possibleProjects: parsed.possibleProjects.slice(0, 4).map((p, i) => ({
              id: p.id || `proj_${i + 1}`,
              title: String(p.title || `Проєкт ${i + 1}`),
              businessGoal: String(p.businessGoal || ''),
              stackOrData: String(p.stackOrData || track),
              mainChallenge: String(p.mainChallenge || '')
            })),
            priorityTopics: Array.isArray(parsed.priorityTopics) ? parsed.priorityTopics.slice(0, 6) : [],
            pitchOptions: Array.isArray(parsed.pitchOptions) ? parsed.pitchOptions.slice(0, 5) : [],
            trapQuestions: Array.isArray(parsed.trapQuestions) ? parsed.trapQuestions.slice(0, 5) : []
          },
          engine: 'gemini-llm'
        };
      }
    } catch (err) {
      console.warn('Gemini interview dossier fallback:', err.message);
    }
  }

  // Чесний fallback без вигадування фактів про компанію (невідомі поля = null -> "N/A" в інтерфейсі!)
  const fallbackProjectsByTrack = {
    'Data Scientist': [
      {
        id: 'proj_ds_1',
        title: 'Система прогнозування відтоку клієнтів (Churn & LTV)',
        businessGoal: 'Знизити щомісячний відтік платних користувачів завдяки ранньому скорингу ризику.',
        stackOrData: 'Python, Pandas, LightGBM/XGBoost, SQL, когортні транзакційні дані',
        mainChallenge: 'Дисбаланс класів (<5% churn), ризик Data Leakage та інтерпретація фіч для бізнесу (SHAP).'
      },
      {
        id: 'proj_ds_2',
        title: 'Платформа A/B-експериментів та продуктової аналітики',
        businessGoal: 'Прискорити перевірку продуктових гіпотез і виключити хибнопозитивні релізи.',
        stackOrData: 'Статистика, Байєсівські / часті тести, SQL-вітрини, CUPED',
        mainChallenge: 'Коректний розрахунок MDE, проблема підглядання (peeking) та сегментація трафіку.'
      },
      {
        id: 'proj_ds_3',
        title: 'Антифрод-скоринг фінансових операцій у реальному часі',
        businessGoal: 'Виявляти підозрілі транзакції з мінімальною кількістю помилкових блокувань клієнтів.',
        stackOrData: 'Python, Scikit-Learn, потокові фічі, Precision-Recall оптимізація',
        mainChallenge: 'Баланс між False Positives і втратами від шахрайства при жорсткому SLA < 100 мс.'
      }
    ],
    'Backend Developer': [
      {
        id: 'proj_be_1',
        title: 'Платіжний шлюз та ідемпотентний Checkout API',
        businessGoal: 'Забезпечити безвідмовну обробку фінансових транзакцій без дублювання списань.',
        stackOrData: 'Node.js, PostgreSQL (ACID), Redis, Idempotency-Key',
        mainChallenge: 'Конкурентні транзакції, блокування рядків та захист від перевантаження (Rate Limiting).'
      },
      {
        id: 'proj_be_2',
        title: 'Асинхронний сервіс обробки подій і нотифікацій',
        businessGoal: 'Розвантажити основний API шляхом винесення важких задач у фонові воркери.',
        stackOrData: 'Node.js Streams/Workers, черги повідомлень, Webhook retries',
        mainChallenge: 'Неблокуючий Event Loop, гарантії доставки at-least-once та Dead Letter Queue.'
      },
      {
        id: 'proj_be_3',
        title: 'Оптимізація високонавантаженого аналітичного API',
        businessGoal: 'Скоротити p95 затримку складних звітних запитів у 5 разів.',
        stackOrData: 'PostgreSQL EXPLAIN ANALYZE, композитні індекси, Redis кешування',
        mainChallenge: 'Усунення проблеми N+1, інвалідація кешу та масштабування пулу з\'єднань.'
      }
    ],
    'Fullstack Developer': [
      {
        id: 'proj_fs_1',
        title: 'Інтерактивний SaaS-кабінет аналітики в реальному часі',
        businessGoal: 'Дати бізнес-користувачам швидкі фільтри, звіти та адаптивний інтерфейс на всіх екранах.',
        stackOrData: 'React 18, TypeScript, CSS Grid/Flexbox, Node.js REST API',
        mainChallenge: 'Оптимізація ререндерів великих таблиць, debounce + AbortController та mobile UX.'
      },
      {
        id: 'proj_fs_2',
        title: 'Конструктор робочих процесів та ролей (RBAC)',
        businessGoal: 'Автоматизувати погодження документів із гнучкими правами доступу.',
        stackOrData: 'React Hooks, JWT/RBAC middleware, Express, PostgreSQL',
        mainChallenge: 'Синхронізація клієнтського й серверного стану, безпечна авторизація та валідація форм.'
      },
      {
        id: 'proj_fs_3',
        title: 'Клієнтський портал із генерацією PDF-звітів та інтеграціями',
        businessGoal: 'Надати клієнтам самообслуговування та експорт звітів без звернення в підтримку.',
        stackOrData: 'React SPA, REST API інтеграції, @media print, оптимізація бандлу',
        mainChallenge: 'Кросбраузерна стабільність, зменшення часу завантаження та обробка помилок зовнішніх API.'
      }
    ],
    'AI Engineer': [
      {
        id: 'proj_ai_1',
        title: 'Корпоративний RAG-копілот по базі внутрішніх документів',
        businessGoal: 'Скоротити час пошуку відповідей у регламентах із точним цитуванням джерел.',
        stackOrData: 'Gemini / LLM API, Vector DB (pgvector), Hybrid Search, Reranker',
        mainChallenge: 'Боротьба з галюцинаціями, оптимальний chunking/overlap та оцінка Faithfulness.'
      },
      {
        id: 'proj_ai_2',
        title: 'Мультиагентний екстрактор структурованих даних (JSON Pipelines)',
        businessGoal: 'Автоматично перетворювати довільні заявки, резюме й документи у валідний JSON.',
        stackOrData: 'LLM Structured Outputs, JSON Schema, Python/Node.js, fallback-валідація',
        mainChallenge: 'Детермінованість відповідей (temperature), контроль вартості токенів та обробка edge cases.'
      },
      {
        id: 'proj_ai_3',
        title: 'Голосовий AI-асистент із розпізнаванням доменної термінології',
        businessGoal: 'Автоматизувати первинний скринінг і підтримку клієнтів у голосовому форматі.',
        stackOrData: 'STT/TTS, мультимодальний Gemini Audio, низьколатентний стримінг',
        mainChallenge: 'Точність розпізнавання технічних термінів, мінімізація затримки відповіді та контроль контексту.'
      }
    ]
  };

  const projects = fallbackProjectsByTrack[track] || fallbackProjectsByTrack['Fullstack Developer'];
  const weakTopics = userSkills
    .filter((s) => s.effectiveStatus !== 'verified')
    .slice(0, 3)
    .map((s) => s.skillName);

  return {
    dossier: {
      companyName: effectiveCompany,
      // Чесні null (відображаються як N/A в UI — нічого не вигадуємо без достовірних даних!)
      companyProfile: {
        companyOverview: null,
        domain: vacancy?.track ? `${vacancy.track} (за описом вакансії)` : null,
        techStackAndCulture: null,
        typicalInterviewFormat: cleanNotes
          ? 'Вказано у ваших нотатках із попереднього етапу — перевірте й уточніть нижче'
          : null,
        interviewerSpecialization: effectiveInterviewer || null,
        openSourceInsights: null
      },
      possibleProjects: projects,
      priorityTopics: [
        ...focusedSkillNames.slice(0, 5),
        'Практичний кейс та захист архітектурних компромісів'
      ],
      pitchOptions: [
        `Фокус на результатах: «Я спеціалізуюсь на ${track} (${user?.seniority || 'Junior/Middle'}), маю практично підтверджені навички у ${verifiedList.slice(0, 2).join(', ') || track} і зосереджуюсь на вимірюваному впливі рішень на бізнес-метрики».`,
        `Фокус на проєкті: «У своєму профільному проєкті я проєктувала клієнт-серверну архітектуру, алгоритми обробки даних та інтеграцію LLM — готова детальніше розібрати технічні компроміси й уроки».`,
        `Фокус на ролі «${vacancy?.title || track}»: «Мене зацікавили саме задачі вашої команди у напрямі ${projects[0].title}, бо вони перетинаються з моїм досвідом і дозволяють швидко принести користь».`
      ],
      trapQuestions: [
        weakTopics.length > 0
          ? `У вашому профілі скіли (${weakTopics.join(', ')}) ще не верифіковані вище 75% — інтерв'юер може дати прискіпливе практичне питання саме на їхні edge cases.`
          : 'Інтерв\'юер може попросити пояснити вибір конкретної архітектури або метрики «з нуля» без посилання на готові бібліотеки.',
        cleanNotes
          ? 'З огляду на ваші нотатки з попередньої співбесіди, будьте готові до уточнюючих питань саме по зазначених рекрутером акцентах.'
          : 'Будьте готові відповісти: «Який найскладніший баг або невдале рішення було у вашому останньому проєкті та як ви його виправили?»',
        `У контексті проєкту «${projects[0].title}»: як ви виміряєте успіх рішення у продакшені та що робитимете при деградації якості даних / навантаження?`
      ]
    },
    engine: 'honest-fallback-na'
  };
}
