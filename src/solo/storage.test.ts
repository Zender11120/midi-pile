import { describe, expect, it } from 'vitest';
import { RULES } from '../config/players.ts';
import { newSoloSave } from './soloGame.ts';
import {
  clearSave,
  DEFAULT_SETTINGS,
  hasResumableGame,
  KEYS,
  loadReactionTimes,
  loadSave,
  loadSettings,
  memoryStore,
  persist,
  writeSave,
  writeSettings,
  type KeyValueStore,
} from './storage.ts';

describe('sauvegarde locale', () => {
  it('relit la partie enregistrée, et l’oublie sur demande', () => {
    const store = memoryStore();
    expect(loadSave(store)).toBeNull();
    expect(hasResumableGame(store)).toBe(false);
    const save = newSoloSave({ bots: 2, duelMode: 'median' }, 'stockage');
    expect(writeSave(store, save)).toBe(true);
    expect(loadSave(store)).toEqual(save);
    expect(hasResumableGame(store)).toBe(true);
    clearSave(store);
    expect(loadSave(store)).toBeNull();
  });

  it('ignore une sauvegarde abîmée ou d’une autre version', () => {
    const store = memoryStore();
    store.setItem(KEYS.save, '{pas du json');
    expect(loadSave(store)).toBeNull();
    const save = newSoloSave({ bots: 2, duelMode: 'raw' }, 'version');
    store.setItem(KEYS.save, JSON.stringify({ ...save, v: 2 }));
    expect(loadSave(store)).toBeNull();
    store.setItem(KEYS.save, JSON.stringify({ ...save, settings: { bots: 4, duelMode: 'raw' } }));
    expect(loadSave(store)).toBeNull();
    store.setItem(KEYS.save, JSON.stringify({ ...save, bots: save.bots.slice(1) }));
    expect(loadSave(store)).toBeNull();
  });

  it('une partie terminée ne se reprend pas', () => {
    const store = memoryStore();
    const save = newSoloSave({ bots: 1, duelMode: 'raw' }, 'finie');
    save.state.step = { kind: 'gameOver' };
    writeSave(store, save);
    expect(hasResumableGame(store)).toBe(false);
  });

  it('retient les derniers réglages (et revient aux réglages par défaut si besoin)', () => {
    const store = memoryStore();
    expect(loadSettings(store)).toEqual(DEFAULT_SETTINGS);
    writeSettings(store, { bots: 5, duelMode: 'median' });
    expect(loadSettings(store)).toEqual({ bots: 5, duelMode: 'median' });
    store.setItem(KEYS.settings, JSON.stringify({ bots: 9, duelMode: 'raw' }));
    expect(loadSettings(store)).toEqual(DEFAULT_SETTINGS);
  });

  it('garde les temps de réaction du joueur, dans la fenêtre de la médiane', () => {
    const store = memoryStore();
    const save = newSoloSave({ bots: 1, duelMode: 'median' }, 'temps');
    save.state.reactionHistory[0] = Array.from({ length: 25 }, (_, i) => 200 + i);
    persist(store, save);
    expect(loadReactionTimes(store)).toHaveLength(RULES.duel.medianWindow);
    expect(loadReactionTimes(store).at(-1)).toBe(224);
    store.setItem(KEYS.reactionTimes, JSON.stringify([250, 'x', -5, 99_999, 310]));
    expect(loadReactionTimes(store)).toEqual([250, 310]);
  });

  it('ne plante pas si le stockage refuse d’écrire', () => {
    const full: KeyValueStore = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {
        throw new Error('refusé');
      },
    };
    const save = newSoloSave({ bots: 1, duelMode: 'raw' }, 'plein');
    expect(writeSave(full, save)).toBe(false);
    expect(() => persist(full, save)).not.toThrow();
    expect(() => clearSave(full)).not.toThrow();
  });
});
