/** Consignes et résumés affichés pendant un coup. */
import { CARD, type Card } from '../../engine/cards.ts';
import type { Action, PlayerView, Seat } from '../../engine/types.ts';
import type { CellPurpose, ConfirmReason } from '../table/interaction.ts';
import { theCard, theCardValued } from './cards.ts';
import { joinFr } from './format.ts';

function nameOf(names: readonly string[], seat: Seat, me: Seat): string {
  return seat === me ? 'toi' : (names[seat] ?? `Joueur ${seat + 1}`);
}

/** Qui doit agir, vu par le joueur. */
export function statusText(view: PlayerView, names: readonly string[]): string {
  const me = view.seat;
  const step = view.step;
  const nm = (seat: Seat) => nameOf(names, seat, me);
  switch (step.kind) {
    case 'newRound':
      return 'Fin de la manche.';
    case 'gameOver':
      return 'Partie terminée.';
    case 'newTurn':
      return step.seat === me ? 'À toi de jouer.' : `Au tour de ${nm(step.seat)}…`;
    case 'play':
      return step.seat === me ? 'À toi de jouer.' : `${nm(step.seat)} joue…`;
    case 'guess':
      if (step.seat === me) return `Ivre ! Ta cible est ${nm(step.target)}.`;
      return step.target === me ? `${nm(step.seat)}, ivre, te vise…` : `${nm(step.seat)}, ivre, vise ${nm(step.target)}…`;
    case 'shoot':
      return step.seat === me ? `À toi de tirer sur ${nm(step.target)} !` : `${nm(step.seat)} tire sur ${nm(step.target)}…`;
    case 'duel': {
      const mine = step.attacker === me || step.defender === me;
      if (!mine) return `Duel : ${nm(step.attacker)} contre ${nm(step.defender)}…`;
      const opponent = step.attacker === me ? step.defender : step.attacker;
      return `Duel contre ${nm(opponent)} : en attente de son tir…`;
    }
    case 'hide':
      return step.seat === me ? 'Choisis ta planque.' : `${nm(step.seat)} se cache…`;
  }
}

const CELL_PROMPTS: Readonly<Record<CellPurpose, (count: number) => string>> = {
  hide: () => 'Touche la planque où tu te caches.',
  shoot: (k) => `Touche ${k} planques où tirer.`,
  dynamite: (k) => `Touche ${k} planques à piéger.`,
  serve: (k) => `Touche ${k} planques à servir.`,
  inspect: (k) => `Touche ${k} planques à inspecter.`,
};

export function cellsPrompt(purpose: CellPurpose, count: number): string {
  return CELL_PROMPTS[purpose](count);
}

/** Résumé du coup avant confirmation. */
export function confirmText(action: Action, reason: ConfirmReason, names: readonly string[], me: Seat): string {
  if (reason === 'loot') return 'Jouer le Magot te met hors jeu pour la manche. Vraiment ?';
  if (action.type === 'guess') return `Tu nommes ${theCardValued(action.guess)}.`;
  if (action.type !== 'play') return '';
  const card: Card = action.card;
  if (reason === 'drunk') {
    const later = card === CARD.gunslinger || card === CARD.duelist ? ' Tu nommeras la carte une fois la cible connue.' : '';
    return `Tu es ivre : ta cible sera tirée au hasard.${later}`;
  }
  if (reason === 'noTarget') return 'Aucune cible possible : la carte sera jouée sans effet.';
  const nm = (seat: Seat) => nameOf(names, seat, me);
  const target = action.target;
  switch (card) {
    case CARD.outlaw:
      return target === undefined ? '' : `Voler une pépite à ${nm(target)}.`;
    case CARD.gunslinger:
      return target === undefined || action.guess === undefined ? '' : `Viser ${nm(target)} en nommant ${theCardValued(action.guess)}.`;
    case CARD.bountyHunter:
      return target === undefined ? '' : `Contrat secret sur ${nm(target)}.`;
    case CARD.tracker:
      return `Regarder la carte de ${joinFr((action.targets ?? []).map(nm))}.`;
    case CARD.undertaker:
      return 'Devenir intouchable jusqu’à ton prochain tour.';
    case CARD.duelist:
      return target === undefined || action.guess === undefined
        ? ''
        : `Provoquer ${nm(target)} en duel en annonçant ${theCardValued(action.guess)}.`;
    case CARD.cheater:
      return target === undefined ? '' : `Échanger ta carte avec ${nm(target)}.`;
    default:
      return `Jouer ${theCard(card)}.`;
  }
}
