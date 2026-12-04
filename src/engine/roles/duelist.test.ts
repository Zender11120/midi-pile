import { describe, expect, it } from 'vitest';
import { applyAction } from '../apply.ts';
import type { Card } from '../cards.ts';
import { eventsOfType, firstEvent, run, scenario, type Scenario } from '../testing.ts';
import type { Action, Reaction } from '../types.ts';
import { playerMedian } from './duelist.ts';

const time = (ms: number): Reaction => ({ kind: 'time', ms });
const early: Reaction = { kind: 'early' };
const timeout: Reaction = { kind: 'timeout' };

/** J1 (place 0) défie J2 (place 1). `keeps` : carte gardée par J1 ; `defends` : carte de J2. */
function duel(
  players: number,
  keeps: Card,
  defends: Card,
  guess: Card,
  reactions: [Reaction, Reaction],
  extra: Partial<Scenario> = {},
) {
  const hands: Card[][] = [[7, keeps], [defends]];
  for (let i = 2; i < players; i++) hands.push([5]);
  const state = scenario({ players, hands, current: 0, ...extra });
  const actions: Action[] = [
    { type: 'play', seat: 0, card: 7, target: 1, guess },
    { type: 'react', seat: 1, reaction: reactions[1] },
    { type: 'react', seat: 0, reaction: reactions[0] },
  ];
  return run(state, ...actions);
}

function loser(events: ReturnType<typeof duel>['events']) {
  return firstEvent(events, 'duelResult')?.loser;
}

