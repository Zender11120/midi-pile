/**
 * Décisions des bots. Chaque coup possible reçoit un score : la probabilité estimée de gagner la
 * manche après ce coup, plus la valeur des pépites gagnées ; le bot joue le meilleur, à un léger
 * bruit près. Le bot ne lit que sa vue et sa mémoire (jamais l'état complet).
 */
import { BOT_TUNING as T } from '../config/bots.ts';
import { RULES } from '../config/players.ts';
import { ALL_CARDS, CARD, type Card } from '../engine/cards.ts';
import { nextFloat, nextNormal, pickOne, sampleDistinct, shuffleInPlace } from '../engine/rng.ts';
import { isValidGuess, targetableSeats, trackerLookCount } from '../engine/targeting.ts';
import type { Action, PlayAction, PlayerView, Seat } from '../engine/types.ts';
import { at, range } from '../engine/util.ts';
import { beliefOf, normalCdf, pointMass, unseenCounts, type Distribution } from './beliefs.ts';
import type { BotMemory } from './memory.ts';

/** Cartes qui tirent profit d'une carte adverse découverte au tour suivant. */
const USES_INFO: readonly Card[] = [CARD.gunslinger, CARD.duelist, CARD.cheater];

interface Situation {
  readonly view: PlayerView;
  readonly mem: BotMemory;
  readonly me: Seat;
  /** Adversaires vivants. */
  readonly opponents: readonly Seat[];
  readonly alive: number;
  readonly counts: readonly number[];
  /** Carte probable de chaque joueur, indexée par place. */
  readonly beliefs: readonly Distribution[];
  /** Probabilité que la carte gardée soit ma dernière de la manche (Midi avant mon prochain tour). */
  readonly finalCard: number;
  /** 1 si j'aurai encore un tour avant Midi, sinon 0. */
  readonly nextTurn: number;
  /** Dynamites adverses en attente : elles exploseront avant mon prochain tour. */
  readonly enemyDynamites: number;
  /** Chance de gagner la manche selon la carte gardée, hors risques (indexée par valeur). */
  readonly winIfKept: readonly number[];
  /** Même chose pour une carte inconnue tirée au hasard. */
  readonly averageWin: number;
}

/** Hypothèse sur un adversaire : carte connue (distribution) ou éliminé (null). */
interface Override {
  readonly seat: Seat;
  readonly dist: Distribution | null;
}

interface Shield {
  /** Croque-mort : intouchable jusqu'à mon prochain tour. */
  readonly protected?: boolean;
  /** Je me cache dans une planque inspectée : aucune dynamite adverse ne la couvre. */
  readonly safeHide?: boolean;
  /** Adversaires qui connaîtront ma carte (par défaut : ceux de ma mémoire). */
  readonly knownBy?: readonly Seat[];
}

interface Option {
  readonly action: PlayAction;
  readonly score: number;
}

function weightedMean(counts: readonly number[], values: readonly number[], fallback: number): number {
  let total = 0;
  let sum = 0;
  counts.forEach((n, c) => {
    total += n;
    sum += n * (values[c] ?? 0);
  });
  return total > 0 ? sum / total : fallback;
}

function captureRisk(s: Situation, opponents: readonly Seat[]): number {
  let safe = 1;
  for (const h of s.mem.hunters) {
    if (opponents.includes(h.hunter)) safe *= 1 - 1 / Math.max(1, h.candidates);
  }
  return 1 - safe;
}

