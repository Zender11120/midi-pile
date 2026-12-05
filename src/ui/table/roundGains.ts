/**
 * Pépites gagnées ou perdues par chaque joueur pendant la dernière manche finie (victoire, primes,
 * vols), d'après le journal du joueur : différence entre les pépites à la fin de cette manche et à
 * la fin de la précédente. Logique pure, sans texte.
 */
import type { LogEntry } from '../../client/types.ts';
import type { GameEvent } from '../../engine/types.ts';

type RoundEnded = Extract<GameEvent, { type: 'roundEnded' }>;

/** Null si le journal ne remonte pas assez loin pour le savoir (ou si aucune manche n'est finie). */
export function roundGains(log: readonly LogEntry[], playerCount: number): number[] | null {
  const ends: RoundEnded[] = [];
  for (const entry of log) if (entry.event.type === 'roundEnded') ends.push(entry.event);
  const last = ends.at(-1);
  if (last === undefined) return null;
  const previous = ends.at(-2);
  let before: readonly number[];
  if (previous !== undefined && previous.result.number === last.result.number - 1) before = previous.nuggets;
  else if (last.result.number === 1) before = new Array<number>(playerCount).fill(0);
  else return null;
  return last.nuggets.map((n, seat) => n - (before[seat] ?? 0));
}
