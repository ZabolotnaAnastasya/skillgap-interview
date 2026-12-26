/**
 * Початкове наповнення бази даних (Seed Data)
 * Напрямки: Backend Developer, Fullstack Developer, Data Scientist, AI Engineer + IT English
 */

export const SEED_SKILLS = [
  // 1. Backend Developer
  {
    id: 'nodejs_backend',
    name: 'Node.js & Event Loop',
    category: 'Backend',
    description: 'Асинхронна архітектура Node.js, Event Loop, потоки (Streams), обробка помилок та масштабування.',
    approvalThreshold: 75,
    baseDecayRate: 0.0042
  },
  {
    id: 'sql_postgres',
    name: 'SQL & PostgreSQL Optimization',
    category: 'Backend',
    description: 'Реляційне моделювання, індекси (B-Tree, GIN), транзакції ACID, рівень ізоляції та оптимізація складних JOIN/CTE.',
    approvalThreshold: 75,
    baseDecayRate: 0.0040
  },
  {
    id: 'rest_microservices',
    name: 'REST API & Архітектура Мікросервісів',
    category: 'Backend',
    description: 'Проєктування ідемпотентних REST API, автентифікація JWT/OAuth2, кешування (Redis) та міжсервісна взаємодія.',
    approvalThreshold: 75,
    baseDecayRate: 0.0045
  },

  // 2. Fullstack Developer
  {
    id: 'react_frontend',
    name: 'React & State Management',
    category: 'Fullstack',
    description: 'Життєвий цикл компонентів, хуки (useMemo, useCallback, useEffect), оптимізація рендерингу та архітектура SPA.',
    approvalThreshold: 75,
    baseDecayRate: 0.0045
  },
  {
    id: 'typescript_js',
    name: 'JavaScript & TypeScript Core',
    category: 'Fullstack',
    description: 'Замикання (Closures), прототипне наслідування, типізація Generics, Utility Types та асинхронність (Promises).',
    approvalThreshold: 75,
    baseDecayRate: 0.0038
  },
  {
    id: 'css_layout',
    name: 'Modern CSS (Flexbox, Grid & Паралакс)',
    category: 'Fullstack',
    description: 'Адаптивна верстка на Flexbox та CSS Grid, стек контекстів (z-index), анімації та оптимізація продуктивності рендеру.',
    approvalThreshold: 75,
    baseDecayRate: 0.0040
  },

  // 3. Data Scientist
  {
    id: 'python_data',
    name: 'Python, Pandas & Векторні обчислення',
    category: 'Data Science',
    description: 'Обробка датасетів у Pandas/NumPy, векторизація операцій, очищення пропусків та агрегація часових рядів.',
    approvalThreshold: 75,
    baseDecayRate: 0.0043
  },
  {
    id: 'ml_algorithms',
    name: 'Machine Learning & Валідація моделей',
    category: 'Data Science',
    description: 'Градієнтний бустинг, регуляризація (L1/L2), боротьба з перенавчанням, метрики ROC-AUC, Precision/Recall, F1.',
    approvalThreshold: 75,
    baseDecayRate: 0.0048
  },
  {
    id: 'stats_probability',
    name: 'Статистика, A/B-тести та Ймовірність',
    category: 'Data Science',
    description: 'Перевірка статистичних гіпотез, p-value, довірчі інтервали, теорема Баєса та розподіли випадкових величин.',
    approvalThreshold: 75,
    baseDecayRate: 0.0050
  },

  // 4. AI Engineer
  {
    id: 'llm_prompt_eng',
    name: 'LLM Engineering & Structured Outputs',
    category: 'AI Engineering',
    description: 'Робота з великими мовними моделями (Gemini/GPT), системні промпти, JSON Schema, Function Calling та контроль галюцинацій.',
    approvalThreshold: 75,
    baseDecayRate: 0.0046
  },
  {
    id: 'rag_vector_db',
    name: 'RAG-пайплайни та Векторні БД',
    category: 'AI Engineering',
    description: 'Семантичний пошук, ембеддинги, стратегії чанкінгу (Chunking), Cosine Similarity, Hybrid Search та Reranking.',
    approvalThreshold: 75,
    baseDecayRate: 0.0048
  },
  {
    id: 'deep_learning_nlp',
    name: 'Deep Learning & Архітектура Трансформерів',
    category: 'AI Engineering',
    description: 'Механізм Self-Attention, токенізація, Fine-tuning (LoRA/QLoRA), функції втрат та оцінка генеративних моделей.',
    approvalThreshold: 75,
    baseDecayRate: 0.0052
  },

  // 5. Наскрізний модуль: IT English
  {
    id: 'it_english',
    name: 'IT English (Technical & Interview Communication)',
    category: 'IT English',
    description: 'Технічна англійська для проходження співбесід: пояснення архітектури, граматичні конструкції та професійна лексика.',
    approvalThreshold: 75,
    baseDecayRate: 0.0035
  }
];

