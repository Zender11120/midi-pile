/** Contexte d'application d'une action : l'état (muté sur place) et les événements produits. */
import { tableSetup, type TableSetup } from '../config/players.ts';
import { RuleError } from './errors.ts';
import type { EventBody, GameEvent, GameState, RoundState, Seat, Step } from './types.ts';
import { at } from './util.ts';

export interface Ctx {
  readonly s: GameState;
  readonly events: GameEvent[];
  /** Passe à vrai dès que la manche se termine pendant l'action en cours. */
  roundEnded: boolean;
}

export function createCtx(s: GameState): Ctx {
  return { s, events: [], roundEnded: false };
}

export function emit(ctx: Ctx, body: EventBody, to?: readonly Seat[]): void {
  ctx.events.push(to === undefined ? body : { ...body, to: [...to] });
}

export function roundOf(ctx: Ctx): RoundState {
  const round = ctx.s.round;
  if (round === null) throw new Error('Aucune manche en cours');
  return round;
}

export function tableOf(ctx: Ctx): TableSetup {
  return tableSetup(ctx.s.players.length);
}

/** Vérifie que la partie attend bien ce type d'action et renvoie l'étape typée. */
export function expectStep<K extends Step['kind']>(ctx: Ctx, kind: K): Extract<Step, { kind: K }> {
  const step = ctx.s.step;
  if (step.kind !== kind) {
    throw new RuleError('wrong-step', 'Cette action n’est pas possible à ce moment de la partie.');
  }
  return step as Extract<Step, { kind: K }>;
}

export function expectSeat(expected: Seat, actual: Seat): void {
  if (expected !== actual) throw new RuleError('not-your-turn', 'Ce n’est pas à toi de jouer.');
}

export function addNuggets(ctx: Ctx, seat: Seat, delta: number): void {
  ctx.s.nuggets[seat] = at(ctx.s.nuggets, seat) + delta;
}
