# Midi pile

Jeu de cartes western pour téléphone, inspiré de Love Letter, avec des mini-jeux tactiles.
De 2 à 6 joueurs, chacun sur son propre téléphone, en asynchrone. Application web installable (PWA)
hébergée sur GitHub Pages ; mode solo contre des bots sans serveur ; multijoueur via Supabase.

Suivi de l'avancement : `PROGRESS.md` (à mettre à jour à chaque commit).

## Contraintes absolues

- **0 €** : uniquement des outils et bibliothèques open source et gratuits, et des services en offre
  gratuite. Aucune option payante, aucune clé d'API payante. Assets : CSS, SVG dessinés maison, emoji,
  ou CC0 uniquement. Polices système (pas de police téléchargée).
- Ne jamais demander de carte bancaire. Prévenir l'utilisateur avant toute étape qui risque de
  dépasser une limite de l'offre gratuite de Supabase.
- Pas de stores : PWA sur GitHub Pages (dépôt public, condition de Pages gratuit).
- Tactile uniquement. Chaque mini-jeu = un seul geste de moins de 3 s. Animations courtes et passables.
- **Interface en français ; code, identifiants et noms de fichiers en anglais.**
- Aucune fonctionnalité hors périmètre sans accord. Hors périmètre : notifications push, classement,
  comptes à mot de passe, monétisation, mode « un téléphone pour plusieurs joueurs », anti-triche sur
  le temps de réaction (limite connue, à documenter dans le README).

## Méthode de travail

- Petites étapes : chaque étape = typage OK + tests au vert + un commit au message clair, en anglais,
  au format `type(scope): résumé` (feat, fix, test, chore, docs, refactor), sur `main`.
- Vérifier son travail après chaque étape (`npm run check`, relecture du diff) et noter le résultat
  dans `PROGRESS.md`.
- **Points d'arrêt** : attendre la validation de l'utilisateur après l'étape 2 (moteur, bots,
  simulation) puis après l'étape 4 (solo jouable), avant d'attaquer le multijoueur.

## Commandes

| Commande | Effet |
|---|---|
| `npm run dev` | serveur de développement Vite |
| `npm run typecheck` | `tsc` sur l'appli + `tsc` sur le moteur (sans DOM ni Node) |
| `npm test` | Vitest (environnement `node` par défaut ; `happy-dom` pour les fichiers UI) |
| `npm run check` | typecheck + tests |
| `npm run build` | typecheck + build de production (`dist/`, sous `/midi-pile/`) |
| `npm run preview` | sert le build de production en local (sous `/midi-pile/`) |
| `npm run sim` | simulation bots contre bots (`node scripts/sim.ts`, Node ≥ 22.18 exécute le TS) |
| `npm run icons` | régénère les icônes PNG et le favicon depuis `public/icon.svg` (à commiter) |

## Architecture

```
src/config/players.ts   SEUL endroit des chiffres (tableau par nombre de joueurs, RULES)
src/config/bots.ts      réglages des bots (ce ne sont pas des règles du jeu)
src/config/ui.ts        rythme de l'interface (délais des bots en solo, dont botTurnMs ; carte posée)
src/engine/             moteur de règles PUR : ni DOM, ni réseau, ni Node
src/bots/               IA : createBot → observe(événements filtrés, vue) → decide ; simulate
src/client/types.ts     contrat GameClient entre l'écran et la partie (solo ou en ligne)
src/minigames/          La Planque, Le Dégainé
src/ui/                 écrans React (portrait, grandes zones tactiles) ; textes FR dans ui/text
src/solo/               partie locale : état complet + bots, n'expose que viewFor(humain) ; sauvegarde
src/online/             client Supabase (étape 5), même interface que solo
scripts/sim.ts          simulation sans interface (Midi, cartes de départ, places à table)
supabase/               schéma SQL, RLS, Edge Functions (le moteur y tourne côté serveur)
public/                 icône dessinée maison (icon.svg) et ses PNG générés
.github/workflows/      déploiement : vérification + build + GitHub Pages à chaque push sur main
```

- PWA : `vite-plugin-pwa` (manifeste, service worker `autoUpdate`, tout le jeu en cache : le solo
  marche hors connexion). Base `/midi-pile/` au build et en preview, `/` en développement ; routes
  en `#/…`, donc aucune page 404 à gérer sur GitHub Pages.

