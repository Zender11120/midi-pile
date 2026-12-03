/**
 * 7 : Duelliste. Dégainé contre un joueur : chacun tape au signal sur son téléphone. Le moteur
 * attend les deux réponses (dans n'importe quel ordre) avant de résoudre.
 * Score = temps − 30 ms × valeur de la carte gardée ; −60 ms si le duelliste a annoncé la bonne
 * carte adverse. Le plus petit score gagne ; taper trop tôt fait perdre. Perdant éliminé (4-6 j)
 * ou blessé : défausse et repioche (2-3 j).
 */
import { RULES } from '../../config/players.ts';
import { emit, expectStep, roundOf, tableOf, type Ctx } from '../context.ts';
import { RuleError } from '../errors.ts';
import { eliminate, finishTurn, forcedDiscard } from '../turn.ts';
import type { GameState, Reaction, Seat, Step } from '../types.ts';
import { at, median } from '../util.ts';
import type { RoleHandler } from './handler.ts';

export const duelist: RoleHandler = {
  params: ['target', 'guess'],
  resolve(ctx, action, targets) {
    const defender = at(targets, 0);
    const guess = action.guess;
    if (guess === undefined) throw new Error('Annonce manquante');
    emit(ctx, { type: 'duelGuess', seat: action.seat, guess }, [action.seat]);
    ctx.s.step = { kind: 'duel', attacker: action.seat, defender, guess, reactions: [null, null] };
  },
};

/** Médiane du joueur : bots 250 ms ; humain sans historique 300 ms ; sinon ses 20 derniers temps. */
export function playerMedian(state: GameState, seat: Seat): number {
  if (at(state.players, seat).bot) return RULES.duel.botMedianMs;
  const history = at(state.reactionHistory, seat);
  return history.length === 0 ? RULES.duel.defaultMedianMs : median(history.slice(-RULES.duel.medianWindow));
}

function parseReaction(input: unknown): Reaction {
  if (typeof input === 'object' && input !== null) {
    const kind = (input as { kind?: unknown }).kind;
    if (kind === 'early' || kind === 'timeout') return { kind };
    const ms = (input as { ms?: unknown }).ms;
    if (kind === 'time' && typeof ms === 'number' && Number.isFinite(ms) && ms >= 0) {
      return { kind: 'time', ms: Math.min(ms, RULES.duel.maxReactionMs) };
    }
  }
  throw new RuleError('invalid-reaction', 'Temps de réaction invalide.');
}

function recordReaction(state: GameState, seat: Seat, reaction: Reaction): void {
  if (reaction.kind !== 'time' || at(state.players, seat).bot) return;
  const history = at(state.reactionHistory, seat);
  history.push(reaction.ms);
  if (history.length > RULES.duel.medianWindow) history.splice(0, history.length - RULES.duel.medianWindow);
}

export function handleReact(ctx: Ctx, seat: Seat, input: unknown): void {
  const step = expectStep(ctx, 'duel');
  let index: 0 | 1;
  if (seat === step.attacker) index = 0;
  else if (seat === step.defender) index = 1;
  else throw new RuleError('not-in-duel', 'Tu ne participes pas à ce duel.');
  if (step.reactions[index] !== null) throw new RuleError('already-reacted', 'Tu as déjà dégainé.');
  step.reactions[index] = parseReaction(input);
  emit(ctx, { type: 'reacted', seat });
  const [attackerReaction, defenderReaction] = step.reactions;
  if (attackerReaction !== null && defenderReaction !== null) {
    resolveDuel(ctx, step, attackerReaction, defenderReaction);
  }
}

function resolveDuel(
  ctx: Ctx,
  step: Extract<Step, { kind: 'duel' }>,
  attackerReaction: Reaction,
  defenderReaction: Reaction,
): void {
  const s = ctx.s;
  const r = roundOf(ctx);
  const { attacker, defender, guess } = step;
  const medians = [playerMedian(s, attacker), playerMedian(s, defender)] as const;
  const timeOf = (reaction: Reaction, med: number): number | null =>
    reaction.kind === 'time' ? reaction.ms : reaction.kind === 'timeout' ? med : null;
  const attackerTime = timeOf(attackerReaction, medians[0]);
  const defenderTime = timeOf(defenderReaction, medians[1]);

  let loser: Seat | null;
  if (attackerTime === null && defenderTime === null) {
    loser = null;
  } else if (attackerTime === null) {
    loser = attacker;
  } else if (defenderTime === null) {
    loser = defender;
  } else {
    const relative = s.options.duelMode === 'median';
    const attackerCard = at(at(r.hands, attacker), 0);
    const defenderCard = at(at(r.hands, defender), 0);
    const attackerScore =
      (relative ? attackerTime - medians[0] : attackerTime) -
      RULES.duel.msPerCardValue * attackerCard -
      (guess === defenderCard ? RULES.duel.rightGuessBonusMs : 0);
    const defenderScore = (relative ? defenderTime - medians[1] : defenderTime) - RULES.duel.msPerCardValue * defenderCard;
    loser = attackerScore < defenderScore ? defender : defenderScore < attackerScore ? attacker : null;
  }

  recordReaction(s, attacker, attackerReaction);
  recordReaction(s, defender, defenderReaction);
  emit(
    ctx,
    {
      type: 'duelTimes',
      attacker,
      defender,
      times: [attackerTime, defenderTime],
      timedOut: [attackerReaction.kind === 'timeout', defenderReaction.kind === 'timeout'],
    },
    [attacker, defender],
  );
  emit(ctx, { type: 'duelResult', attacker, defender, loser });

  if (loser !== null) {
    if (tableOf(ctx).duelLoser === 'eliminated') eliminate(ctx, loser, 'duel');
    else forcedDiscard(ctx, loser, 'duel');
  }
  finishTurn(ctx, attacker);
}
