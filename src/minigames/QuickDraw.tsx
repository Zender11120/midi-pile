/**
 * Le Dégainé : après « Prêt », le signal tombe au bout de 1 à 4 s ; on tape dès qu'il s'affiche.
 * Taper avant le signal est un faux départ. Le temps est mesuré entre l'image qui affiche le
 * signal (requestAnimationFrame) et l'instant du `pointerdown` (horodatage de l'événement).
 */
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { RULES } from '../config/players.ts';
import type { Card } from '../engine/cards.ts';
import type { DuelMode, EventBody, Reaction, Seat } from '../engine/types.ts';
import { theCardValued } from '../ui/text/cards.ts';
import { frenchSpaces, ms } from '../ui/text/format.ts';

export function randomSignalDelay(): number {
  const { signalDelayMinMs: min, signalDelayMaxMs: max } = RULES.duel;
  return min + Math.random() * (max - min);
}

/** Horodatage fiable sur l'horloge de `performance.now()` (certains navigateurs diffèrent). */
function onPerformanceClock(stamp: number): number {
  const now = performance.now();
  return Number.isFinite(stamp) && stamp > 0 && Math.abs(now - stamp) < 10_000 ? stamp : now;
}

export interface QuickDrawProps {
  opponent: string;
  /** Mon annonce, si c'est moi le duelliste. */
  guess: Card | null;
  onReact: (reaction: Reaction) => void;
  /** Délai avant le signal, en ms (1 à 4 s au hasard par défaut). */
  signalDelay?: () => number;
}

type Phase = 'ready' | 'armed' | 'done';

