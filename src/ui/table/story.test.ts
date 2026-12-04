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
});
