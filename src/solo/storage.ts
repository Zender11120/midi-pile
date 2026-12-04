/**
 * Sauvegarde locale (localStorage) : partie solo en cours, derniers réglages, et temps de
 * réaction du joueur au Dégainé (pour sa médiane, d'une partie à l'autre).
 */
import { RULES } from '../config/players.ts';
import { HUMAN_SEAT, isValidSettings, type SoloSave, type SoloSettings } from './soloGame.ts';

/** Le sous-ensemble de `Storage` dont on a besoin (remplaçable dans les tests). */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const KEYS = {
  save: 'midi-pile:solo-save',
  settings: 'midi-pile:solo-settings',
  reactionTimes: 'midi-pile:reaction-times',
} as const;

export const DEFAULT_SETTINGS: SoloSettings = { bots: 3, duelMode: 'raw' };

/** Le stockage du navigateur, ou un stockage en mémoire s'il est inaccessible (navigation privée…). */
export function browserStore(): KeyValueStore {
  try {
    const store = globalThis.localStorage;
    const probe = 'midi-pile:probe';
    store.setItem(probe, '1');
    store.removeItem(probe);
    return store;
  } catch {
    return memoryStore();
  }
}

export function memoryStore(): KeyValueStore {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value);
    },
    removeItem: (key) => {
      items.delete(key);
    },
  };
}

function readJson(store: KeyValueStore, key: string): unknown {
  try {
    const text = store.getItem(key);
    return text === null ? null : JSON.parse(text);
  } catch {
    return null;
  }
}

/** Écrit sans jamais faire planter le jeu (quota dépassé, stockage refusé). */
function writeJson(store: KeyValueStore, key: string, value: unknown): boolean {
  try {
    store.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Vérification de forme : une sauvegarde d'une autre version ou abîmée est ignorée. */
function isSoloSave(value: unknown): value is SoloSave {
  if (!isObject(value) || value.v !== 1) return false;
  const { settings, state, bots, log } = value;
  if (!isObject(settings) || !isValidSettings(settings as unknown as SoloSettings)) return false;
  if (!isObject(state) || state.v !== 1 || !Array.isArray(state.players) || !isObject(state.step)) return false;
  const n = state.players.length;
  return (
    n === (settings.bots as number) + 1 &&
    Array.isArray(bots) &&
    bots.length === n &&
    bots[HUMAN_SEAT] === null &&
    Array.isArray(log) &&
    Number.isInteger(value.nextId) &&
    Number.isInteger(value.batch)
  );
}

export function loadSave(store: KeyValueStore): SoloSave | null {
  const value = readJson(store, KEYS.save);
  return isSoloSave(value) ? value : null;
}

export function writeSave(store: KeyValueStore, save: Readonly<SoloSave>): boolean {
  return writeJson(store, KEYS.save, save);
}

export function clearSave(store: KeyValueStore): void {
  try {
    store.removeItem(KEYS.save);
  } catch {
    // Rien à faire : la sauvegarde sera remplacée à la prochaine partie.
  }
}

/** Une partie à reprendre : sauvegardée et pas encore terminée. */
export function hasResumableGame(store: KeyValueStore): boolean {
  const save = loadSave(store);
  return save !== null && save.state.step.kind !== 'gameOver';
}

export function loadSettings(store: KeyValueStore): SoloSettings {
  const value = readJson(store, KEYS.settings);
  if (isObject(value) && isValidSettings(value as unknown as SoloSettings)) {
    return { bots: value.bots as number, duelMode: value.duelMode as SoloSettings['duelMode'] };
  }
  return DEFAULT_SETTINGS;
}

export function writeSettings(store: KeyValueStore, settings: SoloSettings): void {
  writeJson(store, KEYS.settings, settings);
}

/** Derniers temps de réaction du joueur (ms), filtrés et limités à la fenêtre de la médiane. */
export function loadReactionTimes(store: KeyValueStore): number[] {
  const value = readJson(store, KEYS.reactionTimes);
  if (!Array.isArray(value)) return [];
  return value
    .filter((ms): ms is number => typeof ms === 'number' && Number.isFinite(ms) && ms >= 0 && ms <= RULES.duel.maxReactionMs)
    .slice(-RULES.duel.medianWindow);
}

export function writeReactionTimes(store: KeyValueStore, times: readonly number[]): void {
  writeJson(store, KEYS.reactionTimes, times.slice(-RULES.duel.medianWindow));
}

/** À brancher sur `onChange` du contrôleur : sauvegarde la partie et les temps de réaction. */
export function persist(store: KeyValueStore, save: Readonly<SoloSave>): void {
  writeSave(store, save);
  const times = save.state.reactionHistory[HUMAN_SEAT];
  if (times !== undefined && times.length > 0) writeReactionTimes(store, times);
}
