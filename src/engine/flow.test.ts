import { describe, expect, it } from 'vitest';
import { applyAction } from './apply.ts';
import { RuleError } from './errors.ts';
import { eventsOfType, firstEvent, run, scenario } from './testing.ts';
import type { RoundState } from './types.ts';

function round(state: { round: RoundState | null }): RoundState {
  if (state.round === null) throw new Error('pas de manche');
  return state.round;
}

describe('déroulé du tour', () => {
  it('après la planque, le tour passe au joueur suivant, qui le commence quand il veut, puis pioche', () => {
    const state = scenario({ players: 3, hands: [[6, 8], [5], [7]], current: 0, deck: [2, 3] });
    const { state: passed, events } = run(state, { type: 'play', seat: 0, card: 6 }, { type: 'hide', seat: 0, cell: 4 });
    expect(round(passed).hideouts[0]).toBe(4);
    expect(firstEvent(events, 'hideoutChosen')?.to).toEqual([0]);
    expect(firstEvent(events, 'hidden')?.to).toBeUndefined();
    // Le tour est passé à J2, mais rien ne bouge tant qu'il ne l'a pas commencé.
    expect(round(passed).current).toBe(1);
    expect(passed.step).toEqual({ kind: 'newTurn', seat: 1 });
    expect(round(passed).hands[1]).toEqual([5]);
    expect(eventsOfType(events, 'turnStarted')).toHaveLength(0);
    expect(() => applyAction(passed, { type: 'startTurn', seat: 2 })).toThrow(/pas à toi/);
    expect(() => applyAction(passed, { type: 'play', seat: 1, card: 5 })).toThrow(RuleError);

    const { state: after, events: started } = run(passed, { type: 'startTurn', seat: 1 });
    expect(round(after).hands[1]).toEqual([5, 3]);
    expect(round(after).deck).toEqual([2]);
    expect(round(after).turn).toBe(2);
    expect(after.step).toEqual({ kind: 'play', seat: 1 });
    expect(firstEvent(started, 'turnStarted')).toMatchObject({ seat: 1, turn: 2 });
    expect(firstEvent(started, 'drewCard')).toMatchObject({ seat: 1, card: 3, to: [1] });
  });

  it('saute les joueurs éliminés', () => {
    const state = scenario({ players: 4, hands: [[6, 8], [], [7], [5]], alive: [true, false, true, true], current: 0 });
    const { state: after } = run(state, { type: 'play', seat: 0, card: 6 }, { type: 'hide', seat: 0, cell: 0 });
    expect(after.step).toEqual({ kind: 'newTurn', seat: 2 });
  });

  it('refuse une action hors de son tour, une carte absente ou une planque inexistante', () => {
    const state = scenario({ players: 3, hands: [[6, 8], [5], [7]], current: 0 });
    expect(() => applyAction(state, { type: 'play', seat: 1, card: 5 })).toThrow(RuleError);
    expect(() => applyAction(state, { type: 'play', seat: 0, card: 3, cells: [0, 1, 2] })).toThrow(/pas cette carte/);
    expect(() => applyAction(state, { type: 'hide', seat: 0, cell: 1 })).toThrow(RuleError);
    expect(() => applyAction(state, { type: 'startTurn', seat: 0 })).toThrow(RuleError);
    const hiding = applyAction(state, { type: 'play', seat: 0, card: 6 }).state;
    expect(() => applyAction(hiding, { type: 'hide', seat: 0, cell: 6 })).toThrow(/n’existe pas/);
    expect(() => applyAction(hiding, { type: 'hide', seat: 0, cell: 1.5 })).toThrow(RuleError);
    expect(() => applyAction(hiding, { type: 'startRound' })).toThrow(RuleError);
  });

  it('refuse un paramètre qui ne concerne pas la carte jouée', () => {
    const state = scenario({ players: 3, hands: [[6, 8], [5], [7]], current: 0 });
    expect(() => applyAction(state, { type: 'play', seat: 0, card: 6, target: 1 })).toThrow(/inattendu/);
  });

  it('ne modifie jamais l’état reçu', () => {
    const state = scenario({ players: 3, hands: [[6, 8], [5], [7]], current: 0 });
    const before = JSON.stringify(state);
    run(state, { type: 'play', seat: 0, card: 8, target: 1 }, { type: 'hide', seat: 0, cell: 2 });
    expect(JSON.stringify(state)).toBe(before);
  });
});

