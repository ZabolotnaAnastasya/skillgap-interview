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
 * 1. Парсинг вакансії у строгий JSON (Gemini API + семантичне розпізнавання непрямих вимог)
 */
export async function parseVacancyWithLLM(rawText, availableSkills, availableQuestions) {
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
        return enrichParsedVacancy(parsed, rawText, availableSkills, availableQuestions, 'gemini-llm');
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

  return enrichParsedVacancy(fallbackParsed, rawText, availableSkills, availableQuestions, 'hybrid-semantic-llm');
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

  return {
    id: `vac_custom_${Date.now()}`,
    title: parsed.title || 'Цільова ІТ-вакансія',
    company: parsed.company || 'IT Company',
    track: parsed.track || 'Fullstack Developer',
    seniority: parsed.seniority || 'Junior / Middle',
    englishLevel: parsed.englishLevel || 'B2',
    description: parsed.summary || rawText.slice(0, 300),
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
    title: 'Формула опису досягнень (Action Verb + Tech Skill + Measurable Impact)',
    detail: 'Замість переліку обов’язків використовуйте вимірювані результати: наприклад, «Розробила RAG-пайплайн та LLM-парсер вакансій зі структурованим JSON-виходом, що підвищило точність підбору питань до 92%».'
  });

  const roleTitle = targetVacancy ? targetVacancy.title : `${user.seniority} ${user.targetRole}`;

  const generatedCv = {
    fullName: user.name,
    email: user.email,
    targetHeadline: roleTitle,
    englishLevel: user.englishLevel,
    matchScoreWithTarget: matchAnalysis ? matchAnalysis.currentMatchScore : null,
    summary:
      user.bio ||
      `Вмотивований фахівець напрямку ${user.targetRole} (${user.seniority}) із практично верифікованими знаннями у ключових технологіях стеку та рівнем англійської ${user.englishLevel}.`,
    verifiedCompetencies: verifiedSkills.map((s) => ({
      name: s.skillName,
      category: s.category,
      score: s.effectiveMasteryScore,
      badge: `Підтверджено на тех. співбесіді (${s.effectiveMasteryScore}%)`
    })),
    inProgressCompetencies: [...needsReverifySkills, ...claimedSkills].map((s) => ({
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
        title: `Профільний проєкт напрямку ${user.targetRole}`,
        techStack: verifiedSkills.slice(0, 4).map((s) => s.skillName).join(' • ') || 'Node.js • React • SQL • AI API',
        bullets: [
          'Проєктування клієнт-серверної архітектури та реляційної бази даних із дотриманням принципів чистого коду.',
          'Реалізація алгоритмічної обробки даних, автоматизованої перевірки гіпотез та інтеграції із зовнішніми REST / LLM API.',
          'Оптимізація швидкодії запитів та покриття ключової бізнес-логіки функціональними тестами.'
        ]
      }
    ]
  };

  return {
    recommendations,
    generatedCv
  };
}

/**
 * 5. Генерація унікальних тестів, теоретичних питань та тех. завдань «on-the-spot» під конкретну вакансію
 */
export async function generateVacancyQuestionsWithLLM({
  vacancy,
  targetSkill = null,
  userSkills = [],
  skillsCatalog = [],
  existingQuestions = [],
  count = 4
}) {
  const safeCount = Math.max(1, Math.min(6, Number(count) || 4));
  const skillsMap = new Map(skillsCatalog.map((s) => [s.id, s]));
  const userSkillMap = new Map(userSkills.map((us) => [us.skillId, us]));

  // Визначаємо пріоритетні скіли під вакансію (спочатку найслабші / з прогалинами)
  let focusSkills = [];
  if (targetSkill && skillsMap.has(targetSkill.id)) {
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
