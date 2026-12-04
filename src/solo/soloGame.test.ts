import { describe, expect, it } from 'vitest';
import { PACING } from '../config/ui.ts';
import { RuleError } from '../engine/errors.ts';
import { seedRng, type RngState } from '../engine/rng.ts';
import { randomAction } from '../engine/testing.ts';
import type { Action, DuelMode } from '../engine/types.ts';
import { mustAct, viewFor } from '../engine/view.ts';
import type { ClientSnapshot } from '../client/types.ts';
import { createSoloGame, HUMAN_SEAT, LOG_LIMIT, newSoloSave, type SoloGame, type SoloSave, type Timer } from './soloGame.ts';

/** Minuterie manuelle : on décide quand les rappels partent. */
function manualTimer() {
  const pending = new Map<number, { callback: () => void; ms: number }>();
  let next = 1;
  const timer: Timer = {
    set(callback, ms) {
      const id = next++;
      pending.set(id, { callback, ms });
      return id;
    },
    clear(handle) {
      pending.delete(handle as number);
    },
  };
  return {
    timer,
    pending,
    /** Déclenche le prochain rappel ; renvoie son délai, ou null s'il n'y en a aucun. */
    fire(): number | null {
      const first = pending.entries().next();
      if (first.done === true) return null;
      const [id, { callback, ms }] = first.value;
      pending.delete(id);
      callback();
      return ms;
    },
  };
}

/** Action du joueur humain, ou null si la partie n'attend rien de lui. */
function humanAction(snap: ClientSnapshot, rng: RngState): Action | null {
  const view = snap.view;
  if (view.step.kind === 'gameOver') return null;
  if (view.step.kind === 'newRound') return { type: 'startRound' };
  if (!mustAct(view)) return null;
  const action = randomAction(view, rng);
  // En solo, le joueur dégaine toujours lui-même (pas de délai dépassé).
  if (action.type === 'react' && action.reaction.kind === 'timeout') return { ...action, reaction: { kind: 'time', ms: 320 } };
  return action;
}

/** Joue jusqu'à la fin (ou `maxActions` actions du joueur) ; vérifie le contrat à chaque pas. */
async function playOut(game: SoloGame, rng: RngState, maxActions = Infinity): Promise<number> {
  let count = 0;
  while (count < maxActions) {
    const snap = game.getSnapshot();
    const action = humanAction(snap, rng);
    if (action === null) {
      expect(snap.view.step.kind).toBe('gameOver');
      break;
    }
    await game.send(action);
    count++;
    const after = game.getSnapshot();
    expect(after.view).toEqual(viewFor(game.save().state, HUMAN_SEAT));
    expect(after.pending).toBe(false);
  }
  return count;
}

