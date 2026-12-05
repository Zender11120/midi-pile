# Suivi du chantier : Midi pile

Légende : ✅ fait · 🔄 en cours · ⏳ à faire · ⛔ bloqué · ⏸ point d'arrêt (validation de l'utilisateur)

## Points ouverts

- **Simulateur Python absent** (`tools/midi_pile_sim.py`) : l'utilisateur ne l'a pas. Décision du
  2026-12-04 : on garde les bots écrits d'après les règles, le calibrage du jeu viendra plus tard.
- **Magot lourd** : les bots exploitent cette règle cachée (elle fait partie des règles données).
  À rediscuter si l'utilisateur préfère des bots qui l'ignorent.
- ✅ **Adresse des commits** (réglé le 2026-12-04, choix de l'utilisateur) : adresse « noreply » de
  GitHub, nom gardé. Les 12 premiers commits ont été réécrits avant le premier envoi (contenu et
  dates inchangés) ; l'adresse est fixée dans la configuration git locale du dépôt.
- **`npm audit` : 4 alertes « modérées »** dans les outils de build de la PWA (`glob` et
  `minimatch`, tirés par `workbox-build`). Ils ne tournent qu'au build, sur nos propres fichiers,
  et rien n'en part dans le jeu publié. Le correctif proposé revient à une version de
  `vite-plugin-pwa` incompatible avec Vite 8. On attend une mise à jour de `workbox-build`.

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
- ➖ 2.3 Comparaison avec le simulateur Python : abandonnée pour l'instant (pas de simulateur ;
  calibrage plus tard, accord de l'utilisateur).
- ✅ Validation 1 : accordée le 2026-12-04 (« Passons à l'étape 3 »).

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

- ✅ 3.1 Contrat `GameClient` (`src/client/types.ts`), le même en solo et en ligne : l'écran ne reçoit
  que `{ view, log, pending }` (vue du joueur, journal de ses événements filtrés, bots en attente),
  envoie des actions (`send`) et peut passer les animations (`skip`).
- ✅ 3.1 Contrôleur solo (`src/solo/`) : état complet et mémoire des bots en local, première manche
  lancée d'office, bots joués un par un au rythme de `src/config/ui.ts` (1,3 s avant une carte,
  « Passer » les fait jouer tout de suite), sauvegarde après chaque coup (localStorage, reprise à
  l'identique), réglages et temps de réaction du joueur gardés d'une partie à l'autre (médiane).
- ✅ 3.2 Accueil (reprendre / nouvelle partie / règles), réglages (1 à 5 bots, temps bruts ou
  médiane), écran Règles (chiffres lus dans `config/players.ts` selon le nombre de joueurs, sans la
  règle cachée), routeur par `#/…` (compatible GitHub Pages).
- ✅ 3.3 Table en portrait : adversaires (pépites, cartes en main, intouchable, ivre haute / basse,
  dynamite posée, mon contrat, défausses), rue de 2 colonnes, bandeau (qui joue + 3 derniers coups,
  bouton « Passer »), ma main (effet de la carte au toucher), saisie guidée du coup (carte → mode →
  cible(s) → carte nommée → confirmation ; confirmation renforcée pour le Magot), fin de manche
  (mains révélées, contrats, pépites) et de partie (Rejouer / Accueil), journal complet, menu
  (règles, accueil). Textes au tutoiement, sans accord de genre sur les joueurs.
- ✅ 3.3 Versions jouables des deux mini-jeux, finies à l'étape 4 :
  - La Planque : on touche les planques de la rue, une tape chacune, le choix part à la dernière ;
  - Le Dégainé : « Prêt », signal posé dans le DOM sur une image `requestAnimationFrame`, temps =
    horodatage du `pointerdown` − image du signal, faux départ, vibration (Android).
- ✅ Vérifié dans Chrome au format téléphone (390 × 844, 3 et 5 bots) : captures de chaque écran.

## Étape 4 : mini-jeux

- ✅ 4.1 La Planque : consigne et compteur dans la rue (« 🎯 Touche 2 planques où tirer. (1/2) »),
  marque tamponnée à chaque tape, une tape de plus libère la planque, le coup part à la dernière ;
  les planques du dernier coup visible tremblent (tir), explosent (dynamite) ou brillent (tournée,
  inspection). Tests dédiés (`ui/table/Street.test.tsx`) sur une vraie situation de jeu.
- ✅ 4.2 Le Dégainé : écran de résultat pour les deux duellistes (vainqueur, deux temps, faux départ,
  médiane, conséquence), fermé d'une tape ; le « click » qui suit la tape de tir est ignoré pour ne
  pas le fermer aussitôt (vérifié dans Chrome avec une vraie tape tactile). Tests dédiés
  (`minigames/QuickDraw.test.tsx`) : signal sur une image, mesure à l'horodatage de l'événement,
  repli si l'horloge diffère, faux départ, une seule réponse, plafond de 5 s, vibration, minuteries
  arrêtées à la fermeture.
- ✅ 4.3 PWA : `vite-plugin-pwa` (manifeste en français, portrait, couleurs du jeu ; service worker
  `autoUpdate` : la nouvelle version sert au lancement suivant, jamais de rechargement en pleine
  partie ; tout le jeu en cache). Icône dessinée maison (`public/icon.svg`, horloge-soleil à midi),
  PNG et favicon générés par `npm run icons` (`@vite-pwa/assets-generator`). Base `/midi-pile/`.
  Vérifié dans Chrome sur le build servi en local : manifeste sans erreur, service worker actif,
  **installable** (diagnostic de Chrome vide), partie solo lancée **hors connexion**, plus aucune
  erreur 404 ni message en console.
- ✅ 4.4 README (jouer, installer sur Android / iPhone, limites connues dont l'absence d'anti-triche
  sur le temps de réaction) ; déploiement par GitHub Actions (`.github/workflows/deploy.yml` :
  `npm ci`, `npm run check`, `npm run build`, publication sur Pages à chaque push sur `main`).
- ✅ 4.5 Dépôt public <https://github.com/Zender11120/midi-pile>, Pages activé (source : GitHub
  Actions), site publié : **<https://zender11120.github.io/midi-pile/>**. Vérifié en ligne dans
  Chrome au format téléphone (390 × 844, tactile) : installable, hors connexion, partie à 5 joueurs
  jouée avec de vraies tapes (planques, Dégainé et son résultat, fin de manche, journal, règles),
  aucune erreur. Reste l'essai sur un vrai téléphone (vibration Android, installation sur iPhone).
- ✅ 4.6 Table repensée pour des humains (retour de l'utilisateur du 2026-12-04 : « très peu adapté
  pour des humains »). La rue devient le **plateau** et occupe l'écran ; les adversaires sont
  **assis autour**, dans l'ordre du tour (`ui/table/seating.ts` : gauche, face, droite) ; ma place
  et ma main restent en bas.
  - **Carte posée en grand** au milieu de la rue (`ui/table/story.ts`, `TableStory.tsx`) : elle
    arrive de la place du joueur (300 ms), reste lisible 1,7 s avec la phrase du coup et ses suites
    (résultat du tir, du duel, prime…), puis rejoint sa défausse (350 ms). Une suite tardive la
    fait revenir ; une tape la range ; l'explosion d'une dynamite est racontée de la même façon.
    Rien n'est rejoué à l'ouverture d'une partie. Mouvement réduit respecté (pas d'animation).
    Rythme des bots allongé (1,8 s avant chaque carte) pour laisser le temps de lire.
  - **Une tape sur un joueur** (ou sur ma place) ouvre sa fiche (`PlayerSheet.tsx`) : pépites,
    état (hors jeu, intouchable, ivre, dynamite, contrat), **cartes jouées dans l'ordre**, pertes
    forcées comprises. Les places montrent en continu pépites, dos de carte, badges et défausse.
  - **Cibles désignées en touchant le joueur** autour de la table (les places ciblables s'allument,
    🎯 sur la cible) ; les pastilles de noms ont disparu. Une fois la cible choisie, toucher un
    joueur ouvre sa fiche sans perdre le coup en cours (utile pour nommer une carte).
  - Journal gardé (bouton en haut) ; bandeau réduit à 2 lignes. Plus aucun défilement automatique.
  - Petits écrans : tailles en unités de conteneur (carte posée, numéros des planques), grille des
    cartes à nommer compacte ; vérifié à 375 × 667 (iPhone SE) avec 5 bots.
  - Tests : `seating.test.ts`, `story.test.ts`, `Seats.test.tsx` (places, fiches, cible au
    toucher), `TableStory.test.tsx` (arrivée, lecture relancée, retour, rangement, planques à viser
    ou à choisir) ; les 8 parties jouées à l'écran désignent leurs cibles en touchant les places.
