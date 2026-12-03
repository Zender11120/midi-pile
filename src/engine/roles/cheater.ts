/** 8 : Tricheur. Échange sa carte avec celle d'un joueur ; seuls les deux joueurs voient les cartes. */
import { emit, roundOf } from '../context.ts';
import { at } from '../util.ts';
import type { RoleHandler } from './handler.ts';

export const cheater: RoleHandler = {
  params: ['target'],
  resolve(ctx, action, targets) {
    const r = roundOf(ctx);
    const seat = action.seat;
    const target = at(targets, 0);
    const mine = at(r.hands, seat);
    const theirs = at(r.hands, target);
    const seatGot = at(theirs, 0);
    const targetGot = at(mine, 0);
    mine[0] = seatGot;
    theirs[0] = targetGot;
    emit(ctx, { type: 'cardsSwapped', seat, target, seatGot, targetGot }, [seat, target]);
  },
};
