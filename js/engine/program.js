/**
 * ELITE DIPS COACH — Deterministic Weighted Dips Programming Engine (v2 · Streetlifting Cascade)
 *
 * Block-DUP Hybrid Periodization tailored to Elite Streetlifting Weighted Dips +
 * Progressive Anterior Shoulder / Pec-Biceps Tendon Remodeling (HSR + Paused 90°):
 *
 *   Block 1 (Cycles 1-5):   Blindage Tendineux, Tempo & Gros Volume Contrôlé (7-9 sets/session + deload)
 *   Block 2 (Cycles 6-10):  Force Spécifique & Puissance Lourde (7-9 sets/session, repos 3:30-4:30)
 *   Block 3 (Cycles 11-14): Réalisation / Peaking 1RM (+100 kg, 5-7 sets, taper & Test 1RM 90°)
 *   Block 4 (Cycles 15-18): Endurance de Force & Records (+60 / +50 / +30 / +10 kg / PDC)
 *
 * Strict Mathematical Invariants:
 *   1. Strictly descending load cascade inside every workout (ZERO upward load jumps, ZERO duplicate weights).
 *   2. Every exercise carries an explicit, immediately visible `executionTag` (Tempo 3-1-1, Pause 2 s, Repos 1:00, EMOM, Clusters).
 *   3. High-value tendon-safe volume (+40/+30/+20/+15/+10 kg/PDC) follows heavy/paused work so sessions feel genuinely
 *      stimulating for an elite-endurance dips athlete while peak load respects the progressive Tendon Shield (+50 -> +100 kg).
 */

import {
  DEFAULT_CALIBRATION,
  DEFAULT_TENDON_SHIELD,
  computeIntraSessionFatigueMultiplier,
  predictAddedLoadKg,
  predictLoadFromSystemPercent,
  predictRepsForLoad,
  roundToIncrement,
  formatAddedKg
} from './curve.js';

export const BLOCK_DEFINITIONS = [
  {
    id: 1,
    code: 'B1',
    name: 'Blindage Tendineux, Tempo & Volume',
    shortName: 'Blindage & Volume',
    cycles: 5,
    deloadCycle: 5,
    color: '#16A34A',
    goal: 'Monter progressivement le plafond tendineux à 0/10 (+50 → +67,5 kg) tout en bâtissant un vrai volume productif (7–9 séries) via Tempo 3-1-1, Dips Pausés 2 s, EMOM, Repos 1:00 et cascades dégressives (+40/+30/+20/+10 kg).'
  },
  {
    id: 2,
    code: 'B2',
    name: 'Force Spécifique & Puissance Lourde',
    shortName: 'Force Lourde',
    cycles: 5,
    deloadCycle: 5,
    color: '#EA580C',
    goal: 'Convertir ton gros volume en force max (84–93 % sys · repos 4:00) via Top Sets lourds, Back-Offs −6 % sys, Clusters 2+2/1+1+1 et Dips Pausés 2 s tout en gardant un volume solide (+50/+30/+20 kg).'
  },
  {
    id: 3,
    code: 'B3',
    name: 'Réalisation — Peaking 1RM (+100 kg)',
    shortName: 'Peaking 1RM',
    cycles: 4,
    deloadCycle: 4,
    color: '#A855F7',
    goal: 'Dissiper la fatigue (volume décroissant 5–7 séries) et valider un nouveau 1RM strict 90° vers +100 kg en fin de cycle 4 (strictement à 0/10 douleur).'
  },
  {
    id: 4,
    code: 'B4',
    name: 'Endurance de Force & Records',
    shortName: 'Endurance & Reps',
    cycles: 4,
    deloadCycle: null,
    color: '#F59E0B',
    goal: 'Exploiter ta nouvelle force max pour pulvériser tes records à +60, +50 (>18 reps), +30 kg (>30 reps) et PDC tout en verrouillant le 1RM via un Anchor neural.'
  }
];

function makeExercise({
  id,
  name,
  role,
  badge,
  executionTag,
  sets,
  reps,
  repsLabel = null,
  targetRpe,
  restSec,
  cue,
  loadMode = 'rpe', // 'rpe' | 'systemPct' | 'backoffDrop' | 'cascadeDrop' | 'fixedAdded' | 'bodyweight'
  systemPct = null,
  backoffDropPct = null,
  backoffSourceId = null,
  fixedAddedKg = null,
  minDropFromPrevKg = 2.5,
  isPaused = false,
  isCluster = false,
  clusterSpec = null,
  isEmom = false,
  emomMinutes = null,
  isTest = false
}) {
  return {
    id,
    name,
    role,
    badge,
    executionTag,
    sets,
    reps,
    repsLabel: repsLabel || `${reps}`,
    targetRpe,
    restSec,
    cue,
    loadMode,
    systemPct,
    backoffDropPct,
    backoffSourceId,
    fixedAddedKg,
    minDropFromPrevKg,
    isPaused,
    isCluster,
    clusterSpec,
    isEmom,
    emomMinutes,
    isTest
  };
}

/**
 * Build the 3 sessions (A, B, C) for a given Block and local cycle number (1..block.cycles).
 */
