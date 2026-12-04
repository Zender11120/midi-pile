/**
 * Déroulé du tour : le tour passe au joueur suivant, qui le commence quand il a lu le coup
 * précédent ; début de tour, défausses forcées, éliminations, planque, tour suivant.
 */
import { RULES } from '../config/players.ts';
import { CARD, type Card } from './cards.ts';
import { addNuggets, emit, expectSeat, expectStep, roundOf, tableOf, type Ctx } from './context.ts';
import { RuleError } from './errors.ts';
import { endRound } from './scoring.ts';
import type {
  DrawSource,
  Dynamite,
  EliminationCause,
  ForcedDiscardCause,
  RoundState,
  Seat,
} from './types.ts';
import { at, isInt, popLast } from './util.ts';

export function nextAliveSeat(r: RoundState, from: Seat): Seat {
  const n = r.alive.length;
  for (let k = 1; k <= n; k++) {
    const seat = (from + k) % n;
    if (at(r.alive, seat)) return seat;
  }
  throw new Error('Aucun joueur vivant');
}

/**
 * Le tour passe à ce joueur : Midi si la pioche est vide (rien ne se passe avant le début du tour) ;
 * sinon la partie attend qu'il commence son tour.
 */
export function offerTurn(ctx: Ctx, seat: Seat): void {
  const r = roundOf(ctx);
  r.current = seat;
  if (r.deck.length === 0) {
    endRound(ctx, 'midi');
    return;
  }
  ctx.s.step = { kind: 'newTurn', seat };
}

/** Le joueur à qui le tour est passé le commence. */
export function handleStartTurn(ctx: Ctx, seat: Seat): void {
  const step = expectStep(ctx, 'newTurn');
  expectSeat(step.seat, seat);
  beginTurn(ctx, seat);
}

/**
 * Début du tour : (1) explosion des dynamites du joueur ; (2) fin de sa protection ; Midi si
 * l'explosion a vidé la pioche ; (3) pioche.
 */
function beginTurn(ctx: Ctx, seat: Seat): void {
  const r = roundOf(ctx);
  r.turn += 1;
  emit(ctx, { type: 'turnStarted', seat, turn: r.turn });

  for (const dynamite of r.dynamites.filter((d) => d.owner === seat)) {
    explodeDynamite(ctx, dynamite);
    if (ctx.roundEnded) return;
  }

  if (at(r.protected, seat)) {
    r.protected[seat] = false;
    emit(ctx, { type: 'protectionEnded', seat });
  }

  if (r.deck.length === 0) {
    endRound(ctx, 'midi');
    return;
  }
  const card = popLast(r.deck);
  at(r.hands, seat).push(card);
  emit(ctx, { type: 'drew', seat, deckCount: r.deck.length });
  emit(ctx, { type: 'drewCard', seat, card }, [seat]);
  ctx.s.step = { kind: 'play', seat };
}

function explodeDynamite(ctx: Ctx, dynamite: Dynamite): void {
  const r = roundOf(ctx);
  r.dynamites = r.dynamites.filter((d) => d !== dynamite);
  const n = r.alive.length;
  const victims: Seat[] = [];
  for (let k = 1; k < n; k++) {
    const seat = (dynamite.owner + k) % n;
    if (at(r.alive, seat) && !at(r.protected, seat) && dynamite.cells.includes(at(r.hideouts, seat))) {
      victims.push(seat);
    }
  }
  emit(ctx, { type: 'dynamiteExploded', owner: dynamite.owner, cells: [...dynamite.cells], victims: [...victims] });
  for (const victim of victims) {
    forcedDiscard(ctx, victim, 'dynamite');
    if (ctx.roundEnded) return;
  }
}

/**
 * Défausse forcée (dynamite, blessure en duel) : la victime défausse sa carte et en pioche une,
 * dans la pioche, sinon la carte retirée face cachée. S'il n'y a plus rien à piocher, elle garde
 * sa carte. Défausser le Magot élimine.
 */
