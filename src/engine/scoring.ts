/** Fin de manche (Midi ou dernier survivant), pépites et fin de partie. */
import { RULES } from '../config/players.ts';
import { CARD } from './cards.ts';
import { addNuggets, emit, roundOf, tableOf, type Ctx } from './context.ts';
import type { RoundEndReason, RoundResult, RoundState, Seat } from './types.ts';
import { at, cloneJson, range } from './util.ts';

function handValue(r: RoundState, seat: Seat): number {
  const hand = at(r.hands, seat);
  return hand.length === 0 ? -1 : Math.max(...hand);
}

function discardSum(r: RoundState, seat: Seat): number {
  return at(r.discards, seat).reduce<number>((sum, card) => sum + card, 0);
}

/**
 * Départage : plus haute valeur en main, puis plus haute somme des cartes défaussées
 * pendant la manche (forcées comprises). Égalité persistante : tous gagnent.
 */
export function bestOf(r: RoundState, seats: readonly Seat[]): Seat[] {
  const topValue = Math.max(...seats.map((s) => handValue(r, s)));
  let best = seats.filter((s) => handValue(r, s) === topValue);
  if (best.length > 1) {
    const topSum = Math.max(...best.map((s) => discardSum(r, s)));
    best = best.filter((s) => discardSum(r, s) === topSum);
  }
  return best;
}

export function endRound(ctx: Ctx, reason: RoundEndReason): void {
  const s = ctx.s;
  const r = roundOf(ctx);
  const n = s.players.length;
  const survivors = range(n).filter((seat) => at(r.alive, seat));

  let winners: Seat[];
  let capture = false;
  let outlawHolder: Seat | null = null;

  if (reason === 'lastStanding') {
    winners = survivors;
  } else {
    outlawHolder = survivors.find((seat) => at(r.hands, seat).includes(CARD.outlaw)) ?? null;
    if (outlawHolder !== null) {
      const holder = outlawHolder;
      const hunters = [
        ...new Set(
          r.contracts
            .filter((c) => c.target === holder && c.hunter !== holder && at(r.alive, c.hunter))
            .map((c) => c.hunter),
        ),
      ].sort((a, b) => a - b);
      if (hunters.length > 0) {
        winners = bestOf(r, hunters);
        capture = true;
      } else {
        winners = [holder];
      }
    } else {
      winners = bestOf(r, survivors);
    }
  }

  for (const seat of winners) addNuggets(ctx, seat, RULES.roundWinNuggets);

  const result: RoundResult = {
    number: r.number,
    reason,
    winners: [...winners],
    capture,
    outlawHolder,
    hands: range(n).map((seat) => (at(r.alive, seat) ? [...at(r.hands, seat)] : [])),
    contracts: cloneJson(r.contracts),
  };
  s.lastRound = result;
  ctx.roundEnded = true;
  emit(ctx, { type: 'roundEnded', result: cloneJson(result), nuggets: [...s.nuggets] });

  const target = tableOf(ctx).targetNuggets;
  const richest = Math.max(...s.nuggets);
  const leaders = range(n).filter((seat) => at(s.nuggets, seat) === richest);
  if (richest >= target && leaders.length === 1) {
    const winner = at(leaders, 0);
    s.winner = winner;
    s.step = { kind: 'gameOver' };
    emit(ctx, { type: 'gameEnded', winner, nuggets: [...s.nuggets] });
    return;
  }
  s.step = { kind: 'newRound' };
}
