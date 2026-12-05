// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RULES } from '../config/players.ts';
import type { LogEntry } from '../client/types.ts';
import type { DuelMode, GameEvent, Reaction } from '../engine/types.ts';
import { lastDuel } from '../ui/table/GameTable.tsx';
import { DuelOutcome, QuickDraw, randomSignalDelay, type DuelReport } from './QuickDraw.tsx';

/** Images d'animation déclenchées à la main, avec leur horodatage. */
let frames: ((time: number) => void)[] = [];
let now = 10_000;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  frames = [];
  now = 10_000;
  vi.stubGlobal('requestAnimationFrame', (callback: (time: number) => void) => frames.push(callback));
  vi.stubGlobal('cancelAnimationFrame', (id: number) => {
    frames[id - 1] = () => {};
  });
  vi.spyOn(performance, 'now').mockImplementation(() => now);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function setup(delay = 1500) {
  const reactions: Reaction[] = [];
  render(<QuickDraw opponent="Doc" guess={3} onReact={(r) => reactions.push(r)} signalDelay={() => delay} />);
  return reactions;
}

async function ready(): Promise<HTMLElement> {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Prêt' }));
  });
  return screen.getByTestId('quickdraw-zone');
}

/** Fait tomber le signal : fin du délai, puis l'image qui l'affiche (au temps `at`). */
function signal(delay: number, at: number): void {
  act(() => {
    vi.advanceTimersByTime(delay);
  });
  expect(frames).toHaveLength(1);
  now = at;
  act(() => frames.shift()?.(at));
}

/** Tape sur la zone, avec l'horodatage de l'événement. */
function tapAt(zone: HTMLElement, timeStamp: number): void {
  const event = new PointerEvent('pointerdown', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'timeStamp', { value: timeStamp });
  act(() => {
    zone.dispatchEvent(event);
  });
}

describe('Le Dégainé', () => {
  it('présente le duel et l’annonce avant « Prêt »', () => {
    setup();
    expect(screen.getByRole('heading', { name: 'Dégainé contre Doc\u00a0!' })).toBeDefined();
    expect(screen.getByText('Ton annonce : le Poseur de dynamite (3).')).toBeDefined();
  });

  it('taper avant le signal est un faux départ', async () => {
    const reactions = setup();
    const zone = await ready();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(zone.getAttribute('data-signal')).toBe('off');
    tapAt(zone, now);
    expect(reactions).toEqual([{ kind: 'early' }]);
    // Le signal ne tombe plus ensuite.
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(frames).toHaveLength(0);
  });

  it('mesure le temps entre l’image du signal et la tape', async () => {
    const reactions = setup(1500);
    const zone = await ready();
    signal(1500, 20_000);
    expect(zone.getAttribute('data-signal')).toBe('on');
    now = 20_290;
    tapAt(zone, 20_287.4);
    expect(reactions).toEqual([{ kind: 'time', ms: 287 }]);
    // Une seule réponse par duel.
    tapAt(zone, 20_400);
    expect(reactions).toHaveLength(1);
  });

  it('fait vibrer le téléphone au signal quand c’est possible', async () => {
    const vibrate = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    setup(1000);
    await ready();
    signal(1000, 12_000);
    expect(vibrate).toHaveBeenCalledWith(80);
    Reflect.deleteProperty(navigator, 'vibrate');
  });

  it('se rabat sur performance.now si l’horodatage de l’événement est sur une autre horloge', async () => {
    const reactions = setup(1000);
    const zone = await ready();
    signal(1000, 30_000);
    now = 30_250;
    tapAt(zone, Date.now());
    expect(reactions).toEqual([{ kind: 'time', ms: 250 }]);
  });

  it('plafonne le temps à 5 s', async () => {
    const reactions = setup(1000);
    const zone = await ready();
    signal(1000, 40_000);
    now = 49_000;
    tapAt(zone, 49_000);
    expect(reactions).toEqual([{ kind: 'time', ms: RULES.duel.maxReactionMs }]);
  });

  it('ne laisse rien partir après la fermeture', async () => {
    setup(1000);
    await ready();
    cleanup();
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(frames).toHaveLength(0);
  });

  it('tire le délai du signal entre 1 et 4 s', () => {
    vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.999999);
    expect(randomSignalDelay()).toBe(RULES.duel.signalDelayMinMs);
    expect(randomSignalDelay()).toBeCloseTo(RULES.duel.signalDelayMaxMs, 0);
  });
});

const NAMES = ['Toi', 'Doc', 'Kid'];

