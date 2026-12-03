import { describe, expect, it } from 'vitest';
import { applyAction } from '../apply.ts';
import { eventsOfType, firstEvent, run, scenario } from '../testing.ts';

describe('2 : Chasseur de primes', () => {
  it('signe un contrat secret : le public ne voit pas la cible', () => {
    const state = scenario({ players: 3, hands: [[2, 6], [5], [7]], current: 0 });
    const { state: after, events } = run(state, { type: 'play', seat: 0, card: 2, target: 2 });
    expect(after.round?.contracts).toEqual([{ hunter: 0, target: 2, paid: false }]);
    expect(firstEvent(events, 'played')).toEqual({ type: 'played', seat: 0, card: 2 });
    expect(firstEvent(events, 'contractSigned')).toEqual({ type: 'contractSigned', hunter: 0, target: 2, to: [0] });
  });

  it('ne peut viser ni soi-même ni un joueur protégé', () => {
    const state = scenario({ players: 3, hands: [[2, 6], [5], [7]], current: 0, protected: [1] });
    expect(() => applyAction(state, { type: 'play', seat: 0, card: 2, target: 0 })).toThrow(/cible/);
    expect(() => applyAction(state, { type: 'play', seat: 0, card: 2, target: 1 })).toThrow(/cible/);
  });

  it('contrat payé : +1 pépite dès que la cible est éliminée, publiquement', () => {
    const state = scenario({
      players: 3,
      hands: [[1, 6], [5], [7]],
      current: 0,
      contracts: [{ hunter: 2, target: 1, paid: false }],
      nuggets: [0, 0, 2],
    });
    const { state: after, events } = run(
      state,
      { type: 'play', seat: 0, card: 1, target: 1, guess: 5 },
      { type: 'shoot', seat: 0, cells: [1, 2, 3, 4, 5] },
    );
    expect(after.nuggets).toEqual([0, 0, 3]);
    expect(after.round?.contracts).toEqual([{ hunter: 2, target: 1, paid: true }]);
    expect(firstEvent(events, 'bountyPaid')).toEqual({ type: 'bountyPaid', hunter: 2, target: 1, amount: 1 });
  });

  it('contrat payé même si le Chasseur est déjà éliminé, quelle que soit la cause (ici le Magot)', () => {
    const state = scenario({
      players: 4,
      hands: [[9, 6], [5], [7], []],
      current: 0,
      alive: [true, true, true, false],
      contracts: [
        { hunter: 3, target: 0, paid: false },
        { hunter: 1, target: 0, paid: false },
      ],
    });
    const { state: after, events } = run(state, { type: 'play', seat: 0, card: 9 });
    expect(after.nuggets).toEqual([0, 1, 0, 1]);
    expect(eventsOfType(events, 'bountyPaid')).toHaveLength(2);
  });

  it('capture : à Midi, un Chasseur vivant avec un contrat sur le porteur du Hors-la-loi gagne', () => {
    const state = scenario({
      players: 3,
      hands: [[6, 2], [0], [3]],
      current: 0,
      deck: [],
      contracts: [{ hunter: 2, target: 1, paid: false }],
    });
    const { state: after, events } = run(state, { type: 'play', seat: 0, card: 6 }, { type: 'hide', seat: 0, cell: 0 });
    expect(firstEvent(events, 'roundEnded')?.result).toMatchObject({
      reason: 'midi',
      winners: [2],
      capture: true,
      outlawHolder: 1,
      contracts: [{ hunter: 2, target: 1, paid: false }],
    });
    expect(after.nuggets).toEqual([0, 0, 3]);
  });

  it('pas de capture si le Chasseur est éliminé : le Hors-la-loi gagne', () => {
    const state = scenario({
      players: 4,
      hands: [[6, 2], [0], [3], []],
      current: 0,
      deck: [],
      alive: [true, true, true, false],
      contracts: [{ hunter: 3, target: 1, paid: false }],
    });
    const { events } = run(state, { type: 'play', seat: 0, card: 6 }, { type: 'hide', seat: 0, cell: 0 });
    expect(firstEvent(events, 'roundEnded')?.result).toMatchObject({ winners: [1], capture: false, outlawHolder: 1 });
  });

  it('pas de capture quand le contrat vise un autre joueur', () => {
    const state = scenario({
      players: 3,
      hands: [[6, 2], [0], [3]],
      current: 0,
      deck: [],
      contracts: [{ hunter: 2, target: 0, paid: false }],
    });
    const { events } = run(state, { type: 'play', seat: 0, card: 6 }, { type: 'hide', seat: 0, cell: 0 });
    expect(firstEvent(events, 'roundEnded')?.result).toMatchObject({ winners: [1], capture: false });
  });

  it('plusieurs Chasseurs vivants sur le porteur : départagés comme une fin de manche', () => {
    const state = scenario({
      players: 4,
      hands: [[6, 7], [0], [5], [8]],
      current: 0,
      deck: [],
      contracts: [
        { hunter: 0, target: 1, paid: false },
        { hunter: 3, target: 1, paid: false },
      ],
    });
    const { events } = run(state, { type: 'play', seat: 0, card: 6 }, { type: 'hide', seat: 0, cell: 0 });
    expect(firstEvent(events, 'roundEnded')?.result).toMatchObject({ winners: [3], capture: true });
  });

  it('Chasseur ivre : la cible tirée au hasard reste secrète', () => {
    const state = scenario({ players: 3, hands: [[2, 6], [5], [7]], current: 0, drunk: [0] });
    const { state: after, events } = run(state, { type: 'play', seat: 0, card: 2 });
    const aim = firstEvent(events, 'drunkAim');
    expect(aim?.to).toEqual([0]);
    expect(after.round?.contracts).toEqual([{ hunter: 0, target: aim?.targets[0], paid: false }]);
    expect(after.round?.drunk[0]).toBe(false);
  });
});
