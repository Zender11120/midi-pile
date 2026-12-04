import { describe, expect, it } from 'vitest';
import { firstEvent, run, scenario } from '../testing.ts';

describe('9 : Le Magot', () => {
  it('le jouer élimine son joueur, qui révèle et défausse son autre carte', () => {
    const state = scenario({ players: 3, hands: [[9, 5], [3], [7]], current: 0, deck: [2, 2] });
    const { state: after, events } = run(state, { type: 'play', seat: 0, card: 9 });
    expect(after.round?.alive).toEqual([false, true, true]);
    expect(after.round?.discards[0]).toEqual([9, 5]);
    expect(after.round?.hands[0]).toEqual([]);
    expect(firstEvent(events, 'eliminated')).toEqual({ type: 'eliminated', seat: 0, cause: 'loot', revealed: [5] });
    // Pas de planque pour un joueur éliminé : le tour passe directement au suivant.
    expect(after.step).toEqual({ kind: 'newTurn', seat: 1 });
  });

  it('à 2 joueurs, l’adversaire gagne la manche', () => {
    const state = scenario({ players: 2, hands: [[9, 5], [3]], current: 0 });
    const { state: after } = run(state, { type: 'play', seat: 0, card: 9 });
    expect(after.lastRound).toMatchObject({ reason: 'lastStanding', winners: [1] });
  });

  // La défausse forcée du Magot (dynamite, blessure en duel) est testée avec ces rôles.
  it('vaut 9 à Midi : son porteur l’emporte', () => {
    const state = scenario({ players: 3, hands: [[6, 2], [9], [8]], current: 0, deck: [] });
    const { events } = run(state, { type: 'play', seat: 0, card: 6 }, { type: 'hide', seat: 0, cell: 0 });
    expect(firstEvent(events, 'roundEnded')?.result.winners).toEqual([1]);
  });
});
