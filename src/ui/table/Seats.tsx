/**
 * Les joueurs autour de la table : chaque adversaire a sa place autour de la rue, dans l'ordre du
 * tour (moi en bas, voir `PlayPanel`). Une tape sur un joueur montre ses cartes jouées ; pendant
 * le choix d'une cible, elle le désigne.
 */
import type { CSSProperties } from 'react';
import { RULES } from '../../config/players.ts';
import type { PlayerView, PublicPlayer, Seat } from '../../engine/types.ts';
import { CardBack } from '../components/CardView.tsx';
import { CARD_SHORT_FR } from '../text/cards.ts';
import { nuggets } from '../text/format.ts';
import { seatSpots, type Side } from './seating.ts';

/** Places des adversaires dans l'ordre du tour, en partant du joueur qui suit. */
export function opponentsInOrder(view: PlayerView): PublicPlayer[] {
  const n = view.players.length;
  const out: PublicPlayer[] = [];
  for (let k = 1; k < n; k++) {
    const p = view.players[(view.seat + k) % n];
    if (p !== undefined) out.push(p);
  }
  return out;
}

/** Joueurs dont la partie attend une action (pour les signaler à l'écran). */
export function actingSeats(view: PlayerView): Seat[] {
  const step = view.step;
  switch (step.kind) {
    case 'newTurn':
    case 'play':
    case 'guess':
    case 'shoot':
    case 'hide':
      return [step.seat];
    case 'duel': {
      const out: Seat[] = [];
      if (!step.reacted[0]) out.push(step.attacker);
      if (!step.reacted[1]) out.push(step.defender);
      return out;
    }
    default:
      return [];
  }
}

/** Fourchette révélée par l'ivresse : « 5-9 » (carte haute) ou « 0-4 » (carte basse). */
export function drunkRange(reveal: 'high' | 'low'): string {
  return reveal === 'high' ? `${RULES.highCardMin}-9` : `0-${RULES.highCardMin - 1}`;
}

/** Nom affiché d'un joueur : « Toi » pour moi. */
export function displayName(player: PublicPlayer, view: PlayerView): string {
  return player.seat === view.seat ? 'Toi' : player.name;
}

function hasMyContract(player: PublicPlayer, view: PlayerView): boolean {
  return view.myContracts.some((c) => c.target === player.seat && !c.paid);
}

/** Ce que montre la place d'un joueur, en mots : c'est le nom accessible de son bouton. */
export function seatLabel(player: PublicPlayer, view: PlayerView): string {
  const parts = [nuggets(player.nuggets)];
  if (!player.alive) parts.push('hors jeu');
  if (player.protected) parts.push('intouchable');
  if (player.drunk) {
    parts.push(player.drunkReveal === null ? 'ivre' : `ivre, carte ${player.drunkReveal === 'high' ? 'haute' : 'basse'}`);
  }
  if (player.pendingDynamite) parts.push('dynamite posée');
  if (hasMyContract(player, view)) parts.push('ton contrat');
  parts.push(
    player.discards.length === 0 ? 'aucune carte jouée' : `cartes jouées : ${player.discards.map((c) => CARD_SHORT_FR[c]).join(', ')}`,
  );
  return `${displayName(player, view)} : ${parts.join(', ')}`;
}

/** Petites marques d'état d'un joueur : main, intouchable, ivre, dynamite, contrat, cible. */
export function SeatMarks({ player, view, aimed }: { player: PublicPlayer; view: PlayerView; aimed: boolean }) {
  return (
    <>
      <span className="nuggets">{player.nuggets}</span>
      {player.alive ? (
        player.seat !== view.seat && Array.from({ length: player.handCount }, (_, i) => <CardBack key={i} />)
      ) : (
        <span className="badge badge--out">Hors jeu</span>
      )}
      {player.protected && <span className="mark-icon">🛡️</span>}
      {player.drunk && (
        <span className="badge badge--drunk">🥃{player.drunkReveal === null ? '' : ` ${drunkRange(player.drunkReveal)}`}</span>
      )}
      {player.pendingDynamite && <span className="mark-icon">🧨</span>}
      {hasMyContract(player, view) && <span className="mark-icon">📜</span>}
      {aimed && <span className="mark-icon mark-icon--aim">🎯</span>}
    </>
  );
}

/** Pastilles de cartes jouées qu'une place montre au plus : une ligne en haut, deux sur les côtés. */
export const CHIPS_MAX: Readonly<Record<Side, number>> = { top: 5, left: 6, right: 6 };

/**
 * Les cartes jouées d'un joueur, en pastilles de couleur (le détail s'ouvre d'une tape). Au-delà de
 * `max`, les plus anciennes sont comptées dans une pastille « +k » : les plus récentes restent.
 */
export function DiscardChips({ player, max }: { player: PublicPlayer; max?: number }) {
  const discards = player.discards;
  if (discards.length === 0) return null;
  const hidden = max === undefined || discards.length <= max ? 0 : discards.length - (max - 1);
  return (
    <span className="seat__discards">
      {hidden > 0 && <span className="chip chip--more">+{hidden}</span>}
      {discards.slice(hidden).map((card, i) => (
        <span key={hidden + i} className={`chip card--v${card}`}>
          {card}
        </span>
      ))}
    </span>
  );
}

export interface SeatsProps {
  view: PlayerView;
  /** Joueurs visés par le coup en cours (cible choisie, cible d'un tireur…). */
  aimed: readonly Seat[];
  /** Joueurs qu'une tape désigne comme cible en ce moment (null : une tape montre leurs cartes). */
  candidates: readonly Seat[] | null;
  onSeat: (seat: Seat) => void;
}

/** Les adversaires, assis autour de la rue. */
export function Seats({ view, aimed, candidates, onSeat }: SeatsProps) {
  const acting = actingSeats(view);
  const opponents = opponentsInOrder(view);
  const spots = seatSpots(opponents.length);
  const live = view.step.kind !== 'newRound' && view.step.kind !== 'gameOver';
  return (
    <ul className="seats" aria-label="Adversaires">
      {opponents.map((player, i) => {
        const spot = spots[i] ?? { side: 'top', at: 0.5 };
        const candidate = candidates?.includes(player.seat) ?? false;
        const isAimed = aimed.includes(player.seat);
        const classes = ['seat', `seat--${spot.side}`];
        // Deux places sur un même côté : chacune a sa moitié de la hauteur (voir styles.css).
        if (spot.side !== 'top' && spots.filter((s) => s.side === spot.side).length > 1) {
          classes.push('seat--paired', spot.at < 0.5 ? 'seat--upper' : 'seat--lower');
        }
        if (!player.alive) classes.push('is-out');
        if (live && view.round?.current === player.seat) classes.push('is-current');
        if (acting.includes(player.seat)) classes.push('is-acting');
        if (candidate) classes.push('is-candidate');
        if (isAimed) classes.push('is-aimed');
        return (
          <li key={player.seat} className={classes.join(' ')} style={{ '--at': spot.at } as CSSProperties} data-seat={player.seat}>
            <button
              type="button"
              className="seat__button"
              aria-label={seatLabel(player, view)}
              aria-pressed={candidate ? isAimed : undefined}
              onClick={() => onSeat(player.seat)}
            >
              <span className="seat__name">{player.name}</span>
              <span className="seat__marks">
                <SeatMarks player={player} view={view} aimed={isAimed} />
              </span>
              <DiscardChips player={player} max={CHIPS_MAX[spot.side]} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