export function QuickDraw({ opponent, guess, onReact, signalDelay = randomSignalDelay }: QuickDrawProps) {
  const [phase, setPhase] = useState<Phase>('ready');
  const zone = useRef<HTMLDivElement>(null);
  const signalAt = useRef<number | null>(null);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const frame = useRef<number | null>(null);

  const stopTimers = () => {
    if (timeout.current !== null) clearTimeout(timeout.current);
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    timeout.current = null;
    frame.current = null;
  };
  useEffect(() => stopTimers, []);

  const arm = () => {
    signalAt.current = null;
    setPhase('armed');
    timeout.current = setTimeout(() => {
      timeout.current = null;
      frame.current = requestAnimationFrame((frameTime) => {
        frame.current = null;
        // Le signal est posé directement dans le DOM : il s'affiche sur cette image-ci.
        zone.current?.setAttribute('data-signal', 'on');
        signalAt.current = onPerformanceClock(frameTime);
        navigator.vibrate?.(80);
      });
    }, signalDelay());
  };

  const fire = (event: PointerEvent<HTMLDivElement>) => {
    if (phase !== 'armed') return;
    event.preventDefault();
    stopTimers();
    const signal = signalAt.current;
    setPhase('done');
    if (signal === null) {
      onReact({ kind: 'early' });
      return;
    }
    const elapsed = onPerformanceClock(event.timeStamp) - signal;
    onReact({ kind: 'time', ms: Math.min(RULES.duel.maxReactionMs, Math.max(0, Math.round(elapsed))) });
  };

  if (phase === 'ready') {
    return (
      <div className="overlay quickdraw" role="dialog" aria-label="Le Dégainé">
        <div className="quickdraw__intro">
          <h2>Dégainé contre {opponent}&nbsp;!</h2>
          {guess !== null && <p>Ton annonce&nbsp;: {theCardValued(guess)}.</p>}
          <p>Touche «&nbsp;Prêt&nbsp;», puis tape l’écran dès que «&nbsp;PAN&nbsp;!&nbsp;» s’affiche. Trop tôt, et tu perds le duel.</p>
          <button type="button" className="button button--primary button--big" onClick={arm}>
            Prêt
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="overlay quickdraw" role="dialog" aria-label="Le Dégainé">
      <div ref={zone} className="quickdraw__zone" data-testid="quickdraw-zone" data-signal="off" onPointerDown={fire}>
        {phase === 'armed' ? (
          <>
            <span className="quickdraw__wait">Attends le signal…</span>
            <span className="quickdraw__fire">PAN&nbsp;!</span>
          </>
        ) : (
          <span className="quickdraw__done">Coup parti !</span>
        )}
      </div>
    </div>
  );
}

type DuelResultEvent = Extract<EventBody, { type: 'duelResult' }>;
type DuelTimesEvent = Extract<EventBody, { type: 'duelTimes' }>;

/** Un duel où le joueur a dégainé, tel que son journal le raconte. */
export interface DuelReport {
  /** Identifiant de l'entrée `duelResult` dans le journal. */
  id: number;
  result: DuelResultEvent;
  /** Les deux temps (connus des seuls duellistes). */
  times: DuelTimesEvent | null;
  /** Ce qui en découle (élimination, défausse, prime), déjà rédigé. */
  details: string[];
}

export interface DuelOutcomeProps {
  me: Seat;
  names: readonly string[];
  report: DuelReport;
  duelMode: DuelMode;
  onClose: () => void;
}

/** Le résultat du Dégainé, montré aux deux duellistes ; une tape le ferme. */
export function DuelOutcome({ me, names, report, duelMode, onClose }: DuelOutcomeProps) {
  // La tape qui a fait feu se termine par un « click » qui tombe sur cet écran tout neuf : on
  // ne ferme que sur une tape commencée ici (ou un clic au clavier, sans pointeur).
  const pressed = useRef(false);
  const close = (event: MouseEvent<HTMLDivElement>) => {
    if (pressed.current || event.detail === 0) onClose();
  };
  const { attacker, defender, loser } = report.result;
  const opponent = attacker === me ? defender : attacker;
  const nameOf = (seat: Seat) => (seat === me ? 'Toi' : (names[seat] ?? '?'));
  const timeOf = (seat: Seat): number | null => report.times?.times[seat === attacker ? 0 : 1] ?? null;
  const timeText = (seat: Seat) => {
    const time = timeOf(seat);
    const timedOut = report.times?.timedOut[seat === attacker ? 0 : 1] ?? false;
    return time === null ? 'faux départ' : `${ms(time)}${timedOut ? ' (médiane)' : ''}`;
  };
  const verdict = loser === me ? 'lost' : loser === opponent ? 'won' : 'draw';
  const title = { won: 'Tu gagnes le duel !', lost: 'Tu perds le duel…', draw: 'Duel sans perdant.' }[verdict];
  const mine = timeOf(me);
  const theirs = timeOf(opponent);
  let note: string | null = null;
  if (mine === null && theirs === null) note = 'Double faux départ : personne ne perd.';
  else if (mine !== null && theirs !== null) {
    if (duelMode === 'median') note = 'Chacun est comparé à sa propre médiane, bonus compris.';
    else if (verdict === 'draw') note = 'Égalité parfaite : personne ne perd.';
    else if ((verdict === 'won' && mine > theirs) || (verdict === 'lost' && mine < theirs)) {
      note = 'Le plus rapide ne gagne pas toujours : la carte gardée et l’annonce comptent.';
    }
  }
  return (
    <div
      className="overlay quickdraw quickdraw--outcome"
      role="dialog"
      aria-label="Résultat du duel"
      onPointerDown={() => {
        pressed.current = true;
      }}
      onClick={close}
    >
      <div className="quickdraw__intro">
        <p className="quickdraw__emoji" aria-hidden="true">
          {{ won: '🏆', lost: '💀', draw: '🤝' }[verdict]}
        </p>
        <h2>{frenchSpaces(title)}</h2>
        {report.times !== null && (
          <ul className="quickdraw__times" aria-label="Temps du duel">
            {[me, opponent].map((seat) => (
              <li key={seat} className={seat === loser ? 'is-loser' : undefined}>
                <span>{nameOf(seat)}</span> <strong>{timeText(seat)}</strong>
              </li>
            ))}
          </ul>
        )}
        {note !== null && <p className="quickdraw__note">{frenchSpaces(note)}</p>}
        {report.details.map((detail, i) => (
          <p key={i}>{frenchSpaces(detail)}</p>
        ))}
        <button type="button" className="button button--primary button--big">
          Continuer
        </button>
      </div>
    </div>
  );
}
