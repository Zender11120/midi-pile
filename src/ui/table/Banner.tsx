import type { ClientSnapshot, LogEntry } from '../../client/types.ts';
import type { EventType, Seat } from '../../engine/types.ts';
import { frenchSpaces } from '../text/format.ts';
import { describeEvent, type JournalLine } from '../text/journal.ts';
import { statusText } from '../text/prompts.ts';

/** Événements trop courants pour le bandeau (ils restent dans le journal). */
const QUIET: ReadonlySet<EventType> = new Set<EventType>(['turnStarted', 'hidden', 'reacted', 'placed']);

export interface RecentLine extends JournalLine {
  id: number;
  batch: number;
}

/** Les dernières lignes marquantes du journal, de la plus ancienne à la plus récente. */
export function recentLines(log: readonly LogEntry[], me: Seat, names: readonly string[], max: number): RecentLine[] {
  const out: RecentLine[] = [];
  for (let i = log.length - 1; i >= 0 && out.length < max; i--) {
    const entry = log[i];
    if (entry === undefined || QUIET.has(entry.event.type)) continue;
    const line = describeEvent(entry.event, me, names);
    if (line !== null) out.push({ ...line, id: entry.id, batch: entry.batch });
  }
  return out.reverse();
}

export function Banner({ snap, names, onSkip }: { snap: ClientSnapshot; names: readonly string[]; onSkip: () => void }) {
  const lines = recentLines(snap.log, snap.view.seat, names, 2);
  const lastBatch = lines.at(-1)?.batch;
  return (
    <section className="banner" aria-live="polite">
      <div className="banner__status">
        <span>{frenchSpaces(statusText(snap.view, names))}</span>
        {snap.pending && (
          <button type="button" className="link-button" onClick={onSkip}>
            Passer ⏩
          </button>
        )}
      </div>
      <ol className="banner__lines">
        {lines.map((line) => (
          <li key={line.id} className={`line line--${line.tone}${line.batch === lastBatch ? ' is-new' : ''}`}>
            {frenchSpaces(line.text)}
          </li>
        ))}
      </ol>
    </section>
  );
}
