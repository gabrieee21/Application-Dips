/**
 * ELITE DIPS COACH — Persistent Local Store (Offline-First, iOS-Safe)
 *
 * Strictly isolated storage key (elite_dips_coach_state_v1) so Dips Coach
 * and Pull-Up Coach coexist cleanly on the same iPhone or Mac.
 */

import {
  DEFAULT_CALIBRATION,
  DEFAULT_TENDON_SHIELD,
  DEFAULT_PROFILE,
  INITIAL_RECORDS,
  estimateE1rmFromSet,
  predictRepsForLoad,
  roundToIncrement,
  solveEnduranceBias,
  solveEnduranceBiasFromPoints,
  formatAddedKg
} from './engine/curve.js';
import { generateMacrocycle, resolveSessionPrescriptions } from './engine/program.js';
import {
  evaluateIntraSessionSet,
  computeSessionMetrics,
  analyzeCompletedSession,
  detectNewRecords
} from './engine/autoregulation.js';

const STORAGE_KEY = 'elite_dips_coach_state_v1';

function createInitialState({ onboardingCompleted = false } = {}) {
  const macro = generateMacrocycle(1);
  const firstSession = macro.sessions[0];
  return {
    version: 1,
    onboardingCompleted,
    calibrationSession: null,
    profile: {
      ...DEFAULT_PROFILE,
      calibration: { ...DEFAULT_CALIBRATION },
      tendonShield: { ...DEFAULT_TENDON_SHIELD }
    },
    macrocycleNumber: 1,
    currentSessionIndex: 0,
    activeModifier: null,
    activeWorkout: createEmptyDraft(firstSession.id, DEFAULT_PROFILE.bodyweightKg),
    history: [],
    records: INITIAL_RECORDS.map((r) => ({ ...r })),
    decisionLog: [
      {
        id: 'DEC-INIT',
        dateIso: new Date().toISOString(),
        sessionId: 'INIT',
        sessionTitle: 'Calibrage initial Dips & Bouclier Tendineux',
        decisionType: 'INIT',
        decisionBadge: 'BOUCLIER +50 KG · BLOC 1',
        decisionTone: 'positive',
        headline: 'Courbe calibrée (3×6 @ +65 · 2×8 @ +60 · 18 reps @ +50) · Départ sécurisé à +50 kg.',
        explanation:
          'Ta force musculaire estime un potentiel ~+95 kg, mais le Bouclier Tendineux plafonne prudemment le départ à +50 kg (ta zone validée à 0/10 douleur). Chaque séance à 0/10 débloque progressivement le plafond (+2,5 kg) vers +100 kg.',
        metricsSnapshot: {
          avgDeltaRpe: 0,
          rollingAvgDeltaRpe: 0,
          pecBicepsPain: 0,
          tendonCapBeforeKg: 50,
          tendonCapAfterKg: 50,
          e1rmBeforeKg: 175.0,
          e1rmAfterKg: 175.0
        },
        note: ''
      }
    ],
    lastVerdict: null
  };
}

function createEmptyDraft(sessionId, bodyweightKg) {
  return {
    sessionId,
    bodyweightKg,
    startedAt: null,
    loggedExercises: {},
    overridesByExercise: {}
  };
}

function normalizeAndMigrateState(parsed) {
  const merged = {
    ...createInitialState({ onboardingCompleted: true }),
    ...parsed,
    onboardingCompleted: parsed.onboardingCompleted === false ? false : true,
    calibrationSession: parsed.calibrationSession || null,
    profile: {
      ...DEFAULT_PROFILE,
      ...parsed.profile,
      calibration: { ...DEFAULT_CALIBRATION, ...(parsed.profile?.calibration || {}) },
      tendonShield: { ...DEFAULT_TENDON_SHIELD, ...(parsed.profile?.tendonShield || {}) },
      theme: parsed.profile?.theme === 'dark' ? 'dark' : 'light'
    }
  };
  merged.version = 1;
  return merged;
}

class CoachStore {
  constructor() {
    this.listeners = new Set();
    this.macroCache = new Map();
    this.state = this.load();
    this.ensureDraftMatchesCurrentSession();
  }

