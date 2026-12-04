import { describe, expect, it } from 'vitest';
import { applyAction } from '../apply.ts';
import { firstEvent, run, scenario } from '../testing.ts';

describe('6 : Croque-mort', () => {
  it('rend le joueur intouchable : les cartes ciblées ne peuvent plus le viser', () => {
    const state = scenario({ players: 3, hands: [[6, 2], [8, 0], [7]], current: 0, deck: [5, 5] });
    const { state: protectedState } = run(
      state,
      { type: 'play', seat: 0, card: 6 },
      { type: 'hide', seat: 0, cell: 0 },
      { type: 'startTurn', seat: 1 },
    );
    expect(protectedState.round?.protected).toEqual([true, false, false]);
    expect(() => applyAction(protectedState, { type: 'play', seat: 1, card: 8, target: 0 })).toThrow(/cible/);
    expect(() => applyAction(protectedState, { type: 'play', seat: 1, card: 0, target: 0 })).toThrow(/cible/);
    expect(() => applyAction(protectedState, { type: 'play', seat: 1, card: 8, target: 2 })).not.toThrow();
  });

  it('la protection prend fin au début de son prochain tour', () => {
    const state = scenario({ players: 2, hands: [[6, 2], [5]], current: 0, deck: [3, 4, 5, 6] });
    const { state: after, events } = run(
      state,
      { type: 'play', seat: 0, card: 6 },
      { type: 'hide', seat: 0, cell: 0 },
      { type: 'startTurn', seat: 1 },
      { type: 'play', seat: 1, card: 6 },
      { type: 'hide', seat: 1, cell: 1 },
    );
    // Le tour m'est passé : je suis encore intouchable tant que je ne l'ai pas commencé.
    expect(after.round?.protected).toEqual([true, true]);
    const { state: started, events: startEvents } = run(after, { type: 'startTurn', seat: 0 });
    events.push(...startEvents);
    expect(started.round?.current).toBe(0);
    expect(started.round?.protected).toEqual([false, true]);
    expect(firstEvent(events, 'protectionEnded')).toEqual({ type: 'protectionEnded', seat: 0 });
  });

  it('à 2 joueurs, l’adversaire protégé rend les cartes ciblées sans effet', () => {
    const state = scenario({ players: 2, hands: [[8, 2], [5]], current: 0, protected: [1] });
    const { state: after, events } = run(state, { type: 'play', seat: 0, card: 8 });
    expect(firstEvent(events, 'noEffect')).toBeDefined();
    expect(after.round?.hands).toEqual([[2], [5]]);
  });
});
