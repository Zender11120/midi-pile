import { describe, expect, it } from 'vitest';
import { applyAction } from '../apply.ts';
import { firstEvent, run, scenario } from '../testing.ts';

describe('0 : Hors-la-loi joué', () => {
  it('vole 1 pépite à la cible, publiquement', () => {
    const state = scenario({ players: 3, hands: [[0, 6], [5], [7]], current: 0, nuggets: [1, 4, 2] });
    const { state: after, events } = run(state, { type: 'play', seat: 0, card: 0, target: 1 });
    expect(after.nuggets).toEqual([2, 3, 2]);
    expect(firstEvent(events, 'stole')).toEqual({ type: 'stole', thief: 0, victim: 1, amount: 1 });
    expect(firstEvent(events, 'played')).toEqual({ type: 'played', seat: 0, card: 0, target: 1 });
    expect(after.step).toEqual({ kind: 'hide', seat: 0 });
  });

  it('peut viser un joueur sans pépite : ne vole rien', () => {
    const state = scenario({ players: 2, hands: [[0, 6], [5]], current: 0, nuggets: [3, 0] });
    const { state: after, events } = run(state, { type: 'play', seat: 0, card: 0, target: 1 });
    expect(after.nuggets).toEqual([3, 0]);
    expect(firstEvent(events, 'stole')?.amount).toBe(0);
  });

  it('ne peut viser ni soi-même, ni un joueur protégé, ni un joueur éliminé', () => {
    const state = scenario({
      players: 4,
      hands: [[0, 6], [5], [7], []],
      current: 0,
      protected: [1],
      alive: [true, true, true, false],
    });
    for (const target of [0, 1, 3]) {
      expect(() => applyAction(state, { type: 'play', seat: 0, card: 0, target })).toThrow(/cible/);
    }
    expect(() => applyAction(state, { type: 'play', seat: 0, card: 0 })).toThrow(/cible/);
  });

  it('sans cible possible, est joué sans effet', () => {
    const state = scenario({ players: 2, hands: [[0, 6], [5]], current: 0, protected: [1], nuggets: [0, 4] });
    expect(() => applyAction(state, { type: 'play', seat: 0, card: 0, target: 1 })).toThrow(/Aucune cible/);
    const { state: after, events } = run(state, { type: 'play', seat: 0, card: 0 });
    expect(after.nuggets).toEqual([0, 4]);
    expect(firstEvent(events, 'noEffect')).toEqual({ type: 'noEffect', seat: 0, card: 0 });
    expect(after.round?.discards[0]).toEqual([0]);
    expect(after.step).toEqual({ kind: 'hide', seat: 0 });
  });

  it('le vol peut dépasser l’objectif sans finir la partie avant la fin de manche', () => {
    const state = scenario({ players: 3, hands: [[0, 6], [5], [7]], current: 0, nuggets: [7, 1, 0], deck: [4] });
    const { state: after } = run(state, { type: 'play', seat: 0, card: 0, target: 1 }, { type: 'hide', seat: 0, cell: 0 });
    expect(after.nuggets).toEqual([8, 0, 0]);
    expect(after.winner).toBeNull();
    expect(after.step).toEqual({ kind: 'newTurn', seat: 1 });
  });
});