/** Chance de gagner à Midi en gardant la carte k (cartes adverses supposées figées). */
function midiChance(s: Situation, k: Card, override?: Override): number {
  const opponents = override?.dist === null ? s.opponents.filter((p) => p !== override.seat) : s.opponents;
  const belief = (p: Seat): Distribution =>
    override !== undefined && override.seat === p && override.dist !== null ? override.dist : at(s.beliefs, p);
  if (k === CARD.outlaw) return 1 - captureRisk(s, opponents);
  let noOutlaw = 1;
  let highest = 1;
  for (const p of opponents) {
    const b = belief(p);
    const outlaw = b[CARD.outlaw] ?? 0;
    noOutlaw *= 1 - outlaw;
    if (outlaw >= 1) continue;
    let beaten = 0;
    for (let c = 1; c < b.length; c++) {
      if (c < k) beaten += b[c] ?? 0;
      else if (c === k) beaten += (b[c] ?? 0) / 2; // égalité : départage par les défausses
    }
    highest *= beaten / (1 - outlaw);
  }
  // Capture : un de mes contrats vise le porteur du Hors-la-loi.
  let capture = 0;
  for (const c of s.view.myContracts) {
    if (!c.paid && opponents.includes(c.target)) capture += belief(c.target)[CARD.outlaw] ?? 0;
  }
  return Math.min(1, noOutlaw * highest + capture);
}

function winChance(s: Situation, k: Card, override?: Override): number {
  const alive = override?.dist === null ? s.alive - 1 : s.alive;
  return s.finalCard * midiChance(s, k, override) + (1 - s.finalCard) / alive;
}

/** Valeur de garder la carte k : chance de gagner, diminuée des risques d'ici mon prochain tour. */
function keepValue(s: Situation, k: Card, shield: Shield = {}, win: number = at(s.winIfKept, k)): number {
  if (shield.protected === true) return win;
  const knowers = shield.knownBy ?? (s.mem.exposed?.card === k ? s.mem.exposed.by : []);
  const share = T.attackRate / Math.max(1, s.opponents.length);
  let death = 0;
  for (const p of s.opponents) death += share * (knowers.includes(p) ? T.killChanceKnown : T.killChanceUnknown);
  const table = s.view.table;
  const dynamite = shield.safeHide === true ? 0 : Math.min(1, (s.enemyDynamites * table.dynamiteZone) / table.hideouts);
  let disrupt = 0;
  if (k === CARD.loot) death += dynamite + T.lootExtraRisk;
  else disrupt = dynamite;
  death = Math.min(0.95, death);
  return (1 - death) * ((1 - disrupt) * win + disrupt * s.averageWin);
}

/** Valeur de la situation si j'élimine la cible en gardant k. */
function afterKill(s: Situation, target: Seat, kept: Card): number {
  const bounty = s.view.myContracts.some((c) => c.target === target && !c.paid) ? T.nuggetValue : 0;
  if (s.alive <= 2) return 1 + bounty;
  return keepValue(s, kept, {}, winChance(s, kept, { seat: target, dist: null })) + bounty;
}

function situation(view: PlayerView, mem: BotMemory): Situation {
  const me = view.seat;
  const opponents = view.players.filter((p) => p.alive && p.seat !== me).map((p) => p.seat);
  const alive = opponents.length + 1;
  const counts = unseenCounts(view, mem);
  const deck = view.round?.deckCount ?? 0;
  const nextTurn = deck >= alive ? 1 : 0;
  const base = {
    view,
    mem,
    me,
    opponents,
    alive,
    counts,
    beliefs: view.players.map((p) => beliefOf(mem, counts, p.seat)),
    finalCard: nextTurn === 0 ? 1 : Math.min(1, alive / (deck + 1)),
    nextTurn,
    enemyDynamites: view.players.filter((p) => p.seat !== me && p.alive && p.pendingDynamite).length,
    winIfKept: [] as number[],
    averageWin: 1 / alive,
  };
  const winIfKept = ALL_CARDS.map((k) => winChance(base, k));
  return { ...base, winIfKept, averageWin: weightedMean(counts, winIfKept, 1 / alive) };
}

function shuffled<T>(s: Situation, items: readonly T[]): T[] {
  return shuffleInPlace(s.mem.rng, [...items]);
}

// ---------------------------------------------------------------------------
// Évaluation des effets
// ---------------------------------------------------------------------------

function hitChance(s: Situation, target: Seat, shots: number): number {
  const cells = s.mem.possibleCells[target] ?? [];
  return Math.min(1, shots / (cells.length > 0 ? cells.length : s.view.table.hideouts));
}

