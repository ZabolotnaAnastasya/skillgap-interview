/**
 * Математична модель та алгоритми адаптивного тренування і виявлення прогалин у знаннях
 * (Розділ 2.2 пояснювальної записки)
 */

export const APPROVAL_THRESHOLD = 75; // Поріг затвердження скіла (%)
export const SEASON_DAYS = 90; // Тривалість одного сезону (днів)

/**
 * 1. Розрахунок ефективного коефіцієнта забування \lambda_k
 * Поєднує криву забування Еббінгауза з ефектом інтервального закріплення SM-2:
 * \lambda_k = \lambda_0 / (1 + 0.35 * k), де k — кількість успішних сезонних підтверджень.
 */
export function computeEffectiveDecayRate(baseDecayRate = 0.0045, seasonConfirmations = 0) {
  const k = Math.max(0, Number(seasonConfirmations) || 0);
  return baseDecayRate / (1 + 0.35 * k);
}

/**
 * 2. Розрахунок поточного рівня володіння скілом M_i(t) з урахуванням забування
 * та перевірка необхідності сезонного перепідтвердження (раз на 90 днів).
 */
export function evaluateSkillWithForgetting(userSkill, skillMeta, simulatedDaysOffset = 0) {
  const nowMs = Date.now() + Number(simulatedDaysOffset || 0) * 24 * 60 * 60 * 1000;
  const lastPracticeMs = userSkill.lastPracticedAt
    ? new Date(userSkill.lastPracticedAt).getTime()
    : nowMs;
  const lastVerifiedMs = userSkill.lastVerifiedAt
    ? new Date(userSkill.lastVerifiedAt).getTime()
    : null;

  const daysSincePractice = Math.max(0, (nowMs - lastPracticeMs) / (1000 * 60 * 60 * 24));
  const daysSinceVerified =
    lastVerifiedMs !== null
      ? Math.max(0, (nowMs - lastVerifiedMs) / (1000 * 60 * 60 * 24))
      : null;

  const baseDecay = skillMeta?.baseDecayRate || 0.0045;
  const lambdaK = computeEffectiveDecayRate(baseDecay, userSkill.seasonConfirmations || 0);

  // Формула Еббінгауза: M(t) = M_0 * exp(-\lambda_k * \Delta t)
  const rawMastery = Number(userSkill.masteryScore ?? 35);
  const retentionFactor = Math.exp(-lambdaK * daysSincePractice);
  const effectiveMastery = Math.max(10, Math.min(100, Math.round(rawMastery * retentionFactor)));
  const forgottenDelta = Math.max(0, Math.round(rawMastery - effectiveMastery));

  const threshold = skillMeta?.approvalThreshold || APPROVAL_THRESHOLD;

  // Визначення актуального статусу скіла
  let effectiveStatus = userSkill.status || 'claimed';
  let daysUntilSeasonExpiry = null;

  if (lastVerifiedMs !== null) {
    daysUntilSeasonExpiry = Math.max(0, Math.round(SEASON_DAYS - daysSinceVerified));
  }

  const allStagesPassed =
    Boolean(userSkill.passedTest) &&
    Boolean(userSkill.passedTheory) &&
    Boolean(userSkill.passedCoding);

  if (userSkill.status === 'verified') {
    const seasonExpired = daysSinceVerified !== null && daysSinceVerified >= SEASON_DAYS;
    const droppedBelowThreshold = effectiveMastery < threshold;
    if (seasonExpired || droppedBelowThreshold) {
      effectiveStatus = 'needs_reverification';
    }
  } else if (effectiveMastery >= threshold && allStagesPassed) {
    effectiveStatus = 'verified';
  }

  return {
    ...userSkill,
    skillName: skillMeta?.name || userSkill.skillId,
    category: skillMeta?.category || 'General',
    approvalThreshold: threshold,
    rawMasteryScore: Math.round(rawMastery),
    effectiveMasteryScore: effectiveMastery,
    forgottenPoints: forgottenDelta,
    effectiveDecayRate: Number(lambdaK.toFixed(5)),
    daysSincePractice: Math.round(daysSincePractice),
    daysSinceVerified: daysSinceVerified !== null ? Math.round(daysSinceVerified) : null,
    daysUntilSeasonExpiry,
    effectiveStatus
  };
}

