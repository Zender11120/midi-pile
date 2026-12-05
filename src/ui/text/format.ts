/** Petits outils de mise en forme du français. */

/** « A », « A et B », « A, B et C ». */
export function joinFr(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} et ${items[items.length - 1]}`;
}

/** « la carte de Doc », « la carte de Doc et celle de Mustang » : une carte chacun. */
export function cardsOfText(names: readonly string[]): string {
  return joinFr(names.map((n, i) => `${i === 0 ? 'la carte' : 'celle'} de ${n}`));
}

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** « 0 pépite », « 1 pépite », « 3 pépites ». */
export function nuggets(n: number): string {
  return `${n} pépite${Math.abs(n) >= 2 ? 's' : ''}`;
}

/** Numéro affiché d'une planque (1 à N). */
export function cellNumber(cell: number): number {
  return cell + 1;
}

/** « la planque 3 », « les planques 1, 3 et 4 ». */
export function cellsText(cells: readonly number[]): string {
  const sorted = [...cells].sort((a, b) => a - b).map((c) => String(cellNumber(c)));
  return sorted.length === 1 ? `la planque ${sorted[0]}` : `les planques ${joinFr(sorted)}`;
}

/** Temps de réaction affiché (« 287 ms »). */
export function ms(value: number): string {
  return `${Math.round(value)} ms`;
}

/**
 * Espaces insécables du français : avant « ! ? ; : » et à l'intérieur des guillemets, pour qu'aucun
 * signe ne se retrouve seul en début de ligne (« bonne / ! »). À appliquer aux textes affichés.
 */
export function frenchSpaces(text: string): string {
  return text.replace(/ ([!?;:»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
}