- ✅ 4.7 Temps de lire (retour du 2026-12-04) : **le joueur suivant valide pour passer au tour
  suivant**. Moteur : étape `newTurn` / action `startTurn` (explosion, fin de protection et pioche
  au moment où il valide ; Midi tombe avant, sans attendre) ; simulation identique à l'octet près.
  Solo : un bot attend 3 s (`PACING.botTurnMs`) avant de commencer son tour ; moi, je touche
  « Piocher ». La carte jouée reste sur la table jusqu'au passage du tour ; en fin de manche, le
  bilan attend qu'elle ait été lue (2,5 s ou une tape). Non revérifié dans le navigateur.
- ✅ 4.7 vérifié dans Chrome le 2026-12-05 (390 × 844 à 3 bots, 375 × 667 à 5 bots) : « Piocher »,
  carte gardée sur la table jusqu'au passage du tour, bilan après lecture, parties complètes jouées
  au toucher (duels, fins de manche, fin de partie), aucune erreur en console.
- ✅ 4.8 Bilans plus clairs (améliorations du 2026-12-05) : la fin de manche et la fin de partie
  montrent ce que la manche a rapporté ou coûté à chacun (colonne « Manche » : victoire, prime, vol ;
  `ui/table/roundGains.ts`, d'après le journal) ; la fin de partie met en avant le vainqueur de la
  partie (et non celui de la dernière manche) et rappelle l'objectif.
- ✅ 4.9 La carte posée dit l'essentiel (constat en jouant : la cible d'un joueur ivre et la carte
  nommée tombaient faute de place, il ne restait que « Touché, et la carte nommée était la bonne ! »).
  Joué ivre, la cible tirée au hasard et la carte nommée complètent la phrase du coup (« Mustang,
  ivre, joue le Pistolero sur La Fouine et nomme le Croque-mort. ») ; quand la place manque, les
  suites secondaires (nombre de tirs, planques visées, annonce et temps du duel, dynamite retirée…)
  partent avant les plus anciennes. Le journal garde toutes les lignes.