function buildCycleSessions(macrocycleNumber, block, cycleInBlock, globalCycleIndex) {
  const isDeload = block.deloadCycle === cycleInBlock && block.id !== 3;
  const sessions = [];

  // ==================== BLOCK 1: BLINDAGE TENDINEUX, TEMPO & GROS VOLUME CONTRÔLÉ ====================
  if (block.id === 1) {
    if (!isDeload) {
      if (cycleInBlock === 1) {
        // Cycle 1 — 8 productive sets/session right away, peak load strictly <= +50/+52.5 kg, clear descending cascades!
        sessions.push(
          {
            slot: 'A',
            type: 'CONTROL_STRENGTH',
            title: 'Force Tempo 3-1-1 & Cascade Volume',
            physiologicalGoal: 'Gros stimulus musculaire & remodelage tendineux à charge plafonnée (+50 → +37,5/+40 → +20 kg), 8 séries sans rebond.',
            rationale: 'Cycle 1/4 du Bloc 1 : on ne dépasse pas ton palier sans douleur (+50 kg), mais on rend le travail vraiment dense grâce au Tempo 3-1-1 (4×8) suivi d’une vraie cascade dégressive en volume.',
            exercises: [
              makeExercise({
                id: 'b1_c1_tempo',
                name: 'Dips lestés — Tempo 3-1-1',
                role: 'TOP_SET',
                badge: 'FORCE TEMPO',
                executionTag: '⏱ TEMPO 3-1-1 · Descente 3 s · Pause 1 s à 90°',
                sets: 4,
                reps: 8,
                targetRpe: 7.5,
                restSec: 180,
                loadMode: 'rpe',
                isPaused: true,
                cue: 'Compte lentement 3 secondes à la descente, marque 1 seconde d’arrêt net à 90° (épaule au niveau du coude), puis pousse franchement. Zéro rebond.'
              }),
              makeExercise({
                id: 'b1_c1_vol_mid',
                name: 'Dips lestés — Volume Dégressif',
                role: 'VOLUME',
                badge: 'VOLUME −8 % SYS',
                executionTag: '🎯 90° CONTRÔLÉ · Descente 2 s',
                sets: 2,
                reps: 12,
                targetRpe: 8.0,
                restSec: 120,
                loadMode: 'cascadeDrop',
                backoffDropPct: 0.08,
                backoffSourceId: 'b1_c1_tempo',
                minDropFromPrevKg: 7.5,
                cue: 'Décharge franche sous le bloc principal · Cadence fluide à 90°, garde ~2 reps propres en réserve.'
              }),
              makeExercise({
                id: 'b1_c1_vol_light',
                name: 'Dips lestés — Finition +20 kg',
                role: 'ENDURANCE',
                badge: 'FINITION +20 KG',
                executionTag: '🔥 GROS VOLUME · Fluide sans rebond',
                sets: 2,
                reps: 18,
                targetRpe: 8.0,
                restSec: 90,
                loadMode: 'fixedAdded',
                fixedAddedKg: 20,
                minDropFromPrevKg: 10,
                cue: 'Finition haut volume à +20 kg pour gorger pecs, triceps et tendons de sang sans aucune contrainte lourde.'
              })
            ]
          },
          {
            slot: 'B',
            type: 'PAUSED_TECH',
            title: 'Dips Pausés 2 s & Densité Repos 1:00',
            physiologicalGoal: 'Blinder la sortie du trou (4×6 pause morte 2 s à 90°) + densité métabolique stricte (4×12 repos 1:00 à +30 kg).',
            rationale: 'La pause morte de 2 s (Zlat / Final Rep) supprime le rebond traumatisant ; les 4 séries à 1 min de repos à +30 kg construisent une énorme tolérance au volume.',
            exercises: [
              makeExercise({
                id: 'b1_c1_paused',
                name: 'Dips Pausés 2 s en bas (90°)',
                role: 'PAUSED',
                badge: 'PAUSE 2 s',
                executionTag: '⏸ PAUSE 2 s EN BAS · Descente 3 s · Zéro rebond',
                sets: 4,
                reps: 6,
                targetRpe: 8.0,
                restSec: 180,
                loadMode: 'rpe',
                isPaused: true,
                cue: 'Descente lente 3 s → immobilisation complète 2 secondes à 90° (épaules gainées, buste haut) → poussée explosive.'
              }),
              makeExercise({
                id: 'b1_c1_short_rest',
                name: 'Dips Repos Courts 1:00 (+30 kg)',
                role: 'ENDURANCE',
                badge: 'REPOS 1:00',
                executionTag: '🔥 REPOS 1:00 STRICT · Densité +30 kg',
                sets: 4,
                reps: 12,
                targetRpe: 8.0,
                restSec: 60,
                loadMode: 'fixedAdded',
                fixedAddedKg: 30,
                minDropFromPrevKg: 10,
                cue: 'Chrono strict 1:00 entre chaque série à +30 kg · Garde une amplitude 90° identique jusqu’à la 4e série.'
              })
            ]
          },
          {
            slot: 'C',
            type: 'ENDURANCE',
            title: 'Anchor Pause 1 s, EMOM 10′ & PDC',
            physiologicalGoal: 'Validation tendineuse (2×5 propres) + 50 reps en EMOM 10 min + séries longues PDC calibrées sur ton niveau réel.',
            rationale: 'Cascade nette lourd contrôlé → EMOM densité +35 kg → endurance PDC : gros volume total (8 séries éq.) sans jamais charger brutalement en bas.',
            exercises: [
              makeExercise({
                id: 'b1_c1_anchor',
                name: 'Dips lestés — Anchor Pause 1 s',
                role: 'ANCHOR',
                badge: 'ANCHOR 90°',
                executionTag: '⏸ PAUSE 1 s EN BAS · Rapide & propre',
                sets: 2,
                reps: 5,
                targetRpe: 7.5,
                restSec: 180,
                loadMode: 'rpe',
                isPaused: true,
                cue: '2 séries propres avec courte pause 1 s à 90° pour valider ton palier tendineux à 0/10 douleur.'
              }),
              makeExercise({
                id: 'b1_c1_emom',
                name: 'EMOM 10 min — Densité Dips',
                role: 'EMOM',
                badge: 'EMOM 10′ × 5',
                executionTag: '⏱ EMOM 10′ × 5 · Départ chaque minute',
                sets: 1,
                reps: 50,
                repsLabel: '10′ × 5',
                targetRpe: 8.0,
                restSec: 60,
                loadMode: 'cascadeDrop',
                backoffDropPct: 0.12,
                backoffSourceId: 'b1_c1_anchor',
                minDropFromPrevKg: 10,
                isEmom: true,
                emomMinutes: 10,
                cue: '5 reps propres au début de chaque minute pendant 10 min (50 reps totales). Contrôle la descente même en fin d’EMOM.'
              }),
              makeExercise({
                id: 'b1_c1_bw',
                name: 'Dips Poids de Corps — Longues',
                role: 'BODYWEIGHT',
                badge: 'ENDURANCE PDC',
                executionTag: '🎯 ENDURANCE PDC · Cadence fluide · 2–3 RIR',
                sets: 2,
                reps: 28,
                targetRpe: 8.0,
                restSec: 120,
                loadMode: 'bodyweight',
                minDropFromPrevKg: 10,
                cue: 'Séries longues propres à 90° (adaptées à ta capacité PDC) · Stoppe avant que les épaules ne s’enroulent.'
              })
            ]
          }
        );
      } else {
        // Cycles 2, 3, 4: 8-9 sets/session, strictly descending cascades (Top -> Back-Off -6% sys -> Volume -16% sys)
        const topReps = cycleInBlock === 2 ? 6 : cycleInBlock === 3 ? 5 : 4;
        const backSets = cycleInBlock === 4 ? 4 : 3;
        const backReps = cycleInBlock === 2 ? 7 : cycleInBlock === 3 ? 6 : 5;
        const volReps = cycleInBlock === 2 ? 12 : cycleInBlock === 3 ? 11 : 10;

        // Session A: Top Set Contrôlé -> Back-Offs (-6% sys) -> Volume Dégressif (-16% sys)
        sessions.push({
          slot: 'A',
          type: 'HEAVY',
          title: 'Force Contrôlée, Back-Offs & Volume',
          physiologicalGoal: `Exposition progressive (${topReps} reps @ RPE 8) → Back-Offs −6 % sys → Gros volume dégressif −16 % sys (${1 + backSets + 3} séries).`,
          rationale: `Cycle ${cycleInBlock}/4 du Bloc 1 : vraie pyramide descendante streetlifting (jamais de remontée de charge en milieu de séance).`,
          exercises: [
            makeExercise({
              id: 'top_heavy',
              name: 'Dips lestés — Top Set Contrôlé',
              role: 'TOP_SET',
              badge: `TOP SET ${topReps} REPS`,
              executionTag: cycleInBlock === 2 ? '⏱ TEMPO 3-1-1 · Descente 3 s · Pause 1 s à 90°' : '🎯 90° STRICT · Descente 2 s · Zéro rebond',
              sets: 1,
              reps: topReps,
              targetRpe: 8.0,
              restSec: 210,
              loadMode: 'rpe',
              isPaused: cycleInBlock === 2,
              cue: 'Descente maîtrisée jusqu’à 90° strict, stabilisation propre en bas, poussée puissante jusqu’au verrouillage.'
            }),
            makeExercise({
              id: 'backoffs',
              name: 'Dips lestés — Back-Offs Système',
              role: 'BACKOFF',
              badge: 'BACK-OFF −6 % SYS',
              executionTag: '📉 BACK-OFF −6 % SYS · Descente 2 s à 90°',
              sets: backSets,
              reps: backReps,
              targetRpe: 8.0,
              restSec: 180,
              loadMode: 'backoffDrop',
              backoffDropPct: 0.06,
              backoffSourceId: 'top_heavy',
              minDropFromPrevKg: 5.0,
              cue: 'Calculé automatiquement à −6 % de la charge système réelle du Top Set · Qualité identique sur chaque série.'
            }),
            makeExercise({
              id: 'submax_vol',
              name: 'Dips lestés — Volume Dégressif',
              role: 'VOLUME',
              badge: `VOLUME ${volReps} REPS`,
              executionTag: '🔥 VOLUME DÉGRESSIF · Fluide · 2 RIR',
              sets: 3,
              reps: volReps,
              targetRpe: 8.0,
              restSec: 120,
              loadMode: 'cascadeDrop',
              backoffDropPct: 0.16,
              backoffSourceId: 'top_heavy',
              minDropFromPrevKg: 7.5,
              cue: 'Strictement plus léger que les Back-Offs pour accumuler du vrai volume musculaire propre sans irriter le tendon.'
            })
          ]
        });

        // Session B: Dips Pausés 2 s -> Volume Intermédiaire (-10% sys) -> Finition Haute Rep (+20/+15/+10 kg)
        const pauseReps = cycleInBlock === 2 ? 6 : 5;
        const finLoad = cycleInBlock === 2 ? 20 : cycleInBlock === 3 ? 15 : 10;
        const finReps = cycleInBlock === 2 ? 18 : cycleInBlock === 3 ? 22 : 25;

        sessions.push({
          slot: 'B',
          type: 'PAUSED_TECH',
          title: `Dips Pausés 2 s, Volume & Finition +${finLoad} kg`,
          physiologicalGoal: `Renforcement sortie de trou (4×${pauseReps} pause 2 s) + volume intermédiaire + finition haut volume à +${finLoad} kg (9 séries).`,
          rationale: `Cycle ${cycleInBlock}/4 : on enchaîne force bas-de-course sans rebond, hypertrophie intermédiaire et congestion légère à +${finLoad} kg.`,
          exercises: [
            makeExercise({
              id: 'paused_bottom',
              name: 'Dips Pausés 2 s en bas (90°)',
              role: 'PAUSED',
              badge: 'PAUSE 2 s',
              executionTag: '⏸ PAUSE 2 s EN BAS · Descente 3 s · Zéro rebond',
              sets: 4,
              reps: pauseReps,
              targetRpe: 8.0,
              restSec: 180,
              loadMode: 'rpe',
              isPaused: true,
              cue: 'Descente lente 3 s → pause morte 2 s à 90° (buste fier, épaules basses) → poussée explosive.'
            }),
            makeExercise({
              id: 'hyp_main',
              name: 'Dips lestés — Volume Intermédiaire',
              role: 'VOLUME',
              badge: 'VOLUME −10 % SYS',
              executionTag: '🎯 90° CONTRÔLÉ · Descente 2 s',
              sets: 3,
              reps: cycleInBlock === 4 ? 10 : 11,
              targetRpe: 8.0,
              restSec: 150,
              loadMode: 'cascadeDrop',
              backoffDropPct: 0.10,
              backoffSourceId: 'paused_bottom',
              minDropFromPrevKg: 7.5,
              cue: 'Charge nettement allégée sous les pausés · Rythme régulier, contrôle complet en bas.'
            }),
            makeExercise({
              id: 'fin_light',
              name: `Dips lestés — Finition +${finLoad} kg`,
              role: 'ENDURANCE',
              badge: `FINITION +${finLoad} KG`,
              executionTag: `🔥 HAUT VOLUME +${finLoad} KG · Repos 1:30`,
              sets: 2,
              reps: finReps,
              targetRpe: 8.0,
              restSec: 90,
              loadMode: 'fixedAdded',
              fixedAddedKg: finLoad,
              minDropFromPrevKg: 10,
              cue: `2 séries propres à +${finLoad} kg (${finReps} reps visées) pour bâtir l’endurance locale sans charge lourde.`
            })
          ]
        });

        // Session C: Anchor Pause 1 s -> Format Densité varié (Repos 1:00 / EMOM / +40 kg) -> Finition Légère / PDC
        const isEmomCycle = cycleInBlock === 3;
        const isShortRestCycle = cycleInBlock === 2;

        sessions.push({
          slot: 'C',
          type: 'ENDURANCE',
          title: isShortRestCycle
            ? 'Anchor, Repos Courts 1:00 & Finition +15 kg'
            : isEmomCycle
              ? 'Anchor, EMOM 10′ & Endurance PDC'
              : 'Anchor, Force-Endurance +40 kg & PDC',
          physiologicalGoal: 'Signal nerveux propre (Anchor) + format densité/endurance streetlifting + finition séries longues.',
          rationale: 'Cascade descendante nette qui développe ta capacité de répétitions et ton endurance métabolique en préservant tes épaules.',
          exercises: [
            makeExercise({
              id: 'anchor',
              name: 'Dips lestés — Anchor Pause 1 s',
              role: 'ANCHOR',
              badge: 'ANCHOR 90°',
              executionTag: '⏸ PAUSE 1 s EN BAS · Explosif & propre',
              sets: cycleInBlock === 2 ? 2 : 1,
              reps: cycleInBlock === 4 ? 3 : 4,
              targetRpe: 7.5,
              restSec: 180,
              loadMode: 'rpe',
              isPaused: true,
              cue: 'Reps ultra-propres avec pause courte 1 s à 90° (~2,5 RIR) · 0/10 douleur impératif.'
            }),
            isShortRestCycle
              ? makeExercise({
                  id: 'b1_short_rest',
                  name: 'Dips Repos Courts 1:00 (+35 kg)',
                  role: 'ENDURANCE',
                  badge: 'REPOS 1:00',
                  executionTag: '🔥 REPOS 1:00 STRICT · 4×11 @ +35 kg',
                  sets: 4,
                  reps: 11,
                  targetRpe: 8.0,
                  restSec: 60,
                  loadMode: 'fixedAdded',
                  fixedAddedKg: 35,
                  minDropFromPrevKg: 10,
                  cue: 'Chrono strict 1:00 entre séries · Maintiens la propreté 90° sous fatigue métabolique.'
                })
              : isEmomCycle
                ? makeExercise({
                    id: 'emom_density',
                    name: 'EMOM 10 min — Densité (+40 kg)',
                    role: 'EMOM',
                    badge: 'EMOM 10′ × 5',
                    executionTag: '⏱ EMOM 10′ × 5 · Départ chaque minute',
                    sets: 1,
                    reps: 50,
                    repsLabel: '10′ × 5',
                    targetRpe: 8.0,
                    restSec: 60,
                    loadMode: 'fixedAdded',
                    fixedAddedKg: 40,
                    minDropFromPrevKg: 10,
                    isEmom: true,
                    emomMinutes: 10,
                    cue: '5 reps au début de chaque minute pendant 10 min (50 reps totales à +40 kg).'
                  })
                : makeExercise({
                    id: 'endur_40',
                    name: 'Dips lestés — Séries +40 kg',
                    role: 'ENDURANCE',
                    badge: 'ENDURANCE +40',
                    executionTag: '🎯 FORCE-ENDURANCE +40 KG · 90° fluide',
                    sets: 3,
                    reps: 15,
                    targetRpe: 8.0,
                    restSec: 150,
                    loadMode: 'fixedAdded',
                    fixedAddedKg: 40,
                    minDropFromPrevKg: 10,
                    cue: '3 belles séries propres à +40 kg · Rythme agressif mais contrôlé en bas.'
                  }),
            isShortRestCycle
              ? makeExercise({
                  id: 'b1_c2_light',
                  name: 'Dips lestés — Finition +15 kg',
                  role: 'ENDURANCE',
                  badge: 'FINITION +15',
                  executionTag: '🔥 FINITION +15 KG · Séries longues',
                  sets: 2,
                  reps: 22,
                  targetRpe: 8.0,
                  restSec: 90,
                  loadMode: 'fixedAdded',
                  fixedAddedKg: 15,
                  minDropFromPrevKg: 10,
                  cue: '2 séries propres à +15 kg · Congestion maximale sans stress articulaire.'
                })
              : makeExercise({
                  id: 'bw_endur',
                  name: 'Dips Poids de Corps — Longues',
                  role: 'BODYWEIGHT',
                  badge: 'ENDURANCE PDC',
                  executionTag: '🎯 ENDURANCE PDC · Cadence fluide · 2 RIR',
                  sets: cycleInBlock === 4 ? 3 : 2,
                  reps: cycleInBlock === 4 ? 30 : 28,
                  targetRpe: 8.0,
                  restSec: 120,
                  loadMode: 'bodyweight',
                  minDropFromPrevKg: 10,
                  cue: 'Séries longues propres au poids de corps · Stoppe avec ~2 reps propres en réserve.'
                })
          ]
        });
      }
    } else {
      // Cycle 5: Deload actif (5 séries fluides, cascade strictement descendante!)
      sessions.push(
        {
          slot: 'A',
          type: 'DELOAD',
          title: 'Deload — Rappel Nerveux & Tendon',
          physiologicalGoal: 'Dissiper la fatigue accumulée et consolider le collagène tendineux avant le Bloc 2.',
          rationale: 'Volume réduit (~5 séries faciles à RPE 6,5–7), cascade descendante fluide.',
          exercises: [
            makeExercise({
              id: 'deload_top',
              name: 'Dips lestés — Rappel Contrôlé',
              role: 'TOP_SET',
              badge: 'DELOAD NERVEUX',
              executionTag: '⏱ TEMPO 3-1-1 · Facile (3 RIR)',
              sets: 1,
              reps: 4,
              targetRpe: 7.0,
              restSec: 180,
              loadMode: 'rpe',
              isPaused: true,
              cue: 'Descente 3 s propre, pause 1 s, poussée fluide et facile.'
            }),
            makeExercise({
              id: 'deload_back',
              name: 'Dips lestés — Back-Offs Légers',
              role: 'BACKOFF',
              badge: 'DELOAD −8 % SYS',
              executionTag: '📉 DELOAD −8 % SYS · Zéro fatigue',
              sets: 2,
              reps: 6,
              targetRpe: 6.5,
              restSec: 150,
              loadMode: 'backoffDrop',
              backoffDropPct: 0.08,
              backoffSourceId: 'deload_top',
              minDropFromPrevKg: 5,
              cue: 'Exécution chirurgicale à 90°, zéro effort maximal.'
            }),
            makeExercise({
              id: 'deload_vol',
              name: 'Dips lestés — Volume Doux',
              role: 'VOLUME',
              badge: 'DELOAD −18 % SYS',
              executionTag: '🎯 FLUIDE · Congestion légère',
              sets: 2,
              reps: 12,
              targetRpe: 6.5,
              restSec: 120,
              loadMode: 'cascadeDrop',
              backoffDropPct: 0.18,
              backoffSourceId: 'deload_top',
              minDropFromPrevKg: 7.5,
              cue: 'Fluide et relâché, sortie fraîche.'
            })
          ]
        },
        {
          slot: 'B',
          type: 'DELOAD',
          title: 'Deload — Dips Pausés & Légers',
          physiologicalGoal: 'Entretien technique en bas de mouvement sans stress articulaire.',
          rationale: '5 séries faciles en cascade descendante stricte.',
          exercises: [
            makeExercise({
              id: 'deload_pause',
              name: 'Dips Pausés 2 s — Technique',
              role: 'PAUSED',
              badge: 'DELOAD PAUSE',
              executionTag: '⏸ PAUSE 2 s EN BAS · Facile (RPE 6,5)',
              sets: 3,
              reps: 4,
              targetRpe: 6.5,
              restSec: 150,
              loadMode: 'rpe',
              isPaused: true,
              cue: 'Pause 2 s propre, vitesse maximale, très loin de l’échec.'
            }),
            makeExercise({
              id: 'deload_sub',
              name: 'Dips lestés — Légers Fluides',
              role: 'VOLUME',
              badge: 'DELOAD −14 % SYS',
              executionTag: '🎯 FLUIDE · Descente 2 s',
              sets: 2,
              reps: 12,
              targetRpe: 6.5,
              restSec: 120,
              loadMode: 'cascadeDrop',
              backoffDropPct: 0.14,
              backoffSourceId: 'deload_pause',
              minDropFromPrevKg: 7.5,
              cue: 'Nettement plus léger que les pausés, sortie fraîche.'
            })
          ]
        },
        {
          slot: 'C',
          type: 'DELOAD',
          title: 'Deload — Endurance Légère',
          physiologicalGoal: 'Récupération active avant l’entrée dans le Bloc 2 Force Spécifique.',
          rationale: '4 séries faciles à +30 kg et PDC.',
          exercises: [
            makeExercise({
              id: 'deload_30',
              name: 'Dips lestés +30 kg',
              role: 'ENDURANCE',
              badge: 'DELOAD +30',
              executionTag: '🎯 FACILE +30 KG · Fluide',
              sets: 2,
              reps: 16,
              targetRpe: 6.5,
              restSec: 120,
              loadMode: 'fixedAdded',
              fixedAddedKg: 30,
              minDropFromPrevKg: 5,
              cue: 'Très facile et fluide, zéro rebond.'
            }),
            makeExercise({
              id: 'deload_bw',
              name: 'Dips Poids de Corps',
              role: 'BODYWEIGHT',
              badge: 'DELOAD PDC',
              executionTag: '🎯 FACILE PDC · 0/10 douleur',
              sets: 2,
              reps: 22,
              targetRpe: 6.0,
              restSec: 120,
              loadMode: 'bodyweight',
              minDropFromPrevKg: 10,
              cue: 'Récupération active avant d’attaquer le Bloc 2.'
            })
          ]
        }
      );
    }
  }

  // ==================== BLOCK 2: FORCE SPÉCIFIQUE & PUISSANCE LOURDE (7-9 SÉRIES) ====================
  if (block.id === 2) {
    if (!isDeload) {
      const topReps = cycleInBlock <= 2 ? 3 : 2;
      const topRpe = [8.0, 8.5, 8.5, 8.5][cycleInBlock - 1];
      const backSets = cycleInBlock <= 2 ? 3 : 4;
      const backReps = cycleInBlock <= 2 ? 4 : 3;

      // Session A: Force Maximale -> Back-Offs (-6% sys) -> Volume Dégressif (-16% sys)
      sessions.push({
        slot: 'A',
        type: 'HEAVY',
        title: topReps === 3 ? 'Force Max — Triples, Back-Offs & Volume' : 'Force Max — Doubles, Back-Offs & Volume',
        physiologicalGoal: `Surcharge neurale lourde (${topReps} reps @ RPE ${topRpe.toString().replace('.', ',')}) + Back-Offs −6 % sys + Volume dégressif −16 % sys (${1 + backSets + 3} séries).`,
        rationale: `Cycle ${cycleInBlock}/4 du Bloc 2 : repos complets 4:00 sur le lourd (Zlat), puis vrai volume dégressif sans jamais remonter la charge.`,
        exercises: [
          makeExercise({
            id: 'top_heavy',
            name: topReps === 3 ? 'Dips lestés — Top Triple' : 'Dips lestés — Top Double',
            role: 'TOP_SET',
            badge: topReps === 3 ? 'TOP TRIPLE' : 'TOP DOUBLE',
            executionTag: '🎯 90° STRICT · Descente 2 s · Poussée max',
            sets: 1,
            reps: topReps,
            targetRpe: topRpe,
            restSec: 270,
            loadMode: 'rpe',
            cue: 'Descente 2 s maîtrisée à 90° strict → poussée explosive jusqu’au verrouillage complet.'
          }),
          makeExercise({
            id: 'backoffs',
            name: 'Dips lestés — Back-Offs Lourds',
            role: 'BACKOFF',
            badge: 'BACK-OFF −6 % SYS',
            executionTag: '📉 BACK-OFF −6 % SYS · Repos 4:00',
            sets: backSets,
            reps: backReps,
            targetRpe: 8.0,
            restSec: 240,
            loadMode: 'backoffDrop',
            backoffDropPct: 0.06,
            backoffSourceId: 'top_heavy',
            minDropFromPrevKg: 5.0,
            cue: '−6 % charge système réelle du Top Set · Repos complets 4:00 pour une vitesse constante.'
          }),
          makeExercise({
            id: 'submax_heavy',
            name: 'Dips lestés — Volume Dégressif',
            role: 'VOLUME',
            badge: 'VOLUME −16 % SYS',
            executionTag: '🔥 VOLUME DÉGRESSIF · 90° fluide',
            sets: 3,
            reps: cycleInBlock <= 2 ? 9 : 8,
            targetRpe: 8.0,
            restSec: 150,
            loadMode: 'cascadeDrop',
            backoffDropPct: 0.16,
            backoffSourceId: 'top_heavy',
            minDropFromPrevKg: 7.5,
            cue: 'Cascade franche sous les back-offs (zone +45/+55 kg) pour garder un gros volume contractile propre.'
          })
        ]
      });

      // Session B: Clusters Contrôlés (2+2 puis 1+1+1) -> Dips Pausés 2 s (-9% sys) -> Finition Volume (+25/+20 kg)
      const isSinglesCluster = cycleInBlock >= 3;
      const clusterSets = cycleInBlock === 1 ? 3 : 4;
      const clusterPct = [0.835, 0.85, 0.87, 0.885][cycleInBlock - 1];
      const b2FinLoad = isSinglesCluster ? 20 : 25;

      sessions.push({
        slot: 'B',
        type: 'POWER_VOLUME',
        title: isSinglesCluster ? 'Clusters 1+1+1, Pausés 2 s & Finition' : 'Clusters 2+2, Pausés 2 s & Finition',
        physiologicalGoal: 'Puissance maximale en clusters (20 s intra-série) → Dips Pausés 2 s (−9 % sys) → Finition haut volume (8–9 séries).',
        rationale: `Cycle ${cycleInBlock}/4 : cascade descendante Puissance → Pause morte 2 s → Finition +${b2FinLoad} kg.`,
        exercises: [
          makeExercise({
            id: 'clusters_heavy',
            name: isSinglesCluster ? 'Dips Clusters Lourds (1+1+1)' : 'Dips Clusters Contrôlés (2+2)',
            role: 'CLUSTER',
            badge: `CLUSTERS ${Math.round(clusterPct * 1000) / 10} %`,
            executionTag: isSinglesCluster
              ? '⚡ CLUSTERS 1+1+1 · 20 s intra-série · Descente 2 s'
              : '⚡ CLUSTERS 2+2 · 20 s intra-série · Descente 2 s',
            sets: clusterSets,
            reps: isSinglesCluster ? 3 : 4,
            repsLabel: isSinglesCluster ? '1 + 1 + 1' : '2 + 2',
            targetRpe: 8.0,
            restSec: 210,
            loadMode: 'systemPct',
            systemPct: clusterPct,
            isCluster: true,
            clusterSpec: isSinglesCluster ? '1 rep · 20 s · 1 rep · 20 s · 1 rep' : '2 reps · 20 s · 2 reps',
            cue: 'Chaque mini-bloc avec descente contrôlée et poussée explosive · 20 s de pause complète entre mini-séries.'
          }),
          makeExercise({
            id: 'b2_paused_cons',
            name: 'Dips Pausés 2 s — Consolidation',
            role: 'PAUSED',
            badge: 'PAUSE 2 s · −9 % SYS',
            executionTag: '⏸ PAUSE 2 s EN BAS · Descente 3 s · −9 % sys',
            sets: 3,
            reps: 5,
            targetRpe: 8.0,
            restSec: 180,
            loadMode: 'cascadeDrop',
            backoffDropPct: 0.09,
            backoffSourceId: 'clusters_heavy',
            minDropFromPrevKg: 7.5,
            isPaused: true,
            cue: 'Strictement plus léger que les clusters · Pause morte 2 s à 90° pour verrouiller la sortie de trou.'
          }),
          makeExercise({
            id: 'b2_fin',
            name: `Dips lestés — Finition +${b2FinLoad} kg`,
            role: 'ENDURANCE',
            badge: `FINITION +${b2FinLoad} KG`,
            executionTag: `🔥 HAUT VOLUME +${b2FinLoad} KG · Repos 1:30`,
            sets: 2,
            reps: isSinglesCluster ? 18 : 16,
            targetRpe: 8.0,
            restSec: 90,
            loadMode: 'fixedAdded',
            fixedAddedKg: b2FinLoad,
            minDropFromPrevKg: 10,
            cue: `Finition propre en séries longues à +${b2FinLoad} kg, zéro rebond.`
          })
        ]
      });

      // Session C: Anchor Neural -> +50 kg -> +30 kg -> PDC (8 séries en cascade parfaite!)
      sessions.push({
        slot: 'C',
        type: 'ENDURANCE',
        title: 'Anchor Neural & Cascade +50 / +30 / PDC',
        physiologicalGoal: 'Entretenir le recrutement lourd (Anchor) puis enchaîner une vraie cascade d’endurance de force (+50 → +30 → PDC · 8 séries).',
        rationale: '8 séries progressives en descente de charge pour garder tes +50/+30 kg et PDC affûtés pendant le bloc force.',
        exercises: [
          makeExercise({
            id: 'anchor',
            name: 'Dips lestés — Anchor Neural',
            role: 'ANCHOR',
            badge: 'ANCHOR NEURAL',
            executionTag: '⚡ ANCHOR NEURAL · 2 reps rapides & propres',
            sets: 1,
            reps: 2,
            targetRpe: 7.5,
            restSec: 210,
            loadMode: 'rpe',
            cue: '2 reps très nettes et rapides (~2–3 RIR), zéro grind.'
          }),
          makeExercise({
            id: 'maint_50',
            name: 'Dips lestés — Bloc +50 kg',
            role: 'ENDURANCE',
            badge: 'ENDURANCE +50',
            executionTag: '🎯 ENDURANCE +50 KG · 90° fluide',
            sets: 3,
            reps: cycleInBlock <= 2 ? 13 : 14,
            targetRpe: 8.0,
            restSec: 150,
            loadMode: 'fixedAdded',
            fixedAddedKg: 50,
            minDropFromPrevKg: 7.5,
            cue: 'Cadence régulière et propre à +50 kg, contrôle en bas.'
          }),
          makeExercise({
            id: 'maint_30',
            name: 'Dips lestés — Bloc +30 kg',
            role: 'ENDURANCE',
            badge: 'ENDURANCE +30',
            executionTag: '🔥 ENDURANCE +30 KG · Rythme soutenu',
            sets: 2,
            reps: cycleInBlock <= 2 ? 20 : 21,
            targetRpe: 8.0,
            restSec: 120,
            loadMode: 'fixedAdded',
            fixedAddedKg: 30,
            minDropFromPrevKg: 10,
            cue: 'Fluide et rapide, arrêt propre à ~2 RIR.'
          }),
          makeExercise({
            id: 'maint_bw',
            name: 'Dips Poids de Corps — Finition',
            role: 'BODYWEIGHT',
            badge: 'FINITION PDC',
            executionTag: '🎯 FINITION PDC · 2 RIR · Propre',
            sets: 2,
            reps: 28,
            targetRpe: 8.0,
            restSec: 120,
            loadMode: 'bodyweight',
            minDropFromPrevKg: 10,
            cue: 'Entretien de la filière longue au poids de corps.'
          })
        ]
      });
    } else {
      // Cycle 10: Deload actif avant Peaking 1RM (strictement descendant)
      sessions.push(
        {
          slot: 'A',
          type: 'DELOAD',
          title: 'Deload — Transition Peaking',
          physiologicalGoal: 'Fraîcheur neurale et tendineuse complète avant le Bloc 3 (Peaking 1RM).',
          rationale: 'Décharge courte mais propre pour arriver au pic de fraîcheur.',
          exercises: [
            makeExercise({
              id: 'deload_top2',
              name: 'Dips lestés — Single Rapide',
              role: 'TOP_SET',
              badge: 'DELOAD NERVEUX',
              executionTag: '⚡ SINGLE RAPIDE · Facile (3 RIR)',
              sets: 1,
              reps: 1,
              targetRpe: 7.0,
              restSec: 240,
              loadMode: 'rpe',
              cue: '1 rep propre et rapide (~3 RIR), 0/10 douleur.'
            }),
            makeExercise({
              id: 'deload_b2',
              name: 'Dips lestés — Doubles Fluides',
              role: 'BACKOFF',
              badge: 'DELOAD −10 % SYS',
              executionTag: '📉 DELOAD −10 % SYS · Explosif',
              sets: 3,
              reps: 2,
              targetRpe: 6.5,
              restSec: 180,
              loadMode: 'backoffDrop',
              backoffDropPct: 0.10,
              backoffSourceId: 'deload_top2',
              minDropFromPrevKg: 5,
              cue: 'Contrôlé en descente, explosif en montée.'
            })
          ]
        },
        {
          slot: 'B',
          type: 'DELOAD',
          title: 'Deload — Vitesse & Pausés',
          physiologicalGoal: 'Conserver la vitesse concentrique sans volume fatigant.',
          rationale: '5 séries propres en cascade descendante.',
          exercises: [
            makeExercise({
              id: 'deload_v2',
              name: 'Dips Vitesse 90°',
              role: 'SPEED',
              badge: 'VITESSE 78 %',
              executionTag: '⚡ VITESSE 78 % · Zéro fatigue',
              sets: 3,
              reps: 2,
              targetRpe: 6.0,
              restSec: 150,
              loadMode: 'systemPct',
              systemPct: 0.78,
              cue: 'Poussée maximale dès 90°, arrêt très loin de l’échec.'
            }),
            makeExercise({
              id: 'deload_p2',
              name: 'Dips Pausés 1 s — Fluides',
              role: 'PAUSED',
              badge: 'PAUSE 1 s · −10 % SYS',
              executionTag: '⏸ PAUSE 1 s EN BAS · Facile',
              sets: 2,
              reps: 5,
              targetRpe: 6.5,
              restSec: 120,
              loadMode: 'cascadeDrop',
              backoffDropPct: 0.10,
              backoffSourceId: 'deload_v2',
              minDropFromPrevKg: 7.5,
              isPaused: true,
              cue: 'Fluide et très léger, zéro fatigue.'
            })
          ]
        },
        {
          slot: 'C',
          type: 'DELOAD',
          title: 'Deload — Rappel Sous-Max',
          physiologicalGoal: 'Récupération active avant les singles lourds du Bloc 3.',
          rationale: '4 séries légères en cascade.',
          exercises: [
            makeExercise({
              id: 'deload_c2',
              name: 'Dips lestés +30 kg',
              role: 'ENDURANCE',
              badge: 'DELOAD +30',
              executionTag: '🎯 FACILE +30 KG · Fluide',
              sets: 2,
              reps: 15,
              targetRpe: 6.5,
              restSec: 120,
              loadMode: 'fixedAdded',
              fixedAddedKg: 30,
              minDropFromPrevKg: 5,
              cue: 'Fluide et relâché.'
            }),
            makeExercise({
              id: 'deload_bw2',
              name: 'Dips Poids de Corps',
              role: 'BODYWEIGHT',
              badge: 'DELOAD PDC',
              executionTag: '🎯 FACILE PDC · Fraîcheur totale',
              sets: 2,
              reps: 22,
              targetRpe: 6.0,
              restSec: 120,
              loadMode: 'bodyweight',
              minDropFromPrevKg: 10,
              cue: 'Fraîcheur totale pour attaquer le Peaking.'
            })
          ]
        }
      );
    }
  }

  // ==================== BLOCK 3: RÉALISATION / PEAKING 1RM (+100 KG) ====================
  if (block.id === 3) {
    if (cycleInBlock <= 3) {
      const peakRpe = [8.0, 8.5, 9.0][cycleInBlock - 1];
      const backSets = cycleInBlock === 3 ? 2 : 3;

      sessions.push(
        {
          slot: 'A',
          type: 'PEAK_HEAVY',
          title: `Peaking 1RM — Single @ RPE ${peakRpe.toString().replace('.', ',')}`,
          physiologicalGoal: 'Montée spécifique vers un nouveau 1RM strict 90° avec volume décroissant et repos complets 5:00.',
          rationale: `Cycle ${cycleInBlock}/3 de Peaking : on s’approche méthodiquement de +100 kg sans jamais forcer un grind sale.`,
          exercises: [
            makeExercise({
              id: 'peak_single',
              name: 'Dips lestés — Peak Single 90°',
              role: 'TOP_SET',
              badge: `SINGLE RPE ${peakRpe.toString().replace('.', ',')}`,
              executionTag: '🎯 ESSAI OFFICIEL 90° · Descente 2 s · Repos 5:00',
              sets: 1,
              reps: 1,
              targetRpe: peakRpe,
              restSec: 300,
              loadMode: 'rpe',
              cue: 'Traite ce single comme un essai officiel Streetlifting (90° strict + verrouillage) · Repos complet 5:00.'
            }),
            makeExercise({
              id: 'peak_back',
              name: 'Dips lestés — Back-Offs Lourds',
              role: 'BACKOFF',
              badge: 'BACK-OFF −6 % SYS',
              executionTag: '📉 BACK-OFF −6 % SYS · Repos 4:30',
              sets: backSets,
              reps: 2,
              targetRpe: 8.0,
              restSec: 270,
              loadMode: 'backoffDrop',
              backoffDropPct: 0.06,
              backoffSourceId: 'peak_single',
              minDropFromPrevKg: 5.0,
              cue: 'Doubles lourds propres à −6 % charge système du single.'
            }),
            ...(cycleInBlock <= 2
              ? [
                  makeExercise({
                    id: 'peak_anchor_sub',
                    name: 'Dips lestés — Rappel Volume',
                    role: 'VOLUME',
                    badge: 'RAPPEL −16 % SYS',
                    executionTag: '🎯 RAPPEL PROPRE · 6 reps fluides',
                    sets: 2,
                    reps: 6,
                    targetRpe: 7.5,
                    restSec: 180,
                    loadMode: 'cascadeDrop',
                    backoffDropPct: 0.16,
                    backoffSourceId: 'peak_single',
                    minDropFromPrevKg: 7.5,
                    cue: '2 séries propres de maintien strictement sous les back-offs.'
                  })
                ]
              : [])
          ]
        },
        {
          slot: 'B',
          type: 'SPEED',
          title: 'Vitesse Lourde & Pausés Techniques',
          physiologicalGoal: 'Maximiser la vitesse concentrique en sortie de 90° sans fatigue tendineuse.',
          rationale: 'Le peaking repose sur l’intensité + la vitesse tout en coupant le volume fatigant.',
          exercises: [
            makeExercise({
              id: 'peak_speed',
              name: 'Dips Explosifs — Sortie 90°',
              role: 'SPEED',
              badge: 'VITESSE 81 %',
              executionTag: '⚡ VITESSE 81 % · Descente 2 s + Explosion',
              sets: cycleInBlock === 3 ? 3 : 4,
              reps: 2,
              targetRpe: 6.5,
              restSec: 180,
              loadMode: 'systemPct',
              systemPct: 0.81,
              cue: 'Descente contrôlée → explosion maximale jusqu’au verrouillage · Zéro grind.'
            }),
            makeExercise({
              id: 'peak_speed_sub',
              name: 'Dips Pausés 1 s — Technique',
              role: 'PAUSED',
              badge: 'PAUSE 1 s · −10 % SYS',
              executionTag: '⏸ PAUSE 1 s EN BAS · 90° chirurgical',
              sets: 2,
              reps: 4,
              targetRpe: 7.0,
              restSec: 150,
              loadMode: 'cascadeDrop',
              backoffDropPct: 0.10,
              backoffSourceId: 'peak_speed',
              minDropFromPrevKg: 7.5,
              isPaused: true,
              cue: 'Fluide, 3 reps en réserve, 90° chirurgical.'
            })
          ]
        },
        {
          slot: 'C',
          type: 'MAINTENANCE',
          title: 'Maintien Sous-Max Sans Fatigue',
          physiologicalGoal: 'Garder le tonus pecs/triceps sur +40 / +20 kg sans interférer avec l’affûtage nerveux.',
          rationale: 'Volume court à RPE 7 plafonné : tu arrives frais sur le single de la Séance A suivante.',
          exercises: [
            makeExercise({
              id: 'peak_m40',
              name: 'Dips lestés +40 kg',
              role: 'ENDURANCE',
              badge: 'MAINTIEN +40',
              executionTag: '🎯 MAINTIEN +40 KG · Rapide & facile',
              sets: 3,
              reps: 10,
              targetRpe: 7.0,
              restSec: 150,
              loadMode: 'fixedAdded',
              fixedAddedKg: 40,
              minDropFromPrevKg: 5,
              cue: 'Rapide et facile, jamais proche de l’échec.'
            }),
            makeExercise({
              id: 'peak_m20',
              name: 'Dips lestés +20 kg',
              role: 'ENDURANCE',
              badge: 'MAINTIEN +20',
              executionTag: '🎯 MAINTIEN +20 KG · Sortie fraîche',
              sets: 2,
              reps: 16,
              targetRpe: 7.0,
              restSec: 120,
              loadMode: 'fixedAdded',
              fixedAddedKg: 20,
              minDropFromPrevKg: 10,
              cue: 'Congestion douce, sortie fraîche.'
            })
          ]
        }
      );
    } else {
      // Cycle 14: Affûtage + Test 1RM Officiel Strict 90°
      sessions.push(
        {
          slot: 'A',
          type: 'TAPER',
          title: 'Affûtage — Barre d’Ouverture',
          physiologicalGoal: 'Valider ta barre d’ouverture en pleine confiance (~92 % 1RM) à 0/10 douleur.',
          rationale: 'Dernière charge lourde maîtrisée avant le jour de test.',
          exercises: [
            makeExercise({
              id: 'taper_opener',
              name: 'Dips lestés — Ouverture 1RM',
              role: 'TOP_SET',
              badge: 'OUVERTURE ~92 %',
              executionTag: '🎯 OUVERTURE 92 % · 90° strict',
              sets: 1,
              reps: 1,
              targetRpe: 8.0,
              restSec: 240,
              loadMode: 'systemPct',
              systemPct: 0.92,
              cue: 'Doit passer proprement à 90° avec ~2 reps en réserve et 0/10 douleur.'
            }),
            makeExercise({
              id: 'taper_back',
              name: 'Dips Vitesse',
              role: 'SPEED',
              badge: 'AFFÛTAGE −14 % SYS',
              executionTag: '⚡ AFFÛTAGE · Rapide & léger',
              sets: 2,
              reps: 2,
              targetRpe: 6.0,
              restSec: 180,
              loadMode: 'cascadeDrop',
              backoffDropPct: 0.14,
              backoffSourceId: 'taper_opener',
              minDropFromPrevKg: 10,
              cue: 'Rapide, contrôlé et léger.'
            })
          ]
        },
        {
          slot: 'B',
          type: 'TAPER',
          title: 'Activation Nerveuse (Primer)',
          physiologicalGoal: 'Maintenir l’excitabilité neuromusculaire 2–3 jours avant le Test 1RM.',
          rationale: 'Séance express (3 séries) : tu dois quitter les barres plus frais qu’en arrivant.',
          exercises: [
            makeExercise({
              id: 'taper_primer',
              name: 'Dips Explosifs Primer',
              role: 'SPEED',
              badge: 'PRIMER 75 %',
              executionTag: '⚡ PRIMER 75 % · Vitesse max · Zéro fatigue',
              sets: 3,
              reps: 2,
              targetRpe: 5.5,
              restSec: 150,
              loadMode: 'systemPct',
              systemPct: 0.75,
              cue: 'Vitesse maximale, zéro fatigue, 0/10 douleur.'
            })
          ]
        },
        {
          slot: 'C',
          type: 'TEST_1RM',
          title: 'JOUR DE TEST — 1RM STRICT 90°',
          physiologicalGoal: 'Exprimer ton nouveau maximum strict 90° sur 3 essais calibrés (uniquement si 0/10 douleur à l’échauffement).',
          rationale: 'Aboutissement des Blocs 1, 2 et 3 : valide ton nouveau palier vers +100 kg pour recalibrer le Bloc 4 et le Macrocycle suivant.',
          exercises: [
            makeExercise({
              id: 'test_att1',
              name: 'Essai 1 — Sécurisation (95 %)',
              role: 'TEST_1RM',
              badge: 'ESSAI 1/3',
              executionTag: '🏆 ESSAI 1/3 · 90° strict · Repos 5:00',
              sets: 1,
              reps: 1,
              targetRpe: 8.5,
              restSec: 300,
              loadMode: 'systemPct',
              systemPct: 0.95,
              isTest: true,
              cue: 'Barre d’entrée solide à 90° · Si la moindre douleur apparaît à l’échauffement, stoppe le test !'
            }),
            makeExercise({
              id: 'test_att2',
              name: 'Essai 2 — Record Visé (101 %)',
              role: 'TEST_1RM',
              badge: 'ESSAI 2/3 · PR',
              executionTag: '🏆 ESSAI 2/3 · RECORD VISÉ · Repos 6:00',
              sets: 1,
              reps: 1,
              targetRpe: 9.5,
              restSec: 360,
              loadMode: 'systemPct',
              systemPct: 1.01,
              isTest: true,
              cue: 'Descente maîtrisée, poussée maximale, verrouillage franc · Repos 6:00 après.'
            }),
            makeExercise({
              id: 'test_att3',
              name: 'Essai 3 — Tentative Bonus (103,5 %)',
              role: 'TEST_1RM',
              badge: 'ESSAI 3/3 · BONUS',
              executionTag: '🏆 ESSAI 3/3 · BONUS SI 0/10 DOULEUR',
              sets: 1,
              reps: 1,
              targetRpe: 10.0,
              restSec: 300,
              loadMode: 'systemPct',
              systemPct: 1.035,
              isTest: true,
              cue: 'Optionnel uniquement si l’Essai 2 passe proprement à 0/10 douleur.'
            })
          ]
        }
      );
    }
  }

  // ==================== BLOCK 4: ENDURANCE DE FORCE & RECORDS (+60 / +50 / +30 / +10 / PDC) ====================
  if (block.id === 4) {
    if (cycleInBlock <= 3) {
      const sub60Reps = [10, 11, 12][cycleInBlock - 1];
      const sub40Reps = [16, 17, 18][cycleInBlock - 1];
      const sub50Reps = [14, 15, 16][cycleInBlock - 1];
      const end30Reps = [21, 23, 25][cycleInBlock - 1];

      sessions.push(
        {
          slot: 'A',
          type: 'ENDURANCE_HEAVY',
          title: 'Anchor 1RM & Force-Endurance +60/+40',
          physiologicalGoal: 'Verrouiller le nouveau 1RM (Anchor 1×1) puis pousser la capacité de reps à +60 et +40 kg (7 séries).',
          rationale: `Cycle ${cycleInBlock}/3 du Bloc 4 : grâce à ton nouveau 1RM, +60 et +40 kg représentent un % plus faible — on convertit cette réserve en répétitions.`,
          exercises: [
            makeExercise({
              id: 'b4_anchor',
              name: 'Dips lestés — Anchor 1RM',
              role: 'ANCHOR',
              badge: 'ANCHOR 1RM',
              executionTag: '⚡ ANCHOR 1RM · 1 rep lourde & rapide',
              sets: 1,
              reps: 1,
              targetRpe: 7.5,
              restSec: 210,
              loadMode: 'rpe',
              cue: '1 rep lourde, propre et rapide (~2–3 RIR) pour garder le 1RM intact.'
            }),
            makeExercise({
              id: 'b4_60',
              name: 'Dips lestés — Séries +60 kg',
              role: 'ENDURANCE',
              badge: 'OBJECTIF +60',
              executionTag: '🎯 FORCE-ENDURANCE +60 KG · 90°',
              sets: 3,
              reps: sub60Reps,
              targetRpe: 8.5,
              restSec: 180,
              loadMode: 'fixedAdded',
              fixedAddedKg: 60,
              minDropFromPrevKg: 10,
              cue: `Vise ${sub60Reps} reps propres à +60 kg · Descente maîtrisée sur chaque rep.`
            }),
            makeExercise({
              id: 'b4_40',
              name: 'Dips lestés — Séries +40 kg',
              role: 'ENDURANCE',
              badge: 'OBJECTIF +40',
              executionTag: '🔥 GROS VOLUME +40 KG · Cadence soutenue',
              sets: 3,
              reps: sub40Reps,
              targetRpe: 8.5,
              restSec: 150,
              loadMode: 'fixedAdded',
              fixedAddedKg: 40,
              minDropFromPrevKg: 10,
              cue: `Vise ${sub40Reps} reps propres à +40 kg pour saturer la filière endurance lourde.`
            })
          ]
        },
        {
          slot: 'B',
          type: 'DENSITY',
          title: 'Haute Densité — EMOM, Repos 1:00 & PDC',
          physiologicalGoal: 'Tolérance métabolique maximale (EMOM + repos courts 60 s + finition PDC · 9 séries éq.).',
          rationale: 'Cascade descendante haute densité (+40/+35 → +20 → PDC) pour exploser ton plafond d’endurance.',
          exercises: [
            makeExercise({
              id: 'b4_emom',
              name: cycleInBlock === 2 ? 'EMOM 10 min × 6 @ +35 kg' : 'EMOM 12 min × 5 @ +40 kg',
              role: 'EMOM',
              badge: cycleInBlock === 2 ? 'EMOM 10′×6' : 'EMOM 12′×5',
              executionTag: cycleInBlock === 2
                ? '⏱ EMOM 10′ × 6 · Départ chaque minute'
                : '⏱ EMOM 12′ × 5 · Départ chaque minute',
              sets: 1,
              reps: 60,
              repsLabel: cycleInBlock === 2 ? '10′ × 6' : '12′ × 5',
              targetRpe: 8.5,
              restSec: 60,
              loadMode: 'fixedAdded',
              fixedAddedKg: cycleInBlock === 2 ? 35 : 40,
              minDropFromPrevKg: 5,
              isEmom: true,
              emomMinutes: cycleInBlock === 2 ? 10 : 12,
              cue: 'Départ pile à chaque minute · 60 reps totales propres à 90° sans chuter en bas.'
            }),
            makeExercise({
              id: 'b4_short_rest',
              name: 'Dips Repos Courts 1:00 (+20 kg)',
              role: 'ENDURANCE',
              badge: 'REPOS 1:00',
              executionTag: '🔥 REPOS 1:00 STRICT · 4×13 @ +20 kg',
              sets: 4,
              reps: 13,
              targetRpe: 8.5,
              restSec: 60,
              loadMode: 'fixedAdded',
              fixedAddedKg: 20,
              minDropFromPrevKg: 10,
              cue: 'Chrono strict 1:00 entre séries à +20 kg · Enregistre les reps réellement tenues.'
            }),
            makeExercise({
              id: 'b4_bw_fin',
              name: 'Dips Poids de Corps — Finition',
              role: 'BODYWEIGHT',
              badge: 'FINITION PDC',
              executionTag: '🎯 FINITION PDC · Rythme fluide',
              sets: 2,
              reps: 30,
              targetRpe: 8.5,
              restSec: 120,
              loadMode: 'bodyweight',
              minDropFromPrevKg: 10,
              cue: '2 séries propres pour finir la filière métabolique.'
            })
          ]
        },
        {
          slot: 'C',
          type: 'ENDURANCE',
          title: 'Cascade Longue +50 / +30 / +10 kg',
          physiologicalGoal: 'Spécificité maximale en séries longues (+50 → +30 → +10 kg · 8 séries) avant la semaine Records.',
          rationale: 'Cascade parfaite sur tes charges repères clés : prépare directement >20 reps @ +50 et >30 reps @ +30 kg.',
          exercises: [
            makeExercise({
              id: 'b4_50_long',
              name: 'Dips lestés — Longues +50 kg',
              role: 'ENDURANCE',
              badge: 'OBJECTIF +50',
              executionTag: '🎯 OBJECTIF +50 KG · Cadence fluide',
              sets: 3,
              reps: sub50Reps,
              targetRpe: 8.5,
              restSec: 180,
              loadMode: 'fixedAdded',
              fixedAddedKg: 50,
              minDropFromPrevKg: 5,
              cue: `Vise ${sub50Reps} reps propres à +50 kg pour exploser ton record de 18 reps !`
            }),
            makeExercise({
              id: 'b4_30_long',
              name: 'Dips lestés — Longues +30 kg',
              role: 'ENDURANCE',
              badge: 'OBJECTIF +30',
              executionTag: '🔥 OBJECTIF +30 KG · Gestion respiratoire',
              sets: 3,
              reps: end30Reps,
              targetRpe: 8.5,
              restSec: 150,
              loadMode: 'fixedAdded',
              fixedAddedKg: 30,
              minDropFromPrevKg: 10,
              cue: `Vise ${end30Reps} reps propres à +30 kg.`
            }),
            makeExercise({
              id: 'b4_10_long',
              name: 'Dips lestés — Finition +10 kg',
              role: 'ENDURANCE',
              badge: 'FINITION +10',
              executionTag: '🔥 HAUT VOLUME +10 KG · 30+ reps',
              sets: 2,
              reps: 30,
              targetRpe: 8.5,
              restSec: 120,
              loadMode: 'fixedAdded',
              fixedAddedKg: 10,
              minDropFromPrevKg: 10,
              cue: '2 séries longues propres à +10 kg.'
            })
          ]
        }
      );
    } else {
      // Cycle 18: Semaine Records (+60, +50, +30, PDC)
      sessions.push(
        {
          slot: 'A',
          type: 'TEST_REP',
          title: 'RECORD DAY — Max Reps +60 & +50 kg',
          physiologicalGoal: 'Valider tes nouveaux records officiels à +60 kg et +50 kg (>18 reps).',
          rationale: 'Tests officiels de fin de macrocycle avec 6 min de repos complet entre les deux.',
          exercises: [
            makeExercise({
              id: 'rec_60',
              name: 'TEST MAX REPS — +60 kg',
              role: 'TEST_REP',
              badge: 'RECORD +60 KG',
              executionTag: '🏆 MAX REPS +60 KG · 90° strict',
              sets: 1,
              reps: 12,
              repsLabel: 'MAX',
              targetRpe: 9.5,
              restSec: 360,
              loadMode: 'fixedAdded',
              fixedAddedKg: 60,
              isTest: true,
              cue: 'Stoppe dès que la vitesse casse ou à la moindre gêne · Repos 6:00 avant +50 kg.'
            }),
            makeExercise({
              id: 'rec_50',
              name: 'TEST MAX REPS — +50 kg',
              role: 'TEST_REP',
              badge: 'RECORD +50 KG',
              executionTag: '🏆 MAX REPS +50 KG · Objectif > 18 reps',
              sets: 1,
              reps: 20,
              repsLabel: 'MAX',
              targetRpe: 10.0,
              restSec: 240,
              loadMode: 'fixedAdded',
              fixedAddedKg: 50,
              isTest: true,
              cue: 'Objectif : pulvériser ton record de 18 reps strictes à +50 kg !'
            })
          ]
        },
        {
          slot: 'B',
          type: 'TEST_REP',
          title: 'RECORD DAY — Max Reps +30 kg',
          physiologicalGoal: 'Valider un nouveau record absolu à +30 kg (>30 reps strictes).',
          rationale: 'Test officiel dédié +30 kg frais.',
          exercises: [
            makeExercise({
              id: 'rec_anchor',
              name: 'Activation Nerveuse',
              role: 'ANCHOR',
              badge: 'ACTIVATION',
              executionTag: '⚡ POTENTIATION · 2 reps propres',
              sets: 1,
              reps: 2,
              targetRpe: 7.0,
              restSec: 210,
              loadMode: 'rpe',
              cue: '2 reps propres pour potentiation.'
            }),
            makeExercise({
              id: 'rec_30',
              name: 'TEST MAX REPS — +30 kg',
              role: 'TEST_REP',
              badge: 'RECORD +30 KG',
              executionTag: '🏆 MAX REPS +30 KG · Objectif > 30 reps',
              sets: 1,
              reps: 32,
              repsLabel: 'MAX',
              targetRpe: 10.0,
              restSec: 240,
              loadMode: 'fixedAdded',
              fixedAddedKg: 30,
              isTest: true,
              cue: 'Objectif : battre ton record historique de 30 reps strictes à +30 kg !'
            })
          ]
        },
        {
          slot: 'C',
          type: 'TEST_REP',
          title: 'RECORD DAY — Max Reps PDC Strict',
          physiologicalGoal: 'Valider le nouveau record au poids de corps avant le Macrocycle suivant.',
          rationale: 'Clôture du Macrocycle : tes nouvelles performances recalibrent automatiquement le Macrocycle suivant.',
          exercises: [
            makeExercise({
              id: 'rec_bw',
              name: 'TEST MAX REPS — Poids de Corps',
              role: 'TEST_REP',
              badge: 'RECORD PDC',
              executionTag: '🏆 MAX REPS PDC · 90° strict',
              sets: 1,
              reps: 50,
              repsLabel: 'MAX',
              targetRpe: 10.0,
              restSec: 180,
              loadMode: 'bodyweight',
              isTest: true,
              cue: 'Série maximale stricte à 90°, rythme régulier !'
            })
          ]
        }
      );
    }
  }

  return sessions.map((s, idx) => ({
    id: `M${macrocycleNumber}-${block.code}-C${cycleInBlock}-${s.slot}`,
    macrocycle: macrocycleNumber,
    blockId: block.id,
    blockCode: block.code,
    blockName: block.name,
    blockShortName: block.shortName,
    blockColor: block.color,
    cycleInBlock,
    totalCyclesInBlock: block.cycles,
    globalCycle: globalCycleIndex,
    sessionInCycle: idx + 1,
    isDeload,
    ...s
  }));
}

