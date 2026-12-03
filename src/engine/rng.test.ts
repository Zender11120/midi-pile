import { describe, expect, it } from 'vitest';
import {
  nextFloat,
  nextInt,
  nextNormal,
  nextUint32,
  pickOne,
  sampleDistinct,
  seedRng,
  shuffleInPlace,
} from './rng.ts';

describe('générateur à graine', () => {
  it('reproduit la même suite pour la même graine', () => {
    const a = seedRng('midi');
    const b = seedRng('midi');
    expect(Array.from({ length: 50 }, () => nextUint32(a))).toEqual(Array.from({ length: 50 }, () => nextUint32(b)));
  });

  it('donne des suites différentes pour des graines différentes', () => {
    const a = seedRng('midi');
    const b = seedRng('pile');
    expect(Array.from({ length: 5 }, () => nextUint32(a))).not.toEqual(Array.from({ length: 5 }, () => nextUint32(b)));
  });

  it('accepte une graine numérique', () => {
    expect(seedRng(42)).toEqual(seedRng('42'));
  });

  it('tire des réels dans [0, 1) et des entiers uniformes dans [0, n)', () => {
    const st = seedRng('uniforme');
    const counts = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 60_000; i++) {
      const f = nextFloat(st);
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
      const k = nextInt(st, 6);
      counts[k] = (counts[k] ?? 0) + 1;
    }
    for (const c of counts) expect(Math.abs(c - 10_000)).toBeLessThan(500);
  });

  it('refuse une borne invalide', () => {
    expect(() => nextInt(seedRng('x'), 0)).toThrow(RangeError);
    expect(() => pickOne(seedRng('x'), [])).toThrow(RangeError);
  });

  it('mélange sans perdre ni dupliquer d’élément', () => {
    const st = seedRng('mélange');
    const items = Array.from({ length: 34 }, (_, i) => i);
    const shuffled = shuffleInPlace(st, [...items]);
    expect([...shuffled].sort((a, b) => a - b)).toEqual(items);
    expect(shuffled).not.toEqual(items);
  });

  it('tire des échantillons d’éléments distincts', () => {
    const st = seedRng('échantillon');
    for (let i = 0; i < 200; i++) {
      const sample = sampleDistinct(st, [0, 1, 2, 3, 4, 5, 6, 7], 3);
      expect(new Set(sample).size).toBe(3);
    }
  });

  it('suit une loi normale de moyenne et d’écart-type demandés', () => {
    const st = seedRng('normale');
    const values = Array.from({ length: 20_000 }, () => nextNormal(st, 250, 40));
    const mean = values.reduce((s, v) => s + v, 0) / values.length;
    const sd = Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length);
    expect(Math.abs(mean - 250)).toBeLessThan(2);
    expect(Math.abs(sd - 40)).toBeLessThan(2);
  });

  it('a un état sérialisable en JSON qui reprend la suite à l’identique', () => {
    const st = seedRng('json');
    nextUint32(st);
    const copy = JSON.parse(JSON.stringify(st)) as typeof st;
    expect(Array.from({ length: 10 }, () => nextUint32(copy))).toEqual(Array.from({ length: 10 }, () => nextUint32(st)));
  });
});