/**
 * 3. Динамічний рух флажка успішності (\Delta M) після відповіді на питання/завдання
 * Враховує:
 * - якість відповіді scoreRatio \in [0..1]
 * - складність питання difficulty \in {1, 2, 3}
 * - тип перевірки ('test' | 'english_test' | 'theory' | 'coding')
 * - використання підказки (usedHint = true зменшує приріст флажка більш ніж удвічі)
 * - режим сезонного підтвердження ('seasonal_reverify')
 */
export function computeFlagMovement({
  currentMastery = 40,
  scoreRatio = 0,
  difficulty = 2,
  questionType = 'test',
  usedHint = false,
  mode = 'full_interview'
}) {
  const difficultyWeight = 0.75 + 0.25 * Number(difficulty || 2); // 1.0, 1.25, 1.5
  const typeWeights = {
    test: 1.0,
    english_test: 1.0,
    theory: 1.25,
    coding: 1.4
  };
  const typeWeight = typeWeights[questionType] || 1.0;

  // Якщо використана підказка 💡, позитивний приріст множиться на \eta_hint = 0.46
  const hintMultiplier = usedHint ? 0.46 : 1.0;
  const seasonalBoost = mode === 'seasonal_reverify' ? 1.35 : 1.0;

  let delta = 0;
  if (scoreRatio >= 0.6) {
    // Рух флажка вправо (вивчення / підтвердження)
    const baseGain = 13 * difficultyWeight * typeWeight * scoreRatio;
    delta = Math.max(3, Math.round(baseGain * hintMultiplier * seasonalBoost));
  } else {
    // Рух флажка вліво (виявлена прогалина у знаннях)
    const penaltyFactor = 1 - scoreRatio;
    delta = -Math.max(4, Math.round(8 * difficultyWeight * penaltyFactor));
  }

  const nextMastery = Math.max(5, Math.min(100, Math.round(currentMastery + delta)));
  return {
    previousMastery: Math.round(currentMastery),
    deltaMastery: nextMastery - Math.round(currentMastery),
    newMastery: nextMastery,
    usedHint,
    passedThresholdNow: nextMastery >= APPROVAL_THRESHOLD
  };
}

/**
 * 4. Адаптивний вибір складності наступного питання на основі поточного положення флажка
 */
export function selectAdaptiveDifficulty(effectiveMasteryScore = 40) {
  if (effectiveMasteryScore < 45) return 1; // Easy — базові концепції
  if (effectiveMasteryScore < 75) return 2; // Medium — рівень проходження порогу
  return 3; // Hard — поглиблена перевірка та архітектурні нюанси
}

/**
 * 5. Розрахунок Match Score (%) кандидата відносно обраної вакансії
 * та побудова ранжованого Roadmap рекомендацій (що вивчити для найбільшого імпакту)
 */
