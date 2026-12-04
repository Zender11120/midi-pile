/** Création de la partie et mise en place d'une manche. */
import { RULES, tableSetup, type TableSetup } from '../config/players.ts';
import { ROLES, type Card } from './cards.ts';
import { emit, type Ctx } from './context.ts';
import { RuleError } from './errors.ts';
import { nextInt, seedRng, shuffleInPlace } from './rng.ts';
import { offerTurn } from './turn.ts';
import type { GameConfig, GameState, Seat } from './types.ts';
import { at, popLast, range } from './util.ts';

export function createGame(config: GameConfig, seed: string | number): GameState {
  const players = config.players;
  const table = tableSetup(players.length);
  for (const p of players) {
    if (typeof p.name !== 'string' || p.name.trim() === '' || typeof p.bot !== 'boolean') {
      throw new RuleError('invalid-player', 'Joueur invalide.');
    }
  }
  const duelMode = config.options?.duelMode ?? 'raw';
  if (duelMode !== 'raw' && duelMode !== 'median') {
    throw new RuleError('invalid-option', 'Option de duel inconnue.');
  }
  const reactionHistory = range(table.playerCount).map((seat) =>
    (config.reactionHistory?.[seat] ?? [])
      .filter((ms) => Number.isFinite(ms) && ms >= 0 && ms <= RULES.duel.maxReactionMs)
      .slice(-RULES.duel.medianWindow),
  );
  return {
    v: 1,
    players: players.map((p) => ({ name: p.name.trim(), bot: p.bot })),
    options: { duelMode },
    rng: seedRng(seed),
    nuggets: players.map(() => 0),
    reactionHistory,
    round: null,
    lastRound: null,
    step: { kind: 'newRound' },
    winner: null,
  };
}

/** Pioche complète, dans l'ordre des valeurs (avant mélange). */
export function buildDeck(table: TableSetup): Card[] {
  const deck: Card[] = [];
  ROLES.forEach((role, value) => {
    for (let i = 0; i < table.deck[role]; i++) deck.push(value as Card);
  });
  return deck;
}

/** Premier vainqueur de la manche précédente dans l'ordre du tour, à partir de son premier joueur. */
function nextStarter(winners: readonly Seat[], previousStarter: Seat, n: number): Seat {
  for (let k = 0; k < n; k++) {
    const seat = (previousStarter + k) % n;
    if (winners.includes(seat)) return seat;
  }
  throw new Error('Aucun vainqueur pour désigner le premier joueur');
}

/**
 * Mise en place : mélanger, retirer 1 carte face cachée (et 3 face visible à 2 joueurs),
 * distribuer 1 carte par joueur, placer chacun sur une planque au hasard, puis premier tour.
 */
export function startRound(ctx: Ctx): void {
  const s = ctx.s;
  const n = s.players.length;
  const table = tableSetup(n);
  const deck = shuffleInPlace(s.rng, buildDeck(table));
  const setAside = popLast(deck);
  const faceUp: Card[] = [];
  for (let i = 0; i < table.removedFaceUp; i++) faceUp.push(popLast(deck));

  const previous = s.round;
  const starter =
    s.lastRound !== null && previous !== null
      ? nextStarter(s.lastRound.winners, previous.starter, n)
      : nextInt(s.rng, n);

  const hands: Card[][] = range(n).map(() => []);
  for (let k = 0; k < n; k++) at(hands, (starter + k) % n).push(popLast(deck));
  const hideouts = range(n).map(() => nextInt(s.rng, table.hideouts));

  s.round = {
    number: (previous?.number ?? 0) + 1,
    deck,
    setAside,
    faceUp,
    hands,
    discards: range(n).map(() => []),
    alive: range(n).map(() => true),
    hideouts,
    protected: range(n).map(() => false),
    drunk: range(n).map(() => false),
    drunkReveal: range(n).map(() => null),
    dynamites: [],
    contracts: [],
    starter,
    current: starter,
    turn: 0,
  };

  emit(ctx, { type: 'roundStarted', round: s.round.number, starter, faceUp: [...faceUp], deckCount: deck.length });
  for (let seat = 0; seat < n; seat++) {
    emit(ctx, { type: 'dealt', seat, card: at(at(hands, seat), 0) }, [seat]);
    emit(ctx, { type: 'placed', seat, cell: at(hideouts, seat) }, [seat]);
  }
  offerTurn(ctx, starter);
}
