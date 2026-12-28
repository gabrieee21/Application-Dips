/**
 * ELITE DIPS COACH — Deterministic Weighted Dips Programming Engine
 *
 * Block-DUP Hybrid Periodization tailored to Streetlifting Weighted Dips +
 * Progressive Anterior Shoulder / Pec-Biceps Tendon Remodeling (HSR + Paused 90°):
 *
 *   Block 1 (Cycles 1-5):   Blindage Tendineux, Tempo & Volume Contrôlé (ramp 5 -> 8 sets + deload)
 *   Block 2 (Cycles 6-10):  Force Spécifique & Puissance Lourde (4 build + 1 deload, 6-8 sets)
 *   Block 3 (Cycles 11-14): Réalisation / Peaking 1RM (+100 kg, 3 build + taper & Test 1RM 90°)
 *   Block 4 (Cycles 15-18): Endurance de Force & Records (+60 / +50 / +30 kg / PDC)
 *
 * Calendar-free sequential queue (ideal cadence: 2-3 dips sessions/week, >= 48-72h rest).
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
    shortName: 'Blindage & Tempo',
    cycles: 5,
    deloadCycle: 5,
    color: '#16A34A',
    goal: 'Élargir progressivement la tolérance du tendon pec/biceps gauche à 0/10 douleur (départ +50 kg · montée 5 → 8 séries/séance) via tempo contrôlé 3-1-1 et Dips Pausés 2 s à 90°.'
  },
  {
    id: 2,
    code: 'B2',
    name: 'Force Spécifique & Puissance Lourde',
    shortName: 'Force Lourde',
    cycles: 5,
    deloadCycle: 5,
    color: '#EA580C',
    goal: 'Convertir le potentiel musculaire en force maximale réelle (84–93 % charge système · repos 4:00) via Top Sets lourds, back-offs −5 % sys et clusters contrôlés tout en maintenant +50/+30 kg.'
  },
  {
    id: 3,
    code: 'B3',
    name: 'Réalisation — Peaking 1RM (+100 kg)',
    shortName: 'Peaking 1RM',
    cycles: 4,
    deloadCycle: 4,
    color: '#A855F7',
    goal: 'Dissiper la fatigue (volume décroissant 4–6 séries) et valider un nouveau 1RM strict 90° vers +100 kg en fin de cycle 4 (strictement à 0/10 douleur).'
  },
  {
    id: 4,
    code: 'B4',
    name: 'Endurance de Force & Records',
    shortName: 'Endurance & Reps',
    cycles: 4,
    deloadCycle: null,
    color: '#F59E0B',
    goal: 'Exploiter la nouvelle réserve de force max pour pulvériser tes records à +60, +50 (>18 reps), +30 kg (>30 reps) et PDC tout en verrouillant le 1RM via un Anchor neural.'
  }
];

function makeExercise({
  id,
  name,
  role,
  badge,
  sets,
  reps,
  repsLabel = null,
  targetRpe,
  restSec,
  cue,
  loadMode = 'rpe', // 'rpe' | 'systemPct' | 'backoffDrop' | 'fixedAdded' | 'bodyweight'
  systemPct = null,
  backoffDropPct = null,
  backoffSourceId = null,
  fixedAddedKg = null,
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

  // ==================== BLOCK 1: BLINDAGE TENDINEUX, TEMPO & VOLUME (RAMP 5 -> 8 SETS) ====================
  if (block.id === 1) {
    if (!isDeload) {
      // Progressive volume & load ramp across Cycles 1 -> 4
      // Cycle 1: 5 sets | Cycle 2: 6 sets | Cycle 3: 7 sets | Cycle 4: 7-8 sets
      if (cycleInBlock === 1) {
        // Cycle 1 — Smooth entry right from validated 3x12 @ +50 kg (0/10 pain)
        sessions.push(
          {
            slot: 'A',
            type: 'CONTROL_STRENGTH',
            title: 'Force Contrôlée — Tempo 3-1-1',
            physiologicalGoal: 'Passer en douceur de 3 à 5 séries par séance avec descente 3 s contrôlée et pause 1 s à 90° (zéro rebond).',
            rationale: 'Cycle 1/4 du Bloc 1 : on consolide la tolérance du tendon pec/biceps gauche autour du plafond +50/+52,5 kg à 0/10 douleur avant d’augmenter volume et intensité.',
            exercises: [
              makeExercise({
                id: 'b1_c1_ctrl',
                name: 'Dips lestés — Force Contrôlée (3-1-1)',
                role: 'TOP_SET',
                badge: 'TEMPO 3-1-1 · 90°',
                sets: 3,
                reps: 6,
                targetRpe: 7.5,
                restSec: 210,
                loadMode: 'rpe',
                isPaused: true,
                cue: 'Descente lente 3 s → arrêt net 1 s à 90° (épaule au niveau du coude, pas plus bas) → poussée fluide. Zéro rebond.'
              }),
              makeExercise({
                id: 'b1_c1_vol',
                name: 'Dips lestés — Volume Maîtrisé',
                role: 'VOLUME',
                badge: 'CONTRÔLE 10 REPS',
                sets: 2,
                reps: 10,
                targetRpe: 7.5,
                restSec: 150,
                loadMode: 'rpe',
                cue: 'Poitrine haute, épaules basses et stables · Stoppe proprement avec ~2–3 reps en réserve.'
              })
            ]
          },
          {
            slot: 'B',
            type: 'PAUSED_TECH',
            title: 'Dips Pausés 2 s & Remodelage Tendon',
            physiologicalGoal: 'Protocole Heavy Slow Resistance (descente contrôlée + pause morte 2 s à 90°) pour blinder la sortie du trou.',
            rationale: 'La pause morte de 2 s supprime 100 % du rebond élastique et limite le cisaillement sur le long biceps tout en recrutant puissamment pecs et triceps.',
            exercises: [
              makeExercise({
                id: 'b1_c1_paused',
                name: 'Dips Pausés 2 s à 90°',
                role: 'PAUSED',
                badge: 'PAUSE 2 s · 90°',
                sets: 3,
                reps: 5,
                targetRpe: 7.5,
                restSec: 180,
                loadMode: 'systemPct',
                systemPct: 0.74,
                isPaused: true,
                cue: 'Descente 3 s → immobilisation complète 2 s à 90° sans laisser les épaules rouler vers l’avant → poussée explosive.'
              }),
              makeExercise({
                id: 'b1_c1_hyp',
                name: 'Dips lestés — Hypertrophie Douce',
                role: 'VOLUME',
                badge: 'VOLUME 9 REPS',
                sets: 2,
                reps: 9,
                targetRpe: 7.5,
                restSec: 150,
                loadMode: 'rpe',
                cue: 'Tempo maîtrisé, amplitude identique sur chaque rep · 0/10 douleur impératif.'
              })
            ]
          },
          {
            slot: 'C',
            type: 'ENDURANCE',
            title: 'Densité EMOM & Endurance Douce',
            physiologicalGoal: 'Entretenir la grosse endurance de force (+30/+40/PDC) avec une charge mécanique basse sur le tendon antérieur.',
            rationale: 'L’EMOM 8′ × 4 à charge modérée assure un flux sanguin local idéal pour les tendons sans jamais approcher l’échec.',
            exercises: [
              makeExercise({
                id: 'b1_c1_emom',
                name: 'EMOM 8 min — Densité Contrôlée',
                role: 'EMOM',
                badge: 'EMOM 8′ × 4',
                sets: 1,
                reps: 32,
                repsLabel: '8′ × 4',
                targetRpe: 7.5,
                restSec: 60,
                loadMode: 'systemPct',
                systemPct: 0.67,
                isEmom: true,
                emomMinutes: 8,
                cue: '4 reps propres au début de chaque minute (32 reps totales) · Descente contrôlée, jamais de chute libre en bas.'
              }),
              makeExercise({
                id: 'b1_c1_bw',
                name: 'Dips Poids de Corps — Fluides',
                role: 'BODYWEIGHT',
                badge: 'ENDURANCE PDC',
                sets: 2,
                reps: 20,
                targetRpe: 7.5,
                restSec: 120,
                loadMode: 'bodyweight',
                cue: '20 reps propres et rythmées à 90°, zéro sur-étirement en bas.'
              })
            ]
          }
        );
      } else {
        // Cycles 2, 3, 4: Gradual ramp 6 -> 7 -> 8 sets/session
        const topReps = cycleInBlock === 2 ? 5 : 4;
        const topRpe = cycleInBlock === 2 ? 7.5 : 8.0;
        const backSets = cycleInBlock === 4 ? 4 : 3;
        const backReps = cycleInBlock === 2 ? 6 : 5;
        const subSets = cycleInBlock === 2 ? 2 : 3;
        const subReps = cycleInBlock === 2 ? 10 : cycleInBlock === 3 ? 9 : 8;

        // Session A: Force Contrôlée & Back-Offs Système (-5 %)
        sessions.push({
          slot: 'A',
          type: 'HEAVY',
          title: 'Force Contrôlée & Back-Offs',
          physiologicalGoal: `Exposition progressive en force (${topReps} reps propres @ RPE ${topRpe.toString().replace('.', ',')}) + back-offs dynamiques à −5 % charge système.`,
          rationale: `Cycle ${cycleInBlock}/4 du Bloc 1 (${1 + backSets + subSets} séries) : chaque palier validé à 0/10 débloque automatiquement le plafond tendineux.`,
          exercises: [
            makeExercise({
              id: 'top_heavy',
              name: 'Dips lestés — Top Set Contrôlé',
              role: 'TOP_SET',
              badge: 'TOP SET · 90°',
              sets: 1,
              reps: topReps,
              targetRpe: topRpe,
              restSec: 240,
              loadMode: 'rpe',
              cue: 'Descente 2–3 s contrôlée jusqu’à 90° strict, courte stabilisation en bas, poussée explosive jusqu’au verrouillage.'
            }),
            makeExercise({
              id: 'backoffs',
              name: 'Dips lestés — Back-Offs Système',
              role: 'BACKOFF',
              badge: 'BACK-OFF −5 % SYS',
              sets: backSets,
              reps: backReps,
              targetRpe: cycleInBlock === 4 ? 8.0 : 7.5,
              restSec: 210,
              loadMode: 'backoffDrop',
              backoffDropPct: 0.05,
              backoffSourceId: 'top_heavy',
              cue: 'Calculé automatiquement à −5 % de la charge système réelle du Top Set · Qualité identique sur chaque série.'
            }),
            makeExercise({
              id: 'submax_vol',
              name: 'Dips lestés — Force Sous-Max',
              role: 'VOLUME',
              badge: `SOUS-MAX ${subReps} REPS`,
              sets: subSets,
              reps: subReps,
              targetRpe: cycleInBlock === 2 ? 7.5 : 8.0,
              restSec: 150,
              loadMode: 'rpe',
              cue: 'Volume productif sans échec · Stoppe avec ~2 reps propres en réserve.'
            })
          ]
        });

        // Session B: Dips Pausés 2 s à 90° & Hypertrophie Contrôlée
        const pausePct = [0.74, 0.76, 0.785, 0.805][cycleInBlock - 1];
        const pauseReps = cycleInBlock === 2 ? 5 : 4;
        const hypSets = cycleInBlock === 2 ? 2 : 3;
        const hypReps = cycleInBlock === 2 ? 9 : 8;

        sessions.push({
          slot: 'B',
          type: 'PAUSED_TECH',
          title: 'Dips Pausés 2 s & Hypertrophie',
          physiologicalGoal: 'Supprimer le rebond en bas et renforcer la sortie du trou (pause morte 2 s à 90°) + volume maîtrisé.',
          rationale: `Cycle ${cycleInBlock}/4 : les Dips Pausés 2 s à ${Math.round(pausePct * 1000) / 10} % système (méthode Zlat / Final Rep) renforcent l’insertion pec/biceps en sécurité.`,
          exercises: [
            makeExercise({
              id: 'paused_bottom',
              name: 'Dips Pausés 2 s à 90°',
              role: 'PAUSED',
              badge: `PAUSE 2 s · ${Math.round(pausePct * 1000) / 10} %`,
              sets: 4,
              reps: pauseReps,
              targetRpe: cycleInBlock === 2 ? 7.5 : 8.0,
              restSec: 210,
              loadMode: 'systemPct',
              systemPct: pausePct,
              isPaused: true,
              cue: 'Descente 3 s → pause immobile 2 s à 90° (épaules gainées, buste fier) → accélération franche en montée.'
            }),
            makeExercise({
              id: 'hyp_main',
              name: 'Dips lestés — Hypertrophie Contrôlée',
              role: 'VOLUME',
              badge: `HYPERTROPHIE ${hypReps} REPS`,
              sets: hypSets,
              reps: hypReps,
              targetRpe: cycleInBlock === 2 ? 7.5 : 8.0,
              restSec: 150,
              loadMode: 'rpe',
              cue: 'Contrôle complet sur chaque descente · Zéro relâchement en bas de mouvement.'
            })
          ]
        });

        // Session C: Anchor Contrôlé & Endurance / Densité (+40 / +50 / EMOM / PDC)
        const useEmom = cycleInBlock === 3;
        const bwReps = [20, 22, 24, 26][cycleInBlock - 1];

        sessions.push({
          slot: 'C',
          type: 'ENDURANCE',
          title: useEmom ? 'Anchor Contrôlé & EMOM Densité' : 'Anchor Contrôlé & Endurance +40/+50',
          physiologicalGoal: 'Maintien de la coordination sur charge modérée-lourde + entretien de ton endurance de force élite.',
          rationale: 'L’Anchor rapide à RPE 7–7,5 entretient la tolérance tendineuse sans fatigue, suivi d’un travail d’endurance fluide.',
          exercises: [
            makeExercise({
              id: 'anchor',
              name: 'Dips lestés — Anchor Technique',
              role: 'ANCHOR',
              badge: 'ANCHOR 90°',
              sets: 1,
              reps: cycleInBlock === 4 ? 2 : 3,
              targetRpe: cycleInBlock === 2 ? 7.0 : 7.5,
              restSec: 210,
              loadMode: 'rpe',
              cue: 'Reps ultra-propres et rapides (~2–3 RIR) · Signal nerveux pur, 0/10 douleur.'
            }),
            useEmom
              ? makeExercise({
                  id: 'emom_density',
                  name: 'EMOM 10 min — Densité Dips',
                  role: 'EMOM',
                  badge: 'EMOM 10′ × 4',
                  sets: 1,
                  reps: 40,
                  repsLabel: '10′ × 4',
                  targetRpe: 8.0,
                  restSec: 60,
                  loadMode: 'systemPct',
                  systemPct: 0.70,
                  isEmom: true,
                  emomMinutes: 10,
                  cue: '4 reps contrôlées au début de chaque minute (40 reps totales). RPE ≤ 7 jusqu’à min 7.'
                })
              : makeExercise({
                  id: 'endur_mid',
                  name: cycleInBlock === 2 ? 'Dips lestés — Endurance +40 kg' : 'Dips lestés — Endurance +50 kg',
                  role: 'ENDURANCE',
                  badge: cycleInBlock === 2 ? 'ENDURANCE +40' : 'ENDURANCE +50',
                  sets: 3,
                  reps: cycleInBlock === 2 ? 14 : 12,
                  targetRpe: cycleInBlock === 2 ? 7.5 : 8.0,
                  restSec: 150,
                  loadMode: 'fixedAdded',
                  fixedAddedKg: cycleInBlock === 2 ? 40 : 50,
                  cue: 'Rythme fluide et régulier à 90° · Note le RPE exact, zéro rebond.'
                }),
            makeExercise({
              id: 'bw_endur',
              name: 'Dips Poids de Corps',
              role: 'BODYWEIGHT',
              badge: 'ENDURANCE PDC',
              sets: cycleInBlock === 4 ? 3 : 2,
              reps: bwReps,
              targetRpe: 8.0,
              restSec: 120,
              loadMode: 'bodyweight',
              cue: `Objectif ${bwReps} reps propres par série (2 RIR) · Garde les épaules gainées.`
            })
          ]
        });
      }
    } else {
      // Cycle 5: Deload actif & Remodelage Tendineux avant Bloc 2
      sessions.push(
        {
          slot: 'A',
          type: 'DELOAD',
          title: 'Deload — Rappel Nerveux & Tendon',
          physiologicalGoal: 'Dissiper la fatigue nerveuse et permettre le remodelage du collagène tendineux avant le Bloc 2.',
          rationale: 'Volume divisé par ~2, qualité mécanique parfaite à RPE 6,5–7 : tu arrives surcompensé au Bloc 2 Force Spécifique.',
          exercises: [
            makeExercise({
              id: 'deload_top',
              name: 'Dips lestés — Rappel Contrôlé',
              role: 'TOP_SET',
              badge: 'DELOAD NERVEUX',
              sets: 1,
              reps: 3,
              targetRpe: 7.0,
              restSec: 210,
              loadMode: 'rpe',
              cue: 'Descente 3 s propre, poussée nette et facile (3 RIR).'
            }),
            makeExercise({
              id: 'deload_back',
              name: 'Dips lestés — Volume Léger',
              role: 'VOLUME',
              badge: 'DELOAD',
              sets: 3,
              reps: 5,
              targetRpe: 6.5,
              restSec: 180,
              loadMode: 'backoffDrop',
              backoffDropPct: 0.06,
              backoffSourceId: 'deload_top',
              cue: 'Exécution chirurgicale à 90°, zéro fatigue.'
            })
          ]
        },
        {
          slot: 'B',
          type: 'DELOAD',
          title: 'Deload — Dips Pausés Fluides',
          physiologicalGoal: 'Entretien technique de la position basse sans stress articulaire.',
          rationale: 'Séance courte de fraîcheur (4 séries propres).',
          exercises: [
            makeExercise({
              id: 'deload_pause',
              name: 'Dips Pausés 2 s — Léger',
              role: 'PAUSED',
              badge: 'DELOAD PAUSE',
              sets: 2,
              reps: 4,
              targetRpe: 6.5,
              restSec: 150,
              loadMode: 'systemPct',
              systemPct: 0.72,
              isPaused: true,
              cue: 'Pause 2 s propre, vitesse maximale, très loin de l’échec.'
            }),
            makeExercise({
              id: 'deload_sub',
              name: 'Dips lestés — Fluide',
              role: 'VOLUME',
              badge: 'DELOAD',
              sets: 2,
              reps: 8,
              targetRpe: 6.5,
              restSec: 120,
              loadMode: 'rpe',
              cue: 'Congestion douce, sortie fraîche.'
            })
          ]
        },
        {
          slot: 'C',
          type: 'DELOAD',
          title: 'Deload — Endurance Légère',
          physiologicalGoal: 'Récupération active avant l’entrée dans le Bloc 2 Force Spécifique.',
          rationale: 'Dernière séance de décharge avant les charges lourdes du Bloc 2.',
          exercises: [
            makeExercise({
              id: 'deload_30',
              name: 'Dips lestés +30 kg',
              role: 'ENDURANCE',
              badge: 'DELOAD +30',
              sets: 2,
              reps: 15,
              targetRpe: 6.5,
              restSec: 120,
              loadMode: 'fixedAdded',
              fixedAddedKg: 30,
              cue: 'Très facile et fluide, zéro rebond.'
            }),
            makeExercise({
              id: 'deload_bw',
              name: 'Dips Poids de Corps',
              role: 'BODYWEIGHT',
              badge: 'DELOAD PDC',
              sets: 2,
              reps: 18,
              targetRpe: 6.0,
              restSec: 120,
              loadMode: 'bodyweight',
              cue: 'Récupération active, 0/10 douleur.'
            })
          ]
        }
      );
    }
  }

  // ==================== BLOCK 2: FORCE SPÉCIFIQUE & PUISSANCE LOURDE ====================
  if (block.id === 2) {
    if (!isDeload) {
      const topReps = cycleInBlock <= 2 ? 3 : 2;
      const topRpe = [8.0, 8.5, 8.5, 8.5][cycleInBlock - 1];
      const backSets = cycleInBlock <= 2 ? 3 : 4;
      const backReps = cycleInBlock <= 2 ? 4 : 3;

      // Session A: Force Maximale & Back-Offs Système (-5 %)
      sessions.push({
        slot: 'A',
        type: 'HEAVY',
        title: topReps === 3 ? 'Force Max — Triples Lourds' : 'Force Max — Doubles Lourds',
        physiologicalGoal: 'Surcharge neurale spécifique (85–93 % 1RM système) avec repos complets 4:00–4:30 (méthode Zlat).',
        rationale: `Cycle ${cycleInBlock}/4 du Bloc 2 : on convertit ta base musculaire en vraie force maximale lourde tout en gardant une descente contrôlée et 0/10 douleur.`,
        exercises: [
          makeExercise({
            id: 'top_heavy',
            name: topReps === 3 ? 'Dips lestés — Top Triple' : 'Dips lestés — Top Double',
            role: 'TOP_SET',
            badge: topReps === 3 ? 'TOP TRIPLE' : 'TOP DOUBLE',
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
            badge: 'BACK-OFF −5 % SYS',
            sets: backSets,
            reps: backReps,
            targetRpe: 8.0,
            restSec: 240,
            loadMode: 'backoffDrop',
            backoffDropPct: 0.05,
            backoffSourceId: 'top_heavy',
            cue: '−5 % charge système réelle du Top Set · Repos complets 4:00 pour une vitesse constante.'
          }),
          makeExercise({
            id: 'submax_heavy',
            name: 'Dips lestés — Renfort Force',
            role: 'VOLUME',
            badge: 'FORCE 6 REPS',
            sets: 2,
            reps: 6,
            targetRpe: 8.0,
            restSec: 180,
            loadMode: 'rpe',
            cue: 'Solide et maîtrisé · Garde 2 reps propres en réserve.'
          })
        ]
      });

      // Session B: Clusters Contrôlés (2+2 puis 1+1+1) & Pausés
      const isSinglesCluster = cycleInBlock >= 3;
      const clusterSets = cycleInBlock === 1 ? 3 : 4;
      const clusterPct = [0.835, 0.85, 0.87, 0.885][cycleInBlock - 1];

      sessions.push({
        slot: 'B',
        type: 'POWER_VOLUME',
        title: isSinglesCluster ? 'Clusters Lourds (1+1+1) & Pausés' : 'Clusters Explosifs (2+2) & Pausés',
        physiologicalGoal: 'Puissance maximale en sortie de 90° sans dégradation technique (20 s de pause intra-série).',
        rationale: `Cycle ${cycleInBlock}/4 : les clusters à ${Math.round(clusterPct * 1000) / 10} % système offrent le meilleur ratio stimulus neural / préservation articulaire.`,
        exercises: [
          makeExercise({
            id: 'clusters_heavy',
            name: isSinglesCluster ? 'Dips Clusters Lourds (1+1+1)' : 'Dips Clusters Contrôlés (2+2)',
            role: 'CLUSTER',
            badge: `CLUSTERS ${Math.round(clusterPct * 1000) / 10} %`,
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
            name: 'Dips Pausés 1 s — Consolidation',
            role: 'PAUSED',
            badge: 'PAUSE 1 s · 6 REPS',
            sets: 3,
            reps: 6,
            targetRpe: 8.0,
            restSec: 180,
            loadMode: 'rpe',
            isPaused: true,
            cue: 'Pause courte 1 s à 90° strict pour garder la propreté technique et la force bas-de-course.'
          })
        ]
      });

      // Session C: Anchor Neural & Maintien Actif Endurance (+50 / +30 / PDC)
      sessions.push({
        slot: 'C',
        type: 'ENDURANCE',
        title: 'Anchor Neural & Maintien +50 / +30',
        physiologicalGoal: 'Entretenir le recrutement lourd (Anchor) + préserver ton endurance de force élite sans surcharge.',
        rationale: '7 séries ciblées à RPE 7,5–8 : dose minimale efficace pour garder tes +50/+30 kg affûtés pendant le bloc force.',
        exercises: [
          makeExercise({
            id: 'anchor',
            name: 'Dips lestés — Anchor Neural',
            role: 'ANCHOR',
            badge: 'ANCHOR NEURAL',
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
            badge: 'MAINTIEN +50',
            sets: 3,
            reps: cycleInBlock <= 2 ? 12 : 13,
            targetRpe: 8.0,
            restSec: 150,
            loadMode: 'fixedAdded',
            fixedAddedKg: 50,
            cue: 'Cadence régulière et propre à +50 kg, contrôle en bas.'
          }),
          makeExercise({
            id: 'maint_30',
            name: 'Dips lestés — Bloc +30 kg',
            role: 'ENDURANCE',
            badge: 'MAINTIEN +30',
            sets: 2,
            reps: cycleInBlock <= 2 ? 19 : 20,
            targetRpe: 8.0,
            restSec: 120,
            loadMode: 'fixedAdded',
            fixedAddedKg: 30,
            cue: 'Fluide et rapide, arrêt propre à ~2 RIR.'
          })
        ]
      });
    } else {
      // Cycle 10: Deload actif avant Peaking 1RM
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
              sets: 1,
              reps: 1,
              targetRpe: 7.0,
              restSec: 240,
              loadMode: 'rpe',
              cue: '1 rep propre et rapide (~3 RIR), zéro douleur.'
            }),
            makeExercise({
              id: 'deload_b2',
              name: 'Dips lestés — Doubles Fluides',
              role: 'VOLUME',
              badge: 'DELOAD',
              sets: 3,
              reps: 2,
              targetRpe: 6.5,
              restSec: 180,
              loadMode: 'backoffDrop',
              backoffDropPct: 0.10,
              backoffSourceId: 'deload_top2',
              cue: 'Contrôlé en descente, explosif en montée.'
            })
          ]
        },
        {
          slot: 'B',
          type: 'DELOAD',
          title: 'Deload — Vitesse & Contrôle',
          physiologicalGoal: 'Conserver la vitesse concentrique sans volume fatigant.',
          rationale: '3 séries propres à 78 % système.',
          exercises: [
            makeExercise({
              id: 'deload_v2',
              name: 'Dips Vitesse 90°',
              role: 'SPEED',
              badge: 'VITESSE 78 %',
              sets: 3,
              reps: 2,
              targetRpe: 6.0,
              restSec: 150,
              loadMode: 'systemPct',
              systemPct: 0.78,
              cue: 'Poussée maximale dès 90°, arrêt très loin de l’échec.'
            })
          ]
        },
        {
          slot: 'C',
          type: 'DELOAD',
          title: 'Deload — Rappel Sous-Max',
          physiologicalGoal: 'Récupération active avant les singles lourds du Bloc 3.',
          rationale: 'Volume très léger (4 séries).',
          exercises: [
            makeExercise({
              id: 'deload_c2',
              name: 'Dips lestés +30 kg',
              role: 'ENDURANCE',
              badge: 'DELOAD',
              sets: 2,
              reps: 14,
              targetRpe: 6.5,
              restSec: 120,
              loadMode: 'fixedAdded',
              fixedAddedKg: 30,
              cue: 'Fluide et relâché.'
            }),
            makeExercise({
              id: 'deload_bw2',
              name: 'Dips Poids de Corps',
              role: 'BODYWEIGHT',
              badge: 'DELOAD PDC',
              sets: 2,
              reps: 18,
              targetRpe: 6.0,
              restSec: 120,
              loadMode: 'bodyweight',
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
      // Slightly more conservative than pull-ups (8.0 -> 8.5 -> 9.0) to protect anterior shoulder
      const peakRpe = [8.0, 8.5, 9.0][cycleInBlock - 1];
      const backSets = cycleInBlock === 3 ? 2 : 3;

      sessions.push(
        {
          slot: 'A',
          type: 'PEAK_HEAVY',
          title: `Peaking 1RM — Single @ RPE ${peakRpe.toString().replace('.', ',')}`,
          physiologicalGoal: 'Montée spécifique vers un nouveau 1RM strict 90° avec volume décroissant et repos complets 5:00.',
          rationale: `Cycle ${cycleInBlock}/3 de Peaking : on s’approche méthodiquement de +100 kg sans jamais forcer un grind sale qui exposerait l’épaule.`,
          exercises: [
            makeExercise({
              id: 'peak_single',
              name: 'Dips lestés — Peak Single 90°',
              role: 'TOP_SET',
              badge: `SINGLE RPE ${peakRpe.toString().replace('.', ',')}`,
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
              badge: 'BACK-OFF −5 % SYS',
              sets: backSets,
              reps: 2,
              targetRpe: 8.0,
              restSec: 270,
              loadMode: 'backoffDrop',
              backoffDropPct: 0.05,
              backoffSourceId: 'peak_single',
              cue: 'Doubles lourds propres à −5 % charge système du single.'
            }),
            ...(cycleInBlock <= 2
              ? [
                  makeExercise({
                    id: 'peak_anchor_sub',
                    name: 'Dips lestés — Rappel Contrôlé',
                    role: 'VOLUME',
                    badge: 'RAPPEL 5 REPS',
                    sets: 1,
                    reps: 5,
                    targetRpe: 7.5,
                    restSec: 180,
                    loadMode: 'rpe',
                    cue: '1 seule série propre de maintien.'
                  })
                ]
              : [])
          ]
        },
        {
          slot: 'B',
          type: 'SPEED',
          title: 'Vitesse Lourde & Explosivité 90°',
          physiologicalGoal: 'Maximiser la vitesse de développement de force (RFD) en sortie de 90° sans fatigue tendineuse.',
          rationale: 'Le peaking repose sur l’intensité + la vitesse tout en coupant le volume fatigant.',
          exercises: [
            makeExercise({
              id: 'peak_speed',
              name: 'Dips Explosifs — Sortie 90°',
              role: 'SPEED',
              badge: 'VITESSE 81 %',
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
              badge: 'PROPRE',
              sets: 2,
              reps: 4,
              targetRpe: 7.0,
              restSec: 150,
              loadMode: 'rpe',
              isPaused: true,
              cue: 'Fluide, 3 reps en réserve, 90° chirurgical.'
            })
          ]
        },
        {
          slot: 'C',
          type: 'MAINTENANCE',
          title: 'Maintien Sous-Max Sans Fatigue',
          physiologicalGoal: 'Garder le tonus pecs/triceps sur +40/+30 kg sans interférer avec l’affûtage nerveux.',
          rationale: 'Volume court à RPE 7 plafonné : tu arrives frais sur le single de la Séance A suivante.',
          exercises: [
            makeExercise({
              id: 'peak_m40',
              name: 'Dips lestés +40 kg',
              role: 'ENDURANCE',
              badge: 'MAINTIEN LÉGER',
              sets: 2,
              reps: 10,
              targetRpe: 7.0,
              restSec: 150,
              loadMode: 'fixedAdded',
              fixedAddedKg: 40,
              cue: 'Rapide et facile, jamais proche de l’échec.'
            }),
            makeExercise({
              id: 'peak_m30',
              name: 'Dips lestés +30 kg',
              role: 'ENDURANCE',
              badge: 'MAINTIEN LÉGER',
              sets: 2,
              reps: 14,
              targetRpe: 7.0,
              restSec: 120,
              loadMode: 'fixedAdded',
              fixedAddedKg: 30,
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
              badge: 'AFFÛTAGE',
              sets: 2,
              reps: 2,
              targetRpe: 6.0,
              restSec: 180,
              loadMode: 'systemPct',
              systemPct: 0.78,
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

  // ==================== BLOCK 4: ENDURANCE DE FORCE & RECORDS (+60 / +50 / +30 / PDC) ====================
  if (block.id === 4) {
    if (cycleInBlock <= 3) {
      const sub60Reps = [9, 10, 11][cycleInBlock - 1];
      const sub50Reps = [14, 15, 16][cycleInBlock - 1];
      const end30Reps = [20, 22, 24][cycleInBlock - 1];
      const endBwReps = [30, 33, 36][cycleInBlock - 1];

      sessions.push(
        {
          slot: 'A',
          type: 'ENDURANCE_HEAVY',
          title: 'Anchor 1RM & Force-Endurance +60/+50',
          physiologicalGoal: 'Verrouiller le nouveau 1RM (Anchor 1×1) puis pousser la capacité de reps à +60 et +50 kg.',
          rationale: `Cycle ${cycleInBlock}/3 du Bloc 4 : grâce à ton nouveau 1RM, +60 et +50 kg représentent un % plus faible — on convertit cette réserve en répétitions.`,
          exercises: [
            makeExercise({
              id: 'b4_anchor',
              name: 'Dips lestés — Anchor 1RM',
              role: 'ANCHOR',
              badge: 'ANCHOR 1RM',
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
              sets: 3,
              reps: sub60Reps,
              targetRpe: 8.5,
              restSec: 180,
              loadMode: 'fixedAdded',
              fixedAddedKg: 60,
              cue: `Vise ${sub60Reps} reps propres à +60 kg · Descente maîtrisée sur chaque rep.`
            }),
            makeExercise({
              id: 'b4_50',
              name: 'Dips lestés — Séries +50 kg',
              role: 'ENDURANCE',
              badge: 'OBJECTIF +50',
              sets: 3,
              reps: sub50Reps,
              targetRpe: 8.5,
              restSec: 150,
              loadMode: 'fixedAdded',
              fixedAddedKg: 50,
              cue: `Construis la marge pour pulvériser tes 18 reps à +50 kg !`
            })
          ]
        },
        {
          slot: 'B',
          type: 'DENSITY',
          title: 'Haute Densité — EMOM & Repos 1 min',
          physiologicalGoal: 'Tolérance métabolique et récupération intra-séance (EMOM + repos courts 60 s).',
          rationale: 'Combinaison d’un EMOM structuré et de séries à 1 min de repos pour élever ton plafond sur +50/+30 kg.',
          exercises: [
            makeExercise({
              id: 'b4_emom',
              name: cycleInBlock === 2 ? 'EMOM 10 min × 6 @ +30 kg' : 'EMOM 12 min × 4 @ +40 kg',
              role: 'EMOM',
              badge: cycleInBlock === 2 ? 'EMOM 10′×6' : 'EMOM 12′×4',
              sets: 1,
              reps: cycleInBlock === 2 ? 60 : 48,
              repsLabel: cycleInBlock === 2 ? '10′ × 6' : '12′ × 4',
              targetRpe: 8.5,
              restSec: 60,
              loadMode: 'fixedAdded',
              fixedAddedKg: cycleInBlock === 2 ? 30 : 40,
              isEmom: true,
              emomMinutes: cycleInBlock === 2 ? 10 : 12,
              cue: 'Départ pile à chaque minute · Cadence propre à 90° sans chuter en bas.'
            }),
            makeExercise({
              id: 'b4_short_rest',
              name: 'Dips Repos Courts (1:00) @ +30 kg',
              role: 'ENDURANCE',
              badge: 'REPOS 1:00',
              sets: 4,
              reps: 10,
              targetRpe: 8.5,
              restSec: 60,
              loadMode: 'fixedAdded',
              fixedAddedKg: 30,
              cue: 'Chrono strict 1:00 entre séries · Enregistre les reps réellement tenues.'
            })
          ]
        },
        {
          slot: 'C',
          type: 'ENDURANCE',
          title: 'Séries Longues +30 kg & PDC',
          physiologicalGoal: 'Spécificité maximale en séries longues pour préparer la semaine Records.',
          rationale: 'Volume ciblé sur +30 kg (objectif > 30 reps) et PDC.',
          exercises: [
            makeExercise({
              id: 'b4_30_long',
              name: 'Dips lestés — Longues +30 kg',
              role: 'ENDURANCE',
              badge: 'OBJECTIF +30',
              sets: 3,
              reps: end30Reps,
              targetRpe: 8.5,
              restSec: 150,
              loadMode: 'fixedAdded',
              fixedAddedKg: 30,
              cue: `Vise ${end30Reps} reps propres à +30 kg · Gestion respiratoire active.`
            }),
            makeExercise({
              id: 'b4_bw_long',
              name: 'Dips Poids de Corps — Longues',
              role: 'BODYWEIGHT',
              badge: 'OBJECTIF PDC',
              sets: 3,
              reps: endBwReps,
              targetRpe: 8.5,
              restSec: 150,
              loadMode: 'bodyweight',
              cue: `Vise ${endBwReps} reps strictes par série.`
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
 * Resolve concrete target loads, tendon-cap protection, tempo cues, and sets for a session.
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

  const resolvedExercises = session.exercises.map((ex) => {
    const priorWorkingSets = cumulativePriorSets;

    // Apply autoregulation/pain volume reduction gracefully (keep at least 1 set; don't touch single top sets/tests/EMOMs)
    let effectiveSets = ex.sets;
    if (volumeScale < 1 && ex.sets >= 2 && !ex.isTest && !ex.isEmom && ex.role !== 'TOP_SET' && ex.role !== 'ANCHOR') {
      effectiveSets = Math.max(1, Math.round(ex.sets * volumeScale));
    }

    // Apply RPE cap adjustment if protective/fatigue modifier is active (never alter test RPE unless pain red)
    const rawRpe = ex.isTest && maxRpeHardCap >= 9.5
      ? ex.targetRpe
      : Math.min(maxRpeHardCap, Math.max(6.0, Math.min(9.5, Math.round((ex.targetRpe + rpeCapDelta) * 2) / 2)));
    const effectiveRpe = rawRpe;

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

    if (ex.loadMode === 'bodyweight') {
      suggestedAddedKg = 0;
      suggestedSystemKg = bw;
      percent1rmSystem = Math.round((bw / e1rm) * 1000) / 10;
      loadExplanation = 'Poids de corps';
    } else if (ex.loadMode === 'fixedAdded') {
      const candidateAdded = roundToIncrement(ex.fixedAddedKg, inc, false);
      const candidateSys = bw + candidateAdded;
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
    } else if (ex.loadMode === 'backoffDrop') {
      effectiveBackoffDropPct = Math.max(
        0.02,
        Math.min(0.12, Math.round((ex.backoffDropPct + (calibration.backoffDropOffset || 0)) * 1000) / 1000)
      );
      const dropLabel = Math.round(effectiveBackoffDropPct * 1000) / 10;
      const sourceLogs = loggedExercises[ex.backoffSourceId] || [];
      const lastSource = sourceLogs.length > 0 ? sourceLogs[sourceLogs.length - 1] : null;
      if (lastSource) {
        const topSys = bw + Math.max(0, lastSource.addedKg);
        const dropSys = topSys * (1 - effectiveBackoffDropPct);
        suggestedAddedKg = roundToIncrement(dropSys - bw, inc, false);
        suggestedSystemKg = Math.round((bw + suggestedAddedKg) * 10) / 10;
        percent1rmSystem = Math.round((suggestedSystemKg / e1rm) * 1000) / 10;
        loadExplanation = `Auto-calculé : −${String(dropLabel).replace('.', ',')} % du Top Set (${formatAddedKg(lastSource.addedKg)})`;
      } else {
        const srcEx = session.exercises.find((e) => e.id === ex.backoffSourceId);
        let estTopSys = e1rm * 0.88;
        if (srcEx) {
          const estTop = predictAddedLoadKg({
            reps: srcEx.reps,
            targetRpe: srcEx.targetRpe,
            e1rmSystemKg: e1rm,
            bodyweightKg: bw,
            incrementKg: inc,
            enduranceBias: bias
          });
          const cappedTopAdded =
            shieldActive && activeCapKg !== null ? Math.min(estTop.addedKg, activeCapKg) : estTop.addedKg;
          estTopSys = bw + cappedTopAdded;
        }
        const dropSys = estTopSys * (1 - effectiveBackoffDropPct);
        suggestedAddedKg = roundToIncrement(dropSys - bw, inc, false);
        suggestedSystemKg = Math.round((bw + suggestedAddedKg) * 10) / 10;
        percent1rmSystem = Math.round((suggestedSystemKg / e1rm) * 1000) / 10;
        loadExplanation = `Estimé −${String(dropLabel).replace('.', ',')} % sys (s’ajustera après le Top Set)`;
      }
    } else {
      // Default: 'rpe' mode from individual curve + acute intra-session fatigue decay when placed after >= 2 working sets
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

        const nominalMult = computeIntraSessionFatigueMultiplier(priorWorkingSets, DEFAULT_CALIBRATION.fatiguePerPriorSet);
        const nominalAddedKg = roundToIncrement(pred.systemKg * nominalMult - bw, inc, false);

        if (!useNominal && Math.abs(suggestedAddedKg - nominalAddedKg) >= 0.5) {
          loadExplanation = `Affiné fatigue (−${String(fatigueDiscountPct).replace('.', ',')} % après ${priorWorkingSets} sér.) · Base nominale : ${formatAddedKg(nominalAddedKg)} · Frais : ${formatAddedKg(freshAddedKg)}`;
        } else {
          loadExplanation = `Fatigue cumulée (−${String(fatigueDiscountPct).replace('.', ',')} % après ${priorWorkingSets} sér.) · estimé ${formatAddedKg(suggestedAddedKg)} (frais : ${formatAddedKg(freshAddedKg)})`;
        }
      } else {
        suggestedAddedKg = pred.addedKg;
        suggestedSystemKg = pred.systemKg;
        percent1rmSystem = pred.percent1rmSystem;
        loadExplanation = `Courbe perso (${pred.systemKg} kg tot. · ${pred.percent1rmSystem} %)`;
      }
    }

    // ==================== APPLY PROGRESSIVE TENDON LOAD CEILING ====================
    if (shieldActive && activeCapKg !== null && ex.loadMode !== 'bodyweight' && suggestedAddedKg > activeCapKg) {
      isTendonCapped = true;
      uncappedAddedKg = suggestedAddedKg;
      suggestedAddedKg = activeCapKg;
      suggestedSystemKg = Math.round((bw + suggestedAddedKg) * 10) / 10;
      percent1rmSystem = Math.round((suggestedSystemKg / e1rm) * 1000) / 10;
      loadExplanation = `🛡 Plafond tendineux ${formatAddedKg(suggestedAddedKg)} (courbe ${formatAddedKg(uncappedAddedKg)}) · Tempo 3-1-1 à 90°`;
      if (!ex.isPaused) {
        effectiveCue = `Plafonné pour protéger l’insertion pec/biceps : descente lente 3 s + pause 1 s à 90° strict (zéro rebond). ${ex.cue}`;
      }
    }

    // Add protective tempo cue if active pain modifier is in effect
    if (!useNominal && activeModifier && String(activeModifier.type || '').startsWith('PAIN_')) {
      effectiveCue = `🛡 Mode protection tendineuse actif : descente 3 s, arrêt strict 90° sans sur-étirement, zéro rebond. ${ex.cue}`;
    }

    // Dynamic rep target hint for endurance/bodyweight tests AND personalized BW working sets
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
      if (predictedBwReps < ex.reps - 2) {
        dynamicRepTarget = Math.max(6, predictedBwReps);
      }
    }

    const setsContribution = ex.isEmom ? 3 : effectiveSets;
    cumulativePriorSets += setsContribution;

    return {
      ...ex,
      cue: effectiveCue,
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
  });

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
