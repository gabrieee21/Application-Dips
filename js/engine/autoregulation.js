/**
 * ELITE DIPS COACH — Deterministic 3-Level Autoregulation Engine +
 * Exponential Anterior Shoulder / Pec-Biceps Pain Protocol (0-10)
 *
 * Level 1 (Intra-session):
 *   - Real-time effective ΔRPE evaluation after each set (perceived RPE + rep shortfall/surplus)
 *   - Dynamic system load drop calculation from actual Top Set
 *   - Calm micro-adjustments for remaining sets only when |ΔRPE| >= 1.0
 *     (never recommends increasing above active Tendon Load Ceiling!)
 *
 * Level 2 (Clinical Pain-First Safety + 3-Session Rolling Hysteresis):
 *   - Left Pec/Biceps insertion pain (0-10) behaves exponentially:
 *       0/10 -> GREEN:  Unlock tendon cap (+2.5 kg < 70 kg, +1.25 kg >= 70 kg) on qualifying sessions
 *       1/10 -> YELLOW: Early warning! Freeze tendon cap (+0 kg), -15% vol, -0.5 RPE, strict 3-1-1 tempo
 *       2/10 -> ORANGE: Threshold crossed! Step back cap (-5 kg), -30% vol, -1.0 RPE, paused control
 *      >=3/10 -> RED:   Tendon protection! Step back cap (-10 kg), -40% vol, RPE hard cap 7.0, 24-48h rest guidance
 *   - When pain === 0, strict 3-session rolling hysteresis governs fatigue & curve upgrades
 *     ("Un mauvais jour ≠ une tendance") + bounded EWMA learning of intra-session fatigue & back-off drop.
 *
 * Level 3 (Transparent Audit Log & Post-Session Coach Verdict):
 *   - Every decision (including HOLD & tendon unlock/freeze/stepback) is persisted with exact quantitative metrics.
 */

import {
  DEFAULT_CALIBRATION,
  DEFAULT_TENDON_SHIELD,
  computeIntraSessionFatigueMultiplier,
  getPercentAtEffectiveReps,
  estimateE1rmFromSet,
  roundToIncrement,
  formatAddedKg,
  formatKg,
  formatRpe
} from './curve.js';

/**
 * Compute effective ΔRPE combining BOTH perceived RPE delta and repetition shortfall/surplus
 * relative to the prescribed load & target reps.
 */
export function computeEffectiveDeltaRpe({ exercise, loggedSet }) {
  const targetRpe = exercise.effectiveRpe ?? exercise.targetRpe;
  const rawRpeDelta = loggedSet.rpe - targetRpe;

  if (exercise.isTest || exercise.isEmom) {
    return Math.round(rawRpeDelta * 10) / 10;
  }

  const targetReps = exercise.dynamicRepTarget || exercise.reps || 1;
  const actualReps = Number(loggedSet.reps) || targetReps;
  const suggestedKg = exercise.suggestedAddedKg ?? 0;
  const actualKg = Math.max(0, Number(loggedSet.addedKg) || 0);
  const repDiff = targetReps - actualReps;

  let repAdjustment = 0;

  // Shortfall penalty when athlete misses reps at (or below) the prescribed load
  if (repDiff > 0 && actualKg <= suggestedKg + 1.25) {
    repAdjustment =
      targetReps <= 8
        ? Math.min(3.0, repDiff * 1.0)
        : Math.min(2.5, (repDiff / targetReps) * 8.0);
  }
  // Surplus bonus when athlete beats reps at (or above) the prescribed load
  else if (repDiff < 0 && actualKg >= Math.max(0, suggestedKg - 1.25)) {
    const extra = -repDiff;
    repAdjustment =
      targetReps <= 8
        ? -Math.min(2.0, extra * 0.75)
        : -Math.min(2.0, (extra / targetReps) * 6.0);
  }

  return Math.round((rawRpeDelta + repAdjustment) * 10) / 10;
}

/**
 * LEVEL 1 — Evaluate a newly logged set inside an active exercise block
 * and return an actionable suggestion for the next set (respecting active Tendon Cap!).
 */
