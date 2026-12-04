/**
 * Outils de test : construire directement une situation de jeu précise.
 * Réservé aux tests (moteur, bots), jamais utilisé par l'application.
 */
import { applyAction } from './apply.ts';
import { ALL_CARDS, CARD, type Card } from './cards.ts';
import { nextFloat, nextInt, nextNormal, pickOne, sampleDistinct, seedRng, type RngState } from './rng.ts';
import { createGame } from './setup.ts';
import { isValidGuess, needsGuess, targetableSeats, trackerLookCount } from './targeting.ts';
import type {
  Action,
  Contract,
  Dynamite,
  EventType,
  GameEvent,
  GameOptions,
  GameState,
  PlayerView,
  Reaction,
  Seat,
} from './types.ts';
import { at, range } from './util.ts';
import { actorsOf, viewFor } from './view.ts';

export interface Scenario {
  players: number;
  /** Main de chaque joueur ; le joueur actif a déjà pioché (2 cartes). */
  hands: Card[][];
  current?: Seat;
  /** Pioche restante (on pioche la dernière carte). Par défaut : 6 Barmans. */
  deck?: Card[];
  setAside?: Card | null;
  faceUp?: Card[];
  /** Par défaut, le joueur i est caché dans la planque i. */
  hideouts?: number[];
  nuggets?: number[];
  protected?: Seat[];
  drunk?: Seat[];
  dynamites?: Dynamite[];
  contracts?: Contract[];
  discards?: Card[][];
  alive?: boolean[];
  bots?: boolean[];
  options?: Partial<GameOptions>;
  reactionHistory?: number[][];
  seed?: string;
}

export function scenario(sc: Scenario): GameState {
  const n = sc.players;
  const state = createGame(
    {
      players: range(n).map((i) => ({ name: `J${i + 1}`, bot: sc.bots?.[i] ?? false })),
      ...(sc.options ? { options: sc.options } : {}),
      ...(sc.reactionHistory ? { reactionHistory: sc.reactionHistory } : {}),
    },
    sc.seed ?? 'test',
  );
  const current = sc.current ?? 0;
  state.round = {
    number: 1,
    deck: [...(sc.deck ?? [5, 5, 5, 5, 5, 5])],
    setAside: sc.setAside === undefined ? 4 : sc.setAside,
    faceUp: [...(sc.faceUp ?? [])],
    hands: sc.hands.map((h) => [...h]),
    discards: range(n).map((i) => [...(sc.discards?.[i] ?? [])]),
    alive: range(n).map((i) => sc.alive?.[i] ?? true),
    hideouts: sc.hideouts ? [...sc.hideouts] : range(n),
    protected: range(n).map((i) => sc.protected?.includes(i) ?? false),
    drunk: range(n).map((i) => sc.drunk?.includes(i) ?? false),
    drunkReveal: range(n).map(() => null),
    dynamites: (sc.dynamites ?? []).map((d) => ({ owner: d.owner, cells: [...d.cells] })),
    contracts: (sc.contracts ?? []).map((c) => ({ ...c })),
    starter: current,
    current,
    turn: 1,
  };
  if (sc.nuggets) state.nuggets = [...sc.nuggets];
  state.step = { kind: 'play', seat: current };
  return state;
}

/** Applique une suite d'actions et cumule les événements. */
export function run(state: GameState, ...actions: Action[]): { state: GameState; events: GameEvent[] } {
  let current = state;
  const events: GameEvent[] = [];
  for (const action of actions) {
    const result = applyAction(current, action);
    current = result.state;
    events.push(...result.events);
  }
  return { state: current, events };
}

export function eventsOfType<T extends EventType>(
  events: readonly GameEvent[],
  type: T,
): Extract<GameEvent, { type: T }>[] {
  return events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
}

export function firstEvent<T extends EventType>(
  events: readonly GameEvent[],
  type: T,
): Extract<GameEvent, { type: T }> | undefined {
  return eventsOfType(events, type)[0];
}

