/**
 * 5 : Barman. Sert kbar planques : chaque adversaire non protégé caché là devient ivre. Il révèle
 * publiquement si sa carte est haute (5-9) ou basse (0-4), et sa prochaine carte ciblée vise un
 * adversaire tiré au hasard (voir `handlePlay`).
 */
import { RULES } from '../../config/players.ts';
import { emit, roundOf, tableOf, type Ctx } from '../context.ts';
import { checkCells } from '../targeting.ts';
import type { PlayAction } from '../types.ts';
import { at } from '../util.ts';
import type { RoleHandler } from './handler.ts';

function servedCells(ctx: Ctx, action: PlayAction): number[] {
  const table = tableOf(ctx);
  return checkCells(action.cells, table.barmanServes, table.hideouts);
}

export const barman: RoleHandler = {
  params: ['cells'],
  validate(ctx, action) {
    servedCells(ctx, action);
  },
  resolve(ctx, action) {
    const r = roundOf(ctx);
    const cells = servedCells(ctx, action);
    emit(ctx, { type: 'served', seat: action.seat, cells: [...cells] }, [action.seat]);
    const n = r.alive.length;
    for (let k = 1; k < n; k++) {
      const seat = (action.seat + k) % n;
      if (!at(r.alive, seat) || at(r.protected, seat) || !cells.includes(at(r.hideouts, seat))) continue;
      const high = at(at(r.hands, seat), 0) >= RULES.highCardMin;
      r.drunk[seat] = true;
      r.drunkReveal[seat] = high;
      emit(ctx, { type: 'gotDrunk', seat, high });
    }
  },
};