function bestGunslingerGuess(s: Situation, target: Seat): { guess: Card; kill: number } {
  const b = at(s.beliefs, target);
  let best = { guess: CARD.outlaw as Card, kill: -1 };
  for (const guess of shuffled(s, ALL_CARDS)) {
    if (!isValidGuess(CARD.gunslinger, guess)) continue;
    const shots = s.view.table.shotsRightGuess + (guess === CARD.loot ? RULES.heavyLootExtraShots : 0);
    const kill = (b[guess] ?? 0) * hitChance(s, target, shots);
    if (kill > best.kill) best = { guess, kill };
  }
  return best;
}

/** Écart moyen entre mon temps et celui de l'adversaire, et son écart-type. */
function duelSpread(s: Situation, opponent: Seat): { shift: number; sd: number } {
  const duel = RULES.duel;
  const bot = at(s.view.players, opponent).bot;
  const sd = Math.hypot(duel.botReactionSdMs, bot ? duel.botReactionSdMs : T.humanReactionSdMs);
  // Comparaison à la médiane : chacun est ramené à son temps habituel.
  if (s.view.options.duelMode === 'median') return { shift: 0, sd };
  return { shift: duel.botReactionMeanMs - (bot ? duel.botReactionMeanMs : T.humanReactionMeanMs), sd };
}

function duelScore(s: Situation, target: Seat, guess: Card, kept: Card, plain: number, killed: number, averageKeep: number): number {
  const duel = RULES.duel;
  const { shift, sd } = duelSpread(s, target);
  const eliminated = s.view.table.duelLoser === 'eliminated';
  // Blessé : je défausse ma carte et j'en pioche une autre ; le Magot défaussé m'élimine.
  const ifLose = eliminated || kept === CARD.loot ? 0 : averageKeep;
  let score = 0;
  at(s.beliefs, target).forEach((p, c) => {
    if (p === 0) return;
    const margin = duel.msPerCardValue * (kept - c) + (c === guess ? duel.rightGuessBonusMs : 0) - shift;
    const win = normalCdf(margin / sd);
    const ifWin = eliminated || c === CARD.loot ? killed : plain + T.disruptValue;
    score += p * (win * ifWin + (1 - win) * ifLose);
  });
  return score;
}

function bestDuel(s: Situation, target: Seat, kept: Card): { guess: Card; score: number } {
  const plain = keepValue(s, kept);
  const killed = afterKill(s, target, kept);
  const keepValues = ALL_CARDS.map((c) => keepValue(s, c, { knownBy: [] }));
  const averageKeep = weightedMean(s.counts, keepValues, plain);
  let best = { guess: CARD.outlaw as Card, score: -Infinity };
  for (const guess of shuffled(s, ALL_CARDS)) {
    const score = duelScore(s, target, guess, kept, plain, killed, averageKeep);
    if (score > best.score) best = { guess, score };
  }
  return best;
}

function stealValue(s: Situation, target: Seat): number {
  const victim = at(s.view.players, target).nuggets;
  if (victim <= 0) return 0;
  const richest = Math.max(...s.opponents.map((p) => at(s.view.players, p).nuggets));
  const amount = Math.min(RULES.outlawSteal, victim);
  return amount * T.nuggetValue * (1 + (victim === richest ? T.leaderStealBonus : 0));
}

function contractValue(s: Situation, target: Seat): number {
  const outlaw = at(s.beliefs, target)[CARD.outlaw] ?? 0;
  return outlaw * s.finalCard * T.captureValue + T.bountyChance * T.nuggetValue;
}

/** Tricheur : je reçois la carte de la cible, qui reçoit la mienne (et chacun connaît l'autre). */
function cheaterScore(s: Situation, target: Seat, kept: Card): number {
  const given = pointMass(kept);
  let score = 0;
  at(s.beliefs, target).forEach((p, c) => {
    if (p === 0) return;
    const card = c as Card;
    const win = winChance(s, card, { seat: target, dist: given });
    score += p * keepValue(s, card, { knownBy: [target] }, win);
  });
  return score;
}

