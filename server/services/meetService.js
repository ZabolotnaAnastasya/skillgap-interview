import { GoogleGenerativeAI } from '@google/generative-ai';
import { config } from '../config/env.js';
import { evaluateCandidateAnswer } from './geminiService.js';

/**
 * Сервіс голосового «Міту з рекрутером» (STT + TTS + AI follow-up діалог)
 * - Приймає транскрипт із браузерного Web Speech API АБО сире аудіо (base64) із MediaRecorder
 * - Через Google Gemini нативно розпізнає аудіо, оцінює точність і комунікацію та формує природне follow-up питання
 * - Має повноцінний автономний fallback, якщо Gemini API недоступний
 */

function getGeminiMeetModel() {
  if (!config.geminiApiKey) return null;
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

export async function generateProjectMeetQuestions({
  vacancy,
  selectedProject = null,
  selectedSkillIds = null,
  interviewContext = null,
  skillsCatalog = [],
  language = 'uk'
}) {
  const model = getGeminiMeetModel();
  const hasSelectedSkills = Array.isArray(selectedSkillIds) && selectedSkillIds.length > 0;
  if (
    !model ||
    (!selectedProject &&
      !interviewContext?.previousInterviewNotes &&
      !interviewContext?.companyOverview &&
      !hasSelectedSkills)
  ) {
    return [];
  }

  const isEn = language === 'en';
  const skillsMap = new Map(skillsCatalog.map((s) => [s.id, s]));
  const focusSkillObjs = hasSelectedSkills
    ? selectedSkillIds
        .filter((id) => skillsMap.has(id))
        .slice(0, 5)
        .map((id) => ({ skillId: id, name: skillsMap.get(id).name }))
    : (vacancy?.requiredSkills || [])
        .slice(0, 4)
        .map((rs) => ({ skillId: rs.skillId, name: rs.name || skillsMap.get(rs.skillId)?.name || rs.skillId }));

  const allowedSkillIds = new Set(focusSkillObjs.map((s) => s.skillId));
  const fallbackSkillId = [...allowedSkillIds][0] || skillsCatalog[0]?.id || 'nodejs_backend';

  try {
    const contextLines = [
      selectedProject
        ? `Обраний проєкт команди: "${selectedProject.title}" — Бізнес-ціль: ${selectedProject.businessGoal}. Стек/дані: ${selectedProject.stackOrData}. Виклик: ${selectedProject.mainChallenge}`
        : '',
      interviewContext?.companyOverview ? `Про компанію: ${interviewContext.companyOverview}` : '',
      interviewContext?.domain ? `Домен: ${interviewContext.domain}` : '',
      interviewContext?.interviewerSpecialization
        ? `Спеціалізація інтерв'юера: ${interviewContext.interviewerSpecialization}`
        : '',
      interviewContext?.previousInterviewNotes
        ? `Нотатки з попередньої співбесіди / Read AI (ОБОВ'ЯЗКОВО інтегруй у питання!):\n${interviewContext.previousInterviewNotes.slice(0, 2000)}`
        : ''
    ]
      .filter(Boolean)
      .join('\n');

    const skillsText = focusSkillObjs
      .map((rs) => `- ${rs.skillId}: ${rs.name}`)
      .join('\n');

    const prompt = `Ти — досвідчений технічний інтерв'юер. Склади реалістичний план із 4 питань для імітованої голосової співбесіди на вакансію "${vacancy?.title || 'IT Engineer'}" (${vacancy?.seniority || 'Middle'}).
${isEn ? 'All prompts and titles MUST be in natural professional English.' : 'Усі формулювання українською мовою (терміни/код англійською).'}

КОНТЕКСТ СПІВБЕСІДИ:
${contextLines}

Доступні skillId (використовуй тільки їх):
${skillsText || `- ${fallbackSkillId}`}

Вимоги до 4 кроків:
- Крок 1 (type: "theory"): питання про досвід/архітектуру саме в контексті обраного проєкту та нотаток із попереднього етапу.
- Крок 2 (type: "coding"): ПРОСТИЙ практичний Live Coding на 5–10 хвилин у домені обраного проєкту (невеличка функція або SQL-запит із коротким starterCode!).
- Крок 3 (type: "theory"): глибоке кейсове / «пасткове» питання по проєкту або слабкій темі.
- Крок 4 (type: "theory"): продуктово-інженерне питання (метрики, тестування, edge cases у проєкті).

Поверни СТРОГО JSON:
{
  "plan": [
    {
      "skillId": "${fallbackSkillId}",
      "type": "theory | coding",
      "title": "Коротка назва",
      "subtopic": "Підтема",
      "prompt": "Чітке питання інтерв'юера",
      "hint": "Коротка підказка",
      "starterCode": "Для coding — короткий шаблон (3-6 рядків), для theory — порожній рядок",
      "expectedConcepts": ["Концепт 1", "Концепт 2", "Концепт 3"],
      "referenceSolution": "Короткий еталон"
    }
  ]
}`;

    const response = await model.generateContent(prompt);
    const parsed = JSON.parse(response.response.text());
    if (Array.isArray(parsed?.plan) && parsed.plan.length >= 2) {
      return parsed.plan.slice(0, 4).map((item, idx) => {
        const sid = allowedSkillIds.has(item.skillId) ? item.skillId : fallbackSkillId;
        const skillMeta = skillsCatalog.find((s) => s.id === sid);
        return {
          questionId: `q_meet_proj_${Date.now()}_${idx}`,
          type: item.type === 'coding' ? 'coding' : 'theory',
          skillId: sid,
          skillName: skillMeta?.name || sid,
          title: String(item.title || `Етап ${idx + 1}`),
          prompt: String(item.prompt || ''),
          hint: String(item.hint || 'Спирайтеся на практичні компроміси обраного проєкту.'),
          subtopic: String(item.subtopic || selectedProject?.title || 'Проєктне інтерв’ю'),
          starterCode: item.type === 'coding' ? String(item.starterCode || '// Реалізуйте просте рішення тут\n') : '',
          expectedConcepts: Array.isArray(item.expectedConcepts) ? item.expectedConcepts : ['аргументація', 'edge cases'],
          referenceSolution: String(item.referenceSolution || '')
        };
      });
    }
  } catch (err) {
    console.warn('Gemini project meet plan fallback:', err.message);
  }
  return [];
}

export function createMeetSession({
  user,
  vacancy,
  language = 'uk',
  skillsCatalog = [],
  questions = [],
  interviewContext = null,
  selectedProject = null,
  selectedSkillIds = null,
  customPlan = []
}) {
  const isEn = language === 'en';
  const reqSkillIds =
    Array.isArray(selectedSkillIds) && selectedSkillIds.length > 0
      ? selectedSkillIds
      : (vacancy?.requiredSkills || []).map((s) => s.skillId);

  let plan = [];
  if (Array.isArray(customPlan) && customPlan.length > 0) {
    plan = customPlan;
  } else {
    // Формуємо план 4 питань під обрані скіли/вакансію: 1 теорія -> 1 простий лайв-кодинг (пошарений екран!) -> решта
    const vacancyQuestions = questions.filter((q) => reqSkillIds.includes(q.skillId));
    const theoryPool = vacancyQuestions.filter((q) => q.type === 'theory');
    const codingPool = vacancyQuestions.filter((q) => q.type === 'coding');
    const fallbackCoding = questions.filter((q) => q.type === 'coding');
    const testPool = vacancyQuestions.filter((q) => q.type === 'test' || q.type === 'english_test');

    // Для власних (кастомних) скілів, для яких ще немає базових питань у БД — синтезуємо цільове питання
    const customOnlySkills = reqSkillIds
      .filter((sid) => !vacancyQuestions.some((q) => q.skillId === sid))
      .map((sid) => skillsCatalog.find((s) => s.id === sid))
      .filter(Boolean);

    const syntheticCustomSteps = customOnlySkills.slice(0, 2).map((sk, idx) => ({
      questionId: `q_custom_meet_${Date.now()}_${idx}`,
      type: 'theory',
      skillId: sk.id,
      skillName: sk.name,
      title: isEn ? `Practical Experience with ${sk.name}` : `Практичний досвід із ${sk.name}`,
      prompt: selectedProject
        ? isEn
          ? `In the context of "${selectedProject.title}", how would you apply ${sk.name} in production and what trade-offs or pitfalls should we watch out for?`
          : `У контексті проєкту «${selectedProject.title}», як би ви застосували ${sk.name} у продакшені та які підводні камені чи компроміси варто врахувати?`
        : isEn
        ? `Tell me about your hands-on experience with ${sk.name}: what architecture patterns, best practices, and common pitfalls do you consider most important?`
        : `Розкажіть про свій практичний досвід із ${sk.name}: які ключові практики, архітектурні рішення та типові помилки ви вважаєте найважливішими?`,
      hint: isEn
        ? `Mention architecture trade-offs, performance/reliability, and real edge cases in ${sk.name}.`
        : `Згадайте архітектурні компроміси, продуктивність/надійність та реальні edge cases у роботі з ${sk.name}.`,
      subtopic: sk.name,
      starterCode: '',
      expectedConcepts: [sk.name, 'архітектура', 'edge cases', 'метрики та тестування'],
      referenceSolution: ''
    }));

    const preferredOrder = [
      ...theoryPool.slice(0, 1),
      ...(codingPool.length > 0 ? codingPool.slice(0, 1) : fallbackCoding.slice(0, 1)),
      ...theoryPool.slice(1),
      ...codingPool.slice(1),
      ...testPool
    ];

    // Якщо користувач спеціально додав кастомний скіл — ставимо його першим перед лайв-кодингом!
    if (syntheticCustomSteps.length > 0) {
      plan.push(syntheticCustomSteps[0]);
    }

    const seenIds = new Set();
    for (const q of preferredOrder) {
      if (plan.length >= 4) break;
      if (!seenIds.has(q.id)) {
        seenIds.add(q.id);
        const skillMeta = skillsCatalog.find((s) => s.id === q.skillId);
        plan.push({
          questionId: q.id,
          type: q.type || 'theory',
          skillId: q.skillId,
          skillName: skillMeta?.name || q.skillId,
          title: q.title,
          prompt: selectedProject
            ? isEn
              ? `In the context of our project "${selectedProject.title}": ${q.prompt}`
              : `У контексті нашого проєкту «${selectedProject.title}»: ${q.prompt}`
            : q.prompt,
          hint: q.hint,
          subtopic: q.subtopic,
          starterCode: q.starterCode || '',
          expectedConcepts: q.expectedConcepts || [],
          referenceSolution: q.referenceSolution || ''
        });
      }
    }

    for (const extra of syntheticCustomSteps.slice(1)) {
      if (plan.length < 4) plan.push(extra);
    }
  }

  // Якщо раптом у вакансії мало питань, добираємо з загальної бази
  if (plan.length === 0 && questions.length > 0) {
    const q = questions[0];
    plan.push({
      questionId: q.id,
      type: q.type || 'theory',
      skillId: q.skillId,
      skillName: skillsCatalog.find((s) => s.id === q.skillId)?.name || q.skillId,
      title: q.title,
      prompt: q.prompt,
      hint: q.hint,
      subtopic: q.subtopic,
      starterCode: q.starterCode || '',
      expectedConcepts: q.expectedConcepts || [],
      referenceSolution: q.referenceSolution || ''
    });
  }

  const firstItem = plan[0];
  const candidateFirstName = (user?.name || 'Кандидате').split(' ')[0];
  const interviewerSpec = interviewContext?.interviewerSpecialization;
  const recruiterName = interviewerSpec
    ? isEn
      ? `Elena (${interviewerSpec})`
      : `Олена (${interviewerSpec})`
    : isEn
    ? 'Elena (Tech Interviewer)'
    : 'Олена (Технічний інтерв’юер)';
  const companyName = interviewContext?.companyName || vacancy?.company || 'SkyPrep Tech';
  const roleTitle = vacancy?.title || user?.targetRole || 'Software Engineer';

  const projectIntro = selectedProject
    ? isEn
      ? ` Specifically, we're interviewing for our "${selectedProject.title}" initiative.`
      : ` Ми підбираємо спеціаліста саме на наш проєкт «${selectedProject.title}».`
    : '';

  const greetingText = isEn
    ? `Hi ${candidateFirstName}! I'm ${recruiterName} at ${companyName}. Great to meet you! Today we'll have a structured technical interview for the ${roleTitle} role.${projectIntro} Let's start with ${firstItem.skillName}: ${firstItem.prompt}`
    : `Привіт, ${candidateFirstName}! Я ${recruiterName} компанії ${companyName}. Рада знайомству! Проведемо структуровану технічну співбесіду на позицію «${roleTitle}».${projectIntro} Почнемо зі скіла «${firstItem.skillName}»: ${firstItem.prompt}`;

  const session = {
    id: `meet_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    userId: user.id,
    vacancyId: vacancy?.id || null,
    vacancyTitle: roleTitle,
    company: companyName,
    recruiterName,
    selectedProject: selectedProject || null,
    interviewContext: interviewContext || null,
    language: isEn ? 'en' : 'uk',
    plan,
    currentStepIndex: 0,
    followUpUsedOnStep: false,
    startedAt: new Date().toISOString(),
    messages: [
      {
        id: `msg_${Date.now()}`,
        role: 'recruiter',
        text: greetingText,
        skillId: firstItem.skillId,
        skillName: firstItem.skillName,
        timestamp: new Date().toISOString()
      }
    ],
    evaluations: []
  };

  return session;
}

export async function processMeetTurn({
  session,
  transcript = '',
  codeAnswer = '',
  audioBase64 = null,
  audioMimeType = 'audio/webm',
  usedHint = false
}) {
  const isEn = session.language === 'en';
  const currentItem = session.plan[session.currentStepIndex] || session.plan[session.plan.length - 1];
  const nextStepIndex = session.currentStepIndex + 1;
  const nextItem = session.plan[nextStepIndex] || null;
  const shouldAskFollowUp = !session.followUpUsedOnStep;
  const cleanCode = String(codeAnswer || '').trim();
  const combinedTextForEval = [String(transcript || '').trim(), cleanCode].filter(Boolean).join('\n\n');

  const model = getGeminiMeetModel();
  let result = null;

  if (model && (audioBase64 || combinedTextForEval.length > 0)) {
    try {
      const langInstruction = isEn
        ? 'Respond strictly in natural, friendly professional English.'
        : 'Відповідай виключно природною, доброзичливою українською мовою (технічні терміни можна залишати англійською).';

      const extraContextBlock = [
        session.selectedProject
          ? `Simulated Team Project: "${session.selectedProject.title}" (${session.selectedProject.businessGoal}; Challenge: ${session.selectedProject.mainChallenge})`
          : '',
        session.interviewContext?.companyOverview
          ? `Company Profile: ${session.interviewContext.companyOverview}`
          : '',
        session.interviewContext?.previousInterviewNotes
          ? `Insights from previous screening / Read AI report: ${session.interviewContext.previousInterviewNotes.slice(0, 1200)}`
          : ''
      ]
        .filter(Boolean)
        .join('\n');

      const promptText = `You are ${session.recruiterName} conducting a live voice technical interview for "${session.vacancyTitle}" at ${session.company}.
${langInstruction}
${extraContextBlock ? `\nInterview Context:\n${extraContextBlock}\n` : ''}
Current topic: "${currentItem.title}" (Type: ${currentItem.type}, Skill: ${currentItem.skillName}, Subtopic: ${currentItem.subtopic})
Current question asked: "${currentItem.prompt}"
Expected engineering concepts: ${JSON.stringify(currentItem.expectedConcepts)}
Reference answer: "${currentItem.referenceSolution}"
Candidate spoken transcript (may be empty if audio is attached): "${String(transcript || '').trim()}"
Candidate written code in shared screen window (if any):
"""
${cleanCode}
"""
Next planned topic (if moving on): ${nextItem ? `"${nextItem.type === 'coding' ? '[LIVE CODING SCREEN SHARE] ' : ''}${nextItem.skillName}: ${nextItem.prompt}"` : 'NONE (wrap up the interview warmly)'}
Can ask 1 brief follow-up on current topic if candidate missed important concepts: ${shouldAskFollowUp ? 'YES' : 'NO, move to next planned topic or wrap up'}.

Tasks:
1. If audio is provided, transcribe what the candidate said accurately into "candidateTranscript" (preserving technical terms). Otherwise echo the provided text transcript (or summarize that code was submitted).
2. Evaluate technical accuracy across BOTH explanation and written code ("scoreRatio" from 0.0 to 1.0) and verbal communication clarity ("communicationScore" from 40 to 100).
3. Identify which concepts from expectedConcepts were covered ("mentionedConcepts") and missed ("missedConcepts").
4. Write a concise, natural spoken "recruiterReply" (2-4 sentences max, suitable for Text-to-Speech) reacting to the candidate's answer and either asking a clarifying follow-up ("askedFollowUp": true) OR moving smoothly to the next topic ("askedFollowUp": false; if the next topic is coding, mention that you are sharing your coding screen so they can write code right in the window!).
5. Provide a concise, strong "sampleAnswer" (2-4 sentences or short code snippet in the interview language) showing how a strong candidate would answer this question cleanly.

Return STRICT JSON:
{
  "candidateTranscript": "string",
  "scoreRatio": 0.8,
  "communicationScore": 85,
  "mentionedConcepts": ["..."],
  "missedConcepts": ["..."],
  "feedback": "Short 1-2 sentence technical note",
  "sampleAnswer": "Strong reference answer for the post-interview report",
  "askedFollowUp": false,
  "recruiterReply": "Natural spoken reply + next question"
}`;

      const parts = [{ text: promptText }];
      if (audioBase64) {
        parts.push({
          inlineData: {
            mimeType: audioMimeType || 'audio/webm',
            data: audioBase64
          }
        });
      }

      const response = await model.generateContent(parts);
      const parsed = JSON.parse(response.response.text());

      if (parsed && typeof parsed.scoreRatio === 'number' && parsed.recruiterReply) {
        result = {
          candidateTranscript: parsed.candidateTranscript || transcript || '(Голосова відповідь)',
          scoreRatio: Math.max(0, Math.min(1, parsed.scoreRatio)),
          communicationScore: Math.max(35, Math.min(100, Math.round(parsed.communicationScore || 78))),
          mentionedConcepts: Array.isArray(parsed.mentionedConcepts) ? parsed.mentionedConcepts : [],
          missedConcepts: Array.isArray(parsed.missedConcepts) ? parsed.missedConcepts : [],
          feedback: parsed.feedback || '',
          sampleAnswer: String(parsed.sampleAnswer || currentItem.referenceSolution || '').trim(),
          askedFollowUp: Boolean(parsed.askedFollowUp && shouldAskFollowUp),
          recruiterReply: parsed.recruiterReply,
          engine: audioBase64 ? 'gemini-native-audio-stt' : 'gemini-llm'
        };
      }
    } catch (err) {
      console.warn('Gemini Meet fallback triggered:', err.message);
    }
  }

  // Fallback-обробка (якщо немає ключа Gemini або помилка мережі)
  if (!result) {
    const fallbackText =
      combinedTextForEval ||
      (audioBase64
        ? isEn
          ? '(Voice recording received — configure GEMINI_API_KEY for audio transcription)'
          : '(Аудіозапис отримано — для розшифровки сирого аудіо підключіть GEMINI_API_KEY або скористайтеся живим STT у Chrome)'
        : '');

    const evalRes = await evaluateCandidateAnswer({
      question: currentItem,
      userAnswer: fallbackText,
      usedHint
    });

    const wordCount = fallbackText.split(/\s+/).filter(Boolean).length;
    const commScore = Math.min(96, Math.max(52, 58 + Math.min(32, wordCount * 1.4)));
    const askFollowUpNow =
      shouldAskFollowUp && evalRes.missedConcepts.length > 0 && evalRes.scoreRatio < 0.85;

    let recruiterReply = '';
    if (askFollowUpNow) {
      const missingFocus = evalRes.missedConcepts.slice(0, 2).join(', ');
      recruiterReply = isEn
        ? `Thanks for sharing! You touched on good points. Could you clarify a bit more about ${missingFocus} in this context?`
        : `Дякую за відповідь! Ви добре окреслили базу. А можете трохи детальніше уточнити про ${missingFocus} у цьому контексті?`;
    } else if (nextItem) {
      if (nextItem.type === 'coding') {
        recruiterReply = isEn
          ? `Great, thanks! Now I'm sharing a live coding window on screen for ${nextItem.skillName}. Feel free to write your solution right there and explain your approach: ${nextItem.prompt}`
          : `Добре, дякую! Зараз я поширю вікно редактора коду для практичного завдання зі скіла «${nextItem.skillName}». Можете писати рішення прямо у спільному вікні й коментувати хід думок: ${nextItem.prompt}`;
      } else {
        recruiterReply = isEn
          ? `Got it, thanks! Let's move on to ${nextItem.skillName}. ${nextItem.prompt}`
          : `Зрозуміло, дякую! Рухаємося далі до скіла «${nextItem.skillName}». ${nextItem.prompt}`;
      }
    } else {
      recruiterReply = isEn
        ? `Thank you so much for this great conversation! We covered all planned topics. Press "Finish Call" to view your detailed interview summary and skill updates.`
        : `Щиро дякую за класну розмову! Ми пройшли всі заплановані теми. Натисніть «Завершити дзвінок», щоб переглянути підсумковий фідбек і оновлення ваших скілів.`;
    }

    const displayTranscript =
      String(transcript || '').trim() ||
      (cleanCode
        ? isEn
          ? '[Submitted code solution in shared window]'
          : '[Надіслано код у спільному вікні]'
        : fallbackText || (isEn ? '(No speech detected)' : '(Відповідь порожня)'));

    result = {
      candidateTranscript: displayTranscript,
      scoreRatio: evalRes.scoreRatio,
      communicationScore: Math.round(commScore),
      mentionedConcepts: evalRes.mentionedConcepts,
      missedConcepts: evalRes.missedConcepts,
      feedback: evalRes.feedback,
      sampleAnswer:
        currentItem.referenceSolution ||
        (isEn
          ? `A strong answer should clearly cover: ${(currentItem.expectedConcepts || []).join(', ') || currentItem.subtopic}.`
          : `Сильна відповідь має структуровано розкрити ключові концепти: ${(currentItem.expectedConcepts || []).join(', ') || currentItem.subtopic}.`),
      askedFollowUp: askFollowUpNow,
      recruiterReply,
      engine: 'hybrid-semantic'
    };
  }

  // Записуємо репліку кандидата, оцінку та відповідь рекрутера в історію міту
  const nowIso = new Date().toISOString();
  session.messages.push({
    id: `msg_u_${Date.now()}`,
    role: 'candidate',
    text: result.candidateTranscript,
    skillId: currentItem.skillId,
    timestamp: nowIso
  });

  const resolvedSampleAnswer =
    result.sampleAnswer ||
    currentItem.referenceSolution ||
    (isEn
      ? `Cover key concepts: ${(currentItem.expectedConcepts || []).join(', ') || currentItem.subtopic}.`
      : `Розкрийте ключові аспекти: ${(currentItem.expectedConcepts || []).join(', ') || currentItem.subtopic}.`);

  session.evaluations.push({
    stepNumber: session.evaluations.length + 1,
    stepIndex: session.currentStepIndex,
    questionId: currentItem.questionId,
    questionType: currentItem.type || 'theory',
    questionTitle: currentItem.title,
    questionPrompt: currentItem.prompt,
    skillId: currentItem.skillId,
    skillName: currentItem.skillName,
    subtopic: currentItem.subtopic,
    candidateAnswer: result.candidateTranscript,
    candidateCode: cleanCode || null,
    scoreRatio: result.scoreRatio,
    scorePercent: Math.round(result.scoreRatio * 100),
    communicationScore: result.communicationScore,
    mentionedConcepts: result.mentionedConcepts,
    missedConcepts: result.missedConcepts,
    feedback: result.feedback,
    referenceSolution: resolvedSampleAnswer,
    usedHint
  });

  // Визначаємо, чи лишаємось на поточному питанні (follow-up), чи переходимо до наступного
  let isCompleted = false;
  if (result.askedFollowUp) {
    session.followUpUsedOnStep = true;
  } else if (nextItem) {
    session.currentStepIndex = nextStepIndex;
    session.followUpUsedOnStep = false;
  } else {
    isCompleted = true;
  }

  const activeAfter = session.plan[session.currentStepIndex] || currentItem;

  session.messages.push({
    id: `msg_r_${Date.now() + 1}`,
    role: 'recruiter',
    text: result.recruiterReply,
    skillId: activeAfter.skillId,
    skillName: activeAfter.skillName,
    isFollowUp: result.askedFollowUp,
    timestamp: new Date().toISOString()
  });

  return {
    ...result,
    evaluatedType: currentItem.type || 'theory',
    evaluatedSkillId: currentItem.skillId,
    evaluatedSkillName: currentItem.skillName,
    evaluatedSubtopic: currentItem.subtopic,
    evaluatedQuestionId: currentItem.questionId,
    activeStep: activeAfter,
    isCompleted
  };
}

