/**
 * 1 : Pistolero. Nomme une carte (sauf Pistolero) chez un joueur. Bonne carte → kg planques
 * visées, mauvaise → kb ; +1 si la cible porte le Magot (règle cachée « Magot lourd »).
 * Seul le tireur connaît son nombre de tirs. Planque de la cible touchée : bonne carte → cible
 * éliminée ; mauvaise → le tireur voit sa carte.
 */
import { RULES } from '../../config/players.ts';
import { CARD } from '../cards.ts';
import { emit, expectSeat, expectStep, roundOf, tableOf, type Ctx } from '../context.ts';
import { checkCells } from '../targeting.ts';
import { eliminate, finishTurn } from '../turn.ts';
import type { Seat } from '../types.ts';
import { at } from '../util.ts';
import type { RoleHandler } from './handler.ts';

export const gunslinger: RoleHandler = {
  params: ['target', 'guess'],
  resolve(ctx, action, targets) {
    const r = roundOf(ctx);
    const table = tableOf(ctx);
    const target = at(targets, 0);
    const guess = action.guess;
    if (guess === undefined) throw new Error('Carte nommée manquante');
    const targetHand = at(r.hands, target);
    const right = targetHand.includes(guess);
    const heavyLoot = targetHand.includes(CARD.loot);
    const shots =
      (right ? table.shotsRightGuess : table.shotsWrongGuess) + (heavyLoot ? RULES.heavyLootExtraShots : 0);
    ctx.s.step = { kind: 'shoot', seat: action.seat, target, guess, shots };
    emit(ctx, { type: 'shotsGranted', seat: action.seat, shots }, [action.seat]);
  },
};

export function handleShoot(ctx: Ctx, seat: Seat, cells: unknown): void {
  const step = expectStep(ctx, 'shoot');
  expectSeat(step.seat, seat);
  const r = roundOf(ctx);
  const chosen = checkCells(cells, step.shots, tableOf(ctx).hideouts);
  emit(ctx, { type: 'shotsFired', seat, cells: chosen }, [seat]);

  const target = step.target;
  const hit = chosen.includes(at(r.hideouts, target));
  const targetCard = at(at(r.hands, target), 0);
  if (hit && targetCard === step.guess) {
    emit(ctx, { type: 'shotResult', shooter: seat, target, outcome: 'kill' });
    eliminate(ctx, target, 'shot');
  } else if (hit) {
    emit(ctx, { type: 'shotResult', shooter: seat, target, outcome: 'seen' });
    emit(ctx, { type: 'cardSeen', seat, target, card: targetCard }, [seat]);
  } else {
    emit(ctx, { type: 'shotResult', shooter: seat, target, outcome: 'miss' });
  }
  finishTurn(ctx, seat);
}
