import { describe, expect, it } from 'vitest';
import type { LogEntry } from '../../client/types.ts';
import { seedRng } from '../../engine/rng.ts';
import { randomAction } from '../../engine/testing.ts';
import type { GameEvent, RoundResult } from '../../engine/types.ts';
import { createSoloGame, newSoloSave } from '../../solo/soloGame.ts';
import { roundGains } from './roundGains.ts';

function logOf(events: GameEvent[]): LogEntry[] {
  return events.map((event, i) => ({ id: i + 1, batch: i + 1, event }));
}

function result(number: number, winners: number[]): RoundResult {
  return { number, reason: 'midi', winners, capture: false, outlawHolder: null, hands: [[], [], []], contracts: [] };
}

function started(round: number): GameEvent {
  return { type: 'roundStarted', round, starter: 0, faceUp: [], deckCount: 12 };
}

function ended(round: number, winners: number[], nuggets: number[]): GameEvent {
  return { type: 'roundEnded', result: result(round, winners), nuggets };
}

describe('pépites gagnées pendant la manche', () => {
  it('rien tant qu’aucune manche n’est finie', () => {
    expect(roundGains(logOf([started(1)]), 3)).toBeNull();
  });

  it('première manche : depuis zéro (victoire, prime, vol)', () => {
    const log = logOf([
      started(1),
      { type: 'stole', thief: 2, victim: 1, amount: 0 },
      { type: 'bountyPaid', hunter: 1, target: 2, amount: 1 },
      ended(1, [0], [3, 1, 0]),
    ]);
    expect(roundGains(log, 3)).toEqual([3, 1, 0]);
  });

  it('manche suivante : depuis la fin de la précédente, pertes comprises', () => {
    const log = logOf([
      started(1),
      ended(1, [0], [3, 1, 0]),
      started(2),
      { type: 'stole', thief: 2, victim: 0, amount: 1 },
      ended(2, [1], [2, 4, 1]),
      { type: 'gameEnded', winner: 1, nuggets: [2, 4, 1] },
    ]);
    expect(roundGains(log, 3)).toEqual([-1, 3, 1]);
  });

  it('journal coupé avant la manche précédente : on ne sait pas', () => {
    const log = logOf([started(3), ended(3, [0], [6, 1, 0])]);
    expect(roundGains(log, 3)).toBeNull();
  });

  it('suit les pépites d’une vraie partie, manche après manche', async () => {
    const game = createSoloGame(newSoloSave({ bots: 3, duelMode: 'raw' }, 'gains'), { pace: 'instant' });
    const rng = seedRng('gains');
    let before = [0, 0, 0, 0];
    let rounds = 0;
    for (let guard = 0; guard < 5000; guard++) {
      const { view, log } = game.getSnapshot();
      if (view.step.kind === 'newRound' || view.step.kind === 'gameOver') {
        const now = view.players.map((p) => p.nuggets);
        expect(roundGains(log, 4)).toEqual(now.map((n, seat) => n - (before[seat] ?? 0)));
        before = now;
        rounds += 1;
        if (view.step.kind === 'gameOver') break;
        await game.send({ type: 'startRound' });
        continue;
      }
      await game.send(randomAction(view, rng));
    }
    expect(game.getSnapshot().view.step.kind).toBe('gameOver');
    expect(rounds).toBeGreaterThan(1);
  });
});
