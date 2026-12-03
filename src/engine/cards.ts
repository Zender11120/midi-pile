/**
 * Les dix rôles de Midi pile. La valeur d'une carte est son rang dans ROLES (0 à 9).
 * Dans l'état de partie, une carte est stockée par sa valeur (JSON compact).
 */
export const ROLES = [
  'outlaw', // 0 : Hors-la-loi
  'gunslinger', // 1 : Pistolero
  'bountyHunter', // 2 : Chasseur de primes
  'dynamiter', // 3 : Poseur de dynamite
  'tracker', // 4 : Pisteur
  'barman', // 5 : Barman
  'undertaker', // 6 : Croque-mort
  'duelist', // 7 : Duelliste
  'cheater', // 8 : Tricheur
  'loot', // 9 : Le Magot
] as const;

export type Role = (typeof ROLES)[number];
export type Card = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export const CARD = {
  outlaw: 0,
  gunslinger: 1,
  bountyHunter: 2,
  dynamiter: 3,
  tracker: 4,
  barman: 5,
  undertaker: 6,
  duelist: 7,
  cheater: 8,
  loot: 9,
} as const satisfies Record<Role, Card>;

export const ALL_CARDS: readonly Card[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Noms affichés (interface en français). */
export const CARD_NAME_FR: Readonly<Record<Card, string>> = {
  0: 'Hors-la-loi',
  1: 'Pistolero',
  2: 'Chasseur de primes',
  3: 'Poseur de dynamite',
  4: 'Pisteur',
  5: 'Barman',
  6: 'Croque-mort',
  7: 'Duelliste',
  8: 'Tricheur',
  9: 'Le Magot',
};

export function isCard(value: unknown): value is Card {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 9;
}

export function roleOf(card: Card): Role {
  return ROLES[card];
}