- API du moteur : `createGame(config, seed) → state` ; `applyAction(state, action) → { state, events }` ;
  `viewFor(state, playerId)` masque l'information cachée. Déterministe (générateur à graine dont
  l'état est stocké dans la partie), état 100 % JSON.
- Le moteur doit tourner tel quel dans le navigateur, Node (simulation) et Deno (Edge Function) :
  imports relatifs **avec l'extension `.ts`**, syntaxe TypeScript effaçable seulement (pas d'`enum`,
  pas de `namespace`, pas de propriétés de paramètres), `import type` pour les types.
- `tsconfig.engine.json` compile `src/engine`, `src/config` et `src/bots` sans DOM ni types Node :
  toute dépendance au navigateur ou au réseau y casse le typage.
- L'interface ne lit jamais l'état complet, même en solo : elle reçoit `viewFor(joueur)` et les
  événements qui lui sont visibles. Les bots aussi.
- En ligne, le moteur tourne UNIQUEMENT dans l'Edge Function ; le client envoie des actions et ne
  reçoit que sa vue. Les règles RLS interdisent tout accès direct à l'état complet.

### Interface

- L'écran ne connaît qu'un `GameClient` : `getSnapshot()` → `{ view, log, pending }` (vue du
  joueur, journal de ses événements filtrés, bots qui vont jouer), `send(action)` (rejette avec la
  `RuleError` affichable), `skip()` (passer les animations), `subscribe` pour `useSyncExternalStore`.
- La saisie d'un coup est une logique pure (`ui/table/interaction.ts`) : brouillon (carte, mode,
  cibles, carte nommée) → ce qu'il faut demander ensuite ; les planques partent à la dernière tape.
- Table (`ui/table/`) : la rue (`Street`) est le plateau et occupe l'écran ; les adversaires sont
  assis autour, dans l'ordre du tour (`seating.ts` → `Seats.tsx`). Une tape sur un joueur ouvre sa
  fiche (`PlayerSheet.tsx` : cartes jouées) ou, pendant le choix d'une cible, le désigne. Le dernier
  coup est posé en grand sur la rue (`story.ts`, logique pure → `TableStory.tsx`, Web Animations),
  puis rangé dans la défausse du joueur ; durées dans `config/ui.ts` (`TABLE_STORY`).
- Textes : tutoiement ; aucun accord de genre sur les joueurs (« hors jeu », « intouchable »,
  « ivre ») ; noms de bots sans article masculin (« de Le Kid » serait fautif). Typographie : espace
  insécable avant « : ; ! ? » et dans les guillemets, par `frenchSpaces()` (`ui/text/format.ts`)
  sur les textes calculés, `&nbsp;` dans le texte JSX ; les tests d'interface relisent la page
  (`pageSpacingFaults`, `ui/text/testing.ts`).
- Sauvegarde locale : clés `midi-pile:*` (`src/solo/storage.ts`), JSON versionné, ignoré s'il est
  abîmé. Tests d'interface : `happy-dom` + Testing Library, parties complètes jouées à l'écran ;
  `ui/table/testClient.ts` fournit des clients figés ou pilotés. happy-dom n'anime rien (pas de Web
  Animations, tailles nulles) : la carte posée s'y range par minuterie (faux minuteurs de Vitest).

### Protocole d'actions du moteur

`state.step` dit ce que la partie attend ; `actorsOf(state)` / `mustAct(view)` disent qui doit agir.

| Étape | Action attendue | Remarques |
|---|---|---|
| `newRound` | `startRound` | lancée par l'hôte (contrôleur solo ou serveur) |
| `newTurn` | `startTurn` | le joueur à qui passe le tour le commence (il a pu lire le coup précédent) : explosion, fin de protection, pioche. Midi tombe avant, sans attendre |
| `play` | `play { card, target?, targets?, guess?, cells?, mode? }` | joueur ivre : sans cible ni carte nommée |
| `guess` | `guess { guess }` | Pistolero / Duelliste ivre, après tirage public de la cible |
| `shoot` | `shoot { cells }` | exactement `shots` planques (connu du seul tireur) |
| `duel` | `react { reaction }` × 2 | `{kind:'time',ms}`, `{kind:'early'}`, `{kind:'timeout'}` (médiane) ; ordre libre |
| `hide` | `hide { cell }` | puis `newTurn` du joueur suivant |
| `gameOver` | aucune | |

