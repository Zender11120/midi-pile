/** Règles de ciblage et de validation communes, utilisables aussi par l'interface et les bots. */
import { CARD, isCard, type Card } from './cards.ts';
import { RuleError } from './errors.ts';
import type { Seat, TrackerMode } from './types.ts';
import { isInt } from './util.ts';

/**
 * Une carte est ciblée quand elle vise un joueur : Hors-la-loi, Pistolero, Chasseur,
 * Duelliste, Tricheur, et Pisteur en mode « regarder ».
 */
export function isTargetedPlay(card: Card, mode?: TrackerMode): boolean {
  switch (card) {
    case CARD.outlaw:
    case CARD.gunslinger:
    case CARD.bountyHunter:
    case CARD.duelist:
    case CARD.cheater:
      return true;
    case CARD.tracker:
      return mode === 'look';
    default:
      return false;
  }
}

/** Le Pistolero et le Duelliste nomment une carte chez leur cible. */
export function needsGuess(card: Card): boolean {
  return card === CARD.gunslinger || card === CARD.duelist;
}

/** Le Pistolero nomme n'importe quelle carte sauf le Pistolero ; le Duelliste, n'importe laquelle. */
export function isValidGuess(card: Card, guess: unknown): guess is Card {
  if (!isCard(guess)) return false;
  return card !== CARD.gunslinger || guess !== CARD.gunslinger;
}

/** Cibles possibles : les autres joueurs vivants et non protégés. */
export function targetableSeats(
  players: readonly { readonly alive: boolean; readonly protected: boolean }[],
  seat: Seat,
): Seat[] {
  const out: Seat[] = [];
  players.forEach((p, i) => {
    if (i !== seat && p.alive && !p.protected) out.push(i);
  });
  return out;
}

/** Le Pisteur regarde 2 joueurs, ou 1 seul s'il n'y a qu'une cible possible. */
export function trackerLookCount(candidates: number): number {
  return Math.min(2, candidates);
}

/** Vérifie un choix de planques : exactement `count` planques distinctes, existantes. */
export function checkCells(cells: unknown, count: number, hideouts: number): number[] {
  if (!Array.isArray(cells) || cells.length !== count) {
    throw new RuleError('invalid-cells', `Choisis exactement ${count} planque${count > 1 ? 's' : ''}.`);
  }
  if (!cells.every((c) => isInt(c) && c >= 0 && c < hideouts)) {
    throw new RuleError('invalid-cells', 'Cette planque n’existe pas.');
  }
  if (new Set(cells).size !== cells.length) {
    throw new RuleError('invalid-cells', 'Choisis des planques différentes.');
  }
  return [...(cells as number[])];
}
