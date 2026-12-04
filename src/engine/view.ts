/**
 * Ce que chaque joueur a le droit de voir. `viewFor` est une projection de l'état : elle ne
 * contient ni la pioche, ni la carte retirée, ni la main, la planque, la zone de dynamite ou les
 * contrats des autres joueurs. Ce que le joueur a appris (cartes vues…) vit dans ses événements.
 */
import { tableSetup } from '../config/players.ts';
import type { GameEvent, GameState, PlayerView, PublicPlayer, Seat, Step, StepView } from './types.ts';
import { at, cloneJson, range } from './util.ts';

function stepView(step: Step, seat: Seat): StepView {
  switch (step.kind) {
    case 'newRound':
      return { kind: 'newRound' };
    case 'gameOver':
      return { kind: 'gameOver' };
    case 'newTurn':
      return { kind: 'newTurn', seat: step.seat };
    case 'play':
      return { kind: 'play', seat: step.seat };
    case 'guess':
      return { kind: 'guess', seat: step.seat, card: step.card, target: step.target };
    case 'shoot':
      return {
        kind: 'shoot',
        seat: step.seat,
        target: step.target,
        guess: step.guess,
        shots: step.seat === seat ? step.shots : null,
      };
    case 'duel':
      return {
        kind: 'duel',
        attacker: step.attacker,
        defender: step.defender,
        reacted: [step.reactions[0] !== null, step.reactions[1] !== null],
        guess: step.attacker === seat ? step.guess : null,
      };
    case 'hide':
      return { kind: 'hide', seat: step.seat };
  }
}

export function viewFor(state: GameState, seat: Seat): PlayerView {
  const n = state.players.length;
  if (!Number.isInteger(seat) || seat < 0 || seat >= n) {
    throw new RangeError(`Place inconnue : ${seat}`);
  }
  const r = state.round;
  const players: PublicPlayer[] = range(n).map((i) => {
    const info = at(state.players, i);
    const reveal = r === null ? null : at(r.drunkReveal, i);
    return {
      seat: i,
      name: info.name,
      bot: info.bot,
      nuggets: at(state.nuggets, i),
      alive: r === null ? true : at(r.alive, i),
      protected: r === null ? false : at(r.protected, i),
      drunk: r === null ? false : at(r.drunk, i),
      drunkReveal: reveal === null ? null : reveal ? 'high' : 'low',
      handCount: r === null ? 0 : at(r.hands, i).length,
      discards: r === null ? [] : [...at(r.discards, i)],
      pendingDynamite: r === null ? false : r.dynamites.some((d) => d.owner === i),
    };
  });
  const myDynamite = r?.dynamites.find((d) => d.owner === seat);
  return {
    seat,
    options: { ...state.options },
    table: tableSetup(n),
    players,
    round:
      r === null
        ? null
        : {
            number: r.number,
            starter: r.starter,
            current: r.current,
            turn: r.turn,
            deckCount: r.deck.length,
            setAsideAvailable: r.setAside !== null,
            faceUp: [...r.faceUp],
          },
    hand: r === null ? [] : [...at(r.hands, seat)],
    hideout: r === null ? null : at(r.hideouts, seat),
    myDynamite: myDynamite === undefined ? null : [...myDynamite.cells],
    myContracts:
      r === null ? [] : r.contracts.filter((c) => c.hunter === seat).map((c) => ({ target: c.target, paid: c.paid })),
    step: stepView(state.step, seat),
    lastRound: state.lastRound === null ? null : cloneJson(state.lastRound),
    winner: state.winner,
  };
}

/** Événements visibles par un joueur : les publics et ceux qui lui sont adressés. */
export function eventsFor(events: readonly GameEvent[], seat: Seat): GameEvent[] {
  return events.filter((e) => e.to === undefined || e.to.includes(seat));
}

/** Joueurs dont la partie attend une action (vide quand c'est à l'hôte de lancer la manche). */
export function actorsOf(state: GameState): Seat[] {
  const step = state.step;
  switch (step.kind) {
    case 'newTurn':
    case 'play':
    case 'guess':
    case 'shoot':
    case 'hide':
      return [step.seat];
    case 'duel': {
      const out: Seat[] = [];
      if (step.reactions[0] === null) out.push(step.attacker);
      if (step.reactions[1] === null) out.push(step.defender);
      return out;
    }
    default:
      return [];
  }
}

/** La partie attend-elle une action de ce joueur ? (calculé depuis sa seule vue) */
export function mustAct(view: PlayerView): boolean {
  const step = view.step;
  switch (step.kind) {
    case 'newTurn':
    case 'play':
    case 'guess':
    case 'shoot':
    case 'hide':
      return step.seat === view.seat;
    case 'duel':
      return (step.attacker === view.seat && !step.reacted[0]) || (step.defender === view.seat && !step.reacted[1]);
    default:
      return false;
  }
}