export const SEED_QUESTIONS = [
  // ==================== NODE.JS & BACKEND ====================
  {
    id: 'q_node_test_1',
    skillId: 'nodejs_backend',
    type: 'test',
    difficulty: 2,
    title: 'Пріоритет черг у Event Loop (Microtasks vs Macrotasks)',
    prompt: 'У якому порядку виконаються колбеки в Node.js: setTimeout(fn, 0), Promise.resolve().then(fn) та process.nextTick(fn)?',
    hint: 'Згадай, що черга nextTick обробляється одразу після поточної операції, перед мікрозадачами Promise, а таймери належать до фази macrotasks.',
    options: [
      'setTimeout -> Promise.then -> process.nextTick',
      'process.nextTick -> Promise.then -> setTimeout',
      'Promise.then -> process.nextTick -> setTimeout',
      'Порядок залежить від завантаженості CPU'
    ],
    correctOption: 1,
    expectedConcepts: ['process.nextTick', 'Microtask queue', 'Promises', 'Timers phase'],
    subtopic: 'Черги мікрозадач та фази Event Loop'
  },
  {
    id: 'q_node_theory_1',
    skillId: 'nodejs_backend',
    type: 'theory',
    difficulty: 2,
    title: 'Масштабування CPU-інтенсивних задач у Node.js',
    prompt: 'Поясніть, чому важкі синхронні обчислення блокують сервер Node.js і які механізми використовують для їх винесення без блокування основного потоку.',
    hint: 'Згадай однопотоковість Event Loop, пул потоків libuv, модуль worker_threads або виділення окремого сервісу/черги повідомлень.',
    expectedConcepts: ['Event Loop', 'Блокування потоку', 'Worker Threads', 'Cluster / Child Process', 'Асинхронна черга'],
    referenceSolution: 'Оскільки JavaScript у Node.js виконується в одному основному потоці Event Loop, важкі обчислення блокують обробку нових вхідних HTTP-запитів. Для вирішення використовують модуль worker_threads (паралельне виконання JS із спільною пам’яттю SharedArrayBuffer), процеси child_process/cluster або винесення задачі у фоновий воркер через чергу (BullMQ/RabbitMQ).',
    subtopic: 'Worker Threads та неблокуюча обробка'
  },
  {
    id: 'q_node_coding_1',
    skillId: 'nodejs_backend',
    type: 'coding',
    difficulty: 3,
    title: 'Реалізація Rate Limiter (обмежувача запитів) у пам’яті',
    prompt: 'Напишіть функцію isAllowed(userId, limit, windowMs), яка дозволяє користувачу не більше ніж limit запитів за інтервал часу windowMs (у мілісекундах) і повертає true або false.',
    hint: 'Зберігай у Map масив часових міток (timestamps) для кожного userId і фільтруй ті, що старші за (now - windowMs).',
    expectedConcepts: ['Map / Кеш за ключем', 'Фільтрація часового вікна', 'Перевірка ліміту', 'Повернення boolean'],
    starterCode: `const requestsMap = new Map();\n\nfunction isAllowed(userId, limit = 5, windowMs = 60000) {\n  const now = Date.now();\n  // Ваш код тут\n}`,
    referenceSolution: `const requestsMap = new Map();\n\nfunction isAllowed(userId, limit = 5, windowMs = 60000) {\n  const now = Date.now();\n  const timestamps = (requestsMap.get(userId) || []).filter(ts => now - ts < windowMs);\n  if (timestamps.length >= limit) {\n    requestsMap.set(userId, timestamps);\n    return false;\n  }\n  timestamps.push(now);\n  requestsMap.set(userId, timestamps);\n  return true;\n}`,
    subtopic: 'Sliding Window Rate Limiting'
  },

  // ==================== SQL & POSTGRESQL ====================
  {
    id: 'q_sql_test_1',
    skillId: 'sql_postgres',
    type: 'test',
    difficulty: 2,
    title: 'Складений B-Tree індекс у PostgreSQL',
    prompt: 'У таблиці створено індекс CREATE INDEX idx_orders ON orders (user_id, created_at). Для якого з наведених запитів цей індекс буде найменш ефективним без додаткових індексів?',
    hint: 'B-Tree індекс працює зліва направо за префіксним принципом (Leftmost Prefix Rule).',
    options: [
      'WHERE user_id = 42 AND created_at > NOW() - INTERVAL \'7 days\'',
      'WHERE user_id = 42',
      'WHERE created_at > NOW() - INTERVAL \'7 days\' (без умови на user_id)',
      'WHERE user_id = 10 ORDER BY created_at DESC'
    ],
    correctOption: 2,
    expectedConcepts: ['B-Tree', 'Leftmost prefix', 'Composite index', 'Seq Scan'],
    subtopic: 'Складені індекси та правило лівого префікса'
  },
  {
    id: 'q_sql_theory_1',
    skillId: 'sql_postgres',
    type: 'theory',
    difficulty: 2,
    title: 'Транзакції ACID та проблема N+1 запитів',
    prompt: 'Поясніть суть властивостей ACID у реляційних БД та опишіть, як виникає і як вирішується проблема N+1 запитів у бекенд-застосунках.',
    hint: 'Розшифруй Atomicity, Consistency, Isolation, Durability, а для N+1 згадай різницю між циклом запитів та одним JOIN або IN (...).',
    expectedConcepts: ['Atomicity', 'Isolation', 'Durability', 'JOIN / Eager Loading', 'N+1 Query Problem'],
    referenceSolution: 'ACID гарантує атомарність (все або нічого), узгодженість станів, ізольованість паралельних транзакцій та довговічність після коміту. Проблема N+1 виникає, коли після 1 запиту списку сутностей виконується N додаткових запитів у циклі для пов’язаних даних; вирішується через SQL JOIN або пакетне завантаження WHERE id IN (...).',
    subtopic: 'Транзакції ACID та оптимізація вибірок'
  },
  {
    id: 'q_sql_coding_1',
    skillId: 'sql_postgres',
    type: 'coding',
    difficulty: 3,
    title: 'Пошук дублікатів та агрегація за допомогою GROUP BY / HAVING',
    prompt: 'Напишіть SQL-запит до таблиці candidates (id, email, score, track), який знаходить усі ролі (track), де середній бал (score) більший або рівний 75, і виводить track, кількість кандидатів та середній бал за спаданням.',
    hint: 'Використай GROUP BY track, агрегатні функції COUNT(*), AVG(score) та фільтрацію груп через HAVING AVG(score) >= 75.',
    expectedConcepts: ['SELECT', 'AVG', 'COUNT', 'GROUP BY', 'HAVING', 'ORDER BY'],
    starterCode: `-- Таблиця: candidates(id, email, score, track)\nSELECT \n  -- Ваш SQL-запит тут\nFROM candidates\n`,
    referenceSolution: `SELECT track, COUNT(*) AS candidate_count, ROUND(AVG(score), 2) AS avg_score\nFROM candidates\nGROUP BY track\nHAVING AVG(score) >= 75\nORDER BY avg_score DESC;`,
    subtopic: 'Агрегація даних з GROUP BY та HAVING'
  },

  // ==================== REST API & MICROSERVICES ====================
  {
    id: 'q_rest_test_1',
    skillId: 'rest_microservices',
    type: 'test',
    difficulty: 1,
    title: 'Ідемпотентність HTTP-методів',
    prompt: 'Який із перелічених HTTP-методів НЕ є ідемпотентним за специфікацією HTTP?',
    hint: 'Повторний виклик ідемпотентного методу з тими самими параметрами залишає ресурс в однаковому стані.',
    options: ['GET', 'PUT', 'POST', 'DELETE'],
    correctOption: 2,
    expectedConcepts: ['Idempotency', 'POST vs PUT', 'HTTP Methods'],
    subtopic: 'Семантика та ідемпотентність HTTP-методів'
  },
  {
    id: 'q_rest_theory_1',
    skillId: 'rest_microservices',
    type: 'theory',
    difficulty: 2,
    title: 'Стратегії кешування та інвалідації (Cache-Aside vs Write-Through)',
    prompt: 'Поясніть, як працює патерн кешування Cache-Aside (наприклад, з Redis) і як уникнути проблеми застарілих даних (Stale Data).',
    hint: 'Опиши шлях читання (перевірка кешу -> при промаху читання з БД -> запис у кеш із TTL) та інвалідацію при оновленні.',
    expectedConcepts: ['Cache Miss / Hit', 'TTL (Time-To-Live)', 'Інвалідація кешу', 'Redis', ' Консистентність'],
    referenceSolution: 'У патерні Cache-Aside додаток спочатку шукає дані в Redis. Якщо стався Cache Miss, дані читаються з основної БД і зберігаються в кеш із заданим TTL. При оновленні запису в БД кеш-ключ видаляється (інвалідується) або оновлюється, щоб уникнути Stale Data.',
    subtopic: 'Кешування у розподілених системах'
  },
  {
    id: 'q_rest_coding_1',
    skillId: 'rest_microservices',
    type: 'coding',
    difficulty: 2,
    title: 'Middleware авторизації та перевірки ролі в Express',
    prompt: 'Напишіть функцію Express middleware requireRole(allowedRole), яка перевіряє об’єкт req.user: якщо користувача немає — повертає 401, якщо його роль не збігається з allowedRole — 403, інакше викликає next().',
    hint: 'Не забудь повернути функцію (req, res, next) => { ... } і використати res.status(401).json(...) та res.status(403).json(...).',
    expectedConcepts: ['Higher-order middleware', '401 Unauthorized', '403 Forbidden', 'next()'],
    starterCode: `function requireRole(allowedRole) {\n  return (req, res, next) => {\n    // Ваш код тут\n  };\n}`,
    referenceSolution: `function requireRole(allowedRole) {\n  return (req, res, next) => {\n    if (!req.user) {\n      return res.status(401).json({ error: 'Unauthorized' });\n    }\n    if (req.user.role !== allowedRole) {\n      return res.status(403).json({ error: 'Forbidden' });\n    }\n    next();\n  };\n}`,
    subtopic: 'RBAC та Express Middleware'
  },

  // ==================== FULLSTACK: REACT & TS & CSS ====================
  {
    id: 'q_react_test_1',
    skillId: 'react_frontend',
    type: 'test',
    difficulty: 2,
    title: 'Запобігання зайвим рендерам та мемоізація в React',
    prompt: 'Яка основна різниця між хуками useMemo та useCallback у React?',
    hint: 'Один кешує результат обчислення функції, а інший — саме посилання на функцію між рендерами.',
    options: [
      'useMemo працює лише з примітивами, а useCallback — з об’єктами',
      'useMemo кешує обчислене значення, а useCallback кешує посилання на саму функцію',
      'useCallback викликається до монтування DOM, а useMemo — після',
      'Між ними немає різниці, це аліаси'
    ],
    correctOption: 1,
    expectedConcepts: ['useMemo', 'useCallback', 'Referential equality', 'Re-render optimization'],
    subtopic: 'Мемоізація та оптимізація рендерингу React'
  },
  {
    id: 'q_react_theory_1',
    skillId: 'react_frontend',
    type: 'theory',
    difficulty: 2,
    title: 'Віртуальний DOM (Virtual DOM) та алгоритм Reconciliation',
    prompt: 'Поясніть, навіщо в React використовується ключовий атрибут key при рендерингу списків і що відбувається, якщо замість унікального id використовувати індекс масиву при динамічному сортуванні чи видаленні.',
    hint: 'Згадай, як React порівнює старе і нове дерево елементів (Diffing) і як зміщення індексів призводить до плутанини внутрішнього стану компонентів.',
    expectedConcepts: ['Reconciliation', 'Virtual DOM Diffing', 'Унікальний key', 'Зміщення індексів масиву', 'Некоректний стан інпутів'],
    referenceSolution: 'React використовує key для ідентифікації елементів між рендерами під час узгодження (Reconciliation). Якщо використати індекс масиву при видаленні або вставці елемента на початок, індекси всіх наступних елементів змістяться, що призведе до зайвих перемальовувань і помилкового збереження локального стану (state) у сусідніх компонентах.',
    subtopic: 'Reconciliation та робота зі списками'
  },
  {
    id: 'q_react_coding_1',
    skillId: 'react_frontend',
    type: 'coding',
    difficulty: 2,
    title: 'Кастомний хук або функція Debounce для пошукового поля',
    prompt: 'Реалізуйте функцію debounce(fn, delay), яка відкладає виклик функції fn на delay мілісекунд і скидає попередній таймер, якщо виклик повторився раніше.',
    hint: 'Зберігай timerId у замиканні (closure), очищай його через clearTimeout(timerId) і запускай новий setTimeout.',
    expectedConcepts: ['Closure (замикання)', 'clearTimeout', 'setTimeout', 'Передача аргументів (...args)'],
    starterCode: `function debounce(fn, delay = 300) {\n  let timerId;\n  // Ваш код тут\n}`,
    referenceSolution: `function debounce(fn, delay = 300) {\n  let timerId;\n  return function (...args) {\n    clearTimeout(timerId);\n    timerId = setTimeout(() => fn.apply(this, args), delay);\n  };\n}`,
    subtopic: 'Оптимізація частоти подій (Debounce)'
  },
  {
    id: 'q_ts_test_1',
    skillId: 'typescript_js',
    type: 'test',
    difficulty: 2,
    title: 'Замикання (Closures) та область видимості в JavaScript',
    prompt: 'Що таке замикання (Closure) у JavaScript?',
    hint: 'Це комбінація функції та лексичного оточення, у якому ця функція була оголошена.',
    options: [
      'Механізм автоматичного прибирання сміття після завершення функції',
      'Здатність функції запам’ятовувати і мати доступ до змінних своєї зовнішньої лексичної області видимості навіть після завершення зовнішньої функції',
      'Заборона змінювати властивості об’єкта через Object.freeze()',
      'Спеціальний синтаксис приватних полів класу через символ #'
    ],
    correctOption: 1,
    expectedConcepts: ['Lexical Environment', 'Scope Chain', 'Closure'],
    subtopic: 'Лексичне оточення та замикання'
  },
  {
    id: 'q_css_test_1',
    skillId: 'css_layout',
    type: 'test',
    difficulty: 1,
    title: 'Одновимірна та двовимірна розкладка: Flexbox vs CSS Grid',
    prompt: 'Яка властивість CSS Grid дозволяє створити адаптивну сітку карток, що автоматично переносяться без медіа-запитів із мінімальною шириною картки 260px?',
    hint: 'Згадай комбінацію repeat(), auto-fit або auto-fill та функції minmax().',
    options: [
      'grid-template-columns: repeat(auto-fit, minmax(260px, 1fr))',
      'display: flex; flex-wrap: nowrap;',
      'grid-auto-flow: column dense;',
      'justify-content: space-between;'
    ],
    correctOption: 0,
    expectedConcepts: ['CSS Grid', 'auto-fit', 'minmax', 'Responsive layout'],
    subtopic: 'Адаптивні сітки на CSS Grid'
  },

  // ==================== DATA SCIENCE ====================
  {
    id: 'q_ds_test_1',
    skillId: 'ml_algorithms',
    type: 'test',
    difficulty: 2,
    title: 'Оцінка класифікатора на незбалансованих даних (Imbalanced Dataset)',
    prompt: 'У задачі виявлення шахрайства (99.5% легітимних транзакцій і 0.5% шахрайських) модель завжди передбачає клас 0. Якою буде метрика Accuracy і чому вона не підходить?',
    hint: 'Порахуй частку правильних відповідей серед усіх транзакцій і згадай про Precision, Recall та PR-AUC.',
    options: [
      'Accuracy буде 50%, бо модель вгадує лише один клас із двох',
      'Accuracy буде 99.5%, але Recall для класу шахрайства дорівнюватиме 0 — потрібно використовувати Precision, Recall, F1 та PR-AUC',
      'Accuracy буде 0.5%, тому потрібно збільшити learning rate',
      'Для незбалансованих класів підходить тільки метрика R2'
    ],
    correctOption: 1,
    expectedConcepts: ['Class Imbalance', 'Precision & Recall', 'F1-score', 'PR-AUC'],
    subtopic: 'Метрики якості при дисбалансі класів'
  },
  {
    id: 'q_ds_theory_1',
    skillId: 'ml_algorithms',
    type: 'theory',
    difficulty: 2,
    title: 'Перенавчання (Overfitting), регуляризація L1/L2 та Data Leakage',
    prompt: 'Поясніть, що таке витік даних (Data Leakage) під час підготовки ознак та чим відрізняється L1 (Lasso) регуляризація від L2 (Ridge).',
    hint: 'Згадай, чому StandardScaler/TargetEncoding потрібно навчати (fit) виключно на train-вибірці, та як L1 зануляє ваги неважливих ознак.',
    expectedConcepts: ['Data Leakage', 'Train/Test Split', 'L1 Lasso (відбір ознак / розрідженість)', 'L2 Ridge (штраф за квадрат ваг)', 'Overfitting'],
    referenceSolution: 'Data Leakage виникає, коли інформація з тестової вибірки або майбутнього потрапляє у процес навчання (наприклад, нормалізація до розбиття на train/test). L1-регуляризація додає штраф, пропорційний модулю ваг, що дозволяє зануляти неінформативні ознаки (Feature Selection), тоді як L2 штрафує квадрати ваг, рівномірно зменшуючи їх величину.',
    subtopic: 'Регуляризація та запобігання Data Leakage'
  },
  {
    id: 'q_ds_coding_1',
    skillId: 'python_data',
    type: 'coding',
    difficulty: 2,
    title: 'Розрахунок метрики F1-Score та фільтрація викидів за IQR',
    prompt: 'Напишіть функцію calcF1Score(tp, fp, fn), яка обчислює точність (Precision), повноту (Recall) та гармонійне середнє F1-score (округлене до 4 знаків). Якщо знаменник дорівнює 0, поверніть 0.',
    hint: 'Precision = TP / (TP + FP), Recall = TP / (TP + FN), F1 = 2 * P * R / (P + R).',
    expectedConcepts: ['Precision', 'Recall', 'Harmonic Mean (F1)', 'Захист від ділення на нуль'],
    starterCode: `function calcF1Score(tp, fp, fn) {\n  // Розрахуйте precision, recall та f1\n}`,
    referenceSolution: `function calcF1Score(tp, fp, fn) {\n  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;\n  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;\n  if (precision + recall === 0) return 0;\n  const f1 = (2 * precision * recall) / (precision + recall);\n  return Number(f1.toFixed(4));\n}`,
    subtopic: 'Математичний розрахунок метрик класифікації'
  },
  {
    id: 'q_stats_test_1',
    skillId: 'stats_probability',
    type: 'test',
    difficulty: 2,
    title: 'Інтерпретація p-value в A/B тестуванні',
    prompt: 'Під час A/B тестування нової рекомендаційної системи отримано p-value = 0.02 при рівні значущості alpha = 0.05. Який висновок є статистично коректним?',
    hint: 'Порівняй p-value з рівнем значущості alpha щодо нульової гіпотези H0 (про відсутність різниці).',
    options: [
      'Імовірність того, що нульова гіпотеза істинна, становить рівно 2%',
      'Оскільки p-value < alpha, ми відхиляємо нульову гіпотезу H0 — різниця між групами є статистично значущою',
      'Тест потрібно зупинити, бо дані пошкоджені',
      'Конверсія зросла рівно на 2%'
    ],
    correctOption: 1,
    expectedConcepts: ['Null Hypothesis H0', 'p-value', 'Significance level alpha', 'Statistical significance'],
    subtopic: 'Перевірка статистичних гіпотез та A/B тести'
  },

  // ==================== AI ENGINEER ====================
  {
    id: 'q_ai_test_1',
    skillId: 'rag_vector_db',
    type: 'test',
    difficulty: 2,
    title: 'Пошук за косинусною подібністю та Chunking у RAG',
    prompt: 'Чому в RAG-архітектурі часто комбінують векторний пошук (Dense Retrieval за ембеддингами) із ключовим пошуком BM25 (Hybrid Search)?',
    hint: 'Векторні ембеддинги чудово вловлюють семантику, але можуть помилятися на точних артикулах, назвах функцій чи абревіатурах.',
    options: [
      'Тому що векторні бази даних не підтримують збереження тексту довше 100 символів',
      'Векторний пошук знаходить семантичну близькість, а BM25 забезпечує точний збіг специфічних термінів, ідентифікаторів та назв API',
      'BM25 автоматично навчає ваги LLM під час кожного запиту',
      'Hybrid Search зменшує розмір контекстного вікна моделі вдвічі'
    ],
    correctOption: 1,
    expectedConcepts: ['Dense Embeddings', 'BM25 / Lexical Search', 'Hybrid Search', 'Reranking'],
    subtopic: 'Гібридний пошук (Hybrid Search) та RAG'
  },
  {
    id: 'q_ai_theory_1',
    skillId: 'rag_vector_db',
    type: 'theory',
    difficulty: 3,
    title: 'Проєктування надійного RAG-пайплайну та боротьба з галюцинаціями',
    prompt: 'Опишіть повний цикл роботи RAG-системи (від завантаження документів до генерації відповіді) та вкажіть основні способи зменшення галюцинацій LLM.',
    hint: 'Згадай етапи: Chunking з перекриттям (overlap), генерація Embeddings, пошук Top-K у векторній БД, Reranking, Grounding промпту з цитуванням джерел та низьку температуру.',
    expectedConcepts: ['Chunking & Overlap', 'Embeddings', 'Vector Similarity (Cosine)', 'Reranker', 'Grounded Prompting / Citations', 'Temperature'],
    referenceSolution: 'Документи розбиваються на чанки з перекриттям (overlap), перетворюються на векторні ембеддинги та індексуються у векторній БД. При запиті користувача шукаються Top-K релевантних фрагментів (часто з Hybrid Search і Cross-Encoder Reranker). Для запобігання галюцинаціям у системному промпті вимагають відповідати виключно на основі наданого контексту з цитуванням джерел та знижують temperature.',
    subtopic: 'Архітектура RAG та запобігання галюцинаціям'
  },
  {
    id: 'q_ai_coding_1',
    skillId: 'rag_vector_db',
    type: 'coding',
    difficulty: 2,
    title: 'Обчислення Косинусної Подібності (Cosine Similarity) двох векторів ембеддингів',
    prompt: 'Напишіть функцію cosineSimilarity(vecA, vecB), яка обчислює косинусну подібність між двома числовими векторами однакової довжини: (A · B) / (||A|| * ||B||).',
    hint: 'Порахуй скалярний добуток (dotProduct) та норми кожного вектора Math.sqrt(sum(x * x)).',
    expectedConcepts: ['Dot product (скалярний добуток)', 'L2 Norm (евклідова норма)', 'Ділення на добуток норм'],
    starterCode: `function cosineSimilarity(vecA, vecB) {\n  // Ваш код тут\n}`,
    referenceSolution: `function cosineSimilarity(vecA, vecB) {\n  let dot = 0, normA = 0, normB = 0;\n  for (let i = 0; i < vecA.length; i++) {\n    dot += vecA[i] * vecB[i];\n    normA += vecA[i] * vecA[i];\n    normB += vecB[i] * vecB[i];\n  }\n  if (normA === 0 || normB === 0) return 0;\n  return Number((dot / (Math.sqrt(normA) * Math.sqrt(normB))).toFixed(4));\n}`,
    subtopic: 'Векторна математика та Cosine Similarity'
  },
  {
    id: 'q_llm_test_1',
    skillId: 'llm_prompt_eng',
    type: 'test',
    difficulty: 2,
    title: 'Гарантований формат відповіді LLM (Structured Outputs / JSON Schema)',
    prompt: 'Який підхід найбільш надійно гарантує, що LLM поверне валідний об’єкт JSON із чітко визначеними полями та типами для парсера вакансій?',
    hint: 'Просте прохання в тексті промпту може іноді додавати зайвий markdown-текст навколо JSON.',
    options: [
      'Встановити параметр temperature = 2.0',
      'Використати режим Structured Outputs (responseSchema / responseMimeType: "application/json") із валідацією схеми',
      'Повторити слово JSON у промпті 10 разів капсом',
      'Обрізати відповідь моделі до перших 50 токенів'
    ],
    correctOption: 1,
    expectedConcepts: ['Structured Outputs', 'JSON Schema', 'Constrained Decoding'],
    subtopic: 'Structured JSON Outputs та інтеграція LLM в API'
  },
  {
    id: 'q_dl_test_1',
    skillId: 'deep_learning_nlp',
    skill_id: 'deep_learning_nlp',
    type: 'test',
    difficulty: 3,
    title: 'Механізм Scaled Dot-Product Attention у Трансформерах',
    prompt: 'Для чого у формулі Attention(Q, K, V) = softmax((Q * K^T) / sqrt(d_k)) * V скалярний добуток ділять на корінь із розмірності ключа sqrt(d_k)?',
    hint: 'При великих значеннях d_k скалярний добуток стає занадто великим за модулем, що заганяє softmax у зони з малими градієнтами.',
    options: [
      'Щоб зменшити кількість параметрів лінійного шару вдвічі',
      'Щоб уникнути занадто великих значень скалярного добутку, при яких функція softmax насичується і градієнти затухають',
      'Для автоматичного видалення стоп-слів із тексту',
      'Щоб замінити матричне множення на додавання'
    ],
    correctOption: 1,
    expectedConcepts: ['Self-Attention', 'Softmax saturation', 'Vanishing gradients', 'Scaling factor sqrt(d_k)'],
    subtopic: 'Архітектура Transformer та Self-Attention'
  },

  // ==================== IT ENGLISH ====================
  {
    id: 'q_eng_test_1',
    skillId: 'it_english',
    type: 'english_test',
    difficulty: 2,
    title: 'IT English: Пояснення архітектурного рішення на співбесіді',
    prompt: 'Оберіть граматично та стилістично правильний варіант для технічної співбесіди: "If we ___ a message queue here, the service ___ resilient to traffic spikes."',
    hint: 'Це Second Conditional для опису гіпотетичного архітектурного покращення системи.',
    options: [
      'will introduce / would become',
      'introduced / would become',
      'introduce / would have become',
      'had introduced / will become'
    ],
    correctOption: 1,
    expectedConcepts: ['Second Conditional', 'Architectural trade-offs', 'Resilience to traffic spikes'],
    subtopic: 'Умовні речення (Conditionals) при обговоренні System Design'
  },
  {
    id: 'q_eng_test_2',
    skillId: 'it_english',
    type: 'english_test',
    difficulty: 2,
    title: 'IT English: Технічна лексика (Bottleneck & Latency)',
    prompt: 'Яке слово найкраще доповнює речення: "After profiling the database queries, we identified that unindexed foreign keys were the main performance ___."',
    hint: 'Термін, що означає «вузьке місце» системи, яке обмежує загальну пропускну здатність.',
    options: ['overhead', 'bottleneck', 'throughput', 'deprecation'],
    correctOption: 1,
    expectedConcepts: ['Performance bottleneck', 'Database profiling', 'Throughput vs Latency'],
    subtopic: 'Професійна термінологія продуктивності систем'
  },

  // ==================== ДОПОВНЕННЯ ПОКРИТТЯ УСІХ 13 СКІЛІВ ====================
  {
    id: 'q_ts_theory_1',
    skillId: 'typescript_js',
    type: 'theory',
    difficulty: 2,
    title: 'Generics, Type Narrowing та різниця між type і interface у TypeScript',
    prompt: 'Поясніть, для чого потрібні узагальнення (Generics) у TypeScript і як працює звуження типів (Type Narrowing) за допомогою type guards.',
    hint: 'Згадай повторне використання типізованих функцій/компонент без втрати типів (на відміну від any) та перевірки typeof / instanceof / in.',
    expectedConcepts: ['Generics (<T>)', 'Type safety без any', 'Type Guards (typeof / in)', 'Type Narrowing'],
    referenceSolution: 'Generics (<T>) дозволяють створювати перевикористовувані функції та структури даних із збереженням строгої типізації без використання any. Type Narrowing за допомогою type guards (typeof, instanceof, оператор in або предикати x is Type) звужує union-тип у межах умовної гілки.',
    subtopic: 'Узагальнення (Generics) та Type Narrowing'
  },
  {
    id: 'q_ts_coding_1',
    skillId: 'typescript_js',
    type: 'coding',
    difficulty: 2,
    title: 'Групування масиву об’єктів за ключем (groupBy)',
    prompt: 'Напишіть функцію groupBy(items, key), яка групує масив об’єктів за значенням властивості key та повертає словник { [value]: item[] }.',
    hint: 'Пройдися через reduce або цикл for..of, перевіряючи чи існує вже масив під ключем acc[groupKey].',
    expectedConcepts: ['reduce / цикл', 'Динамічний ключ об’єкта', 'Ініціалізація масиву', 'Повернення словника'],
    starterCode: `function groupBy(items, key) {\n  // Ваш код тут\n}`,
    referenceSolution: `function groupBy(items, key) {\n  return items.reduce((acc, item) => {\n    const groupKey = item[key];\n    if (!acc[groupKey]) acc[groupKey] = [];\n    acc[groupKey].push(item);\n    return acc;\n  }, {});\n}`,
    subtopic: 'Алгоритмічна трансформація колекцій у JS/TS'
  },
  {
    id: 'q_css_theory_1',
    skillId: 'css_layout',
    type: 'theory',
    difficulty: 2,
    title: 'Контекст накладання (Stacking Context) та оптимізація CSS-анімацій',
    prompt: 'Поясніть, чому для плавних анімацій паралаксу рекомендують анімувати transform та opacity замість top/left, і що створює новий Stacking Context.',
    hint: 'Згадай етапи рендерингу браузера: Layout (Reflow) -> Paint -> Composite (GPU).',
    expectedConcepts: ['Composite layer (GPU)', 'Уникнення Layout / Reflow', 'transform та opacity', 'Stacking Context (z-index)'],
    referenceSolution: 'Анімація властивостей top/left викликає перерахунок геометрії (Layout/Reflow) і перемальовку (Paint) на кожному кадрі, тоді як transform та opacity обробляються на етапі Composite за допомогою GPU. Новий Stacking Context створюють, зокрема, position із z-index, opacity < 1 або transform.',
    subtopic: 'Продуктивність рендерингу та GPU-анімації'
  },
  {
    id: 'q_py_test_1',
    skillId: 'python_data',
    type: 'test',
    difficulty: 2,
    title: 'Векторизація в NumPy/Pandas проти Python-циклів',
    prompt: 'Чому векторизовані операції в NumPy/Pandas (наприклад, df["a"] * df["b"]) працюють у десятки разів швидше за цикл df.iterrows()?',
    hint: 'Подумай про інтерпретовані цикли Python проти скомпільованого C-коду над суміжними масивами в пам’яті.',
    options: [
      'Тому що Pandas автоматично запускає код на відеокарті GPU',
      'Операції виконуються у скомпільованому C-коді над суміжними типізованими масивами (SIMD) без накладних витрат циклів Python',
      'Тому що iterrows() видаляє частину рядків під час обходу',
      'Між ними немає різниці у швидкодії'
    ],
    correctOption: 1,
    expectedConcepts: ['Vectorization', 'C-level loops / SIMD', 'Contiguous memory'],
    subtopic: 'Векторизація обчислень у NumPy та Pandas'
  },
  {
    id: 'q_py_theory_1',
    skillId: 'python_data',
    type: 'theory',
    difficulty: 2,
    title: 'Обробка пропущених значень (Missing Values) та викидів у Pandas',
    prompt: 'Опишіть стратегії обробки пропусків (NaN) у табличних даних та поясніть, коли краще використовувати медіану замість середнього значення.',
    hint: 'Згадай чутливість середнього (mean) до екстремальних викидів (outliers) та ризик Data Leakage при імпутації.',
    expectedConcepts: ['Медіана стійка до викидів', 'Імпутація на train-вибірці', 'Категорія Missing / індикатор пропуску', 'IQR / Z-score'],
    referenceSolution: 'Медіану обирають замість середнього при скошеному розподілі або наявності викидів (outliers), оскільки вона не зміщується екстремальними значеннями. Параметри імпутації (медіана/мода) обов’язково обчислюють лише на train-вибірці, а для інформативних пропусків додають бінарну ознаку is_missing.',
    subtopic: 'Очищення даних, імпутація та викиди'
  },
  {
    id: 'q_ml_coding_1',
    skillId: 'ml_algorithms',
    type: 'coding',
    difficulty: 2,
    title: 'Мінімаксна нормалізація ознак (Min-Max Scaling)',
    prompt: 'Напишіть функцію minMaxScale(values), яка масштабує числовий масив у діапазон [0, 1] за формулою (x - min) / (max - min). Якщо всі значення однакові, поверніть масив нулів.',
    hint: 'Знайди Math.min(...values) і Math.max(...values), перевір випадок max === min.',
    expectedConcepts: ['min та max', 'Захист від ділення на нуль (max === min)', 'map нормалізація [0..1]'],
    starterCode: `function minMaxScale(values) {\n  // Ваш код тут\n}`,
    referenceSolution: `function minMaxScale(values) {\n  if (!values.length) return [];\n  const min = Math.min(...values);\n  const max = Math.max(...values);\n  if (max === min) return values.map(() => 0);\n  return values.map((v) => Number(((v - min) / (max - min)).toFixed(4)));\n}`,
    subtopic: 'Масштабування ознак (Feature Scaling)'
  },
  {
    id: 'q_stats_theory_1',
    skillId: 'stats_probability',
    type: 'theory',
    difficulty: 2,
    title: 'Помилки I та II роду (Type I / Type II Errors) та статистична потужність',
    prompt: 'Поясніть різницю між помилками I роду (False Positive, alpha) та II роду (False Negative, beta) в A/B-тестуванні та як розмір вибірки впливає на потужність тесту.',
    hint: 'Помилка I роду — відхилити істинну H0 (хибний успіх фічі), II роду — пропустити реальний ефект.',
    expectedConcepts: ['Type I Error (False Positive / alpha)', 'Type II Error (False Negative / beta)', 'Statistical Power (1 - beta)', 'Розмір вибірки (Sample Size)'],
    referenceSolution: 'Помилка I роду (alpha) — хибне відхилення істинної нульової гіпотези (викотили фічу, яка насправді не дає приросту). Помилка II роду (beta) — не виявили реальний ефект. Статистична потужність (1 - beta, зазвичай 80%) зростає зі збільшенням розміру вибірки та мінімально детектованого ефекту (MDE).',
    subtopic: 'Помилки I/II роду та планування A/B-експериментів'
  },
  {
    id: 'q_llm_theory_1',
    skillId: 'llm_prompt_eng',
    type: 'theory',
    difficulty: 2,
    title: 'Function Calling (Tool Use) та захист від Prompt Injection',
    prompt: 'Поясніть, як працює механізм Function Calling у сучасних LLM (Gemini / OpenAI) і які методи застосовують для захисту від атак Prompt Injection.',
    hint: 'Згадай розділення системних інструкцій і недовірених даних користувача, валідацію параметрів виклику інструментів та принцип найменших привілеїв.',
    expectedConcepts: ['Function Calling / JSON аргументи', 'Розділення System Prompt і User Input', 'Валідація схеми та прав доступу', 'Prompt Injection'],
    referenceSolution: 'При Function Calling модель повертає структурований запит із назвою інструмента та JSON-аргументами, який бекенд валідує і виконує на сервері. Для захисту від Prompt Injection відокремлюють системні інструкції від даних користувача, валідують вихідну схему, обмежують права інструментів і не передають секрети в контекст моделі.',
    subtopic: 'Function Calling та безпека LLM-застосунків'
  },
  {
    id: 'q_llm_coding_1',
    skillId: 'llm_prompt_eng',
    type: 'coding',
    difficulty: 2,
    title: 'Безпечний парсер JSON із відповіді LLM (strip Markdown fences)',
    prompt: 'Напишіть функцію safeParseLlmJson(rawText), яка очищає відповідь LLM від можливих обгорток ```json ... ``` та повертає розпарсений об’єкт або null у разі помилки.',
    hint: 'Використай replace(/```(?:json)?/gi, "").trim() та блок try / catch навколо JSON.parse.',
    expectedConcepts: ['Очищення markdown-обгорток', 'JSON.parse', 'Обробка винятків try/catch', 'Повернення null при помилці'],
    starterCode: `function safeParseLlmJson(rawText) {\n  // Ваш код тут\n}`,
    referenceSolution: `function safeParseLlmJson(rawText) {\n  try {\n    const cleaned = String(rawText || '').replace(/\`\`\`(?:json)?/gi, '').trim();\n    return JSON.parse(cleaned);\n  } catch {\n    return null;\n  }\n}`,
    subtopic: 'Валідація та парсинг структурованих відповідей LLM'
  },
  {
    id: 'q_dl_theory_1',
    skillId: 'deep_learning_nlp',
    type: 'theory',
    difficulty: 3,
    title: 'Ефективне донавчання великих моделей: LoRA vs Full Fine-Tuning',
    prompt: 'Поясніть принцип методу LoRA (Low-Rank Adaptation) та чому його використовують замість повного донавчання всіх ваг трансформера.',
    hint: 'Основні ваги W заморожуються, а навчаються дві маленькі матриці низького рангу A і B, що різко знижує витрати VRAM.',
    expectedConcepts: ['Заморожені базові ваги', 'Матриці низького рангу (Low-Rank A*B)', 'Економія VRAM пам’яті', 'Адаптери'],
    referenceSolution: 'LoRA заморожує базові ваги попередньо навченої моделі W та додає до лінійних шарів (зазвичай Q/V у Attention) пару компактних матриць низького рангу A і B (ΔW = A·B). Це зменшує кількість навчаних параметрів та споживання VRAM на порядки, дозволяючи зберігати легкі адаптери під різні задачі.',
    subtopic: 'Parameter-Efficient Fine-Tuning (LoRA / QLoRA)'
  },
  {
    id: 'q_dl_coding_1',
    skillId: 'deep_learning_nlp',
    type: 'coding',
    difficulty: 2,
    title: 'Реалізація чисельно стабільної функції Softmax',
    prompt: 'Напишіть функцію softmax(logits), яка перетворює вектор логітів у розподіл ймовірностей (сума = 1) із відніманням максимуму для захисту від переповнення Math.exp.',
    hint: 'Знайди maxVal = Math.max(...logits), обчисли exps = logits.map(x => Math.exp(x - maxVal)) і поділи кожен елемент на суму exps.',
    expectedConcepts: ['Віднімання максимуму (Numerical Stability)', 'Math.exp', 'Нормалізація на суму'],
    starterCode: `function softmax(logits) {\n  // Ваш код тут\n}`,
    referenceSolution: `function softmax(logits) {\n  if (!logits.length) return [];\n  const maxVal = Math.max(...logits);\n  const exps = logits.map((x) => Math.exp(x - maxVal));\n  const sum = exps.reduce((a, b) => a + b, 0);\n  return exps.map((e) => Number((e / sum).toFixed(4)));\n}`,
    subtopic: 'Функції активації та чисельна стабільність Softmax'
  }
];

