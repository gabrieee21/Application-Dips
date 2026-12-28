/**
 * ELITE DIPS COACH — Individual Load-Rep-RPE Mathematical Model (System Load)
 *
 * All calculations operate strictly on Total System Load:
 *   M_tot = Bodyweight + AddedLoad
 *
 * Calibrated for weighted dips biomechanics & strong streetlifting athlete profile
 * (default 80 kg BW, muscular e1RM ~+95 kg / 175 kg system, validated pain-free start +50 kg):
 *   3x6 @ +65 kg (~RPE 8) | 2x8 @ +60 kg (~RPE 8) | ~18RM @ +50 kg | ~25-30RM @ +30 kg
 */

/**
 * Calibrated empirical anchor curve for weighted dips:
 * [effectiveRepsAtRpe10, fractionOf1rmSystem]
 * Monotonically decreasing smooth piecewise-linear lookup.
 */
export const BASE_ANCHOR_CURVE = [
  [1, 1.000],
  [2, 0.955],
  [3, 0.928],
  [4, 0.910],
  [5, 0.892],
  [6, 0.872],
  [7, 0.851],
  [8, 0.830],
  [10, 0.802],
  [12, 0.785],
  [14, 0.770],
  [16, 0.756],
  [18, 0.742],
  [22, 0.700],
  [26, 0.652],
  [28, 0.630],
  [34, 0.576],
  [42, 0.514],
  [50, 0.460]
];

export const DEFAULT_CALIBRATION = {
  fatiguePerPriorSet: 0.0085, // 0.85% system load decay per prior hard working set (bounds: 0.3% .. 1.6%)
  backoffDropOffset: 0.0,     // Learned delta on top of prescribed backoffDropPct (bounds: -2.0% .. +3.0%)
  fatigueSamples: 0,
  backoffSamples: 0
};

/**
 * Progressive Tendon Load Ceiling ("Bouclier Tendineux")
 * Protects the left anterior shoulder / pec-biceps insertion at the bottom of weighted dips.
 * Starts conservatively at validated pain-free +50 kg and unlocks ONLY on 0/10 pain sessions.
 */
export const DEFAULT_TENDON_SHIELD = {
  enabled: true,
  capAddedKg: 50.0,
  floorAddedKg: 30.0,
  painFreeStreak: 0,
  lastPainScore: 0,
  lastCapChangeKg: 0,
  peakPainFreeAddedKg: 50.0
};

export const DEFAULT_PROFILE = {
  name: 'Athlète',
  bodyweightKg: 80.0,
  targetAdded1rmKg: 100.0,
  incrementKg: 1.25,
  standard: 'Streetlifting strict 90° (épaule au niveau / sous le coude)',
  equipment: 'Barres parallèles + ceinture de lest',
  watchZone: 'Insertion Pec / Biceps gauche (creux axillaire · bas du mouvement)',
  workingE1rmSystemKg: 175.0, // 80.0 kg BW + 95.0 kg muscular e1RM
  enduranceBias: 0.0,         // Adjusts curve slope for reps >= 6 (-0.14 to +0.10)
  calibration: { ...DEFAULT_CALIBRATION },
  tendonShield: { ...DEFAULT_TENDON_SHIELD },
  theme: 'light', // 'light' (Ambre Dips · Clair sculpté) | 'dark' (Ambre Dips · Noir OLED pur)
  restSoundEnabled: true
};

/**
 * Compute acute intra-session fatigue multiplier on System Load based on
 * the number of hard working sets already completed earlier in the session.
 * Bounded safely so total acute fatigue discount never exceeds 12%.
 */
export function computeIntraSessionFatigueMultiplier(priorWorkingSets, fatiguePerPriorSet = 0.0085) {
  const n = Math.max(0, Number(priorWorkingSets) || 0);
  if (n < 2) return 1.0;
  const rate = Math.max(0.003, Math.min(0.018, Number(fatiguePerPriorSet) || 0.0085));
  const decay = Math.min(0.12, n * rate);
  return Math.round((1 - decay) * 10000) / 10000;
}

/**
 * Initial historical & current dips records table tailored to the athlete's real profile.
 */
