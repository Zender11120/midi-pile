import type { Ctx } from '../context.ts';
import type { PlayAction, Seat } from '../types.ts';

export type PlayParam = 'target' | 'targets' | 'guess' | 'cells' | 'mode';

export interface PlayInfo {
  readonly targeted: boolean;
  readonly drunk: boolean;
  /** Joueurs ciblables (vivants, non protégés, autres que soi). */
  readonly candidates: readonly Seat[];
}

/** Comportement d'un rôle. Le ciblage, l'ivresse et la carte nommée sont gérés en commun. */
export interface RoleHandler {
  /** Paramètres admis dans l'action « play » pour cette carte. */
  readonly params: readonly PlayParam[];
  /** Vérifie les paramètres propres à la carte, AVANT toute modification de l'état. */
  validate?(ctx: Ctx, action: PlayAction, info: PlayInfo): void;
  /** Applique l'effet. `targets` : cibles retenues (vide pour une carte non ciblée). */
  resolve(ctx: Ctx, action: PlayAction, targets: readonly Seat[]): void;
}
