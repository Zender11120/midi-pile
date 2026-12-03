/**
 * Outils de test : construire directement une situation de jeu précise.
 * Réservé aux tests (moteur, bots), jamais utilisé par l'application.
 */
import type { Card } from './cards.ts';
import { applyAction } from './apply.ts';
import { createGame } from './setup.ts';
import type { Action, Contract, Dynamite, GameEvent, GameOptions, GameState, EventType, Seat } from './types.ts';
import { range } from './util.ts';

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
