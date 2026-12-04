/**
 * Clients de partie pour les tests d'écran (jamais utilisés par l'application) : une situation de
 * jeu figée, ou une situation que le test fait avancer en ajoutant des événements au journal.
 */
import { act } from '@testing-library/react';
import type { ClientSnapshot, GameClient, LogEntry } from '../../client/types.ts';
import type { Action, GameEvent, GameState, PlayerView } from '../../engine/types.ts';
import { viewFor } from '../../engine/view.ts';

export interface ScriptedClient {
  client: GameClient;
  /** Actions envoyées par l'écran. */
  sent: Action[];
  /** Ajoute des événements au journal (un lot), avec éventuellement une nouvelle vue. */
  push: (events: GameEvent[], view?: PlayerView) => void;
}

/** Une partie vue par la place 0, que le test fait avancer à la main. */
export function scriptedClient(view: PlayerView, events: GameEvent[] = []): ScriptedClient {
  const sent: Action[] = [];
  const listeners = new Set<() => void>();
  const initial: LogEntry[] = events.map((event, i) => ({ id: i + 1, batch: 1, event }));
  let snapshot: ClientSnapshot = { view, log: initial, pending: false };
  const client: GameClient = {
    seat: view.seat,
    isHost: true,
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    send: async (action) => {
      sent.push(action);
    },
    skip: () => {},
    dispose: () => {},
  };
  const push = (more: GameEvent[], next: PlayerView = snapshot.view) => {
    const last = snapshot.log.at(-1);
    const batch = (last?.batch ?? 0) + 1;
    const start = (last?.id ?? 0) + 1;
    const log = [...snapshot.log, ...more.map((event, i) => ({ id: start + i, batch, event }))];
    snapshot = { view: next, log, pending: false };
    act(() => {
      for (const listener of [...listeners]) listener();
    });
  };
  return { client, sent, push };
}

/** Une situation figée, vue par la place 0. */
export function frozenClient(state: GameState, events: GameEvent[] = []): { client: GameClient; sent: Action[] } {
  const { client, sent } = scriptedClient(viewFor(state, 0), events);
  return { client, sent };
}
