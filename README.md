# ELITE DIPS COACH

Système personnel de coaching de force, remodelage tendineux et d'endurance de force en **dips lestés** (objectif **+100 kg** strict 90° & records à **+60 / +50 / +30 kg / PDC**).

Application web mobile-first (**PWA iPhone hors-ligne**, thème **Kinetic Glass Ambre Dips Clair/Sombre**), 100 % déterministe, sans serveur requis et sans dépendance externe.

---

## Installer sur iPhone (méthode recommandée — 1 minute)

Pour profiter de l'icône **Dips Coach** sur l'écran d'accueil en plein écran et du mode **100 % hors-ligne à la salle** (HTTPS requis par iOS pour le Service Worker) :

1. **Déploiement gratuit en 10 secondes (Netlify Drop ou GitHub Pages) :**
   - Ouvre [app.netlify.com/drop](https://app.netlify.com/drop) depuis ton Mac et glisse-dépose directement le dossier `elite-dips-coach`.
   - Envoie le lien `https://...netlify.app` à ton ami.
2. **Sur iPhone (Safari) :**
   - Ouvre le lien dans **Safari**.
   - Touche **Partager** → **« Sur l'écran d'accueil »** → **Ajouter**.
   - Lance l'icône **Dips Coach**, entre son **poids de corps** à l'onboarding, et c'est parti hors-ligne à la salle !

---

## Tester en local (Mac + iPhone sur le même Wi-Fi)

Depuis le dossier `elite-dips-coach` :

```bash
python3 -m http.server 8090 --bind 0.0.0.0
```

- **Sur Mac :** ouvre `http://localhost:8090`
- **Sur iPhone (même Wi-Fi) :** ouvre `http://<IP-de-ton-Mac>:8090`

---

## Architecture

- `js/engine/curve.js` : Modèle mathématique Dips en **Charge Système Totale** (`PDC + Lest`), calibré sur les performances réelles (`3×6 @ +65`, `2×8 @ +60`, `18RM @ +50`, `25–30RM @ +30`), arrondi strict à **1,25 kg**.
- `js/engine/program.js` : **Moteur de Programmation** générant le Macrocycle complet (4 Blocs, 18 Cycles, 54 séances en file libre) intégrant la montée progressive du volume (5 → 8 séries), les Dips Pausés 2 s à 90°, les Clusters, l'EMOM et le **Bouclier Tendineux Progressif** (départ +50 kg).
- `js/engine/autoregulation.js` : **Moteur d'Autorégulation à 3 niveaux + Protocole Douleur 0–10 Exponentiel** (insertion pec/biceps gauche : `0/10` = déblocage progressif, `1/10` = gel immédiat + −15 % vol / −0,5 RPE, `2/10` = recul −5 kg + −30 % vol, `≥ 3/10` = protection −10 kg + −40 % vol), hystérésis 3 séances et apprentissage EWMA fatigue/back-off.
- `js/store.js` : Persistance locale isolée (`elite_dips_coach_state_v1`) + export/import JSON.
- `js/timer.js` : Chronomètre de récupération, pause intra-cluster (20 s) et EMOM résistants au verrouillage iOS avec bip Web Audio.
- `tests/run-tests.mjs` : Suite de tests automatisés exécutable avec Apple JavaScriptCore (`jsc`).
