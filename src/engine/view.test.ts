/**
 * Non-fuite d'information : la vue d'un joueur ne doit dépendre d'AUCUNE information qui lui est
 * cachée. On le vérifie en modifiant tout ce qu'il ne doit pas voir (pioche, carte retirée, mains,
 * planques, zones de dynamite et contrats des autres, nombre de tirs, annonce du duel, graine…)
 * puis en exigeant une vue strictement identique.
 */
import { describe, expect, it } from 'vitest';
import { tableSetup } from '../config/players.ts';
import { ALL_CARDS } from './cards.ts';
import { nextInt, pickOne, sampleDistinct, seedRng, type RngState } from './rng.ts';
import { eventsOfType, playRandomGame, run, scenario } from './testing.ts';
import type { GameEvent, GameState, Seat } from './types.ts';
import { cloneJson, range } from './util.ts';
import { actorsOf, eventsFor, mustAct, viewFor } from './view.ts';

function perturbHidden(state: GameState, seat: Seat, rng: RngState): GameState {
  const s = cloneJson(state);
  const n = s.players.length;
  const hideouts = tableSetup(n).hideouts;
  s.rng = [nextInt(rng, 1000), 1, 2, 3];
  s.reactionHistory = s.reactionHistory.map((h) => [...h, 123]);
  const r = s.round;
  if (r !== null) {
    r.deck = r.deck.map(() => pickOne(rng, ALL_CARDS));
    if (r.setAside !== null) r.setAside = pickOne(rng, ALL_CARDS);
    r.hands = r.hands.map((hand, i) => (i === seat ? hand : hand.map(() => pickOne(rng, ALL_CARDS))));
    r.hideouts = r.hideouts.map((cell, i) => (i === seat ? cell : nextInt(rng, hideouts)));
    for (const d of r.dynamites) {
      if (d.owner !== seat) d.cells = sampleDistinct(rng, range(hideouts), d.cells.length);
    }
    for (const c of r.contracts) {
      if (c.hunter !== seat) {
        c.target = nextInt(rng, n);
        c.paid = !c.paid;
      }
    }
  }
  const step = s.step;
  if (step.kind === 'shoot' && step.seat !== seat) step.shots += 1;
  if (step.kind === 'duel') {
    if (step.attacker !== seat) step.guess = pickOne(rng, ALL_CARDS);
    step.reactions = step.reactions.map((reaction) =>
      reaction?.kind === 'time' ? { kind: 'time', ms: reaction.ms + 17 } : reaction,
    ) as typeof step.reactions;
  }
  return s;
}

/** Échantillon d'états variés tirés de parties aléatoires (toutes les étapes possibles). */
function sampleStates(): GameState[] {
  const states: GameState[] = [];
  for (const n of [2, 3, 4, 6]) {
    for (let g = 0; g < 4; g++) {
      let k = 0;
      playRandomGame(n, `vue-${n}-${g}`, {
        onStep: (after) => {
          if (k++ % 3 === 0) states.push(after);
        },
      });
    }
  }
  return states;
}