export function forcedDiscard(ctx: Ctx, seat: Seat, why: ForcedDiscardCause): void {
  const r = roundOf(ctx);
  if (r.deck.length === 0 && r.setAside === null) {
    emit(ctx, { type: 'nothingToDraw', seat, cause: why });
    return;
  }
  const hand = at(r.hands, seat);
  const card = popLast(hand);
  at(r.discards, seat).push(card);
  emit(ctx, { type: 'forcedDiscard', seat, card, cause: why });
  if (card === CARD.loot) {
    eliminate(ctx, seat, 'loot');
    return;
  }
  let drawn: Card;
  let from: DrawSource;
  if (r.deck.length > 0) {
    drawn = popLast(r.deck);
    from = 'deck';
  } else if (r.setAside !== null) {
    drawn = r.setAside;
    r.setAside = null;
    from = 'setAside';
  } else {
    throw new Error('Plus aucune carte à piocher');
  }
  hand.push(drawn);
  emit(ctx, { type: 'redrew', seat, from });
  emit(ctx, { type: 'redrewCard', seat, card: drawn }, [seat]);
}

/**
 * Élimination : la main est révélée et défaussée, la dynamite du joueur disparaît, les primes
 * sur sa tête sont payées. S'il ne reste qu'un survivant, la manche se termine.
 */
export function eliminate(ctx: Ctx, seat: Seat, why: EliminationCause): void {
  const r = roundOf(ctx);
  if (!at(r.alive, seat)) return;
  r.alive[seat] = false;
  const hand = at(r.hands, seat);
  const revealed = hand.splice(0, hand.length);
  at(r.discards, seat).push(...revealed);
  r.protected[seat] = false;
  r.drunk[seat] = false;
  r.drunkReveal[seat] = null;
  emit(ctx, { type: 'eliminated', seat, cause: why, revealed: [...revealed] });

  if (r.dynamites.some((d) => d.owner === seat)) {
    r.dynamites = r.dynamites.filter((d) => d.owner !== seat);
    emit(ctx, { type: 'dynamiteRemoved', owner: seat });
  }

  for (const contract of r.contracts) {
    if (contract.target === seat && !contract.paid) {
      contract.paid = true;
      addNuggets(ctx, contract.hunter, RULES.bountyNuggets);
      emit(ctx, { type: 'bountyPaid', hunter: contract.hunter, target: seat, amount: RULES.bountyNuggets });
    }
  }

  if (r.alive.filter(Boolean).length === 1) endRound(ctx, 'lastStanding');
}

/** Le tour passe au joueur vivant suivant. */
export function endTurn(ctx: Ctx): void {
  if (ctx.roundEnded) return;
  const r = roundOf(ctx);
  offerTurn(ctx, nextAliveSeat(r, r.current));
}

/** Après l'effet d'une carte : le joueur choisit sa planque, ou la main passe s'il est éliminé. */
export function finishTurn(ctx: Ctx, seat: Seat): void {
  if (ctx.roundEnded) return;
  const r = roundOf(ctx);
  if (at(r.alive, seat)) {
    ctx.s.step = { kind: 'hide', seat };
  } else {
    endTurn(ctx);
  }
}

/** (5) Le joueur choisit sa planque, puis le tour passe. */
export function handleHide(ctx: Ctx, seat: Seat, cell: unknown): void {
  const step = expectStep(ctx, 'hide');
  expectSeat(step.seat, seat);
  const hideouts = tableOf(ctx).hideouts;
  if (!isInt(cell) || cell < 0 || cell >= hideouts) {
    throw new RuleError('invalid-cell', 'Cette planque n’existe pas.');
  }
  const r = roundOf(ctx);
  r.hideouts[seat] = cell;
  emit(ctx, { type: 'hidden', seat });
  emit(ctx, { type: 'hideoutChosen', seat, cell }, [seat]);
  endTurn(ctx);
}
