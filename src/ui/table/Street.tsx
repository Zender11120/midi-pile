import type { Ref } from 'react';
import type { TableSetup } from '../../config/players.ts';
import { range } from '../../engine/util.ts';
import { cellNumber } from '../text/format.ts';
import type { CellPurpose } from './interaction.ts';

/** Marque posée sur une planque choisie, selon l'usage. */
export const MARKS: Readonly<Record<CellPurpose, string>> = {
  hide: '🤠',
  shoot: '🎯',
  dynamite: '🧨',
  serve: '🥃',
  inspect: '🔍',
};

/** Planques à faire clignoter après un coup (explosion, tir, tournée, inspection). */
export interface Flash {
  key: number;
  cells: number[];
  kind: 'boom' | 'shoot' | 'serve' | 'inspect';
}

export interface StreetProps {
  table: TableSetup;
  hideout: number | null;
  myDynamite: number[] | null;
  /** Choix en cours : les planques deviennent des boutons. */
  picking: { purpose: CellPurpose; cells: number[]; count: number } | null;
  onPick?: (cell: number) => void;
  flash: Flash | null;
  /** Consigne affichée dans la rue pendant un choix (La Planque). */
  caption?: string;
}

/** La rue : 2 colonnes de planques de part et d'autre de la chaussée. */
export function Street({ table, hideout, myDynamite, picking, onPick, flash, caption, streetRef }: StreetProps & { streetRef?: Ref<HTMLDivElement> }) {
  const rows = range(table.rows);
  const cell = (index: number) => {
    const chosen = picking?.cells.includes(index) ?? false;
    const mine = hideout === index;
    const trapped = myDynamite?.includes(index) ?? false;
    const flashing = flash !== null && flash.cells.includes(index);
    const classes = ['cell'];
    if (chosen) classes.push('is-chosen');
    if (mine) classes.push('is-mine');
    if (flashing) classes.push(`flash-${flash.kind}`);
    const label = `Planque ${cellNumber(index)}${mine ? ' (ta planque)' : ''}${trapped ? ' (ta dynamite)' : ''}`;
    return (
      <button
        key={flashing ? `${index}-${flash.key}` : index}
        type="button"
        className={classes.join(' ')}
        aria-label={label}
        aria-pressed={picking === null ? undefined : chosen}
        disabled={picking === null || onPick === undefined}
        onClick={() => onPick?.(index)}
      >
        <span className="cell__roof" aria-hidden="true" />
        <span className="cell__number">{cellNumber(index)}</span>
        <span className="cell__marks" aria-hidden="true">
          {mine && <span className="mark mark--me">🤠</span>}
          {trapped && <span className="mark">🧨</span>}
          {chosen && picking !== null && <span className="mark mark--chosen">{MARKS[picking.purpose]}</span>}
        </span>
      </button>
    );
  };
  return (
    <div ref={streetRef} className={`street${picking === null ? '' : ' is-picking'}`} aria-label="La rue">
      {picking !== null && caption !== undefined && (
        <p className="street__caption" aria-live="polite">
          {caption}
        </p>
      )}
      {rows.map((r) => (
        <div className="street__row" key={r}>
          {cell(r * table.columns)}
          <span className="street__road" aria-hidden="true" />
          {cell(r * table.columns + 1)}
        </div>
      ))}
    </div>
  );
}
