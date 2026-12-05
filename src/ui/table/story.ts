/**
 * Ce que la table raconte en grand : la dernière carte jouée, ou la dernière dynamite qui a
 * explosé, avec ce qui en a découlé jusqu'au coup suivant. Logique pure, tirée du journal du
 * joueur : elle ne contient que ce qu'il a le droit de voir. La place est comptée : la phrase du
 * coup dit tout ce qui le décrit (cible, carte nommée), les suites gardent l'essentiel.
 */
import type { LogEntry } from '../../client/types.ts';
import { CARD, type Card } from '../../engine/cards.ts';
import type { EventType, GameEvent, Seat } from '../../engine/types.ts';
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

/**
 * Cartes dont la phrase du coup nomme la cible : jouées ivre, la cible tirée au hasard (et la carte
 * nommée ensuite par le Pistolero) complètent la phrase. Le Chasseur, lui, garde sa cible secrète.
 */
const NAMES_TARGET: ReadonlySet<Card> = new Set<Card>([CARD.outlaw, CARD.gunslinger, CARD.tracker, CARD.duelist, CARD.cheater]);

/**
 * Suites les moins utiles sur la table (le journal garde tout) : quand la place manque, elles
 * partent avant les plus anciennes.
 */
const SECONDARY: ReadonlySet<EventType> = new Set<EventType>([
  'duelGuess',
  'duelTimes',
  'shotsGranted',
  'shotsFired',
  'served',
  'inspected',
  'dynamitePlanted',
  'dynamiteRemoved',
]);

/** Repère de la dernière ligne racontée : une suite nouvelle fait revenir l'histoire sur la table. */
export function storyMark(story: Story): number {
  return story.lines.at(-1)?.id ?? story.id;
}

/**
 * Le coup joué ivre, complété par sa cible tirée au hasard et la carte nommée ensuite, comme s'il
 * avait été joué d'un coup : « Doc, ivre, joue le Pistolero sur toi et nomme le Barman. »
 * Renvoie aussi les entrées ainsi racontées (elles ne font plus de ligne à part).
 */
function completePlay(entry: LogEntry, after: readonly LogEntry[]): { event: GameEvent; merged: number[] } {
  const e = entry.event;
  if (e.type !== 'played' || e.drunk !== true || !NAMES_TARGET.has(e.card)) return { event: e, merged: [] };
  const aim = after.find((x) => x.event.type === 'drunkAim' && x.event.seat === e.seat);
  if (aim?.event.type !== 'drunkAim') return { event: e, merged: [] };
  const targets = aim.event.targets;
  let event: GameEvent = e.card === CARD.tracker ? { ...e, targets } : { ...e, target: targets[0] };
  const merged = [aim.id];
  const named = after.find((x) => x.event.type === 'guessNamed' && x.event.seat === e.seat);
  if (named?.event.type === 'guessNamed') {
    event = { ...event, guess: named.event.guess };
    merged.push(named.id);
  }
  return { event, merged };
}

/** La dernière histoire du journal, ou null s'il ne s'est encore rien passé. */
export function latestStory(log: readonly LogEntry[], me: Seat, names: readonly string[]): Story | null {
  for (let i = log.length - 1; i >= 0; i--) {
    const entry = log[i];
    if (entry === undefined) continue;
    const e = entry.event;
    if (e.type !== 'played' && e.type !== 'dynamiteExploded') continue;
    // Ce qui suit le coup, jusqu'au coup suivant, au tour suivant ou à la fin de la manche.
    const after: LogEntry[] = [];
    let end: StoryEnd = 'open';
    for (let j = i + 1; j < log.length; j++) {
      const next = log[j];
      if (next === undefined) break;
      if (BOUNDARY.has(next.event.type)) {
        end = ROUND_OVER.has(next.event.type) ? 'round' : 'turn';
        break;
      }
      after.push(next);
    }
    const { event, merged } = completePlay(entry, after);
    const follow: (StoryLine & { type: EventType })[] = [];
    for (const next of after) {
      if (UNTOLD.has(next.event.type) || merged.includes(next.id)) continue;
      // Sous le coup qui l'a causée, une défausse forcée n'a pas à répéter sa cause.
      const line = describeEvent(next.event, me, names, true);
      if (line !== null) follow.push({ id: next.id, ...line, type: next.event.type });
    }
    // Trop de suites : les moins utiles partent d'abord, puis les plus anciennes.
    while (follow.length > STORY_MAX_LINES - 1) {
      const secondary = follow.findIndex((line) => SECONDARY.has(line.type));
      follow.splice(Math.max(0, secondary), 1);
    }
    const kept = follow.map(({ id, text, tone }) => ({ id, text, tone }));
    const head = describeEvent(event, me, names);
    // La phrase du coup porte le repère de la dernière entrée qu'elle raconte.
    const lines = head === null ? kept : [{ id: Math.max(entry.id, ...merged), ...head }, ...kept];
    return e.type === 'played'
      ? { id: entry.id, kind: 'card', seat: e.seat, card: e.card, lines, end }
      : { id: entry.id, kind: 'boom', seat: e.owner, card: CARD.dynamiter, lines, end };
  }
  return null;
}
