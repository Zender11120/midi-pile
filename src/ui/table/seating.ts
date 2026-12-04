/**
 * Places des adversaires autour de la rue. Je suis toujours en bas ; les autres s'assoient à ma
 * gauche, en face et à ma droite, dans l'ordre du tour. Logique pure, sans DOM.
 */

/** Côté de la table où s'assoit un adversaire. */
export type Side = 'left' | 'top' | 'right';

export interface SeatSpot {
  side: Side;
  /** Position le long du côté, entre 0 et 1 : de gauche à droite en haut, de haut en bas sur les côtés. */
  at: number;
}

/** Nombre d'adversaires à gauche, en haut et à droite. */
const SPLIT: Readonly<Record<number, readonly [number, number, number]>> = {
  0: [0, 0, 0],
  1: [0, 1, 0],
  2: [0, 2, 0],
  3: [1, 1, 1],
  4: [1, 2, 1],
  5: [2, 1, 2],
};

/**
 * Places des adversaires, dans l'ordre du tour à partir du joueur qui me suit. On tourne dans le
 * sens des aiguilles d'une montre : côté gauche de bas en haut, puis le haut de gauche à droite,
 * puis le côté droit de haut en bas.
 */
export function seatSpots(opponents: number): SeatSpot[] {
  const split = SPLIT[opponents];
  if (split === undefined) throw new RangeError(`Nombre d'adversaires invalide : ${opponents}`);
  const [left, top, right] = split;
  const spread = (i: number, count: number) => (i + 0.5) / count;
  const spots: SeatSpot[] = [];
  for (let i = 0; i < left; i++) spots.push({ side: 'left', at: 1 - spread(i, left) });
  for (let i = 0; i < top; i++) spots.push({ side: 'top', at: spread(i, top) });
  for (let i = 0; i < right; i++) spots.push({ side: 'right', at: spread(i, right) });
  return spots;
}

/** Des adversaires sont-ils assis sur les côtés (la rue laisse alors une marge à gauche et à droite) ? */
export function hasSideSeats(opponents: number): boolean {
  return seatSpots(opponents).some((spot) => spot.side !== 'top');
}