export function evaluateIntraSessionSet({
  exercise,
  loggedSet,
  bodyweightKg,
  incrementKg = 1.25,
  enduranceBias = 0,
  tendonShield = null
}) {
  const deltaRpe = computeEffectiveDeltaRpe({ exercise, loggedSet });
  const targetReps = exercise.dynamicRepTarget || exercise.reps || 1;
  const missedReps = !exercise.isTest && !exercise.isEmom && loggedSet.reps < targetReps;
  const isStraightSet = !exercise.isEmom && !exercise.isCluster && !exercise.isPaused;
  const est = isStraightSet
    ? estimateE1rmFromSet({
        addedKg: loggedSet.addedKg,
        bodyweightKg,
        reps: loggedSet.reps,
        rpe: loggedSet.rpe,
        enduranceBias
      })
    : null;

  const actualSystemKg = bodyweightKg + Math.max(0, loggedSet.addedKg);

  if (exercise.isTest || exercise.effectiveSets <= 1 || exercise.loadMode === 'bodyweight') {
    return {
      deltaRpe,
      estimate: est,
      action: 'INFO',
      suggestedNextAddedKg: loggedSet.addedKg,
      message: null
    };
  }

  if (deltaRpe >= 1.5) {
    const dropKg = Math.max(incrementKg, roundToIncrement(actualSystemKg * 0.04, incrementKg, false));
    const nextAdded = Math.max(0, roundToIncrement(loggedSet.addedKg - dropKg, incrementKg, false));
    const reasonPrefix = missedReps
      ? `${loggedSet.reps}/${targetReps} reps (écart +${formatRpe(deltaRpe)} RPE eff.)`
      : `RPE +${formatRpe(deltaRpe)} vs cible`;
    return {
      deltaRpe,
      estimate: est,
      action: 'REDUCE',
      severity: 'warn',
      suggestedNextAddedKg: nextAdded,
      message: `${reasonPrefix} → Allège à ${formatAddedKg(nextAdded)} sur la série suivante pour garder un 90° propre.`
    };
  }

  if (deltaRpe >= 1.0) {
    const dropKg = Math.max(incrementKg, roundToIncrement(actualSystemKg * 0.025, incrementKg, false));
    const nextAdded = Math.max(0, roundToIncrement(loggedSet.addedKg - dropKg, incrementKg, false));
    const reasonPrefix = missedReps
      ? `${loggedSet.reps}/${targetReps} reps réalisées`
      : `RPE +${formatRpe(deltaRpe)} vs cible`;
    return {
      deltaRpe,
      estimate: est,
      action: 'REDUCE',
      severity: 'caution',
      suggestedNextAddedKg: nextAdded,
      message: `${reasonPrefix} → Suggestion douce : ${formatAddedKg(nextAdded)} sur la prochaine série.`
    };
  }

  // Never suggest increasing load beyond active Tendon Shield ceiling!
  if (deltaRpe <= -1.0 && !exercise.isCluster && !exercise.isTendonCapped) {
    const bumpKg = deltaRpe <= -1.5 ? incrementKg * 2 : incrementKg;
    const rawNext = roundToIncrement(loggedSet.addedKg + bumpKg, incrementKg, false);
    const cap = tendonShield?.enabled ? tendonShield.capAddedKg : Infinity;
    if (rawNext <= cap) {
      return {
        deltaRpe,
        estimate: est,
        action: 'INCREASE',
        severity: 'positive',
        suggestedNextAddedKg: rawNext,
        message: `Marge nette (${formatRpe(deltaRpe)} RPE) → Tu peux monter à ${formatAddedKg(rawNext)} si le bas du mouvement reste à 0/10.`
      };
    }
  }

  return {
    deltaRpe,
    estimate: est,
    action: 'KEEP',
    severity: 'ok',
    suggestedNextAddedKg: loggedSet.addedKg,
    message: null
  };
}

/**
 * Refine individual intra-session fatigue decay & back-off drop offsets
 * via smooth bounded EWMA (skipping tendon-capped sets and pain/deload/test sessions).
 */
