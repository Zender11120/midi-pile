/**
 * Tests d'invariants : des centaines de parties complètes jouées au hasard (joueurs qui ne lisent
 * que leur vue). À chaque action : conservation des cartes, tailles de main, état JSON pur,
 * vues calculables ; en fin de partie : rejeu identique à partir de la graine et des actions.
 */
import { describe, expect, it } from 'vitest';
import { tableSetup } from '../config/players.ts';
import { applyAction } from './apply.ts';
import type { Card } from './cards.ts';
import { buildDeck, createGame } from './setup.ts';
import { playRandomGame } from './testing.ts';
import type { GameEvent, GameState } from './types.ts';
import { range } from './util.ts';
import { viewFor } from './view.ts';

const GAMES_PER_TABLE = 40;

function sorted(cards: Card[]): Card[] {
  return [...cards].sort((a, b) => a - b);
}

function checkInvariants(state: GameState, events: GameEvent[]): void {
  const n = state.players.length;
  const table = tableSetup(n);
  expect(JSON.parse(JSON.stringify(state))).toStrictEqual(state);
  expect(state.nuggets.every((x) => Number.isInteger(x) && x >= 0)).toBe(true);
  for (const e of events) {
    if (e.to !== undefined) {
      expect(e.to.length).toBeGreaterThan(0);
      expect(e.to.every((seat) => seat >= 0 && seat < n)).toBe(true);
    }
  }
  const r = state.round;
  if (r === null) return;

  const everything = sorted([
    ...r.deck,
    ...(r.setAside === null ? [] : [r.setAside]),
    ...r.faceUp,
    ...r.hands.flat(),
    ...r.discards.flat(),
  ]);
  expect(everything).toEqual(buildDeck(table));

  const step = state.step;
  const alive = r.alive.filter(Boolean).length;
  expect(alive).toBeGreaterThanOrEqual(1);
  for (let seat = 0; seat < n; seat++) {
    const expected = !r.alive[seat] ? 0 : step.kind === 'play' && step.seat === seat ? 2 : 1;
    expect(r.hands[seat]).toHaveLength(expected);
    expect(r.hideouts[seat]).toBeGreaterThanOrEqual(0);
    expect(r.hideouts[seat]).toBeLessThan(table.hideouts);
    if (!r.alive[seat]) {
      expect(r.protected[seat] || r.drunk[seat]).toBe(false);
    }
  }
  for (const d of r.dynamites) {
    expect(r.alive[d.owner]).toBe(true);
    expect(d.cells).toHaveLength(table.dynamiteZone);
  }
  if (step.kind === 'play' || step.kind === 'guess' || step.kind === 'shoot' || step.kind === 'hide') {
    expect(r.alive[step.seat]).toBe(true);
    expect(r.current).toBe(step.seat);
  }
  if (step.kind === 'newRound' || step.kind === 'gameOver') {
    expect(state.lastRound?.number).toBe(r.number);
  }
  for (let seat = 0; seat < n; seat++) {
    expect(viewFor(state, seat).hand).toEqual(r.hands[seat]);
  }
}

describe('invariants sur des parties aléatoires complètes', () => {
  for (const n of [2, 3, 4, 5, 6]) {
    it(`à ${n} joueurs : ${GAMES_PER_TABLE} parties vont au bout en respectant les invariants`, () => {
      let rounds = 0;
      let midi = 0;
      for (let g = 0; g < GAMES_PER_TABLE; g++) {
        const seed = `fuzz-${n}-${g}`;
        const options = { duelMode: g % 3 === 0 ? ('median' as const) : ('raw' as const) };
        const { final, actions } = playRandomGame(n, seed, {
          options,
          onStep: (after, events, action) => {
            checkInvariants(after, events);
            const ended = events.find((e) => e.type === 'roundEnded');
            if (ended?.type === 'roundEnded') {
              rounds++;
              if (ended.result.reason === 'midi') midi++;
            }
            void action;
          },
        });
        expect(final.step).toEqual({ kind: 'gameOver' });
        expect(final.winner).not.toBeNull();
        expect(final.nuggets[final.winner ?? 0]).toBeGreaterThanOrEqual(tableSetup(n).targetNuggets);

        // Déterminisme : même graine + mêmes actions = même état final.
        let replay = createGame(
          { players: range(n).map((i) => ({ name: `J${i + 1}`, bot: i % 2 === 1 })), options },
          seed,
        );
        for (const action of actions) replay = applyAction(replay, action).state;
        expect(replay).toStrictEqual(final);
      }
      // Les deux fins de manche se produisent.
      expect(midi).toBeGreaterThan(0);
      expect(midi).toBeLessThan(rounds);
    });
  }
});
