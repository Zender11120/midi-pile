/**
 * Simulation bots contre bots, sans interface (utilisée par `npm run sim` et par les tests).
 * Chaque bot ne reçoit que sa vue et ses événements filtrés, comme en vraie partie.
 */
import { applyActionInPlace } from '../engine/apply.ts';
import type { Card } from '../engine/cards.ts';
import { createGame } from '../engine/setup.ts';
import type { Action, DuelMode, EliminationCause, GameEvent, GameState } from '../engine/types.ts';
import { at, range } from '../engine/util.ts';
import { actorsOf, eventsFor, viewFor } from '../engine/view.ts';
import { createBotMemory, observe, type BotMemory } from './memory.ts';
import { decide } from './policy.ts';

export interface SimOptions {
  readonly players: number;
  readonly rounds: number;
  readonly seed: string;
  readonly duelMode?: DuelMode;
}

export interface SimStats {
  players: number;
  rounds: number;
  /** Parties menées jusqu'à leur vainqueur. */
  games: number;
  turns: number;
  midiRounds: number;
  captures: number;
  eliminations: Record<EliminationCause, number>;
  /** Par carte de départ (indice = valeur) : nombre de fois reçue, manches gagnées (parts d'égalité). */
  startCardDealt: number[];
  startCardWins: number[];
  /** Par place à table (0 = premier joueur de la manche) : manches gagnées (parts d'égalité). */
  seatWins: number[];
}

interface Table {
  state: GameState;
  bots: BotMemory[];
}

function newTable(opts: SimOptions, game: number): Table {
  const n = opts.players;
  const seed = `${opts.seed}/${n}j/partie-${game}`;
  const state = createGame(
    {
      players: range(n).map((i) => ({ name: `Bot ${i + 1}`, bot: true })),
      options: { duelMode: opts.duelMode ?? 'raw' },
    },
    seed,
  );
  return { state, bots: range(n).map((i) => createBotMemory(i, n, `${seed}/bot-${i}`)) };
}

export function simulate(opts: SimOptions): SimStats {
  const n = opts.players;
  const stats: SimStats = {
    players: n,
    rounds: 0,
    games: 0,
    turns: 0,
    midiRounds: 0,
    captures: 0,
    eliminations: { shot: 0, loot: 0, duel: 0 },
    startCardDealt: range(10).map(() => 0),
    startCardWins: range(10).map(() => 0),
    seatWins: range(n).map(() => 0),
  };
  let table = newTable(opts, 0);
  let starter = 0;
  let dealt: Card[] = [];

  const record = (events: readonly GameEvent[]) => {
    for (const e of events) {
      switch (e.type) {
        case 'roundStarted':
          starter = e.starter;
          dealt = [];
          break;
        case 'dealt':
          dealt[e.seat] = e.card;
          break;
        case 'turnStarted':
          stats.turns++;
          break;
        case 'eliminated':
          stats.eliminations[e.cause]++;
          break;
        case 'roundEnded': {
          stats.rounds++;
          if (e.result.reason === 'midi') stats.midiRounds++;
          if (e.result.capture) stats.captures++;
          for (const card of dealt) stats.startCardDealt[card] = at(stats.startCardDealt, card) + 1;
          const share = 1 / e.result.winners.length;
          for (const w of e.result.winners) {
            const card = at(dealt, w);
            stats.startCardWins[card] = at(stats.startCardWins, card) + share;
            const place = (w - starter + n) % n;
            stats.seatWins[place] = at(stats.seatWins, place) + share;
          }
          break;
        }
        default:
          break;
      }
    }
  };

  while (stats.rounds < opts.rounds) {
    const { state, bots } = table;
    if (state.step.kind === 'gameOver') {
      stats.games++;
      table = newTable(opts, stats.games);
      continue;
    }
    let action: Action;
    if (state.step.kind === 'newRound') {
      action = { type: 'startRound' };
    } else {
      const actor = at(actorsOf(state), 0);
      action = decide(at(bots, actor), viewFor(state, actor));
    }
    const events = applyActionInPlace(state, action);
    for (const bot of bots) observe(bot, eventsFor(events, bot.seat), viewFor(state, bot.seat));
    record(events);
  }
  return stats;
}
