// @vitest-environment happy-dom
/**
 * Le bas de l'écran pendant mon coup : la question du moment, l'effet de la carte et les réponses.
 * La table est branchée sur un client figé, construit à partir d'une vraie situation de jeu.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CARD, type Card } from '../../engine/cards.ts';
import { scenario } from '../../engine/testing.ts';
import type { Action, GameState } from '../../engine/types.ts';
import { cardLabel } from '../text/cards.ts';
import { pageSpacingFaults } from '../text/testing.ts';
import { GameTable } from './GameTable.tsx';
import { frozenClient } from './testClient.ts';

afterEach(cleanup);

function show(state: GameState): Action[] {
  const { client, sent } = frozenClient(state);
  render(<GameTable client={client} onHome={() => {}} onReplay={() => {}} />);
  return sent;
}

async function tap(element: HTMLElement): Promise<void> {
  await act(async () => {
    fireEvent.click(element);
  });
}

function handCard(card: Card): HTMLElement {
  return within(screen.getByRole('group', { name: 'Ta main' })).getByRole('button', { name: cardLabel(card) });
}

/** 4 joueurs ; J1 (moi, place 0) a les deux cartes données. */
function table(mine: [Card, Card]): GameState {
  return scenario({ players: 4, hands: [mine, [CARD.loot], [CARD.duelist], [CARD.undertaker]] });
}

/** « Changer de carte », puis le bouton qui joue, côte à côte. */
function sideBySide(back: HTMLElement, play: HTMLElement): boolean {
  return back.parentElement === play.parentElement && back.nextElementSibling === play;
}

describe('mon coup, en bas de l’écran', () => {
  it('à la confirmation, « Changer de carte » rejoint le bouton qui joue, et l’effet tient en 3 lignes', async () => {
    const sent = show(table([CARD.undertaker, CARD.barman]));
    // Le Croque-mort n'a pas de cible : on confirme aussitôt.
    await tap(handCard(CARD.undertaker));
    expect(screen.getByText('Devenir intouchable jusqu’à ton prochain tour.')).toBeDefined();
    const effect = screen.getByRole('button', { name: /^Tu es intouchable/ });
    expect(effect.getAttribute('aria-expanded')).toBe('false');
    await tap(effect);
    expect(effect.getAttribute('aria-expanded')).toBe('true');
    expect(sideBySide(screen.getByRole('button', { name: '↩ Changer de carte' }), screen.getByRole('button', { name: 'Jouer' }))).toBe(true);
    expect(pageSpacingFaults()).toEqual([]);
    await tap(screen.getByRole('button', { name: '↩ Changer de carte' }));
    expect(screen.getByText('Choisis la carte à jouer.')).toBeDefined();
    await tap(handCard(CARD.undertaker));
    await tap(screen.getByRole('button', { name: 'Jouer' }));
    expect(sent).toEqual([{ type: 'play', seat: 0, card: CARD.undertaker }]);
  });

  it('avant la confirmation, l’effet s’affiche en entier et « Changer de carte » suit la consigne', async () => {
    const sent = show(table([CARD.gunslinger, CARD.barman]));
    await tap(handCard(CARD.gunslinger));
    // Choix de la cible : l'effet en entier, pas encore de bouton qui joue.
    expect(screen.getByText(/^Nomme une carte \(sauf le Pistolero\)/).tagName).toBe('P');
    expect(screen.queryByRole('button', { name: 'Jouer' })).toBeNull();
    expect(screen.getByRole('button', { name: '↩ Changer de carte' })).toBeDefined();
    await tap(screen.getByRole('button', { name: /^J2 :/ }));
    await tap(within(screen.getByRole('group', { name: 'Cartes à nommer' })).getByRole('button', { name: cardLabel(CARD.loot) }));
    // Confirmation : la consigne dit le coup ; l'effet se replie, les deux réponses sont en bas.
    expect(screen.getByText('Viser J2 en nommant le Magot (9).')).toBeDefined();
    expect(screen.getByRole('button', { name: /^Nomme une carte/ }).getAttribute('aria-expanded')).toBe('false');
    expect(sideBySide(screen.getByRole('button', { name: '↩ Changer de carte' }), screen.getByRole('button', { name: 'Jouer' }))).toBe(true);
    await tap(screen.getByRole('button', { name: 'Jouer' }));
    expect(sent).toEqual([{ type: 'play', seat: 0, card: CARD.gunslinger, target: 1, guess: CARD.loot }]);
  });

  it('la grille des cartes à nommer se montre en entier à son arrivée (écran très bas)', async () => {
    const original = Element.prototype.scrollIntoView;
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    try {
      show(table([CARD.gunslinger, CARD.barman]));
      await tap(handCard(CARD.gunslinger));
      expect(scroll).not.toHaveBeenCalled();
      await tap(screen.getByRole('button', { name: /^J2 :/ }));
      // La grille demande à être amenée à l'écran, au plus près (rien ne bouge si elle tient déjà).
      expect(scroll).toHaveBeenCalledTimes(1);
      expect(scroll).toHaveBeenCalledWith({ block: 'nearest' });
      expect(scroll.mock.contexts[0]).toBe(screen.getByRole('group', { name: 'Cartes à nommer' }));
      // Choisir une carte ne fait plus défiler.
      await tap(within(screen.getByRole('group', { name: 'Cartes à nommer' })).getByRole('button', { name: cardLabel(CARD.loot) }));
      expect(scroll).toHaveBeenCalledTimes(1);
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });

  it('le Pisteur : l’effet tient en 3 lignes au-dessus de ses deux choix', async () => {
    show(table([CARD.tracker, CARD.barman]));
    await tap(handCard(CARD.tracker));
    expect(screen.getByText('Que fait ton Pisteur ?')).toBeDefined();
    expect(screen.getByRole('button', { name: /^Au choix/ }).getAttribute('aria-expanded')).toBe('false');
    const modes = screen.getByRole('group', { name: 'Mode du Pisteur' });
    expect(within(modes).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Regarder la carte de 2 joueurs',
      expect.stringMatching(/^Inspecter \d planques$/),
    ]);
    // « Changer de carte » suit la consigne, à l'écart des deux choix.
    expect(within(modes).queryByRole('button', { name: '↩ Changer de carte' })).toBeNull();
    expect(screen.getByRole('button', { name: '↩ Changer de carte' })).toBeDefined();
    expect(pageSpacingFaults()).toEqual([]);
    // Regarder deux joueurs : une carte chacun.
    await tap(within(modes).getByRole('button', { name: 'Regarder la carte de 2 joueurs' }));
    await tap(screen.getByRole('button', { name: /^J2 :/ }));
    await tap(screen.getByRole('button', { name: /^J3 :/ }));
    expect(screen.getByText('Regarder la carte de J2 et celle de J3.')).toBeDefined();
  });
});
