// @vitest-environment happy-dom
/**
 * La Planque : choisir des planques dans la rue, une tape chacune, le coup part à la dernière.
 * La table est branchée sur un client figé, construit à partir d'une vraie situation de jeu.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ClientSnapshot, GameClient, LogEntry } from '../../client/types.ts';
import { applyAction } from '../../engine/apply.ts';
import { CARD } from '../../engine/cards.ts';
import { scenario } from '../../engine/testing.ts';
import type { Action, GameEvent, GameState } from '../../engine/types.ts';
import { viewFor } from '../../engine/view.ts';
import { cardLabel } from '../text/cards.ts';
import { GameTable } from './GameTable.tsx';

afterEach(cleanup);

/** Un client qui montre toujours la même situation et garde les actions envoyées. */
function frozenClient(state: GameState, events: GameEvent[] = []): { client: GameClient; sent: Action[] } {
  const sent: Action[] = [];
  const log: LogEntry[] = events.map((event, i) => ({ id: i + 1, batch: 1, event }));
  const snapshot: ClientSnapshot = { view: viewFor(state, 0), log, pending: false };
  const client: GameClient = {
    seat: 0,
    isHost: true,
    getSnapshot: () => snapshot,
    subscribe: () => () => {},
    send: async (action) => {
      sent.push(action);
    },
    skip: () => {},
    dispose: () => {},
  };
  return { client, sent };
}

function show(state: GameState, events: GameEvent[] = []): Action[] {
  const { client, sent } = frozenClient(state, events);
  render(<GameTable client={client} onHome={() => {}} onReplay={() => {}} />);
  return sent;
}

function cell(n: number): HTMLElement {
  return screen.getByRole('button', { name: new RegExp(`^Planque ${n}( |$)`) });
}

async function tap(element: HTMLElement): Promise<void> {
  await act(async () => {
    fireEvent.click(element);
  });
}

/** 4 joueurs, le joueur i caché en planque i + 1 ; J1 (place 0) a le Pistolero et un Barman. */
function table(): GameState {
  return scenario({ players: 4, hands: [[CARD.gunslinger, CARD.barman], [CARD.dynamiter], [CARD.tracker], [CARD.undertaker]] });
}

/** J1 a visé J2 en nommant une mauvaise carte : il a 2 tirs (4 joueurs). */
function shooting(): GameState {
  return applyAction(table(), { type: 'play', seat: 0, card: CARD.gunslinger, target: 1, guess: CARD.tracker }).state;
}

describe('La Planque', () => {
  it('compte les planques touchées et tire à la dernière tape', async () => {
    const sent = show(shooting());
    const street = screen.getByLabelText('La rue');
    expect(within(street).getByText('🎯 Touche 2 planques où tirer. (0/2)')).toBeDefined();
    await tap(cell(3));
    expect(cell(3).getAttribute('aria-pressed')).toBe('true');
    expect(within(street).getByText('🎯 Touche 2 planques où tirer. (1/2)')).toBeDefined();
    // Toucher à nouveau une planque choisie la libère.
    await tap(cell(3));
    expect(cell(3).getAttribute('aria-pressed')).toBe('false');
    expect(within(street).getByText('🎯 Touche 2 planques où tirer. (0/2)')).toBeDefined();
    await tap(cell(5));
    expect(sent).toEqual([]);
    await tap(cell(2));
    expect(sent).toEqual([{ type: 'shoot', seat: 0, cells: [4, 1] }]);
  });

  it('se cacher : une seule tape, et rester sur sa planque est permis', async () => {
    const hiding = applyAction(shooting(), { type: 'shoot', seat: 0, cells: [4, 5] }).state;
    expect(hiding.step.kind).toBe('hide');
    const sent = show(hiding);
    expect(within(screen.getByLabelText('La rue')).getByText('🤠 Touche la planque où tu te caches.')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Planque 1 (ta planque)' })).toBeDefined();
    await tap(cell(1));
    expect(sent).toEqual([{ type: 'hide', seat: 0, cell: 0 }]);
  });

  it('pose la dynamite : la carte, puis les planques du piège', async () => {
    const state = scenario({ players: 4, hands: [[CARD.dynamiter, CARD.barman], [CARD.loot], [CARD.tracker], [CARD.undertaker]] });
    const sent = show(state);
    expect(screen.queryByText(/Touche 3 planques à piéger/)).toBeNull();
    await tap(within(screen.getByRole('group', { name: 'Ta main' })).getByRole('button', { name: cardLabel(CARD.dynamiter) }));
    expect(within(screen.getByLabelText('La rue')).getByText('🧨 Touche 3 planques à piéger. (0/3)')).toBeDefined();
    await tap(cell(2));
    await tap(cell(4));
    expect(within(cell(4)).getByText('🧨')).toBeDefined();
    await tap(cell(6));
    expect(sent).toEqual([{ type: 'play', seat: 0, card: CARD.dynamiter, cells: [1, 3, 5] }]);
  });

  it('hors de son choix, la rue ne se touche pas', () => {
    const state = applyAction(table(), { type: 'play', seat: 0, card: CARD.barman, cells: [3, 4, 5] }).state;
    const waiting = applyAction(state, { type: 'hide', seat: 0, cell: 0 }).state;
    expect(waiting.step.kind).toBe('play');
    show(waiting);
    for (let n = 1; n <= 6; n++) {
      expect((cell(n) as HTMLButtonElement).disabled).toBe(true);
      expect(cell(n).hasAttribute('aria-pressed')).toBe(false);
    }
    // Pas de consigne dans la rue ; seule ma planque est marquée.
    expect(screen.queryByText(/^(🤠|🎯|🧨|🥃|🔍) Touche/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Planque 1 (ta planque)' })).toBeDefined();
  });

  it('fait trembler les planques touchées par le dernier coup', () => {
    const state = table();
    show(state, [
      { type: 'shotsFired', seat: 2, cells: [0] },
      { type: 'dynamiteExploded', owner: 1, cells: [1, 2, 3], victims: [] },
    ]);
    for (const n of [2, 3, 4]) expect(cell(n).className).toContain('flash-boom');
    for (const n of [1, 5, 6]) expect(cell(n).className).not.toContain('flash');
  });
});
