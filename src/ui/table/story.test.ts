import { describe, expect, it } from 'vitest';
import type { LogEntry } from '../../client/types.ts';
import { CARD } from '../../engine/cards.ts';
import type { GameEvent } from '../../engine/types.ts';
import { latestStory, STORY_MAX_LINES, storyMark } from './story.ts';

const NAMES = ['Toi', 'Doc', 'Kid'];

function logOf(events: GameEvent[]): LogEntry[] {
  return events.map((event, i) => ({ id: i + 1, batch: i + 1, event }));
}

describe('ce que la table raconte', () => {
  it('rien tant qu’aucune carte n’est jouée', () => {
    const log = logOf([
      { type: 'roundStarted', round: 1, starter: 0, faceUp: [], deckCount: 12 },
      { type: 'turnStarted', seat: 0, turn: 1 },
    ]);
    expect(latestStory(log, 0, NAMES)).toBeNull();
  });

  it('la dernière carte jouée, avec ses suites jusqu’au tour suivant, qui la clôt', () => {
    const log = logOf([
      { type: 'turnStarted', seat: 2, turn: 1 },
      { type: 'played', seat: 2, card: CARD.barman },
      { type: 'turnStarted', seat: 1, turn: 2 },
      { type: 'played', seat: 1, card: CARD.gunslinger, target: 0, guess: CARD.barman },
      { type: 'shotResult', shooter: 1, target: 0, outcome: 'miss' },
      { type: 'hidden', seat: 1 },
      { type: 'turnStarted', seat: 0, turn: 3 },
      { type: 'drewCard', seat: 0, card: CARD.tracker },
    ]);
    expect(latestStory(log, 0, NAMES)).toEqual({
      id: 4,
      kind: 'card',
      seat: 1,
      card: CARD.gunslinger,
      lines: [
        { id: 4, text: 'Doc joue le Pistolero sur toi et nomme le Barman.', tone: 'info' },
        { id: 5, text: 'Raté !', tone: 'good' },
      ],
      end: 'turn',
    });
    // Tant que le tour suivant n'a pas commencé, l'histoire reste ouverte.
    expect(latestStory(log.slice(0, 6), 0, NAMES)?.end).toBe('open');
  });

  it('la dynamite qui explose au début d’un tour', () => {
    const log = logOf([
      { type: 'turnStarted', seat: 1, turn: 4 },
      { type: 'dynamiteExploded', owner: 1, cells: [1, 2, 3], victims: [0] },
      { type: 'forcedDiscard', seat: 0, card: CARD.barman, cause: 'dynamite' },
      { type: 'redrewCard', seat: 0, card: CARD.tracker, to: [0] },
      { type: 'forcedDiscard', seat: 2, card: CARD.duelist, cause: 'dynamite' },
      { type: 'redrew', seat: 2, from: 'deck' },
      { type: 'drew', seat: 1, deckCount: 4 },
    ]);
    expect(latestStory(log, 0, NAMES)).toEqual({
      id: 2,
      kind: 'boom',
      seat: 1,
      card: CARD.dynamiter,
      lines: [
        { id: 2, text: 'La dynamite de Doc explose sur les planques 2, 3 et 4 : victimes : toi.', tone: 'bad' },
        { id: 3, text: 'Tu défausses le Barman (5) à cause de la dynamite.', tone: 'bad' },
        { id: 4, text: 'Tu pioches le Pisteur (4).', tone: 'info' },
        { id: 5, text: 'Kid défausse le Duelliste (7) à cause de la dynamite.', tone: 'info' },
        // La repioche de Kid (6) reste dans le journal : sa défausse suffit.
      ],
      end: 'open',
    });
  });

  it('sait quand la manche s’est terminée sur ce coup', () => {
    const log = logOf([
      { type: 'played', seat: 1, card: CARD.loot },
      { type: 'eliminated', seat: 1, cause: 'loot', revealed: [CARD.barman] },
      {
        type: 'roundEnded',
        result: { number: 1, reason: 'lastStanding', winners: [0], capture: false, outlawHolder: null, hands: [[4], [], []], contracts: [] },
        nuggets: [3, 0, 0],
      },
    ]);
    expect(latestStory(log, 0, NAMES)?.end).toBe('round');
  });

  it('garde la phrase du coup et ses dernières suites', () => {
    const log = logOf([
      { type: 'played', seat: 0, card: CARD.duelist, target: 1, guess: CARD.loot },
      { type: 'duelGuess', seat: 0, guess: CARD.loot },
      { type: 'duelTimes', attacker: 0, defender: 1, times: [240, 260], timedOut: [false, false] },
      { type: 'duelResult', attacker: 0, defender: 1, loser: 1 },
      { type: 'eliminated', seat: 1, cause: 'duel', revealed: [CARD.cheater] },
      { type: 'bountyPaid', hunter: 2, target: 1, amount: 1 },
    ]);
    const story = latestStory(log, 0, NAMES);
    expect(story?.lines).toHaveLength(STORY_MAX_LINES);
    expect(story?.lines[0]?.text).toBe('Tu joues le Duelliste et provoques Doc en duel.');
    expect(story?.lines.at(-1)?.text).toBe('Prime : Kid touche 1 pépite pour l’élimination de Doc.');
    // Le repère suit la dernière suite, même quand les plus anciennes ne sont plus racontées.
    expect(story === null ? 0 : storyMark(story)).toBe(6);
  });

  it('joué ivre : la cible tirée au hasard et la carte nommée complètent la phrase du coup', () => {
    const log = logOf([
      { type: 'played', seat: 1, card: CARD.gunslinger, drunk: true },
      { type: 'drunkAim', seat: 1, targets: [2] },
      { type: 'guessNamed', seat: 1, target: 2, guess: CARD.loot },
      { type: 'shotResult', shooter: 1, target: 2, outcome: 'kill' },
      { type: 'eliminated', seat: 2, cause: 'shot', revealed: [CARD.loot] },
      { type: 'bountyPaid', hunter: 0, target: 2, amount: 1 },
    ]);
    // Avant : la cible et la carte nommée tombaient faute de place.
    expect(latestStory(log, 0, NAMES)?.lines.map((line) => line.text)).toEqual([
      'Doc, ivre, joue le Pistolero sur Kid et nomme le Magot.',
      'Touché, et la carte nommée était la bonne !',
      'Kid est hors jeu pour la manche (tir du Pistolero). Carte révélée : Le Magot (9).',
      'Prime : tu touches 1 pépite pour l’élimination de Kid.',
    ]);
    // La phrase se complète au fil des événements, et chaque complément compte comme une suite.
    const aimed = latestStory(log.slice(0, 2), 0, NAMES);
    expect(aimed?.lines.map((line) => line.text)).toEqual(['Doc, ivre, joue le Pistolero sur Kid.']);
    expect(aimed === null ? 0 : storyMark(aimed)).toBe(2);
    const named = latestStory(log.slice(0, 3), 0, NAMES);
    expect(named?.lines.map((line) => line.text)).toEqual(['Doc, ivre, joue le Pistolero sur Kid et nomme le Magot.']);
    expect(named === null ? 0 : storyMark(named)).toBe(3);
  });

  it('joué ivre : le Pisteur regarde les joueurs tirés au hasard ; le Chasseur garde sa cible secrète', () => {
    const tracker = logOf([
      { type: 'played', seat: 2, card: CARD.tracker, mode: 'look', drunk: true },
      { type: 'drunkAim', seat: 2, targets: [0, 1] },
    ]);
    expect(latestStory(tracker, 0, NAMES)?.lines.map((line) => line.text)).toEqual([
      'Kid, ivre, joue le Pisteur et regarde ta carte et celle de Doc.',
    ]);
    // Mon Chasseur ivre : la phrase publique ne dit rien de la cible, la ligne privée reste.
    const hunter = logOf([
      { type: 'played', seat: 0, card: CARD.bountyHunter, drunk: true },
      { type: 'drunkAim', seat: 0, targets: [2], to: [0] },
      { type: 'contractSigned', hunter: 0, target: 2, to: [0] },
    ]);
    expect(latestStory(hunter, 0, NAMES)?.lines.map((line) => line.text)).toEqual([
      'Ivre, tu joues le Chasseur de primes : contrat secret.',
      'Cible tirée au hasard : Kid.',
      'Contrat signé sur Kid.',
    ]);
  });

  it('quand la place manque, les suites secondaires partent avant les plus anciennes', () => {
    const log = logOf([
      { type: 'played', seat: 0, card: CARD.gunslinger, target: 1, guess: CARD.barman },
      { type: 'shotsGranted', seat: 0, shots: 5, to: [0] },
      { type: 'shotsFired', seat: 0, cells: [0, 1, 2, 3, 4], to: [0] },
      { type: 'shotResult', shooter: 0, target: 1, outcome: 'kill' },
      { type: 'eliminated', seat: 1, cause: 'shot', revealed: [CARD.barman] },
      { type: 'dynamiteRemoved', owner: 1 },
      { type: 'bountyPaid', hunter: 2, target: 1, amount: 1 },
    ]);
    // Le résultat du tir reste, même s'il est plus ancien que la dynamite retirée.
    expect(latestStory(log, 0, NAMES)?.lines.map((line) => line.text)).toEqual([
      'Tu joues le Pistolero sur Doc et nommes le Barman.',
      'Touché, et la carte nommée était la bonne !',
      'Doc est hors jeu pour la manche (tir du Pistolero). Carte révélée : Barman (5).',
      'Prime : Kid touche 1 pépite pour l’élimination de Doc.',
    ]);
    // Tant qu'il y a la place, elles restent : le nombre de tirs dit si la carte nommée était la bonne.
    expect(latestStory(log.slice(0, 4), 0, NAMES)?.lines.map((line) => line.text)).toEqual([
      'Tu joues le Pistolero sur Doc et nommes le Barman.',
      'Tu as 5 tirs.',
      'Tu tires sur les planques 1, 2, 3, 4 et 5.',
      'Touché, et la carte nommée était la bonne !',
    ]);
  });
});