function report(loser: number | null, times: [number | null, number | null], details: string[] = []): DuelReport {
  return {
    id: 7,
    result: { type: 'duelResult', attacker: 0, defender: 1, loser },
    times: { type: 'duelTimes', attacker: 0, defender: 1, times, timedOut: [false, times[1] === 300] },
    details,
  };
}

function showOutcome(r: DuelReport, duelMode: DuelMode = 'raw') {
  const onClose = vi.fn();
  render(<DuelOutcome me={0} names={NAMES} report={r} duelMode={duelMode} onClose={onClose} />);
  return { onClose, dialog: screen.getByRole('dialog', { name: 'Résultat du duel' }) };
}

describe('Résultat du Dégainé', () => {
  it('annonce le vainqueur, les deux temps et la suite', () => {
    showOutcome(report(1, [241, 268], ['Doc est hors jeu pour la manche (duel perdu).']));
    expect(screen.getByRole('heading', { name: 'Tu gagnes le duel\u00a0!' })).toBeDefined();
    const times = screen.getByRole('list', { name: 'Temps du duel' });
    expect(times.textContent).toBe('Toi 241 msDoc 268 ms');
    expect(screen.getByText('Doc est hors jeu pour la manche (duel perdu).')).toBeDefined();
    expect(screen.queryByText(/ne gagne pas toujours/)).toBeNull();
  });

  it('explique qu’un tireur plus lent peut gagner grâce aux bonus', () => {
    showOutcome(report(0, [220, 260]));
    expect(screen.getByRole('heading', { name: 'Tu perds le duel…' })).toBeDefined();
    expect(screen.getByText(/Le plus rapide ne gagne pas toujours/)).toBeDefined();
  });

  it('faux départ, double faux départ, médiane', () => {
    showOutcome(report(0, [null, 300]));
    expect(screen.getByRole('heading', { name: 'Tu perds le duel…' })).toBeDefined();
    expect(screen.getByRole('list', { name: 'Temps du duel' }).textContent).toBe('Toi faux départDoc 300 ms (médiane)');
    cleanup();
    showOutcome(report(null, [null, null]));
    expect(screen.getByRole('heading', { name: 'Duel sans perdant.' })).toBeDefined();
    expect(screen.getByText('Double faux départ : personne ne perd.')).toBeDefined();
    cleanup();
    showOutcome(report(1, [280, 250]), 'median');
    expect(screen.getByText('Chacun est comparé à sa propre médiane, bonus compris.')).toBeDefined();
  });

  it('ignore le « click » laissé par la tape qui a fait feu', () => {
    const { onClose, dialog } = showOutcome(report(1, [241, 268]));
    // Le « click » de la tape du Dégainé arrive sans « pointerdown » sur cet écran.
    fireEvent.click(dialog, { detail: 1 });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.pointerDown(dialog);
    fireEvent.click(dialog, { detail: 1 });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('se ferme avec « Continuer »', () => {
    const { onClose } = showOutcome(report(1, [241, 268]));
    fireEvent.click(screen.getByRole('button', { name: 'Continuer' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('retrouve dans le journal le dernier duel du joueur', () => {
    const events: [number, GameEvent][] = [
      [1, { type: 'duelResult', attacker: 1, defender: 2, loser: 2 }],
      [1, { type: 'eliminated', seat: 2, cause: 'duel', revealed: [5] }],
      [2, { type: 'reacted', seat: 1 }],
      [3, { type: 'reacted', seat: 0 }],
      [3, { type: 'duelTimes', attacker: 1, defender: 0, times: [250, 231], timedOut: [false, false] }],
      [3, { type: 'duelResult', attacker: 1, defender: 0, loser: 1 }],
      [3, { type: 'eliminated', seat: 1, cause: 'duel', revealed: [6] }],
      [3, { type: 'turnStarted', seat: 2, turn: 4 }],
    ];
    const log: LogEntry[] = events.map(([batch, event], i) => ({ id: i + 1, batch, event }));
    const mine = lastDuel(log, 0, NAMES);
    expect(mine?.id).toBe(6);
    expect(mine?.times?.times).toEqual([250, 231]);
    expect(mine?.details).toHaveLength(1);
    expect(mine?.details[0]).toMatch(/^Doc est hors jeu/);
    // Un duel entre deux autres joueurs ne concerne pas le joueur 0.
    expect(lastDuel(log.slice(0, 3), 0, NAMES)).toBeNull();
    expect(lastDuel(log.slice(0, 3), 2, NAMES)?.id).toBe(1);
  });
});