describe('7 : Duelliste', () => {
  it('défie un joueur : le public voit l’adversaire, pas l’annonce ; le duel attend les deux temps', () => {
    const state = scenario({ players: 3, hands: [[7, 5], [6], [2]], current: 0 });
    const { state: after, events } = run(state, { type: 'play', seat: 0, card: 7, target: 1, guess: 6 });
    expect(firstEvent(events, 'played')).toEqual({ type: 'played', seat: 0, card: 7, target: 1 });
    expect(firstEvent(events, 'duelGuess')).toEqual({ type: 'duelGuess', seat: 0, guess: 6, to: [0] });
    expect(after.step).toEqual({ kind: 'duel', attacker: 0, defender: 1, guess: 6, reactions: [null, null] });
    const half = run(after, { type: 'react', seat: 1, reaction: time(250) });
    expect(half.state.step).toMatchObject({ kind: 'duel', reactions: [null, time(250)] });
    expect(firstEvent(half.events, 'reacted')).toEqual({ type: 'reacted', seat: 1 });
  });

  it('à cartes égales, le plus rapide gagne ; de 4 à 6 joueurs, le perdant est éliminé', () => {
    const { state, events } = duel(4, 5, 5, 0, [time(200), time(250)]);
    expect(loser(events)).toBe(1);
    expect(firstEvent(events, 'eliminated')).toMatchObject({ seat: 1, cause: 'duel', revealed: [5] });
    expect(state.step).toEqual({ kind: 'hide', seat: 0 });
  });

  it('la carte gardée en main compte : −30 ms par point de valeur', () => {
    // J1 : 200 − 30 × 2 = 140 ; J2 : 300 − 30 × 6 = 120 → J1 perd malgré un meilleur temps.
    const { state, events } = duel(4, 2, 6, 0, [time(200), time(300)]);
    expect(loser(events)).toBe(0);
    expect(state.round?.alive).toEqual([false, true, true, true]);
    // Le duelliste éliminé ne choisit pas de planque : le tour passe.
    expect(state.step).toEqual({ kind: 'newTurn', seat: 1 });
  });

  it('annonce juste : −60 ms de bonus pour le duelliste', () => {
    // Cartes 5 contre 5 ; J1 300 ms, J2 260 ms. Annonce juste : 300 − 150 − 60 = 90 < 110.
    expect(loser(duel(4, 5, 5, 5, [time(300), time(260)]).events)).toBe(1);
    expect(loser(duel(4, 5, 5, 4, [time(300), time(260)]).events)).toBe(0);
  });

  it('taper trop tôt fait perdre ; double faux départ ou égalité parfaite : personne ne perd', () => {
    expect(loser(duel(4, 9, 0, 0, [early, time(900)]).events)).toBe(0);
    expect(loser(duel(4, 0, 9, 0, [time(900), early]).events)).toBe(1);
    const both = duel(4, 5, 5, 0, [early, early]);
    expect(loser(both.events)).toBeNull();
    expect(both.state.round?.alive).toEqual([true, true, true, true]);
    expect(both.state.step).toEqual({ kind: 'hide', seat: 0 });
    expect(loser(duel(4, 5, 5, 0, [time(250), time(250)]).events)).toBeNull();
  });

  it('à 2 ou 3 joueurs, le perdant est blessé : il défausse et repioche', () => {
    const { state, events } = duel(3, 5, 6, 0, [time(200), time(400)], { deck: [8, 8] });
    expect(loser(events)).toBe(1);
    expect(firstEvent(events, 'forcedDiscard')).toEqual({ type: 'forcedDiscard', seat: 1, card: 6, cause: 'duel' });
    expect(state.round?.alive).toEqual([true, true, true]);
    expect(state.round?.hands[1]).toEqual([8]);
  });

  it('blessé avec le Magot en main : il le défausse et il est éliminé', () => {
    const { state, events } = duel(2, 5, 9, 0, [time(250), early]);
    expect(firstEvent(events, 'forcedDiscard')?.card).toBe(9);
    expect(firstEvent(events, 'eliminated')).toMatchObject({ seat: 1, cause: 'loot' });
    expect(state.lastRound).toMatchObject({ reason: 'lastStanding', winners: [0] });
  });

  it('les deux duellistes voient leurs deux temps ; les autres ne voient que le perdant', () => {
    const { events } = duel(4, 5, 5, 0, [time(200), time(250)]);
    expect(firstEvent(events, 'duelTimes')).toEqual({
      type: 'duelTimes',
      attacker: 0,
      defender: 1,
      times: [200, 250],
      timedOut: [false, false],
      to: [0, 1],
    });
    expect(firstEvent(events, 'duelResult')?.to).toBeUndefined();
  });

  it('chacun ne dégaine qu’une fois, seuls les duellistes dégainent, et le temps doit être valide', () => {
    const state = scenario({ players: 3, hands: [[7, 5], [6], [2]], current: 0 });
    const dueling = run(state, { type: 'play', seat: 0, card: 7, target: 1, guess: 6 }).state;
    expect(() => applyAction(dueling, { type: 'react', seat: 2, reaction: time(200) })).toThrow(/ne participes pas/);
    for (const bad of [{ kind: 'time', ms: -1 }, { kind: 'time', ms: Number.NaN }, { kind: 'slow' }, null]) {
      expect(() => applyAction(dueling, { type: 'react', seat: 0, reaction: bad as Reaction })).toThrow(/invalide/);
    }
    const once = run(dueling, { type: 'react', seat: 0, reaction: time(200) }).state;
    expect(() => applyAction(once, { type: 'react', seat: 0, reaction: time(150) })).toThrow(/déjà dégainé/);
    expect(() => applyAction(once, { type: 'hide', seat: 0, cell: 0 })).toThrow();
  });

  it('plafonne un temps de réaction à 5 s', () => {
    const { events } = duel(4, 5, 5, 0, [time(60_000), time(250)]);
    expect(firstEvent(events, 'duelTimes')?.times).toEqual([5000, 250]);
  });

  it('délai dépassé : on retient la médiane du joueur', () => {
    const history = [[], [310, 290, 300]];
    const { events } = duel(4, 5, 5, 0, [time(320), timeout], { reactionHistory: history });
    expect(firstEvent(events, 'duelTimes')).toMatchObject({ times: [320, 300], timedOut: [false, true] });
    expect(loser(events)).toBe(0);
  });

  it('option médiane : chacun est comparé à sa propre médiane', () => {
    // J1 humain (médiane 400) tape 380 ; J2 bot (médiane 250) tape 260 : en relatif, J1 est plus rapide.
    const extra: Partial<Scenario> = {
      bots: [false, true, true, true],
      reactionHistory: [[400, 400, 400]],
      options: { duelMode: 'median' },
    };
    expect(loser(duel(4, 5, 5, 0, [time(380), time(260)], extra).events)).toBe(1);
    expect(loser(duel(4, 5, 5, 0, [time(380), time(260)], { ...extra, options: { duelMode: 'raw' } }).events)).toBe(0);
  });

  it('médianes : 300 ms sans historique, 250 ms pour un bot, sinon les 20 derniers temps', () => {
    const state = scenario({
      players: 3,
      hands: [[7, 5], [6], [2]],
      bots: [false, true, false],
      reactionHistory: [[], [100], [500, 100, 300, 200]],
    });
    expect([0, 1, 2].map((seat) => playerMedian(state, seat))).toEqual([300, 250, 250]);
  });

  it('les temps mesurés des humains alimentent leur historique (20 derniers au plus)', () => {
    const history = [Array.from({ length: 20 }, () => 300), []];
    const { state } = duel(4, 5, 5, 0, [time(222), time(250)], { reactionHistory: history, bots: [false, true] });
    expect(state.reactionHistory[0]).toHaveLength(20);
    expect(state.reactionHistory[0]?.at(-1)).toBe(222);
    expect(state.reactionHistory[1]).toEqual([]);
  });

  it('Duelliste ivre : cible tirée au hasard, puis annonce ; ne vise jamais un joueur protégé', () => {
    const state = scenario({ players: 2, hands: [[7, 5], [6]], current: 0, drunk: [0] });
    const aimed = run(state, { type: 'play', seat: 0, card: 7 });
    expect(aimed.state.step).toEqual({ kind: 'guess', seat: 0, card: 7, target: 1 });
    const { state: after, events } = run(aimed.state, { type: 'guess', seat: 0, guess: 6 });
    expect(eventsOfType(events, 'guessNamed')).toHaveLength(0);
    expect(firstEvent(events, 'duelGuess')?.to).toEqual([0]);
    expect(after.step).toMatchObject({ kind: 'duel', attacker: 0, defender: 1, guess: 6 });
    const sheltered = scenario({ players: 2, hands: [[7, 5], [6]], current: 0, protected: [1] });
    expect(() => applyAction(sheltered, { type: 'play', seat: 0, card: 7, target: 1, guess: 6 })).toThrow(/cible/);
  });
});
