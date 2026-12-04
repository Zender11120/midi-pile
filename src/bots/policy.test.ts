import { describe, expect, it } from 'vitest';
import { CARD, type Card } from '../engine/cards.ts';
import { run, scenario, type Scenario } from '../engine/testing.ts';
import type { Action, GameState, PlayAction } from '../engine/types.ts';
import { eventsFor, viewFor } from '../engine/view.ts';
import { createBotMemory, observe, type BotMemory } from './memory.ts';
import { decide } from './policy.ts';

function botAt(state: GameState, seat: number, seed = 'p'): BotMemory {
  return createBotMemory(seat, state.players.length, seed);
}

/** Décision du bot, puis vérification qu'elle est légale (le moteur l'accepte). */
function decideAndApply(state: GameState, mem: BotMemory): { action: Action; next: GameState } {
  const action = decide(mem, viewFor(state, mem.seat));
  const { state: next, events } = run(state, action);
  observe(mem, eventsFor(events, mem.seat), viewFor(next, mem.seat));
  return { action, next };
}

function playOf(sc: Scenario, prepare?: (mem: BotMemory) => void, seed = 'p'): PlayAction {
  const state = scenario(sc);
  const mem = botAt(state, sc.current ?? 0, seed);
  prepare?.(mem);
  const { action } = decideAndApply(state, mem);
  if (action.type !== 'play') throw new Error('action inattendue');
  return action;
}

describe('bots : choix de la carte', () => {
  it('ne joue jamais le Magot volontairement', () => {
    for (let other = 0; other <= 8; other++) {
      for (const players of [2, 4, 6]) {
        for (let k = 0; k < 5; k++) {
          const hands = [[CARD.loot, other as Card], ...Array.from({ length: players - 1 }, () => [5 as Card])];
          const action = playOf({ players, hands, deck: [5, 5, 5, 5, 5, 5] }, undefined, `magot-${other}-${k}`);
          expect(action.card).not.toBe(CARD.loot);
        }
      }
    }
  });

  it('tire avec la bonne carte sur un joueur dont il connaît la carte', () => {
    const action = playOf({ players: 3, hands: [[1, 4], [7], [5]] }, (mem) => {
      mem.known[1] = 7;
    });
    expect(action).toEqual({ type: 'play', seat: 0, card: 1, target: 1, guess: 7 });
  });

  it('à Midi imminent, garde la plus forte carte', () => {
    for (let k = 0; k < 10; k++) {
      const action = playOf({ players: 4, hands: [[3, 8], [5], [5], [5]], deck: [] }, undefined, `midi-${k}`);
      expect(action.card).toBe(3);
    }
  });

  it('à Midi imminent, garde le Hors-la-loi quand aucun Chasseur ne le menace', () => {
    for (let k = 0; k < 10; k++) {
      const action = playOf({ players: 4, hands: [[0, 5], [6], [6], [6]], deck: [] }, undefined, `hll-${k}`);
      expect(action.card).toBe(5);
    }
  });

  it('se protège avec le Croque-mort quand il garde le Magot sous la menace d’une dynamite', () => {
    const action = playOf({
      players: 4,
      hands: [[6, 9], [5], [5], [5]],
      dynamites: [{ owner: 2, cells: [0, 1, 2] }],
    });
    expect(action.card).toBe(CARD.undertaker);
  });

  it('ivre, joue sans cible ni annonce et le moteur accepte son coup', () => {
    for (let k = 0; k < 20; k++) {
      const action = playOf({ players: 3, hands: [[1, 7], [5], [6]], drunk: [0] }, undefined, `ivre-${k}`);
      expect(action.target).toBeUndefined();
      expect(action.guess).toBeUndefined();
    }
  });
});

describe('bots : planques, tirs, Dégainé', () => {
  it('après avoir inspecté, se cache dans une planque inspectée si une dynamite adverse menace', () => {
    for (let k = 0; k < 10; k++) {
      const state = scenario({ players: 3, hands: [[4, 6], [5], [5]], dynamites: [{ owner: 1, cells: [0, 1, 2] }] });
      const mem = botAt(state, 0, `planque-${k}`);
      const { state: next, events } = run(state, { type: 'play', seat: 0, card: 4, mode: 'inspect', cells: [3, 4] });
      observe(mem, eventsFor(events, 0), viewFor(next, 0));
      const { action } = decideAndApply(next, mem);
      expect(action.type).toBe('hide');
      if (action.type === 'hide') expect([3, 4]).toContain(action.cell);
    }
  });

  it('vise d’abord les planques où la cible peut être', () => {
    const state = scenario({ players: 3, hands: [[1, 6], [5], [4]] });
    const mem = botAt(state, 0);
    mem.possibleCells[1] = [2, 3];
    const { state: aiming, events } = run(state, { type: 'play', seat: 0, card: 1, target: 1, guess: 7 });
    observe(mem, eventsFor(events, 0), viewFor(aiming, 0));
    const { action } = decideAndApply(aiming, mem);
    expect(action.type === 'shoot' && [...action.cells].sort()).toEqual([2, 3]);
  });

  it('dégaine avec un temps de réaction plausible', () => {
    const state = scenario({ players: 3, hands: [[7, 9], [5], [4]], bots: [true, true, true] });
    const attacker = botAt(state, 0);
    const { action, next } = decideAndApply(state, attacker);
    expect(action).toMatchObject({ card: CARD.duelist });
    const defender = botAt(next, action.type === 'play' ? (action.target ?? 1) : 1);
    const reaction = decide(defender, viewFor(next, defender.seat));
    expect(reaction.type).toBe('react');
    if (reaction.type === 'react' && reaction.reaction.kind === 'time') {
      expect(reaction.reaction.ms).toBeGreaterThan(50);
      expect(reaction.reaction.ms).toBeLessThan(450);
    }
  });
});
