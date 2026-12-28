/**
 * ELITE DIPS COACH — Automated Verification Suite (Apple JavaScriptCore / ESM)
 * Run with:
 *   /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc -m tests/run-tests.mjs
 */

import {
  DEFAULT_PROFILE,
  DEFAULT_TENDON_SHIELD,
  INITIAL_RECORDS,
  roundToIncrement,
  predictAddedLoadKg,
  predictRepsForLoad,
  estimateE1rmFromSet,
  calculateSystemLoadDrop,
  generateWarmupRamp
} from '../js/engine/curve.js';

import {
  generateMacrocycle,
  resolveSessionPrescriptions
} from '../js/engine/program.js';

import {
  computeEffectiveDeltaRpe,
  evaluateIntraSessionSet,
  refinePersonalCalibration,
  computeSessionMetrics,
  getSessionAddedTonnageKg,
  getSessionSystemTonnageKg,
  analyzeCompletedSession,
  detectNewRecords
} from '../js/engine/autoregulation.js';

import { store } from '../js/store.js';

let passed = 0;
let failed = 0;

function assert(cond, msg) {
  if (!cond) {
    failed++;
    print(`FAIL: ${msg}`);
  } else {
    passed++;
  }
}

function assertApprox(actual, expected, tol, msg) {
  if (Math.abs(actual - expected) > tol) {
    failed++;
    print(`FAIL: ${msg} (got ${actual}, expected ${expected} ± ${tol})`);
  } else {
    passed++;
  }
}

// 1. Dips Curve calibration against real athlete benchmarks (80 kg BW, 175 kg system e1RM = +95 kg)
{
  const bw = 80.0;
  const e1rm = 175.0;

  assertApprox(predictAddedLoadKg({ reps: 1, targetRpe: 10, e1rmSystemKg: e1rm, bodyweightKg: bw }).addedKg, 95.0, 0.01, '1RM calibrated to +95 kg');
  // 3x6 @ +65 kg (~RPE 8 = 8 eff reps)
  assertApprox(predictAddedLoadKg({ reps: 6, targetRpe: 8, e1rmSystemKg: e1rm, bodyweightKg: bw }).addedKg, 65.0, 0.01, '6 reps @ RPE 8 predicts +65 kg');
  // 2x8 @ +60 kg (~RPE 8 = 10 eff reps)
  assertApprox(predictAddedLoadKg({ reps: 8, targetRpe: 8, e1rmSystemKg: e1rm, bodyweightKg: bw }).addedKg, 60.0, 0.01, '8 reps @ RPE 8 predicts +60 kg');
  // ~18 reps @ +50 kg
  assertApprox(predictAddedLoadKg({ reps: 18, targetRpe: 10, e1rmSystemKg: e1rm, bodyweightKg: bw }).addedKg, 50.0, 0.01, '18RM predicts +50 kg');
  // ~28 reps @ +30 kg (between 25 current and 30 historical)
  assertApprox(predictRepsForLoad({ addedKg: 30, targetRpe: 10, e1rmSystemKg: e1rm, bodyweightKg: bw }), 28, 1, '+30 kg max reps predicts ~28');
  assertApprox(predictRepsForLoad({ addedKg: 50, targetRpe: 10, e1rmSystemKg: e1rm, bodyweightKg: bw }), 18, 1, '+50 kg max reps predicts ~18');

  // Bodyweight fluctuation sensitivity (+2.5 kg heavier today -> -2.5 kg added load)
  const normal = predictAddedLoadKg({ reps: 6, targetRpe: 8, e1rmSystemKg: e1rm, bodyweightKg: 80.0 }).addedKg;
  const heavier = predictAddedLoadKg({ reps: 6, targetRpe: 8, e1rmSystemKg: e1rm, bodyweightKg: 82.5 }).addedKg;
  assertApprox(normal - heavier, 2.5, 0.01, 'Bodyweight shift adjusts added load strictly in system load');

  // Strict 1.25 kg plate rounding & clamping
  assert(roundToIncrement(51.8, 1.25) === 51.25, 'Rounds 51.8 to 51.25');
  assert(roundToIncrement(51.9, 1.25) === 52.5, 'Rounds 51.9 to 52.5');
  assert(roundToIncrement(-8, 1.25) === 0, 'Clamps negative added loads to 0');

  // e1RM back-calculation consistency
  const est = estimateE1rmFromSet({ addedKg: 65, bodyweightKg: 80, reps: 6, rpe: 8 });
  assertApprox(est.e1rmSystemKg, 174.7, 0.4, 'e1RM from +65x6 @8 recovers ~175 kg sys');
  assert(est.reliability === 'high', '6 reps @8 has high reliability');

  // Dips warm-up ramp sanity
  const ramp50 = generateWarmupRamp(50, 80, 1.25);
  assert(ramp50.length >= 4 && ramp50[0].addedKg === 0 && ramp50[ramp50.length - 1].addedKg < 50, 'Warmup ramp for +50 kg progressive and below target');
  const ramp85 = generateWarmupRamp(85, 80, 1.25);
  assert(ramp85.length >= 5 && ramp85[ramp85.length - 1].addedKg < 85, 'Warmup ramp for +85 kg includes rich progression');
}