describe('partie solo', () => {
  it('lance la première manche tout de suite et n’expose que la vue du joueur', () => {
    const game = createSoloGame(newSoloSave({ bots: 3, duelMode: 'raw' }, 'ouverture'), { pace: 'instant' });
    const snap = game.getSnapshot();
    expect(snap.view.seat).toBe(HUMAN_SEAT);
    expect(snap.view.round?.number).toBe(1);
    expect(snap.view).toEqual(viewFor(game.save().state, HUMAN_SEAT));
    expect(snap.view.players.map((p) => p.name)).toEqual(['Toi', 'La Fouine', 'Doc', 'Mustang']);
    // Les bots ont joué jusqu'à ce que la partie attende le joueur.
    expect(mustAct(snap.view)).toBe(true);
    expect(snap.log.some((e) => e.event.type === 'dealt' && e.event.seat === HUMAN_SEAT)).toBe(true);
    expect(snap.log.every((e) => e.event.to === undefined || e.event.to.includes(HUMAN_SEAT))).toBe(true);
    expect(snap.log.filter((e) => e.event.type === 'dealt')).toHaveLength(1);
  });

  for (const bots of [1, 2, 3, 4, 5]) {
    for (const duelMode of ['raw', 'median'] as DuelMode[]) {
      it(`va jusqu’au vainqueur contre ${bots} bot${bots > 1 ? 's' : ''} (${duelMode === 'raw' ? 'temps bruts' : 'médiane'})`, async () => {
        const seed = `complete-${bots}-${duelMode}`;
        const game = createSoloGame(newSoloSave({ bots, duelMode }, seed), { pace: 'instant' });
        const actions = await playOut(game, seedRng(`humain-${seed}`));
        const snap = game.getSnapshot();
        expect(actions).toBeGreaterThan(5);
        expect(snap.view.winner).not.toBeNull();
        expect(snap.log.at(-1)?.event.type).toBe('gameEnded');
        // Journal : ordre strict, rien qui ne soit adressé au joueur.
        const ids = snap.log.map((e) => e.id);
        expect(ids).toEqual([...ids].sort((a, b) => a - b));
        expect(new Set(ids).size).toBe(ids.length);
        expect(snap.log.every((e) => e.event.to === undefined || e.event.to.includes(HUMAN_SEAT))).toBe(true);
        expect(snap.log.length).toBeLessThanOrEqual(LOG_LIMIT);
        expect(JSON.parse(JSON.stringify(game.save()))).toEqual(game.save());
      });
    }
  }

  it('reprend une sauvegarde à l’identique', async () => {
    const seed = 'reprise';
    const original = createSoloGame(newSoloSave({ bots: 3, duelMode: 'raw' }, seed), { pace: 'instant' });
    const rng = seedRng('humain-reprise');
    await playOut(original, rng, 40);
    const saved: SoloSave = JSON.parse(JSON.stringify(original.save()));
    const rngAtSave: RngState = [...rng];
    await playOut(original, rng);

    const restored = createSoloGame(saved, { pace: 'instant' });
    expect(restored.getSnapshot().view).toEqual(viewFor(saved.state, HUMAN_SEAT));
    await playOut(restored, rngAtSave);
    expect(restored.save()).toEqual(original.save());
  });

  it('laisse le temps de lire : un bot attend avant de commencer son tour, puis avant chaque coup ; « passer » les fait jouer tout de suite', async () => {
    const clock = manualTimer();
    const changes: number[] = [];
    // Graine choisie pour que les bots commencent (sinon on joue d'abord un coup).
    let game: SoloGame | null = null;
    for (let i = 0; game === null; i++) {
      const candidate = createSoloGame(newSoloSave({ bots: 2, duelMode: 'raw' }, `rythme-${i}`), { timer: clock.timer });
      if (candidate.getSnapshot().pending) game = candidate;
      else candidate.dispose();
    }
    game.subscribe(() => changes.push(game?.getSnapshot().log.length ?? 0));
    // Le bot à qui passe le tour le commence après un temps de lecture…
    expect(clock.pending.size).toBe(1);
    expect([...clock.pending.values()][0]?.ms).toBe(PACING.botTurnMs);
    const before = game.getSnapshot();
    expect(before.view.step.kind).toBe('newTurn');
    // … puis joue sa carte un peu plus tard. Une action de bot par rappel : la vue change à chaque fois.
    clock.fire();
    expect(game.getSnapshot()).not.toBe(before);
    expect(game.getSnapshot().view.step.kind).toBe('play');
    expect(changes).toHaveLength(1);
    expect([...clock.pending.values()][0]?.ms).toBe(PACING.botPlayMs);
    // Passer : les bots jouent jusqu'à la décision du joueur, sans minuterie restante.
    game.skip();
    expect(game.getSnapshot().pending).toBe(false);
    expect(mustAct(game.getSnapshot().view) || game.getSnapshot().view.step.kind === 'newRound').toBe(true);
    expect(clock.pending.size).toBe(0);
    // Après mon coup, le prochain bot attend son tour sur la minuterie.
    const rng = seedRng('rythme');
    for (let i = 0; i < 30 && clock.pending.size === 0; i++) {
      const action = humanAction(game.getSnapshot(), rng);
      if (action === null) break;
      await game.send(action);
    }
    expect(clock.pending.size).toBe(1);
    game.dispose();
    expect(clock.pending.size).toBe(0);
  });

  it('attend que je commence mon tour, sans minuterie', async () => {
    const clock = manualTimer();
    const game = createSoloGame(newSoloSave({ bots: 2, duelMode: 'raw' }, 'refus'), { timer: clock.timer });
    game.skip();
    expect(game.getSnapshot().view.step).toEqual({ kind: 'newTurn', seat: HUMAN_SEAT });
    expect(game.getSnapshot().pending).toBe(false);
    expect(clock.pending.size).toBe(0);
    await game.send({ type: 'startTurn', seat: HUMAN_SEAT });
    expect(game.getSnapshot().view.step).toEqual({ kind: 'play', seat: HUMAN_SEAT });
    expect(game.getSnapshot().view.hand).toHaveLength(2);
    expect(clock.pending.size).toBe(0);
    game.dispose();
  });

  it('refuse une action illégale ou pour une autre place, sans rien changer', async () => {
    const game = createSoloGame(newSoloSave({ bots: 2, duelMode: 'raw' }, 'refus'), { pace: 'instant' });
    // Le tour m'est passé : je dois d'abord le commencer.
    const waiting = game.getSnapshot();
    expect(waiting.view.step).toEqual({ kind: 'newTurn', seat: HUMAN_SEAT });
    await expect(game.send({ type: 'play', seat: HUMAN_SEAT, card: waiting.view.hand[0] ?? 0 })).rejects.toMatchObject({
      code: 'wrong-step',
    });
    await expect(game.send({ type: 'startTurn', seat: 1 })).rejects.toBeInstanceOf(RuleError);
    expect(game.getSnapshot()).toBe(waiting);
    await game.send({ type: 'startTurn', seat: HUMAN_SEAT });
    const before = game.getSnapshot();
    const step = before.view.step;
    expect(step.kind).toBe('play');
    await expect(game.send({ type: 'hide', seat: 1, cell: 0 })).rejects.toBeInstanceOf(RuleError);
    await expect(game.send({ type: 'hide', seat: HUMAN_SEAT, cell: 0 })).rejects.toMatchObject({ code: 'wrong-step' });
    const missing = ([0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const).find((c) => !before.view.hand.includes(c));
    await expect(game.send({ type: 'play', seat: HUMAN_SEAT, card: missing ?? 0 })).rejects.toMatchObject({
      code: 'card-not-in-hand',
    });
    expect(game.getSnapshot()).toBe(before);
  });

  it('reprend les temps de réaction du joueur pour sa médiane', () => {
    const save = newSoloSave({ bots: 1, duelMode: 'median' }, 'mediane', [280, 300, 310]);
    expect(save.state.reactionHistory[HUMAN_SEAT]).toEqual([280, 300, 310]);
    expect(save.state.reactionHistory[1]).toEqual([]);
    expect(save.bots[HUMAN_SEAT]).toBeNull();
    expect(() => newSoloSave({ bots: 0, duelMode: 'raw' }, 'x')).toThrow(RangeError);
    expect(() => newSoloSave({ bots: 6, duelMode: 'raw' }, 'x')).toThrow(RangeError);
  });

  it('enregistre chaque changement', async () => {
    const saves: string[] = [];
    const game = createSoloGame(newSoloSave({ bots: 1, duelMode: 'raw' }, 'sauvegardes'), {
      pace: 'instant',
      onChange: (save) => saves.push(JSON.stringify(save)),
    });
    expect(saves).toHaveLength(1);
    await playOut(game, seedRng('sauvegardes'), 3);
    expect(saves).toHaveLength(4);
    expect(JSON.parse(saves.at(-1) ?? 'null')).toEqual(game.save());
  });
});
