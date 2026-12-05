// @vitest-environment happy-dom
/**
 * Les joueurs autour de la table : leur place, leur fiche (cartes jouées) d'une tape, et la cible
 * désignée en touchant le joueur.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CARD } from '../../engine/cards.ts';
import { scenario } from '../../engine/testing.ts';
import type { GameState } from '../../engine/types.ts';
import { cardLabel } from '../text/cards.ts';
import { pageSpacingFaults } from '../text/testing.ts';
import { GameTable } from './GameTable.tsx';
import { frozenClient } from './testClient.ts';

afterEach(cleanup);

async function tap(element: HTMLElement): Promise<void> {
  await act(async () => {
    fireEvent.click(element);
  });
}

/** 4 joueurs : J2 a joué 2 cartes, J4 est intouchable, J3 est ivre (carte haute). À moi de jouer. */
function table(): GameState {
  const state = scenario({
    players: 4,
    hands: [[CARD.gunslinger, CARD.barman], [CARD.dynamiter], [CARD.duelist], [CARD.undertaker]],
    discards: [[CARD.tracker], [CARD.barman, CARD.gunslinger], [], [CARD.undertaker]],
    nuggets: [1, 2, 0, 3],
    protected: [3],
    drunk: [2],
  });
  const round = state.round;
  if (round !== null) round.drunkReveal[2] = true;
  return state;
}

function show(state: GameState) {
  const { client, sent } = frozenClient(state);
  render(<GameTable client={client} onHome={() => {}} onReplay={() => {}} />);
  return sent;
}

function seats(): HTMLElement {
  return screen.getByRole('list', { name: 'Adversaires' });
}

function seat(name: string): HTMLElement {
  return within(seats()).getByRole('button', { name: new RegExp(`^${name} :`) });
}