// 2. Macrocycle 54-session generation, Strictly Descending Cascades, Tempo Tags & Tendon Shield Clamping
{
  const macro = generateMacrocycle(1);
  assert(macro.totalSessions === 54, `Macrocycle has 54 sessions (got ${macro.totalSessions})`);

  // Block 1 Cycle 1 Session A should deliver real productive volume (8 sets) strictly <= +50 kg in clean descending cascade!
  const s1a = resolveSessionPrescriptions(macro.sessions[0], DEFAULT_PROFILE, 80.0);
  assert(s1a.totalWorkingSets === 8, `B1 C1 S-A delivers productive 8 sets (got ${s1a.totalWorkingSets})`);
  assert(s1a.anyTendonCapped === true, 'B1 C1 S-A detects active Tendon Shield capping');
  assert(s1a.resolvedExercises[0].suggestedAddedKg === 50.0, 'S1A Ex1 capped cleanly at +50 kg');
  assert(s1a.resolvedExercises[1].suggestedAddedKg < 50.0 && s1a.resolvedExercises[1].suggestedAddedKg >= 35.0, 'S1A Ex2 drops cleanly (~+40 kg)');
  assert(s1a.resolvedExercises[2].suggestedAddedKg === 20.0, 'S1A Ex3 finishes at +20 kg high-rep');

  // Nominal mode shows uncapped muscular curve for Ex1
  const s1aNom = resolveSessionPrescriptions(macro.sessions[0], DEFAULT_PROFILE, 80.0, null, {}, { useNominal: true });
  assert(s1aNom.resolvedExercises[0].suggestedAddedKg > 55, 'Nominal view shows true uncapped muscular target');

  // STRICT INVARIANT AUDIT: Across ALL 54 sessions & 7 Tendon Cap levels (50..100 kg),
  // ZERO upward load jumps, ZERO flat duplicate blocks, visible executionTag on every exercise, EMOMs properly loaded!
  for (const cap of [50, 55, 60, 65, 70, 80, 100]) {
    const prof = { ...DEFAULT_PROFILE, tendonShield: { ...DEFAULT_TENDON_SHIELD, capAddedKg: cap } };
    for (const s of macro.sessions) {
      const r = resolveSessionPrescriptions(s, prof, 80.0);
      assert(r.resolvedExercises.length > 0, `Session ${s.id} resolves exercises`);
      for (let i = 0; i < r.resolvedExercises.length; i++) {
        const ex = r.resolvedExercises[i];
        assert(Boolean(ex.executionTag && ex.executionTag.length > 5), `${s.id}/${ex.id} has visible executionTag`);
        assert(!Number.isNaN(ex.suggestedAddedKg) && ex.suggestedAddedKg >= 0 && ex.suggestedAddedKg <= cap, `${s.id}/${ex.id} valid & <= cap ${cap}`);
        if (ex.isEmom) {
          assert(ex.suggestedAddedKg >= 20, `${s.id}/${ex.id} EMOM load realistic >= +20 kg (got ${ex.suggestedAddedKg})`);
        }
        if (!ex.isTest && i > 0) {
          const prev = r.resolvedExercises[i - 1];
          if (prev.suggestedAddedKg > 0) {
            assert(
              ex.suggestedAddedKg < prev.suggestedAddedKg,
              `Strict descending cascade at cap=${cap} ${s.id}: ${prev.id}(${prev.suggestedAddedKg}) -> ${ex.id}(${ex.suggestedAddedKg})`
            );
          }
        }
      }
    }
  }
}

