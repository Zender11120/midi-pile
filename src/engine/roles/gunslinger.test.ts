import { describe, expect, it } from 'vitest';
import { applyAction } from '../apply.ts';
import { eventsOfType, firstEvent, run, scenario } from '../testing.ts';

// À 3 joueurs : kg = 5, kb = 2, N = 6. À 2 joueurs : kg = 3, kb = 2. À 6 joueurs : kg = 6, kb = 3, N = 8.
function threePlayers(targetCard: 0 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 = 5) {
  return scenario({ players: 3, hands: [[1, 6], [targetCard], [7]], current: 0, hideouts: [0, 1, 2] });
}

describe('1 : Pistolero', () => {
  it('bonne carte : le tireur reçoit kg tirs, et lui seul le sait', () => {
    const { state, events } = run(threePlayers(5), { type: 'play', seat: 0, card: 1, target: 1, guess: 5 });
    expect(state.step).toEqual({ kind: 'shoot', seat: 0, target: 1, guess: 5, shots: 5 });
    expect(firstEvent(events, 'played')).toEqual({ type: 'played', seat: 0, card: 1, target: 1, guess: 5 });
    expect(firstEvent(events, 'shotsGranted')).toEqual({ type: 'shotsGranted', seat: 0, shots: 5, to: [0] });
  });

  it('mauvaise carte : kb tirs', () => {
    const { state } = run(threePlayers(5), { type: 'play', seat: 0, card: 1, target: 1, guess: 7 });
    expect(state.step).toMatchObject({ kind: 'shoot', shots: 2 });
  });

  it('suit le tableau des paramètres : 3/2 tirs à 2 joueurs, 6/3 à 6 joueurs', () => {
    const two = scenario({ players: 2, hands: [[1, 6], [5]], current: 0 });
    expect(run(two, { type: 'play', seat: 0, card: 1, target: 1, guess: 5 }).state.step).toMatchObject({ shots: 3 });
    expect(run(two, { type: 'play', seat: 0, card: 1, target: 1, guess: 6 }).state.step).toMatchObject({ shots: 2 });
    const six = scenario({ players: 6, hands: [[1, 6], [5], [5], [5], [5], [5]], current: 0 });
    expect(run(six, { type: 'play', seat: 0, card: 1, target: 3, guess: 5 }).state.step).toMatchObject({ shots: 6 });
    expect(run(six, { type: 'play', seat: 0, card: 1, target: 3, guess: 4 }).state.step).toMatchObject({ shots: 3 });
  });

  it('Magot lourd : une planque visée de plus quand la cible porte le Magot', () => {
    expect(run(threePlayers(9), { type: 'play', seat: 0, card: 1, target: 1, guess: 9 }).state.step).toMatchObject({
      shots: 6,
    });
    expect(run(threePlayers(9), { type: 'play', seat: 0, card: 1, target: 1, guess: 4 }).state.step).toMatchObject({
      shots: 3,
    });
  });

  it('planque touchée et bonne carte : la cible est éliminée', () => {
    const { state, events } = run(
      threePlayers(5),
      { type: 'play', seat: 0, card: 1, target: 1, guess: 5 },
      { type: 'shoot', seat: 0, cells: [1, 2, 3, 4, 5] },
    );
    expect(state.round?.alive).toEqual([true, false, true]);
    expect(firstEvent(events, 'shotResult')).toEqual({ type: 'shotResult', shooter: 0, target: 1, outcome: 'kill' });
    expect(firstEvent(events, 'eliminated')).toMatchObject({ seat: 1, cause: 'shot', revealed: [5] });
    expect(firstEvent(events, 'shotsFired')?.to).toEqual([0]);
    expect(state.step).toEqual({ kind: 'hide', seat: 0 });
  });

  it('planque touchée mais mauvaise carte : le tireur voit la carte, en privé', () => {
    const { state, events } = run(
      threePlayers(5),
      { type: 'play', seat: 0, card: 1, target: 1, guess: 7 },
      { type: 'shoot', seat: 0, cells: [1, 4] },
    );
    expect(state.round?.alive).toEqual([true, true, true]);
    expect(firstEvent(events, 'shotResult')?.outcome).toBe('seen');
    expect(firstEvent(events, 'cardSeen')).toEqual({ type: 'cardSeen', seat: 0, target: 1, card: 5, to: [0] });
  });

  it('planque manquée : rien ne se passe, même avec la bonne carte', () => {
    const { state, events } = run(
      threePlayers(5),
      { type: 'play', seat: 0, card: 1, target: 1, guess: 5 },
      { type: 'shoot', seat: 0, cells: [0, 2, 3, 4, 5] },
    );
    expect(state.round?.alive).toEqual([true, true, true]);
    expect(firstEvent(events, 'shotResult')?.outcome).toBe('miss');
    expect(eventsOfType(events, 'cardSeen')).toHaveLength(0);
  });

  it('ne laisse jamais nommer le Pistolero et exige une carte nommée', () => {
    expect(() => applyAction(threePlayers(), { type: 'play', seat: 0, card: 1, target: 1, guess: 1 })).toThrow(
      /sauf le Pistolero/,
    );
    expect(() => applyAction(threePlayers(), { type: 'play', seat: 0, card: 1, target: 1 })).toThrow(/Nomme/);
  });

  it('exige exactement le nombre de planques accordé, distinctes et existantes, et seulement du tireur', () => {
    const aiming = run(threePlayers(5), { type: 'play', seat: 0, card: 1, target: 1, guess: 7 }).state;
    expect(() => applyAction(aiming, { type: 'shoot', seat: 0, cells: [1] })).toThrow(/exactement 2/);
    expect(() => applyAction(aiming, { type: 'shoot', seat: 0, cells: [1, 1] })).toThrow(/différentes/);
    expect(() => applyAction(aiming, { type: 'shoot', seat: 0, cells: [1, 6] })).toThrow(/n’existe pas/);
    expect(() => applyAction(aiming, { type: 'shoot', seat: 1, cells: [1, 2] })).toThrow(/pas à toi/);
    expect(() => applyAction(aiming, { type: 'hide', seat: 0, cell: 1 })).toThrow();
  });

  it('abattre le dernier adversaire termine la manche', () => {
    const state = scenario({ players: 2, hands: [[1, 6], [4]], current: 0, hideouts: [0, 3] });
    const { state: after } = run(
      state,
      { type: 'play', seat: 0, card: 1, target: 1, guess: 4 },
      { type: 'shoot', seat: 0, cells: [3, 4, 5] },
    );
    expect(after.lastRound).toMatchObject({ reason: 'lastStanding', winners: [0] });
    expect(after.nuggets).toEqual([3, 0]);
  });

  it('ne peut pas viser un joueur protégé', () => {
    const state = scenario({ players: 3, hands: [[1, 6], [5], [7]], current: 0, protected: [1] });
    expect(() => applyAction(state, { type: 'play', seat: 0, card: 1, target: 1, guess: 5 })).toThrow(/cible/);
  });
});