export function generateMeetSummary({ session }) {
  const isEn = session.language === 'en';
  const evals = session.evaluations || [];

  const technicalAccuracy =
    evals.length > 0
      ? Math.round((evals.reduce((acc, e) => acc + e.scoreRatio * 100, 0) / evals.length))
      : 0;
  const communicationScore =
    evals.length > 0
      ? Math.round(evals.reduce((acc, e) => acc + (e.communicationScore || 75), 0) / evals.length)
      : 0;
  const overallScore = Math.round(technicalAccuracy * 0.65 + communicationScore * 0.35);

  const strengthsSet = new Set();
  const gapsSet = new Set();
  const skillsTouched = new Set();

  for (const e of evals) {
    skillsTouched.add(e.skillName);
    for (const c of e.mentionedConcepts || []) strengthsSet.add(`${e.skillName}: ${c}`);
    if (e.scoreRatio < 0.7 || (e.missedConcepts || []).length > 0) {
      if (e.subtopic) gapsSet.add(`${e.skillName} — ${e.subtopic}`);
      for (const m of (e.missedConcepts || []).slice(0, 2)) {
        gapsSet.add(`${e.skillName}: ${m}`);
      }
    }
  }

  let verdict = '';
  if (evals.length === 0) {
    verdict = isEn
      ? 'The call ended before any answers were recorded. Try answering at least 1–2 questions next time!'
      : 'Дзвінок завершився до першої відповіді. Спробуйте відповісти хоча б на 1–2 питання рекрутера!';
  } else if (overallScore >= 80) {
    verdict = isEn
      ? `Strong interview performance (${overallScore}%)! You communicated technical concepts clearly and confidently. Ready for real interviews!`
      : `Сильний результат співбесіди (${overallScore}%)! Ви впевнено і структуровано пояснюєте технічні рішення — чудовий рівень готовності до реального інтерв’ю.`;
  } else if (overallScore >= 60) {
    verdict = isEn
      ? `Good solid foundation (${overallScore}%). Focus on the missed concepts below in your Roadmap to push your skills past the 75% verification threshold.`
      : `Хороша впевнена база (${overallScore}%). Опрацюйте пропущені підтеми у вашому Roadmap, щоб закріпити флажки скілів вище порогу 75%.`;
  } else {
    verdict = isEn
      ? `Great warm-up (${overallScore}%). We identified clear knowledge gaps to add to your Roadmap so your next mock interview feels much easier.`
      : `Чудова розминка (${overallScore}%). Ми точно виявили прогалини та додали їх у ваш Roadmap — після повторення наступний міт пройде значно легше.`;
  }

  return {
    sessionId: session.id,
    vacancyTitle: session.vacancyTitle,
    company: session.company,
    selectedProject: session.selectedProject || null,
    language: session.language,
    turnsCount: evals.length,
    technicalAccuracy,
    communicationScore,
    overallScore,
    skillsTouched: [...skillsTouched],
    strengths: [...strengthsSet].slice(0, 6),
    roadmapAdditions: [...gapsSet].slice(0, 6),
    questionReviews: evals,
    verdict,
    finishedAt: new Date().toISOString()
  };
}
