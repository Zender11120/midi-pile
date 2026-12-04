import { describe, expect, it } from 'vitest';
import { CARD } from '../engine/cards.ts';
import { run, scenario } from '../engine/testing.ts';
import type { Action, GameState } from '../engine/types.ts';
import { eventsFor, viewFor } from '../engine/view.ts';
import { beliefOf, normalCdf, unseenCounts } from './beliefs.ts';
import { createBotMemory, observe, type BotMemory } from './memory.ts';

/**
 * Applique les actions une à une ; le bot observe chaque fois ses événements et sa vue. Quand le
 * tour vient de passer, son nouveau joueur le commence d'abord, comme en partie.
 */
function play(state: GameState, mem: BotMemory, ...actions: Action[]): GameState {
  let current = state;
  const apply = (action: Action) => {
    const result = run(current, action);
    current = result.state;
    observe(mem, eventsFor(result.events, mem.seat), viewFor(current, mem.seat));
  };
  for (const action of actions) {
    if (current.step.kind === 'newTurn' && action.type !== 'startTurn') apply({ type: 'startTurn', seat: current.step.seat });
    apply(action);
  }
  return current;
}

describe('mémoire des bots : cartes', () => {
  it('retient les cartes vues au Pisteur, et les garde tant que le joueur ne les joue pas', () => {
    const mem = createBotMemory(0, 3, 'm');
    let state = scenario({ players: 3, hands: [[4, 6], [7], [6]], current: 0 });
    state = play(state, mem, { type: 'play', seat: 0, card: 4, mode: 'look', targets: [1, 2] });
    expect(mem.known).toEqual([null, 7, 6]);
    state = play(
      state,
      mem,
      { type: 'hide', seat: 0, cell: 0 },
      { type: 'play', seat: 1, card: 5, cells: [3, 4, 5] }, // J2 pioche un Barman et le joue : il garde son 7
      { type: 'hide', seat: 1, cell: 1 },
      { type: 'play', seat: 2, card: 6 }, // J3 joue la carte connue : on ne sait plus ce qu'il a
    );
    expect(mem.known).toEqual([null, 7, null]);
  });

  it('suit un échange de Tricheur entre deux autres joueurs', () => {
    const mem = createBotMemory(0, 3, 'm');
    let state = scenario({ players: 3, hands: [[4, 6], [7], [3]], current: 0, deck: [5, 5, 5, 8] });
    state = play(
      state,
      mem,
      { type: 'play', seat: 0, card: 4, mode: 'look', targets: [1, 2] },
      { type: 'hide', seat: 0, cell: 0 },
      { type: 'play', seat: 1, card: 8, target: 2 },
    );
    expect(mem.known).toEqual([null, 3, 7]);
  });

  it('après un échange avec moi : je connais la carte donnée et je sais que ma carte est connue', () => {
    const mem = createBotMemory(1, 3, 'm');
    play(scenario({ players: 3, hands: [[8, 6], [3], [5]], current: 0 }), mem, {
      type: 'play',
      seat: 0,
      card: 8,
      target: 1,
    });
    expect(mem.known[0]).toBe(3);
    expect(mem.exposed).toEqual({ card: 6, by: [0] });
  });

  it('déduit la carte de la cible du nombre de tirs accordé à son Pistolero', () => {
    const right = createBotMemory(0, 3, 'm');
    play(scenario({ players: 3, hands: [[1, 6], [7], [5]] }), right, { type: 'play', seat: 0, card: 1, target: 1, guess: 7 });
    expect(right.known[1]).toBe(7);

    const wrong = createBotMemory(0, 3, 'm');
    play(scenario({ players: 3, hands: [[1, 6], [7], [5]] }), wrong, { type: 'play', seat: 0, card: 1, target: 1, guess: 3 });
    expect(wrong.known[1]).toBeNull();
    expect(wrong.notCards[1]).toEqual([3, CARD.loot]);

    const heavy = createBotMemory(0, 3, 'm');
    play(scenario({ players: 3, hands: [[1, 6], [9], [5]] }), heavy, { type: 'play', seat: 0, card: 1, target: 1, guess: 3 });
    expect(heavy.known[1]).toBe(CARD.loot);
  });

  it('à 2 joueurs (kg = kb + 1), un tir de plus laisse deux possibilités : la carte nommée ou le Magot', () => {
    const mem = createBotMemory(0, 2, 'm');
    play(scenario({ players: 2, hands: [[1, 6], [9]] }), mem, { type: 'play', seat: 0, card: 1, target: 1, guess: 5 });
    expect(mem.known[1]).toBeNull();
    expect([...(mem.notCards[1] ?? [])].sort()).toEqual([0, 1, 2, 3, 4, 6, 7, 8]);
  });

  it('un tir qui touche sans tuer apprend à tous que la carte nommée était fausse', () => {
    const mem = createBotMemory(2, 3, 'm');
    play(
      scenario({ players: 3, hands: [[1, 6], [5], [4]] }),
      mem,
      { type: 'play', seat: 0, card: 1, target: 1, guess: 7 },
      { type: 'shoot', seat: 0, cells: [1, 2] },
    );
    expect(mem.notCards[1]).toEqual([7]);
  });

  it('retient l’indice haute / basse du Barman et s’en sert pour estimer la carte', () => {
    const mem = createBotMemory(0, 3, 'm');
    const state = play(scenario({ players: 3, hands: [[5, 6], [7], [2]] }), mem, {
      type: 'play',
      seat: 0,
      card: 5,
      cells: [1, 2, 3],
    });
    expect(mem.highLow).toEqual([null, 'high', 'low']);
    const view = viewFor(state, 0);
    const belief = beliefOf(mem, unseenCounts(view, mem), 1);
    expect(belief.slice(0, 5).every((p) => p === 0)).toBe(true);
    expect(belief.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });
});

describe('mémoire des bots : planques, contrats, ma carte exposée', () => {
  it('l’explosion d’une dynamite révèle qui était dans la zone', () => {
    const mem = createBotMemory(2, 3, 'm');
    play(
      scenario({ players: 3, hands: [[3, 5], [6], [6]] }),
      mem,
      { type: 'play', seat: 0, card: 3, cells: [0, 1, 2] },
      { type: 'hide', seat: 0, cell: 5 },
      { type: 'play', seat: 1, card: 5, cells: [3, 4, 5] },
      { type: 'hide', seat: 1, cell: 1 },
      { type: 'play', seat: 2, card: 5, cells: [3, 4, 5] },
      { type: 'hide', seat: 2, cell: 3 },
      { type: 'startTurn', seat: 0 }, // J1 commence son tour : sa dynamite explose
    );
    expect(mem.possibleCells[1]).toEqual([0, 1, 2]);
    expect(mem.possibleCells[0]).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('compte les contrats des autres Chasseurs et les oublie une fois payés', () => {
    const mem = createBotMemory(3, 4, 'm');
    let state = scenario({ players: 4, hands: [[2, 6], [6], [7], [5]], current: 0, deck: [5, 5, 5, 1] });
    state = play(state, mem, { type: 'play', seat: 0, card: 2, target: 2 });
    expect(mem.hunters).toEqual([{ hunter: 0, candidates: 3 }]);
    play(
      state,
      mem,
      { type: 'hide', seat: 0, cell: 0 },
      { type: 'play', seat: 1, card: 1, target: 2, guess: 7 },
      { type: 'shoot', seat: 1, cells: [0, 2, 3, 4, 5] },
    );
    expect(mem.hunters).toEqual([]);
  });

  it('sait que sa carte est connue après un Pisteur, tant qu’il la garde', () => {
    const kept = createBotMemory(1, 3, 'm');
    let state = scenario({ players: 3, hands: [[4, 6], [5], [7]], deck: [5, 5, 5, 3] });
    state = play(state, kept, { type: 'play', seat: 0, card: 4, mode: 'look', targets: [1, 2] });
    expect(kept.exposed).toEqual({ card: 5, by: [0] });
    const afterHide = play(state, kept, { type: 'hide', seat: 0, cell: 0 });
    const replayed = structuredClone(kept);
    play(afterHide, kept, { type: 'play', seat: 1, card: 3, cells: [0, 1, 2] });
    expect(kept.exposed).toEqual({ card: 5, by: [0] });
    play(afterHide, replayed, { type: 'play', seat: 1, card: 5, cells: [0, 1, 2] });
    expect(replayed.exposed).toBeNull();
  });

  it('la mémoire repart de zéro à chaque manche et reste du JSON pur', () => {
    const mem = createBotMemory(0, 3, 'm');
    play(scenario({ players: 3, hands: [[4, 6], [5], [7]] }), mem, {
      type: 'play',
      seat: 0,
      card: 4,
      mode: 'look',
      targets: [1, 2],
    });
    expect(JSON.parse(JSON.stringify(mem))).toStrictEqual(mem);
    const fresh = createBotMemory(0, 3, 'x');
    observe(mem, [{ type: 'roundStarted', round: 2, starter: 1, faceUp: [], deckCount: 14 }], viewFor(scenario({ players: 3, hands: [[4, 6], [5], [7]] }), 0));
    expect({ ...mem, rng: fresh.rng, round: 0 }).toEqual(fresh);
  });
});

describe('comptage des cartes', () => {
  it('retire de la pioche d’origine ma main, les défausses et les cartes connues', () => {
    const mem = createBotMemory(0, 3, 'm');
    mem.known[1] = 7;
    const state = scenario({ players: 3, hands: [[4, 6], [7], [8]], discards: [[1], [], [2]] });
    const counts = unseenCounts(viewFor(state, 0), mem);
    // Pioche à 3 joueurs : 1,4,1,2,2,2,2,2,1,1 (18 cartes)
    expect(counts).toEqual([1, 3, 0, 2, 1, 2, 1, 1, 1, 1]);
  });

  it('la loi normale est correctement approchée', () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 6);
    expect(normalCdf(1.96)).toBeCloseTo(0.975, 3);
    expect(normalCdf(-1)).toBeCloseTo(0.1587, 3);
  });
});
