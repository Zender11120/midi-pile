/**
 * Types du moteur. Tout l'état est du JSON pur (nombres, chaînes, booléens, null, tableaux,
 * objets simples) : il se sérialise tel quel en base et se rejoue à l'identique.
 */
import type { TableSetup } from '../config/players.ts';
import type { Card } from './cards.ts';
import type { RngState } from './rng.ts';

/** Un joueur est désigné par sa place à table : 0 à n-1, dans l'ordre du tour. */
export type Seat = number;

export interface PlayerInfo {
  readonly name: string;
  readonly bot: boolean;
}

/** `raw` : temps de réaction bruts ; `median` : chacun comparé à sa propre médiane. */
export type DuelMode = 'raw' | 'median';

export interface GameOptions {
  readonly duelMode: DuelMode;
}

export interface GameConfig {
  readonly players: readonly PlayerInfo[];
  readonly options?: Partial<GameOptions>;
  /** Derniers temps de réaction connus de chaque joueur (ms), pour sa médiane. */
  readonly reactionHistory?: readonly (readonly number[])[];
}

export type TrackerMode = 'look' | 'inspect';

export interface Dynamite {
  owner: Seat;
  cells: number[];
}

export interface Contract {
  hunter: Seat;
  target: Seat;
  paid: boolean;
}

/** Réponse à un Dégainé : temps mesuré, faux départ, ou délai dépassé (médiane du joueur). */
export type Reaction = { kind: 'time'; ms: number } | { kind: 'early' } | { kind: 'timeout' };

/** Ce que la partie attend maintenant. */
export type Step =
  | { kind: 'newRound' }
  /**
   * Le tour passe à ce joueur : il valide quand il a lu le coup précédent, puis son tour commence
   * (explosion de ses dynamites, fin de sa protection, pioche).
   */
  | { kind: 'newTurn'; seat: Seat }
  | { kind: 'play'; seat: Seat }
  /** Joueur ivre : sa cible vient d'être tirée au hasard, il doit maintenant nommer une carte. */
  | { kind: 'guess'; seat: Seat; card: Card; target: Seat }
  | { kind: 'shoot'; seat: Seat; target: Seat; guess: Card; shots: number }
  | {
      kind: 'duel';
      attacker: Seat;
      defender: Seat;
      guess: Card;
      /** [duelliste, adversaire] ; null tant que le joueur n'a pas dégainé. */
      reactions: [Reaction | null, Reaction | null];
    }
  | { kind: 'hide'; seat: Seat }
  | { kind: 'gameOver' };

export interface RoundState {
  number: number;
  /** Pioche : on pioche la dernière carte du tableau. */
  deck: Card[];
  /** Carte retirée face cachée (null une fois piochée). */
  setAside: Card | null;
  /** Cartes retirées face visible (2 joueurs). */
  faceUp: Card[];
  hands: Card[][];
  /** Toutes les cartes défaussées par chaque joueur pendant la manche, jouées ou forcées. */
  discards: Card[][];
  alive: boolean[];
  /** Planque de chaque joueur (0 à N-1), secrète. */
  hideouts: number[];
  protected: boolean[];
  drunk: boolean[];
  /** Révélation publique faite quand le joueur a été servi : true = haute, false = basse. */
  drunkReveal: (boolean | null)[];
  dynamites: Dynamite[];
  contracts: Contract[];
  starter: Seat;
  current: Seat;
  /** Nombre de tours commencés dans la manche. */
  turn: number;
}

export type RoundEndReason = 'midi' | 'lastStanding';

export interface RoundResult {
  number: number;
  reason: RoundEndReason;
  winners: Seat[];
  /** Vrai si un Chasseur a capturé le porteur du Hors-la-loi à Midi. */
  capture: boolean;
  outlawHolder: Seat | null;
  /** Mains révélées en fin de manche (vide pour un joueur éliminé). */
  hands: Card[][];
  contracts: Contract[];
}

