// @vitest-environment happy-dom
/** Bilans de fin de manche et de fin de partie : ce que chacun a gagné, et qui est mis en avant. */
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CARD } from '../../engine/cards.ts';
import { scenario } from '../../engine/testing.ts';
import type { PlayerView } from '../../engine/types.ts';
import { viewFor } from '../../engine/view.ts';
import { GameOver, RoundEnd } from './RoundEnd.tsx';

afterEach(cleanup);

/**
 * Manche 4 finie à Midi : J2 la gagne (+3, il arrive à 7) ; J3 a touché une prime (+1, il arrive
 * à 8) ; J3 m'a volé une pépite. Objectif à 3 joueurs : 8 pépites, J3 gagne la partie.
 */
function endedView(over: boolean): PlayerView {
  const hands = [[CARD.barman], [CARD.duelist], [CARD.tracker]];
  const state = scenario({ players: 3, hands, nuggets: [2, 7, 8] });
  state.lastRound = { number: 4, reason: 'midi', winners: [1], capture: false, outlawHolder: null, hands, contracts: [] };
  state.step = over ? { kind: 'gameOver' } : { kind: 'newRound' };
  state.winner = over ? 2 : null;
  return viewFor(state, 0);
}

const GAINS = [-1, 3, 1];

function rows(dialog: HTMLElement): string[] {
  return within(dialog)
    .getAllByRole('row')
    .slice(1)
    .map((row) => `${row.textContent ?? ''}${row.classList.contains('is-winner') ? ' ★' : ''}`);
}

describe('bilans', () => {
  it('fin de manche : ce que la manche a rapporté ou coûté à chacun, le vainqueur en avant', () => {
    render(<RoundEnd view={endedView(false)} gains={GAINS} onNext={() => {}} onJournal={() => {}} />);
    const dialog = screen.getByRole('dialog', { name: 'Fin de la manche 4' });
    expect(within(dialog).getByRole('columnheader', { name: 'Manche' })).toBeDefined();
    expect(rows(dialog)).toEqual(['Toi−12 pépites', 'J2+37 pépites ★', 'J3+18 pépites']);
  });

  it('fin de partie : le vainqueur de la partie en avant, même s’il n’a pas gagné la dernière manche', () => {
    render(<GameOver view={endedView(true)} gains={GAINS} onReplay={() => {}} onHome={() => {}} />);
    const dialog = screen.getByRole('dialog', { name: 'Fin de la partie' });
    expect(within(dialog).getByRole('heading', { name: 'J3 gagne la partie.' })).toBeDefined();
    expect(rows(dialog)).toEqual(['Toi−12 pépites', 'J2+37 pépites', 'J3+18 pépites ★']);
    expect(within(dialog).getByText('Objectif : 8 pépites.')).toBeDefined();
  });

  it('sans les gains (journal trop court), seulement les totaux', () => {
    render(<RoundEnd view={endedView(false)} gains={null} onNext={() => {}} onJournal={() => {}} />);
    const dialog = screen.getByRole('dialog', { name: 'Fin de la manche 4' });
    expect(within(dialog).queryByRole('columnheader')).toBeNull();
    expect(within(dialog).getAllByRole('row').map((row) => row.textContent)).toEqual(['Toi2 pépites', 'J27 pépites', 'J38 pépites']);
  });
});
