/**
 * ELITE DIPS COACH — Progression, Tendon Shield Progress & 5 Core SVG KPIs View
 */

import { store } from '../store.js';
import { formatAddedKg, formatKg, predictRepsForLoad, isTendonShieldConstraining } from '../engine/curve.js';
import {
  renderE1rmChart,
  renderLoadRepCurveChart,
  renderLoadAtRpe8Chart,
  renderDeltaRpeFatigueChart,
  renderTonnageChart
} from '../charts.js';

function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function renderProgressView(container) {
  const state = store.getState();
  const { profile, history, records } = state;

  const bw = profile.bodyweightKg;
  const e1rmSys = profile.workingE1rmSystemKg;
  const e1rmAdded = Math.round((e1rmSys - bw) * 10) / 10;
  const relStrength = (e1rmSys / bw).toFixed(2).replace('.', ',');
  const targetAdded = profile.targetAdded1rmKg || 100;
  const targetSys = bw + targetAdded;
  const targetRel = (targetSys / bw).toFixed(2).replace('.', ',');

  const shield = profile.tendonShield || { enabled: true, capAddedKg: 50, painFreeStreak: 0, peakPainFreeAddedKg: 50 };
  const shieldConstraining = isTendonShieldConstraining(profile);

  const baseStart = targetAdded >= 95 ? 70 : Math.max(0, Math.floor((targetAdded - 30) / 5) * 5);
  const progressTowardTarget = Math.max(0, Math.min(100, Math.round(((e1rmAdded - baseStart) / Math.max(1, targetAdded - baseStart)) * 100)));
  const tick1 = baseStart;
  const tick2 = Math.round(baseStart + (targetAdded - baseStart) / 3);
  const tick3 = Math.round(baseStart + ((targetAdded - baseStart) * 2) / 3);

  const capProgressPct = Math.max(
    6,
    Math.min(100, Math.round(((shield.capAddedKg - 45) / Math.max(1, targetAdded - 45)) * 100))
  );

  // Secondary rep objectives (+60, +50, +30, PDC)
  const keyLoads = [
    { load: 60, label: '+60 kg', refReps: 8 },
    { load: 50, label: '+50 kg', refReps: 18 },
    { load: 30, label: '+30 kg', refReps: 30 },
    { load: 0,  label: 'PDC (0 kg)', refReps: 48 }
  ].map((item) => {
    const rec = records.find((r) => Math.abs(r.addedKg - item.load) < 0.01);
    const estNow = predictRepsForLoad({
      addedKg: item.load,
      targetRpe: 10,
      e1rmSystemKg: e1rmSys,
      bodyweightKg: bw,
      enduranceBias: profile.enduranceBias || 0
    });
    return {
      ...item,
      bestReps: rec ? rec.reps : item.refReps,
      status: rec ? rec.status : 'historical',
      estNow
    };
  });

  container.innerHTML = `
    <header class="kg-hero" style="padding:6px 4px 16px;">
      <div class="meta-kicker" style="justify-content:center;margin-bottom:4px;">Objectif Principal · ${esc(formatKg(bw))} PDC</div>
      <div class="kg-hero-weight num" style="font-size:38px;">
        ${esc(formatAddedKg(e1rmAdded).replace(' kg', ''))} <span style="font-size:20px;color:var(--text-3);font-weight:700;">/ +${targetAdded} kg</span>
      </div>
      <div class="kg-hero-sub num">Force relative <strong>${relStrength}× PDC</strong> · Cap ${targetRel}× PDC</div>
    </header>

    <!-- Tendon Shield Progression Card -->
    ${
      shield.enabled
        ? `
      <section class="card" style="border-color:var(--emerald-border);">
        <div class="chart-card-head">
          <span class="chart-card-title" style="color:var(--emerald);">🛡 Plafond Tendineux (Pec / Biceps)</span>
          <span class="chart-card-sub num" style="color:var(--emerald);font-weight:800;">
            ${shieldConstraining ? esc(formatAddedKg(shield.capAddedKg)) : 'Pleine charge ✓'}
          </span>
        </div>
        <div class="progress-track" style="height:8px;margin-bottom:6px;">
          <div class="progress-fill" style="width:${capProgressPct}%;background:var(--emerald-gradient);"></div>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--text-2);" class="num">
          <span>Série 0/10 : <strong style="color:var(--emerald);">${shield.painFreeStreak || 0} séance${(shield.painFreeStreak || 0) > 1 ? 's' : ''}</strong></span>
          <span>Pic validé 0/10 : <strong>${esc(formatAddedKg(shield.peakPainFreeAddedKg || shield.capAddedKg))}</strong></span>
        </div>
      </section>
    `
        : ''
    }

    <!-- Road to +100 kg Glass Card -->
    <section class="card">
      <div class="chart-card-head">
        <span class="chart-card-title">Cap +${targetAdded} kg strict 90°</span>
        <span class="chart-card-sub num">Reste ${esc(formatKg(Math.max(0, targetAdded - e1rmAdded)))}</span>
      </div>
      <div class="progress-track" style="height:8px;margin-bottom:6px;">
        <div class="progress-fill" style="width:${Math.max(8, progressTowardTarget)}%"></div>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-3);" class="num">
        <span>+${tick1} kg</span>
        <span>+${tick2} kg</span>
        <span>+${tick3} kg</span>
        <span style="color:var(--emerald);font-weight:700;">+${targetAdded} kg</span>
      </div>
    </section>

    <!-- KPI 1: e1RM Trajectory -->
    <section class="card">
      <div class="chart-card-head">
        <span class="chart-card-title">1. Trajectoire e1RM lesté</span>
        <span class="chart-card-sub">${history.length} séance${history.length > 1 ? 's' : ''}</span>
      </div>
      ${renderE1rmChart(history, profile)}
    </section>

    <!-- KPI 2: Calibrated Load-Rep Curve + Tendon Ceiling -->
    <section class="card">
      <div class="chart-card-head">
        <span class="chart-card-title">2. Courbe Charge–Répétitions</span>
        <span class="chart-card-sub">● Vert = validé · ● Gris = réf.</span>
      </div>
      ${renderLoadRepCurveChart(profile, records)}
    </section>

    <!-- KPI 3: Load @ RPE 8 -->
    <section class="card">
      <div class="chart-card-head">
        <span class="chart-card-title">3. Charge normalisée @ RPE 8</span>
        <span class="chart-card-sub">Progrès sans aller à l’échec</span>
      </div>
      ${renderLoadAtRpe8Chart(history)}
    </section>

    <!-- KPI 4: ΔRPE Adherence & Pain Status Dots -->
    <section class="card">
      <div class="chart-card-head">
        <span class="chart-card-title">4. Adhérence ΔRPE & Douleur (10 dern.)</span>
        <span class="chart-card-sub">Point haut = statut pec/biceps</span>
      </div>
      ${renderDeltaRpeFatigueChart(history)}
    </section>

    <!-- KPI 5: Total System Tonnage -->
    <section class="card">
      <div class="chart-card-head">
        <span class="chart-card-title">5. Tonnage</span>
        <span class="chart-card-sub">Total PDC + lest par séance</span>
      </div>
      ${renderTonnageChart(history)}
    </section>

    <!-- Endurance Objectives Tracker -->
    <div class="section-title">Objectifs Répétitions (+60 · +50 · +30 · PDC)</div>
    <section class="card">
      <div class="band-grid num">
        ${keyLoads
          .map(
            (k) => `
          <div class="band-row">
            <div>
              <div class="band-title">${esc(k.label)}</div>
              <div class="band-sub">Estimation courbe actuelle : ~${k.estNow} reps max</div>
            </div>
            <div class="band-right">
              <div class="band-val" style="color:var(--accent);">${k.bestReps} reps</div>
              <div class="band-delta ${k.status === 'validated' ? 'pos' : 'muted'}">${k.status === 'validated' ? 'Validé' : 'Réf. initiale'}</div>
            </div>
          </div>
        `
          )
          .join('')}
      </div>
    </section>
  `;
}
