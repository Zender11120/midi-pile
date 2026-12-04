import { describe, expect, it } from 'vitest';
import { hasSideSeats, seatSpots } from './seating.ts';

describe('places autour de la table', () => {
  it('un ou deux adversaires : en face', () => {
    expect(seatSpots(1)).toEqual([{ side: 'top', at: 0.5 }]);
    expect(seatSpots(2)).toEqual([
      { side: 'top', at: 0.25 },
      { side: 'top', at: 0.75 },
    ]);
    expect(hasSideSeats(2)).toBe(false);
  });

  it('à partir de trois, ils font le tour dans le sens des aiguilles d’une montre', () => {
    expect(seatSpots(3)).toEqual([
      { side: 'left', at: 0.5 },
      { side: 'top', at: 0.5 },
      { side: 'right', at: 0.5 },
    ]);
    expect(seatSpots(4)).toEqual([
      { side: 'left', at: 0.5 },
      { side: 'top', at: 0.25 },
      { side: 'top', at: 0.75 },
      { side: 'right', at: 0.5 },
    ]);
    // Le joueur qui me suit est en bas à gauche, celui qui me précède en bas à droite.
    expect(seatSpots(5)).toEqual([
      { side: 'left', at: 0.75 },
      { side: 'left', at: 0.25 },
      { side: 'top', at: 0.5 },
      { side: 'right', at: 0.25 },
      { side: 'right', at: 0.75 },
    ]);
    expect(hasSideSeats(3)).toBe(true);
  });

  it('refuse une table impossible', () => {
    expect(() => seatSpots(6)).toThrow(RangeError);
  });
});