export const SEED_VACANCIES = [
  {
    id: 'vac_backend_node',
    title: 'Backend Engineer (Node.js / Highload API)',
    company: 'SkyScale FinTech',
    track: 'Backend Developer',
    seniority: 'Junior / Middle',
    englishLevel: 'B2',
    description:
      'Шукаємо інженера для розробки надійних платіжних мікросервісів. Потрібно будувати неблокуючі REST API на Node.js, проєктувати складні транзакційні запити в PostgreSQL з індексами, налаштовувати кешування та захист від перевантажень (Rate Limiting), а також вільно захищати технічні рішення англійською у міжнаціональній команді.',
    isCustom: false,
    requiredSkills: [
      { skillId: 'nodejs_backend', name: 'Node.js & Event Loop', targetScore: 80, weight: 1.0 },
      { skillId: 'sql_postgres', name: 'SQL & PostgreSQL Optimization', targetScore: 78, weight: 0.95 },
      { skillId: 'rest_microservices', name: 'REST API & Архітектура Мікросервісів', targetScore: 75, weight: 0.9 },
      { skillId: 'it_english', name: 'IT English (Technical & Interview Communication)', targetScore: 75, weight: 0.7 }
    ],
    matchedQuestionIds: [
      'q_node_test_1',
      'q_node_theory_1',
      'q_node_coding_1',
      'q_sql_test_1',
      'q_sql_theory_1',
      'q_rest_test_1',
      'q_eng_test_1'
    ]
  },
  {
    id: 'vac_fullstack_react',
    title: 'Fullstack Web Developer (React + Node.js)',
    company: 'CloudFlow Product Studio',
    track: 'Fullstack Developer',
    seniority: 'Junior / Middle',
    englishLevel: 'B1/B2',
    description:
      'Розробка інтерактивної SaaS-платформи аналітики. Очікуємо впевнене володіння React (оптимізація рендерів, кастомні хуки), глибоке розуміння JavaScript/TypeScript, адаптивну верстку на Flexbox та CSS Grid, а також розробку серверного API на Node.js/Express та роботу з реляційною БД.',
    isCustom: false,
    requiredSkills: [
      { skillId: 'react_frontend', name: 'React & State Management', targetScore: 80, weight: 1.0 },
      { skillId: 'typescript_js', name: 'JavaScript & TypeScript Core', targetScore: 78, weight: 0.95 },
      { skillId: 'css_layout', name: 'Modern CSS (Flexbox, Grid & Паралакс)', targetScore: 75, weight: 0.8 },
      { skillId: 'nodejs_backend', name: 'Node.js & Event Loop', targetScore: 75, weight: 0.85 },
      { skillId: 'it_english', name: 'IT English (Technical & Interview Communication)', targetScore: 75, weight: 0.65 }
    ],
    matchedQuestionIds: [
      'q_react_test_1',
      'q_react_theory_1',
      'q_react_coding_1',
      'q_ts_test_1',
      'q_css_test_1',
      'q_node_test_1',
      'q_eng_test_1'
    ]
  },
  {
    id: 'vac_data_scientist',
    title: 'Data Scientist (Predictive Analytics & ML)',
    company: 'InsightPulse Analytics',
    track: 'Data Scientist',
    seniority: 'Junior / Middle',
    englishLevel: 'B2',
    description:
      'Побудова моделей прогнозування відтоку користувачів та скорингу. Важливе вміння працювати з незбалансованими вибірками, обирати коректні метрики (ROC-AUC, PR-AUC, F1), запобігати витоку даних (Data Leakage), проводити A/B-тестування статистичних гіпотез, писати аналітичні SQL-запити та обробляти дані на Python/Pandas.',
    isCustom: false,
    requiredSkills: [
      { skillId: 'ml_algorithms', name: 'Machine Learning & Валідація моделей', targetScore: 80, weight: 1.0 },
      { skillId: 'python_data', name: 'Python, Pandas & Векторні обчислення', targetScore: 78, weight: 0.95 },
      { skillId: 'stats_probability', name: 'Статистика, A/B-тести та Ймовірність', targetScore: 75, weight: 0.9 },
      { skillId: 'sql_postgres', name: 'SQL & PostgreSQL Optimization', targetScore: 75, weight: 0.8 },
      { skillId: 'it_english', name: 'IT English (Technical & Interview Communication)', targetScore: 75, weight: 0.7 }
    ],
    matchedQuestionIds: [
      'q_ds_test_1',
      'q_ds_theory_1',
      'q_ds_coding_1',
      'q_stats_test_1',
      'q_sql_coding_1',
      'q_eng_test_2'
    ]
  },
  {
    id: 'vac_ai_engineer',
    title: 'AI / LLM Engineer (RAG & Intelligent Agents)',
    company: 'AetherAI Research Lab',
    track: 'AI Engineer',
    seniority: 'Middle',
    englishLevel: 'B2',
    description:
      'Створення інтелектуальних асистентів та корпоративних систем пошуку знань. Потрібен практичний досвід проєктування RAG-пайплайнів, роботи з векторними базами даних та косинусною подібністю, інтеграції LLM через Structured JSON Outputs, розуміння архітектури трансформерів (Self-Attention) та розробки бекенд-сервісів.',
    isCustom: false,
    requiredSkills: [
      { skillId: 'rag_vector_db', name: 'RAG-пайплайни та Векторні БД', targetScore: 82, weight: 1.0 },
      { skillId: 'llm_prompt_eng', name: 'LLM Engineering & Structured Outputs', targetScore: 80, weight: 0.95 },
      { skillId: 'deep_learning_nlp', name: 'Deep Learning & Архітектура Трансформерів', targetScore: 75, weight: 0.85 },
      { skillId: 'python_data', name: 'Python, Pandas & Векторні обчислення', targetScore: 75, weight: 0.8 },
      { skillId: 'it_english', name: 'IT English (Technical & Interview Communication)', targetScore: 75, weight: 0.75 }
    ],
    matchedQuestionIds: [
      'q_ai_test_1',
      'q_ai_theory_1',
      'q_ai_coding_1',
      'q_llm_test_1',
      'q_dl_test_1',
      'q_eng_test_1'
    ]
  }
];