// ---------------------------------------------------------------------------
// Joueur aléatoire (ne lit que sa vue) et parties aléatoires, pour les tests d'invariants.
// ---------------------------------------------------------------------------

/** Une action légale tirée au hasard à partir de la seule vue du joueur. */
export function randomAction(view: PlayerView, rng: RngState): Action {
  const me = view.seat;
  const step = view.step;
  const table = view.table;
  const cells = (k: number) => sampleDistinct(rng, range(table.hideouts), k);
  switch (step.kind) {
    case 'newTurn':
      return { type: 'startTurn', seat: me };
    case 'play': {
      const nonLoot = view.hand.filter((c) => c !== CARD.loot);
      const card = nonLoot.length > 0 && nextFloat(rng) < 0.97 ? pickOne(rng, nonLoot) : pickOne(rng, view.hand);
      const drunk = at(view.players, me).drunk;
      const candidates = targetableSeats(view.players, me);
      const base = { type: 'play' as const, seat: me, card };
      switch (card) {
        case CARD.dynamiter:
          return { ...base, cells: cells(table.dynamiteZone) };
        case CARD.barman:
          return { ...base, cells: cells(table.barmanServes) };
        case CARD.undertaker:
        case CARD.loot:
          return base;
        case CARD.tracker:
          if (nextFloat(rng) < 0.5) return { ...base, mode: 'inspect', cells: cells(table.trackerInspects) };
          if (drunk || candidates.length === 0) return { ...base, mode: 'look' };
          return { ...base, mode: 'look', targets: sampleDistinct(rng, candidates, trackerLookCount(candidates.length)) };
        default: {
          if (drunk || candidates.length === 0) return base;
          const target = pickOne(rng, candidates);
          if (needsGuess(card)) {
            return { ...base, target, guess: pickOne(rng, ALL_CARDS.filter((c) => isValidGuess(card, c))) };
          }
          return { ...base, target };
        }
      }
    }
    case 'guess': {
      const card = step.card;
      return { type: 'guess', seat: me, guess: pickOne(rng, ALL_CARDS.filter((c) => isValidGuess(card, c))) };
    }
    case 'shoot':
      return { type: 'shoot', seat: me, cells: cells(step.shots ?? 0) };
    case 'duel': {
      const x = nextFloat(rng);
      const reaction: Reaction =
        x < 0.1
          ? { kind: 'early' }
          : x < 0.2
            ? { kind: 'timeout' }
            : { kind: 'time', ms: Math.max(0, nextNormal(rng, 250, 60)) };
      return { type: 'react', seat: me, reaction };
    }
    case 'hide':
      return { type: 'hide', seat: me, cell: nextInt(rng, table.hideouts) };
    default:
      throw new Error('Aucune action attendue de ce joueur');
  }
}

export interface RandomGameOptions {
  maxActions?: number;
  options?: Partial<GameOptions>;
  /** Appelé après chaque action acceptée. */
  onStep?: (after: GameState, events: GameEvent[], action: Action, before: GameState) => void;
}

/** Joue une partie complète avec des joueurs aléatoires (un sur deux est un bot). */
export function playRandomGame(
  players: number,
  seed: string,
  opts: RandomGameOptions = {},
): { final: GameState; actions: Action[] } {
  const rng = seedRng(`joueurs-${seed}`);
  let state = createGame(
    {
      players: range(players).map((i) => ({ name: `J${i + 1}`, bot: i % 2 === 1 })),
      ...(opts.options ? { options: opts.options } : {}),
    },
    seed,
  );
  const actions: Action[] = [];
  const max = opts.maxActions ?? 20_000;
  while (state.step.kind !== 'gameOver' && actions.length < max) {
    const action: Action =
      state.step.kind === 'newRound'
        ? { type: 'startRound' }
        : randomAction(viewFor(state, pickOne(rng, actorsOf(state))), rng);
    const { state: next, events } = applyAction(state, action);
    opts.onStep?.(next, events, action, state);
    state = next;
    actions.push(action);
  }
  return { final: state, actions };
}