function dynamiteGain(s: Situation, kept: Card, plain: number): number {
  if (s.nextTurn === 0) return 0; // Midi tombera avant l'explosion
  const table = s.view.table;
  const hit = (table.dynamiteZone / table.hideouts) * T.unprotectedShare;
  let gain = 0;
  for (const p of s.opponents) {
    const loot = at(s.beliefs, p)[CARD.loot] ?? 0;
    gain += hit * (loot * (afterKill(s, p, kept) - plain) + (1 - loot) * T.disruptValue);
  }
  return gain;
}

/** Barman : sert les planques où les adversaires non protégés ont le plus de chances d'être. */
function barmanCells(s: Situation): { cells: number[]; expected: number } {
  const n = s.view.table.hideouts;
  const weight = range(n).map(() => 0);
  for (const p of s.opponents) {
    if (at(s.view.players, p).protected) continue;
    const known = s.mem.possibleCells[p] ?? [];
    const cells = known.length > 0 ? known : range(n);
    for (const c of cells) weight[c] = (weight[c] ?? 0) + 1 / cells.length;
  }
  const order = shuffled(s, range(n)).sort((a, b) => (weight[b] ?? 0) - (weight[a] ?? 0));
  const cells = order.slice(0, s.view.table.barmanServes);
  return { cells, expected: cells.reduce((sum, c) => sum + (weight[c] ?? 0), 0) };
}

// ---------------------------------------------------------------------------
// Choix du coup
// ---------------------------------------------------------------------------

function trackerLook(s: Situation, base: PlayAction, kept: Card, plain: number, candidates: Seat[], drunk: boolean): Option {
  const action: PlayAction = { ...base, mode: 'look' };
  if (candidates.length === 0) return { action, score: plain };
  const count = trackerLookCount(candidates.length);
  const weight = s.nextTurn * T.infoValue * (USES_INFO.includes(kept) ? 2 : 1);
  const info = (t: Seat) => 1 - Math.max(...at(s.beliefs, t));
  if (drunk) {
    const mean = candidates.reduce((sum, t) => sum + info(t), 0) / candidates.length;
    return { action, score: plain + weight * mean * count };
  }
  const chosen = shuffled(s, candidates)
    .sort((a, b) => info(b) - info(a))
    .slice(0, count);
  return {
    action: { ...action, targets: chosen },
    score: plain + weight * chosen.reduce((sum, t) => sum + info(t), 0),
  };
}

/** Score d'une carte ciblée contre une cible donnée (et l'annonce choisie s'il en faut une). */
function targetedScore(s: Situation, card: Card, kept: Card, plain: number, target: Seat): { score: number; guess?: Card } {
  switch (card) {
    case CARD.outlaw:
      return { score: plain + stealValue(s, target) };
    case CARD.gunslinger: {
      const { guess, kill } = bestGunslingerGuess(s, target);
      return { score: kill * afterKill(s, target, kept) + (1 - kill) * plain, guess };
    }
    case CARD.bountyHunter:
      return { score: plain + contractValue(s, target) };
    case CARD.duelist:
      return bestDuel(s, target, kept);
    case CARD.cheater:
      return { score: cheaterScore(s, target, kept) };
    default:
      return { score: plain };
  }
}

