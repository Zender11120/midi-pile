import type { Card } from '../cards.ts';
import { barman } from './barman.ts';
import { bountyHunter } from './bountyHunter.ts';
import { cheater } from './cheater.ts';
import { duelist } from './duelist.ts';
import { dynamiter } from './dynamiter.ts';
import { gunslinger } from './gunslinger.ts';
import type { RoleHandler } from './handler.ts';
import { loot } from './loot.ts';
import { outlaw } from './outlaw.ts';
import { tracker } from './tracker.ts';
import { undertaker } from './undertaker.ts';

/** Les dix rôles, indexés par valeur de carte. */
export const HANDLERS: Readonly<Record<Card, RoleHandler>> = {
  0: outlaw,
  1: gunslinger,
  2: bountyHunter,
  3: dynamiter,
  4: tracker,
  5: barman,
  6: undertaker,
  7: duelist,
  8: cheater,
  9: loot,
};