// 3. EXPONENTIAL PAIN 0-10 PROTOCOL (0 = Unlock, 1 = Freeze+Trim, 2 = -5kg, 3+ = -10kg Protect)
{
  const macro = generateMacrocycle(1);
  const s1a = resolveSessionPrescriptions(macro.sessions[0], DEFAULT_PROFILE, 80.0);
  const loggedClean50 = {
    b1_c1_tempo: [
      { addedKg: 50, reps: 8, rpe: 7.5 },
      { addedKg: 50, reps: 8, rpe: 7.5 },
      { addedKg: 50, reps: 8, rpe: 7.5 },
      { addedKg: 50, reps: 8, rpe: 7.5 }
    ],
    b1_c1_vol_mid: [
      { addedKg: 40, reps: 12, rpe: 8.0 },
      { addedKg: 40, reps: 12, rpe: 8.0 }
    ],
    b1_c1_vol_light: [
      { addedKg: 20, reps: 18, rpe: 8.0 },
      { addedKg: 20, reps: 18, rpe: 8.0 }
    ]
  };
  const metrics50 = computeSessionMetrics({
    resolvedSession: s1a,
    loggedExercises: loggedClean50,
    bodyweightKg: 80.0
  });

  // 3A: 0/10 pain unlocks cap +50 -> +52.5 kg (+2.5 kg under 70) & streak = 1
  const res0 = analyzeCompletedSession({
    resolvedSession: s1a,
    loggedExercises: loggedClean50,
    metrics: metrics50,
    checkin: { bodyweightKg: 80, fatigue: 4, sessionRpe: 7.5, pecBicepsPain: 0, sternumPain: 0, elbowPain: 0 },
    profile: DEFAULT_PROFILE,
    recentHistory: []
  });
  assertApprox(res0.updatedTendonShield.capAddedKg, 52.5, 0.01, '0/10 pain unlocks Tendon Cap from +50 to +52.5 kg');
  assert(res0.updatedTendonShield.painFreeStreak === 1, '0/10 pain increments painFreeStreak to 1');
  assert(res0.nextSessionModifier === null, '0/10 pain keeps nominal modifier null');

  // 3B: Micro-unlock above +70 kg (+1.25 kg instead of +2.5 kg)
  const profileAt70 = {
    ...DEFAULT_PROFILE,
    tendonShield: { ...DEFAULT_TENDON_SHIELD, capAddedKg: 70.0, painFreeStreak: 8 }
  };
  const sAt70 = resolveSessionPrescriptions(macro.sessions[0], profileAt70, 80.0);
  const res0High = analyzeCompletedSession({
    resolvedSession: sAt70,
    metrics: { ...metrics50, maxAddedKg: 67.5 },
    checkin: { bodyweightKg: 80, fatigue: 4, sessionRpe: 7.5, pecBicepsPain: 0 },
    profile: profileAt70,
    recentHistory: []
  });
  assertApprox(res0High.updatedTendonShield.capAddedKg, 71.25, 0.01, 'Above +70 kg, 0/10 pain unlocks strictly by micro-step +1.25 kg');

  // 3C: 1/10 pain -> IMMEDIATE EARLY WARNING! Freeze cap, reset streak, -15% vol, -0.5 RPE
  const res1 = analyzeCompletedSession({
    resolvedSession: sAt70,
    metrics: { ...metrics50, maxAddedKg: 67.5 },
    checkin: { bodyweightKg: 80, fatigue: 4, sessionRpe: 7.5, pecBicepsPain: 1 },
    profile: profileAt70,
    recentHistory: []
  });
  assert(res1.coachDecision.decisionType === 'PAIN_YELLOW_HOLD', '1/10 pain triggers PAIN_YELLOW_HOLD immediately');
  assertApprox(res1.updatedTendonShield.capAddedKg, 70.0, 0.01, '1/10 pain freezes Tendon Cap (no increase)');
  assert(res1.updatedTendonShield.painFreeStreak === 0, '1/10 pain resets painFreeStreak to 0');
  assert(res1.nextSessionModifier?.type === 'PAIN_YELLOW' && res1.nextSessionModifier.volumeScale === 0.85, '1/10 pain sets -15% vol & -0.5 RPE');

  // 3D: Even if marked as Outlier, pain >= 1 STILL triggers protection!
  const res1Outlier = analyzeCompletedSession({
    resolvedSession: sAt70,
    metrics: { ...metrics50, maxAddedKg: 67.5 },
    checkin: { bodyweightKg: 80, fatigue: 5, sessionRpe: 8, pecBicepsPain: 1, isOutlier: true },
    profile: profileAt70,
    recentHistory: []
  });
  assert(res1Outlier.coachDecision.decisionType === 'PAIN_YELLOW_HOLD', 'Pain >= 1 overrides outlier flag for safety');

  // 3E: 2/10 pain -> ORANGE STEP-BACK (-5 kg cap, -30% vol, -1.0 RPE)
  const res2 = analyzeCompletedSession({
    resolvedSession: sAt70,
    metrics: { ...metrics50, maxAddedKg: 70.0 },
    checkin: { bodyweightKg: 80, fatigue: 5, sessionRpe: 8, pecBicepsPain: 2 },
    profile: profileAt70,
    recentHistory: []
  });
  assert(res2.coachDecision.decisionType === 'PAIN_ORANGE_STEPBACK', '2/10 pain triggers PAIN_ORANGE_STEPBACK');
  assertApprox(res2.updatedTendonShield.capAddedKg, 65.0, 0.01, '2/10 pain steps Tendon Cap back -5 kg (70 -> 65)');
  assert(res2.nextSessionModifier?.volumeScale === 0.70, '2/10 pain trims volume by 30%');

  // 3F: 3/10 pain -> RED PROTECT (-10 kg cap, -40% vol, hard RPE cap 7.0)
  const res3 = analyzeCompletedSession({
    resolvedSession: sAt70,
    metrics: { ...metrics50, maxAddedKg: 70.0 },
    checkin: { bodyweightKg: 80, fatigue: 6, sessionRpe: 8.5, pecBicepsPain: 3 },
    profile: profileAt70,
    recentHistory: []
  });
  assert(res3.coachDecision.decisionType === 'PAIN_RED_PROTECT', '3/10 pain triggers PAIN_RED_PROTECT');
  assertApprox(res3.updatedTendonShield.capAddedKg, 60.0, 0.01, '3/10 pain drops Tendon Cap by -10 kg (70 -> 60)');
  assert(res3.nextSessionModifier?.maxRpeHardCap === 7.0, '3/10 pain caps next session RPE at 7.0');
}

