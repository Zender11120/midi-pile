/**
 * 3 : Poseur de dynamite. Piège en secret kd planques ; l'explosion a lieu au début du prochain
 * tour du poseur (voir `startTurn`) : chaque autre joueur non protégé caché dans la zone défausse
 * sa carte et en pioche une.
 */
import { emit, roundOf, tableOf, type Ctx } from '../context.ts';
import { checkCells } from '../targeting.ts';
import type { PlayAction } from '../types.ts';
import type { RoleHandler } from './handler.ts';

function zone(ctx: Ctx, action: PlayAction): number[] {
  const table = tableOf(ctx);
  return checkCells(action.cells, table.dynamiteZone, table.hideouts);
}

export const dynamiter: RoleHandler = {
  params: ['cells'],
  validate(ctx, action) {
    zone(ctx, action);
  },
  resolve(ctx, action) {
    const cells = zone(ctx, action);
    roundOf(ctx).dynamites.push({ owner: action.seat, cells });
    emit(ctx, { type: 'dynamitePlanted', owner: action.seat, cells: [...cells] }, [action.seat]);
  },
};