export function refinePersonalCalibration({
  resolvedSession,
  loggedExercises,
  bodyweightKg,
  profile
}) {
  const prevCal = { ...DEFAULT_CALIBRATION, ...(profile.calibration || {}) };
  const nextCal = { ...prevCal };
  const notes = [];

  if (resolvedSession.isDeload || resolvedSession.type === 'TEST_1RM' || resolvedSession.type === 'TEST_REP') {
    return { updatedCalibration: nextCal, calibrationNotes: notes };
  }

  const e1rmSys = profile.workingE1rmSystemKg;
  const bias = profile.enduranceBias || 0;

  // 1. Learn intra-session fatigue rate from fatigued, non-capped, straight RPE sets (priorWorkingSets >= 2)
  const observedRates = [];
  for (const ex of resolvedSession.resolvedExercises) {
    if (
      ex.loadMode === 'rpe' &&
      !ex.isCluster &&
      !ex.isEmom &&
      !ex.isPaused &&
      !ex.isTest &&
      !ex.isTendonCapped &&
      (ex.priorWorkingSets || 0) >= 2
    ) {
      const sets = loggedExercises[ex.id] || [];
      const firstValidSet = sets.find((s) => s.reps > 0 && s.rpe >= 7.0 && s.rpe <= 10);
      if (!firstValidSet) continue;

      const actualSys = bodyweightKg + Math.max(0, Number(firstValidSet.addedKg) || 0);
      const effReps = Math.max(1, firstValidSet.reps + (10 - firstValidSet.rpe));
      const freshExpectedSys = e1rmSys * getPercentAtEffectiveReps(effReps, bias);
      if (freshExpectedSys <= 0) continue;

      const observedDecay = 1 - actualSys / freshExpectedSys;
      const rawRate = observedDecay / ex.priorWorkingSets;
      observedRates.push(Math.max(0.002, Math.min(0.018, rawRate)));
    }
  }

  if (observedRates.length > 0) {
    const meanRate = observedRates.reduce((a, b) => a + b, 0) / observedRates.length;
    const alpha = 0.22;
    const rawDelta = (meanRate - prevCal.fatiguePerPriorSet) * alpha;
    const cappedDelta = Math.max(-0.0015, Math.min(0.0015, rawDelta));
    const nextVal = prevCal.fatiguePerPriorSet + cappedDelta;
    nextCal.fatiguePerPriorSet = Math.round(Math.max(0.003, Math.min(0.016, nextVal)) * 10000) / 10000;
    nextCal.fatigueSamples = (prevCal.fatigueSamples || 0) + 1;

    if (Math.abs(nextCal.fatiguePerPriorSet - prevCal.fatiguePerPriorSet) >= 0.0004) {
      const prevPct = (prevCal.fatiguePerPriorSet * 100).toFixed(2).replace('.', ',');
      const nextPct = (nextCal.fatiguePerPriorSet * 100).toFixed(2).replace('.', ',');
      notes.push(`Fatigue intra-séance affinée (${prevPct} % → ${nextPct} %/série)`);
    }
  }

  // 2. Learn personal back-off drop offset relative to the Top Set (non-capped only)
  const observedOffsets = [];
  for (const ex of resolvedSession.resolvedExercises) {
    if (ex.loadMode === 'backoffDrop' && ex.backoffSourceId && !ex.isTendonCapped) {
      const topLogs = loggedExercises[ex.backoffSourceId] || [];
      const backLogs = (loggedExercises[ex.id] || []).slice(0, ex.effectiveSets);
      if (topLogs.length === 0 || backLogs.length === 0) continue;

      const topSet = topLogs[topLogs.length - 1];
      const topSys = bodyweightKg + Math.max(0, Number(topSet.addedKg) || 0);
      if (topSys <= 0) continue;

      for (const s of backLogs) {
        if (!s.reps || s.rpe < 7.0 || s.rpe > 10) continue;
        const actualSys = bodyweightKg + Math.max(0, Number(s.addedKg) || 0);
        const effDeltaRpe = computeEffectiveDeltaRpe({ exercise: ex, loggedSet: s });
        const idealBackoffSys = actualSys * (1 - effDeltaRpe * 0.025);
        const idealDropPct = 1 - idealBackoffSys / topSys;
        const rawOffset = idealDropPct - ex.backoffDropPct;
        observedOffsets.push(Math.max(-0.025, Math.min(0.035, rawOffset)));
      }
    }
  }

  if (observedOffsets.length > 0) {
    const meanOffset = observedOffsets.reduce((a, b) => a + b, 0) / observedOffsets.length;
    const alpha = 0.22;
    const prevOff = prevCal.backoffDropOffset || 0;
    const rawDelta = (meanOffset - prevOff) * alpha;
    const cappedDelta = Math.max(-0.006, Math.min(0.006, rawDelta));
    const nextOff = prevOff + cappedDelta;
    nextCal.backoffDropOffset = Math.round(Math.max(-0.02, Math.min(0.03, nextOff)) * 10000) / 10000;
    nextCal.backoffSamples = (prevCal.backoffSamples || 0) + 1;

    if (Math.abs(nextCal.backoffDropOffset - prevOff) >= 0.002) {
      const offPct = (nextCal.backoffDropOffset * 100).toFixed(1).replace('.', ',');
      notes.push(`Back-offs affinés (${nextCal.backoffDropOffset >= 0 ? '+' : ''}${offPct} % de décote)`);
    }
  }

  return { updatedCalibration: nextCal, calibrationNotes: notes };
}

/**
 * Compute quantitative summary metrics for a completed dips session.
 */
