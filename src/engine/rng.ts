/**
 * Générateur pseudo-aléatoire à graine (sfc32, état de 4 entiers 32 bits).
 * L'état est un simple tableau stocké dans la partie : il reste sérialisable en JSON
 * et rend le moteur déterministe. Les fonctions font avancer l'état en place.
 */
export type RngState = [number, number, number, number];

/** Hachage cyrb128 : transforme une graine texte en 4 entiers 32 bits. */
function cyrb128(text: string): RngState {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let i = 0; i < text.length; i++) {
    const k = text.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4;
  h2 ^= h1;
  h3 ^= h1;
  h4 ^= h1;
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
}

export function seedRng(seed: string | number): RngState {
  const state = cyrb128(String(seed));
  for (let i = 0; i < 12; i++) nextUint32(state);
  return state;
}

export function nextUint32(state: RngState): number {
  let a = state[0] | 0;
  let b = state[1] | 0;
  let c = state[2] | 0;
  let d = state[3] | 0;
  const t = (((a + b) | 0) + d) | 0;
  d = (d + 1) | 0;
  a = b ^ (b >>> 9);
  b = (c + (c << 3)) | 0;
  c = (c << 21) | (c >>> 11);
  c = (c + t) | 0;
  state[0] = a >>> 0;
  state[1] = b >>> 0;
  state[2] = c >>> 0;
  state[3] = d >>> 0;
  return t >>> 0;
}

/** Réel uniforme dans [0, 1). */
export function nextFloat(state: RngState): number {
  return nextUint32(state) / 4294967296;
}

/** Entier uniforme dans [0, n). */
export function nextInt(state: RngState, n: number): number {
  if (!Number.isInteger(n) || n < 1) throw new RangeError(`Borne invalide : ${n}`);
  return Math.floor(nextFloat(state) * n);
}

/** Mélange de Fisher-Yates, en place. */
export function shuffleInPlace<T>(state: RngState, items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = nextInt(state, i + 1);
    const tmp = items[i] as T;
    items[i] = items[j] as T;
    items[j] = tmp;
  }
  return items;
}

export function pickOne<T>(state: RngState, items: readonly T[]): T {
  if (items.length === 0) throw new RangeError('Tirage dans une liste vide');
  return items[nextInt(state, items.length)] as T;
}

/** k éléments distincts tirés au hasard (Fisher-Yates partiel). */
export function sampleDistinct<T>(state: RngState, items: readonly T[], k: number): T[] {
  if (k < 0 || k > items.length) throw new RangeError(`Échantillon impossible : ${k} parmi ${items.length}`);
  const copy = items.slice();
  for (let i = 0; i < k; i++) {
    const j = i + nextInt(state, copy.length - i);
    const tmp = copy[i] as T;
    copy[i] = copy[j] as T;
    copy[j] = tmp;
  }
  return copy.slice(0, k);
}

/** Loi normale (Box-Muller). */
export function nextNormal(state: RngState, mean: number, sd: number): number {
  const u1 = 1 - nextFloat(state);
  const u2 = nextFloat(state);
  return mean + sd * Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}
