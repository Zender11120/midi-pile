# Midi pile

Jeu de cartes western pour téléphone, inspiré de *Love Letter*, avec deux mini-jeux tactiles :
**La Planque** (où se cacher, où tirer, où piéger) et **Le Dégainé** (dégainer le plus vite
possible quand « PAN ! » s'affiche).

▶ **Jouer : <https://zender11120.github.io/midi-pile/>**

- De 2 à 6 joueurs. Pour l'instant : **solo contre 1 à 5 bots**, sans serveur ni compte. Le
  multijoueur en ligne (chacun sur son téléphone, en asynchrone) viendra ensuite.
- Application web installable (PWA) : une fois ouverte, elle marche hors connexion.
- Gratuit et sans publicité. En solo, rien ne quitte ton téléphone : la partie est sauvegardée
  dans le navigateur.

## L'installer sur son téléphone

- **Android (Chrome)** : ouvrir le lien, menu ⋮ → « Installer l'application ».
- **iPhone (Safari)** : ouvrir le lien, bouton Partager → « Sur l'écran d'accueil ».

## Les règles en bref

Chacun a une carte en main. À son tour, on pioche, on joue l'une de ses deux cartes, puis on
choisit sa planque dans la rue. La manche se termine quand il ne reste qu'un survivant, ou à Midi
(pioche vide) : la plus haute carte l'emporte… sauf si quelqu'un garde le Hors-la-loi. Chaque
manche gagnée rapporte 3 pépites. Les règles complètes sont dans le jeu (écran « Règles »).

## Limites connues

- **Le temps de réaction du Dégainé n'est pas protégé contre la triche** : il est mesuré sur le
  téléphone du joueur, qui pourrait envoyer un faux temps avec un navigateur modifié. Aucun
  anti-triche n'est prévu.
- La précision de ce temps dépend du téléphone (fréquence de l'écran, délai du tactile) : quelques
  millisecondes d'écart d'un appareil à l'autre.
- La vibration au signal du Dégainé ne marche que sur Android (Safari sur iPhone ne la permet pas).
- La partie solo est gardée dans le navigateur : effacer les données du site la supprime.

## Développement

Prérequis : Node.js ≥ 22.18 (la simulation exécute directement le TypeScript).

| Commande | Effet |
|---|---|
| `npm install` | installe les dépendances |
| `npm run dev` | serveur de développement |
| `npm run check` | typage + tests |
| `npm run build` | version de production dans `dist/` (servie sous `/midi-pile/`) |
| `npm run preview` | sert cette version de production en local |
| `npm run sim` | simulation de parties entre bots |
| `npm run icons` | régénère les icônes à partir de `public/icon.svg` |

Chaque envoi sur `main` est vérifié (typage + tests), construit et publié sur GitHub Pages
(`.github/workflows/deploy.yml`). Architecture et règles détaillées : `CLAUDE.md` ; avancement et
vérifications : `PROGRESS.md`.

Outils libres et gratuits : TypeScript, React, Vite, Vitest, vite-plugin-pwa. Polices du système,
dessins en CSS et SVG faits maison, emoji du système.
