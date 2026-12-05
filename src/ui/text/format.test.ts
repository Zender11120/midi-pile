import { describe, expect, it } from 'vitest';
import { cardsOfText, frenchSpaces } from './format.ts';

const NBSP = ' ';

describe('typographie française', () => {
  it('aucun signe double ni guillemet fermant seul en début de ligne', () => {
    expect(frenchSpaces('Touché, et la carte nommée était la bonne !')).toBe(`Touché, et la carte nommée était la bonne${NBSP}!`);
    expect(frenchSpaces('Prime : Doc touche 1 pépite ; bravo ?')).toBe(`Prime${NBSP}: Doc touche 1 pépite${NBSP}; bravo${NBSP}?`);
    expect(frenchSpaces('Touche « Prêt », puis « PAN ! »')).toBe(`Touche «${NBSP}Prêt${NBSP}», puis «${NBSP}PAN${NBSP}!${NBSP}»`);
  });

  it('ne touche à rien d’autre', () => {
    const plain = 'Tu joues le Barman (5) et sers une tournée. 3/4, 12:30';
    expect(frenchSpaces(plain)).toBe(plain);
  });
});

describe('listes', () => {
  it('une carte chacun : « la carte de Doc et celle de Mustang »', () => {
    expect(cardsOfText(['Doc'])).toBe('la carte de Doc');
    expect(cardsOfText(['Doc', 'Mustang'])).toBe('la carte de Doc et celle de Mustang');
  });
});
