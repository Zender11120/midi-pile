/** 6 : Croque-mort. Le joueur est intouchable (dynamite comprise) jusqu'à son prochain tour. */
import { roundOf } from '../context.ts';
import type { RoleHandler } from './handler.ts';

export const undertaker: RoleHandler = {
  params: [],
  resolve(ctx, action) {
    roundOf(ctx).protected[action.seat] = true;
  },
};