export function computeSessionMetrics({
  resolvedSession,
  loggedExercises,
  bodyweightKg,
  enduranceBias = 0,
  calibration = DEFAULT_CALIBRATION
}) {
  let rpeDeltaSum = 0;
  let rpeDeltaCount = 0;
  let totalSets = 0;
  let totalReps = 0;
  let totalAddedTonnageKg = 0;
  let totalSystemTonnageKg = 0;
  let maxAddedKg = 0;
  let bestE1rmSystemKg = null;
  let bestE1rmAddedKg = null;
  let bestE1rmReliability = 'low';
  let bestTopSet = null;
  let loadAtRpe8Bands = {};

  const allSets = [];

  for (const ex of resolvedSession.resolvedExercises) {
    const sets = loggedExercises[ex.id] || [];
    for (const set of sets) {
      totalSets++;
      const reps = Number(set.reps) || 0;
      const addedKg = Math.max(0, Number(set.addedKg) || 0);
      const rpe = Number(set.rpe) || ex.effectiveRpe;
      const sysKg = bodyweightKg + addedKg;

      if (addedKg > maxAddedKg) maxAddedKg = addedKg;
      totalReps += reps;
      totalAddedTonnageKg += addedKg * reps;
      totalSystemTonnageKg += sysKg * reps;

      const targetRpe = ex.effectiveRpe ?? ex.targetRpe;
      const deltaRpe = computeEffectiveDeltaRpe({
        exercise: ex,
        loggedSet: { addedKg, reps, rpe }
      });

      // Include in ΔRPE drift unless it's a test OR an intentionally tendon-capped set that felt easy
      const skipEasyCapped = Boolean(ex.isTendonCapped && deltaRpe < 0);
      if (!ex.isTest && !skipEasyCapped) {
        rpeDeltaSum += deltaRpe;
        rpeDeltaCount++;
      }

      const isStraightSet = !ex.isEmom && !ex.isCluster && !ex.isPaused;
      const fatigueMult =
        (ex.priorWorkingSets || 0) >= 2 && ex.loadMode === 'rpe' && !ex.isTendonCapped
          ? computeIntraSessionFatigueMultiplier(ex.priorWorkingSets, calibration.fatiguePerPriorSet)
          : 1.0;

      const normalizedAddedForE1rm =
        fatigueMult < 1.0 ? Math.max(0, sysKg / fatigueMult - bodyweightKg) : addedKg;

      const est = isStraightSet
        ? estimateE1rmFromSet({
            addedKg: normalizedAddedForE1rm,
            bodyweightKg,
            reps,
            rpe,
            enduranceBias
          })
        : null;

      allSets.push({
        exerciseId: ex.id,
        exerciseName: ex.name,
        role: ex.role,
        isStraightSet,
        isTendonCapped: Boolean(ex.isTendonCapped),
        addedKg,
        reps,
        rpe,
        targetRpe,
        deltaRpe: Math.round(deltaRpe * 10) / 10,
        e1rmSystemKg: est ? est.e1rmSystemKg : null,
        reliability: est ? est.reliability : 'low'
      });

      if (est && (est.reliability === 'high' || est.reliability === 'medium')) {
        const rank = (r) => (r === 'high' ? 2 : r === 'medium' ? 1 : 0);
        const betterReliability = rank(est.reliability) > rank(bestE1rmReliability);
        const sameReliabilityHigher =
          rank(est.reliability) === rank(bestE1rmReliability) &&
          (bestE1rmSystemKg === null || est.e1rmSystemKg > bestE1rmSystemKg);

        if (bestE1rmSystemKg === null || betterReliability || sameReliabilityHigher) {
          bestE1rmSystemKg = est.e1rmSystemKg;
          bestE1rmAddedKg = est.e1rmAddedKg;
          bestE1rmReliability = est.reliability;
        }
      }

      if (ex.role === 'TOP_SET' || ex.role === 'ANCHOR' || ex.role === 'TEST_1RM') {
        if (!bestTopSet || addedKg > bestTopSet.addedKg) {
          bestTopSet = { addedKg, reps, rpe, e1rmAddedKg: est?.e1rmAddedKg ?? null };
        }
      }

      if (isStraightSet && rpe >= 7 && rpe <= 9.5) {
        const normSysAtRpe8 = sysKg * (1 + (8 - rpe) * 0.025);
        const normAddedAtRpe8 = Math.round((normSysAtRpe8 - bodyweightKg) * 10) / 10;
        if (reps >= 1 && reps <= 3) {
          loadAtRpe8Bands['1-3r'] = Math.max(loadAtRpe8Bands['1-3r'] ?? -999, normAddedAtRpe8);
        } else if (reps >= 4 && reps <= 6) {
          loadAtRpe8Bands['4-6r'] = Math.max(loadAtRpe8Bands['4-6r'] ?? -999, normAddedAtRpe8);
        } else if (reps >= 7 && reps <= 12) {
          loadAtRpe8Bands['7-12r'] = Math.max(loadAtRpe8Bands['7-12r'] ?? -999, normAddedAtRpe8);
        }
      }
    }
  }

  const avgDeltaRpe = rpeDeltaCount > 0 ? Math.round((rpeDeltaSum / rpeDeltaCount) * 100) / 100 : 0;

  return {
    totalSets,
    totalReps,
    maxAddedKg,
    totalAddedTonnageKg: Math.round(totalAddedTonnageKg),
    totalSystemTonnageKg: Math.round(totalSystemTonnageKg),
    avgDeltaRpe,
    bestE1rmSystemKg,
    bestE1rmAddedKg,
    bestE1rmReliability,
    bestTopSet,
    loadAtRpe8Bands,
    allSets
  };
}

export function getSessionAddedTonnageKg(historyEntry) {
  const m = historyEntry?.metrics;
  if (!m) return 0;
  if (typeof m.totalAddedTonnageKg === 'number' && !Number.isNaN(m.totalAddedTonnageKg)) {
    return Math.round(m.totalAddedTonnageKg);
  }
  const sets = Array.isArray(m.allSets) ? m.allSets : [];
  const sum = sets.reduce((acc, s) => acc + Math.max(0, Number(s.addedKg) || 0) * (Number(s.reps) || 0), 0);
  return Math.round(sum);
}

export function getSessionSystemTonnageKg(historyEntry) {
  const m = historyEntry?.metrics;
  if (!m) return 0;
  if (typeof m.totalSystemTonnageKg === 'number' && !Number.isNaN(m.totalSystemTonnageKg)) {
    return Math.round(m.totalSystemTonnageKg);
  }
  const bw = Number(historyEntry?.bodyweightKg) || 0;
  const sets = Array.isArray(m.allSets) ? m.allSets : [];
  const sum = sets.reduce((acc, s) => acc + (bw + Math.max(0, Number(s.addedKg) || 0)) * (Number(s.reps) || 0), 0);
  return Math.round(sum);
}

/**
 * LEVEL 2 & 3 — Clinical Pain-First Analysis + 3-Session Rolling Hysteresis Engine.
 */
