/**
 * Mémoire d'un bot : ce qu'il a appris, uniquement à partir des événements qu'il a le droit de
 * voir (`eventsFor`) et de sa propre vue. Données JSON pures : on peut la stocker entre deux
 * actions (sauvegarde solo, base de données en ligne) et la rejouer à l'identique.
 */
import { tableSetup } from '../config/players.ts';
import { ALL_CARDS, CARD, type Card } from '../engine/cards.ts';
import { seedRng, type RngState } from '../engine/rng.ts';
import type { GameEvent, PlayerView, Seat } from '../engine/types.ts';
import { range } from '../engine/util.ts';

export type HighLow = 'high' | 'low';

export interface BotMemory {
  seat: Seat;
  rng: RngState;
  round: number;
  /** Carte connue de chaque joueur (null : inconnue). */
  known: (Card | null)[];
  /** Cartes que chaque joueur n'a sûrement pas (jusqu'au prochain changement de sa main). */
  notCards: Card[][];
  /** Indice public haute / basse (Barman) encore valable. */
  highLow: (HighLow | null)[];
  /** Planques possibles de chaque joueur depuis qu'il s'est caché (indices publics). */
  possibleCells: number[][];
  /** Planques que je viens d'inspecter : aucune dynamite adverse en attente ne les couvre. */
  safeCells: number[];
  /** Ma carte connue d'adversaires (Pisteur, tir qui touche, échange), et par qui. */
  exposed: { card: Card; by: Seat[] } | null;
  /** Contrats des autres Chasseurs encore ouverts (cible inconnue de moi). */
  hunters: { hunter: Seat; candidates: number }[];
  /** Dernier tir annoncé (pour interpréter le nombre de tirs et le résultat). */
  lastShot: { shooter: Seat; target: Seat; guess: Card } | null;
  /** Dernière carte ciblée jouée par un joueur ivre (pour interpréter le tirage de sa cible). */
  lastDrunkPlay: { seat: Seat; card: Card } | null;
}

export function createBotMemory(seat: Seat, playerCount: number, seed: string): BotMemory {
  const mem: BotMemory = {
    seat,
    rng: seedRng(seed),
    round: 0,
    known: [],
    notCards: [],
    highLow: [],
    possibleCells: [],
    safeCells: [],
    exposed: null,
    hunters: [],
    lastShot: null,
    lastDrunkPlay: null,
  };
  resetRound(mem, 0, playerCount, tableSetup(playerCount).hideouts);
  return mem;
}

function resetRound(mem: BotMemory, round: number, playerCount: number, cellCount: number): void {
  mem.round = round;
  mem.known = range(playerCount).map(() => null);
  mem.notCards = range(playerCount).map(() => []);
  mem.highLow = range(playerCount).map(() => null);
  mem.possibleCells = range(playerCount).map(() => range(cellCount));
  mem.safeCells = [];
  mem.exposed = null;
  mem.hunters = [];
  mem.lastShot = null;
  mem.lastDrunkPlay = null;
}

/** La main du joueur a changé : ce qu'on savait de sa carte ne vaut plus. */
function forget(mem: BotMemory, seat: Seat): void {
  mem.known[seat] = null;
  mem.notCards[seat] = [];
  mem.highLow[seat] = null;
}

function setKnown(mem: BotMemory, seat: Seat, card: Card): void {
  forget(mem, seat);
  mem.known[seat] = card;
}

function exclude(mem: BotMemory, seat: Seat, cards: readonly Card[]): void {
  const list = mem.notCards[seat] ?? [];
  for (const card of cards) if (!list.includes(card)) list.push(card);
  mem.notCards[seat] = list;
}

/** Échange entre deux autres joueurs (Tricheur) : ce qu'on savait de leurs cartes s'échange aussi. */
function swapKnowledge(mem: BotMemory, a: Seat, b: Seat): void {
  if (a === mem.seat || b === mem.seat) return; // l'événement privé cardsSwapped s'en charge
  [mem.known[a], mem.known[b]] = [mem.known[b] ?? null, mem.known[a] ?? null];
  [mem.notCards[a], mem.notCards[b]] = [mem.notCards[b] ?? [], mem.notCards[a] ?? []];
  [mem.highLow[a], mem.highLow[b]] = [mem.highLow[b] ?? null, mem.highLow[a] ?? null];
}

/**
 * Interprète le nombre de tirs accordé à mon Pistolero : il dit si j'ai nommé la bonne carte et si
 * la cible porte le Magot (règle cachée), sauf ambiguïté quand kg = kb + 1 (à 2 joueurs).
 */
function learnFromShots(mem: BotMemory, shots: number, view: PlayerView): void {
  const shot = mem.lastShot;
  if (shot === null || shot.shooter !== mem.seat) return;
  const { shotsRightGuess: kg, shotsWrongGuess: kb } = view.table;
  const { target, guess } = shot;
  const ambiguous = kg === kb + 1;
  if (shots === kg + 1) setKnown(mem, target, CARD.loot);
  else if (shots === kg && !ambiguous) setKnown(mem, target, guess);
  else if (shots === kb + 1 && !ambiguous) setKnown(mem, target, CARD.loot);
  else if (shots === kb) exclude(mem, target, [guess, CARD.loot]);
  else if (ambiguous && shots === kg) {
    // La cible a la carte nommée, ou bien le Magot.
    exclude(
      mem,
      target,
      ALL_CARDS.filter((c) => c !== guess && c !== CARD.loot),
    );
  }
}

