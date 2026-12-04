/** Textes des cartes pour l'interface : nom avec article, emoji, effet selon la table. */
import { RULES, type TableSetup } from '../../config/players.ts';
import { CARD, CARD_NAME_FR, type Card } from '../../engine/cards.ts';
import { nuggets } from './format.ts';

/** Emoji de chaque rôle (assets autorisés : emoji). */
export const CARD_EMOJI: Readonly<Record<Card, string>> = {
  0: '🎭',
  1: '🔫',
  2: '📜',
  3: '🧨',
  4: '👣',
  5: '🥃',
  6: '⚰️',
  7: '🤠',
  8: '🃏',
  9: '💰',
};

/** Nom court, pour les petites cartes. */
export const CARD_SHORT_FR: Readonly<Record<Card, string>> = {
  0: 'Hors-la-loi',
  1: 'Pistolero',
  2: 'Chasseur',
  3: 'Dynamite',
  4: 'Pisteur',
  5: 'Barman',
  6: 'Croque-mort',
  7: 'Duelliste',
  8: 'Tricheur',
  9: 'Magot',
};

/** « Barman (5) ». */
export function cardLabel(card: Card): string {
  return `${CARD_NAME_FR[card]} (${card})`;
}

/** « le Barman », « le Magot ». */
export function theCard(card: Card): string {
  return card === CARD.loot ? 'le Magot' : `le ${CARD_NAME_FR[card]}`;
}

/** « le Barman (5) ». */
export function theCardValued(card: Card): string {
  return `${theCard(card)} (${card})`;
}

const HIGH = `haute (${RULES.highCardMin} à 9)`;
const LOW = `basse (0 à ${RULES.highCardMin - 1})`;

export function highLowText(high: boolean): string {
  return high ? HIGH : LOW;
}

/** Effet de la carte, avec les chiffres de la table en cours. */
export function cardEffect(card: Card, table: TableSetup): string {
  switch (card) {
    case CARD.outlaw:
      return `Gardé jusqu’à Midi : tu gagnes la manche, sauf si un Chasseur de primes vivant a un contrat sur toi. Joué : vole ${nuggets(RULES.outlawSteal)} à un joueur.`;
    case CARD.gunslinger:
      return `Nomme une carte (sauf le Pistolero) chez un joueur, puis tire : sur ${table.shotsRightGuess} planques si tu as nommé sa carte, sur ${table.shotsWrongGuess} sinon. Sa planque est touchée ? Bonne carte : il est éliminé. Mauvaise carte : tu vois sa carte.`;
    case CARD.bountyHunter:
      return `Contrat secret sur un joueur : +${nuggets(RULES.bountyNuggets)} s’il est éliminé pendant la manche. S’il garde le Hors-la-loi jusqu’à Midi et que tu es en vie, c’est toi qui gagnes la manche.`;
    case CARD.dynamiter:
      return `Piège en secret ${table.dynamiteZone} planques. Au début de ton prochain tour, elles explosent : chaque autre joueur non protégé caché là défausse sa carte et en pioche une.`;
    case CARD.tracker:
      return `Au choix : regarde la carte de 2 joueurs, ou inspecte ${table.trackerInspects} planques pour désamorcer la dynamite d’un autre joueur.`;
    case CARD.barman:
      return `Sers ${table.barmanServes} planques : chaque adversaire non protégé caché là devient ivre. Il révèle si sa carte est ${HIGH} ou ${LOW}, et sa prochaine carte ciblée visera un adversaire au hasard.`;
    case CARD.undertaker:
      return 'Tu es intouchable, dynamite comprise, jusqu’à ton prochain tour.';
    case CARD.duelist:
      return `Dégainé contre un joueur : annonce sa carte, puis chacun tape au signal. Score : ton temps, moins ${RULES.duel.msPerCardValue} ms par point de ta carte gardée, moins ${RULES.duel.rightGuessBonusMs} ms si ton annonce est juste. Le plus petit score gagne. Le perdant est ${table.duelLoser === 'eliminated' ? 'éliminé' : 'blessé : il défausse sa carte et en pioche une'}.`;
    case CARD.cheater:
      return 'Échange ta carte avec celle d’un joueur.';
    case CARD.loot:
      return 'Qui le défausse, pour n’importe quelle raison, est éliminé. C’est la plus forte carte à Midi.';
  }
}