- ✅ 4.10 Petits écrans, La Planque (mesuré dans Chrome : à 6 joueurs, une planque ne faisait plus
  que 23 px de haut en 375 × 667 et 16 px en 360 × 640 au moment de la toucher). Consigne de la rue
  plus compacte ; pendant le choix des planques, l'effet de la carte tient en 3 lignes (une tape le
  déplie) ; chaque planque garde au moins 2,5rem (40 px) de haut, la table défilant au besoin.
  Résultat : 44 px en 375 × 667, 38 px en 360 × 640 (6 joueurs) ; 61 px et 47 px à 4 joueurs.
- ✅ 4.11 Hors jeu en cours de manche : le bas de l'écran ne disait plus rien. Il le dit (« Tu es
  hors jeu pour cette manche : les autres la finissent sans toi. ») et propose « Voir la fin de la
  manche ⏩ », qui fait jouer les bots tout de suite (comme « Passer », en plus visible) ; le dernier
  coup reste posé sur la table, puis vient le bilan.
- ✅ 4.12 Noms des places toujours visibles (constat dans Chrome : le nom du joueur d'en face
  disparaissait dès que ses cartes jouées passaient sur deux lignes). Le nom et les marques ne
  rétrécissent plus ; au-delà de ce qui tient (5 pastilles en face, 6 sur les côtés), les plus
  anciennes cartes jouées sont comptées dans une pastille « +k » et les plus récentes restent. La
  fiche du joueur et le nom accessible de la place gardent la liste complète.
