/**
 * ELITE DIPS COACH — First-Launch Onboarding View (Kinetic Glass Ambre Dips)
 *
 * Designed for 15-second setup on iPhone:
 *  - Enter exact bodyweight (base for Total System Load calculations)
 *  - Mode 1 (Recommended): Pre-calibrated profile (+65x6 · +60x8 · +50x18 · +30x25-30) with +50 kg Tendon Shield
 *  - Mode 2: Enter custom known records
 *  - Mode 3: Guided Calibration Session ("Séance 0")
 *  - Direct JSON restore or Skip for returning athletes
 */

import { store } from '../store.js';
import { timer } from '../timer.js';

const draft = {
  mode: 'preset', // 'preset' | 'known' | 'test'
  bw: '80',
  inc: '1.25',
  target: '100',
  tendonShield: true,
  tendonCap: '50',
  bestLoad: '65',
  bestReps: '6',
  bwReps: ''
};

function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function renderOnboardingView(container, { showToast, switchTab }) {
  container.innerHTML = `
    <div class="ob-shell">
      <div class="kg-top-bar">
        <span class="kg-context-pill">
          <span class="kg-context-dot"></span>
          ELITE DIPS COACH
        </span>
        <div style="display:flex;gap:6px;">
          <button class="bw-chip" id="ob-import-btn" type="button">Importer JSON</button>
          <button class="bw-chip" id="ob-skip-btn" type="button">Passer →</button>
        </div>
      </div>
      <input type="file" id="ob-file-import" accept="application/json" class="hidden" />

      <header class="ob-header">
        <h1 class="ob-title">Calibre ton coach Dips.</h1>
        <p class="ob-subtitle">Renseigne ton poids de corps : tes 54 séances et ton Bouclier Tendineux s’ajustent au kilo près.</p>
      </header>

      <!-- Basic Athlete Profile & Tendon Shield Card -->
      <section class="ios-group" style="margin-bottom:14px;">
        <div class="setting-row">
          <div>
            <div class="setting-lbl">Ton poids de corps (kg)</div>
            <div class="setting-sub">Base de calcul Charge Système (PDC + Lest)</div>
          </div>
          <input class="setting-input num" id="ob-bw" type="number" inputmode="decimal" step="0.5" min="45" max="150" value="${esc(draft.bw)}" />
        </div>

        <div class="setting-row">
          <div>
            <div class="setting-lbl">Objectif 1RM lesté (kg)</div>
            <div class="setting-sub">Cap affiché sur tes graphiques (min. +100 kg)</div>
          </div>
          <input class="setting-input num" id="ob-target" type="number" inputmode="decimal" step="1.25" min="20" max="180" value="${esc(draft.target)}" />
        </div>

        <div class="setting-row">
          <div>
            <div class="setting-lbl">Plafond tendineux de départ (kg)</div>
            <div class="setting-sub">Sécurise l’insertion pec/biceps · débloque à 0/10</div>
          </div>
          <input class="setting-input num" id="ob-cap" type="number" inputmode="decimal" step="1.25" min="20" max="140" value="${esc(draft.tendonCap)}" />
        </div>

        <div class="setting-row">
          <div>
            <div class="setting-lbl">Disques minimums (kg)</div>
            <div class="setting-sub">Arrondi strict des charges prescrites</div>
          </div>
          <input class="setting-input num" id="ob-inc" type="number" inputmode="decimal" step="0.25" min="0.25" max="5" value="${esc(draft.inc)}" />
        </div>
      </section>

      <div class="section-title">Mode de calibrage</div>
      <div class="ob-choices">
        <button class="ob-choice-card ${draft.mode === 'preset' ? 'selected' : ''}" id="ob-mode-preset" type="button">
          <div>
            <div class="ob-choice-title">Profil pré-calibré · Départ sécurisé</div>
            <div class="ob-choice-sub">Calé sur tes repères (3×6 @ +65 · 2×8 @ +60 · 18 reps @ +50 · +30×25–30) avec départ progressif à <strong>+${esc(draft.tendonCap)} kg</strong>.</div>
          </div>
          <span class="ob-choice-dot"></span>
        </button>

        <button class="ob-choice-card ${draft.mode === 'known' ? 'selected' : ''}" id="ob-mode-known" type="button">
          <div>
            <div class="ob-choice-title">Saisir d’autres records manuellement</div>
            <div class="ob-choice-sub">Entre un meilleur lest (1RM ou 3–8RM) + max PDC optionnel → départ immédiat Bloc 1.</div>
          </div>
          <span class="ob-choice-dot"></span>
        </button>

        <button class="ob-choice-card ${draft.mode === 'test' ? 'selected' : ''}" id="ob-mode-test" type="button">
          <div>
            <div class="ob-choice-title">Séance 0 · Calibration guidée</div>
            <div class="ob-choice-sub">3 paliers contrôlés à 90° sans aller à l’échec pour bâtir ta courbe en 15 min.</div>
          </div>
          <span class="ob-choice-dot"></span>
        </button>
      </div>

      ${
        draft.mode === 'preset'
          ? `
        <section class="card" style="margin-top:12px;">
          <div style="font-size:12px;font-weight:800;color:var(--emerald);margin-bottom:6px;">🛡 Bouclier Tendineux actif · Départ Bloc 1</div>
          <p style="margin:0 0 12px;font-size:12.5px;color:var(--text-2);line-height:1.45;">
            Ta courbe musculaire s’ancre sur ton poids exact, mais les premières séances restent plafonnées à <strong>+${esc(draft.tendonCap)} kg</strong> sur <strong>5 séries contrôlées</strong> (descente 3 s, pause 90°). Chaque séance validée à <strong>0/10 douleur</strong> débloque automatiquement la suite (+2,5 kg) vers +${esc(draft.target)} kg.
          </p>
          <button class="btn-primary" id="ob-submit-preset" type="button">
            Lancer mon programme Dips →
          </button>
        </section>
      `
          : draft.mode === 'known'
            ? `
        <section class="card" style="margin-top:12px;">
          <div style="font-size:12px;font-weight:750;color:var(--accent);margin-bottom:8px;">Saisie rapide (1 ou 2 points)</div>

          <div class="setting-row" style="padding:10px 0;">
            <div>
              <div class="setting-lbl">Meilleure perf lourde</div>
              <div class="setting-sub">Ex. +65 kg × 6 ou +80 kg × 2</div>
            </div>
            <div class="ob-pair-inputs">
              <input class="setting-input num" id="ob-best-load" style="width:66px;" type="number" inputmode="decimal" step="1.25" min="0" max="160" value="${esc(draft.bestLoad)}" aria-label="Lest en kg" />
              <span class="ob-times">×</span>
              <input class="setting-input num" id="ob-best-reps" style="width:52px;" type="number" inputmode="numeric" step="1" min="1" max="20" value="${esc(draft.bestReps)}" aria-label="Répétitions" />
            </div>
          </div>

          <div class="setting-row" style="padding:10px 0 4px;">
            <div>
              <div class="setting-lbl">Max dips stricts PDC</div>
              <div class="setting-sub">Optionnel · affine ta pente d’endurance</div>
            </div>
            <input class="setting-input num" id="ob-bw-reps" type="number" inputmode="numeric" step="1" min="6" max="80" placeholder="Opt." value="${esc(draft.bwReps)}" />
          </div>

          <button class="btn-primary" id="ob-submit-known" type="button" style="margin-top:14px;">
            Générer mon programme →
          </button>
        </section>
      `
            : `
        <section class="card" style="margin-top:12px;">
          <div style="font-size:12px;font-weight:750;color:var(--emerald);margin-bottom:6px;">Séance 0 · Calibration douce (~15 min)</div>
          <p style="margin:0 0 12px;font-size:13px;color:var(--text-2);line-height:1.45;">
            3 paliers contrôlés à 90° strict (0/10 douleur impératif, jamais à l’échec sale) :
          </p>
          <div class="ob-test-steps">
            <div class="ob-test-step"><span>1</span><strong>Force contrôlée</strong> · 3–5 reps propres @ RPE 8,5</div>
            <div class="ob-test-step"><span>2</span><strong>Sous-max auto</strong> · charge calculée sur ton Test 1</div>
            <div class="ob-test-step"><span>3</span><strong>Endurance PDC</strong> · 1 série stricte poids du corps</div>
          </div>
          <button class="btn-primary emerald" id="ob-submit-test" type="button" style="margin-top:14px;">
            Lancer la séance test →
          </button>
        </section>
      `
      }
    </div>
  `;

  const syncBase = () => {
    draft.bw = container.querySelector('#ob-bw')?.value ?? draft.bw;
    draft.inc = container.querySelector('#ob-inc')?.value ?? draft.inc;
    draft.target = container.querySelector('#ob-target')?.value ?? draft.target;
    draft.tendonCap = container.querySelector('#ob-cap')?.value ?? draft.tendonCap;
    const bl = container.querySelector('#ob-best-load');
    const br = container.querySelector('#ob-best-reps');
    const bwr = container.querySelector('#ob-bw-reps');
    if (bl) draft.bestLoad = bl.value;
    if (br) draft.bestReps = br.value;
    if (bwr) draft.bwReps = bwr.value;
  };

  container.querySelector('#ob-mode-preset')?.addEventListener('click', () => {
    syncBase();
    draft.mode = 'preset';
    renderOnboardingView(container, { showToast, switchTab });
  });

  container.querySelector('#ob-mode-known')?.addEventListener('click', () => {
    syncBase();
    draft.mode = 'known';
    renderOnboardingView(container, { showToast, switchTab });
  });

  container.querySelector('#ob-mode-test')?.addEventListener('click', () => {
    syncBase();
    draft.mode = 'test';
    renderOnboardingView(container, { showToast, switchTab });
  });

  const fileInput = container.querySelector('#ob-file-import');
  container.querySelector('#ob-import-btn')?.addEventListener('click', () => fileInput.click());
  fileInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      timer.stop();
      store.importJson(text);
      switchTab('today');
      showToast('Sauvegarde restaurée — bon retour !');
    } catch (err) {
      showToast(`Erreur d’import : ${err.message}`);
    }
  });

  container.querySelector('#ob-skip-btn')?.addEventListener('click', () => {
    store.skipOnboarding();
    switchTab('today');
    showToast('Profil par défaut chargé · modifiable dans Réglages.');
  });

  // 1-tap Preset Dips Profile
  container.querySelector('#ob-submit-preset')?.addEventListener('click', () => {
    syncBase();
    const bw = parseFloat(String(draft.bw).replace(',', '.'));
    const inc = parseFloat(String(draft.inc).replace(',', '.')) || 1.25;
    const target = parseFloat(String(draft.target).replace(',', '.')) || 100;
    const cap = parseFloat(String(draft.tendonCap).replace(',', '.')) || 50;

    if (Number.isNaN(bw) || bw < 45 || bw > 150) {
      showToast('Entre un poids de corps valide (45 à 150 kg).');
      return;
    }

    timer.stop();
    store.initializePresetDipsProfile({
      bodyweightKg: bw,
      targetAdded1rmKg: target,
      incrementKg: inc,
      tendonShieldEnabled: true,
      tendonCapAddedKg: cap
    });
    switchTab('today');
    showToast(`Coach calibré (${bw} kg PDC · Plafond +${cap} kg) — Séance 1 prête !`);
  });

  // Custom known records
  container.querySelector('#ob-submit-known')?.addEventListener('click', () => {
    syncBase();
    const bw = parseFloat(String(draft.bw).replace(',', '.'));
    const inc = parseFloat(String(draft.inc).replace(',', '.')) || 1.25;
    const target = parseFloat(String(draft.target).replace(',', '.'));
    const cap = parseFloat(String(draft.tendonCap).replace(',', '.')) || 50;
    const bestLoad = parseFloat(String(draft.bestLoad).replace(',', '.'));
    const bestReps = parseInt(draft.bestReps, 10) || 1;
    const bwReps = parseInt(draft.bwReps, 10);

    if (Number.isNaN(bw) || bw < 45 || bw > 150) {
      showToast('Entre un poids de corps valide (45 à 150 kg).');
      return;
    }
    if (Number.isNaN(bestLoad) || bestLoad < 0) {
      showToast('Entre une charge lestée valide.');
      return;
    }

    timer.stop();
    store.initializeCustomProfile({
      bodyweightKg: bw,
      current1rmAddedKg: bestLoad,
      bestSetReps: bestReps,
      bwMaxReps: Number.isNaN(bwReps) || bwReps < 6 ? null : bwReps,
      targetAdded1rmKg: Number.isNaN(target) ? 100 : target,
      incrementKg: inc,
      tendonShieldEnabled: true,
      tendonCapAddedKg: cap
    });
    switchTab('today');
    showToast('Programme dips calibré sur mesure — Séance 1 prête !');
  });

  // Guided Calibration Session 0
  container.querySelector('#ob-submit-test')?.addEventListener('click', () => {
    syncBase();
    const bw = parseFloat(String(draft.bw).replace(',', '.'));
    const inc = parseFloat(String(draft.inc).replace(',', '.')) || 1.25;
    const target = parseFloat(String(draft.target).replace(',', '.'));
    const cap = parseFloat(String(draft.tendonCap).replace(',', '.')) || 50;

    if (Number.isNaN(bw) || bw < 45 || bw > 150) {
      showToast('Entre un poids de corps valide (45 à 150 kg).');
      return;
    }

    timer.stop();
    store.startCalibrationSession({
      bodyweightKg: bw,
      targetAdded1rmKg: Number.isNaN(target) ? 100 : target,
      incrementKg: inc,
      tendonShieldEnabled: true,
      tendonCapAddedKg: cap
    });
    switchTab('today');
    showToast('Séance 0 · Calibration douce lancée !');
  });
}