export function analyzeCompletedSession({
  resolvedSession,
  loggedExercises = null,
  metrics,
  checkin,
  profile,
  recentHistory
}) {
  const {
    fatigue = 4,
    sessionRpe = 7.5,
    pecBicepsPain = 0,
    sternumPain = 0,
    elbowPain = 0,
    isOutlier = false,
    note = ''
  } = checkin;

  const pain = Math.max(0, Math.min(10, Math.round(Number(pecBicepsPain ?? 0))));
  const secondaryPain = Math.max(Number(sternumPain || 0), Number(elbowPain || 0));
  const inc = profile.incrementKg || 1.25;
  const bw = checkin.bodyweightKg || profile.bodyweightKg;

  const currentE1rmSys = profile.workingE1rmSystemKg;
  let newE1rmSys = currentE1rmSys;
  let newEnduranceBias = profile.enduranceBias || 0;
  let nextSessionModifier = null;

  const prevShield = { ...DEFAULT_TENDON_SHIELD, ...(profile.tendonShield || {}) };
  const nextShield = { ...prevShield, lastPainScore: pain, lastCapChangeKg: 0 };
  const maxSessionAddedKg = metrics.maxAddedKg ?? 0;

  // Build 3-session rolling window (excluding deloads, outliers, and pain-flare sessions from RPE drift)
  const priorClean = recentHistory
    .filter((h) => !h.isDeload && !h.isOutlier && (h.pecBicepsPain ?? 0) === 0)
    .slice(-2);

  const windowSessions =
    resolvedSession.isDeload || isOutlier || pain > 0
      ? priorClean
      : [...priorClean, { avgDeltaRpe: metrics.avgDeltaRpe, fatigue, bestE1rmSystemKg: metrics.bestE1rmSystemKg }];

  const rollingAvgDeltaRpe =
    windowSessions.length > 0
      ? Math.round((windowSessions.reduce((s, x) => s + (x.avgDeltaRpe || 0), 0) / windowSessions.length) * 100) / 100
      : 0;

  const lastTwo = windowSessions.slice(-2);
  const twoConsecutiveHard = lastTwo.length === 2 && lastTwo.every((x) => x.avgDeltaRpe >= 0.85);
  const twoConsecutiveEasy = lastTwo.length === 2 && lastTwo.every((x) => x.avgDeltaRpe <= -0.65);
  const twoConsecutiveE1rmDrop =
    lastTwo.length === 2 &&
    lastTwo.every((x) => x.bestE1rmSystemKg && x.bestE1rmSystemKg <= currentE1rmSys * 0.965);
  const threeConsecutiveHard =
    windowSessions.length === 3 && windowSessions.every((x) => x.avgDeltaRpe >= 0.85);

  let decisionType = 'HOLD_NOMINAL';
  let decisionBadge = 'FEU VERT · 0/10 DOULEUR';
  let decisionTone = 'ok'; // 'ok' | 'positive' | 'warn' | 'alert'
  let headline = 'Séance parfaitement dans la cible à 0/10 douleur.';
  let explanation = `ΔRPE moyen de ${metrics.avgDeltaRpe >= 0 ? '+' : ''}${formatRpe(metrics.avgDeltaRpe)} (tendance 3 séances : ${rollingAvgDeltaRpe >= 0 ? '+' : ''}${formatRpe(rollingAvgDeltaRpe)}). Le bloc suit sa trajectoire nominale.`;
  let tendonNote = '';

  // ==================== PRIORITY 1: EXPONENTIAL PAIN PROTOCOL (1/10 ALREADY TRIGGERS!) ====================
  if (pain >= 3) {
    // RED: Immediate tendon protection
    const floor = prevShield.floorAddedKg || 30;
    const referenceLoad = maxSessionAddedKg > 0 ? Math.min(prevShield.capAddedKg, maxSessionAddedKg) : prevShield.capAddedKg;
    const nextCap = Math.max(floor, roundToIncrement(referenceLoad - 10, inc, false));
    nextShield.enabled = true;
    nextShield.capAddedKg = nextCap;
    nextShield.painFreeStreak = 0;
    nextShield.lastCapChangeKg = Math.round((nextCap - prevShield.capAddedKg) * 100) / 100;

    decisionType = 'PAIN_RED_PROTECT';
    decisionBadge = `STOP LOURD · DOULEUR ${pain}/10`;
    decisionTone = 'alert';
    nextSessionModifier = {
      type: 'PAIN_RED',
      volumeScale: 0.60,
      rpeCapDelta: -1.5,
      maxRpeHardCap: 7.0,
      reason: `Douleur insertion pec/biceps à ${pain}/10 : plafond abaissé à ${formatAddedKg(nextCap)}, volume −40 % et RPE plafonné à 7,0. Si la gêne persiste à 24–48 h, repos complet 3–5 jours avant reprise.`
    };
    headline = `Protection tendineuse activée · Plafond ramené à ${formatAddedKg(nextCap)}.`;
    explanation = `Douleur ${pain}/10 sur l’insertion pec/biceps gauche : on coupe immédiatement la surcharge lourde (−10 kg de plafond, −40 % de volume, RPE max 7,0) pour stopper la flambée inflammatoire. Si une gêne persiste demain ou après-demain, prends 3 à 5 jours de repos complet + isométrie douce en appui.`;
  } else if (pain === 2) {
    // ORANGE: Threshold crossed -> Step back -5 kg + -30% vol + -1.0 RPE
    const floor = Math.max(35, prevShield.floorAddedKg || 30);
    const referenceLoad = maxSessionAddedKg > 0 ? Math.min(prevShield.capAddedKg, maxSessionAddedKg) : prevShield.capAddedKg;
    const nextCap = Math.max(floor, roundToIncrement(referenceLoad - 5, inc, false));
    nextShield.enabled = true;
    nextShield.capAddedKg = nextCap;
    nextShield.painFreeStreak = 0;
    nextShield.lastCapChangeKg = Math.round((nextCap - prevShield.capAddedKg) * 100) / 100;

    decisionType = 'PAIN_ORANGE_STEPBACK';
    decisionBadge = 'RECUL TENDINEUX (2/10)';
    decisionTone = 'warn';
    nextSessionModifier = {
      type: 'PAIN_ORANGE',
      volumeScale: 0.70,
      rpeCapDelta: -1.0,
      maxRpeHardCap: 7.5,
      reason: `Douleur 2/10 (seuil dépassé) : recul du plafond à ${formatAddedKg(nextCap)}, −30 % de volume, −1,0 RPE et descente lente 3 s + pause 1 s à 90° strict.`
    };
    headline = `Seuil dépassé (2/10) · Recul protecteur à ${formatAddedKg(nextCap)}.`;
    explanation = `Cette zone réagit de façon exponentielle : on recule immédiatement le plafond de −5 kg (${formatAddedKg(nextCap)}), on allège la prochaine séance (−30 % volume, −1,0 RPE) et on interdit tout rebond en bas pour éteindre l’irritation avant qu’elle ne s’installe.`;
  } else if (pain === 1) {
    // YELLOW: 1/10 is ALREADY an early warning! Freeze cap + -15% vol + -0.5 RPE + strict tempo
    nextShield.enabled = true;
    nextShield.painFreeStreak = 0;
    nextShield.lastCapChangeKg = 0;

    decisionType = 'PAIN_YELLOW_HOLD';
    decisionBadge = 'SIGNAL PRÉCOCE (1/10) · GEL';
    decisionTone = 'warn';
    nextSessionModifier = {
      type: 'PAIN_YELLOW',
      volumeScale: 0.85,
      rpeCapDelta: -0.5,
      maxRpeHardCap: 7.5,
      reason: `Signal précoce 1/10 : plafond tendineux gelé à ${formatAddedKg(prevShield.capAddedKg)}, −15 % de volume, −0,5 RPE et tempo strict 3-1-1 à 90° (sans descendre trop bas).`
    };
    headline = `Signal précoce 1/10 détecté · Plafond gelé à ${formatAddedKg(prevShield.capAddedKg)}.`;
    explanation = `1/10 sur l’insertion pec/biceps est déjà un signal d’alerte : on stoppe la montée du plafond (+0 kg), on retire ~15 % de volume et −0,5 RPE sur la séance suivante avec descente lente 3 s et arrêt strict à 90°. Objectif : revenir à 0/10 dès la prochaine séance.`;
  } else {
    // ==================== PAIN === 0/10 (GREEN — IDEAL!) ====================
    nextShield.painFreeStreak = (prevShield.painFreeStreak || 0) + 1;
    if (maxSessionAddedKg > (prevShield.peakPainFreeAddedKg || 0)) {
      nextShield.peakPainFreeAddedKg = maxSessionAddedKg;
    }

    // Automatic Progressive Tendon Cap Unlock on qualifying 0/10 non-deload sessions
    const e1rmAdded = Math.max(0, currentE1rmSys - bw);
    const maxUsefulCap = roundToIncrement(e1rmAdded * 1.05, inc, false);
    const touchedCapZone = maxSessionAddedKg >= Math.max(0, prevShield.capAddedKg - 7.5);

    if (
      prevShield.enabled &&
      !resolvedSession.isDeload &&
      !isOutlier &&
      touchedCapZone &&
      prevShield.capAddedKg < maxUsefulCap
    ) {
      const unlockStep = prevShield.capAddedKg < 70 ? 2.5 : 1.25;
      const nextCap = Math.min(maxUsefulCap, roundToIncrement(prevShield.capAddedKg + unlockStep, inc, false));
      if (nextCap > prevShield.capAddedKg) {
        nextShield.capAddedKg = nextCap;
        nextShield.lastCapChangeKg = Math.round((nextCap - prevShield.capAddedKg) * 100) / 100;
        tendonNote = `🛡 Plafond tendineux débloqué : ${formatAddedKg(prevShield.capAddedKg)} → ${formatAddedKg(nextCap)} (0/10 douleur · série de ${nextShield.painFreeStreak}).`;
      }
    }

    // 0. OUTLIER SESSION (0/10 pain) -> archive cleanly without altering strength calibration
    if (isOutlier && resolvedSession.type !== 'TEST_1RM') {
      decisionType = 'OUTLIER_EXCLUDED';
      decisionBadge = 'SÉANCE ATYPIQUE (0/10)';
      decisionTone = 'ok';
      headline = 'Séance archivée sans impacter ta courbe de force.';
      explanation = 'Tu as marqué cette séance comme atypique (sommeil, repas, stress…). Tes séries, ton tonnage et ton 0/10 douleur restent archivés sans modifier la calibration.';
    }
    // 1. Official 1RM Test Calibration
    else if (resolvedSession.type === 'TEST_1RM' && metrics.bestE1rmSystemKg) {
      const testedBest = metrics.allSets
        .filter((s) => s.reps === 1)
        .reduce((best, s) => {
          const sys = bw + s.addedKg;
          return sys > best ? sys : best;
        }, 0);

      if (testedBest > currentE1rmSys) {
        newE1rmSys = Math.round(testedBest * 10) / 10;
        decisionType = 'TEST_CALIBRATION_UP';
        decisionBadge = 'NOUVEAU 1RM CALIBRÉ';
        decisionTone = 'positive';
        headline = `Nouveau plafond validé à 0/10 douleur : ${formatAddedKg(newE1rmSys - bw)} !`;
        explanation = `Ta courbe système passe de ${formatKg(currentE1rmSys)} à ${formatKg(newE1rmSys)}. Toutes les charges cibles du Bloc 4 et du Macrocycle suivant s’alignent sur ce nouveau niveau.`;
      } else {
        decisionType = 'TEST_CALIBRATION_HOLD';
        decisionBadge = 'TEST 1RM ARCHIVÉ';
        decisionTone = 'ok';
        headline = 'Test 1RM complété à 0/10 douleur et archivé.';
        explanation = `Meilleur essai système à ${formatKg(testedBest || currentE1rmSys)}. La base de travail (${formatKg(currentE1rmSys)}) est conservée pour attaquer le Bloc 4 Endurance de Force.`;
      }
    }
    // 2. Confirmed Multi-Session Fatigue / Performance Drift (Hysteresis!)
    else if (
      !resolvedSession.isDeload &&
      (twoConsecutiveHard ||
        twoConsecutiveE1rmDrop ||
        (windowSessions.length === 3 && rollingAvgDeltaRpe >= 0.9 && fatigue >= 7))
    ) {
      decisionType = 'FATIGUE_ADJUSTMENT';
      decisionBadge = threeConsecutiveHard ? 'RECALIBRATION − & ALLÈGEMENT' : 'ALLÈGEMENT CONTRÔLÉ';
      decisionTone = 'warn';

      if (threeConsecutiveHard || twoConsecutiveE1rmDrop) {
        const dropKg = Math.min(2.5, Math.max(1.25, currentE1rmSys * 0.015));
        newE1rmSys = Math.round((currentE1rmSys - dropKg) * 10) / 10;
      }

      nextSessionModifier = {
        type: 'FATIGUE',
        volumeScale: 0.78,
        rpeCapDelta: -0.5,
        reason: `Tendance difficile confirmée (ΔRPE effectif +${formatRpe(rollingAvgDeltaRpe)}) : −20 % de volume et −0,5 RPE sur la prochaine séance.`
      };
      headline =
        newE1rmSys < currentE1rmSys
          ? `Charges recalibrées (${formatKg(newE1rmSys)} sys) + allègement ciblé.`
          : 'Dérive de fatigue confirmée sur plusieurs séances.';
      explanation = `Écart moyen de +${formatRpe(metrics.avgDeltaRpe)} RPE effectif (tendance glissante +${formatRpe(rollingAvgDeltaRpe)}, fatigue ${fatigue}/10). On allège la séance suivante (~20 % de volume) pour relancer la progression sans exposer les tendons.`;
    }
    // 3. Confirmed Positive Adaptation (only when not artificially capped!)
    else if (
      !resolvedSession.isDeload &&
      !resolvedSession.anyTendonCapped &&
      fatigue <= 6 &&
      (twoConsecutiveEasy ||
        (metrics.bestE1rmSystemKg &&
          metrics.bestE1rmReliability === 'high' &&
          metrics.bestE1rmSystemKg >= currentE1rmSys * 1.022 &&
          priorClean.length >= 1 &&
          (priorClean[priorClean.length - 1].bestE1rmSystemKg ?? 0) >= currentE1rmSys * 1.015))
    ) {
      const gainPct = twoConsecutiveEasy ? 0.0175 : 0.015;
      const rawGain = Math.min(2.5, Math.max(1.25, currentE1rmSys * gainPct));
      newE1rmSys = Math.round((currentE1rmSys + rawGain) * 10) / 10;
      decisionType = 'UPGRADE_CURVE';
      decisionBadge = 'RECALIBRATION +';
      decisionTone = 'positive';
      headline = `Progression confirmée : courbe relevée de +${formatKg(rawGain)}.`;
      explanation = `Deux séances consécutives à 0/10 douleur plus faciles que prévu (ΔRPE glissant ${formatRpe(rollingAvgDeltaRpe)}). L’estimation de force système monte à ${formatKg(newE1rmSys)} (e1RM ~${formatAddedKg(newE1rmSys - bw)}).`;
    }
    // 4. HYSTERESIS GUARD: Single Isolated Hard Session -> HOLD!
    else if (!resolvedSession.isDeload && metrics.avgDeltaRpe >= 0.9) {
      decisionType = 'HOLD_ISOLATED';
      decisionBadge = 'MAINTENU (HYSTÉRÉSIS)';
      decisionTone = 'ok';
      headline = 'Séance exigeante à 0/10 douleur — programme maintenu.';
      explanation = `ΔRPE de +${formatRpe(metrics.avgDeltaRpe)} aujourd’hui, mais tendance glissante maîtrisée (${rollingAvgDeltaRpe >= 0 ? '+' : ''}${formatRpe(rollingAvgDeltaRpe)}). Un seul jour difficile ne justifie pas de modifier la programmation.`;
    }
    // 5. Gentle Endurance Bias Calibration on Endurance/Rep-Test Sessions
    else if (resolvedSession.type === 'TEST_REP' || resolvedSession.type === 'ENDURANCE') {
      if (metrics.avgDeltaRpe <= -1.0 && fatigue <= 6 && !resolvedSession.anyTendonCapped) {
        newEnduranceBias = Math.min(0.08, Math.round((newEnduranceBias + 0.008) * 1000) / 1000);
        decisionType = 'ENDURANCE_CALIBRATION';
        decisionBadge = 'ENDURANCE EN HAUSSE';
        decisionTone = 'positive';
        headline = 'Grosse capacité de répétitions sur cette séance.';
        explanation = `Tes séries longues passent nettement plus facilement que prévu (ΔRPE ${formatRpe(metrics.avgDeltaRpe)}). La pente d’endurance est légèrement relevée.`;
      }
    }

    if (resolvedSession.isDeload && decisionType === 'HOLD_NOMINAL') {
      decisionBadge = 'DELOAD VALIDÉ · 0/10';
      decisionTone = 'positive';
      headline = 'Décharge tendineuse & nerveuse parfaitement exécutée.';
      explanation = 'Fatigue dissipée et collagène tendineux consolidé à 0/10 douleur. Tu arrives surcompensé sur le bloc suivant.';
    } else if (tendonNote && decisionType === 'HOLD_NOMINAL') {
      decisionBadge = `PLAFOND +${String(nextShield.lastCapChangeKg).replace('.', ',')} KG · 0/10`;
      decisionTone = 'positive';
      headline = `Palier validé sans douleur → Plafond monté à ${formatAddedKg(nextShield.capAddedKg)} !`;
    }
  }

  // Informational secondary joint note (sternum / triceps elbow)
  if (secondaryPain >= 4) {
    explanation += ` · Suivi secondaire : gêne sternum/coude (${secondaryPain}/10) notée — veille à la largeur de barres et à la dépression scapulaire.`;
  }

  // Refine personal intra-session fatigue & back-off calibration (only when pain === 0 and not outlier)
  const { updatedCalibration, calibrationNotes } =
    loggedExercises && !isOutlier && pain === 0
      ? refinePersonalCalibration({
          resolvedSession,
          loggedExercises,
          bodyweightKg: bw,
          profile
        })
      : {
          updatedCalibration: { ...DEFAULT_CALIBRATION, ...(profile.calibration || {}) },
          calibrationNotes: []
        };

  const extraParts = [];
  if (tendonNote) extraParts.push(tendonNote);
  if (calibrationNotes.length > 0) extraParts.push(calibrationNotes.join(' · '));

  const fullExplanation = extraParts.length > 0 ? `${explanation} · ${extraParts.join(' · ')}` : explanation;

  const coachDecision = {
    id: `DEC-${Date.now()}`,
    dateIso: new Date().toISOString(),
    sessionId: resolvedSession.id,
    sessionTitle: resolvedSession.title,
    decisionType,
    decisionBadge,
    decisionTone,
    headline,
    explanation: fullExplanation,
    calibrationNotes,
    metricsSnapshot: {
      avgDeltaRpe: metrics.avgDeltaRpe,
      rollingAvgDeltaRpe,
      bestE1rmSystemKg: metrics.bestE1rmSystemKg,
      bestE1rmAddedKg: metrics.bestE1rmAddedKg,
      fatigue,
      sessionRpe,
      pecBicepsPain: pain,
      sternumPain,
      elbowPain,
      tendonCapBeforeKg: prevShield.capAddedKg,
      tendonCapAfterKg: nextShield.capAddedKg,
      isOutlier,
      e1rmBeforeKg: currentE1rmSys,
      e1rmAfterKg: newE1rmSys
    },
    note
  };

  return {
    newE1rmSystemKg: newE1rmSys,
    newEnduranceBias,
    updatedCalibration,
    updatedTendonShield: nextShield,
    nextSessionModifier,
    coachDecision
  };
}