describe('Autour de la table', () => {
  it('assoit les adversaires à ma gauche, en face et à ma droite, dans l’ordre du tour', () => {
    show(table());
    const items = within(seats()).getAllByRole('listitem');
    expect(items.map((li) => li.getAttribute('data-seat'))).toEqual(['1', '2', '3']);
    expect(items.map((li) => li.className.split(' ')[1])).toEqual(['seat--left', 'seat--top', 'seat--right']);
    // Ce que montre chaque place, dit en mots.
    expect(seat('J2').getAttribute('aria-label')).toBe('J2 : 2 pépites, cartes jouées : Barman, Pistolero');
    expect(seat('J3').getAttribute('aria-label')).toBe('J3 : 0 pépite, ivre, carte haute, aucune carte jouée');
    expect(seat('J4').getAttribute('aria-label')).toBe('J4 : 3 pépites, intouchable, cartes jouées : Croque-mort');
    expect(within(seat('J3')).getByText('🥃 5-9')).toBeDefined();
  });

  it('à 6 joueurs, les deux places de chaque côté ont chacune leur moitié de la hauteur ; seules, elles restent centrées', () => {
    const six = scenario({ players: 6, hands: [[CARD.barman, CARD.tracker], [CARD.loot], [CARD.duelist], [CARD.cheater], [CARD.outlaw], [CARD.undertaker]] });
    show(six);
    const items = within(seats()).getAllByRole('listitem');
    // Dans l'ordre du tour : à gauche de bas en haut, en face, puis à droite de haut en bas.
    expect(items.map((li) => li.className.split(' ').slice(1, 4).join(' '))).toEqual([
      'seat--left seat--paired seat--lower',
      'seat--left seat--paired seat--upper',
      'seat--top',
      'seat--right seat--paired seat--upper',
      'seat--right seat--paired seat--lower',
    ]);
    cleanup();
    show(table());
    expect(within(seats()).getAllByRole('listitem').some((li) => li.className.includes('seat--paired'))).toBe(false);
  });

  it('une place montre les dernières cartes jouées, les plus anciennes comptées à part', () => {
    const state = table();
    const round = state.round;
    if (round === null) throw new Error('pas de manche');
    // J3 (en face) a joué 8 cartes : sa place (une ligne) en montre 4, après « +4 ».
    round.discards[2] = [CARD.barman, CARD.tracker, CARD.gunslinger, CARD.undertaker, CARD.duelist, CARD.cheater, CARD.barman, CARD.outlaw];
    show(state);
    const chips = seat('J3').querySelectorAll('.seat__discards .chip');
    expect([...chips].map((chip) => chip.textContent)).toEqual(['+4', '7', '8', '5', '0']);
    // Le nom de la place dit toujours tout.
    expect(seat('J3').getAttribute('aria-label')).toContain(
      'cartes jouées : Barman, Pisteur, Pistolero, Croque-mort, Duelliste, Tricheur, Barman, Hors-la-loi',
    );
    // Tant qu'elles tiennent, toutes sont montrées.
    expect([...seat('J2').querySelectorAll('.seat__discards .chip')].map((chip) => chip.textContent)).toEqual(['5', '1']);
  });

  it('une tape sur un joueur montre ses cartes jouées, dans l’ordre', async () => {
    show(table());
    await tap(seat('J2'));
    const sheet = screen.getByRole('dialog', { name: 'Cartes jouées par J2' });
    const pile = within(sheet).getByRole('list', { name: 'Cartes de J2' });
    expect(within(pile).getAllByRole('listitem').map((li) => li.getAttribute('aria-label'))).toEqual([
      cardLabel(CARD.barman),
      cardLabel(CARD.gunslinger),
    ]);
    expect(within(sheet).getByText('1 carte en main.')).toBeDefined();
    await tap(within(sheet).getByRole('button', { name: 'Fermer' }));
    expect(screen.queryByRole('dialog', { name: 'Cartes jouées par J2' })).toBeNull();

    await tap(seat('J3'));
    const drunk = screen.getByRole('dialog', { name: 'Cartes jouées par J3' });
    expect(within(drunk).getByText(/^Ivre : sa carte est haute \(5 à 9\)\./)).toBeDefined();
    expect(within(drunk).getByText('Aucune carte pour l’instant.')).toBeDefined();
    expect(pageSpacingFaults()).toEqual([]);
  });

  it('ma place aussi : mes cartes jouées', async () => {
    show(table());
    await tap(screen.getByRole('button', { name: /^Toi :/ }));
    const sheet = screen.getByRole('dialog', { name: 'Tes cartes jouées' });
    expect(within(within(sheet).getByRole('list', { name: 'Tes cartes jouées' })).getAllByRole('listitem')).toHaveLength(1);
  });

  it('pendant le choix d’une cible, toucher un joueur le désigne', async () => {
    const sent = show(table());
    await tap(within(screen.getByRole('group', { name: 'Ta main' })).getByRole('button', { name: cardLabel(CARD.gunslinger) }));
    expect(screen.getByText('Touche ta cible, autour de la table.')).toBeDefined();
    // Les cibles possibles s'allument ; le joueur intouchable n'en fait pas partie.
    expect(seat('J2').getAttribute('aria-pressed')).toBe('false');
    expect(seat('J3').getAttribute('aria-pressed')).toBe('false');
    expect(seat('J4').hasAttribute('aria-pressed')).toBe(false);
    expect(seat('J3').closest('li')?.className).toContain('is-candidate');
    await tap(seat('J3'));
    // J3 est visé ; on passe à la carte à nommer.
    expect(seat('J3').closest('li')?.className).toContain('is-aimed');
    const grid = screen.getByRole('group', { name: 'Cartes à nommer' });
    // Toucher un joueur, maintenant, ouvre sa fiche sans perdre le coup en cours.
    await tap(seat('J4'));
    const sheet = screen.getByRole('dialog', { name: 'Cartes jouées par J4' });
    expect(within(sheet).getByText('Intouchable jusqu’à son prochain tour.')).toBeDefined();
    expect(pageSpacingFaults()).toEqual([]);
    await tap(within(sheet).getByRole('button', { name: 'Fermer' }));
    await tap(within(grid).getByRole('button', { name: cardLabel(CARD.duelist) }));
    await tap(screen.getByRole('button', { name: 'Jouer' }));
    expect(sent).toEqual([{ type: 'play', seat: 0, card: CARD.gunslinger, target: 2, guess: CARD.duelist }]);
  });
});
