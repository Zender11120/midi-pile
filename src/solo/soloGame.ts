/**
 * Partie solo, sans serveur. Le contrôleur détient l'état complet et la mémoire des bots, mais
 * l'écran ne reçoit que la vue du joueur humain et ses événements filtrés : c'est le même contrat
 * qu'en ligne (`GameClient`). Les bots jouent un par un, à un rythme qui laisse lire chaque coup ;
 * `skip()` les fait jouer tout de suite.
 */
import { createBot, decide, observe, type BotMemory } from '../bots/index.ts';
import type { ClientSnapshot, GameClient, LogEntry } from '../client/types.ts';
import { PACING } from '../config/ui.ts';
import { applyAction } from '../engine/apply.ts';
import { RuleError } from '../engine/errors.ts';
import { createGame } from '../engine/setup.ts';
import type { Action, DuelMode, GameState, Seat, Step } from '../engine/types.ts';
import { cloneJson, range } from '../engine/util.ts';
import { actorsOf, eventsFor, viewFor } from '../engine/view.ts';
import { BOT_NAMES, HUMAN_NAME } from './names.ts';

export const HUMAN_SEAT: Seat = 0;
export const MIN_BOTS = 1;
export const MAX_BOTS = BOT_NAMES.length;
/** Taille maximale du journal gardé (les plus anciens événements sont oubliés). */
export const LOG_LIMIT = 600;

export interface SoloSettings {
  readonly bots: number;
  readonly duelMode: DuelMode;
}

/** Tout ce qu'il faut pour reprendre une partie solo à l'identique (JSON pur). */
export interface SoloSave {
  v: 1;
  settings: SoloSettings;
  state: GameState;
  /** Mémoire de chaque bot, par place (null pour le joueur humain). */
  bots: (BotMemory | null)[];
  log: LogEntry[];
  nextId: number;
  batch: number;
}