describe('fin de manche à Midi', () => {
  it('se déclenche quand la pioche est vide au début d’un tour, sans attendre le joueur suivant : la plus haute valeur gagne 3 pépites', () => {
    const state = scenario({ players: 3, hands: [[6, 2], [5], [7]], current: 0, deck: [] });
    const { state: after, events } = run(state, { type: 'play', seat: 0, card: 6 }, { type: 'hide', seat: 0, cell: 0 });
    const ended = firstEvent(events, 'roundEnded');
    expect(ended?.result).toMatchObject({ reason: 'midi', winners: [2], capture: false, outlawHolder: null });
    expect(ended?.result.hands).toEqual([[2], [5], [7]]);
    expect(after.nuggets).toEqual([0, 0, 3]);
    expect(after.step).toEqual({ kind: 'newRound' });
    expect(eventsOfType(events, 'turnStarted')).toHaveLength(0);
  });

  it('départage une égalité de valeur par la somme des cartes défaussées', () => {
    const state = scenario({
      players: 3,
      hands: [[6, 5], [5], [2]],
      current: 0,
      deck: [],
      discards: [[], [3], [8]],
    });
    // J1 joue le Croque-mort (6) : J1 et J2 ont un Barman ; défausses : J1 = 6, J2 = 3.
    const { events } = run(state, { type: 'play', seat: 0, card: 6 }, { type: 'hide', seat: 0, cell: 0 });
    expect(firstEvent(events, 'roundEnded')?.result.winners).toEqual([0]);
  });

  it('égalité persistante : tous les ex-aequo prennent 3 pépites', () => {
    const state = scenario({ players: 3, hands: [[6, 5], [5], [2]], current: 0, deck: [], discards: [[], [6], []] });
    const { state: after, events } = run(state, { type: 'play', seat: 0, card: 6 }, { type: 'hide', seat: 0, cell: 0 });
    expect(firstEvent(events, 'roundEnded')?.result.winners).toEqual([0, 1]);
    expect(after.nuggets).toEqual([3, 3, 0]);
  });

  it('le porteur du Hors-la-loi gagne malgré sa valeur 0', () => {
    const state = scenario({ players: 3, hands: [[6, 0], [9], [7]], current: 0, deck: [] });
    const { events } = run(state, { type: 'play', seat: 0, card: 6 }, { type: 'hide', seat: 0, cell: 0 });
    expect(firstEvent(events, 'roundEnded')?.result).toMatchObject({ winners: [0], outlawHolder: 0, capture: false });
  });
});

describe('fin de manche par dernier survivant et fin de partie', () => {
  it('le dernier survivant gagne la manche', () => {
    const state = scenario({ players: 2, hands: [[9, 6], [3]], current: 0 });
    const { state: after, events } = run(state, { type: 'play', seat: 0, card: 9 });
    expect(firstEvent(events, 'roundEnded')?.result).toMatchObject({ reason: 'lastStanding', winners: [1] });
    expect(after.nuggets).toEqual([0, 3]);
  });

  it('termine la partie quand un joueur atteint l’objectif, en fin de manche', () => {
    const state = scenario({ players: 2, hands: [[9, 6], [3]], current: 0, nuggets: [0, 7] });
    const { state: after, events } = run(state, { type: 'play', seat: 0, card: 9 });
    expect(after.nuggets).toEqual([0, 10]);
    expect(after.winner).toBe(1);
    expect(after.step).toEqual({ kind: 'gameOver' });
    expect(firstEvent(events, 'gameEnded')).toMatchObject({ winner: 1, nuggets: [0, 10] });
    expect(() => applyAction(after, { type: 'startRound' })).toThrow(/terminée/);
  });

  it('plusieurs joueurs à l’objectif : le plus riche gagne', () => {
    // À 3 joueurs (objectif 8), J3 gagne la manche et atteint 8, mais J2 en a 9.
    const state = scenario({ players: 3, hands: [[6, 2], [5], [7]], current: 0, deck: [], nuggets: [7, 9, 5] });
    const { state: after } = run(state, { type: 'play', seat: 0, card: 6 }, { type: 'hide', seat: 0, cell: 0 });
    expect(after.nuggets).toEqual([7, 9, 8]);
    expect(after.winner).toBe(1);
    expect(after.step).toEqual({ kind: 'gameOver' });
  });

  it('égalité en tête au-dessus de l’objectif : on joue une manche de plus', () => {
    const state = scenario({ players: 3, hands: [[6, 2], [5], [7]], current: 0, deck: [], nuggets: [0, 9, 6] });
    const { state: after } = run(state, { type: 'play', seat: 0, card: 6 }, { type: 'hide', seat: 0, cell: 0 });
    expect(after.nuggets).toEqual([0, 9, 9]);
    expect(after.winner).toBeNull();
    expect(after.step).toEqual({ kind: 'newRound' });
  });
});
