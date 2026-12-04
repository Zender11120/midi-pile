/**
 * Rythme de l'interface en solo, en millisecondes. Ce ne sont pas des règles du jeu : seulement
 * le temps laissé pour voir et lire chaque coup des bots. Le bouton « Passer » les fait jouer tout
 * de suite ; une tape sur la carte posée sur la table la range aussitôt.
 */
export const PACING = {
  /**
   * Avant qu'un bot commence son tour (comme un joueur qui valide) : le coup précédent reste posé
   * sur la table pendant ce temps, pour qu'on ait le temps de le lire.
   */
  botTurnMs: 3000,
  /** Avant qu'un bot joue sa carte, une fois son tour commencé. */
  botPlayMs: 1300,
  /** Avant qu'un bot ivre nomme une carte. */
  botGuessMs: 900,
  /** Avant qu'un bot tire. */
  botShootMs: 900,
  /** Avant qu'un bot choisisse sa planque. */
  botHideMs: 700,
  /** Avant qu'un bot dégaine (son temps de réaction, lui, est tiré à part). */
  botReactMs: 300,
} as const;

/**
 * La carte jouée, posée en grand au milieu de la rue jusqu'à ce que le tour passe, puis rangée
 * dans la défausse du joueur.
 */
export const TABLE_STORY = {
  /** Arrivée depuis la place du joueur. */
  enterMs: 300,
  /**
   * Temps de lecture quand la carte ne peut pas attendre le tour suivant : la manche finit sur ce
   * coup (le bilan s'affiche ensuite), ou je dois choisir ma planque. Relancé à chaque nouvelle ligne.
   */
  holdMs: 2500,
  /** Départ vers la défausse du joueur. */
  exitMs: 350,
} as const;
