/**
 * Rythme de l'interface en solo, en millisecondes. Ce ne sont pas des règles du jeu : seulement
 * le temps laissé pour lire chaque coup des bots. Le bouton « Passer » les fait jouer tout de suite.
 */
export const PACING = {
  /** Avant qu'un bot joue sa carte (on lit le coup précédent pendant ce temps). */
  botPlayMs: 1300,
  /** Avant qu'un bot ivre nomme une carte. */
  botGuessMs: 900,
  /** Avant qu'un bot tire. */
  botShootMs: 900,
  /** Avant qu'un bot choisisse sa planque. */
  botHideMs: 600,
  /** Avant qu'un bot dégaine (son temps de réaction, lui, est tiré à part). */
  botReactMs: 300,
} as const;
