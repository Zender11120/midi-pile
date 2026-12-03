/** 0 : Hors-la-loi. Joué : vole 1 pépite à un joueur (rien s'il n'en a pas). */
import { RULES } from '../../config/players.ts';
import { addNuggets, emit } from '../context.ts';
import { at } from '../util.ts';
import type { RoleHandler } from './handler.ts';

export const outlaw: RoleHandler = {
  params: ['target'],
  resolve(ctx, action, targets) {
    const victim = at(targets, 0);
    const amount = Math.min(RULES.outlawSteal, at(ctx.s.nuggets, victim));
    addNuggets(ctx, victim, -amount);
    addNuggets(ctx, action.seat, amount);
    emit(ctx, { type: 'stole', thief: action.seat, victim, amount });
  },
};
