/**
 * (4) Jouer une carte : vérifications communes (carte en main, paramètres, ciblage, ivresse,
 * carte nommée), défausse de la carte, puis effet du rôle.
 */
import { CARD, isCard } from './cards.ts';
import { emit, expectSeat, expectStep, roundOf, type Ctx } from './context.ts';
import { RuleError } from './errors.ts';
import { pickOne, sampleDistinct } from './rng.ts';
import type { PlayParam } from './roles/handler.ts';
import { HANDLERS } from './roles/index.ts';
import { isTargetedPlay, isValidGuess, needsGuess, targetableSeats, trackerLookCount } from './targeting.ts';
import { finishTurn } from './turn.ts';
import type { EventBody, PlayAction, RoundState, Seat } from './types.ts';
import { at, isInt } from './util.ts';

const PARAMS: readonly PlayParam[] = ['target', 'targets', 'guess', 'cells', 'mode'];

function roundPlayers(r: RoundState): { alive: boolean; protected: boolean }[] {
  return r.alive.map((alive, i) => ({ alive, protected: at(r.protected, i) }));
}

function checkLookTargets(targets: unknown, candidates: readonly Seat[]): void {
  const need = trackerLookCount(candidates.length);
  const ok =
    Array.isArray(targets) &&
    targets.length === need &&
    new Set(targets).size === targets.length &&
    targets.every((t) => isInt(t) && candidates.includes(t));
  if (!ok) {
    throw new RuleError(
      'invalid-targets',
      need === 1 ? 'Choisis le joueur à regarder.' : 'Choisis deux joueurs différents à regarder.',
    );
  }
}

/** Partie publique du coup joué (le contrat du Chasseur et l'annonce du Duelliste restent secrets). */
function playedEvent(action: PlayAction, chooses: boolean, drunk: boolean): EventBody {
  const event: Extract<EventBody, { type: 'played' }> = { type: 'played', seat: action.seat, card: action.card };
  if (drunk) event.drunk = true;
  if (action.card === CARD.tracker && action.mode !== undefined) event.mode = action.mode;
  if (chooses) {
    if (action.card === CARD.tracker && action.targets !== undefined) {
      event.targets = [...action.targets];
    } else if (action.card !== CARD.bountyHunter && action.target !== undefined) {
      event.target = action.target;
    }
    if (action.card === CARD.gunslinger && action.guess !== undefined) event.guess = action.guess;
  }
  return event;
}

/** Après l'effet : planque, sauf si une sous-étape (tir, duel) attend encore une réponse. */
function afterEffect(ctx: Ctx, seat: Seat): void {
  if (ctx.roundEnded) return;
  const kind = ctx.s.step.kind;
  if (kind === 'play' || kind === 'guess') finishTurn(ctx, seat);
}

export function handlePlay(ctx: Ctx, action: PlayAction): void {
  const step = expectStep(ctx, 'play');
  expectSeat(step.seat, action.seat);
  const r = roundOf(ctx);
  const seat = action.seat;
  const card = action.card;
  const hand = at(r.hands, seat);
  if (!isCard(card) || !hand.includes(card)) {
    throw new RuleError('card-not-in-hand', 'Tu n’as pas cette carte en main.');
  }
  const handler = HANDLERS[card];
  for (const key of PARAMS) {
    if (action[key] !== undefined && !handler.params.includes(key)) {
      throw new RuleError('unexpected-param', 'Paramètre inattendu pour cette carte.');
    }
  }
  if (card === CARD.tracker && action.mode !== 'look' && action.mode !== 'inspect') {
    throw new RuleError('invalid-mode', 'Choisis : regarder deux joueurs ou inspecter des planques.');
  }

  const targeted = isTargetedPlay(card, action.mode);
  const drunk = at(r.drunk, seat);
  const candidates = targeted ? targetableSeats(roundPlayers(r), seat) : [];
  /** Le joueur choisit lui-même sa cible (il n'est pas ivre et une cible existe). */
  const chooses = targeted && !drunk && candidates.length > 0;

  if (targeted && !chooses) {
    if (action.target !== undefined || action.targets !== undefined) {
      throw drunk
        ? new RuleError('drunk-no-target', 'Tu es ivre : ta cible sera tirée au hasard.')
        : new RuleError('no-target-possible', 'Aucune cible possible : la carte sera jouée sans effet.');
    }
  } else if (chooses && card === CARD.tracker) {
    checkLookTargets(action.targets, candidates);
  } else if (chooses && (!isInt(action.target) || !candidates.includes(action.target))) {
    throw new RuleError('invalid-target', 'Cette cible n’est pas possible.');
  }
  if (needsGuess(card)) {
    if (chooses && !isValidGuess(card, action.guess)) {
      throw new RuleError(
        'invalid-guess',
        card === CARD.gunslinger ? 'Nomme une carte (sauf le Pistolero).' : 'Annonce la carte de ton adversaire.',
      );
    }
    if (!chooses && action.guess !== undefined) {
      throw new RuleError('unexpected-guess', 'Tu nommeras la carte une fois la cible connue.');
    }
  }
  handler.validate?.(ctx, action, { targeted, drunk, candidates });

  // L'action est valide : on l'applique.
  hand.splice(hand.indexOf(card), 1);
  at(r.discards, seat).push(card);
  emit(ctx, playedEvent(action, chooses, drunk && targeted));

  if (!targeted) {
    handler.resolve(ctx, action, []);
    afterEffect(ctx, seat);
    return;
  }
  if (drunk) {
    r.drunk[seat] = false;
    r.drunkReveal[seat] = null;
  }
  if (candidates.length === 0) {
    emit(ctx, { type: 'noEffect', seat, card });
    afterEffect(ctx, seat);
    return;
  }

  let targets: Seat[];
  if (drunk) {
    targets =
      card === CARD.tracker
        ? sampleDistinct(ctx.s.rng, candidates, trackerLookCount(candidates.length))
        : [pickOne(ctx.s.rng, candidates)];
    // La cible du Chasseur reste secrète, même tirée au hasard.
    emit(ctx, { type: 'drunkAim', seat, targets: [...targets] }, card === CARD.bountyHunter ? [seat] : undefined);
    if (needsGuess(card)) {
      ctx.s.step = { kind: 'guess', seat, card, target: at(targets, 0) };
      return;
    }
  } else {
    // Cibles déjà vérifiées plus haut.
    targets = card === CARD.tracker ? [...(action.targets ?? [])] : [action.target as Seat];
  }
  handler.resolve(ctx, action, targets);
  afterEffect(ctx, seat);
}

/** Joueur ivre : sa cible est connue, il nomme maintenant la carte (Pistolero) ou l'annonce (Duelliste). */
export function handleGuess(ctx: Ctx, seat: Seat, guess: unknown): void {
  const step = expectStep(ctx, 'guess');
  expectSeat(step.seat, seat);
  if (!isValidGuess(step.card, guess)) {
    throw new RuleError(
      'invalid-guess',
      step.card === CARD.gunslinger ? 'Nomme une carte (sauf le Pistolero).' : 'Annonce la carte de ton adversaire.',
    );
  }
  if (step.card === CARD.gunslinger) {
    emit(ctx, { type: 'guessNamed', seat, target: step.target, guess });
  }
  HANDLERS[step.card].resolve(ctx, { type: 'play', seat, card: step.card, guess }, [step.target]);
  afterEffect(ctx, seat);
}
