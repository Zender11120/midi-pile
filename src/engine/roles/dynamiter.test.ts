import { describe, expect, it } from 'vitest';
import { applyAction } from '../apply.ts';
import { eventsOfType, firstEvent, run, scenario, type Scenario } from '../testing.ts';
import type { Action } from '../types.ts';

/**
 * Le poseur est J2 (place 1) : sa dynamite explose au début de son tour, juste après que J1
 * (place 0) a joué un Hors-la-loi sans effet notable puis choisi sa planque, quand J2 commence
 * son tour (sauf si Midi tombe avant).
 */
function explosionSetup(overrides: Partial<Scenario>, j1Cell: number) {
  const state = scenario({
    players: 3,
    hands: [[0, 5], [7], [8]],
    current: 0,
    hideouts: [5, 4, 2],
    dynamites: [{ owner: 1, cells: [0, 1, 2] }],
    ...overrides,
  });
  const actions: Action[] = [
    { type: 'play', seat: 0, card: 0, target: 1 },
    { type: 'hide', seat: 0, cell: j1Cell },
  ];
  const passed = run(state, ...actions);
  if (passed.state.step.kind !== 'newTurn') return passed;
  const started = run(passed.state, { type: 'startTurn', seat: 1 });
  return { state: started.state, events: [...passed.events, ...started.events] };
}

describe('3 : Poseur de dynamite', () => {
  it('pose une dynamite secrète : seul le poseur connaît la zone', () => {
    const state = scenario({ players: 3, hands: [[3, 6], [5], [7]], current: 0 });
    const { state: after, events } = run(state, { type: 'play', seat: 0, card: 3, cells: [0, 2, 4] });
    expect(after.round?.dynamites).toEqual([{ owner: 0, cells: [0, 2, 4] }]);
    expect(firstEvent(events, 'played')).toEqual({ type: 'played', seat: 0, card: 3 });
    expect(firstEvent(events, 'dynamitePlanted')).toEqual({ type: 'dynamitePlanted', owner: 0, cells: [0, 2, 4], to: [0] });
  });

  it('refuse une zone qui n’a pas exactement kd planques distinctes et existantes', () => {
    const state = scenario({ players: 6, hands: [[3, 6], [5], [5], [5], [5], [5]], current: 0 });
    expect(() => applyAction(state, { type: 'play', seat: 0, card: 3, cells: [0, 1] })).toThrow(/exactement 3/);
    expect(() => applyAction(state, { type: 'play', seat: 0, card: 3, cells: [0, 1, 1] })).toThrow(/différentes/);
    expect(() => applyAction(state, { type: 'play', seat: 0, card: 3, cells: [0, 1, 8] })).toThrow(/n’existe pas/);
    expect(() => applyAction(state, { type: 'play', seat: 0, card: 3, cells: [5, 6, 7] })).not.toThrow();
  });

  it('n’explose pas avant que le poseur commence son tour', () => {
    const state = scenario({ players: 3, hands: [[0, 5], [7], [8]], current: 0, hideouts: [5, 4, 2], dynamites: [{ owner: 1, cells: [0, 1, 2] }] });
    const { state: passed, events } = run(state, { type: 'play', seat: 0, card: 0, target: 1 }, { type: 'hide', seat: 0, cell: 1 });
    expect(passed.step).toEqual({ kind: 'newTurn', seat: 1 });
    expect(eventsOfType(events, 'dynamiteExploded')).toHaveLength(0);
    expect(passed.round?.dynamites).toHaveLength(1);
  });

  it('explose au début du prochain tour du poseur : chaque autre joueur caché dans la zone défausse et repioche', () => {
    const { state, events } = explosionSetup({ deck: [6, 3, 4] }, 1);
    expect(firstEvent(events, 'dynamiteExploded')).toEqual({
      type: 'dynamiteExploded',
      owner: 1,
      cells: [0, 1, 2],
      victims: [2, 0],
    });
    expect(eventsOfType(events, 'forcedDiscard').map((e) => [e.seat, e.card, e.cause])).toEqual([
      [2, 8, 'dynamite'],
      [0, 5, 'dynamite'],
    ]);
    expect(eventsOfType(events, 'redrewCard').map((e) => [e.seat, e.card, e.to])).toEqual([
      [2, 4, [2]],
      [0, 3, [0]],
    ]);
    expect(state.round?.hands).toEqual([[3], [7, 6], [4]]);
    expect(state.round?.dynamites).toEqual([]);
    expect(state.step).toEqual({ kind: 'play', seat: 1 });
  });

  it('épargne le poseur, les joueurs hors de la zone et les joueurs protégés', () => {
    const outside = explosionSetup({ hideouts: [5, 0, 4] }, 3);
    expect(firstEvent(outside.events, 'dynamiteExploded')?.victims).toEqual([]);
    const sheltered = explosionSetup({ protected: [2] }, 0);
    expect(firstEvent(sheltered.events, 'dynamiteExploded')?.victims).toEqual([0]);
  });

  it('défausser le Magot élimine la victime, et paie la prime sur sa tête', () => {
    const { state, events } = explosionSetup(
      { hands: [[0, 5], [7], [9]], contracts: [{ hunter: 0, target: 2, paid: false }] },
      5,
    );
    expect(firstEvent(events, 'eliminated')).toMatchObject({ seat: 2, cause: 'loot' });
    expect(state.round?.alive).toEqual([true, true, false]);
    expect(state.nuggets).toEqual([1, 0, 0]);
  });

  it('pioche vide : la victime suivante prend la carte retirée face cachée, puis Midi avant la pioche du poseur', () => {
    const { state, events } = explosionSetup({ deck: [4], setAside: 7 }, 1);
    expect(eventsOfType(events, 'redrew').map((e) => [e.seat, e.from])).toEqual([
      [2, 'deck'],
      [0, 'setAside'],
    ]);
    expect(state.round?.setAside).toBeNull();
    expect(firstEvent(events, 'roundEnded')?.result.reason).toBe('midi');
    expect(state.round?.hands[1]).toEqual([7]);
  });

  it('plus rien à piocher : la victime garde sa carte', () => {
    const { state, events } = explosionSetup({ deck: [4], setAside: null }, 1);
    expect(firstEvent(events, 'nothingToDraw')).toEqual({ type: 'nothingToDraw', seat: 0, cause: 'dynamite' });
    expect(state.round?.hands[0]).toEqual([5]);
  });

  it('pioche vide au début du tour du poseur : Midi tombe avant l’explosion', () => {
    const { events } = explosionSetup({ deck: [] }, 1);
    expect(eventsOfType(events, 'dynamiteExploded')).toHaveLength(0);
    expect(firstEvent(events, 'roundEnded')?.result.reason).toBe('midi');
  });

  it('poseur éliminé avant son tour : sa dynamite disparaît', () => {
    const state = scenario({
      players: 3,
      hands: [[1, 5], [7], [8]],
      current: 0,
      hideouts: [5, 4, 2],
      dynamites: [{ owner: 1, cells: [0, 1, 2] }],
    });
    const { state: after, events } = run(
      state,
      { type: 'play', seat: 0, card: 1, target: 1, guess: 7 },
      { type: 'shoot', seat: 0, cells: [0, 1, 2, 3, 4] },
      { type: 'hide', seat: 0, cell: 0 },
    );
    expect(firstEvent(events, 'dynamiteRemoved')).toEqual({ type: 'dynamiteRemoved', owner: 1 });
    expect(after.round?.dynamites).toEqual([]);
    expect(eventsOfType(events, 'dynamiteExploded')).toHaveLength(0);
  });
});