/**
 * Detect any new personal records beaten during a completed dips session.
 */
export function detectNewRecords(allSets, bodyweightKg, currentRecords) {
  const newPrs = [];
  const todayStr = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });

  const bestByLoad = new Map();
  for (const s of allSets) {
    if (s.isStraightSet === false) continue;
    const key = Math.round(s.addedKg * 100) / 100;
    const prev = bestByLoad.get(key);
    if (!prev || s.reps > prev.reps) {
      bestByLoad.set(key, s);
    }
  }

  const updatedRecords = currentRecords.map((r) => ({ ...r }));
  const highestExistingKg = updatedRecords.reduce((max, r) => (r.addedKg > max ? r.addedKg : max), 0);

  for (const [addedKg, bestSet] of bestByLoad.entries()) {
    const existingIdx = updatedRecords.findIndex((r) => Math.abs(r.addedKg - addedKg) < 0.01);
    if (existingIdx >= 0) {
      const existing = updatedRecords[existingIdx];
      if (bestSet.reps > existing.reps) {
        const diff = bestSet.reps - existing.reps;
        updatedRecords[existingIdx] = {
          ...existing,
          reps: bestSet.reps,
          bodyweightKg,
          status: 'validated',
          date: todayStr,
          note: `Validé en prépa (+${diff} rep${diff > 1 ? 's' : ''} · RPE ${formatRpe(bestSet.rpe)})`
        };
        newPrs.push({
          addedKg,
          reps: bestSet.reps,
          previousReps: existing.reps
        });
      } else if (bestSet.reps === existing.reps && existing.status === 'historical') {
        updatedRecords[existingIdx] = {
          ...existing,
          bodyweightKg,
          status: 'validated',
          date: todayStr,
          note: `Confirmé en prépa (RPE ${formatRpe(bestSet.rpe)})`
        };
      }
    } else if (addedKg > highestExistingKg && bestSet.reps >= 1) {
      updatedRecords.push({
        addedKg,
        reps: bestSet.reps,
        bodyweightKg,
        status: 'validated',
        date: todayStr,
        note: `Nouveau record absolu (RPE ${formatRpe(bestSet.rpe)})`
      });
      newPrs.push({
        addedKg,
        reps: bestSet.reps,
        previousReps: 0
      });
    }
  }

  updatedRecords.sort((a, b) => b.addedKg - a.addedKg);

  return {
    updatedRecords,
    newPrs
  };
}
