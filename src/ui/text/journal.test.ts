import { describe, expect, it } from 'vitest';
import type { EventType, GameEvent } from '../../engine/types.ts';
import { playRandomGame } from '../../engine/testing.ts';
import { eventsFor } from '../../engine/view.ts';
import { describeEvent, roundResultText } from './journal.ts';

const NAMES = ['Toi', 'La Fouine', 'Doc', 'Mustang', 'Kid', 'Coyote'];

/** Tous les événements vus par la place 0 dans des parties aléatoires de 2 à 6 joueurs. */
function sampleEvents(): GameEvent[] {
  const events: GameEvent[] = [];
  for (const players of [2, 3, 4, 5, 6]) {
    for (let g = 0; g < 6; g++) {
      playRandomGame(players, `journal-${players}-${g}`, {
        options: { duelMode: g % 2 === 0 ? 'raw' : 'median' },
        onStep: (_after, emitted) => events.push(...eventsFor(emitted, 0)),
      });
    }
  }
  return events;
}

describe('journal', () => {
  const events = sampleEvents();

  it('donne une phrase propre pour chaque événement visible', () => {
    const seen = new Set<EventType>();
    for (const e of events) {
      seen.add(e.type);
      const line = describeEvent(e, 0, NAMES);
      if (line === null) continue;
      expect(line.text, JSON.stringify(e)).not.toMatch(/undefined|NaN|null|\[object/);
      expect(line.text.trim()).toBe(line.text);
      expect(line.text).toMatch(/^[A-ZÀÉÈÊ0-9«]/u);
      expect(line.text).toMatch(/[.!…]$/u);
    }
    // Les parties aléatoires couvrent tous les types d'événements visibles par un joueur.
    const expected: EventType[] = [
      'roundStarted', 'dealt', 'placed', 'turnStarted', 'protectionEnded', 'drew', 'drewCard', 'played', 'noEffect',
      'drunkAim', 'guessNamed', 'stole', 'shotsGranted', 'shotsFired', 'shotResult', 'cardSeen', 'contractSigned',
      'dynamitePlanted', 'dynamiteExploded', 'dynamiteDefused', 'dynamiteRemoved', 'inspected', 'served', 'gotDrunk',
      'duelGuess', 'reacted', 'duelTimes', 'duelResult', 'cardsSwapped', 'forcedDiscard', 'nothingToDraw', 'redrew',
      'redrewCard', 'eliminated', 'bountyPaid', 'hidden', 'hideoutChosen', 'roundEnded', 'gameEnded',
    ];
    // « Plus rien à piocher » est trop rare pour sortir à coup sûr : vérifié à part ci-dessous.
    seen.add('nothingToDraw');
    expect([...seen].sort()).toEqual([...expected].sort());
    expect(describeEvent({ type: 'nothingToDraw', seat: 2, cause: 'dynamite' }, 0, NAMES)?.text).toBe(
      'Doc garde sa carte : plus rien à piocher.',
    );
    expect(describeEvent({ type: 'nothingToDraw', seat: 0, cause: 'duel' }, 0, NAMES)?.text).toBe(
      'Tu gardes ta carte : plus rien à piocher.',
    );
  });

  it('tutoie le joueur et nomme les autres', () => {
    const mine = describeEvent({ type: 'played', seat: 0, card: 1, target: 2, guess: 5 }, 0, NAMES);
    expect(mine?.text).toBe('Tu joues le Pistolero sur Doc et nommes le Barman.');
    const theirs = describeEvent({ type: 'played', seat: 2, card: 1, target: 0, guess: 5 }, 0, NAMES);
    expect(theirs?.text).toBe('Doc joue le Pistolero sur toi et nomme le Barman.');
    expect(describeEvent({ type: 'played', seat: 3, card: 7, target: 0 }, 0, NAMES)?.text).toBe(
      'Mustang joue le Duelliste et te provoque en duel !',
    );
    expect(describeEvent({ type: 'played', seat: 1, card: 4, mode: 'look', targets: [0, 2] }, 0, NAMES)?.text).toBe(
      'La Fouine joue le Pisteur et regarde ta carte et celle de Doc.',
    );
    expect(describeEvent({ type: 'played', seat: 0, card: 4, mode: 'look', targets: [3, 2] }, 0, NAMES)?.text).toBe(
      'Tu joues le Pisteur et regardes la carte de Mustang et celle de Doc.',
    );
    expect(describeEvent({ type: 'bountyPaid', hunter: 1, target: 0, amount: 1 }, 0, NAMES)?.text).toBe(
      'Prime : La Fouine touche 1 pépite pour ton élimination.',
    );
    expect(describeEvent({ type: 'played', seat: 0, card: 0, drunk: true }, 0, NAMES)?.text).toBe('Ivre, tu joues le Hors-la-loi.');
    expect(describeEvent({ type: 'stole', thief: 1, victim: 0, amount: 1 }, 0, NAMES)).toEqual({
      text: 'La Fouine te vole 1 pépite.',
      tone: 'bad',
    });
    expect(describeEvent({ type: 'gotDrunk', seat: 0, high: true }, 0, NAMES)?.text).toBe('Tu es ivre : carte haute (5 à 9).');
    expect(describeEvent({ type: 'eliminated', seat: 4, cause: 'duel', revealed: [9] }, 0, NAMES)?.text).toBe(
      'Kid est hors jeu pour la manche (duel perdu). Carte révélée : Le Magot (9).',
    );
    expect(describeEvent({ type: 'shotsFired', seat: 0, cells: [3, 0, 4] }, 0, NAMES)?.text).toBe(
      'Tu tires sur les planques 1, 4 et 5.',
    );
    expect(
      describeEvent({ type: 'duelTimes', attacker: 0, defender: 3, times: [287.4, null], timedOut: [false, false] }, 0, NAMES)?.text,
    ).toBe('Temps du duel : toi 287 ms, Mustang faux départ.');
    expect(describeEvent({ type: 'cardsSwapped', seat: 2, target: 0, seatGot: 3, targetGot: 8 }, 0, NAMES)?.text).toBe(
      'Échange avec Doc : tu reçois le Tricheur (8) et donnes le Poseur de dynamite (3).',
    );
  });

  it('accorde au pluriel les cibles tirées au hasard et les victimes d’une explosion', () => {
    expect(describeEvent({ type: 'drunkAim', seat: 2, targets: [3] }, 0, NAMES)?.text).toBe('Cible tirée au hasard : Mustang.');
    expect(describeEvent({ type: 'drunkAim', seat: 2, targets: [0, 3] }, 0, NAMES)?.text).toBe(
      'Cibles tirées au hasard : toi et Mustang.',
    );
    const boom = { type: 'dynamiteExploded' as const, owner: 2, cells: [1, 2, 3] };
    expect(describeEvent({ ...boom, victims: [0] }, 0, NAMES)?.text).toBe('La dynamite de Doc explose sur les planques 2, 3 et 4. Victime : toi.');
    expect(describeEvent({ ...boom, victims: [4, 0] }, 0, NAMES)?.text).toBe(
      'La dynamite de Doc explose sur les planques 2, 3 et 4. Victimes : Kid et toi.',
    );
    expect(describeEvent({ ...boom, victims: [] }, 0, NAMES)?.text).toBe(
      'La dynamite de Doc explose sur les planques 2, 3 et 4 : personne dans la zone.',
    );
  });

  it('annonce le vainqueur de la manche avec le bon accord', () => {
    const base = { number: 1, capture: false, outlawHolder: null, hands: [], contracts: [] };
    expect(roundResultText({ ...base, reason: 'midi', winners: [0] }, 0, NAMES)).toBe('Tu gagnes la manche (+3 pépites).');
    expect(roundResultText({ ...base, reason: 'midi', winners: [0, 3] }, 0, NAMES)).toBe(
      'Mustang et toi gagnez la manche (+3 pépites).',
    );
    expect(roundResultText({ ...base, reason: 'midi', winners: [1, 3] }, 0, NAMES)).toBe(
      'La Fouine et Mustang gagnent la manche (+3 pépites).',
    );
    expect(roundResultText({ ...base, reason: 'lastStanding', winners: [2] }, 0, NAMES)).toBe(
      'Doc gagne la manche : dernier survivant (+3 pépites).',
    );
    expect(roundResultText({ ...base, reason: 'midi', winners: [2], capture: true, outlawHolder: 0 }, 0, NAMES)).toBe(
      'Doc gagne la manche en te capturant : tu gardais le Hors-la-loi (+3 pépites).',
    );
    expect(roundResultText({ ...base, reason: 'midi', winners: [0], capture: true, outlawHolder: 4 }, 0, NAMES)).toBe(
      'Tu gagnes la manche en capturant Kid, qui gardait le Hors-la-loi (+3 pépites).',
    );
    expect(roundResultText({ ...base, reason: 'midi', winners: [4], outlawHolder: 4 }, 0, NAMES)).toBe(
      'Kid gagne la manche avec le Hors-la-loi (+3 pépites).',
    );
  });

  it('le journal dit la cause d’une défausse forcée ; sous son coup, la table ne la répète pas', () => {
    const boom: GameEvent = { type: 'forcedDiscard', seat: 2, card: 7, cause: 'dynamite' };
    const duel: GameEvent = { type: 'forcedDiscard', seat: 0, card: 5, cause: 'duel' };
    expect(describeEvent(boom, 0, NAMES)?.text).toBe('Doc défausse le Duelliste (7) à cause de la dynamite.');
    expect(describeEvent(duel, 0, NAMES)?.text).toBe('Tu défausses le Barman (5) après le duel.');
    expect(describeEvent(boom, 0, NAMES, true)?.text).toBe('Doc défausse le Duelliste (7).');
    expect(describeEvent(duel, 0, NAMES, true)?.text).toBe('Tu défausses le Barman (5).');
  });

  it('sous son coup, une élimination ne répète que la cause qui apprend quelque chose', () => {
    const shot: GameEvent = { type: 'eliminated', seat: 1, cause: 'shot', revealed: [3] };
    const duel: GameEvent = { type: 'eliminated', seat: 0, cause: 'duel', revealed: [8] };
    const loot: GameEvent = { type: 'eliminated', seat: 3, cause: 'loot', revealed: [] };
    expect(describeEvent(shot, 0, NAMES)?.text).toBe(
      'La Fouine est hors jeu pour la manche (tir du Pistolero). Carte révélée : Poseur de dynamite (3).',
    );
    expect(describeEvent(shot, 0, NAMES, true)?.text).toBe('La Fouine est hors jeu pour la manche. Carte révélée : Poseur de dynamite (3).');
    expect(describeEvent(duel, 0, NAMES, true)?.text).toBe('Tu es hors jeu pour la manche. Carte révélée : Tricheur (8).');
    // Sous une explosion, le Magot défaussé est la vraie raison : elle reste.
    expect(describeEvent(loot, 0, NAMES, true)?.text).toBe('Mustang est hors jeu pour la manche (Magot défaussé).');
  });
});
