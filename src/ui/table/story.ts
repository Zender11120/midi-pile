/**
 * Ce que la table raconte en grand : la dernière carte jouée, ou la dernière dynamite qui a
 * explosé, avec ce qui en a découlé jusqu'au coup suivant. Logique pure, tirée du journal du
 * joueur : elle ne contient que ce qu'il a le droit de voir.
 */
import type { LogEntry } from '../../client/types.ts';
import { CARD, type Card } from '../../engine/cards.ts';
import type { EventType, Seat } from '../../engine/types.ts';
import { describeEvent, type Tone } from '../text/journal.ts';

export interface StoryLine {
  id: number;
  text: string;
  tone: Tone;
}

/**
 * Où en est l'histoire : `open` tant que le tour n'est pas passé ; `turn` quand le joueur suivant a
 * commencé son tour ; `round` quand la manche (ou la partie) s'est terminée sur ce coup.
 */
export type StoryEnd = 'open' | 'turn' | 'round';

export interface Story {
  /** Entrée du journal qui ouvre l'histoire : elle l'identifie. */
  id: number;
  /** `card` : une carte jouée ; `boom` : une dynamite qui explose au début d'un tour. */
  kind: 'card' | 'boom';
  /** Joueur qui a joué la carte, ou qui avait posé la dynamite. */
  seat: Seat;
  card: Card;
  /** La phrase du coup, puis ses suites les plus récentes. */
  lines: StoryLine[];
  end: StoryEnd;
}

/** Lignes racontées sous la carte, au plus (le journal garde tout). */
export const STORY_MAX_LINES = 4;

/** Ce qui clôt une histoire : un autre coup, un nouveau tour, la fin de la manche. */
const ROUND_OVER: ReadonlySet<EventType> = new Set<EventType>(['roundStarted', 'roundEnded', 'gameEnded']);

const BOUNDARY: ReadonlySet<EventType> = new Set<EventType>([
  'played',
  'dynamiteExploded',
  'turnStarted',
  'roundStarted',
  'roundEnded',
  'gameEnded',
]);

/**
 * Ce qui ne se raconte pas sur la table : la routine du tour (gardée dans le journal), et la
 * repioche d'un autre joueur, qui suit toujours une défausse déjà racontée.
 */
const UNTOLD: ReadonlySet<EventType> = new Set<EventType>([
  'dealt',
  'placed',
  'drew',
  'drewCard',
  'protectionEnded',
  'redrew',
  'reacted',
  'hidden',
  'hideoutChosen',
]);

/** Repère de la dernière ligne racontée : une suite nouvelle fait revenir l'histoire sur la table. */
export function storyMark(story: Story): number {
  return story.lines.at(-1)?.id ?? story.id;
}

/** La dernière histoire du journal, ou null s'il ne s'est encore rien passé. */
export function latestStory(log: readonly LogEntry[], me: Seat, names: readonly string[]): Story | null {
  for (let i = log.length - 1; i >= 0; i--) {
    const entry = log[i];
    if (entry === undefined) continue;
    const e = entry.event;
    if (e.type !== 'played' && e.type !== 'dynamiteExploded') continue;
    const follow: StoryLine[] = [];
    let end: StoryEnd = 'open';
    for (let j = i + 1; j < log.length; j++) {
      const next = log[j];
      if (next === undefined) break;
      if (BOUNDARY.has(next.event.type)) {
        end = ROUND_OVER.has(next.event.type) ? 'round' : 'turn';
        break;
      }
      if (UNTOLD.has(next.event.type)) continue;
      const line = describeEvent(next.event, me, names);
      if (line !== null) follow.push({ id: next.id, ...line });
    }
    const head = describeEvent(e, me, names);
    const kept = follow.slice(-(STORY_MAX_LINES - 1));
    const lines = head === null ? kept : [{ id: entry.id, ...head }, ...kept];
    return e.type === 'played'
      ? { id: entry.id, kind: 'card', seat: e.seat, card: e.card, lines, end }
      : { id: entry.id, kind: 'boom', seat: e.owner, card: CARD.dynamiter, lines, end };
  }
  return null;
}