// 4. Intra-session Autoregulation, Tendon Cap Non-Bypass & Hysteresis
{
  const macro = generateMacrocycle(1);
  const s1a = resolveSessionPrescriptions(macro.sessions[0], DEFAULT_PROFILE, 80.0);
  const ctrlEx = s1a.resolvedExercises[0];

  // Feeling super easy while tendon-capped at +50 kg must NOT recommend going above +50 kg!
  const easyCapped = evaluateIntraSessionSet({
    exercise: ctrlEx,
    loggedSet: { addedKg: 50, reps: 6, rpe: 6.0 },
    bodyweightKg: 80,
    tendonShield: DEFAULT_PROFILE.tendonShield
  });
  assert(easyCapped.action === 'KEEP', 'Never recommends increasing load past active Tendon Shield');

  // Uncapped session: single bad day -> HOLD_ISOLATED; 2 consecutive bad days -> FATIGUE_ADJUSTMENT
  const freeProfile = { ...DEFAULT_PROFILE, tendonShield: { ...DEFAULT_TENDON_SHIELD, enabled: false } };
  const s2aFree = resolveSessionPrescriptions(macro.sessions[15], freeProfile, 80.0); // B2 C1 S-A

  const singleHard = analyzeCompletedSession({
    resolvedSession: s2aFree,
    metrics: { avgDeltaRpe: 1.2, maxAddedKg: 75, bestE1rmSystemKg: 170, bestE1rmReliability: 'high', allSets: [] },
    checkin: { bodyweightKg: 80, fatigue: 6, sessionRpe: 9, pecBicepsPain: 0 },
    profile: freeProfile,
    recentHistory: [{ isDeload: false, pecBicepsPain: 0, avgDeltaRpe: 0.0, fatigue: 4, bestE1rmSystemKg: 175 }]
  });
  assert(singleHard.coachDecision.decisionType === 'HOLD_ISOLATED', 'Single hard day holds via hysteresis');

  const twoHard = analyzeCompletedSession({
    resolvedSession: s2aFree,
    metrics: { avgDeltaRpe: 1.1, maxAddedKg: 75, bestE1rmSystemKg: 168, bestE1rmReliability: 'high', allSets: [] },
    checkin: { bodyweightKg: 80, fatigue: 7, sessionRpe: 9, pecBicepsPain: 0 },
    profile: freeProfile,
    recentHistory: [{ isDeload: false, pecBicepsPain: 0, avgDeltaRpe: 1.0, fatigue: 6, bestE1rmSystemKg: 168 }]
  });
  assert(twoHard.coachDecision.decisionType === 'FATIGUE_ADJUSTMENT', '2 consecutive hard sessions trigger controlled reduction');
}