function cardOptions(s: Situation, card: Card, kept: Card): Option[] {
  const base: PlayAction = { type: 'play', seat: s.me, card };
  const table = s.view.table;
  const plain = keepValue(s, kept);
  const candidates = targetableSeats(s.view.players, s.me);
  const drunk = at(s.view.players, s.me).drunk;
  switch (card) {
    case CARD.loot:
      return [{ action: base, score: -1 }]; // jouer le Magot élimine : jamais volontairement
    case CARD.undertaker:
      return [{ action: base, score: keepValue(s, kept, { protected: true }) }];
    case CARD.dynamiter:
      return [
        {
          action: { ...base, cells: sampleDistinct(s.mem.rng, range(table.hideouts), table.dynamiteZone) },
          score: plain + dynamiteGain(s, kept, plain),
        },
      ];
    case CARD.barman: {
      const { cells, expected } = barmanCells(s);
      return [{ action: { ...base, cells }, score: plain + expected * T.drunkValue }];
    }
    case CARD.tracker:
      return [
        {
          action: { ...base, mode: 'inspect', cells: sampleDistinct(s.mem.rng, range(table.hideouts), table.trackerInspects) },
          score: keepValue(s, kept, { safeHide: true }),
        },
        trackerLook(s, base, kept, plain, candidates, drunk),
      ];
    default: {
      if (candidates.length === 0) return [{ action: base, score: plain }]; // jouée sans effet
      const scored = candidates.map((target) => ({ target, ...targetedScore(s, card, kept, plain, target) }));
      if (drunk) {
        // Ivre : la cible sera tirée au hasard (l'annonce viendra ensuite).
        return [{ action: base, score: scored.reduce((sum, x) => sum + x.score, 0) / scored.length }];
      }
      return scored.map(({ target, score, guess }) => ({
        action: guess === undefined ? { ...base, target } : { ...base, target, guess },
        score,
      }));
    }
  }
}

function choosePlay(s: Situation): PlayAction {
  const hand = s.view.hand;
  const options: Option[] = [];
  hand.forEach((card, i) => {
    if (hand.indexOf(card) !== i) return; // deux cartes identiques : un seul choix
    options.push(...cardOptions(s, card, hand[1 - i] ?? card));
  });
  let best: PlayAction | null = null;
  let bestScore = -Infinity;
  for (const option of options) {
    const score = option.score + T.noise * nextFloat(s.mem.rng);
    if (score > bestScore) {
      best = option.action;
      bestScore = score;
    }
  }
  if (best === null) throw new Error('Le bot n’a aucune carte à jouer.');
  return best;
}

function chooseShots(view: PlayerView, mem: BotMemory, target: Seat, shots: number): number[] {
  const all = range(view.table.hideouts);
  const possible = (mem.possibleCells[target] ?? []).filter((c) => c < view.table.hideouts);
  const first = shuffleInPlace(mem.rng, possible.length > 0 ? [...possible] : [...all]);
  const rest = shuffleInPlace(
    mem.rng,
    all.filter((c) => !first.includes(c)),
  );
  return [...first, ...rest].slice(0, shots);
}

function chooseHideout(view: PlayerView, mem: BotMemory): number {
  const enemyDynamite = view.players.some((p) => p.seat !== view.seat && p.alive && p.pendingDynamite);
  const safe = mem.safeCells.filter((c) => c < view.table.hideouts);
  return pickOne(mem.rng, enemyDynamite && safe.length > 0 ? safe : range(view.table.hideouts));
}

function reactionMs(mem: BotMemory): number {
  const duel = RULES.duel;
  const ms = nextNormal(mem.rng, duel.botReactionMeanMs, duel.botReactionSdMs);
  return Math.min(duel.maxReactionMs, Math.max(0, ms));
}

/** Action du bot ; à n'appeler que si la partie attend une action de lui (`mustAct(view)`). */
export function decide(mem: BotMemory, view: PlayerView): Action {
  const me = view.seat;
  const step = view.step;
  switch (step.kind) {
    // Commencer son tour : rien à décider (en solo, le bot attend un peu pour laisser lire).
    case 'newTurn':
      return { type: 'startTurn', seat: me };
    case 'play':
      return choosePlay(situation(view, mem));
    case 'guess': {
      const s = situation(view, mem);
      const guess =
        step.card === CARD.gunslinger
          ? bestGunslingerGuess(s, step.target).guess
          : bestDuel(s, step.target, at(view.hand, 0)).guess;
      return { type: 'guess', seat: me, guess };
    }
    case 'shoot':
      return { type: 'shoot', seat: me, cells: chooseShots(view, mem, step.target, step.shots ?? 0) };
    case 'duel':
      return { type: 'react', seat: me, reaction: { kind: 'time', ms: reactionMs(mem) } };
    case 'hide':
      return { type: 'hide', seat: me, cell: chooseHideout(view, mem) };
    default:
      throw new Error('Le bot n’a rien à faire à cette étape.');
  }
}
