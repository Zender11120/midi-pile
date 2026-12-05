/**
 * La carte jouée, posée en grand au milieu de la rue : elle arrive de la place du joueur et reste
 * sur la table, avec le coup et ses suites, jusqu'à ce que le tour passe ; elle repart alors dans
 * la défausse du joueur. Une tape la range aussitôt. Une suite qui arrive après son départ la fait
 * revenir (résultat d'un tir, d'un duel…). Quand le joueur doit toucher la rue, elle s'écarte :
 * sans attendre pour viser des planques, après le temps de lire pour se cacher.
 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { TABLE_STORY } from '../../config/ui.ts';
import type { Seat } from '../../engine/types.ts';
import { CardFace } from '../components/CardView.tsx';
import { frenchSpaces } from '../text/format.ts';
import { storyMark, type Story } from './story.ts';

/**
 * Combien de temps la carte reste posée : `turn` jusqu'à ce que la table la range (le tour passe),
 * `read` le temps de lire, `none` elle se range dès son arrivée.
 */
export type StoryHold = 'turn' | 'read' | 'none';

export interface TableStoryProps {
  story: Story;
  hold: StoryHold;
  /** Le joueur doit viser des planques : la carte s'efface et laisse passer les tapes. */
  dock: boolean;
  /** Élément de la place d'un joueur, d'où part et où revient la carte. */
  seatElement: (seat: Seat) => HTMLElement | null;
  /** La carte est rangée ; `mark` : repère de la dernière ligne qu'elle a racontée. */
  onDone: (mark: number) => void;
}

function reducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Transformation qui amène la carte sur la place du joueur, mesurée sur l'emplacement de la carte
 * (qui, lui, ne bouge jamais). Null quand on ne peut ni mesurer ni animer : la carte apparaît et
 * disparaît alors sans mouvement.
 */
function seatTransform(slot: HTMLElement, card: HTMLElement, seat: HTMLElement | null): string | null {
  if (seat === null || typeof card.animate !== 'function' || reducedMotion()) return null;
  const from = slot.getBoundingClientRect();
  const to = seat.getBoundingClientRect();
  if (from.width === 0 || from.height === 0 || to.width === 0 || to.height === 0) return null;
  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const scale = Math.max(0.15, Math.min(0.5, to.height / from.height));
  return `translate(${Math.round(dx)}px, ${Math.round(dy)}px) scale(${scale.toFixed(2)})`;
}

export function TableStory({ story, hold, dock, seatElement, onDone }: TableStoryProps) {
  const mark = storyMark(story);
  const [leaving, setLeaving] = useState(false);
  // Repère retenu quand la carte part : une suite plus récente la fera revenir.
  const leftAt = useRef(mark);
  const slot = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  // Les minuteries lisent toujours les derniers rappels, sans repartir à chaque rendu de la table.
  const latest = useRef({ onDone, seatElement, seat: story.seat, mark });
  useEffect(() => {
    latest.current = { onDone, seatElement, seat: story.seat, mark };
  });

  const leave = () => {
    leftAt.current = latest.current.mark;
    setLeaving(true);
  };

  const towardSeat = (): string | null => {
    const s = slot.current;
    const c = card.current;
    return s === null || c === null ? null : seatTransform(s, c, latest.current.seatElement(latest.current.seat));
  };

  // Arrivée : de la place du joueur au milieu de la rue (une fois : la table change de clé à chaque coup).
  useLayoutEffect(() => {
    const from = towardSeat();
    if (from === null) return undefined;
    const animation = card.current?.animate(
      [
        { transform: from, opacity: 0.3 },
        { transform: 'none', opacity: 1 },
      ],
      { duration: TABLE_STORY.enterMs, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' },
    );
    return () => animation?.cancel();
  }, []);

  // La carte reste tant que le tour n'est pas passé ; sinon, le temps de lire (relancé à chaque
  // nouvelle ligne), ou juste celui d'arriver.
  useEffect(() => {
    if (leaving || hold === 'turn') return undefined;
    const timer = setTimeout(leave, TABLE_STORY.enterMs + (hold === 'read' ? TABLE_STORY.holdMs : 0));
    return () => clearTimeout(timer);
  }, [leaving, hold, mark]);

  // Une suite arrive pendant le départ : la carte revient au milieu de la rue.
  useEffect(() => {
    if (leaving && mark > leftAt.current) setLeaving(false);
  }, [leaving, mark]);

  // Départ : la carte rejoint la défausse du joueur, puis la table la range.
  useEffect(() => {
    if (!leaving) return undefined;
    const to = towardSeat();
    const animation =
      to === null
        ? null
        : (card.current?.animate(
            [
              { transform: 'none', opacity: 1 },
              { transform: to, opacity: 0 },
            ],
            { duration: TABLE_STORY.exitMs, easing: 'ease-in', fill: 'forwards' },
          ) ?? null);
    const timer = setTimeout(() => latest.current.onDone(leftAt.current), to === null ? 0 : TABLE_STORY.exitMs);
    return () => {
      clearTimeout(timer);
      animation?.cancel();
    };
  }, [leaving]);

  const classes = ['story', `story--${story.kind}`];
  if (dock) classes.push('is-docking');
  if (leaving) classes.push('is-leaving');
  return (
    <div
      className={classes.join(' ')}
      role="status"
      aria-label="Sur la table"
      style={{ '--story-exit': `${TABLE_STORY.exitMs}ms` } as CSSProperties}
      onClick={leave}
    >
      <div className="story__slot" ref={slot}>
        <div className="story__card" ref={card}>
          <CardFace card={story.card} size="xl" />
          {story.kind === 'boom' && (
            <span className="story__boom" aria-hidden="true">
              💥
            </span>
          )}
        </div>
      </div>
      <ol className="story__lines">
        {story.lines.map((line) => (
          <li key={line.id} className={`line line--${line.tone}`}>
            {frenchSpaces(line.text)}
          </li>
        ))}
      </ol>
    </div>
  );
}
