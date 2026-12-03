/** 9 : Le Magot. Celui qui le défausse, pour n'importe quelle raison, est éliminé. */
import { eliminate } from '../turn.ts';
import type { RoleHandler } from './handler.ts';

export const loot: RoleHandler = {
  params: [],
  resolve(ctx, action) {
    eliminate(ctx, action.seat, 'loot');
  },
};