- Une action refusée lève `RuleError` (`code` stable, `message` en français affichable).
- `applyAction` ne modifie jamais l'état reçu ; `applyActionInPlace` (simulation) le modifie.
- Événements : `to` absent = public, sinon réservé à ces places ; `eventsFor(events, seat)` filtre.
- Tests : `src/engine/testing.ts` (`scenario`, `run`, `randomAction`, `playRandomGame`).

## Règles du jeu (résumé)

Valeurs et rôles : 0 Hors-la-loi · 1 Pistolero · 2 Chasseur de primes · 3 Poseur de dynamite ·
4 Pisteur · 5 Barman · 6 Croque-mort · 7 Duelliste · 8 Tricheur · 9 Le Magot.

**Mise en place** : mélanger, retirer 1 carte face cachée (à 2 joueurs, aussi 3 face visible),
distribuer 1 carte par joueur, placer chaque joueur sur une planque au hasard. Le gagnant de la
manche précédente commence (première manche : premier joueur au hasard).

**Tour** : (1) les dynamites du joueur explosent ; (2) sa protection prend fin ; (3) il pioche ;
(4) il joue une de ses 2 cartes et résout l'effet ; (5) il choisit sa planque (grille 2 colonnes ×
N/2 lignes) et y reste caché jusqu'à son prochain tour.

**Fin de manche** : un seul survivant, ou pioche vide au début d'un tour (« Midi »). À Midi : si le
Hors-la-loi est en main d'un survivant, un Chasseur vivant ayant un contrat sur son porteur gagne
(« capture »), sinon le porteur gagne ; sinon la plus haute valeur gagne, puis la plus haute somme des
cartes défaussées pendant la manche.

**Score** : 3 pépites par manche gagnée ; objectif 10 (2 j), 8 (3 j), 7 (4 à 6 j).

**Ciblage** : une carte ciblée ne peut pas viser un joueur protégé ; sans cible possible, elle est
jouée sans effet.

| Carte | Effet |
|---|---|
| 0 Hors-la-loi | Gardé jusqu'à Midi : gagne (sauf capture). Joué : vole 1 pépite à un joueur. |
| 1 Pistolero | Nomme une carte (sauf Pistolero) chez un joueur. Bonne carte → tire sur kg planques, mauvaise → kb. Planque de la cible touchée : bonne carte → cible éliminée ; mauvaise → le tireur voit sa carte. Seul le tireur voit son nombre de tirs. Règle cachée « Magot lourd » : cible porteuse du Magot → +1 planque visée. |
| 2 Chasseur | Contrat secret sur un joueur : +1 pépite s'il est éliminé pendant la manche ; s'il porte le Hors-la-loi à Midi et que le Chasseur vit, le Chasseur gagne la manche. |
| 3 Dynamite | Piège en secret kd planques. Au début du prochain tour du poseur : chaque autre joueur non protégé caché dans la zone défausse sa carte et en pioche une. |
| 4 Pisteur | Au choix : regarder la carte de 2 joueurs, ou inspecter kins planques (désamorce la dynamite d'un autre joueur qui s'y trouve). |
| 5 Barman | Sert kbar planques : chaque adversaire non protégé caché là devient ivre (révèle publiquement carte haute 5-9 / basse 0-4 ; sa prochaine carte ciblée vise un adversaire au hasard). |
| 6 Croque-mort | Intouchable (dynamite comprise) jusqu'à son prochain tour. |
| 7 Duelliste | Dégainé contre un joueur (signal après 1 à 4 s, taper trop tôt = perdre). Score = temps − 30 ms × valeur de la carte gardée ; −60 ms si le duelliste annonce la bonne carte adverse. Plus petit score gagne. Perdant éliminé (4-6 j) ou blessé : défausse et repioche (2-3 j). Option : comparer chacun à sa propre médiane. Bots : N(250 ms, 40 ms). |
| 8 Tricheur | Échange sa carte avec celle d'un joueur. |
| 9 Le Magot | Celui qui le défausse, pour n'importe quelle raison, est éliminé. |

