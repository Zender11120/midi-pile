// @vitest-environment happy-dom
/**
 * La carte posée en grand sur la table : elle raconte chaque coup joué pendant que l'écran est
 * ouvert et reste jusqu'à ce que le tour passe ; elle se range d'une tape, et revient quand une
 * suite arrive.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TABLE_STORY } from '../../config/ui.ts';
import { applyAction } from '../../engine/apply.ts';
import { CARD } from '../../engine/cards.ts';
import { run, scenario } from '../../engine/testing.ts';
import type { GameEvent, GameState } from '../../engine/types.ts';
import { eventsFor, viewFor } from '../../engine/view.ts';
import { cardLabel } from '../text/cards.ts';
import { GameTable } from './GameTable.tsx';
import { scriptedClient } from './testClient.ts';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** Laisse passer le temps, puis la minuterie (immédiate) qui range la carte. */
function elapse(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
  act(() => {
    vi.advanceTimersByTime(0);
  });
}

/** Le temps de lire, quand la carte ne peut pas attendre le tour suivant (planque, fin de manche). */
const SHOWN = TABLE_STORY.enterMs + TABLE_STORY.holdMs;

/** Bien plus que le temps de lire. */
const LONG = 60_000;

async function tap(element: HTMLElement): Promise<void> {
  await act(async () => {
    fireEvent.click(element);
  });
}

function story(): HTMLElement | null {
  return screen.queryByRole('status', { name: 'Sur la table' });
}

/** 4 joueurs, au tour de J2 ; j'ai le Pistolero. */
function theirTurn(): GameState {
  return scenario({ players: 4, current: 1, hands: [[CARD.gunslinger], [CARD.gunslinger, CARD.barman], [CARD.tracker], [CARD.undertaker]] });
}

const J2_SHOOTS: GameEvent[] = [
  { type: 'turnStarted', seat: 1, turn: 2 },
  { type: 'played', seat: 1, card: CARD.gunslinger, target: 0, guess: CARD.barman },
];

function show(state: GameState, events: GameEvent[] = []) {
  const scripted = scriptedClient(viewFor(state, 0), events);
  render(<GameTable client={scripted.client} onHome={() => {}} onReplay={() => {}} />);
  return scripted;
}

