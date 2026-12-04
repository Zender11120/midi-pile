import { describe, expect, it } from 'vitest';
import { deckSize, tableSetup } from '../config/players.ts';
import { applyAction } from './apply.ts';
import type { Card } from './cards.ts';
import { buildDeck, createGame } from './setup.ts';
import { eventsOfType, firstEvent, run, scenario } from './testing.ts';
import type { GameState, RoundState } from './types.ts';

function players(n: number) {
  return Array.from({ length: n }, (_, i) => ({ name: `J${i + 1}`, bot: i > 0 }));
}

function allCards(r: RoundState): Card[] {
  return [
    ...r.deck,
    ...(r.setAside === null ? [] : [r.setAside]),
    ...r.faceUp,
    ...r.hands.flat(),
    ...r.discards.flat(),
  ].sort((a, b) => a - b);
}

function started(n: number, seed: string): GameState {
  return applyAction(createGame({ players: players(n) }, seed), { type: 'startRound' }).state;
}

describe('createGame', () => {
  it('crée une partie de 2 à 6 joueurs, sans pépite et en attente de la première manche', () => {
    for (let n = 2; n <= 6; n++) {
      const state = createGame({ players: players(n) }, 'graine');
      expect(state.players).toHaveLength(n);
      expect(state.nuggets).toEqual(Array(n).fill(0));
      expect(state.step).toEqual({ kind: 'newRound' });
      expect(state.round).toBeNull();
      expect(state.options.duelMode).toBe('raw');
    }
  });

  it('refuse 1 ou 7 joueurs et un joueur sans nom', () => {
    expect(() => createGame({ players: players(1) }, 's')).toThrow();
    expect(() => createGame({ players: players(7) }, 's')).toThrow();
    expect(() => createGame({ players: [{ name: ' ', bot: false }, { name: 'B', bot: true }] }, 's')).toThrow();
  });

  it('garde au plus les 20 derniers temps de réaction valides de chaque joueur', () => {
    const history = [Array.from({ length: 30 }, (_, i) => 200 + i), [-5, Number.NaN, 280, 99_999]];
    const state = createGame({ players: players(2), reactionHistory: history }, 's');
    expect(state.reactionHistory[0]).toEqual(Array.from({ length: 20 }, (_, i) => 210 + i));
    expect(state.reactionHistory[1]).toEqual([280]);
  });
});

describe('mise en place d’une manche', () => {
  for (const n of [2, 3, 4, 5, 6]) {
    it(`à ${n} joueurs : retire les cartes prévues, distribue 1 carte, puis le premier joueur commence son tour et pioche`, () => {
      const table = tableSetup(n);
      const { state, events } = applyAction(createGame({ players: players(n) }, `mise-${n}`), { type: 'startRound' });
      const r = state.round as RoundState;
      expect(r.setAside).not.toBeNull();
      expect(r.faceUp).toHaveLength(n === 2 ? 3 : 0);
      r.hands.forEach((hand) => expect(hand).toHaveLength(1));
      expect(r.deck).toHaveLength(deckSize(table) - 1 - table.removedFaceUp - n);
      expect(allCards(r)).toEqual(buildDeck(table));
      r.hideouts.forEach((cell) => {
        expect(cell).toBeGreaterThanOrEqual(0);
        expect(cell).toBeLessThan(table.hideouts);
      });
      // Le premier joueur commence son tour quand il veut : il pioche alors sa deuxième carte.
      expect(state.step).toEqual({ kind: 'newTurn', seat: r.starter });
      const begun = applyAction(state, { type: 'startTurn', seat: r.starter }).state;
      expect(begun.round?.hands[r.starter]).toHaveLength(2);
      expect(begun.round?.deck).toHaveLength(r.deck.length - 1);
      expect(begun.step).toEqual({ kind: 'play', seat: r.starter });

      const roundStarted = firstEvent(events, 'roundStarted');
      expect(roundStarted?.to).toBeUndefined();
      const dealt = eventsOfType(events, 'dealt');
      expect(dealt).toHaveLength(n);
      dealt.forEach((e) => expect(e.to).toEqual([e.seat]));
      eventsOfType(events, 'placed').forEach((e) => expect(e.to).toEqual([e.seat]));
    });
  }

  it('est reproductible : même graine, même manche ; graines différentes, manches différentes', () => {
    expect(started(4, 'a')).toEqual(started(4, 'a'));
    const differs = ['b', 'c', 'd', 'e'].some((seed) => JSON.stringify(started(4, seed)) !== JSON.stringify(started(4, 'a')));
    expect(differs).toBe(true);
  });

  it('tire le premier joueur au hasard', () => {
    const starters = new Set(Array.from({ length: 40 }, (_, i) => started(3, `premier-${i}`).round?.starter));
    expect(starters).toEqual(new Set([0, 1, 2]));
  });

  it('fait commencer le gagnant de la manche précédente', () => {
    // À 2 joueurs, J1 joue le Magot : J2 gagne et commence la manche suivante.
    const state = scenario({ players: 2, hands: [[9, 6], [3]], current: 0 });
    const { state: after } = run(state, { type: 'play', seat: 0, card: 9 }, { type: 'startRound' });
    expect(after.round?.number).toBe(2);
    expect(after.round?.starter).toBe(1);
  });

  it('avec plusieurs gagnants, fait commencer le premier d’entre eux à partir de l’ancien premier joueur', () => {
    // J1 joue un Croque-mort puis Midi : J1 et J2 gardent un Croque-mort et ont défaussé 6 chacun.
    for (const [previousStarter, expected] of [
      [2, 0],
      [1, 1],
      [0, 0],
    ] as const) {
      const base = scenario({ players: 3, hands: [[6, 6], [6], [2]], current: 0, deck: [], discards: [[], [6], []] });
      (base.round as RoundState).starter = previousStarter;
      const { state, events } = run(
        base,
        { type: 'play', seat: 0, card: 6 },
        { type: 'hide', seat: 0, cell: 0 },
        { type: 'startRound' },
      );
      expect(firstEvent(events, 'roundEnded')?.result.winners).toEqual([0, 1]);
      expect(state.round?.starter).toBe(expected);
    }
  });
});
