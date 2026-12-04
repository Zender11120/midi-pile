/**
 * Contrat entre l'écran de jeu et la source de la partie : contrôleur local (solo) ou serveur
 * (en ligne, étape 5). L'écran ne reçoit jamais l'état complet : seulement la vue de son joueur
 * et les événements que ce joueur a le droit de voir.
 */
import type { Action, GameEvent, PlayerView, Seat } from '../engine/types.ts';

export interface LogEntry {
  /** Numéro croissant, unique dans la partie. */
  readonly id: number;
  /** Numéro de l'action qui a produit l'événement : sert à regrouper et à animer. */
  readonly batch: number;
  readonly event: GameEvent;
}

export interface ClientSnapshot {
  readonly view: PlayerView;
  /** Journal : événements visibles par le joueur, du plus ancien au plus récent. */
  readonly log: readonly LogEntry[];
  /** D'autres joueurs (bots) vont jouer avant ma prochaine décision. */
  readonly pending: boolean;
}

export interface GameClient {
  readonly seat: Seat;
  /** Le joueur lance lui-même la manche suivante (solo). */
  readonly isHost: boolean;
  /** Instantané immuable : une nouvelle référence à chaque changement. */
  getSnapshot(): ClientSnapshot;
  subscribe(listener: () => void): () => void;
  /** Envoie une action ; rejette avec une `RuleError` (message affichable) si elle est refusée. */
  send(action: Action): Promise<void>;
  /** Passe les animations : les autres joueurs jouent tout de suite, jusqu'à ma prochaine décision. */
  skip(): void;
  /** Arrête les minuteries et oublie les abonnés (quand on quitte l'écran). */
  dispose(): void;
}
