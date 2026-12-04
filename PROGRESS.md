# Suivi du chantier : Midi pile

Légende : ✅ fait · 🔄 en cours · ⏳ à faire · ⛔ bloqué · ⏸ point d'arrêt (validation de l'utilisateur)

## Points ouverts

- ⛔ **`tools/midi_pile_sim.py` absent.** Le simulateur de référence n'est pas dans le dépôt. Les bots
  ont donc été écrits d'après la description de la spec, et la comparaison sur 10 000 manches avec
  le Python reste impossible (2.3). Dès que le fichier est déposé : portage des heuristiques puis
  comparaison, indicateur par indicateur.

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

- ✅ 2.1 Bots écrits d'après la description (le Python est absent). Ils ne lisent que leur vue et
  leurs événements filtrés.
  - Mémoire (`src/bots/memory.ts`, JSON pur) : cartes vues (Pisteur, tir qui touche, échange),
    échanges entre autres joueurs, cartes exclues (tir qui touche sans tuer), déduction tirée du
    nombre de tirs de son Pistolero (y compris le Magot lourd), indices haute / basse, planques
    révélées par une explosion, contrats ouverts des autres Chasseurs, sa propre carte exposée.
  - Comptage (`beliefs.ts`) : cartes encore invisibles et carte probable de chaque adversaire.
  - Décision (`policy.ts`) : chaque coup est noté par la chance estimée de gagner la manche (carte
    gardée à Midi, risques d'ici le prochain tour, élimination, pépites) ; réglages dans
    `src/config/bots.ts` ; réflexes du Dégainé N(250 ms, 40 ms) ; ne joue jamais le Magot.
  - Niveau mesuré : face à des joueurs aléatoires, un bot gagne environ 69 % des manches à 2 joueurs
    (hasard : 50 %), 49 % à 4 (25 %) et 36 % à 6 (16,7 %).
- ✅ 2.2 `npm run sim` (`scripts/sim.ts` + `src/bots/simulate.ts`) : part des manches finies à Midi,
  avantage de chaque carte de départ, places à table (plus captures, éliminations, durée) ; options
  `--players`, `--rounds`, `--seed`, `--median`, `--json`. 5 × 10 000 manches en 12 s.
- ⛔ 2.3 Comparaison avec le simulateur Python : impossible sans `tools/midi_pile_sim.py`.
- ⏸ Validation 1 : en attente de l'utilisateur.

### Résultats de référence (graine « midi-pile », 10 000 manches par table, temps bruts)

| Joueurs | Fin à Midi | Tours / manche | 1er joueur | Carte de départ la plus forte | La plus faible |
|---|---|---|---|---|---|
| 2 | 42,8 % | 8,4 | 52,3 % (+2,3) | Pistolero 54,4 % (+4,4) | Magot 37,6 % (−12,4) |
| 3 | 62,6 % | 11,3 | 33,0 % (−0,4) | Pistolero 37,1 % (+3,7) | Magot 19,4 % (−14,0) |
| 4 | 47,3 % | 14,0 | 26,0 % (+1,0) | Tricheur 29,1 % (+4,1) | Barman 22,1 % (−2,9) |
| 5 | 55,2 % | 19,9 | 20,0 % (0,0) | Croque-mort 22,9 % (+2,9) | Magot 14,8 % (−5,2) |
| 6 | 62,6 % | 22,9 | 16,3 % (−0,3) | Tricheur 18,3 % (+1,6) | Duelliste 14,3 % (−2,4) |

Écarts en points par rapport à la moyenne (1 / nombre de joueurs). Précision : environ ±1 point
pour les cartes en un seul exemplaire. Rapport complet : `npm run sim`.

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
| 2026-12-04 | 2.1-2.2 | ✅ | ✅ 166/166 | — | contre-épreuve : bot qui joue le Magot, échange du Tricheur oublié → détectés ; `npm run sim` complet OK |