  load() {
    try {
      if (typeof localStorage === 'undefined') return createInitialState();
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createInitialState();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || !parsed.profile) {
        return createInitialState();
      }
      return normalizeAndMigrateState(parsed);
    } catch {
      return createInitialState();
    }
  }

  save() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      }
    } catch {
      // Ignore storage quota errors gracefully
    }
    this.notify();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify() {
    for (const fn of this.listeners) {
      try {
        fn(this.state);
      } catch (err) {
        console.error('Store listener error:', err);
      }
    }
  }

  getState() {
    return this.state;
  }

  getMacrocycle(num = this.state.macrocycleNumber) {
    if (!this.macroCache.has(num)) {
      this.macroCache.set(num, generateMacrocycle(num));
    }
    return this.macroCache.get(num);
  }

  getCurrentSessionTemplate() {
    const macro = this.getMacrocycle(this.state.macrocycleNumber);
    const idx = Math.max(0, Math.min(macro.sessions.length - 1, this.state.currentSessionIndex));
    return macro.sessions[idx];
  }

  ensureDraftMatchesCurrentSession() {
    const current = this.getCurrentSessionTemplate();
    if (!this.state.activeWorkout || this.state.activeWorkout.sessionId !== current.id) {
      this.state.activeWorkout = createEmptyDraft(current.id, this.state.profile.bodyweightKg);
    }
  }

  getCurrentResolvedSession(options = {}) {
    this.ensureDraftMatchesCurrentSession();
    const template = this.getCurrentSessionTemplate();
    return resolveSessionPrescriptions(
      template,
      this.state.profile,
      this.state.activeWorkout.bodyweightKg,
      this.state.activeModifier,
      this.state.activeWorkout.loggedExercises,
      options
    );
  }

  setTodayBodyweight(bwKg) {
    const val = Math.max(40, Math.min(160, Math.round(Number(bwKg) * 10) / 10));
    if (Number.isNaN(val)) return;
    this.state.activeWorkout.bodyweightKg = val;
    this.state.profile.bodyweightKg = val;
    this.save();
  }

  logSet(exerciseId, { addedKg, reps, rpe, note = '' }) {
    const resolved = this.getCurrentResolvedSession();
    const exercise = resolved.resolvedExercises.find((e) => e.id === exerciseId);
    if (!exercise) return null;

    if (!this.state.activeWorkout.startedAt) {
      this.state.activeWorkout.startedAt = new Date().toISOString();
    }

    const existing = this.state.activeWorkout.loggedExercises[exerciseId] || [];
    const cleanSet = {
      setIndex: existing.length + 1,
      addedKg: Math.max(0, Math.round(Number(addedKg) * 100) / 100),
      reps: Math.max(1, Math.round(Number(reps))),
      rpe: Math.max(5, Math.min(10, Math.round(Number(rpe) * 2) / 2)),
      note: (note || '').trim(),
      timestamp: new Date().toISOString()
    };

    const evaluation = evaluateIntraSessionSet({
      exercise,
      loggedSet: cleanSet,
      bodyweightKg: this.state.activeWorkout.bodyweightKg,
      incrementKg: this.state.profile.incrementKg,
      enduranceBias: this.state.profile.enduranceBias,
      tendonShield: this.state.profile.tendonShield
    });

    const entry = { ...cleanSet, evaluation };
    this.state.activeWorkout.loggedExercises[exerciseId] = [...existing, entry];

    delete this.state.activeWorkout.overridesByExercise[exerciseId];
    this.state.lastVerdict = null;
    this.save();
    return entry;
  }

  deleteLastSet(exerciseId) {
    const arr = this.state.activeWorkout.loggedExercises[exerciseId];
    if (!arr || arr.length === 0) return;
    this.state.activeWorkout.loggedExercises[exerciseId] = arr.slice(0, -1);
    delete this.state.activeWorkout.overridesByExercise[exerciseId];
    this.save();
  }

  applyAutoregOverride(exerciseId, suggestedAddedKg) {
    this.state.activeWorkout.overridesByExercise[exerciseId] = suggestedAddedKg;
    this.save();
  }

  completeCurrentSession(checkinInput) {
    const resolved = this.getCurrentResolvedSession();
    const bw = this.state.activeWorkout.bodyweightKg || this.state.profile.bodyweightKg;

    const metrics = computeSessionMetrics({
      resolvedSession: resolved,
      loggedExercises: this.state.activeWorkout.loggedExercises,
      bodyweightKg: bw,
      enduranceBias: this.state.profile.enduranceBias,
      calibration: this.state.profile.calibration
    });

    const checkin = {
      bodyweightKg: bw,
      fatigue: Number(checkinInput.fatigue ?? 4),
      sessionRpe: Number(checkinInput.sessionRpe ?? 7.5),
      pecBicepsPain: Math.max(0, Math.min(10, Math.round(Number(checkinInput.pecBicepsPain ?? 0)))),
      sternumPain: Math.max(0, Math.min(10, Math.round(Number(checkinInput.sternumPain ?? 0)))),
      elbowPain: Math.max(0, Math.min(10, Math.round(Number(checkinInput.elbowPain ?? 0)))),
      isOutlier: Boolean(checkinInput.isOutlier),
      note: (checkinInput.note || '').trim()
    };

    const analysis = analyzeCompletedSession({
      resolvedSession: resolved,
      loggedExercises: this.state.activeWorkout.loggedExercises,
      metrics,
      checkin,
      profile: this.state.profile,
      recentHistory: this.state.history.map((h) => ({
        isDeload: h.isDeload,
        isOutlier: Boolean(h.checkin?.isOutlier),
        pecBicepsPain: Number(h.checkin?.pecBicepsPain ?? 0),
        avgDeltaRpe: h.metrics.avgDeltaRpe,
        fatigue: h.checkin.fatigue,
        bestE1rmSystemKg: h.metrics.bestE1rmSystemKg
      }))
    });

    const prCheck = detectNewRecords(metrics.allSets, bw, this.state.records);

    // Persist calibrated curve, EWMA calibration & updated Tendon Shield
    this.state.profile.workingE1rmSystemKg = analysis.newE1rmSystemKg;
    this.state.profile.enduranceBias = analysis.newEnduranceBias;
    this.state.profile.calibration = analysis.updatedCalibration;
    this.state.profile.tendonShield = analysis.updatedTendonShield;
    this.state.profile.bodyweightKg = bw;

    this.state.records = prCheck.updatedRecords;
    this.state.activeModifier = analysis.nextSessionModifier;

    const completedRecord = {
      id: `LOG-${Date.now()}`,
      sessionId: resolved.id,
      macrocycle: resolved.macrocycle,
      blockId: resolved.blockId,
      blockCode: resolved.blockCode,
      blockShortName: resolved.blockShortName,
      blockColor: resolved.blockColor,
      cycleInBlock: resolved.cycleInBlock,
      slot: resolved.slot,
      title: resolved.title,
      type: resolved.type,
      isDeload: resolved.isDeload,
      completedAt: new Date().toISOString(),
      bodyweightKg: bw,
      metrics,
      checkin,
      coachDecision: analysis.coachDecision,
      newPrs: prCheck.newPrs
    };

    this.state.history.push(completedRecord);
    this.state.decisionLog.unshift(analysis.coachDecision);
    if (this.state.decisionLog.length > 100) {
      this.state.decisionLog = this.state.decisionLog.slice(0, 100);
    }

    // Advance sequential queue
    const macro = this.getMacrocycle(this.state.macrocycleNumber);
    if (this.state.currentSessionIndex + 1 < macro.sessions.length) {
      this.state.currentSessionIndex += 1;
    } else {
      this.state.macrocycleNumber += 1;
      this.state.currentSessionIndex = 0;
    }

    const nextTemplate = this.getCurrentSessionTemplate();
    this.state.activeWorkout = createEmptyDraft(nextTemplate.id, bw);
    this.state.lastVerdict = {
      completedSession: completedRecord,
      nextSessionTitle: `${nextTemplate.blockCode} · Cycle ${nextTemplate.cycleInBlock} · ${nextTemplate.title}`
    };

    this.save();
    return completedRecord;
  }

  dismissLastVerdict() {
    this.state.lastVerdict = null;
    this.save();
  }

  jumpToSessionIndex(index) {
    const macro = this.getMacrocycle(this.state.macrocycleNumber);
    const bounded = Math.max(0, Math.min(macro.sessions.length - 1, index));
    this.state.currentSessionIndex = bounded;
    const nextTemplate = this.getCurrentSessionTemplate();
    this.state.activeWorkout = createEmptyDraft(nextTemplate.id, this.state.profile.bodyweightKg);
    this.state.lastVerdict = null;
    this.save();
  }

  updateProfile(patch) {
    this.state.profile = { ...this.state.profile, ...patch };
    if (patch.bodyweightKg) {
      this.state.activeWorkout.bodyweightKg = patch.bodyweightKg;
    }
    this.save();
  }

  updateTendonShield(patch) {
    this.state.profile.tendonShield = {
      ...DEFAULT_TENDON_SHIELD,
      ...(this.state.profile.tendonShield || {}),
      ...patch
    };
    this.save();
  }

  clearActiveModifier() {
    this.state.activeModifier = null;
    this.save();
  }

  resetCalibration() {
    this.state.profile.calibration = { ...DEFAULT_CALIBRATION };
    this.save();
  }

  exportJson() {
    return JSON.stringify(this.state, null, 2);
  }

  importJson(jsonStr) {
    const parsed = JSON.parse(jsonStr);
    if (!parsed || !parsed.profile || !Array.isArray(parsed.history)) {
      throw new Error('Format de sauvegarde invalide.');
    }
    this.state = normalizeAndMigrateState({ ...parsed, onboardingCompleted: true });
    this.ensureDraftMatchesCurrentSession();
    this.save();
  }

  resetAll() {
    const prevTheme = this.state.profile?.theme || 'light';
    const prevSound = this.state.profile?.restSoundEnabled ?? true;
    this.state = createInitialState({ onboardingCompleted: false });
    this.state.profile.theme = prevTheme;
    this.state.profile.restSoundEnabled = prevSound;
    this.save();
  }

  openOnboardingFlow() {
    this.state.onboardingCompleted = false;
    this.save();
  }

  skipOnboarding() {
    this.state.onboardingCompleted = true;
    this.save();
  }

  /**
   * 1-tap pre-calibrated profile tailored specifically to the friend's known dips benchmarks
   * (3x6 @ +65, 2x8 @ +60, ~18RM @ +50, 25-30 @ +30, ~90 hist), re-anchored on his EXACT bodyweight!
   */
  initializePresetDipsProfile({
    bodyweightKg,
    targetAdded1rmKg = 100,
    incrementKg = 1.25,
    tendonShieldEnabled = true,
    tendonCapAddedKg = 50
  }) {
    const prevTheme = this.state.profile?.theme || 'light';
    const prevSound = this.state.profile?.restSoundEnabled ?? true;
    const inc = Number(incrementKg) > 0 ? Number(incrementKg) : 1.25;
    const bw = Math.max(45, Math.min(150, Math.round(Number(bodyweightKg) * 10) / 10));

    // Anchor muscular e1RM on his real 3x6 @ +65 kg (~RPE 8 = 8 eff reps -> 83.0% system)
    const e1rmSys = Math.round(((bw + 65) / 0.83) * 10) / 10;
    const added1rm = roundToIncrement(e1rmSys - bw, inc, false);

    // Fit endurance slope precisely on +50 kg x 18 & +30 kg x 26 for his exact bodyweight
    const enduranceBias = solveEnduranceBiasFromPoints({
      bodyweightKg: bw,
      e1rmSystemKg: e1rmSys,
      points: [
        { addedKg: 50, reps: 18, rpe: 10 },
        { addedKg: 30, reps: 26, rpe: 10 }
      ]
    });

    const rawTarget = Number(targetAdded1rmKg);
    const target =
      !Number.isNaN(rawTarget) && rawTarget >= 60
        ? Math.min(180, roundToIncrement(rawTarget, inc, false))
        : 100;

    const cleanCap = Math.max(25, Math.min(140, roundToIncrement(Number(tendonCapAddedKg) || 50, inc, false)));

    const presetRecords = [
      { addedKg: 90.0, reps: 1,  bodyweightKg: bw, status: 'historical', date: 'Réf. initiale', note: 'Plafond historique (~90 kg)' },
      { addedKg: 65.0, reps: 6,  bodyweightKg: bw, status: 'historical', date: 'Réf. initiale', note: 'Travail validé : 3×6' },
      { addedKg: 60.0, reps: 8,  bodyweightKg: bw, status: 'historical', date: 'Réf. initiale', note: 'Travail validé : 2×8' },
      { addedKg: 50.0, reps: 18, bodyweightKg: bw, status: 'validated',  date: 'Actuel',        note: '~18 reps max (3×12 à 0/10 douleur)' },
      {
        addedKg: 40.0,
        reps: predictRepsForLoad({ addedKg: 40, targetRpe: 10, e1rmSystemKg: e1rmSys, bodyweightKg: bw, enduranceBias }),
        bodyweightKg: bw,
        status: 'historical',
        date: 'Estimé',
        note: 'Estimé sur ta courbe'
      },
      { addedKg: 30.0, reps: 30, bodyweightKg: bw, status: 'historical', date: 'Réf. initiale', note: 'Record historique 30 reps (~25 actuelles)' },
      {
        addedKg: 20.0,
        reps: predictRepsForLoad({ addedKg: 20, targetRpe: 10, e1rmSystemKg: e1rmSys, bodyweightKg: bw, enduranceBias }),
        bodyweightKg: bw,
        status: 'historical',
        date: 'Estimé',
        note: 'Estimé sur ta courbe'
      },
      {
        addedKg: 0.0,
        reps: predictRepsForLoad({ addedKg: 0, targetRpe: 10, e1rmSystemKg: e1rmSys, bodyweightKg: bw, enduranceBias }),
        bodyweightKg: bw,
        status: 'historical',
        date: 'Estimé',
        note: 'Estimé sur ta courbe PDC'
      }
    ];

    const base = createInitialState({ onboardingCompleted: true });
    base.profile = {
      ...DEFAULT_PROFILE,
      bodyweightKg: bw,
      workingE1rmSystemKg: e1rmSys,
      enduranceBias,
      targetAdded1rmKg: target,
      incrementKg: inc,
      tendonShield: {
        ...DEFAULT_TENDON_SHIELD,
        enabled: Boolean(tendonShieldEnabled),
        capAddedKg: cleanCap,
        peakPainFreeAddedKg: cleanCap
      },
      theme: prevTheme,
      restSoundEnabled: prevSound
    };
    base.activeWorkout.bodyweightKg = bw;
    base.calibrationSession = null;
    base.records = presetRecords;
    base.decisionLog = [
      {
        id: `DEC-INIT-${Date.now()}`,
        dateIso: new Date().toISOString(),
        sessionId: 'INIT',
        sessionTitle: 'Profil Dips calibré · Départ sécurisé',
        decisionType: 'INIT',
        decisionBadge: tendonShieldEnabled ? `BOUCLIER ${formatAddedKg(cleanCap)} · BLOC 1` : 'PROFIL CALIBRÉ · BLOC 1',
        decisionTone: 'positive',
        headline: `${bw} kg PDC · Potentiel estimé ${formatAddedKg(added1rm)} · Plafond départ ${formatAddedKg(cleanCap)}.`,
        explanation: `Courbe ajustée sur ton poids exact (${bw} kg) et tes repères (+65×6, +60×8, +50×18, +30×25–30). Départ progressif à 5 séries/séance et plafond tendineux à ${formatAddedKg(cleanCap)} — chaque séance à 0/10 douleur débloque la suite vers ${formatAddedKg(target)} !`,
        metricsSnapshot: {
          avgDeltaRpe: 0,
          rollingAvgDeltaRpe: 0,
          pecBicepsPain: 0,
          tendonCapBeforeKg: cleanCap,
          tendonCapAfterKg: cleanCap,
          e1rmBeforeKg: e1rmSys,
          e1rmAfterKg: e1rmSys
        },
        note: ''
      }
    ];

    this.state = base;
    this.save();
    return base;
  }

  /**
   * Initialize a custom athlete profile from any known heavy set + optional endurance/BW max
   * and optional progressive tendon load ceiling.
   */
  initializeCustomProfile({
    bodyweightKg,
    current1rmAddedKg,
    bestSetReps = 1,
    bwMaxReps = null,
    targetAdded1rmKg,
    incrementKg = 1.25,
    tendonShieldEnabled = true,
    tendonCapAddedKg = 50,
    extraValidatedRecords = []
  }) {
    const prevTheme = this.state.profile?.theme || 'light';
    const prevSound = this.state.profile?.restSoundEnabled ?? true;
    const inc = Number(incrementKg) > 0 ? Number(incrementKg) : 1.25;
    const bw = Math.max(45, Math.min(150, Math.round(Number(bodyweightKg) * 10) / 10));
    const enteredLoad = Math.max(0, Math.min(160, roundToIncrement(Number(current1rmAddedKg), inc, false)));
    const reps = Math.max(1, Math.min(25, Math.round(Number(bestSetReps) || 1)));

    let e1rmSys = Math.round((bw + enteredLoad) * 10) / 10;
    let added1rm = enteredLoad;
    if (reps > 1) {
      const est = estimateE1rmFromSet({ addedKg: enteredLoad, bodyweightKg: bw, reps, rpe: 10, enduranceBias: 0 });
      if (est && est.e1rmSystemKg > bw) {
        e1rmSys = est.e1rmSystemKg;
        added1rm = Math.max(inc, roundToIncrement(est.e1rmAddedKg, inc, false));
      }
    } else {
      added1rm = Math.max(inc, enteredLoad);
      e1rmSys = Math.round((bw + added1rm) * 10) / 10;
    }

    const rawTarget = Number(targetAdded1rmKg);
    const target =
      !Number.isNaN(rawTarget) && rawTarget > added1rm
        ? Math.min(180, roundToIncrement(rawTarget, inc, false))
        : Math.min(180, Math.max(100, roundToIncrement(added1rm + 15, inc, false)));

    const enduranceBias = bwMaxReps
      ? solveEnduranceBias({ bodyweightKg: bw, e1rmSystemKg: e1rmSys, bwMaxReps: Number(bwMaxReps) })
      : 0;

    const cleanCap = tendonShieldEnabled
      ? Math.max(15, Math.min(160, roundToIncrement(Number(tendonCapAddedKg) || Math.min(50, added1rm * 0.7), inc, false)))
      : Math.max(added1rm, 120);

    return this._commitCalibratedProfile({
      bw,
      added1rm,
      e1rmSys,
      enduranceBias,
      target,
      inc,
      bwMaxReps,
      tendonShieldEnabled,
      tendonCapAddedKg: cleanCap,
      prevTheme,
      prevSound,
      validatedPoints: [
        ...(reps === 1
          ? [{ addedKg: added1rm, reps: 1, note: '1RM de départ' }]
          : [{ addedKg: enteredLoad, reps, note: `Réf. ${reps}RM de départ` }]),
        ...(bwMaxReps ? [{ addedKg: 0, reps: Math.round(Number(bwMaxReps)), note: 'Max PDC de départ' }] : []),
        ...extraValidatedRecords
      ],
      headline: `Profil calibré : ${bw} kg PDC · 1RM estimé ${formatAddedKg(added1rm)}${tendonShieldEnabled ? ` · Plafond ${formatAddedKg(cleanCap)}` : ''}.`,
      explanation: `Ta courbe personnelle Charge–Répétitions Dips est ajustée sur ton poids de corps et ta pente force/endurance (biais ${enduranceBias >= 0 ? '+' : ''}${Math.round(enduranceBias * 100)} %). Les 54 séances sont prêtes vers ${formatAddedKg(target)} avec protection tendineuse progressive.`
    });
  }

  /**
   * Start Shoulder-Safe Guided Calibration Session ("Séance 0") for athletes who don't know their maxes.
   */
  startCalibrationSession({
    bodyweightKg,
    targetAdded1rmKg = 100,
    incrementKg = 1.25,
    tendonShieldEnabled = true,
    tendonCapAddedKg = 50
  }) {
    const prevTheme = this.state.profile?.theme || 'light';
    const prevSound = this.state.profile?.restSoundEnabled ?? true;
    const inc = Number(incrementKg) > 0 ? Number(incrementKg) : 1.25;
    const bw = Math.max(45, Math.min(150, Math.round(Number(bodyweightKg) * 10) / 10));
    const parsedTarget = Number(targetAdded1rmKg);
    const cleanCap = Math.max(20, Math.min(140, roundToIncrement(Number(tendonCapAddedKg) || 50, inc, false)));

    const base = createInitialState({ onboardingCompleted: true });
    base.profile = {
      ...DEFAULT_PROFILE,
      bodyweightKg: bw,
      incrementKg: inc,
      targetAdded1rmKg: !Number.isNaN(parsedTarget) && parsedTarget >= 10 ? parsedTarget : 100,
      tendonShield: {
        ...DEFAULT_TENDON_SHIELD,
        enabled: Boolean(tendonShieldEnabled),
        capAddedKg: cleanCap,
        peakPainFreeAddedKg: cleanCap
      },
      theme: prevTheme,
      restSoundEnabled: prevSound
    };
    base.activeWorkout.bodyweightKg = bw;
    base.calibrationSession = {
      bodyweightKg: bw,
      targetAdded1rmKg: !Number.isNaN(parsedTarget) && parsedTarget >= 10 ? parsedTarget : 100,
      incrementKg: inc,
      tendonShieldEnabled: Boolean(tendonShieldEnabled),
      tendonCapAddedKg: cleanCap,
      startedAt: new Date().toISOString(),
      steps: {
        heavy: null,
        submax: null,
        bw: null
      }
    };
    this.state = base;
    this.save();
  }

  setCalibrationBodyweight(bwKg) {
    if (!this.state.calibrationSession) return;
    const val = Math.max(45, Math.min(150, Math.round(Number(bwKg) * 10) / 10));
    if (Number.isNaN(val)) return;
    this.state.calibrationSession.bodyweightKg = val;
    this.state.profile.bodyweightKg = val;
    this.save();
  }

  logCalibrationStep(stepKey, { addedKg, reps, rpe }) {
    if (!this.state.calibrationSession || !['heavy', 'submax', 'bw'].includes(stepKey)) return null;
    const clean = {
      addedKg: stepKey === 'bw' ? 0 : Math.max(0, Math.round(Number(addedKg) * 100) / 100),
      reps: Math.max(1, Math.round(Number(reps))),
      rpe: Math.max(6, Math.min(10, Math.round(Number(rpe) * 2) / 2)),
      timestamp: new Date().toISOString()
    };
    this.state.calibrationSession.steps[stepKey] = clean;
    this.save();
    return clean;
  }

  deleteCalibrationStep(stepKey) {
    if (!this.state.calibrationSession || !['heavy', 'submax', 'bw'].includes(stepKey)) return;
    this.state.calibrationSession.steps[stepKey] = null;
    this.save();
  }

  getCalibrationEstimate() {
    const cal = this.state.calibrationSession;
    if (!cal) return null;
    const bw = cal.bodyweightKg || this.state.profile.bodyweightKg;
    const inc = cal.incrementKg || this.state.profile.incrementKg || 1.25;
    const { heavy, submax, bw: bwStep } = cal.steps;

    let e1rmSys = null;
    if (heavy) {
      const est = estimateE1rmFromSet({
        addedKg: heavy.addedKg,
        bodyweightKg: bw,
        reps: heavy.reps,
        rpe: heavy.rpe,
        enduranceBias: 0
      });
      if (est) e1rmSys = est.e1rmSystemKg;
    } else if (submax) {
      const est = estimateE1rmFromSet({
        addedKg: submax.addedKg,
        bodyweightKg: bw,
        reps: submax.reps,
        rpe: submax.rpe,
        enduranceBias: 0
      });
      if (est) e1rmSys = est.e1rmSystemKg;
    } else if (bwStep) {
      const est = estimateE1rmFromSet({
        addedKg: 0,
        bodyweightKg: bw,
        reps: bwStep.reps,
        rpe: bwStep.rpe,
        enduranceBias: 0
      });
      if (est) e1rmSys = est.e1rmSystemKg;
    }

    if (!e1rmSys || e1rmSys <= bw) {
      return {
        ready: false,
        e1rmSystemKg: null,
        e1rmAddedKg: null,
        suggestedSubmaxKg: roundToIncrement(Math.max(15, bw * 0.35), inc, false),
        enduranceBias: 0,
        profileLabel: 'En attente du Test 1'
      };
    }

    const e1rmAddedKg = Math.max(inc, roundToIncrement(e1rmSys - bw, inc, false));
    // Target ~74% of estimated system 1RM (clean submax reps at RPE 8-8.5, joint-safe)
    const suggestedSubmaxKg = roundToIncrement(e1rmSys * 0.74 - bw, inc, false);

    const subPoints = [];
    if (submax) subPoints.push(submax);
    if (bwStep) subPoints.push({ addedKg: 0, reps: bwStep.reps, rpe: bwStep.rpe });

    const enduranceBias =
      subPoints.length > 0
        ? solveEnduranceBiasFromPoints({ bodyweightKg: bw, e1rmSystemKg: e1rmSys, points: subPoints })
        : 0;

    const profileLabel =
      enduranceBias >= 0.025
        ? 'Profil Endurant'
        : enduranceBias <= -0.025
          ? 'Profil Force / Explosif'
          : 'Profil Équilibré';

    return {
      ready: true,
      e1rmSystemKg: Math.round(e1rmSys * 10) / 10,
      e1rmAddedKg,
      suggestedSubmaxKg,
      enduranceBias,
      profileLabel
    };
  }

  finishCalibrationSession() {
    const cal = this.state.calibrationSession;
    if (!cal) return null;
    const est = this.getCalibrationEstimate();
    if (!est || !est.ready) return null;

    const prevTheme = this.state.profile?.theme || 'light';
    const prevSound = this.state.profile?.restSoundEnabled ?? true;
    const bw = cal.bodyweightKg || this.state.profile.bodyweightKg;
    const inc = cal.incrementKg || 1.25;
    const { heavy, submax, bw: bwStep } = cal.steps;

    const validatedPoints = [];
    if (heavy) validatedPoints.push({ addedKg: heavy.addedKg, reps: heavy.reps, note: `Test 1 · @RPE ${heavy.rpe}` });
    if (submax) validatedPoints.push({ addedKg: submax.addedKg, reps: submax.reps, note: `Test 2 · @RPE ${submax.rpe}` });
    if (bwStep) validatedPoints.push({ addedKg: 0, reps: bwStep.reps, note: `Test 3 PDC · @RPE ${bwStep.rpe}` });

    const userTarget = Number(cal.targetAdded1rmKg);
    const target =
      !Number.isNaN(userTarget) && userTarget > est.e1rmAddedKg
        ? Math.min(180, roundToIncrement(userTarget, inc, false))
        : Math.min(180, Math.max(100, roundToIncrement(est.e1rmAddedKg + 15, inc, false)));

    const bwEstMax = bwStep ? Math.round(bwStep.reps + (10 - bwStep.rpe)) : null;
    const safeCap = cal.tendonShieldEnabled
      ? Math.min(cal.tendonCapAddedKg || 50, heavy ? heavy.addedKg : 50)
      : est.e1rmAddedKg;

    return this._commitCalibratedProfile({
      bw,
      added1rm: est.e1rmAddedKg,
      e1rmSys: est.e1rmSystemKg,
      enduranceBias: est.enduranceBias,
      target,
      inc,
      bwMaxReps: bwEstMax,
      tendonShieldEnabled: Boolean(cal.tendonShieldEnabled),
      tendonCapAddedKg: Math.max(20, roundToIncrement(safeCap, inc, false)),
      prevTheme,
      prevSound,
      validatedPoints,
      headline: `Calibration terminée : 1RM estimé ${formatAddedKg(est.e1rmAddedKg)} · ${est.profileLabel}.`,
      explanation: `Tes tests sécurisés ont calibré automatiquement ta courbe individuelle dips (biais ${est.enduranceBias >= 0 ? '+' : ''}${Math.round(est.enduranceBias * 100)} %). Tes 54 séances sont prêtes vers ${formatAddedKg(target)} !`
    });
  }

  _commitCalibratedProfile({
    bw,
    added1rm,
    e1rmSys,
    enduranceBias,
    target,
    inc,
    bwMaxReps,
    tendonShieldEnabled,
    tendonCapAddedKg,
    prevTheme,
    prevSound,
    validatedPoints,
    headline,
    explanation
  }) {
    const candidateLoads = [
      added1rm,
      ...validatedPoints.map((p) => p.addedKg),
      90, 80, 70, 65, 60, 50, 40, 30, 20, 10, 0
    ]
      .filter((kg) => kg <= added1rm + 0.01 && kg >= 0)
      .filter((kg, idx, arr) => arr.findIndex((x) => Math.abs(x - kg) < 0.01) === idx)
      .sort((a, b) => b - a);

    const customRecords = candidateLoads.map((kg) => {
      const matched = validatedPoints.find((p) => Math.abs(p.addedKg - kg) < 0.01);
      if (matched) {
        return {
          addedKg: kg,
          reps: matched.reps,
          bodyweightKg: bw,
          status: 'validated',
          date: 'Calibré',
          note: matched.note
        };
      }
      return {
        addedKg: kg,
        reps:
          kg === added1rm
            ? 1
            : kg === 0 && bwMaxReps
              ? Math.round(Number(bwMaxReps))
              : predictRepsForLoad({
                  addedKg: kg,
                  targetRpe: 10,
                  e1rmSystemKg: e1rmSys,
                  bodyweightKg: bw,
                  enduranceBias
                }),
        bodyweightKg: bw,
        status: 'historical',
        date: 'Estimé',
        note: 'Estimé sur ta courbe'
      };
    });

    const base = createInitialState({ onboardingCompleted: true });
    base.profile = {
      ...DEFAULT_PROFILE,
      bodyweightKg: bw,
      workingE1rmSystemKg: e1rmSys,
      enduranceBias,
      targetAdded1rmKg: target,
      incrementKg: inc,
      tendonShield: {
        ...DEFAULT_TENDON_SHIELD,
        enabled: Boolean(tendonShieldEnabled),
        capAddedKg: tendonCapAddedKg,
        peakPainFreeAddedKg: tendonCapAddedKg
      },
      theme: prevTheme,
      restSoundEnabled: prevSound
    };
    base.activeWorkout.bodyweightKg = bw;
    base.calibrationSession = null;
    base.records = customRecords;
    base.decisionLog = [
      {
        id: `DEC-CAL-${Date.now()}`,
        dateIso: new Date().toISOString(),
        sessionId: 'INIT',
        sessionTitle: 'Profil personnalisé calibré',
        decisionType: 'INIT',
        decisionBadge: tendonShieldEnabled ? `BOUCLIER ${formatAddedKg(tendonCapAddedKg)} · BLOC 1` : 'PROFIL CALIBRÉ · BLOC 1',
        decisionTone: 'positive',
        headline,
        explanation,
        metricsSnapshot: {
          avgDeltaRpe: 0,
          rollingAvgDeltaRpe: 0,
          pecBicepsPain: 0,
          tendonCapBeforeKg: tendonCapAddedKg,
          tendonCapAfterKg: tendonCapAddedKg,
          e1rmBeforeKg: e1rmSys,
          e1rmAfterKg: e1rmSys
        },
        note: ''
      }
    ];

    this.state = base;
    this.save();
    return base;
  }
}

export const store = new CoachStore();