export const INITIAL_RECORDS = [
  { addedKg: 90.0, reps: 1,  bodyweightKg: 80.0, status: 'historical', date: 'Réf. initiale', note: 'Plafond historique (~90 kg max)' },
  { addedKg: 65.0, reps: 6,  bodyweightKg: 80.0, status: 'historical', date: 'Réf. initiale', note: 'Travail validé : 3×6' },
  { addedKg: 60.0, reps: 8,  bodyweightKg: 80.0, status: 'historical', date: 'Réf. initiale', note: 'Travail validé : 2×8' },
  { addedKg: 50.0, reps: 18, bodyweightKg: 80.0, status: 'validated',  date: 'Actuel',        note: '~18 reps max (3×12 à 0/10 douleur)' },
  { addedKg: 40.0, reps: 22, bodyweightKg: 80.0, status: 'historical', date: 'Estimé',        note: 'Estimé sur ta courbe' },
  { addedKg: 30.0, reps: 30, bodyweightKg: 80.0, status: 'historical', date: 'Réf. initiale', note: 'Record historique 30 reps (~25 actuelles)' },
  { addedKg: 20.0, reps: 34, bodyweightKg: 80.0, status: 'historical', date: 'Estimé',        note: 'Estimé sur ta courbe' },
  { addedKg: 0.0,  reps: 48, bodyweightKg: 80.0, status: 'historical', date: 'Estimé',        note: 'Estimé sur ta courbe PDC' }
];

/**
 * Round a value strictly to the athlete's plate increment (default 1.25 kg).
 * Clamps at >= 0 for added load.
 */
export function roundToIncrement(kg, incrementKg = 1.25, allowNegative = false) {
  const step = incrementKg > 0 ? incrementKg : 1.25;
  const rounded = Math.round(kg / step) * step;
  const fixed = Math.round(rounded * 100) / 100;
  return allowNegative ? fixed : Math.max(0, fixed);
}

/**
 * Convert RPE (6.0–10.0) to RIR (0–4).
 */
export function rpeToRir(rpe) {
  return Math.max(0, Math.round((10 - rpe) * 10) / 10);
}

/**
 * Compute % of 1RM system load at a given effective repetition count (reps + RIR).
 * Incorporates optional enduranceBias (shifts high-rep curve smoothly for reps > 5).
 */
export function getPercentAtEffectiveReps(effectiveReps, enduranceBias = 0) {
  const r = Math.max(1, effectiveReps);
  let basePct = 0.460;

  if (r <= BASE_ANCHOR_CURVE[0][0]) {
    basePct = BASE_ANCHOR_CURVE[0][1];
  } else if (r >= BASE_ANCHOR_CURVE[BASE_ANCHOR_CURVE.length - 1][0]) {
    const last = BASE_ANCHOR_CURVE[BASE_ANCHOR_CURVE.length - 1];
    const extra = r - last[0];
    basePct = Math.max(0.30, last[1] - extra * 0.0045);
  } else {
    for (let i = 0; i < BASE_ANCHOR_CURVE.length - 1; i++) {
      const [r1, p1] = BASE_ANCHOR_CURVE[i];
      const [r2, p2] = BASE_ANCHOR_CURVE[i + 1];
      if (r >= r1 && r <= r2) {
        const t = (r - r1) / (r2 - r1);
        basePct = p1 + t * (p2 - p1);
        break;
      }
    }
  }

  if (enduranceBias !== 0 && r > 5) {
    const weight = Math.min(1, (r - 5) / 15);
    basePct = Math.min(0.98, Math.max(0.30, basePct + enduranceBias * weight));
  }

  return basePct;
}

/**
 * Fit an individual enduranceBias parameter so the curve matches BOTH
 * the athlete's 1RM (left anchor) AND a high-rep submax/BW reference (right anchor).
 */
export function solveEnduranceBias({ bodyweightKg, e1rmSystemKg, bwMaxReps, addedKg = 0 }) {
  const reps = Number(bwMaxReps);
  if (!reps || reps < 6 || !bodyweightKg || !e1rmSystemKg || e1rmSystemKg <= bodyweightKg) {
    return 0;
  }
  const actualPct = (bodyweightKg + Math.max(0, Number(addedKg) || 0)) / e1rmSystemKg;
  const basePctAtReps = getPercentAtEffectiveReps(reps, 0);
  const weight = Math.min(1, (reps - 5) / 15);
  if (weight <= 0) return 0;
  const rawBias = (actualPct - basePctAtReps) / weight;
  const clamped = Math.max(-0.14, Math.min(0.10, rawBias));
  return Math.round(clamped * 1000) / 1000;
}