- ✅ 4.13 Le texte de la carte posée tient sur la rue (mesuré dans Chrome : jusqu'à 53 px de texte
  coupé en 390 × 844 à 4 joueurs ; la dernière ligne, souvent la prime ou une défausse, ne se lisait
  qu'en faisant défiler). Le texte prend toute la hauteur laissée par la carte, au lieu de la moitié ;
  sous son coup, une défausse forcée ne répète plus « à cause de la dynamite » ou « après le duel »,
  ni une élimination « (tir du Pistolero) » ou « (duel perdu) » (« Magot défaussé » reste : sous une
  explosion, c'est la vraie raison) ; sur une rue basse (petits écrans), la carte posée resserre ses
  marges (requête de conteneur sur `.board`). Le journal garde les phrases complètes.
- ✅ 4.14 Typographie française (constat dans Chrome : « la bonne / ! », le point d'exclamation
  seul en début de ligne sur la carte posée). Espace insécable avant « : ; ! ? » et dans les
  guillemets partout où le jeu écrit : carte posée, bandeau, journal, consignes, effets, fiches,
  bilans, Dégainé, nouvelle partie, Règles. `frenchSpaces()` pour les textes calculés, `&nbsp;` dans
  le JSX ; les tests d'interface relisent toute la page à chaque coup des parties jouées à l'écran,
  dans chaque bilan, et dans les Règles pour chaque nombre de joueurs.
- ✅ 4.15 L'action du moment toujours à l'écran (mesuré dans Chrome : en 360 × 640 et en 375 × 667,
  la hauteur utile d'un iPhone courant dans Safari, le bouton « Jouer » passait jusqu'à 96 px sous le
  bas de l'écran, le second choix du Pisteur jusqu'à 35 px). À la confirmation, « ↩ Changer de
  carte » rejoint le bouton qui joue (à gauche, « Jouer » à droite) ; à la confirmation et au choix
  du mode du Pisteur, l'effet de la carte tient en 3 lignes, une tape le déplie (la consigne et les
  boutons disent déjà le coup) ; les deux choix du Pisteur sont côte à côte. Si la table défile
  malgré tout (écran encore plus bas), la rangée d'action reste collée au bas de l'écran.
- ✅ 4.16 La grille des cartes à nommer tient sur un petit écran (mesuré dans Chrome : sa seconde
  rangée passait jusqu'à 18 px sous le bas de l'écran en 360 × 640, 14 px en 375 × 667). Dans la
  grille, la valeur et l'emoji sont côte à côte, le nom dessous : une rangée passe de 70 à 52 px.
- ✅ 4.17 Les boutons des bilans restent au bas de leur fenêtre (« Journal » / « Manche suivante »,
  « Accueil » / « Rejouer ») : sur un écran bas, le tableau des pépites défile dessous, comme sous
  l'en-tête des autres fenêtres.
- ✅ 4.18 Sur un écran très bas (360 × 560 : petit téléphone dans le navigateur, barres affichées), la
  grille des cartes à nommer dépassait encore jusqu'à 84 px. À son arrivée, la table défile juste
  assez pour la montrer en entier ; rien ne bouge quand elle tient déjà.
- ✅ 4.19 Trois phrases corrigées (relevées en jouant et en relisant le journal) : le Pisteur
  « regarde la carte de Doc et celle de Mustang » (et non « la carte de Doc et Mustang », aussi dans
  la confirmation) ; « Cibles tirées au hasard : toi et Mustang » au pluriel ; l'explosion d'une
  dynamite n'enchaîne plus deux deux-points (« … explose sur les planques 2, 3 et 4. Victime : toi. »).
- ✅ 4.20 Places des adversaires : plus de dernière carte jouée cachée, plus de places qui se
  chevauchent ou débordent de la table. La place d'en face s'élargit (jusqu'à 10,5rem, 46 % de la
  table) et garde ses marques sur une ligne : au pire, les dernières marques sont coupées à droite,
  jamais ses cartes jouées. À 6 joueurs, les deux places d'un même côté ont chacune leur moitié de
  la hauteur (coins du haut compris) et s'y centrent ; une place plus haute que sa moitié reste
  collée à son bord. La carte posée vise le bouton de la place, sa partie visible. Mesuré dans
  Chrome, en parties solo réelles :
  - avant : dernière carte cachée 9 à 10 fois par partie à 360 × 640 et 375 × 667 ; à 320 × 568,
    76 relevés sur 144 ; chevauchement jusqu'à 26 px, débord de 16 px ;
  - après : 0 sur 1 211 relevés, dans 7 configurations de 3 à 6 joueurs.
  Pire cas fabriqué (toutes les marques à la fois, le nom le plus long partout, pastilles au
  maximum) : la place d'en face garde ses cartes jouées. Deux places de côté de 160 px se touchent
  encore sur une table de moins de 325 px. Ce cas est inaccessible en solo : seul « La Fouine »
  tient sur deux lignes, et les places réelles ne dépassent pas 121 px. Tapes vérifiées : la
  fiche s'ouvre, le vide autour d'une place n'ouvre rien.
- ⏸ Validation 2 (et questions propres au multijoueur) : en attente de l'utilisateur.

## Étape 5 : multijoueur

- ⏳ Schéma SQL et RLS (état complet inaccessible, une vue par joueur).
- ⏳ Edge Function (moteur et bots côté serveur).
- ⏳ Création de partie, invitation par code ou lien, places complétées par des bots.
- ⏳ « Mes parties » + mises à jour en direct (Realtime).
- ⏳ Duels asynchrones (24 h configurables, puis médiane du joueur).
- ⏳ Tests RLS : un joueur ne lit ni l'état complet ni la vue d'un autre.

## Étape 6 : finition

- ✅ PWA installable (manifest, icônes maison, solo hors ligne) : fait dès l'étape 4 (4.3).
- ✅ Déploiement automatique GitHub Actions → Pages : fait dès l'étape 4 (4.4-4.5).
- 🔄 README : limites connues écrites (4.4) ; reste le projet Supabase gratuit et les variables
  d'environnement (après l'étape 5).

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
| 2026-12-04 | 3 | ✅ | ✅ 214/214 | ✅ 94 Ko (gzip) | 10 parties solo complètes (1 à 5 bots) ; 8 parties jouées entièrement à l'écran, toutes les sortes de coups saisies ; contre-épreuve : fuite d'événements privés dans le journal et Pisteur limité à 1 cible → détectés |
| 2026-12-04 | 4.1-4.2 | ✅ | ✅ 233/233 | — | contre-épreuve : temps mesuré à `performance.now()` au lieu de l'événement, fermeture sur le « click » fantôme, envoi une tape trop tard → détectés |
| 2026-12-04 | 4.3-4.4 | ✅ | ✅ 233/233 | ✅ 95 Ko (gzip) + SW | installable et hors connexion vérifiés dans Chrome (build servi sous `/midi-pile/`) ; aucun 404 |
| 2026-12-04 | 4.5 | ✅ | ❌ puis ✅ sur GitHub Actions | ✅ | 1ᵉʳ déploiement : un test de 40 parties à 6 joueurs (5,5 s) dépassait le délai par défaut de Vitest (5 s) sur la machine de GitHub → délai porté à 30 s ; site publié vérifié (installable, hors connexion, partie jouée au toucher, 0 erreur) |
| 2026-12-04 | 4.6 | ✅ | ✅ 251/251 | ✅ 97 Ko (gzip) + SW | Chrome au format téléphone (390 × 844 à 1 et 5 bots, 375 × 667 à 5 bots) : la table tient sans défilement, 0 erreur ; contre-épreuve : ordre des places, cible au toucher, rejeu à l'ouverture, carte rangée pendant que je me cache, suite ignorée pendant le départ → détectés ; publié par GitHub Actions et vérifié en ligne (partie à 3 bots jouée au toucher, 0 erreur) |
| 2026-12-04 | 4.7 | ✅ | ✅ 256/256 | — | simulation 10 000 manches/table identique avant/après ; 8 parties jouées à l'écran avec « Piocher » ; pas de vérification dans Chrome (limite d'usage atteinte) |
| 2026-12-05 | 4.8 | ✅ | ✅ 264/264 | — | 4.7 vérifié dans Chrome ; bilan vérifié dans Chrome (6 joueurs) ; contre-épreuve : vainqueur de la dernière manche mis en avant en fin de partie, gains comptés depuis zéro → détectés |
| 2026-12-05 | 4.9 | ✅ | ✅ 267/267 | — | Pistolero ivre d'un bot rejoué dans Chrome depuis une sauvegarde préparée : phrase complétée au fil du coup ; contre-épreuve : phrase non complétée, suites les plus anciennes retirées d'abord → détectées |
| 2026-12-05 | 4.10 | ✅ | ✅ 268/268 | — | hauteur des planques mesurée dans Chrome avant/après (2, 4 et 6 joueurs ; 390 × 844, 375 × 667, 360 × 640) ; effet déplié puis replié, coup joué et planque choisie au toucher, 0 erreur |
| 2026-12-05 | 4.11 | ✅ | ✅ 269/269 | — | élimination rejouée dans Chrome depuis une sauvegarde préparée : message, bouton, dernier coup puis bilan, 0 erreur ; contre-épreuve : bouton sans effet, bouton montré à un joueur encore en jeu → détectés |
| 2026-12-05 | 4.12 | ✅ | ✅ 270/270 | — | dans Chrome (4 et 6 joueurs ; 390 × 844, 375 × 667, 360 × 640) : noms masqués relevés à chaque coup de parties jouées vite, 2 cas avant, 0 après ; places chargées (7 cartes jouées) : « +3 » en face, « +2 » sur le côté, noms visibles ; contre-épreuve : une pastille de trop, plus anciennes montrées → détectées |
| 2026-12-05 | 4.13 | ✅ | ✅ 272/272 | — | texte coupé mesuré à chaque coup dans Chrome : 53 px avant (390 × 844, 4 joueurs), 0 après sur 5 configurations (2, 4 et 6 joueurs ; jusqu'à 360 × 640 à 6 joueurs, récit de 257 caractères) ; vol de la carte relevé image par image : toujours devant les places et mon panneau (sans le z-index de `.board`, cachée 19 images : il est nécessaire) ; contre-épreuve : contexte ignoré, cause du Magot retirée → détectées |
| 2026-12-05 | 4.14 | ✅ | ✅ 274/274 | ✅ 98 Ko (gzip) | plus de 50 extraits fautifs relevés avant correction ; « Contrats : » (bilan de manche) vu d'abord dans Chrome, d'où la relecture ajoutée à chaque bilan ; dans Chrome, page relue à chaque coup de parties à 4 et 6 joueurs : 0 faute ; contre-épreuve : bandeau sans insécables, une insécable retirée des Règles, `frenchSpaces` sans effet → détectées |
| 2026-12-05 | 4.8-4.14 en ligne | ✅ | ✅ 274/274 sur GitHub Actions | ✅ 98 Ko (gzip), mêmes empreintes qu'en local | publiés ensemble par GitHub Actions ; vérifiés en ligne (390 × 844) : partie complète à 3 bots lancée depuis l'accueil et jouée au toucher, page relue à chaque coup (49 récits : 0 px coupé, 0 nom masqué, 0 faute d'espacement), « Voir la fin de la manche » touché après un duel perdu, bilans avec la colonne « Manche », hors connexion OK, 0 erreur |
| 2026-12-05 | 4.15 | ✅ | ✅ 277/277 | — | boutons d'action masqués relevés à chaque décision de parties jouées au toucher dans Chrome (7 configurations : 360 × 640 à 2, 4 et 6 joueurs, 375 × 667 à 4 et 6, 390 × 844 et 412 × 915 à 6) : « Jouer » jusqu'à 96 px sous l'écran avant, 0 après ; choix du Pisteur 35 px → 0 ; restent la grille des cartes à nommer (18 px) et le bilan à 6 joueurs (2 px) ; en 360 × 560, la rangée d'action reste collée en bas (sans la règle `sticky`, ses boutons passent sous l'écran) ; contre-épreuve : effet replié seulement pendant La Planque, « Changer de carte » laissé sous la consigne → détectés |
| 2026-12-05 | 4.16 | ✅ | ✅ 277/277 | — | grille relevée à chaque carte à nommer de parties jouées au toucher dans Chrome (les 7 configurations de 4.15, sur un build figé) : seconde rangée jusqu'à 18 px sous l'écran avant, 0 après (30 grilles) ; capture en 360 × 640 à 4 joueurs : les deux rangées et « Changer de carte » visibles, aucun autre bouton d'action masqué |
| 2026-12-05 | 4.17 | ✅ | ✅ 277/277 | — | dans Chrome, en 360 × 560 à 6 joueurs (parties jouées au toucher) : boutons du bilan de manche masqués 4 fois sur 4 avant (jusqu'à 74 px), 0 sur 2 après ; fin de partie : 0 sur 1 ; captures du bilan en haut et défilé : boutons toujours en bas, toutes les lignes lisibles en faisant défiler |
| 2026-12-05 | 4.18 | ✅ | ✅ 278/278 | — | dans Chrome, grille relevée à son arrivée : en 360 × 560 (4 et 6 joueurs), la table descend de 61 à 70 px et la grille est entière (avant : jusqu'à 84 px sous l'écran) ; en 360 × 640 et 390 × 844, aucun défilement ; capture en 360 × 560 : grille entière, place visée visible ; contre-épreuve : grille sans défilement → détectée |
| 2026-12-05 | 4.19 | ✅ | ✅ 280/280 | — | contre-épreuve : « la carte de A et B », cibles au singulier, double deux-points de l'explosion, ancienne confirmation du Pisteur → détectés |
| 2026-12-05 | 4.20 | ✅ | ✅ 281/281 | — | contre-épreuve : haut et bas inversés, places seules appariées, jamais appariées → détectés ; carte posée visant l'ancienne case (tablette 768 × 1024) → 14 trajets sur 22 à la mauvaise taille, 0 avec la correction |
