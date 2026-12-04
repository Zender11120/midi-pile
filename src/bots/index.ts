/**
 * Bots : ils ne voient que leur vue (`viewFor`) et leurs événements (`eventsFor`).
 * createBot → observe (après chaque action) → decide (quand c'est à eux d'agir).
 */
export { createBotMemory as createBot, observe } from './memory.ts';
export type { BotMemory, HighLow } from './memory.ts';
export { decide } from './policy.ts';
export { simulate } from './simulate.ts';
export type { SimOptions, SimStats } from './simulate.ts';
