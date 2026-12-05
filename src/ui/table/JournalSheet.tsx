import { useEffect, useRef } from 'react';
import type { LogEntry } from '../../client/types.ts';
import type { Seat } from '../../engine/types.ts';
import { frenchSpaces } from '../text/format.ts';
import { describeEvent } from '../text/journal.ts';

/** Journal complet de la partie (ce que le joueur a le droit de voir), le plus récent en bas. */
export function JournalSheet({
  log,
  me,
  names,
  onClose,
}: {
  log: readonly LogEntry[];
  me: Seat;
  names: readonly string[];
  onClose: () => void;
}) {
  const end = useRef<HTMLLIElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'end' });
  }, []);
  const lines = log.flatMap((entry) => {
    const line = describeEvent(entry.event, me, names);
    return line === null ? [] : [{ ...line, id: entry.id }];
  });
  return (
    <div className="overlay sheet-backdrop" onClick={onClose}>
      <section className="sheet sheet--tall" role="dialog" aria-label="Journal" onClick={(e) => e.stopPropagation()}>
        <header className="sheet__header">
          <h2>Journal</h2>
          <button type="button" className="link-button" onClick={onClose}>
            Fermer
          </button>
        </header>
        <ol className="journal">
          {lines.map((line) => (
            <li key={line.id} className={`line line--${line.tone}`}>
              {frenchSpaces(line.text)}
            </li>
          ))}
          <li ref={end} aria-hidden="true" />
        </ol>
      </section>
    </div>
  );
}