describe('viewFor : non-fuite d’information', () => {
  const states = sampleStates();

  it('couvre toutes les étapes de jeu dans l’échantillon', () => {
    const kinds = new Set(states.map((s) => s.step.kind));
    expect(kinds).toEqual(new Set(['newTurn', 'play', 'guess', 'shoot', 'duel', 'hide', 'newRound', 'gameOver']));
  });

  it('la vue d’un joueur est identique quoi qu’il arrive à l’information qui lui est cachée', () => {
    const rng = seedRng('perturbation');
    let checked = 0;
    for (const state of states) {
      for (let seat = 0; seat < state.players.length; seat++) {
        expect(viewFor(perturbHidden(state, seat, rng), seat)).toEqual(viewFor(state, seat));
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(1000);
  });

  it('contre-épreuve : modifier sa propre main change bien sa vue', () => {
    const state = states.find((s) => s.round !== null && s.step.kind === 'play');
    if (state === undefined || state.round === null) throw new Error('aucun état de jeu');
    const seat = state.step.kind === 'play' ? state.step.seat : 0;
    const changed = cloneJson(state);
    const hand = changed.round?.hands[seat] ?? [];
    hand[0] = hand[0] === 9 ? 8 : 9;
    expect(viewFor(changed, seat)).not.toEqual(viewFor(state, seat));
  });

  it('les vues sont du JSON pur', () => {
    for (const state of states.slice(0, 200)) {
      for (let seat = 0; seat < state.players.length; seat++) {
        const view = viewFor(state, seat);
        expect(JSON.parse(JSON.stringify(view))).toStrictEqual(view);
      }
    }
  });

  it('refuse une place inconnue', () => {
    const state = states[0];
    if (state === undefined) throw new Error('échantillon vide');
    expect(() => viewFor(state, -1)).toThrow(RangeError);
    expect(() => viewFor(state, state.players.length)).toThrow(RangeError);
  });
});

describe('viewFor : ce que chacun voit', () => {
  it('le tireur seul voit son nombre de tirs', () => {
    const state = scenario({ players: 3, hands: [[1, 6], [5], [7]], current: 0 });
    const { state: aiming } = run(state, { type: 'play', seat: 0, card: 1, target: 1, guess: 5 });
    expect(viewFor(aiming, 0).step).toMatchObject({ kind: 'shoot', shots: 5, guess: 5 });
    expect(viewFor(aiming, 1).step).toMatchObject({ kind: 'shoot', shots: null, guess: 5 });
  });

  it('le duelliste seul voit son annonce ; tous voient qui a dégainé', () => {
    const state = scenario({ players: 3, hands: [[7, 6], [5], [2]], current: 0 });
    const { state: dueling } = run(
      state,
      { type: 'play', seat: 0, card: 7, target: 1, guess: 5 },
      { type: 'react', seat: 1, reaction: { kind: 'time', ms: 250 } },
    );
    expect(viewFor(dueling, 0).step).toEqual({ kind: 'duel', attacker: 0, defender: 1, reacted: [false, true], guess: 5 });
    expect(viewFor(dueling, 2).step).toEqual({
      kind: 'duel',
      attacker: 0,
      defender: 1,
      reacted: [false, true],
      guess: null,
    });
    expect(mustAct(viewFor(dueling, 0))).toBe(true);
    expect(mustAct(viewFor(dueling, 1))).toBe(false);
    expect(actorsOf(dueling)).toEqual([0]);
  });

  it('le poseur seul voit sa zone ; le Chasseur seul voit ses contrats ; tous voient qu’une dynamite est posée', () => {
    const state = scenario({
      players: 3,
      hands: [[3, 6], [5], [7]],
      current: 0,
      contracts: [{ hunter: 2, target: 1, paid: false }],
    });
    const { state: after } = run(state, { type: 'play', seat: 0, card: 3, cells: [0, 1, 2] });
    expect(viewFor(after, 0).myDynamite).toEqual([0, 1, 2]);
    expect(viewFor(after, 1).myDynamite).toBeNull();
    expect(viewFor(after, 1).players[0]?.pendingDynamite).toBe(true);
    expect(viewFor(after, 2).myContracts).toEqual([{ target: 1, paid: false }]);
    expect(viewFor(after, 0).myContracts).toEqual([]);
  });

  it('chacun ne voit que sa propre main et sa propre planque', () => {
    const state = scenario({ players: 3, hands: [[3, 6], [5], [7]], current: 0, hideouts: [4, 1, 2] });
    const view = viewFor(state, 1);
    expect(view.hand).toEqual([5]);
    expect(view.hideout).toBe(1);
    expect(view.players.map((p) => p.handCount)).toEqual([2, 1, 1]);
    expect(JSON.stringify(view.players)).not.toContain('hideout');
  });

  it('les mains des survivants sont révélées à tous en fin de manche', () => {
    const state = scenario({ players: 3, hands: [[6, 2], [5], [7]], current: 0, deck: [] });
    const { state: after } = run(state, { type: 'play', seat: 0, card: 6 }, { type: 'hide', seat: 0, cell: 0 });
    expect(viewFor(after, 1).lastRound?.hands).toEqual([[2], [5], [7]]);
  });
});

describe('eventsFor', () => {
  it('ne transmet que les événements publics et ceux adressés au joueur', () => {
    const all: GameEvent[] = [];
    playRandomGame(4, 'événements', { onStep: (_after, events) => all.push(...events) });
    const privateEvents = all.filter((e) => e.to !== undefined);
    expect(privateEvents.length).toBeGreaterThan(50);
    for (let seat = 0; seat < 4; seat++) {
      const mine = eventsFor(all, seat);
      for (const e of all) {
        expect(mine.includes(e)).toBe(e.to === undefined || e.to.includes(seat));
      }
    }
    // Les cartes piochées ne sont jamais publiques.
    expect(eventsOfType(all, 'drewCard').every((e) => e.to?.length === 1 && e.to[0] === e.seat)).toBe(true);
  });
});