/**
 * Fit an individual enduranceBias parameter from 1 or more sub-max test points
 * anchored on e1rmSystemKg via weighted least-squares.
 */
export function solveEnduranceBiasFromPoints({ bodyweightKg, e1rmSystemKg, points = [] }) {
  if (!bodyweightKg || !e1rmSystemKg || e1rmSystemKg <= bodyweightKg) return 0;
  let num = 0;
  let den = 0;
  for (const pt of points) {
    if (!pt || !pt.reps || pt.reps <= 0) continue;
    const rpe = pt.rpe ?? 10;
    const effReps = Math.max(1, Number(pt.reps) + (10 - Number(rpe)));
    if (effReps <= 5.5) continue;
    const actualSys = bodyweightKg + Math.max(0, Number(pt.addedKg) || 0);
    const actualPct = actualSys / e1rmSystemKg;
    const basePct = getPercentAtEffectiveReps(effReps, 0);
    const w = Math.min(1, (effReps - 5) / 15);
    if (w <= 0) continue;
    num += w * (actualPct - basePct);
    den += w * w;
  }
  if (den <= 0) return 0;
  const rawBias = num / den;
  const clamped = Math.max(-0.14, Math.min(0.10, rawBias));
  return Math.round(clamped * 1000) / 1000;
}

/**
 * Predict target added load (kg, rounded to plate increment) for given reps & target RPE.
 */
export function predictAddedLoadKg({
  reps,
  targetRpe,
  e1rmSystemKg,
  bodyweightKg,
  incrementKg = 1.25,
  enduranceBias = 0
}) {
  const effectiveReps = Math.max(1, reps + (10 - targetRpe));
  const pct = getPercentAtEffectiveReps(effectiveReps, enduranceBias);
  const targetSystemKg = e1rmSystemKg * pct;
  const rawAdded = targetSystemKg - bodyweightKg;
  return {
    addedKg: roundToIncrement(rawAdded, incrementKg, false),
    systemKg: Math.round(targetSystemKg * 10) / 10,
    percent1rmSystem: Math.round(pct * 1000) / 10
  };
}

/**
 * Predict target added load from a direct % of 1RM system (used for speed/clusters/peaking).
 */
export function predictLoadFromSystemPercent({
  systemPct,
  e1rmSystemKg,
  bodyweightKg,
  incrementKg = 1.25
}) {
  const targetSystemKg = e1rmSystemKg * systemPct;
  const rawAdded = targetSystemKg - bodyweightKg;
  return {
    addedKg: roundToIncrement(rawAdded, incrementKg, false),
    systemKg: Math.round(targetSystemKg * 10) / 10,
    percent1rmSystem: Math.round(systemPct * 1000) / 10
  };
}

/**
 * Predict expected max reps (at RPE 10) or target reps (at targetRpe) for a given added load.
 */
export function predictRepsForLoad({
  addedKg,
  targetRpe = 10,
  e1rmSystemKg,
  bodyweightKg,
  enduranceBias = 0
}) {
  const systemKg = bodyweightKg + addedKg;
  const targetPct = systemKg / e1rmSystemKg;
  if (targetPct >= 1.0) return targetRpe >= 10 ? 1 : 0;

  let low = 1;
  let high = 75;
  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2;
    const p = getPercentAtEffectiveReps(mid, enduranceBias);
    if (p > targetPct) {
      low = mid;
    } else {
      high = mid;
    }
  }
  const effectiveReps = (low + high) / 2;
  const reps = effectiveReps - (10 - targetRpe);
  return Math.max(1, Math.round(reps));
}

/**
 * Estimate System e1RM from a logged set.
 * Marks reliability: high (reps <= 6, RPE >= 7), medium (reps 7-12, RPE >= 7), low otherwise.
 */
