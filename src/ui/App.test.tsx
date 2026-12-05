// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { KEYS, loadSave, loadSettings, memoryStore } from '../solo/index.ts';
import { App } from './App.tsx';
import { routeFromHash } from './router.ts';
import { pageSpacingFaults } from './text/testing.ts';

beforeEach(() => {
  window.location.hash = '';
});
afterEach(cleanup);

async function tap(element: HTMLElement): Promise<void> {
  await act(async () => {
    fireEvent.click(element);
  });
}

describe('application', () => {
  it('affiche l’accueil, sans reprise possible au premier lancement', () => {
    render(<App store={memoryStore()} />);
    expect(screen.getByRole('heading', { name: 'Midi pile' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Reprendre la partie' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Nouvelle partie solo' })).toBeDefined();
    expect(pageSpacingFaults()).toEqual([]);
  });

  it('lance une partie solo avec les réglages choisis, puis la reprend après un rechargement', async () => {
    const store = memoryStore();
    const first = render(<App store={store} newSeed={() => 'graine-app'} />);
    await tap(screen.getByRole('button', { name: 'Nouvelle partie solo' }));
    expect(window.location.hash).toBe('#/new');
    await tap(screen.getByRole('button', { name: '2 bots' }));
    await tap(screen.getByRole('radio', { name: /Chacun contre sa médiane/ }));
    expect(screen.getByText(/Partie à 3 joueurs/)).toBeDefined();
    expect(pageSpacingFaults()).toEqual([]);
    await tap(screen.getByRole('button', { name: 'Commencer' }));
    expect(window.location.hash).toBe('#/solo');
    expect(screen.getByRole('group', { name: 'Ta main' })).toBeDefined();
    expect(within(screen.getByRole('list', { name: 'Adversaires' })).getAllByRole('listitem')).toHaveLength(2);
    expect(loadSettings(store)).toEqual({ bots: 2, duelMode: 'median' });
    expect(loadSave(store)?.state.options.duelMode).toBe('median');
    first.unmount();

    // Rechargement : l'accueil propose de reprendre la même partie.
    window.location.hash = '';
    render(<App store={store} />);
    await tap(screen.getByRole('button', { name: 'Reprendre la partie' }));
    expect(screen.getByRole('group', { name: 'Ta main' })).toBeDefined();
    expect(loadSave(store)?.state.players.map((p) => p.name)).toEqual(['Toi', 'La Fouine', 'Doc']);
  });

  it('prévient qu’une nouvelle partie remplace celle en cours', async () => {
    const store = memoryStore();
    render(<App store={store} />);
    await tap(screen.getByRole('button', { name: 'Nouvelle partie solo' }));
    expect(screen.queryByText('La partie en cours sera remplacée.')).toBeNull();
    await tap(screen.getByRole('button', { name: 'Commencer' }));
    await tap(screen.getByRole('button', { name: 'Menu' }));
    await tap(screen.getByRole('button', { name: /^Accueil/ }));
    await tap(screen.getByRole('button', { name: 'Nouvelle partie solo' }));
    expect(screen.getByText('La partie en cours sera remplacée.')).toBeDefined();
    expect(pageSpacingFaults()).toEqual([]);
  });

  it('ouvre les règles, avec les chiffres de la table choisie et sans la règle cachée', async () => {
    render(<App store={memoryStore()} />);
    await tap(screen.getByRole('button', { name: 'Règles' }));
    expect(screen.getByRole('heading', { name: 'Les cartes' })).toBeDefined();
    expect(screen.getByText(/puis tire : sur 5 planques si tu as nommé sa carte, sur 2 sinon/)).toBeDefined();
    await tap(screen.getByRole('button', { name: '6 joueurs' }));
    expect(screen.getByText(/puis tire : sur 6 planques si tu as nommé sa carte, sur 3 sinon/)).toBeDefined();
    expect(document.body.textContent).not.toMatch(/lourd/i);
    // Typographie : les effets changent avec le nombre de joueurs, chaque table est relue.
    for (const n of [2, 3, 4, 5, 6]) {
      await tap(screen.getByRole('button', { name: `${n} joueurs` }));
      expect(pageSpacingFaults(), `${n} joueurs`).toEqual([]);
    }
    await tap(screen.getByRole('button', { name: '↩ Retour' }));
    expect(screen.getByRole('heading', { name: 'Midi pile' })).toBeDefined();
  });

  it('ignore une sauvegarde illisible et revient à l’accueil', async () => {
    const store = memoryStore();
    store.setItem(KEYS.save, '{abîmée');
    window.location.hash = '#/solo';
    render(<App store={store} />);
    expect(screen.getByText('Aucune partie en cours.')).toBeDefined();
    await tap(screen.getByRole('button', { name: 'Accueil' }));
    expect(screen.getByRole('heading', { name: 'Midi pile' })).toBeDefined();
  });

  it('reconnaît les routes', () => {
    expect(routeFromHash('#/rules')).toBe('rules');
    expect(routeFromHash('#/solo')).toBe('solo');
    expect(routeFromHash('#/inconnue')).toBe('home');
    expect(routeFromHash('')).toBe('home');
  });
});