export interface GameState {
  v: 1;
  players: PlayerInfo[];
  options: GameOptions;
  rng: RngState;
  /** Pépites de chaque joueur. */
  nuggets: number[];
  /** Derniers temps de réaction de chaque joueur (ms), fenêtre glissante. */
  reactionHistory: number[][];
  /** Manche en cours, ou dernière manche jouée. */
  round: RoundState | null;
  lastRound: RoundResult | null;
  step: Step;
  winner: Seat | null;
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export interface PlayAction {
  readonly type: 'play';
  readonly seat: Seat;
  readonly card: Card;
  /** Hors-la-loi, Pistolero, Chasseur, Duelliste, Tricheur (absent si le joueur est ivre). */
  readonly target?: Seat;
  /** Pisteur en mode « regarder ». */
  readonly targets?: readonly Seat[];
  /** Pistolero (sauf 1) et Duelliste : carte nommée chez la cible. */
  readonly guess?: Card;
  /** Dynamite, Barman, Pisteur en mode « inspecter ». */
  readonly cells?: readonly number[];
  readonly mode?: TrackerMode;
}

export type Action =
  | { readonly type: 'startRound' }
  /** Le joueur à qui passe le tour le commence. */
  | { readonly type: 'startTurn'; readonly seat: Seat }
  | PlayAction
  | { readonly type: 'guess'; readonly seat: Seat; readonly guess: Card }
  | { readonly type: 'shoot'; readonly seat: Seat; readonly cells: readonly number[] }
  | { readonly type: 'react'; readonly seat: Seat; readonly reaction: Reaction }
  | { readonly type: 'hide'; readonly seat: Seat; readonly cell: number };

// ---------------------------------------------------------------------------
// Événements : `to` absent = public ; sinon seuls ces joueurs le voient.
// ---------------------------------------------------------------------------

export type EliminationCause = 'shot' | 'loot' | 'duel';
export type ForcedDiscardCause = 'dynamite' | 'duel';
export type DrawSource = 'deck' | 'setAside';
export type ShotOutcome = 'miss' | 'seen' | 'kill';

export type EventBody =
  | { type: 'roundStarted'; round: number; starter: Seat; faceUp: Card[]; deckCount: number }
  | { type: 'dealt'; seat: Seat; card: Card }
  | { type: 'placed'; seat: Seat; cell: number }
  | { type: 'turnStarted'; seat: Seat; turn: number }
  | { type: 'protectionEnded'; seat: Seat }
  | { type: 'drew'; seat: Seat; deckCount: number }
  | { type: 'drewCard'; seat: Seat; card: Card }
  | {
      type: 'played';
      seat: Seat;
      card: Card;
      target?: Seat;
      targets?: Seat[];
      guess?: Card;
      mode?: TrackerMode;
      drunk?: boolean;
    }
  | { type: 'noEffect'; seat: Seat; card: Card }
  | { type: 'drunkAim'; seat: Seat; targets: Seat[] }
  | { type: 'guessNamed'; seat: Seat; target: Seat; guess: Card }
  | { type: 'stole'; thief: Seat; victim: Seat; amount: number }
  | { type: 'shotsGranted'; seat: Seat; shots: number }
  | { type: 'shotsFired'; seat: Seat; cells: number[] }
  | { type: 'shotResult'; shooter: Seat; target: Seat; outcome: ShotOutcome }
  | { type: 'cardSeen'; seat: Seat; target: Seat; card: Card }
  | { type: 'contractSigned'; hunter: Seat; target: Seat }
  | { type: 'dynamitePlanted'; owner: Seat; cells: number[] }
  | { type: 'dynamiteExploded'; owner: Seat; cells: number[]; victims: Seat[] }
  | { type: 'dynamiteDefused'; by: Seat; owner: Seat }
  | { type: 'dynamiteRemoved'; owner: Seat }
  | { type: 'inspected'; seat: Seat; cells: number[] }
  | { type: 'served'; seat: Seat; cells: number[] }
  | { type: 'gotDrunk'; seat: Seat; high: boolean }
  | { type: 'duelGuess'; seat: Seat; guess: Card }
  | { type: 'reacted'; seat: Seat }
  | {
      type: 'duelTimes';
      attacker: Seat;
      defender: Seat;
      /** Temps retenus (ms) ; null = faux départ. */
      times: [number | null, number | null];
      /** Vrai quand le temps retenu est la médiane du joueur (délai dépassé). */
      timedOut: [boolean, boolean];
    }
  | { type: 'duelResult'; attacker: Seat; defender: Seat; loser: Seat | null }
  | { type: 'cardsSwapped'; seat: Seat; target: Seat; seatGot: Card; targetGot: Card }
  | { type: 'forcedDiscard'; seat: Seat; card: Card; cause: ForcedDiscardCause }
  | { type: 'nothingToDraw'; seat: Seat; cause: ForcedDiscardCause }
  | { type: 'redrew'; seat: Seat; from: DrawSource }
  | { type: 'redrewCard'; seat: Seat; card: Card }
  | { type: 'eliminated'; seat: Seat; cause: EliminationCause; revealed: Card[] }
  | { type: 'bountyPaid'; hunter: Seat; target: Seat; amount: number }
  | { type: 'hidden'; seat: Seat }
  | { type: 'hideoutChosen'; seat: Seat; cell: number }
  | { type: 'roundEnded'; result: RoundResult; nuggets: number[] }
  | { type: 'gameEnded'; winner: Seat; nuggets: number[] };

export type GameEvent = EventBody & { readonly to?: readonly Seat[] };

export type EventType = EventBody['type'];

// ---------------------------------------------------------------------------
// Vue d'un joueur (tout ce qu'il a le droit de voir, rien d'autre)
// ---------------------------------------------------------------------------

export interface PublicPlayer {
  seat: Seat;
  name: string;
  bot: boolean;
  nuggets: number;
  alive: boolean;
  protected: boolean;
  drunk: boolean;
  drunkReveal: 'high' | 'low' | null;
  handCount: number;
  discards: Card[];
  /** Le joueur a une dynamite posée (la zone reste secrète). */
  pendingDynamite: boolean;
}

export type StepView =
  | { kind: 'newRound' }
  | { kind: 'gameOver' }
  | { kind: 'newTurn'; seat: Seat }
  | { kind: 'play'; seat: Seat }
  | { kind: 'guess'; seat: Seat; card: Card; target: Seat }
  /** `shots` n'est connu que du tireur (null pour les autres). */
  | { kind: 'shoot'; seat: Seat; target: Seat; guess: Card; shots: number | null }
  /** `guess` n'est connu que du duelliste (null pour les autres). */
  | { kind: 'duel'; attacker: Seat; defender: Seat; reacted: [boolean, boolean]; guess: Card | null }
  | { kind: 'hide'; seat: Seat };

export interface RoundView {
  number: number;
  starter: Seat;
  current: Seat;
  turn: number;
  deckCount: number;
  setAsideAvailable: boolean;
  faceUp: Card[];
}

export interface PlayerView {
  seat: Seat;
  options: GameOptions;
  table: TableSetup;
  players: PublicPlayer[];
  round: RoundView | null;
  hand: Card[];
  hideout: number | null;
  /** Zone de ma dynamite posée, si j'en ai une. */
  myDynamite: number[] | null;
  myContracts: { target: Seat; paid: boolean }[];
  step: StepView;
  lastRound: RoundResult | null;
  winner: Seat | null;
}
