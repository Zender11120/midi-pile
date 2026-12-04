/** Point d'entrée des actions : applyAction (pur) et applyActionInPlace (pour la simulation). */
import { createCtx } from './context.ts';
import { RuleError } from './errors.ts';
import { handleGuess, handlePlay } from './play.ts';
import { handleReact } from './roles/duelist.ts';
import { handleShoot } from './roles/gunslinger.ts';
import { startRound } from './setup.ts';
import { handleHide, handleStartTurn } from './turn.ts';
import type { Action, GameEvent, GameState } from './types.ts';
import { cloneJson } from './util.ts';

/**
 * Applique une action en modifiant l'état fourni. Réservé aux appelants qui possèdent leur
 * copie de l'état (simulation) : en cas d'action refusée, l'état peut être partiellement modifié.
 */
export function applyActionInPlace(state: GameState, action: Action): GameEvent[] {
  const ctx = createCtx(state);
  if (state.step.kind === 'gameOver') {
    throw new RuleError('game-over', 'La partie est terminée.');
  }
  switch (action.type) {
    case 'startRound':
      if (state.step.kind !== 'newRound') {
        throw new RuleError('wrong-step', 'La manche est déjà en cours.');
      }
      startRound(ctx);
      break;
    case 'startTurn':
      handleStartTurn(ctx, action.seat);
      break;
    case 'play':
      handlePlay(ctx, action);
      break;
    case 'guess':
      handleGuess(ctx, action.seat, action.guess);
      break;
    case 'shoot':
      handleShoot(ctx, action.seat, action.cells);
      break;
    case 'react':
      handleReact(ctx, action.seat, action.reaction);
      break;
    case 'hide':
      handleHide(ctx, action.seat, action.cell);
      break;
    default:
      throw new RuleError('unknown-action', 'Action inconnue.');
  }
  return ctx.events;
}

/** API publique : renvoie un nouvel état et les événements, sans toucher à l'état reçu. */
export function applyAction(state: GameState, action: Action): { state: GameState; events: GameEvent[] } {
  const next = cloneJson(state);
  const events = applyActionInPlace(next, action);
  return { state: next, events };
}