const nowIso = new Date().toISOString();
const twentyDaysAgoIso = new Date(Date.now() - 20 * 24 * 60 * 60 * 1000).toISOString();
const eightyFiveDaysAgoIso = new Date(Date.now() - 85 * 24 * 60 * 60 * 1000).toISOString();

export const SEED_USERS = [
  {
    id: 'user_demo_1',
    name: 'Анастасія',
    email: 'anastasiia@skyprep.io',
    passwordHash: 'demo123',
    targetRole: 'AI Engineer',
    seniority: 'Junior / Middle',
    englishLevel: 'B2',
    bio: 'Працюю з Python, Node.js, React та LLM/RAG. Готуюся до технічних співбесід.',
    simulatedDaysOffset: 0,
    createdAt: nowIso
  }
];

export const SEED_WEEKLY_HISTORY = [
  {
    id: 'week_1',
    weekLabel: 'Тиждень 1',
    period: '3 тижні тому',
    avgMastery: 46,
    matchScore: 44,
    completedTasks: 6,
    verifiedSkillsCount: 1,
    skillsImproved: ['IT English (+12%)', 'Python & Pandas (+9%)'],
    summary: 'Старт підготовки: базова діагностика скілів та перші тести з англійської і Python.'
  },
  {
    id: 'week_2',
    weekLabel: 'Тиждень 2',
    period: '2 тижні тому',
    avgMastery: 58,
    matchScore: 56,
    completedTasks: 9,
    verifiedSkillsCount: 2,
    skillsImproved: ['React & State (+14%)', 'SQL & PostgreSQL (+8%)'],
    summary: 'Закріплення клієнт-серверної архітектури, проходження практики по React.'
  },
  {
    id: 'week_3',
    weekLabel: 'Тиждень 3',
    period: 'Минулий тиждень',
    avgMastery: 67,
    matchScore: 65,
    completedTasks: 11,
    verifiedSkillsCount: 3,
    skillsImproved: ['LLM Engineering (+16%)', 'Node.js Event Loop (+10%)'],
    summary: 'Вихід за поріг 75% по LLM Structured Outputs, розбір асинхронності Node.js.'
  },
  {
    id: 'week_4',
    weekLabel: 'Тиждень 4 (Зараз)',
    period: 'Поточний стейдж',
    isCurrentStage: true,
    avgMastery: 74,
    matchScore: 76,
    completedTasks: 14,
    verifiedSkillsCount: 4,
    skillsImproved: ['RAG & Векторні БД (+11%)', 'Machine Learning (+7%)'],
    summary: 'Активне тренування RAG-пайплайнів та векторного пошуку під цільову вакансію.'
  }
];