export interface Timer {
  set(callback: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

export const realTimer: Timer = {
  set: (callback, ms) => setTimeout(callback, ms),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export interface SoloOptions {
  /** `paced` : les bots jouent après un délai (par défaut) ; `instant` : tout de suite (tests). */
  readonly pace?: 'paced' | 'instant';
  readonly timer?: Timer;
  /** Appelé après chaque changement, avec la sauvegarde à jour (à sérialiser aussitôt). */
  readonly onChange?: (save: Readonly<SoloSave>) => void;
}

export interface SoloGame extends GameClient {
  /** Copie de la sauvegarde courante. Contient l'état complet : stockage local et tests seulement. */
  save(): SoloSave;
}

export function isValidSettings(settings: SoloSettings): boolean {
  return (
    Number.isInteger(settings.bots) &&
    settings.bots >= MIN_BOTS &&
    settings.bots <= MAX_BOTS &&
    (settings.duelMode === 'raw' || settings.duelMode === 'median')
  );
}

/** Nouvelle partie : le joueur humain à la place 0, puis les bots. */
export function newSoloSave(settings: SoloSettings, seed: string, reactionTimes: readonly number[] = []): SoloSave {
  if (!isValidSettings(settings)) throw new RangeError('Réglages de partie invalides');
  const n = settings.bots + 1;
  const state = createGame(
    {
      players: range(n).map((seat) =>
        seat === HUMAN_SEAT ? { name: HUMAN_NAME, bot: false } : { name: BOT_NAMES[seat - 1] ?? `Bot ${seat}`, bot: true },
      ),
      options: { duelMode: settings.duelMode },
      reactionHistory: [reactionTimes],
    },
    seed,
  );
  return {
    v: 1,
    settings: { bots: settings.bots, duelMode: settings.duelMode },
    state,
    bots: range(n).map((seat) => (seat === HUMAN_SEAT ? null : createBot(seat, n, `${seed}/bot-${seat}`))),
    log: [],
    nextId: 1,
    batch: 0,
  };
}

function delayFor(step: Step): number {
  switch (step.kind) {
    case 'newTurn':
      return PACING.botTurnMs;
    case 'play':
      return PACING.botPlayMs;
    case 'guess':
      return PACING.botGuessMs;
    case 'shoot':
      return PACING.botShootMs;
    case 'hide':
      return PACING.botHideMs;
    case 'duel':
      return PACING.botReactMs;
    default:
      return 0;
  }
}

export function createSoloGame(initial: SoloSave, options: SoloOptions = {}): SoloGame {
  const data: SoloSave = cloneJson(initial);
  const timer = options.timer ?? realTimer;
  const instant = options.pace === 'instant';
  const listeners = new Set<() => void>();
  let handle: unknown = null;
  let disposed = false;

  /** Prochain bot dont la partie attend une action (null : c'est au joueur, ou à personne). */
  function nextBot(): Seat | null {
    const kind = data.state.step.kind;
    if (kind === 'newRound' || kind === 'gameOver') return null;
    return actorsOf(data.state).find((seat) => data.bots[seat] != null) ?? null;
  }

  function makeSnapshot(): ClientSnapshot {
    return { view: viewFor(data.state, HUMAN_SEAT), log: data.log.slice(), pending: nextBot() !== null };
  }

  /** Applique une action (lève une RuleError si elle est refusée, sans rien modifier). */
  function apply(action: Action): void {
    const { state, events } = applyAction(data.state, action);
    data.state = state;
    data.batch += 1;
    for (const mem of data.bots) {
      if (mem !== null) observe(mem, eventsFor(events, mem.seat), viewFor(state, mem.seat));
    }
    for (const event of eventsFor(events, HUMAN_SEAT)) {
      data.log.push({ id: data.nextId, batch: data.batch, event });
      data.nextId += 1;
    }
    if (data.log.length > LOG_LIMIT) data.log.splice(0, data.log.length - LOG_LIMIT);
  }

  function botStep(): boolean {
    const seat = nextBot();
    if (seat === null) return false;
    const mem = data.bots[seat];
    if (mem == null) return false;
    apply(decide(mem, viewFor(data.state, seat)));
    return true;
  }

  /** Fait jouer les bots jusqu'à la prochaine décision du joueur (ou la fin de manche). */
  function flush(): boolean {
    let played = false;
    for (let guard = 0; botStep(); guard++) {
      played = true;
      if (guard > 10_000) throw new Error('Les bots ne rendent pas la main');
    }
    return played;
  }

  let snapshot: ClientSnapshot;

  function changed(): void {
    snapshot = makeSnapshot();
    options.onChange?.(data);
    for (const listener of [...listeners]) listener();
  }

  function cancelTimer(): void {
    if (handle !== null) {
      timer.clear(handle);
      handle = null;
    }
  }

  function schedule(): void {
    cancelTimer();
    if (disposed || nextBot() === null) return;
    handle = timer.set(() => {
      handle = null;
      if (disposed) return;
      botStep();
      changed();
      schedule();
    }, delayFor(data.state.step));
  }

  // La première manche commence dès l'ouverture de la partie.
  if (data.state.step.kind === 'newRound' && data.state.round === null) apply({ type: 'startRound' });
  if (instant) flush();
  snapshot = makeSnapshot();
  options.onChange?.(data);
  schedule();

  return {
    seat: HUMAN_SEAT,
    isHost: true,
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async send(action) {
      if (disposed) throw new Error('Partie fermée');
      if (action.type !== 'startRound' && action.seat !== HUMAN_SEAT) {
        throw new RuleError('not-your-seat', 'Tu ne peux jouer que pour toi.');
      }
      apply(action);
      if (instant) flush();
      changed();
      schedule();
    },
    skip() {
      if (disposed) return;
      cancelTimer();
      if (flush()) changed();
    },
    dispose() {
      disposed = true;
      cancelTimer();
      listeners.clear();
    },
    save: () => cloneJson(data),
  };
}