describe('La carte posée sur la table', () => {
  it('ne rejoue pas les coups joués avant l’ouverture de l’écran', () => {
    show(theirTurn(), J2_SHOOTS);
    expect(story()).toBeNull();
  });

  it('pose en grand la carte jouée, avec le coup et ses suites, et la garde jusqu’à ce que le tour passe', () => {
    const { push } = show(theirTurn());
    push(J2_SHOOTS);
    const shown = story();
    if (shown === null) throw new Error('carte absente');
    expect(within(shown).getByText('Pistolero')).toBeDefined();
    expect(within(shown).getByText('J2 joue le Pistolero sur toi et nomme le Barman.')).toBeDefined();
    // Le résultat du tir arrive : il s'ajoute sous la carte.
    push([{ type: 'shotResult', shooter: 1, target: 0, outcome: 'miss' }]);
    expect(within(shown).getByText('Raté !')).toBeDefined();
    // Rien ne la presse : elle reste tant que le tour n'est pas passé.
    elapse(LONG);
    expect(story()).not.toBeNull();
    // J3 commence son tour : la carte rejoint la défausse de J2.
    push([
      { type: 'hidden', seat: 1 },
      { type: 'turnStarted', seat: 2, turn: 3 },
    ]);
    elapse(TABLE_STORY.enterMs);
    expect(story()).toBeNull();
  });

  it('une tape la range aussitôt ; une suite tardive la fait revenir', () => {
    const { push } = show(theirTurn());
    push(J2_SHOOTS);
    const shown = story();
    if (shown === null) throw new Error('carte absente');
    act(() => {
      fireEvent.click(shown);
    });
    elapse(0);
    expect(story()).toBeNull();
    push([{ type: 'shotResult', shooter: 1, target: 0, outcome: 'seen' }]);
    expect(within(story() ?? document.body).getByText('Touché ! Mauvaise carte : J2 voit ta carte.')).toBeDefined();
  });

  it('revient au milieu de la rue si une suite arrive pendant son départ', () => {
    const { push } = show(theirTurn());
    push(J2_SHOOTS);
    // Une tape : la carte part…
    act(() => {
      fireEvent.click(story() ?? document.body);
    });
    expect(story()?.className).toContain('is-leaving');
    // … mais le résultat du tir arrive avant qu'elle soit rangée : elle revient le raconter, et reste.
    push([{ type: 'shotResult', shooter: 1, target: 0, outcome: 'miss' }]);
    expect(story()?.className).not.toContain('is-leaving');
    elapse(LONG);
    expect(within(story() ?? document.body).getByText('Raté !')).toBeDefined();
  });

  it('se range sans attendre quand je dois viser des planques', async () => {
    const mine = scenario({ players: 4, hands: [[CARD.dynamiter, CARD.barman], [CARD.loot], [CARD.tracker], [CARD.undertaker]] });
    const { push } = show(mine);
    push([{ type: 'played', seat: 3, card: CARD.undertaker }]);
    expect(story()).not.toBeNull();
    await act(async () => {
      fireEvent.click(within(screen.getByRole('group', { name: 'Ta main' })).getByRole('button', { name: cardLabel(CARD.dynamiter) }));
    });
    expect(story()?.className).toContain('is-docking');
    elapse(TABLE_STORY.enterMs);
    expect(story()).toBeNull();
  });

  it('pendant que je choisis ma planque : reste le temps de lire, puis libère la rue', () => {
    const played = applyAction(
      scenario({ players: 4, hands: [[CARD.barman, CARD.tracker], [CARD.loot], [CARD.tracker], [CARD.undertaker]] }),
      { type: 'play', seat: 0, card: CARD.barman, cells: [1, 2, 3] },
    );
    expect(played.state.step.kind).toBe('hide');
    const { push } = show(played.state);
    push(played.events.filter((e) => e.to === undefined || e.to.includes(0)));
    const shown = story();
    expect(shown?.className).not.toContain('is-docking');
    expect(within(shown ?? document.body).getByText('Tu joues le Barman et sers une tournée.')).toBeDefined();
    elapse(SHOWN);
    expect(story()).toBeNull();
  });

  it('quand le tour m’est passé, attend que je pioche', async () => {
    const before = scenario({ players: 3, current: 2, hands: [[CARD.barman], [CARD.tracker], [CARD.undertaker, CARD.tracker]] });
    const passed = run(before, { type: 'play', seat: 2, card: CARD.undertaker }, { type: 'hide', seat: 2, cell: 1 });
    expect(passed.state.step).toEqual({ kind: 'newTurn', seat: 0 });
    const { push, sent } = show(before);
    push(eventsFor(passed.events, 0), viewFor(passed.state, 0));
    expect(within(story() ?? document.body).getByText('J3 joue le Croque-mort : intouchable jusqu’à son prochain tour.')).toBeDefined();
    expect(screen.getByText('Pioche quand tu veux pour commencer ton tour.')).toBeDefined();
    elapse(LONG);
    expect(story()).not.toBeNull();
    await tap(screen.getByRole('button', { name: 'Piocher' }));
    expect(sent).toEqual([{ type: 'startTurn', seat: 0 }]);
    const started = run(passed.state, { type: 'startTurn', seat: 0 });
    push(eventsFor(started.events, 0), viewFor(started.state, 0));
    elapse(TABLE_STORY.enterMs);
    expect(story()).toBeNull();
    expect(screen.getByText('Choisis la carte à jouer.')).toBeDefined();
  });

  it('quand la manche finit sur ce coup : le temps de lire, puis le bilan', () => {
    const before = scenario({ players: 2, current: 1, hands: [[CARD.barman], [CARD.loot, CARD.tracker]] });
    const ended = applyAction(before, { type: 'play', seat: 1, card: CARD.loot });
    expect(ended.state.step.kind).toBe('newRound');
    const { push } = show(before);
    push(eventsFor(ended.events, 0), viewFor(ended.state, 0));
    expect(within(story() ?? document.body).getByText('J2 joue le Magot !')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Manche suivante' })).toBeNull();
    elapse(SHOWN - 1);
    expect(story()).not.toBeNull();
    elapse(1);
    expect(story()).toBeNull();
    expect(screen.getByRole('button', { name: 'Manche suivante' })).toBeDefined();
  });

  it('raconte l’explosion d’une dynamite', () => {
    const { push } = show(theirTurn());
    push([
      { type: 'turnStarted', seat: 1, turn: 5 },
      { type: 'dynamiteExploded', owner: 1, cells: [0, 2, 4], victims: [0] },
      { type: 'forcedDiscard', seat: 0, card: CARD.gunslinger, cause: 'dynamite' },
    ]);
    const shown = story();
    expect(shown?.className).toContain('story--boom');
    expect(within(shown ?? document.body).getByText('Poseur de dynamite')).toBeDefined();
    expect(within(shown ?? document.body).getByText('Tu défausses le Pistolero (1) à cause de la dynamite.')).toBeDefined();
  });
});
