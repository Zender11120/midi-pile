/**
 * Le Dégainé : après « Prêt », le signal tombe au bout de 1 à 4 s ; on tape dès qu'il s'affiche.
 * Taper avant le signal est un faux départ. Le temps est mesuré entre l'image qui affiche le
 * signal (requestAnimationFrame) et l'instant du `pointerdown` (horodatage de l'événement).
 */
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { RULES } from '../config/players.ts';
import type { Card } from '../engine/cards.ts';
import type { Reaction } from '../engine/types.ts';
import { theCardValued } from '../ui/text/cards.ts';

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
          <h2>Dégainé contre {opponent} !</h2>
          {guess !== null && <p>Ton annonce : {theCardValued(guess)}.</p>}
          <p>Touche « Prêt », puis tape l’écran dès que « PAN ! » s’affiche. Trop tôt, et tu perds le duel.</p>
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
            <span className="quickdraw__fire">PAN !</span>
          </>
        ) : (
          <span className="quickdraw__done">Coup parti !</span>
        )}
      </div>
    </div>
  );
}
