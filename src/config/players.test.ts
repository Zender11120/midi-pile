import { describe, expect, it } from 'vitest';
import { RULES, TABLE_SETUPS, deckSize, tableSetup, type PlayerCount } from './players.ts';

const COUNTS: PlayerCount[] = [2, 3, 4, 5, 6];

describe('paramètres par nombre de joueurs', () => {
  it('compose des pioches de 18, 18, 22, 30 et 34 cartes', () => {
    expect(COUNTS.map((n) => deckSize(tableSetup(n)))).toEqual([18, 18, 22, 30, 34]);
  });

  it('reprend exactement le tableau N / kg / kb / kd / kbar / kins de la spec', () => {
    const rows = COUNTS.map((n) => {
      const t = TABLE_SETUPS[n];
      return [t.hideouts, t.shotsRightGuess, t.shotsWrongGuess, t.dynamiteZone, t.barmanServes, t.trackerInspects];
    });
    expect(rows).toEqual([
      [6, 3, 2, 3, 3, 2],
      [6, 5, 2, 3, 3, 2],
      [6, 5, 2, 3, 3, 2],
      [6, 4, 2, 3, 2, 2],
      [8, 6, 3, 3, 2, 3],
    ]);
  });

  it('fixe les objectifs à 10, 8 puis 7 pépites', () => {
    expect(COUNTS.map((n) => TABLE_SETUPS[n].targetNuggets)).toEqual([10, 8, 7, 7, 7]);
  });

  it('retire 3 cartes face visible seulement à 2 joueurs', () => {
    expect(COUNTS.map((n) => TABLE_SETUPS[n].removedFaceUp)).toEqual([3, 0, 0, 0, 0]);
    expect(COUNTS.every((n) => TABLE_SETUPS[n].removedFaceDown === 1)).toBe(true);
  });

  it('blesse le perdant du duel à 2-3 joueurs et l’élimine de 4 à 6', () => {
    expect(COUNTS.map((n) => TABLE_SETUPS[n].duelLoser)).toEqual([
      'wounded',
      'wounded',
      'eliminated',
      'eliminated',
      'eliminated',
    ]);
  });

  it('dessine une rue de 2 colonnes × N/2 lignes', () => {
    for (const n of COUNTS) {
      const t = TABLE_SETUPS[n];
      expect(t.columns * t.rows).toBe(t.hideouts);
    }
  });

  it('ne vise jamais plus de planques qu’il n’en existe, même avec le Magot lourd', () => {
    for (const n of COUNTS) {
      const t = TABLE_SETUPS[n];
      expect(t.shotsRightGuess + RULES.heavyLootExtraShots).toBeLessThanOrEqual(t.hideouts);
      expect(Math.max(t.dynamiteZone, t.barmanServes, t.trackerInspects)).toBeLessThanOrEqual(t.hideouts);
    }
  });

  it('laisse toujours une pioche non vide après la donne', () => {
    for (const n of COUNTS) {
      const t = TABLE_SETUPS[n];
      expect(deckSize(t) - t.removedFaceDown - t.removedFaceUp - n).toBeGreaterThan(0);
    }
  });

  it('refuse un nombre de joueurs hors de 2 à 6', () => {
    expect(() => tableSetup(1)).toThrow(RangeError);
    expect(() => tableSetup(7)).toThrow(RangeError);
    expect(() => tableSetup(2.5)).toThrow(RangeError);
  });
});
