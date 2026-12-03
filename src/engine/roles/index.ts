import type { Card } from '../cards.ts';
import { RuleError } from '../errors.ts';
import { bountyHunter } from './bountyHunter.ts';
import { cheater } from './cheater.ts';
import { gunslinger } from './gunslinger.ts';
import type { RoleHandler } from './handler.ts';
import { loot } from './loot.ts';
import { outlaw } from './outlaw.ts';
import { undertaker } from './undertaker.ts';

/** Rôle pas encore implémenté (étape en cours). */
function pending(params: RoleHandler['params']): RoleHandler {
  return {
    params,
    validate() {
      throw new RuleError('not-implemented', 'Ce rôle n’est pas encore disponible.');
    },
    resolve() {
      throw new RuleError('not-implemented', 'Ce rôle n’est pas encore disponible.');
    },
  };
}

export const HANDLERS: Readonly<Record<Card, RoleHandler>> = {
  0: outlaw,
  1: gunslinger,
  2: bountyHunter,
  3: pending(['cells']),
  4: pending(['mode', 'targets', 'cells']),
  5: pending(['cells']),
  6: undertaker,
  7: pending(['target', 'guess']),
  8: cheater,
  9: loot,
};