// 5. Tonnage, Records & Full Store Lifecycle (Preset BW recalibration + Calibration + JSON roundtrip)
{
  // Preset initialization at custom bodyweight (e.g. 74 kg)
  store.initializePresetDipsProfile({ bodyweightKg: 74, targetAdded1rmKg: 100, tendonCapAddedKg: 50 });
  const st74 = store.getState();
  assert(st74.profile.bodyweightKg === 74, 'Preset sets exact entered bodyweight (74 kg)');
  assert(st74.profile.tendonShield.capAddedKg === 50, 'Preset starts Tendon Shield at +50 kg');
  assert(st74.onboardingCompleted === true, 'Preset marks onboarding complete');
  // Verify 6 reps @ RPE 8 predicts +65 kg even at 74 kg BW!
  const pred65 = predictAddedLoadKg({
    reps: 6,
    targetRpe: 8,
    e1rmSystemKg: st74.profile.workingE1rmSystemKg,
    bodyweightKg: 74,
    enduranceBias: st74.profile.enduranceBias
  }).addedKg;
  assertApprox(pred65, 65.0, 1.25, 'Preset at 74 kg BW still anchors accurately on 6 reps @ RPE 8 = +65 kg');

  // Log Session 1 sets & complete with 0/10 pain -> unlocks +52.5 kg & records tonnage
  const s1 = store.getCurrentResolvedSession();
  store.logSet(s1.resolvedExercises[0].id, { addedKg: 50, reps: 8, rpe: 7.5 });
  store.logSet(s1.resolvedExercises[0].id, { addedKg: 50, reps: 8, rpe: 7.5 });
  store.logSet(s1.resolvedExercises[0].id, { addedKg: 50, reps: 8, rpe: 7.5 });
  store.logSet(s1.resolvedExercises[0].id, { addedKg: 50, reps: 8, rpe: 7.5 });
  store.logSet(s1.resolvedExercises[1].id, { addedKg: 40, reps: 12, rpe: 8.0 });
  store.logSet(s1.resolvedExercises[1].id, { addedKg: 40, reps: 12, rpe: 8.0 });
  store.logSet(s1.resolvedExercises[2].id, { addedKg: 20, reps: 18, rpe: 8.0 });
  store.logSet(s1.resolvedExercises[2].id, { addedKg: 20, reps: 18, rpe: 8.0 });

  const done = store.completeCurrentSession({ pecBicepsPain: 0, fatigue: 4, sessionRpe: 8.0 });
  // (32*50) + (24*40) + (36*20) = 1600 + 960 + 720 = 3280 kg added tonnage!
  assert(getSessionAddedTonnageKg(done) === 3280, `Added tonnage exact: 3280 kg (got ${getSessionAddedTonnageKg(done)})`);
  // Total reps = 92; system tonnage = 3280 + 92*74 = 10088 kg
  assert(getSessionSystemTonnageKg(done) === 3280 + 92 * 74, `System tonnage exact: 10088 kg (got ${getSessionSystemTonnageKg(done)})`);
  assertApprox(store.getState().profile.tendonShield.capAddedKg, 52.5, 0.01, 'Store persists Tendon Cap unlock +50 -> +52.5 kg');
  assert(store.getState().currentSessionIndex === 1, 'Queue advances to Session 2');

  // JSON Export/Import roundtrip preserves Tendon Shield & history
  const backup = store.exportJson();
  store.resetAll();
  assert(store.getState().onboardingCompleted === false, 'Reset returns to onboarding');
  store.importJson(backup);
  assert(store.getState().onboardingCompleted === true, 'Import bypasses onboarding');
  assert(store.getState().history.length === 1, 'Import restores history');
  assertApprox(store.getState().profile.tendonShield.capAddedKg, 52.5, 0.01, 'Import restores Tendon Shield cap');

  // Guided Calibration Session 0 test
  store.startCalibrationSession({ bodyweightKg: 82, targetAdded1rmKg: 105, tendonCapAddedKg: 50 });
  store.logCalibrationStep('heavy', { addedKg: 50, reps: 5, rpe: 7.5 });
  store.logCalibrationStep('submax', { addedKg: 40, reps: 12, rpe: 8.5 });
  store.logCalibrationStep('bw', { addedKg: 0, reps: 30, rpe: 9.0 });
  const calDone = store.finishCalibrationSession();
  assert(calDone !== null && store.getState().calibrationSession === null, 'Calibration Session 0 commits cleanly');
  assert(store.getState().profile.tendonShield.capAddedKg <= 50, 'Calibration respects safe Tendon Cap');

  // PR Detection ignores paused/cluster/EMOM sets
  const prCheck = detectNewRecords(
    [
      { addedKg: 50, reps: 19, rpe: 9.5, isStraightSet: true },
      { addedKg: 50, reps: 40, rpe: 8.0, isStraightSet: false } // EMOM ignored!
    ],
    80,
    INITIAL_RECORDS
  );
  assert(prCheck.newPrs.length === 1 && prCheck.newPrs[0].reps === 19, 'PR detection records +50x19 straight set & ignores EMOM');
}

print(`\n========================================`);
print(`ELITE DIPS COACH TESTS: ${passed} passed, ${failed} failed`);
print(`========================================`);

if (failed > 0) {
  throw new Error(`${failed} test(s) failed`);
}
