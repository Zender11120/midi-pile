/**
 * Parties complètes entre bots : coups toujours légaux, déterminisme, mémoire JSON, niveau de jeu
 * (un bot bat nettement des joueurs aléatoires), cohérence des statistiques de simulation.
 */
import { describe, expect, it } from 'vitest';
import { applyAction } from '../engine/apply.ts';
import { seedRng } from '../engine/rng.ts';
import { createGame } from '../engine/setup.ts';
import { randomAction } from '../engine/testing.ts';
import type { Action, DuelMode, GameState } from '../engine/types.ts';
import { at, range } from '../engine/util.ts';
import { actorsOf, eventsFor, viewFor } from '../engine/view.ts';
import { createBotMemory, observe, type BotMemory } from './memory.ts';
import { decide } from './policy.ts';
import { simulate } from './simulate.ts';

interface Match {
  final: GameState;
  bots: BotMemory[];
  rounds: number;
  /** Manches gagnées par chaque place (parts d'égalité). */
  wins: number[];
}

/** Partie complète ; `smart` liste les places tenues par des bots, les autres jouent au hasard. */
function playMatch(players: number, seed: string, smart: readonly number[], duelMode: DuelMode = 'raw'): Match {
  let state = createGame(
    { players: range(players).map((i) => ({ name: `B${i + 1}`, bot: true })), options: { duelMode } },
    seed,
  );
  const bots = range(players).map((i) => createBotMemory(i, players, `${seed}/bot-${i}`));
  const rng = seedRng(`${seed}/hasard`);
  const wins = range(players).map(() => 0);
  let rounds = 0;
  for (let guard = 0; state.step.kind !== 'gameOver'; guard++) {
    if (guard > 50_000) throw new Error('partie sans fin');
    let action: Action;
    if (state.step.kind === 'newRound') {
      action = { type: 'startRound' };
    } else {
      const actor = at(actorsOf(state), 0);
      const view = viewFor(state, actor);
      action = smart.includes(actor) ? decide(at(bots, actor), view) : randomAction(view, rng);
    }
    const result = applyAction(state, action);
    state = result.state;
    for (const bot of bots) observe(bot, eventsFor(result.events, bot.seat), viewFor(state, bot.seat));
    for (const e of result.events) {
      if (e.type !== 'roundEnded') continue;
      rounds++;
      for (const w of e.result.winners) wins[w] = at(wins, w) + 1 / e.result.winners.length;
    }
  }
  return { final: state, bots, rounds, wins };
}

describe('parties entre bots', () => {
  for (const players of [2, 3, 4, 5, 6]) {
    it(`à ${players} joueurs : les bots vont au bout, en coups légaux et de façon reproductible`, () => {
      for (let g = 0; g < 6; g++) {
        const mode: DuelMode = g % 2 === 0 ? 'raw' : 'median';
        const all = range(players);
        const match = playMatch(players, `bots-${players}-${g}`, all, mode);
        expect(match.final.winner).not.toBeNull();
        for (const bot of match.bots) expect(JSON.parse(JSON.stringify(bot))).toStrictEqual(bot);
        if (g === 0) {
          const again = playMatch(players, `bots-${players}-${g}`, all, mode);
          expect(again.final).toStrictEqual(match.final);
          expect(again.bots).toStrictEqual(match.bots);
        }
      }
    });
  }

  it('un bot gagne nettement plus de manches que des joueurs aléatoires', () => {
    // Au hasard : 50 %, 25 %, 16,7 %. Mesuré à l'écriture du test : environ 69 %, 49 %, 36 %.
    const minimum: Record<number, number> = { 2: 0.6, 4: 0.35, 6: 0.25 };
    for (const players of [2, 4, 6]) {
      let rounds = 0;
      let won = 0;
      for (let g = 0; rounds < 400; g++) {
        const seat = g % players;
        const match = playMatch(players, `niveau-${players}-${g}`, [seat]);
        rounds += match.rounds;
        won += at(match.wins, seat);
      }
      expect(won / rounds).toBeGreaterThan(minimum[players] ?? 1);
    }
  });
});

describe('simulation', () => {
  it('produit des statistiques cohérentes et reproductibles', () => {
    for (const players of [2, 4, 6]) {
      const stats = simulate({ players, rounds: 150, seed: 'test' });
      expect(stats.rounds).toBe(150);
      const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
      expect(sum(stats.seatWins)).toBeCloseTo(150);
      expect(sum(stats.startCardWins)).toBeCloseTo(150);
      expect(sum(stats.startCardDealt)).toBe(150 * players);
      expect(stats.midiRounds).toBeGreaterThan(0);
      expect(stats.midiRounds).toBeLessThan(150);
      expect(simulate({ players, rounds: 150, seed: 'test' })).toEqual(stats);
    }
  });
});
