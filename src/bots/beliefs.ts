/**
 * Comptage des cartes : ce qui reste invisible pour le bot, et la carte probable de chaque
 * adversaire (cartes connues, cartes exclues, indice haute / basse).
 */
import { RULES } from '../config/players.ts';
import { ROLES, type Card } from '../engine/cards.ts';
import type { PlayerView, Seat } from '../engine/types.ts';
import type { BotMemory } from './memory.ts';

/** Probabilité de chaque valeur de carte, indexée de 0 à 9. */
export type Distribution = number[];

function normalized(weights: readonly number[]): Distribution | null {
  const total = weights.reduce((a, b) => a + b, 0);
  return total > 0 ? weights.map((w) => w / total) : null;
}

export function pointMass(card: Card): Distribution {
  return ROLES.map((_, c) => (c === card ? 1 : 0));
}

/**
 * Nombre de cartes de chaque valeur que le bot n'a pas encore vues : elles sont dans la pioche,
 * sous la carte retirée, ou dans une main inconnue.
 */
export function unseenCounts(view: PlayerView, mem: BotMemory): number[] {
  const counts = ROLES.map((role) => view.table.deck[role]);
  const remove = (card: Card) => {
    counts[card] = Math.max(0, (counts[card] ?? 0) - 1);
  };
  view.hand.forEach(remove);
  view.round?.faceUp.forEach(remove);
  for (const p of view.players) {
    p.discards.forEach(remove);
    const known = mem.known[p.seat];
    if (p.seat !== view.seat && p.alive && known != null) remove(known);
  }
  return counts;
}

/** Carte probable d'un adversaire. */
export function beliefOf(mem: BotMemory, counts: readonly number[], seat: Seat): Distribution {
  const known = mem.known[seat];
  if (known != null) return pointMass(known);
  const excluded = mem.notCards[seat] ?? [];
  const hint = mem.highLow[seat] ?? null;
  const weights = counts.map((n, card) => {
    if (excluded.includes(card as Card)) return 0;
    if (hint === 'high' && card < RULES.highCardMin) return 0;
    if (hint === 'low' && card >= RULES.highCardMin) return 0;
    return n;
  });
  return normalized(weights) ?? normalized(counts) ?? ROLES.map(() => 1 / ROLES.length);
}

/** Fonction de répartition de la loi normale centrée réduite (Abramowitz et Stegun 7.1.26). */
export function normalCdf(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const poly = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  const erf = 1 - poly * Math.exp(-x * x);
  return z >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf);
}