function removeHunter(mem: BotMemory, hunter: Seat, all: boolean): void {
  if (all) {
    mem.hunters = mem.hunters.filter((h) => h.hunter !== hunter);
    return;
  }
  const i = mem.hunters.findIndex((h) => h.hunter === hunter);
  if (i >= 0) mem.hunters.splice(i, 1);
}

/**
 * Met à jour la mémoire avec les événements visibles par le bot (déjà filtrés par `eventsFor`)
 * et sa vue après l'action.
 */
export function observe(mem: BotMemory, events: readonly GameEvent[], view: PlayerView): void {
  const me = mem.seat;
  const n = view.players.length;
  const cellCount = view.table.hideouts;
  const aliveCount = view.players.filter((p) => p.alive).length;
  /** Adversaires qui viennent de découvrir ma carte. */
  const newKnowers: Seat[] = [];
  for (const e of events) {
    switch (e.type) {
      case 'roundStarted':
        resetRound(mem, e.round, n, cellCount);
        break;
      case 'cardSeen':
        if (e.seat === me) setKnown(mem, e.target, e.card);
        break;
      case 'cardsSwapped':
        if (e.seat === me) {
          setKnown(mem, e.target, e.targetGot);
          mem.exposed = { card: e.seatGot, by: [e.target] };
        } else if (e.target === me) {
          setKnown(mem, e.seat, e.seatGot);
          mem.exposed = { card: e.targetGot, by: [e.seat] };
        }
        break;
      case 'played':
        if (e.seat === me) {
          if (mem.exposed?.card === e.card) mem.exposed = null;
        } else {
          if (mem.known[e.seat] === e.card) mem.known[e.seat] = null;
          mem.notCards[e.seat] = [];
          mem.highLow[e.seat] = null;
          if (e.card === CARD.bountyHunter) mem.hunters.push({ hunter: e.seat, candidates: aliveCount - 1 });
          if (e.card === CARD.tracker && e.targets?.includes(me)) newKnowers.push(e.seat);
        }
        if (e.drunk === true) mem.lastDrunkPlay = { seat: e.seat, card: e.card };
        if (e.card === CARD.cheater && e.target !== undefined) swapKnowledge(mem, e.seat, e.target);
        if (e.card === CARD.gunslinger && e.target !== undefined && e.guess !== undefined) {
          mem.lastShot = { shooter: e.seat, target: e.target, guess: e.guess };
        }
        break;
      case 'noEffect':
        if (e.card === CARD.bountyHunter && e.seat !== me) removeHunter(mem, e.seat, false);
        break;
      case 'drunkAim': {
        const play = mem.lastDrunkPlay;
        if (play?.seat !== e.seat) break;
        const target = e.targets[0];
        if (play.card === CARD.cheater && target !== undefined) swapKnowledge(mem, e.seat, target);
        if (play.card === CARD.tracker && e.seat !== me && e.targets.includes(me)) newKnowers.push(e.seat);
        break;
      }
      case 'guessNamed':
        mem.lastShot = { shooter: e.seat, target: e.target, guess: e.guess };
        break;
      case 'shotsGranted':
        if (e.seat === me) learnFromShots(mem, e.shots, view);
        break;
      case 'shotResult':
        // Touché sans élimination : la carte nommée était fausse (information publique).
        if (e.outcome === 'seen' && mem.lastShot?.target === e.target) exclude(mem, e.target, [mem.lastShot.guess]);
        if (e.outcome === 'seen' && e.target === me && e.shooter !== me) newKnowers.push(e.shooter);
        break;
      case 'forcedDiscard':
        forget(mem, e.seat);
        if (e.seat === me) mem.exposed = null;
        break;
      case 'eliminated':
        forget(mem, e.seat);
        removeHunter(mem, e.seat, true);
        break;
      case 'bountyPaid':
        if (e.hunter !== me) removeHunter(mem, e.hunter, false);
        break;
      case 'gotDrunk':
        mem.highLow[e.seat] = e.high ? 'high' : 'low';
        break;
      case 'hidden':
        mem.possibleCells[e.seat] = range(cellCount);
        if (e.seat === me) mem.safeCells = [];
        break;
      case 'inspected':
        if (e.seat === me) mem.safeCells = [...e.cells];
        break;
      case 'dynamiteExploded':
        // Zone révélée : chaque autre joueur non protégé est dedans (victime) ou dehors.
        for (const p of view.players) {
          if (p.seat === e.owner || !p.alive || p.protected) continue;
          const inZone = e.victims.includes(p.seat);
          mem.possibleCells[p.seat] = (mem.possibleCells[p.seat] ?? []).filter((c) => e.cells.includes(c) === inZone);
        }
        break;
      default:
        break;
    }
  }
  // Hors de mon tour, je n'ai qu'une carte : c'est elle que les nouveaux curieux ont vue.
  const myCard = view.hand.length === 1 ? view.hand[0] : undefined;
  if (newKnowers.length > 0 && myCard !== undefined) {
    const by = mem.exposed?.card === myCard ? mem.exposed.by : [];
    for (const seat of newKnowers) if (!by.includes(seat)) by.push(seat);
    mem.exposed = { card: myCard, by };
  }
  if (mem.exposed !== null && !view.hand.includes(mem.exposed.card)) mem.exposed = null;
}
