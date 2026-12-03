/** Petits utilitaires sans dépendance, compatibles navigateur, Node et Deno. */

/** Lecture indexée sûre (avec `noUncheckedIndexedAccess`) : lève une erreur hors limites. */
export function at<T>(items: readonly T[], index: number): T {
  const value = items[index];
  if (value === undefined) throw new RangeError(`Indice ${index} hors limites`);
  return value;
}

/** Retire et renvoie le dernier élément ; lève une erreur si le tableau est vide. */
export function popLast<T>(items: T[]): T {
  const value = items.pop();
  if (value === undefined) throw new RangeError('Tableau vide');
  return value;
}

export function range(n: number): number[] {
  return Array.from({ length: n }, (_, i) => i);
}

export function isInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

/** Copie profonde d'une donnée JSON (objets simples, tableaux, primitives). */
export function cloneJson<T>(value: T): T {
  if (Array.isArray(value)) return value.map((item: unknown) => cloneJson(item)) as T;
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value)) {
      out[key] = cloneJson((value as Record<string, unknown>)[key]);
    }
    return out as T;
  }
  return value;
}

export function median(values: readonly number[]): number {
  if (values.length === 0) throw new RangeError('Médiane d’une liste vide');
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? at(sorted, mid) : (at(sorted, mid - 1) + at(sorted, mid)) / 2;
}
