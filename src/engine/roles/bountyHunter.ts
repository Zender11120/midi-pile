/**
 * 2 : Chasseur de primes. Contrat secret sur un joueur : +1 pépite s'il est éliminé pendant la
 * manche (payé dans `eliminate`) ; « capture » à Midi s'il porte le Hors-la-loi et que le
 * Chasseur est vivant (résolue dans `endRound`).
 */
import { emit, roundOf } from '../context.ts';
import { at } from '../util.ts';
import type { RoleHandler } from './handler.ts';

export const bountyHunter: RoleHandler = {
  params: ['target'],
  resolve(ctx, action, targets) {
    const target = at(targets, 0);
    roundOf(ctx).contracts.push({ hunter: action.seat, target, paid: false });
    emit(ctx, { type: 'contractSigned', hunter: action.seat, target }, [action.seat]);
  },
};