export function estimateE1rmFromSet({
  addedKg,
  bodyweightKg,
  reps,
  rpe,
  enduranceBias = 0
}) {
  if (!reps || reps <= 0 || !rpe || rpe < 5) {
    return null;
  }
  const systemKg = bodyweightKg + Math.max(0, addedKg);
  const effectiveReps = Math.max(1, reps + (10 - rpe));
  const pct = getPercentAtEffectiveReps(effectiveReps, enduranceBias);
  const e1rmSystemKg = systemKg / pct;
  const e1rmAddedKg = e1rmSystemKg - bodyweightKg;

  let reliability = 'low';
  if (reps <= 6 && rpe >= 7 && rpe <= 10) {
    reliability = 'high';
  } else if (reps <= 12 && rpe >= 7 && rpe <= 10) {
    reliability = 'medium';
  }

  return {
    systemKg: Math.round(systemKg * 10) / 10,
    e1rmSystemKg: Math.round(e1rmSystemKg * 10) / 10,
    e1rmAddedKg: Math.round(e1rmAddedKg * 10) / 10,
    relativeStrength: Math.round((e1rmSystemKg / bodyweightKg) * 100) / 100,
    percentUsed: Math.round(pct * 1000) / 10,
    reliability
  };
}

/**
 * Calculate back-off added load based on a completed Top Set's actual system load and drop %.
 */
export function calculateSystemLoadDrop({
  topSetAddedKg,
  bodyweightKg,
  dropFraction,
  incrementKg = 1.25
}) {
  const topSystemKg = bodyweightKg + Math.max(0, topSetAddedKg);
  const targetSystemKg = topSystemKg * (1 - dropFraction);
  const addedKg = roundToIncrement(targetSystemKg - bodyweightKg, incrementKg, false);
  return {
    addedKg,
    systemKg: Math.round((bodyweightKg + addedKg) * 10) / 10
  };
}

/**
 * Generate a joint-safe progressive dips warm-up ramp up to the first working load.
 * Includes scapular depression support hold + slow 3s controlled eccentrics to prep
 * the anterior shoulder capsule, long biceps tendon, sternum and triceps.
 */
export function generateWarmupRamp(targetAddedKg, bodyweightKg, incrementKg = 1.25) {
  const steps = [
    {
      addedKg: 0,
      reps: 6,
      label: 'Appui bras tendus 25 s (dépression scapulaire) + 6 dips lents 90° (test 0/10)'
    }
  ];
  if (targetAddedKg <= 15) return steps;

  const fractions =
    targetAddedKg >= 75
      ? [0.26, 0.48, 0.68, 0.82, 0.91]
      : targetAddedKg >= 50
        ? [0.34, 0.58, 0.78, 0.90]
        : targetAddedKg >= 30
          ? [0.42, 0.72, 0.88]
          : [0.50, 0.80];

  const repsMap =
    targetAddedKg >= 75
      ? [5, 4, 3, 2, 1]
      : targetAddedKg >= 50
        ? [5, 3, 2, 1]
        : targetAddedKg >= 30
          ? [5, 3, 1]
          : [5, 2];

  let prev = 0;
  fractions.forEach((f, idx) => {
    const kg = roundToIncrement(targetAddedKg * f, incrementKg, false);
    if (kg > prev && kg < targetAddedKg) {
      steps.push({
        addedKg: kg,
        reps: repsMap[idx],
        label:
          idx === fractions.length - 1
            ? 'Potentiation · Descente 3 s, pause 1 s à 90°, vérifier 0/10'
            : 'Montée contrôlée · Épaules basses & poitrine haute'
      });
      prev = kg;
    }
  });

  return steps;
}

/**
 * Check if the Tendon Shield is actively constraining loads relative to the athlete's e1RM.
 */
export function isTendonShieldConstraining(profile) {
  const shield = profile?.tendonShield;
  if (!shield || !shield.enabled) return false;
  const e1rmAdded = Math.max(0, (profile.workingE1rmSystemKg || 150) - (profile.bodyweightKg || 80));
  return shield.capAddedKg < e1rmAdded * 1.04;
}

/**
 * Format added load cleanly for French UI (+55 kg, +53,75 kg, PDC).
 */
export function formatAddedKg(kg) {
  if (!kg || kg <= 0) return 'PDC';
  const str = Number(kg.toFixed(2)).toString().replace('.', ',');
  return `+${str} kg`;
}

export function formatKg(kg) {
  const str = Number(kg.toFixed(2)).toString().replace('.', ',');
  return `${str} kg`;
}

export function formatRpe(rpe) {
  return Number(rpe.toFixed(1)).toString().replace('.', ',');
}

export function formatTonnageKg(kg) {
  const rounded = Math.max(0, Math.round(Number(kg) || 0));
  const grouped = String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F');
  return `${grouped} kg`;
}
