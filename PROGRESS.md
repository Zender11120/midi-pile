# Suivi du chantier : Midi pile

Légende : ✅ fait · 🔄 en cours · ⏳ à faire · ⛔ bloqué · ⏸ point d'arrêt (validation de l'utilisateur)

## Points ouverts

- ⛔ **`tools/midi_pile_sim.py` absent.** Le simulateur de référence n'est pas dans le dépôt. Il bloque
  le portage fidèle des bots et la comparaison sur 10 000 manches (étape 2). Les étapes 0 et 1 n'en
  dépendent pas.

## Étape 0 : socle

- ✅ Vite 8 + React 19 + TypeScript 7 strict + Vitest 5 ; `index.html` en français, portrait.
- ✅ Garde-fou de pureté : `tsconfig.engine.json` (sans DOM ni Node) ; sonde vérifiée (`document`,
  `fetch`, `setTimeout`, `process` refusés).
- ✅ Données de base : `src/engine/cards.ts` (10 rôles), `src/config/players.ts` (tableau de la spec,
  pioches, objectifs, constantes du duel).
- ✅ `CLAUDE.md` (règles, interprétations validées, architecture, conventions) et ce fichier.

## Étape 1 : moteur de règles

- ✅ 1.1-1.2 Cœur du moteur (un seul commit, les deux étaient indissociables) : générateur à graine
  sfc32 (état dans la partie), types JSON de l'état / des actions / des événements, `createGame`,
  mise en place, déroulé du tour (explosions → fin de protection → pioche → carte → planque), Midi,
  dernier survivant, départages, pépites, fin de partie, `applyAction` pur (copie) et
  `applyActionInPlace` (simulation).
- ✅ 1.3 Hors-la-loi, Magot, Croque-mort, Tricheur.
- ✅ 1.4 Pistolero (bonne / mauvaise carte, Magot lourd, tir en deux temps : nombre de tirs privé
  puis choix des planques).
- ✅ 1.5 Chasseur de primes (contrat secret, prime payée même au Chasseur éliminé, capture à Midi,
  plusieurs Chasseurs départagés ; cible du Chasseur ivre gardée secrète).
- ✅ 1.6 Poseur de dynamite et Pisteur : explosion au tour suivant du poseur, victimes dans l'ordre
  du tour, protégés épargnés, Magot défaussé = éliminé, carte retirée face cachée puis « garde sa
  carte », Midi avant / après l'explosion, dynamite d'un poseur éliminé retirée ; Pisteur « regarder »
  (2 joueurs, ou 1) et « inspecter » (désamorçage, sans rien révéler d'autre).
- ✅ 1.7 Barman et ivresse : révélation publique haute / basse, protégés et Barman épargnés, cible
  tirée parmi les seuls adversaires ciblables (reproductible), ivresse consommée par la prochaine
  carte ciblée (même sans effet), Pistolero ivre qui nomme la carte après le tirage, Pisteur ivre.
- ✅ 1.8 Duelliste : duel en attente des deux temps (ordre libre, prêt pour l'asynchrone), score
  temps − 30 ms × carte gardée − 60 ms si annonce juste, faux départ, double faux départ / égalité,
  blessure (2-3 j) ou élimination (4-6 j), Magot défaussé, option médiane, délai dépassé = médiane,
  temps plafonné à 5 s, historique des 20 derniers temps des humains, Duelliste ivre.
- ✅ 1.9 `viewFor`, `eventsFor`, `actorsOf`, `mustAct` ; test de non-fuite par perturbation (vue
  identique quand on modifie toute l'information cachée, > 1 000 couples situation × joueur) ;
  200 parties complètes au hasard (40 par table) : conservation des cartes, tailles de main,
  JSON pur, rejeu identique depuis la graine et les actions.

## Étape 2 : bots et simulation

- ⛔ 2.1 Portage des heuristiques de `tools/midi_pile_sim.py` (en attente du fichier).
- ⏳ 2.2 `scripts/sim.ts` : part des manches finies à Midi, avantage de chaque carte de départ,
  places à table.
- ⛔ 2.3 Comparaison avec le simulateur Python sur 10 000 manches (2 à 6 joueurs), rapport des écarts.
- ⏸ Validation 1.

## Étape 3 : solo jouable

- ⏳ Accueil, réglages (1 à 5 bots, option médiane), écran Règles.
- ⏳ Table en portrait : adversaires, rue, main, journal ; contrôleur local (bots, animations
  passables) ; fin de manche et de partie ; sauvegarde locale.

## Étape 4 : mini-jeux

- ⏳ La Planque (tirs, Dynamite, Barman, inspection du Pisteur).
- ⏳ Le Dégainé (`pointerdown`, `performance.now`, faux départ, vibration Android).
- ⏳ Build PWA + création du dépôt public + déploiement GitHub Pages pour test sur téléphone.
- ⏸ Validation 2 (et questions propres au multijoueur).

## Étape 5 : multijoueur

- ⏳ Schéma SQL et RLS (état complet inaccessible, une vue par joueur).
- ⏳ Edge Function (moteur et bots côté serveur).
- ⏳ Création de partie, invitation par code ou lien, places complétées par des bots.
- ⏳ « Mes parties » + mises à jour en direct (Realtime).
- ⏳ Duels asynchrones (24 h configurables, puis médiane du joueur).
- ⏳ Tests RLS : un joueur ne lit ni l'état complet ni la vue d'un autre.

## Étape 6 : finition

- ⏳ PWA installable (manifest, icônes maison, solo hors ligne).
- ⏳ Déploiement automatique GitHub Actions → Pages.
- ⏳ README : projet Supabase gratuit, variables d'environnement, limites connues.

## Journal des vérifications

| Date | Étape | Typage | Tests | Build | Remarques |
|---|---|---|---|---|---|
| 2026-12-04 | 0 | ✅ | ✅ 10/10 | ✅ | sonde de pureté du moteur OK |
| 2026-12-04 | 1.1-1.3 | ✅ | ✅ 58/58 | — | contre-épreuve : 2 règles cassées volontairement → tests en échec, puis rétablies |
| 2026-12-04 | 1.4-1.5 | ✅ | ✅ 78/78 | — | contre-épreuve : Magot lourd et capture cassés → détectés |
| 2026-12-04 | 1.6 | ✅ | ✅ 96/96 | — | contre-épreuve : immunité des protégés et désamorçage cassés → détectés |
| 2026-12-04 | 1.7 | ✅ | ✅ 106/106 | — | contre-épreuve : protection contre le Barman et fin d'ivresse cassées → détectées |
| 2026-12-04 | 1.8 | ✅ | ✅ 121/121 | — | contre-épreuve : poids de la carte et bonus d'annonce cassés → détectés |
| 2026-12-04 | 1.9 | ✅ | ✅ 137/137 (5 s) | — | contre-épreuve : 2 fuites injectées dans `viewFor` → détectées |
