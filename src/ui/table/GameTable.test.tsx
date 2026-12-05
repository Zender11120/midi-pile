// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CARD } from '../../engine/cards.ts';
import { seedRng } from '../../engine/rng.ts';
import { randomAction } from '../../engine/testing.ts';
import type { Action, DuelMode, PlayerView } from '../../engine/types.ts';
import { createSoloGame, newSoloSave, type SoloGame, type Timer } from '../../solo/soloGame.ts';
import { cardLabel } from '../text/cards.ts';
import { pageSpacingFaults } from '../text/testing.ts';
import { GameTable } from './GameTable.tsx';

afterEach(cleanup);

async function tap(element: HTMLElement): Promise<void> {
  await act(async () => {
    fireEvent.click(element);
  });
}

function cellButton(cell: number): HTMLElement {
  return screen.getByRole('button', { name: new RegExp(`^Planque ${cell + 1}( |$)`) });
}

async function tapCells(cells: readonly number[]): Promise<void> {
  for (const cell of cells) await tap(cellButton(cell));
}

async function chooseGuess(card: number): Promise<void> {
  const grid = screen.getByRole('group', { name: 'Cartes à nommer' });
  await tap(within(grid).getByRole('button', { name: cardLabel(card as 0) }));
}

async function waitForSignal(zone: HTMLElement): Promise<void> {
  for (let i = 0; i < 50 && zone.getAttribute('data-signal') !== 'on'; i++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  }
  expect(zone.getAttribute('data-signal')).toBe('on');
}

/**
 * Range la carte posée sur la table, d'une tape, comme le joueur pressé : le bilan de la manche
 * attend qu'elle ait été lue.
 */