export const SEED_USER_SKILLS = [
  {
    id: 'us_1',
    userId: 'user_demo_1',
    skillId: 'llm_prompt_eng',
    masteryScore: 86,
    status: 'verified',
    seasonConfirmations: 2,
    passedTest: true,
    passedTheory: true,
    passedCoding: true,
    lastVerifiedAt: twentyDaysAgoIso,
    lastPracticedAt: nowIso,
    knowledgeGaps: []
  },
  {
    id: 'us_2',
    userId: 'user_demo_1',
    skillId: 'react_frontend',
    masteryScore: 82,
    status: 'verified',
    seasonConfirmations: 1,
    passedTest: true,
    passedTheory: true,
    passedCoding: true,
    lastVerifiedAt: eightyFiveDaysAgoIso,
    lastPracticedAt: twentyDaysAgoIso,
    knowledgeGaps: []
  },
  {
    id: 'us_3',
    userId: 'user_demo_1',
    skillId: 'rag_vector_db',
    masteryScore: 64,
    status: 'claimed',
    seasonConfirmations: 0,
    passedTest: true,
    passedTheory: false,
    passedCoding: false,
    lastVerifiedAt: null,
    lastPracticedAt: nowIso,
    knowledgeGaps: ['Архітектура RAG та запобігання галюцинаціям', 'Векторна математика та Cosine Similarity']
  },
  {
    id: 'us_4',
    userId: 'user_demo_1',
    skillId: 'nodejs_backend',
    masteryScore: 68,
    status: 'claimed',
    seasonConfirmations: 0,
    passedTest: true,
    passedTheory: true,
    passedCoding: false,
    lastVerifiedAt: null,
    lastPracticedAt: nowIso,
    knowledgeGaps: ['Sliding Window Rate Limiting']
  },
  {
    id: 'us_5',
    userId: 'user_demo_1',
    skillId: 'sql_postgres',
    masteryScore: 58,
    status: 'claimed',
    seasonConfirmations: 0,
    passedTest: false,
    passedTheory: false,
    passedCoding: false,
    lastVerifiedAt: null,
    lastPracticedAt: nowIso,
    knowledgeGaps: ['Складені індекси та правило лівого префікса', 'Агрегація даних з GROUP BY та HAVING']
  },
  {
    id: 'us_6',
    userId: 'user_demo_1',
    skillId: 'python_data',
    masteryScore: 79,
    status: 'verified',
    seasonConfirmations: 1,
    passedTest: true,
    passedTheory: true,
    passedCoding: true,
    lastVerifiedAt: twentyDaysAgoIso,
    lastPracticedAt: nowIso,
    knowledgeGaps: []
  },
  {
    id: 'us_7',
    userId: 'user_demo_1',
    skillId: 'ml_algorithms',
    masteryScore: 54,
    status: 'claimed',
    seasonConfirmations: 0,
    passedTest: false,
    passedTheory: false,
    passedCoding: false,
    lastVerifiedAt: null,
    lastPracticedAt: nowIso,
    knowledgeGaps: ['Регуляризація та запобігання Data Leakage']
  },
  {
    id: 'us_8',
    userId: 'user_demo_1',
    skillId: 'it_english',
    masteryScore: 81,
    status: 'verified',
    seasonConfirmations: 2,
    passedTest: true,
    passedTheory: true,
    passedCoding: true,
    lastVerifiedAt: twentyDaysAgoIso,
    lastPracticedAt: nowIso,
    knowledgeGaps: []
  }
];