Les paramètres N, kg, kb, kd, kbar, kins, la composition de la pioche et les objectifs sont dans
`src/config/players.ts`.

## Interprétations validées par l'utilisateur (2026-12-04)

1. Planques secrètes (chacun ne voit que la sienne), partageables, placement initial indépendant au
   hasard ; on peut rester sur la même planque.
2. Tirs, Dynamite, Barman, Pisteur : choix libre de planques distinctes, pas forcément voisines.
3. Midi : vérifié au tout début du tour, avant l'explosion ; si l'explosion vide la pioche, Midi tombe
   avant la pioche du joueur actif.
4. Défausse forcée (dynamite, blessure) : pioche, sinon carte retirée face cachée, sinon la victime
   garde sa carte. Victimes résolues dans l'ordre du tour à partir du poseur. Poseur éliminé avant son
   tour → sa dynamite disparaît.
5. Cartes ciblées : Hors-la-loi, Pistolero, Chasseur, Pisteur « regarder », Duelliste, Tricheur ;
   jamais soi-même. Le Hors-la-loi peut viser un joueur sans pépite (ne vole rien).
6. Pisteur « regarder » : 2 joueurs distincts, ou 1 seul s'il n'y a qu'une cible possible.
   « Inspecter » : désamorce toute dynamite adverse dont la zone contient une planque inspectée ;
   ne révèle pas qui s'y cache.
7. Ivresse : dure jusqu'à ce que le joueur joue une carte ciblée (ou fin de manche) ; la cible est
   tirée au hasard parmi les adversaires ciblables et montrée avant qu'il nomme une carte / annonce.
8. Chasseur : prime payée dès l'élimination de la cible, même si le Chasseur est déjà éliminé ;
   plusieurs Chasseurs vivants sur le porteur du Hors-la-loi → départagés comme une fin de manche.
9. Pépites : vol et primes comptent tout de suite ; victoire vérifiée seulement en fin de manche ;
   plusieurs joueurs à l'objectif → le plus riche gagne ; égalité → une manche de plus.
10. Égalité à Midi : somme de toutes les cartes défaussées pendant la manche (forcées comprises) ;
    égalité persistante → tous les ex-aequo prennent 3 pépites ; la manche suivante commence par le
    premier d'entre eux dans l'ordre du tour (à partir du premier joueur de la manche précédente).
11. Duel : annonce obligatoire (0 à 9), connue du seul duelliste, sans lui dire si elle était juste ;
    double faux départ ou égalité parfaite → personne ne perd ; les deux duellistes voient leurs deux
    temps, les autres ne voient que le perdant.
12. Médiane : 20 derniers Dégainés du joueur ; 300 ms sans historique ; bots : 250 ms.
13. « Magot lourd » absent de l'écran Règles (à découvrir) ; le tireur voit seulement son nombre de
    tirs. Jouer le Magot volontairement est permis (élimination), avec confirmation dans l'interface.
14. « Capture » = un Chasseur vivant capture le porteur du Hors-la-loi à Midi.

**Qui voit quoi** :

| Carte | Public | Privé |
|---|---|---|
| Pistolero | cible, carte nommée, résultat (raté / touché, carte vue / éliminé) | nombre de tirs et planques visées (tireur) |
| Chasseur | qui l'a joué | la cible, jusqu'au paiement ou à la fin de manche |
| Dynamite | qui l'a posée ; zone révélée à l'explosion | la zone (poseur) |
| Pisteur | mode, joueurs regardés, désamorçage | cartes vues, planques inspectées |
| Barman | qui est ivre, carte haute ou basse | planques servies |
| Duelliste | adversaire, perdant, carte défaussée | annonce ; temps (aux deux duellistes) |
| Tricheur | qui échange avec qui | les cartes (aux deux joueurs) |

**Produit et outillage** : dépôt GitHub public `midi-pile` (compte de l'utilisateur), déployé dès la
fin de l'étape 4 ; connexion en ligne anonyme avec pseudo ; ajouts validés : sauvegarde locale de la
partie solo, écran « Règles », journal des événements, vibration au signal du Dégainé (Android) ;
La Planque sans chrono, validation automatique à la dernière tape.