async function clearTable(): Promise<void> {
  const story = screen.queryByRole('status', { name: 'Sur la table' });
  if (story === null) return;
  await tap(story);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

/** Sortes de coups saisis à l'écran pendant les parties complètes (vérifiées à la fin). */
const performed = new Set<string>();

function kindOf(action: Action, view: PlayerView): string {
  switch (action.type) {
    case 'play': {
      const drunk = view.players[view.seat]?.drunk === true;
      const suffix = action.mode !== undefined ? `:${action.mode}` : '';
      return `play:${action.card}${suffix}${drunk && action.target === undefined && action.targets === undefined && action.cells === undefined && action.card !== CARD.undertaker && action.card !== CARD.loot ? ':ivre' : ''}`;
    }
    case 'react':
      return `react:${action.reaction.kind === 'early' ? 'early' : 'time'}`;
    default:
      return action.type;
  }
}

/** Saisit l'action à l'écran, comme le ferait le joueur. */
async function perform(action: Action, view: PlayerView): Promise<void> {
  performed.add(kindOf(action, view));
  const names = view.players.map((p) => p.name);
  switch (action.type) {
    case 'play': {
      const hand = screen.getByRole('group', { name: 'Ta main' });
      const [card] = within(hand).getAllByRole('button', { name: cardLabel(action.card) });
      if (card === undefined) throw new Error('carte absente de la main');
      await tap(card);
      if (action.card === CARD.tracker) {
        await tap(screen.getByRole('button', { name: action.mode === 'inspect' ? /^Inspecter/ : /^Regarder/ }));
      }
      const targets = action.targets ?? (action.target === undefined ? [] : [action.target]);
      // Les cibles se touchent autour de la table.
      for (const target of targets) {
        const seats = screen.getByRole('list', { name: 'Adversaires' });
        await tap(within(seats).getByRole('button', { name: new RegExp(`^${names[target]} :`) }));
      }
      if (action.guess !== undefined) await chooseGuess(action.guess);
      if (action.cells !== undefined) {
        await tapCells(action.cells);
      } else {
        await tap(screen.getByRole('button', { name: 'Jouer' }));
      }
      return;
    }
    case 'guess':
      await chooseGuess(action.guess);
      await tap(screen.getByRole('button', { name: 'Valider' }));
      return;
    case 'shoot':
      await tapCells(action.cells);
      return;
    case 'hide':
      await tapCells([action.cell]);
      return;
    case 'react': {
      await tap(screen.getByRole('button', { name: 'Prêt' }));
      const zone = screen.getByTestId('quickdraw-zone');
      if (action.reaction.kind !== 'early') await waitForSignal(zone);
      await act(async () => {
        fireEvent.pointerDown(zone);
      });
      return;
    }
    case 'startTurn':
      await tap(screen.getByRole('button', { name: 'Piocher' }));
      return;
    case 'startRound': {
      await clearTable();
      // Le bilan dit ce que la manche a rapporté : chaque vainqueur y gagne (3 pépites, vol et prime
      // en plus ou en moins).
      const summary = screen.getByRole('dialog', { name: /^Fin de la manche/ });
      const winners = within(summary).getAllByRole('row').filter((row) => row.classList.contains('is-winner'));
      expect(winners.length).toBeGreaterThan(0);
      for (const row of winners) expect(row.querySelector('.scores__gain')?.textContent).toMatch(/^\+[1-9]/);
      expect(pageSpacingFaults()).toEqual([]);
      await tap(screen.getByRole('button', { name: 'Manche suivante' }));
    }
  }
}

async function playThroughUi(bots: number, duelMode: DuelMode, seed: string): Promise<{ game: SoloGame; actions: number }> {
  const game = createSoloGame(newSoloSave({ bots, duelMode }, seed), { pace: 'instant' });
  render(<GameTable client={game} onHome={() => {}} onReplay={() => {}} signalDelay={() => 0} />);
  const rng = seedRng(`ui-${seed}`);
  let actions = 0;
  let duels = 0;
  for (let guard = 0; guard < 3000; guard++) {
    const view = game.getSnapshot().view;
    if (view.step.kind === 'gameOver') break;
    let action: Action = view.step.kind === 'newRound' ? { type: 'startRound' } : randomAction(view, rng);
    // Au Dégainé, un duel sur trois est un faux départ (le hasard seul en donnerait trop peu).
    if (action.type === 'react') {
      duels++;
      action = { ...action, reaction: duels % 3 === 1 ? { kind: 'early' } : { kind: 'time', ms: 0 } };
    }
    const before = game.save().batch;
    await perform(action, view);
    expect(screen.queryByRole('alert')).toBeNull();
    // Typographie : aucune espace sécable avant « : ; ! ? », ni dans les guillemets.
    expect(pageSpacingFaults(), JSON.stringify(action)).toEqual([]);
    if (action.type === 'react' && game.getSnapshot().view.step.kind !== 'duel') {
      // Le duel est réglé : l'écran de résultat s'affiche, on le ferme comme le joueur.
      const outcome = screen.getByRole('dialog', { name: 'Résultat du duel' });
      await tap(within(outcome).getByRole('button', { name: 'Continuer' }));
      expect(screen.queryByRole('dialog', { name: 'Résultat du duel' })).toBeNull();
    }
    // L'action a bien été jouée (et les bots ont répondu).
    expect(game.save().batch, JSON.stringify(action)).toBeGreaterThan(before);
    actions++;
  }
  await clearTable();
  expect(pageSpacingFaults()).toEqual([]);
  return { game, actions };
}

describe('table de jeu : parties complètes jouées à l’écran', () => {
  for (const [bots, duelMode] of [
    [1, 'raw'],
    [1, 'median'],
    [2, 'median'],
    [2, 'raw'],
    [3, 'raw'],
    [3, 'median'],
    [4, 'raw'],
    [5, 'median'],
  ] as const) {
    it(`contre ${bots} bot${bots > 1 ? 's' : ''} (${duelMode === 'raw' ? 'temps bruts' : 'médiane'})`, async () => {
      const { game, actions } = await playThroughUi(bots, duelMode, `ecran-${bots}-${duelMode}`);
      expect(actions).toBeGreaterThan(5);
      expect(game.getSnapshot().view.winner).not.toBeNull();
      const end = screen.getByRole('dialog', { name: 'Fin de la partie' });
      expect(within(end).getByRole('button', { name: 'Rejouer' })).toBeDefined();
    }, 30_000);
  }

  it('toutes les sortes de coups ont été saisies à l’écran', () => {
    const expected = [
      'startRound', 'startTurn', 'guess', 'shoot', 'hide', 'react:early', 'react:time',
      'play:0', 'play:1', 'play:2', 'play:3', 'play:4:look', 'play:4:inspect', 'play:5', 'play:6', 'play:7', 'play:8',
      'play:1:ivre', 'play:7:ivre',
    ];
    expect([...performed].filter((k) => expected.includes(k)).sort()).toEqual([...expected].sort());
  });
});

describe('table de jeu : affichage', () => {
  it('montre la main, la rue, les adversaires, et la consigne du moment', async () => {
    const game = createSoloGame(newSoloSave({ bots: 3, duelMode: 'raw' }, 'affichage'), { pace: 'instant' });
    render(<GameTable client={game} onHome={() => {}} onReplay={() => {}} />);
    const view = game.getSnapshot().view;
    expect(within(screen.getByRole('group', { name: 'Ta main' })).getAllByRole('button')).toHaveLength(view.hand.length);
    expect(screen.getAllByRole('button', { name: /^Planque \d/ })).toHaveLength(view.table.hideouts);
    expect(within(screen.getByRole('list', { name: 'Adversaires' })).getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText('À toi de jouer.')).toBeDefined();
    // Le tour m'est passé : je pioche quand je veux.
    expect(view.hand).toHaveLength(1);
    expect(screen.getByText('Pioche quand tu veux pour commencer ton tour.')).toBeDefined();
    await tap(screen.getByRole('button', { name: 'Piocher' }));
    expect(within(screen.getByRole('group', { name: 'Ta main' })).getAllByRole('button')).toHaveLength(2);
    expect(screen.getByText('Choisis la carte à jouer.')).toBeDefined();
    // Toucher une carte montre son effet ; « Changer de carte » revient au choix.
    const [first] = within(screen.getByRole('group', { name: 'Ta main' })).getAllByRole('button');
    if (first === undefined) throw new Error('main vide');
    await tap(first);
    expect(screen.getByRole('button', { name: '↩ Changer de carte' })).toBeDefined();
    await tap(screen.getByRole('button', { name: '↩ Changer de carte' }));
    expect(screen.getByText('Choisis la carte à jouer.')).toBeDefined();
  });

  it('ouvre le journal, les règles et le menu', async () => {
    const game = createSoloGame(newSoloSave({ bots: 2, duelMode: 'raw' }, 'menus'), { pace: 'instant' });
    const onHome = vi.fn();
    render(<GameTable client={game} onHome={onHome} onReplay={() => {}} />);
    await tap(screen.getByRole('button', { name: 'Journal' }));
    const journal = screen.getByRole('dialog', { name: 'Journal' });
    expect(within(journal).getByText(/^Manche 1 :/)).toBeDefined();
    expect(within(journal).getByText(/^Tu reçois /)).toBeDefined();
    expect(pageSpacingFaults()).toEqual([]);
    await tap(within(journal).getByRole('button', { name: 'Fermer' }));
    await tap(screen.getByRole('button', { name: 'Menu' }));
    expect(pageSpacingFaults()).toEqual([]);
    await tap(screen.getByRole('button', { name: 'Règles' }));
    expect(within(screen.getByRole('dialog', { name: 'Règles' })).getByRole('heading', { name: 'Les cartes' })).toBeDefined();
    expect(pageSpacingFaults()).toEqual([]);
    await tap(within(screen.getByRole('dialog', { name: 'Règles' })).getByRole('button', { name: 'Fermer' }));
    await tap(screen.getByRole('button', { name: 'Menu' }));
    await tap(screen.getByRole('button', { name: /^Accueil/ }));
    expect(onHome).toHaveBeenCalled();
  });

  it('laisse voir chaque coup des bots, et « Passer » les fait jouer tout de suite', async () => {
    const callbacks: (() => void)[] = [];
    const timer: Timer = {
      set: (callback) => callbacks.push(callback),
      clear: () => {},
    };
    let game: SoloGame | null = null;
    for (let i = 0; game === null; i++) {
      const candidate = createSoloGame(newSoloSave({ bots: 3, duelMode: 'raw' }, `passer-${i}`), { timer });
      if (candidate.getSnapshot().pending) game = candidate;
      else candidate.dispose();
    }
    render(<GameTable client={game} onHome={() => {}} onReplay={() => {}} />);
    const skip = screen.getByRole('button', { name: 'Passer ⏩' });
    expect(screen.queryByText('À toi de jouer.')).toBeNull();
    // Encore en jeu : pas de « Voir la fin de la manche », réservé à qui est hors jeu.
    expect(screen.queryByRole('button', { name: 'Voir la fin de la manche ⏩' })).toBeNull();
    await tap(skip);
    expect(screen.queryByRole('button', { name: 'Passer ⏩' })).toBeNull();
    expect(game.getSnapshot().pending).toBe(false);
  });

  it('hors jeu, je peux voir la fin de la manche tout de suite', async () => {
    // Une vraie partie, bots retenus par une minuterie à la main, jusqu'à mon élimination.
    const callbacks: (() => void)[] = [];
    const timer: Timer = { set: (callback) => callbacks.push(callback), clear: () => {} };
    let game: SoloGame | null = null;
    for (let i = 0; game === null && i < 50; i++) {
      const candidate = createSoloGame(newSoloSave({ bots: 4, duelMode: 'raw' }, `hors-jeu-${i}`), { timer });
      const rng = seedRng(`hors-jeu-${i}`);
      for (let guard = 0; guard < 400; guard++) {
        const { view, pending } = candidate.getSnapshot();
        if (view.step.kind === 'newRound' || view.step.kind === 'gameOver') break;
        if (view.players[0]?.alive === false && pending) {
          game = candidate;
          break;
        }
        if (pending) callbacks.splice(0).at(-1)?.();
        else await candidate.send(randomAction(view, rng));
      }
    }
    if (game === null) throw new Error('aucune élimination trouvée');
    render(<GameTable client={game} onHome={() => {}} onReplay={() => {}} />);
    expect(screen.getByText('Tu es hors jeu pour cette manche : les autres la finissent sans toi.')).toBeDefined();
    await tap(screen.getByRole('button', { name: 'Voir la fin de la manche ⏩' }));
    expect(game.getSnapshot().pending).toBe(false);
    expect(['newRound', 'gameOver']).toContain(game.getSnapshot().view.step.kind);
    expect(screen.queryByRole('button', { name: 'Voir la fin de la manche ⏩' })).toBeNull();
  });

  it('un faux départ au Dégainé est envoyé comme tel', async () => {
    const game = createSoloGame(newSoloSave({ bots: 1, duelMode: 'raw' }, 'faux-depart'), { pace: 'instant' });
    const sent: Action[] = [];
    const client = { ...game, send: (action: Action) => (sent.push(action), game.send(action)) };
    // Partie truquée pour arriver vite à un duel : on la joue jusqu'à ce que le joueur doive dégainer.
    const rng = seedRng('faux-depart');
    for (let i = 0; i < 500; i++) {
      const view = game.getSnapshot().view;
      if (view.step.kind === 'duel' || view.step.kind === 'gameOver') break;
      const action = view.step.kind === 'newRound' ? ({ type: 'startRound' } as const) : randomAction(view, rng);
      if (action.type === 'play' && view.hand.includes(CARD.duelist) && action.card !== CARD.duelist) continue;
      await game.send(action);
    }
    expect(game.getSnapshot().view.step.kind).toBe('duel');
    render(<GameTable client={client} onHome={() => {}} onReplay={() => {}} signalDelay={() => 60_000} />);
    await tap(screen.getByRole('button', { name: 'Prêt' }));
    await act(async () => {
      fireEvent.pointerDown(screen.getByTestId('quickdraw-zone'));
    });
    expect(sent.at(-1)).toEqual({ type: 'react', seat: 0, reaction: { kind: 'early' } });
  });
});