export function calculateVacancyMatchAndRoadmap(vacancy, evaluatedUserSkills, allSkillsMap, allQuestions = []) {
  const reqSkills = vacancy?.requiredSkills || [];
  if (reqSkills.length === 0) {
    return {
      currentMatchScore: 0,
      verifiedOnlyMatchScore: 0,
      projectedMatchScore: 0,
      skillBreakdown: [],
      roadmapRecommendations: []
    };
  }

  const userSkillMap = new Map();
  for (const us of evaluatedUserSkills) {
    userSkillMap.set(us.skillId, us);
  }

  let totalWeight = 0;
  let weightedCurrentSum = 0;
  let weightedVerifiedOnlySum = 0;
  const skillBreakdown = [];
  const roadmapCandidates = [];

  for (const req of reqSkills) {
    const weight = Number(req.weight || 1.0);
    const targetScore = Number(req.targetScore || APPROVAL_THRESHOLD);
    totalWeight += weight;

    const userSkill = userSkillMap.get(req.skillId);
    const skillMeta = allSkillsMap.get(req.skillId);

    const effectiveMastery = userSkill ? userSkill.effectiveMasteryScore : 0;
    const status = userSkill ? userSkill.effectiveStatus : 'missing';

    // Коефіцієнт довіри до статусу скіла:
    // Підтверджений на співбесіді = 1.0, Потребує сезонного оновлення = 0.82, Лише заявлений = 0.68
    let trustFactor = 0.68;
    if (status === 'verified') trustFactor = 1.0;
    else if (status === 'needs_reverification') trustFactor = 0.82;
    else if (status === 'missing') trustFactor = 0;

    const rawRatio = Math.min(1, effectiveMastery / Math.max(1, targetScore));
    const effectiveContribution = rawRatio * trustFactor;

    weightedCurrentSum += weight * effectiveContribution;
    if (status === 'verified') {
      weightedVerifiedOnlySum += weight * rawRatio;
    }

    const deficit = Math.max(0, targetScore - effectiveMastery * trustFactor);
    const potentialMatchGainPercent = Math.round(
      ((weight * (1 - effectiveContribution)) / Math.max(1, reqSkills.reduce((acc, s) => acc + Number(s.weight || 1), 0))) * 100
    );

    const gaps = userSkill?.knowledgeGaps || [];
    const relatedSubtopics = allQuestions
      .filter((q) => q.skillId === req.skillId)
      .map((q) => q.subtopic)
      .filter(Boolean);

    const uniqueSubtopics = [...new Set([...gaps, ...relatedSubtopics])].slice(0, 4);

    const item = {
      skillId: req.skillId,
      skillName: req.name || skillMeta?.name || req.skillId,
      category: skillMeta?.category || vacancy.track,
      weight,
      targetScore,
      currentMastery: effectiveMastery,
      status,
      implicitReason: req.implicitReason || null,
      deficit: Math.round(deficit),
      potentialMatchGainPercent: Math.max(2, potentialMatchGainPercent),
      knowledgeGaps: gaps,
      recommendedSubtopics: uniqueSubtopics,
      passedStages: {
        test: Boolean(userSkill?.passedTest),
        theory: Boolean(userSkill?.passedTheory),
        coding: Boolean(userSkill?.passedCoding)
      }
    };

    skillBreakdown.push(item);

    if (status !== 'verified' || effectiveMastery < targetScore) {
      let actionType = 'learn_and_verify';
      let actionLabel = 'Пройти повну тех. перевірку (Тест + Теорія + Код) та перетнути поріг 75%';
      if (status === 'needs_reverification') {
        actionType = 'seasonal_reverify';
        actionLabel = 'Пройти сезонний експрес-тест для відновлення статусу «Підтверджено»';
      } else if (effectiveMastery >= APPROVAL_THRESHOLD && status === 'claimed') {
        actionType = 'complete_stages';
        actionLabel = 'Завершити практичне завдання та усне пояснення для верифікації скіла';
      }

      roadmapCandidates.push({
        ...item,
        priorityScore: Number((weight * (1 - effectiveContribution) * 100).toFixed(1)),
        actionType,
        actionLabel
      });
    }
  }

  // Сортування Roadmap за максимальним приростом відповідності вакансії (Impact Score)
  roadmapCandidates.sort((a, b) => b.priorityScore - a.priorityScore);

  const currentMatchScore = Math.min(100, Math.round((weightedCurrentSum / Math.max(0.01, totalWeight)) * 100));
  const verifiedOnlyMatchScore = Math.min(100, Math.round((weightedVerifiedOnlySum / Math.max(0.01, totalWeight)) * 100));

  // Прогнозований Match Score після виконання топ-3 рекомендацій з Roadmap
  const top3Gain = roadmapCandidates
    .slice(0, 3)
    .reduce((sum, item) => sum + item.potentialMatchGainPercent, 0);
  const projectedMatchScore = Math.min(100, currentMatchScore + top3Gain);

  return {
    currentMatchScore,
    verifiedOnlyMatchScore,
    projectedMatchScore,
    skillBreakdown,
    roadmapRecommendations: roadmapCandidates
  };
}
