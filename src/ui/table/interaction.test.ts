import { describe, expect, it } from 'vitest';
import { scenario } from '../../engine/testing.ts';
import { viewFor } from '../../engine/view.ts';
import { EMPTY_DRAFT, interactionFor, toggleCell, toggleTarget, type Draft } from './interaction.ts';

const draft = (patch: Partial<Draft>): Draft => ({ ...EMPTY_DRAFT, ...patch });

describe('saisie d’un coup', () => {
  it('demande la carte, puis la cible, la carte nommée et la confirmation (Pistolero)', () => {
    const view = viewFor(scenario({ players: 3, hands: [[1, 6], [7], [5]] }), 0);
    expect(interactionFor(view, EMPTY_DRAFT).kind).toBe('card');
    expect(interactionFor(view, draft({ card: 1 }))).toEqual({ kind: 'targets', card: 1, count: 1, candidates: [1, 2] });
    const guess = interactionFor(view, draft({ card: 1, targets: [2] }));
    expect(guess).toMatchObject({ kind: 'guess', target: 2 });
    expect(guess.kind === 'guess' && guess.allowed).not.toContain(1);
    expect(interactionFor(view, draft({ card: 1, targets: [2], guess: 5 }))).toEqual({
      kind: 'confirm',
      card: 1,
      reason: 'normal',
      action: { type: 'play', seat: 0, card: 1, target: 2, guess: 5 },
    });
  });

  it('Dynamite, Barman, inspection du Pisteur : des planques, sans confirmation', () => {
    const view = viewFor(scenario({ players: 3, hands: [[3, 4], [7], [5]] }), 0);
    const dynamite = interactionFor(view, draft({ card: 3 }));
    expect(dynamite).toMatchObject({ kind: 'cells', purpose: 'dynamite', count: view.table.dynamiteZone });
    expect(dynamite.kind === 'cells' && dynamite.build([0, 2, 4])).toEqual({ type: 'play', seat: 0, card: 3, cells: [0, 2, 4] });
    expect(interactionFor(view, draft({ card: 4 }))).toEqual({ kind: 'mode', card: 4 });
    const inspect = interactionFor(view, draft({ card: 4, mode: 'inspect' }));
    expect(inspect.kind === 'cells' && inspect.build([1, 2])).toEqual({ type: 'play', seat: 0, card: 4, mode: 'inspect', cells: [1, 2] });
    expect(interactionFor(view, draft({ card: 4, mode: 'look' }))).toMatchObject({ kind: 'targets', count: 2 });
    expect(interactionFor(view, draft({ card: 4, mode: 'look', targets: [2, 1] }))).toMatchObject({
      kind: 'confirm',
      action: { mode: 'look', targets: [2, 1] },
    });
  });

  it('ivre ou sans cible possible : on joue sans cible, après confirmation', () => {
    const drunk = viewFor(scenario({ players: 3, hands: [[7, 6], [7], [5]], drunk: [0] }), 0);
    expect(interactionFor(drunk, draft({ card: 7 }))).toEqual({
      kind: 'confirm',
      card: 7,
      reason: 'drunk',
      action: { type: 'play', seat: 0, card: 7 },
    });
    const nobody = viewFor(scenario({ players: 2, hands: [[8, 6], [7]], protected: [1] }), 0);
    expect(interactionFor(nobody, draft({ card: 8 }))).toMatchObject({ kind: 'confirm', reason: 'noTarget' });
    const loot = viewFor(scenario({ players: 2, hands: [[9, 6], [7]] }), 0);
    expect(interactionFor(loot, draft({ card: 9 }))).toMatchObject({ kind: 'confirm', reason: 'loot' });
  });

  it('hors de son tour : attendre ; tirer, se cacher, nommer une carte quand la partie le demande', () => {
    const state = scenario({ players: 3, hands: [[1, 6], [7], [5]] });
    expect(interactionFor(viewFor(state, 1), EMPTY_DRAFT).kind).toBe('wait');
    state.step = { kind: 'shoot', seat: 0, target: 1, guess: 7, shots: 5 };
    expect(interactionFor(viewFor(state, 0), EMPTY_DRAFT)).toMatchObject({ kind: 'cells', purpose: 'shoot', count: 5 });
    state.step = { kind: 'hide', seat: 0 };
    const hide = interactionFor(viewFor(state, 0), EMPTY_DRAFT);
    expect(hide.kind === 'cells' && hide.build([4])).toEqual({ type: 'hide', seat: 0, cell: 4 });
    state.step = { kind: 'guess', seat: 0, card: 7, target: 2 };
    expect(interactionFor(viewFor(state, 0), EMPTY_DRAFT)).toMatchObject({ kind: 'guess', target: 2 });
    expect(interactionFor(viewFor(state, 0), draft({ guess: 9 }))).toMatchObject({
      kind: 'confirm',
      action: { type: 'guess', seat: 0, guess: 9 },
    });
    state.step = { kind: 'duel', attacker: 1, defender: 0, guess: 3, reactions: [null, null] };
    expect(interactionFor(viewFor(state, 0), EMPTY_DRAFT).kind).toBe('duel');
    expect(interactionFor(viewFor(state, 2), EMPTY_DRAFT).kind).toBe('wait');
  });

  it('les tapes ajoutent et retirent des cibles et des planques', () => {
    expect(toggleTarget(EMPTY_DRAFT, 2, 1).targets).toEqual([2]);
    expect(toggleTarget(draft({ targets: [2] }), 1, 1).targets).toEqual([1]);
    expect(toggleTarget(draft({ targets: [2] }), 1, 2).targets).toEqual([2, 1]);
    expect(toggleTarget(draft({ targets: [2, 1] }), 2, 2).targets).toEqual([1]);
    expect(toggleCell([], 3, 2)).toEqual([3]);
    expect(toggleCell([3], 3, 2)).toEqual([]);
    expect(toggleCell([3, 1], 4, 2)).toEqual([3, 1]);
  });
});
