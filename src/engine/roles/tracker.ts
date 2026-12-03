/**
 * 4 : Pisteur. Au choix : regarder la carte de 2 joueurs (ou 1 s'il n'y a qu'une cible possible),
 * ou inspecter kins planques : toute dynamite d'un autre joueur dont la zone contient une planque
 * inspectée est désamorcée. L'inspection ne révèle pas qui se cache dans les planques.
 */
import { emit, roundOf, tableOf, type Ctx } from '../context.ts';
import { RuleError } from '../errors.ts';
import { checkCells } from '../targeting.ts';
import type { PlayAction } from '../types.ts';
import { at } from '../util.ts';
import type { RoleHandler } from './handler.ts';

function inspectedCells(ctx: Ctx, action: PlayAction): number[] {
  const table = tableOf(ctx);
  return checkCells(action.cells, table.trackerInspects, table.hideouts);
}

export const tracker: RoleHandler = {
  params: ['mode', 'targets', 'cells'],
  validate(ctx, action) {
    if (action.mode === 'look' && action.cells !== undefined) {
      throw new RuleError('unexpected-param', 'Pour regarder des cartes, choisis des joueurs, pas des planques.');
    }
    if (action.mode === 'inspect') {
      if (action.targets !== undefined) {
        throw new RuleError('unexpected-param', 'Pour inspecter, choisis des planques, pas des joueurs.');
      }
      inspectedCells(ctx, action);
    }
  },
  resolve(ctx, action, targets) {
    const r = roundOf(ctx);
    const seat = action.seat;
    if (action.mode === 'look') {
      for (const target of targets) {
        emit(ctx, { type: 'cardSeen', seat, target, card: at(at(r.hands, target), 0) }, [seat]);
      }
      return;
    }
    const cells = inspectedCells(ctx, action);
    emit(ctx, { type: 'inspected', seat, cells: [...cells] }, [seat]);
    const defused = r.dynamites.filter((d) => d.owner !== seat && d.cells.some((c) => cells.includes(c)));
    if (defused.length > 0) {
      r.dynamites = r.dynamites.filter((d) => !defused.includes(d));
      for (const d of defused) emit(ctx, { type: 'dynamiteDefused', by: seat, owner: d.owner });
    }
  },
};
