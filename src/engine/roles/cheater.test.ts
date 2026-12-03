import { describe, expect, it } from 'vitest';
import { applyAction } from '../apply.ts';
import { firstEvent, run, scenario } from '../testing.ts';

describe('8 : Tricheur', () => {
  it('échange sa carte avec celle de la cible ; seuls les deux joueurs voient les cartes', () => {
    const state = scenario({ players: 3, hands: [[8, 2], [9], [7]], current: 0 });
    const { state: after, events } = run(state, { type: 'play', seat: 0, card: 8, target: 1 });
    expect(after.round?.hands).toEqual([[9], [2], [7]]);
    expect(firstEvent(events, 'played')).toEqual({ type: 'played', seat: 0, card: 8, target: 1 });
    expect(firstEvent(events, 'cardsSwapped')).toEqual({
      type: 'cardsSwapped',
      seat: 0,
      target: 1,
      seatGot: 9,
      targetGot: 2,
      to: [0, 1],
    });
  });

  it('prendre le Magot par échange ne fait pas éliminer (rien n’est défaussé)', () => {
    const state = scenario({ players: 2, hands: [[8, 2], [9]], current: 0 });
    const { state: after } = run(state, { type: 'play', seat: 0, card: 8, target: 1 });
    expect(after.round?.alive).toEqual([true, true]);
  });

  it('ne peut pas viser un joueur protégé', () => {
    const state = scenario({ players: 3, hands: [[8, 2], [9], [7]], current: 0, protected: [1] });
    expect(() => applyAction(state, { type: 'play', seat: 0, card: 8, target: 1 })).toThrow(/cible/);
  });
});
