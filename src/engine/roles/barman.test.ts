import { describe, expect, it } from 'vitest';
import { applyAction } from '../apply.ts';
import { eventsOfType, firstEvent, run, scenario } from '../testing.ts';

describe('5 : Barman', () => {
  it('sert kbar planques : chaque adversaire non protégé caché là devient ivre et révèle carte haute ou basse', () => {
    const state = scenario({
      players: 4,
      hands: [[5, 6], [7], [2], [9]],
      current: 0,
      hideouts: [0, 1, 2, 3],
      protected: [3],
    });
    const { state: after, events } = run(state, { type: 'play', seat: 0, card: 5, cells: [1, 2, 3] });
    expect(after.round?.drunk).toEqual([false, true, true, false]);
    expect(after.round?.drunkReveal).toEqual([null, true, false, null]);
    expect(firstEvent(events, 'served')).toEqual({ type: 'served', seat: 0, cells: [1, 2, 3], to: [0] });
    expect(eventsOfType(events, 'gotDrunk')).toEqual([
      { type: 'gotDrunk', seat: 1, high: true },
      { type: 'gotDrunk', seat: 2, high: false },
    ]);
    expect(firstEvent(events, 'played')).toEqual({ type: 'played', seat: 0, card: 5 });
  });

  it('ne sert jamais le Barman lui-même et respecte kbar (2 planques à 5 joueurs)', () => {
    const five = scenario({ players: 5, hands: [[5, 6], [7], [2], [8], [4]], current: 0, hideouts: [1, 1, 3, 4, 5] });
    expect(() => applyAction(five, { type: 'play', seat: 0, card: 5, cells: [1, 2, 3] })).toThrow(/exactement 2/);
    const { state } = run(five, { type: 'play', seat: 0, card: 5, cells: [1, 2] });
    expect(state.round?.drunk).toEqual([false, true, false, false, false]);
  });

  it('servir à nouveau un joueur ivre met à jour sa révélation', () => {
    const state = scenario({ players: 3, hands: [[5, 6], [2], [8]], current: 0, drunk: [1] });
    state.round!.drunkReveal[1] = true;
    const { state: after } = run(state, { type: 'play', seat: 0, card: 5, cells: [1, 3, 4] });
    expect(after.round?.drunkReveal[1]).toBe(false);
  });
});

describe('ivresse', () => {
  it('la prochaine carte ciblée vise un adversaire tiré au hasard, annoncé publiquement', () => {
    const state = scenario({ players: 3, hands: [[8, 6], [5], [7]], current: 0, drunk: [0] });
    const { state: after, events } = run(state, { type: 'play', seat: 0, card: 8 });
    const aim = firstEvent(events, 'drunkAim');
    expect(aim?.to).toBeUndefined();
    expect(aim?.targets).toHaveLength(1);
    const target = aim?.targets[0] ?? -1;
    expect([1, 2]).toContain(target);
    expect(firstEvent(events, 'played')).toEqual({ type: 'played', seat: 0, card: 8, drunk: true });
    expect(firstEvent(events, 'cardsSwapped')?.target).toBe(target);
    expect(after.round?.drunk[0]).toBe(false);
  });

  it('ivre, on ne choisit pas sa cible', () => {
    const state = scenario({ players: 3, hands: [[8, 6], [5], [7]], current: 0, drunk: [0] });
    expect(() => applyAction(state, { type: 'play', seat: 0, card: 8, target: 1 })).toThrow(/ivre/);
  });

  it('tire la cible parmi les seuls adversaires ciblables, de façon reproductible', () => {
    const targets = new Set<number>();
    for (let i = 0; i < 30; i++) {
      const state = scenario({
        players: 5,
        hands: [[0, 6], [5], [7], [8], []],
        current: 0,
        drunk: [0],
        protected: [2],
        alive: [true, true, true, true, false],
        seed: `ivre-${i}`,
      });
      const first = run(state, { type: 'play', seat: 0, card: 0 });
      const again = run(state, { type: 'play', seat: 0, card: 0 });
      expect(again.events).toEqual(first.events);
      targets.add(firstEvent(first.events, 'drunkAim')?.targets[0] ?? -1);
    }
    expect(targets).toEqual(new Set([1, 3]));
  });

  it('une carte non ciblée ne dissipe pas l’ivresse', () => {
    const state = scenario({ players: 3, hands: [[4, 6], [5], [7]], current: 0, drunk: [0], deck: [5, 5, 5, 5] });
    const croqueMort = run(state, { type: 'play', seat: 0, card: 6 });
    expect(croqueMort.state.round?.drunk[0]).toBe(true);
    const inspect = run(state, { type: 'play', seat: 0, card: 4, mode: 'inspect', cells: [0, 1] });
    expect(inspect.state.round?.drunk[0]).toBe(true);
  });

  it('ivre sans cible possible : la carte est jouée sans effet et l’ivresse est consommée', () => {
    const state = scenario({ players: 2, hands: [[8, 6], [5]], current: 0, drunk: [0], protected: [1] });
    const { state: after, events } = run(state, { type: 'play', seat: 0, card: 8 });
    expect(firstEvent(events, 'noEffect')).toBeDefined();
    expect(after.round?.drunk[0]).toBe(false);
  });

  it('Pistolero ivre : la cible est tirée et montrée, puis il nomme la carte', () => {
    const state = scenario({ players: 2, hands: [[1, 6], [5]], current: 0, drunk: [0] });
    expect(() => applyAction(state, { type: 'play', seat: 0, card: 1, guess: 5 })).toThrow(/une fois la cible connue/);
    const aimed = run(state, { type: 'play', seat: 0, card: 1 });
    expect(aimed.state.step).toEqual({ kind: 'guess', seat: 0, card: 1, target: 1 });
    expect(() => applyAction(aimed.state, { type: 'guess', seat: 0, guess: 1 })).toThrow(/sauf le Pistolero/);
    expect(() => applyAction(aimed.state, { type: 'guess', seat: 1, guess: 5 })).toThrow(/pas à toi/);
    const { state: after, events } = run(aimed.state, { type: 'guess', seat: 0, guess: 5 });
    expect(firstEvent(events, 'guessNamed')).toEqual({ type: 'guessNamed', seat: 0, target: 1, guess: 5 });
    expect(after.step).toEqual({ kind: 'shoot', seat: 0, target: 1, guess: 5, shots: 3 });
  });

  it('Pisteur ivre en mode « regarder » : deux cibles distinctes tirées au hasard', () => {
    const state = scenario({ players: 4, hands: [[4, 6], [5], [7], [8]], current: 0, drunk: [0] });
    const { events } = run(state, { type: 'play', seat: 0, card: 4, mode: 'look' });
    const aim = firstEvent(events, 'drunkAim')?.targets ?? [];
    expect(new Set(aim).size).toBe(2);
    expect(eventsOfType(events, 'cardSeen').map((e) => e.target)).toEqual(aim);
  });
});
