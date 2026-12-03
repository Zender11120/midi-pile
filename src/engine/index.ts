/**
 * API publique du moteur de règles de Midi pile.
 * Pur : ni DOM ni réseau ; déterministe ; état sérialisable en JSON.
 */
export { createGame, buildDeck } from './setup.ts';
export { applyAction, applyActionInPlace } from './apply.ts';
export { actorsOf, eventsFor, mustAct, viewFor } from './view.ts';
export { playerMedian } from './roles/duelist.ts';
export { RuleError } from './errors.ts';
export { ALL_CARDS, CARD, CARD_NAME_FR, ROLES, isCard, roleOf } from './cards.ts';
export type { Card, Role } from './cards.ts';
export {
  checkCells,
  isTargetedPlay,
  isValidGuess,
  needsGuess,
  targetableSeats,
  trackerLookCount,
} from './targeting.ts';
export type * from './types.ts';