/**
 * Generate an entire 54-session Macrocycle deterministically.
 */
export function generateMacrocycle(macrocycleNumber = 1) {
  const allSessions = [];
  let globalCycle = 1;
  let seqIndex = 0;

  for (const block of BLOCK_DEFINITIONS) {
    for (let c = 1; c <= block.cycles; c++) {
      const cycleSessions = buildCycleSessions(macrocycleNumber, block, c, globalCycle);
      for (const s of cycleSessions) {
        allSessions.push({
          ...s,
          sequenceIndex: seqIndex,
          sequenceNumber: seqIndex + 1
        });
        seqIndex++;
      }
      globalCycle++;
    }
  }

  return {
    macrocycleNumber,
    totalSessions: allSessions.length,
    blocks: BLOCK_DEFINITIONS,
    sessions: allSessions
  };
}

/**
 * Resolve concrete target loads, strict descending cascades, tendon-cap protection,
 * visible execution/tempo tags, and sets for a session.
 */
export function resolveSessionPrescriptions(
  session,
  profile,
  todayBodyweightKg,
  activeModifier = null,
  loggedExercises = {},
  options = {}
) {
  const bw = todayBodyweightKg || profile.bodyweightKg;
  const inc = profile.incrementKg || 1.25;
  const e1rm = profile.workingE1rmSystemKg;
  const bias = profile.enduranceBias || 0;
  const useNominal = Boolean(options?.useNominal);

  const volumeScale = useNominal ? 1.0 : (activeModifier?.volumeScale ?? 1.0);
  const rpeCapDelta = useNominal ? 0 : (activeModifier?.rpeCapDelta ?? 0);
  const maxRpeHardCap = useNominal ? 10 : (activeModifier?.maxRpeHardCap ?? 10);

  const calibration = useNominal
    ? { ...DEFAULT_CALIBRATION }
    : { ...DEFAULT_CALIBRATION, ...(profile.calibration || {}) };

  const tendonShield = { ...DEFAULT_TENDON_SHIELD, ...(profile.tendonShield || {}) };
  const shieldActive = !useNominal && Boolean(tendonShield.enabled);
  const activeCapKg = shieldActive ? roundToIncrement(tendonShield.capAddedKg, inc, false) : null;

  let cumulativePriorSets = 0;
  const resolvedById = new Map();
  const resolvedExercises = [];

  for (let idx = 0; idx < session.exercises.length; idx++) {
    const ex = session.exercises[idx];
    const prevResolved = idx > 0 ? resolvedExercises[idx - 1] : null;
    const priorWorkingSets = cumulativePriorSets;

    // Apply autoregulation/pain volume reduction gracefully
    let effectiveSets = ex.sets;
    if (volumeScale < 1 && ex.sets >= 2 && !ex.isTest && !ex.isEmom && ex.role !== 'TOP_SET' && ex.role !== 'ANCHOR') {
      effectiveSets = Math.max(1, Math.round(ex.sets * volumeScale));
    }

    const effectiveRpe =
      ex.isTest && maxRpeHardCap >= 9.5
        ? ex.targetRpe
        : Math.min(maxRpeHardCap, Math.max(6.0, Math.min(9.5, Math.round((ex.targetRpe + rpeCapDelta) * 2) / 2)));

    let suggestedAddedKg = 0;
    let suggestedSystemKg = bw;
    let percent1rmSystem = Math.round((bw / e1rm) * 1000) / 10;
    let loadExplanation = '';
    let freshAddedKg = null;
    let fatigueDiscountPct = 0;
    let effectiveBackoffDropPct = ex.backoffDropPct;
    let isTendonCapped = false;
    let uncappedAddedKg = null;
    let effectiveCue = ex.cue;
    let effectiveExecutionTag = ex.executionTag || '';

    if (ex.loadMode === 'bodyweight') {
      suggestedAddedKg = 0;
      suggestedSystemKg = bw;
      percent1rmSystem = Math.round((bw / e1rm) * 1000) / 10;
      loadExplanation = 'Poids de corps';
    } else if (ex.loadMode === 'fixedAdded') {
      const candidateAdded = roundToIncrement(ex.fixedAddedKg, inc, false);
      const candidateSys = bw + candidateAdded;
      if (ex.isEmom) {
        // EMOM splits total reps across minutes (e.g. 5 reps/min), never compare against single-set 50RM!
        const repsPerMin = ex.emomMinutes ? Math.max(2, Math.round(ex.reps / ex.emomMinutes)) : 5;
        const emomRefPred = predictAddedLoadKg({
          reps: repsPerMin * 2,
          targetRpe: 8.5,
          e1rmSystemKg: e1rm,
          bodyweightKg: bw,
          incrementKg: inc,
          enduranceBias: bias
        });
        if (candidateSys / Math.max(1, emomRefPred.systemKg) > 1.07) {
          suggestedAddedKg = emomRefPred.addedKg;
          suggestedSystemKg = emomRefPred.systemKg;
          percent1rmSystem = emomRefPred.percent1rmSystem;
          loadExplanation = `EMOM adapté à ton profil (${formatAddedKg(emomRefPred.addedKg)})`;
        } else {
          suggestedAddedKg = candidateAdded;
          suggestedSystemKg = Math.round(candidateSys * 10) / 10;
          percent1rmSystem = Math.round((suggestedSystemKg / e1rm) * 1000) / 10;
          loadExplanation = `Charge EMOM ${formatAddedKg(suggestedAddedKg)}`;
        }
      } else {
        const curvePred = predictAddedLoadKg({
          reps: ex.reps,
          targetRpe: effectiveRpe,
          e1rmSystemKg: e1rm,
          bodyweightKg: bw,
          incrementKg: inc,
          enduranceBias: bias
        });
        const candidateRatioToCurve = candidateSys / Math.max(1, curvePred.systemKg);

        if (!ex.isTest && candidateRatioToCurve > 1.07) {
          suggestedAddedKg = curvePred.addedKg;
          suggestedSystemKg = curvePred.systemKg;
          percent1rmSystem = curvePred.percent1rmSystem;
          loadExplanation = `Adapté à ton profil (${formatAddedKg(curvePred.addedKg)} · ${curvePred.percent1rmSystem} % sys)`;
        } else {
          suggestedAddedKg = candidateAdded;
          suggestedSystemKg = Math.round(candidateSys * 10) / 10;
          percent1rmSystem = Math.round((suggestedSystemKg / e1rm) * 1000) / 10;
          loadExplanation = `Charge repère ${formatAddedKg(suggestedAddedKg)}`;
        }
      }
    } else if (ex.loadMode === 'systemPct') {
      const pred = predictLoadFromSystemPercent({
        systemPct: ex.systemPct,
        e1rmSystemKg: e1rm,
        bodyweightKg: bw,
        incrementKg: inc
      });
      suggestedAddedKg = pred.addedKg;
      suggestedSystemKg = pred.systemKg;
      percent1rmSystem = pred.percent1rmSystem;
      loadExplanation = `${Math.round(ex.systemPct * 100)} % charge système (${pred.systemKg} kg tot.)`;
    } else if (ex.loadMode === 'backoffDrop' || ex.loadMode === 'cascadeDrop') {
      const isBackoff = ex.loadMode === 'backoffDrop';
      effectiveBackoffDropPct = isBackoff
        ? Math.max(0.03, Math.min(0.14, Math.round((ex.backoffDropPct + (calibration.backoffDropOffset || 0)) * 1000) / 1000))
        : ex.backoffDropPct;
      const dropLabel = Math.round(effectiveBackoffDropPct * 1000) / 10;

      // Anchor strictly on logged source set if done, otherwise on already-resolved source exercise (respecting tendon cap!)
      const sourceLogs = ex.backoffSourceId ? loggedExercises[ex.backoffSourceId] || [] : [];
      const lastSourceLog = sourceLogs.length > 0 ? sourceLogs[sourceLogs.length - 1] : null;
      const resolvedSrc = ex.backoffSourceId ? resolvedById.get(ex.backoffSourceId) : prevResolved;

      const baseAddedKg = lastSourceLog
        ? Math.max(0, lastSourceLog.addedKg)
        : resolvedSrc
          ? resolvedSrc.suggestedAddedKg
          : Math.max(0, e1rm * 0.85 - bw);

      const topSys = bw + baseAddedKg;
      const dropSys = topSys * (1 - effectiveBackoffDropPct);
      suggestedAddedKg = roundToIncrement(dropSys - bw, inc, false);
      suggestedSystemKg = Math.round((bw + suggestedAddedKg) * 10) / 10;
      percent1rmSystem = Math.round((suggestedSystemKg / e1rm) * 1000) / 10;

      loadExplanation = lastSourceLog
        ? `Auto-calculé : −${String(dropLabel).replace('.', ',')} % sys de ${formatAddedKg(baseAddedKg)}`
        : `Cascade −${String(dropLabel).replace('.', ',')} % sys sous ${formatAddedKg(baseAddedKg)}`;
    } else {
      // 'rpe' mode from individual curve + acute intra-session fatigue decay when placed after >= 2 working sets
      const pred = predictAddedLoadKg({
        reps: ex.reps,
        targetRpe: effectiveRpe,
        e1rmSystemKg: e1rm,
        bodyweightKg: bw,
        incrementKg: inc,
        enduranceBias: bias
      });
      freshAddedKg = pred.addedKg;

      const fatigueMult =
        !ex.isTest && priorWorkingSets >= 2
          ? computeIntraSessionFatigueMultiplier(priorWorkingSets, calibration.fatiguePerPriorSet)
          : 1.0;

      if (fatigueMult < 1.0) {
        const fatiguedSys = pred.systemKg * fatigueMult;
        suggestedAddedKg = roundToIncrement(fatiguedSys - bw, inc, false);
        suggestedSystemKg = Math.round((bw + suggestedAddedKg) * 10) / 10;
        percent1rmSystem = Math.round((suggestedSystemKg / e1rm) * 1000) / 10;
        fatigueDiscountPct = Math.round((1 - fatigueMult) * 1000) / 10;
        loadExplanation = `Fatigue cumulée (−${String(fatigueDiscountPct).replace('.', ',')} % après ${priorWorkingSets} sér.) · frais : ${formatAddedKg(freshAddedKg)}`;
      } else {
        suggestedAddedKg = pred.addedKg;
        suggestedSystemKg = pred.systemKg;
        percent1rmSystem = pred.percent1rmSystem;
        loadExplanation = `Courbe perso (${pred.systemKg} kg tot. · ${pred.percent1rmSystem} %)`;
      }
    }

    // ==================== 1. APPLY PROGRESSIVE TENDON LOAD CEILING ====================
    if (shieldActive && activeCapKg !== null && ex.loadMode !== 'bodyweight' && suggestedAddedKg > activeCapKg) {
      isTendonCapped = true;
      uncappedAddedKg = suggestedAddedKg;
      suggestedAddedKg = activeCapKg;
      suggestedSystemKg = Math.round((bw + suggestedAddedKg) * 10) / 10;
      percent1rmSystem = Math.round((suggestedSystemKg / e1rm) * 1000) / 10;
      loadExplanation = `🛡 Plafond tendineux ${formatAddedKg(suggestedAddedKg)} (courbe ${formatAddedKg(uncappedAddedKg)})`;
      if (!ex.isPaused && !ex.isCluster && !ex.isEmom && !ex.isTest) {
        effectiveExecutionTag = '⏱ TEMPO 3-1-1 · Descente 3 s · Pause 1 s à 90°';
        effectiveCue = `Plafonné pour protéger l’insertion pec/biceps : utilise un tempo strict 3-1-1 (3 s descente, 1 s pause à 90°, zéro rebond). ${ex.cue}`;
      }
    }

    // ==================== 2. STRICT DESCENDING CASCADE INVARIANT ====================
    // Guarantee ZERO upward load jumps and ZERO duplicate flat-weight blocks inside any non-test session!
    if (!ex.isTest && ex.loadMode !== 'bodyweight' && prevResolved && prevResolved.loadMode !== 'bodyweight') {
      const minDrop = Math.max(inc, ex.minDropFromPrevKg || 2.5);
      const maxAllowedKg = Math.max(0, roundToIncrement(prevResolved.suggestedAddedKg - minDrop, inc, false));
      if (suggestedAddedKg > maxAllowedKg) {
        suggestedAddedKg = maxAllowedKg;
        suggestedSystemKg = Math.round((bw + suggestedAddedKg) * 10) / 10;
        percent1rmSystem = Math.round((suggestedSystemKg / e1rm) * 1000) / 10;
        loadExplanation = `Cascade dégressive sous ${formatAddedKg(prevResolved.suggestedAddedKg)} (${percent1rmSystem} % sys)`;
      }
    }

    // Add protective tempo tag if active pain modifier is in effect
    if (!useNominal && activeModifier && String(activeModifier.type || '').startsWith('PAIN_')) {
      effectiveExecutionTag = '🛡 MODE PROTECTION · Tempo 3-1-1 · 90° strict';
      effectiveCue = `🛡 Mode protection tendineuse actif : descente 3 s, arrêt strict 90° sans sur-étirement, zéro rebond. ${ex.cue}`;
    }

    // ==================== 3. SMART DYNAMIC REP TARGETS ====================
    // Scale bodyweight/test reps cleanly to the athlete's real curve without over-inflating multi-set targets
    let dynamicRepTarget = ex.reps;
    if (ex.isTest && ex.role === 'TEST_REP') {
      dynamicRepTarget = predictRepsForLoad({
        addedKg: suggestedAddedKg,
        targetRpe: 10,
        e1rmSystemKg: e1rm,
        bodyweightKg: bw,
        enduranceBias: bias
      });
    } else if (ex.loadMode === 'bodyweight') {
      const fatigueMultBw =
        priorWorkingSets >= 2
          ? computeIntraSessionFatigueMultiplier(priorWorkingSets, calibration.fatiguePerPriorSet)
          : 1.0;
      const predictedBwReps = predictRepsForLoad({
        addedKg: 0,
        targetRpe: effectiveRpe,
        e1rmSystemKg: e1rm * fatigueMultBw,
        bodyweightKg: bw,
        enduranceBias: bias
      });
      // Auto-scale down for athletes with lower BW max; gently cap multi-set BW working sets around 28-34 reps
      if (predictedBwReps < ex.reps - 2) {
        dynamicRepTarget = Math.max(8, predictedBwReps);
      }
    } else if (!ex.isCluster && !ex.isEmom && !ex.isTest && !ex.isPaused && ex.loadMode === 'cascadeDrop') {
      // For cascadeDrop sets, keep reps realistic across 2-3 working sets (only nudge +2 max if very light under cap)
      const fatigueMultVol =
        priorWorkingSets >= 2
          ? computeIntraSessionFatigueMultiplier(priorWorkingSets, calibration.fatiguePerPriorSet)
          : 1.0;
      const predictedReps = predictRepsForLoad({
        addedKg: suggestedAddedKg,
        targetRpe: Math.max(6.5, effectiveRpe - 0.5),
        e1rmSystemKg: e1rm * fatigueMultVol,
        bodyweightKg: bw,
        enduranceBias: bias
      });
      if (!session.isDeload && predictedReps > ex.reps + 3) {
        dynamicRepTarget = Math.min(ex.reps + 2, 15);
      } else if (predictedReps < ex.reps - 2) {
        dynamicRepTarget = Math.max(6, predictedReps);
      }
    }

    const setsContribution = ex.isEmom ? 3 : effectiveSets;
    cumulativePriorSets += setsContribution;

    const resolvedObj = {
      ...ex,
      cue: effectiveCue,
      executionTag: effectiveExecutionTag,
      reps: dynamicRepTarget,
      repsLabel: ex.isCluster || ex.isEmom || ex.isTest ? ex.repsLabel : `${dynamicRepTarget}`,
      effectiveSets,
      effectiveRpe,
      suggestedAddedKg,
      suggestedSystemKg,
      percent1rmSystem,
      loadExplanation,
      priorWorkingSets,
      freshAddedKg,
      fatigueDiscountPct,
      effectiveBackoffDropPct,
      isTendonCapped,
      uncappedAddedKg,
      dynamicRepTarget
    };

    resolvedExercises.push(resolvedObj);
    resolvedById.set(ex.id, resolvedObj);
  }

  const totalWorkingSets = resolvedExercises.reduce((acc, ex) => acc + (ex.isEmom ? 3 : ex.effectiveSets), 0);
  const anyTendonCapped = resolvedExercises.some((ex) => ex.isTendonCapped);

  return {
    ...session,
    resolvedExercises,
    totalWorkingSets,
    activeModifier,
    tendonShield,
    anyTendonCapped
  };
}
