import { describe, expect, it } from 'vitest';
import { applyAction } from '../apply.ts';
import { eventsOfType, firstEvent, run, scenario } from '../testing.ts';

describe('4 : Pisteur, mode « regarder »', () => {
  it('voit la carte de 2 joueurs, en privé ; le public sait qui a été regardé', () => {
    const state = scenario({ players: 3, hands: [[4, 6], [5], [8]], current: 0 });
    const { events } = run(state, { type: 'play', seat: 0, card: 4, mode: 'look', targets: [2, 1] });
    expect(firstEvent(events, 'played')).toEqual({ type: 'played', seat: 0, card: 4, mode: 'look', targets: [2, 1] });
    expect(eventsOfType(events, 'cardSeen').map((e) => [e.target, e.card, e.to])).toEqual([
      [2, 8, [0]],
      [1, 5, [0]],
    ]);
  });

  it('à 2 joueurs, regarde la carte de son seul adversaire', () => {
    const state = scenario({ players: 2, hands: [[4, 6], [9]], current: 0 });
    const { events } = run(state, { type: 'play', seat: 0, card: 4, mode: 'look', targets: [1] });
    expect(firstEvent(events, 'cardSeen')).toMatchObject({ target: 1, card: 9 });
  });

  it('regarde 2 joueurs quand c’est possible, 1 seul s’il n’y a qu’une cible', () => {
    const three = scenario({ players: 3, hands: [[4, 6], [5], [8]], current: 0 });
    expect(() => applyAction(three, { type: 'play', seat: 0, card: 4, mode: 'look', targets: [1] })).toThrow(
      /deux joueurs/,
    );
    const oneProtected = scenario({ players: 3, hands: [[4, 6], [5], [8]], current: 0, protected: [2] });
    expect(() => applyAction(oneProtected, { type: 'play', seat: 0, card: 4, mode: 'look', targets: [1, 2] })).toThrow(
      /le joueur/,
    );
    expect(() => applyAction(oneProtected, { type: 'play', seat: 0, card: 4, mode: 'look', targets: [1] })).not.toThrow();
  });

  it('refuse une cible en double ou soi-même', () => {
    const state = scenario({ players: 3, hands: [[4, 6], [5], [8]], current: 0 });
    expect(() => applyAction(state, { type: 'play', seat: 0, card: 4, mode: 'look', targets: [1, 1] })).toThrow();
    expect(() => applyAction(state, { type: 'play', seat: 0, card: 4, mode: 'look', targets: [0, 1] })).toThrow();
  });

  it('aucun joueur ciblable : regarder est joué sans effet', () => {
    const state = scenario({ players: 3, hands: [[4, 6], [5], [8]], current: 0, protected: [1, 2] });
    const { events } = run(state, { type: 'play', seat: 0, card: 4, mode: 'look' });
    expect(firstEvent(events, 'noEffect')).toEqual({ type: 'noEffect', seat: 0, card: 4 });
    expect(eventsOfType(events, 'cardSeen')).toHaveLength(0);
  });
});

describe('4 : Pisteur, mode « inspecter »', () => {
  it('désamorce la dynamite d’un autre joueur dont la zone contient une planque inspectée', () => {
    const state = scenario({
      players: 3,
      hands: [[4, 6], [5], [8]],
      current: 0,
      dynamites: [{ owner: 1, cells: [3, 4, 5] }],
    });
    const { state: after, events } = run(
      state,
      { type: 'play', seat: 0, card: 4, mode: 'inspect', cells: [0, 4] },
      { type: 'hide', seat: 0, cell: 4 },
    );
    expect(firstEvent(events, 'inspected')).toEqual({ type: 'inspected', seat: 0, cells: [0, 4], to: [0] });
    expect(firstEvent(events, 'dynamiteDefused')).toEqual({ type: 'dynamiteDefused', by: 0, owner: 1 });
    expect(eventsOfType(events, 'dynamiteExploded')).toHaveLength(0);
    expect(after.round?.dynamites).toEqual([]);
  });

  it('désamorce plusieurs dynamites d’un coup, et rien si aucune planque inspectée n’est piégée', () => {
    const dynamites = [
      { owner: 1, cells: [0, 1, 2] },
      { owner: 2, cells: [3, 4, 5] },
    ];
    const state = scenario({ players: 4, hands: [[4, 6], [5], [8], [7]], current: 0, dynamites });
    const both = run(state, { type: 'play', seat: 0, card: 4, mode: 'inspect', cells: [2, 3] });
    expect(eventsOfType(both.events, 'dynamiteDefused').map((e) => e.owner)).toEqual([1, 2]);
    const single = scenario({ players: 4, hands: [[4, 6], [5], [8], [7]], current: 0, dynamites: [dynamites[1]!] });
    const none = run(single, { type: 'play', seat: 0, card: 4, mode: 'inspect', cells: [0, 1] });
    expect(eventsOfType(none.events, 'dynamiteDefused')).toHaveLength(0);
    expect(none.state.round?.dynamites).toHaveLength(1);
  });

  it('ne révèle ni cartes ni joueurs cachés', () => {
    const state = scenario({ players: 3, hands: [[4, 6], [5], [8]], current: 0, hideouts: [0, 1, 2] });
    const { events } = run(state, { type: 'play', seat: 0, card: 4, mode: 'inspect', cells: [1, 2] });
    expect(events.map((e) => e.type)).toEqual(['played', 'inspected']);
  });

  it('exige un mode et des paramètres cohérents', () => {
    const state = scenario({ players: 3, hands: [[4, 6], [5], [8]], current: 0 });
    expect(() => applyAction(state, { type: 'play', seat: 0, card: 4 })).toThrow(/regarder/);
    expect(() =>
      applyAction(state, { type: 'play', seat: 0, card: 4, mode: 'look', targets: [1, 2], cells: [0, 1] }),
    ).toThrow(/pas des planques/);
    expect(() =>
      applyAction(state, { type: 'play', seat: 0, card: 4, mode: 'inspect', cells: [0, 1], targets: [1] }),
    ).toThrow(/pas des joueurs/);
    expect(() => applyAction(state, { type: 'play', seat: 0, card: 4, mode: 'inspect', cells: [0] })).toThrow(
      /exactement 2/,
    );
  });
});
