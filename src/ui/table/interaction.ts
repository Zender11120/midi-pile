/**
 * Ce que l'écran demande au joueur, déduit de sa vue et de son brouillon de coup (carte choisie,
 * mode, cibles, carte nommée). Logique pure, sans texte : les phrases sont dans `ui/text`.
 */
import { ALL_CARDS, CARD, type Card } from '../../engine/cards.ts';
import { isValidGuess, needsGuess, targetableSeats, trackerLookCount } from '../../engine/targeting.ts';
import type { Action, PlayAction, PlayerView, Seat, TrackerMode } from '../../engine/types.ts';
import { mustAct } from '../../engine/view.ts';

export interface Draft {
  card: Card | null;
  mode: TrackerMode | null;
  targets: Seat[];
  guess: Card | null;
}

export const EMPTY_DRAFT: Draft = { card: null, mode: null, targets: [], guess: null };

/** Usage d'un choix de planques dans la rue. */
export type CellPurpose = 'hide' | 'shoot' | 'dynamite' | 'serve' | 'inspect';

/** Pourquoi on demande une confirmation. */
export type ConfirmReason = 'normal' | 'drunk' | 'noTarget' | 'loot';

export type Interaction =
  | { kind: 'wait' }
  | { kind: 'newRound' }
  | { kind: 'gameOver' }
  | { kind: 'duel' }
  /** Le tour m'est passé : je le commence (pioche) quand j'ai lu le coup précédent. */
  | { kind: 'startTurn'; action: Action }
  | { kind: 'card' }
  | { kind: 'mode'; card: Card }
  | { kind: 'targets'; card: Card; count: number; candidates: Seat[] }
  | { kind: 'guess'; card: Card; target: Seat; allowed: Card[] }
  | { kind: 'cells'; purpose: CellPurpose; count: number; card: Card | null; build: (cells: number[]) => Action }
  | { kind: 'confirm'; card: Card; action: Action; reason: ConfirmReason };

function allowedGuesses(card: Card): Card[] {
  return ALL_CARDS.filter((c) => isValidGuess(card, c));
}

function confirm(card: Card, action: Action, reason: ConfirmReason): Interaction {
  return { kind: 'confirm', card, action, reason };
}

function playInteraction(view: PlayerView, draft: Draft): Interaction {
  const me = view.seat;
  const card = draft.card;
  if (card === null || !view.hand.includes(card)) return { kind: 'card' };
  const base: PlayAction = { type: 'play', seat: me, card };
  const table = view.table;
  const drunk = view.players[me]?.drunk ?? false;
  const candidates = targetableSeats(view.players, me);
  const cells = (purpose: CellPurpose, count: number, build: (chosen: number[]) => Action): Interaction => ({
    kind: 'cells',
    purpose,
    count,
    card,
    build,
  });
  switch (card) {
    case CARD.loot:
      return confirm(card, base, 'loot');
    case CARD.undertaker:
      return confirm(card, base, 'normal');
    case CARD.dynamiter:
      return cells('dynamite', table.dynamiteZone, (chosen) => ({ ...base, cells: chosen }));
    case CARD.barman:
      return cells('serve', table.barmanServes, (chosen) => ({ ...base, cells: chosen }));
    case CARD.tracker: {
      if (draft.mode === null) return { kind: 'mode', card };
      if (draft.mode === 'inspect') {
        return cells('inspect', table.trackerInspects, (chosen) => ({ ...base, mode: 'inspect', cells: chosen }));
      }
      const look: PlayAction = { ...base, mode: 'look' };
      if (drunk) return confirm(card, look, 'drunk');
      if (candidates.length === 0) return confirm(card, look, 'noTarget');
      const count = trackerLookCount(candidates.length);
      const targets = draft.targets.filter((t) => candidates.includes(t));
      if (targets.length < count) return { kind: 'targets', card, count, candidates };
      return confirm(card, { ...look, targets: targets.slice(0, count) }, 'normal');
    }
    default: {
      if (drunk) return confirm(card, base, 'drunk');
      if (candidates.length === 0) return confirm(card, base, 'noTarget');
      const target = draft.targets.find((t) => candidates.includes(t));
      if (target === undefined) return { kind: 'targets', card, count: 1, candidates };
      if (!needsGuess(card)) return confirm(card, { ...base, target }, 'normal');
      const allowed = allowedGuesses(card);
      if (draft.guess === null || !allowed.includes(draft.guess)) return { kind: 'guess', card, target, allowed };
      return confirm(card, { ...base, target, guess: draft.guess }, 'normal');
    }
  }
}

export function interactionFor(view: PlayerView, draft: Draft): Interaction {
  const me = view.seat;
  const step = view.step;
  if (step.kind === 'newRound') return { kind: 'newRound' };
  if (step.kind === 'gameOver') return { kind: 'gameOver' };
  if (!mustAct(view)) return { kind: 'wait' };
  switch (step.kind) {
    case 'newTurn':
      return { kind: 'startTurn', action: { type: 'startTurn', seat: me } };
    case 'duel':
      return { kind: 'duel' };
    case 'hide':
      return { kind: 'cells', purpose: 'hide', count: 1, card: null, build: (cells) => ({ type: 'hide', seat: me, cell: cells[0] ?? -1 }) };
    case 'shoot':
      return {
        kind: 'cells',
        purpose: 'shoot',
        count: step.shots ?? 0,
        card: CARD.gunslinger,
        build: (cells) => ({ type: 'shoot', seat: me, cells }),
      };
    case 'guess': {
      const allowed = allowedGuesses(step.card);
      if (draft.guess === null || !allowed.includes(draft.guess)) {
        return { kind: 'guess', card: step.card, target: step.target, allowed };
      }
      return confirm(step.card, { type: 'guess', seat: me, guess: draft.guess }, 'normal');
    }
    case 'play':
      return playInteraction(view, draft);
  }
}

/** Le brouillon après une tape sur une cible : une seule cible remplace la précédente, sinon bascule. */
export function toggleTarget(draft: Draft, seat: Seat, count: number): Draft {
  if (count === 1) return { ...draft, targets: [seat] };
  const targets = draft.targets.includes(seat) ? draft.targets.filter((t) => t !== seat) : [...draft.targets, seat];
  return { ...draft, targets };
}

/** Les planques choisies après une tape : bascule, sans dépasser le nombre demandé. */
export function toggleCell(cells: readonly number[], cell: number, count: number): number[] {
  if (cells.includes(cell)) return cells.filter((c) => c !== cell);
  if (cells.length >= count) return [...cells];
  return [...cells, cell];
}
