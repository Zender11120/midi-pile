/**
 * Paramètres de Midi pile.
 * C'est le SEUL endroit où ces chiffres sont écrits : moteur, bots, interface et
 * simulation les lisent ici, jamais en dur ailleurs.
 */
import type { Role } from '../engine/cards.ts';

export type PlayerCount = 2 | 3 | 4 | 5 | 6;

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;

export interface TableSetup {
  readonly playerCount: PlayerCount;
  /** N : nombre de planques de la rue. */
  readonly hideouts: number;
  /** La rue est une grille de 2 colonnes × N/2 lignes. */
  readonly columns: number;
  readonly rows: number;
  /** kg : planques visées par le Pistolero quand il nomme la bonne carte. */
  readonly shotsRightGuess: number;
  /** kb : planques visées par le Pistolero quand il se trompe. */
  readonly shotsWrongGuess: number;
  /** kd : taille de la zone piégée par le Poseur de dynamite. */
  readonly dynamiteZone: number;
  /** kbar : planques servies par le Barman. */
  readonly barmanServes: number;
  /** kins : planques inspectées par le Pisteur. */
  readonly trackerInspects: number;
  /** Composition de la pioche. */
  readonly deck: Readonly<Record<Role, number>>;
  /** Cartes retirées face cachée en début de manche. */
  readonly removedFaceDown: number;
  /** Cartes retirées face visible en début de manche (seulement à 2 joueurs). */
  readonly removedFaceUp: number;
  /** Pépites nécessaires pour gagner la partie. */
  readonly targetNuggets: number;
  /** Sort du perdant d'un Dégainé : blessé à 2-3 joueurs, éliminé de 4 à 6. */
  readonly duelLoser: 'wounded' | 'eliminated';
}

const DECK_2_3: Readonly<Record<Role, number>> = {
  outlaw: 1,
  gunslinger: 4,
  bountyHunter: 1,
  dynamiter: 2,
  tracker: 2,
  barman: 2,
  undertaker: 2,
  duelist: 2,
  cheater: 1,
  loot: 1,
};

const DECK_4: Readonly<Record<Role, number>> = {
  ...DECK_2_3,
  gunslinger: 5,
  tracker: 3,
  barman: 3,
  undertaker: 3,
};

const DECK_5: Readonly<Record<Role, number>> = {
  outlaw: 1,
  gunslinger: 7,
  bountyHunter: 2,
  dynamiter: 3,
  tracker: 4,
  barman: 4,
  undertaker: 3,
  duelist: 3,
  cheater: 2,
  loot: 1,
};

const DECK_6: Readonly<Record<Role, number>> = {
  outlaw: 1,
  gunslinger: 8,
  bountyHunter: 2,
  dynamiter: 4,
  tracker: 4,
  barman: 4,
  undertaker: 4,
  duelist: 4,
  cheater: 2,
  loot: 1,
};

function setup(
  playerCount: PlayerCount,
  hideouts: number,
  shotsRightGuess: number,
  shotsWrongGuess: number,
  dynamiteZone: number,
  barmanServes: number,
  trackerInspects: number,
  deck: Readonly<Record<Role, number>>,
  targetNuggets: number,
): TableSetup {
  return {
    playerCount,
    hideouts,
    columns: 2,
    rows: hideouts / 2,
    shotsRightGuess,
    shotsWrongGuess,
    dynamiteZone,
    barmanServes,
    trackerInspects,
    deck,
    removedFaceDown: 1,
    removedFaceUp: playerCount === 2 ? 3 : 0,
    targetNuggets,
    duelLoser: playerCount <= 3 ? 'wounded' : 'eliminated',
  };
}

/** Tableau de la spec : N, kg, kb, kd, kbar, kins, pioche, objectif. */
export const TABLE_SETUPS: Readonly<Record<PlayerCount, TableSetup>> = {
  2: setup(2, 6, 3, 2, 3, 3, 2, DECK_2_3, 10),
  3: setup(3, 6, 5, 2, 3, 3, 2, DECK_2_3, 8),
  4: setup(4, 6, 5, 2, 3, 3, 2, DECK_4, 7),
  5: setup(5, 6, 4, 2, 3, 2, 2, DECK_5, 7),
  6: setup(6, 8, 6, 3, 3, 2, 3, DECK_6, 7),
};

export function isPlayerCount(n: number): n is PlayerCount {
  return Number.isInteger(n) && n >= MIN_PLAYERS && n <= MAX_PLAYERS;
}

export function tableSetup(playerCount: number): TableSetup {
  if (!isPlayerCount(playerCount)) {
    throw new RangeError(`Nombre de joueurs invalide : ${playerCount} (2 à 6)`);
  }
  return TABLE_SETUPS[playerCount];
}

export function deckSize(table: TableSetup): number {
  return Object.values(table.deck).reduce((sum, n) => sum + n, 0);
}

/** Règles chiffrées communes à toutes les tables. */
export const RULES = {
  /** Pépites gagnées par le vainqueur d'une manche. */
  roundWinNuggets: 3,
  /** Pépites versées au Chasseur quand sa cible est éliminée. */
  bountyNuggets: 1,
  /** Pépites volées par le Hors-la-loi joué. */
  outlawSteal: 1,
  /** Carte « haute » révélée par l'ivresse : valeur ≥ 5 (5-9), sinon « basse » (0-4). */
  highCardMin: 5,
  /** Planque supplémentaire visée quand la cible du Pistolero porte le Magot (règle cachée). */
  heavyLootExtraShots: 1,
  duel: {
    /** Bonus de score par point de valeur de la carte gardée en main. */
    msPerCardValue: 30,
    /** Bonus du duelliste qui annonce correctement la carte adverse. */
    rightGuessBonusMs: 60,
    /** Délai aléatoire avant le signal du Dégainé. */
    signalDelayMinMs: 1000,
    signalDelayMaxMs: 4000,
    /** Temps de réaction maximal enregistré (au-delà, plafonné). */
    maxReactionMs: 5000,
    /** Temps de réaction des bots : loi normale. */
    botReactionMeanMs: 250,
    botReactionSdMs: 40,
    /** Médiane utilisée pour un bot (option médiane). */
    botMedianMs: 250,
    /** Médiane d'un humain sans historique. */
    defaultMedianMs: 300,
    /** Nombre de Dégainés pris en compte dans la médiane d'un joueur. */
    medianWindow: 20,
    /** Délai de réponse au Dégainé en ligne avant d'utiliser la médiane du joueur. */
    responseTimeoutHours: 24,
  },
} as const;
