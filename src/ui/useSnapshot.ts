import { useSyncExternalStore } from 'react';
import type { ClientSnapshot, GameClient } from '../client/types.ts';

/** Instantané de la partie, mis à jour à chaque changement. */
export function useSnapshot(client: GameClient): ClientSnapshot {
  return useSyncExternalStore(client.subscribe, client.getSnapshot);
}
