/**
 * Phrases du journal, du point de vue du joueur (« Tu joues… », « Doc joue… »). Les phrases
 * évitent les accords au masculin ou au féminin sur les joueurs (« hors jeu », « intouchable »,
 * « ivre ») : on ne connaît le genre ni du joueur ni des bots.
 */
import { RULES } from '../../config/players.ts';
import { CARD } from '../../engine/cards.ts';
import type { GameEvent, RoundResult, Seat } from '../../engine/types.ts';
import { cardLabel, highLowText, theCard, theCardValued } from './cards.ts';
import { capitalize, cardsOfText, cellNumber, cellsText, joinFr, ms, nuggets } from './format.ts';

/** Ton de la ligne, pour la mise en forme. */
export type Tone = 'turn' | 'info' | 'good' | 'bad' | 'round';

export interface JournalLine {
  text: string;
  tone: Tone;
}

interface Speaker {
  me: Seat;
  names: readonly string[];
}

function name(sp: Speaker, seat: Seat): string {
  return sp.names[seat] ?? `Joueur ${seat + 1}`;
}

/** Complément : « toi » ou le nom. */
function obj(sp: Speaker, seat: Seat): string {
  return seat === sp.me ? 'toi' : name(sp, seat);
}

/** Sujet et verbe conjugués : « Tu joues » / « Doc joue ». */
function says(sp: Speaker, seat: Seat, mine: string, theirs: string): string {
  return seat === sp.me ? `Tu ${mine}` : `${name(sp, seat)} ${theirs}`;
}

/** « ta dynamite » / « la dynamite de Doc ». */
function dynamiteOf(sp: Speaker, owner: Seat): string {
  return owner === sp.me ? 'ta dynamite' : `la dynamite de ${name(sp, owner)}`;
}

/** Vainqueurs avec le verbe accordé : « Tu gagnes », « Doc et toi gagnez », « Doc et Mustang gagnent ». */
function winnersSay(sp: Speaker, winners: readonly Seat[], verb: { s1: string; s3: string; p2: string; p3: string }): string {
  const others = winners.filter((w) => w !== sp.me).map((w) => name(sp, w));
  const mine = winners.includes(sp.me);
  if (mine && others.length === 0) return `Tu ${verb.s1}`;
  if (mine) return `${joinFr([...others, 'toi'])} ${verb.p2}`;
  return `${joinFr(others)} ${others.length > 1 ? verb.p3 : verb.s3}`;
}

const WIN = { s1: 'gagnes', s3: 'gagne', p2: 'gagnez', p3: 'gagnent' };

export function roundResultText(result: RoundResult, me: Seat, names: readonly string[]): string {
  const sp: Speaker = { me, names };
  const gain = `(+${nuggets(RULES.roundWinNuggets)})`;
  const holder = result.outlawHolder;
  if (result.capture && holder !== null) {
    const caught = holder === me ? 'en te capturant : tu gardais le Hors-la-loi' : `en capturant ${name(sp, holder)}, qui gardait le Hors-la-loi`;
    return `${winnersSay(sp, result.winners, WIN)} la manche ${caught} ${gain}.`;
  }
  if (holder !== null && result.reason === 'midi') {
    return `${winnersSay(sp, result.winners, WIN)} la manche avec le Hors-la-loi ${gain}.`;
  }
  if (result.reason === 'lastStanding') {
    return `${winnersSay(sp, result.winners, WIN)} la manche : dernier survivant ${gain}.`;
  }
  return `${winnersSay(sp, result.winners, WIN)} la manche ${gain}.`;
}

/** « ta carte et celle de Doc », « la carte de Doc et celle de Mustang ». */
function lookedText(sp: Speaker, targets: readonly Seat[]): string {
  const others = targets.filter((t) => t !== sp.me).map((t) => name(sp, t));
  if (!targets.includes(sp.me)) return cardsOfText(others);
  return joinFr(['ta carte', ...others.map((n) => `celle de ${n}`)]);
}

function playedText(sp: Speaker, e: Extract<GameEvent, { type: 'played' }>): string {
  const me = sp.me;
  const seat = e.seat;
  const drunk = e.drunk === true;
  const head = drunk
    ? seat === me
      ? `Ivre, tu joues ${theCard(e.card)}`
      : `${name(sp, seat)}, ivre, joue ${theCard(e.card)}`
    : says(sp, seat, `joues ${theCard(e.card)}`, `joue ${theCard(e.card)}`);
  const target = e.target;
  switch (e.card) {
    case CARD.outlaw:
      return target === undefined ? `${head}.` : `${head} contre ${obj(sp, target)}.`;
    case CARD.gunslinger:
      if (target === undefined) return `${head}.`;
      return e.guess === undefined
        ? `${head} sur ${obj(sp, target)}.`
        : `${head} sur ${obj(sp, target)} et ${seat === me ? 'nommes' : 'nomme'} ${theCard(e.guess)}.`;
    case CARD.bountyHunter:
      return `${head} : contrat secret.`;
    case CARD.dynamiter:
      return `${head} : une dynamite est posée.`;
    case CARD.tracker:
      if (e.mode === 'inspect') return `${head} et ${seat === me ? 'inspectes' : 'inspecte'} des planques.`;
      if (e.targets === undefined || e.targets.length === 0) return `${head}.`;
      return `${head} et ${seat === me ? 'regardes' : 'regarde'} ${lookedText(sp, e.targets)}.`;
    case CARD.barman:
      return `${head} et ${seat === me ? 'sers' : 'sert'} une tournée.`;
    case CARD.undertaker:
      return `${head} : intouchable jusqu’à ${seat === me ? 'ton' : 'son'} prochain tour.`;
    case CARD.duelist:
      if (target === undefined) return `${head}.`;
      if (target === me) return `${head} et te provoque en duel !`;
      return `${head} et ${seat === me ? 'provoques' : 'provoque'} ${name(sp, target)} en duel.`;
    case CARD.cheater:
      if (target === undefined) return `${head}.`;
      return `${head} et ${seat === me ? 'échanges ta' : 'échange sa'} carte avec ${obj(sp, target)}.`;
    case CARD.loot:
      return `${head} !`;
  }
}

function causeText(cause: 'shot' | 'loot' | 'duel'): string {
  return cause === 'shot' ? 'tir du Pistolero' : cause === 'loot' ? 'Magot défaussé' : 'duel perdu';
}

/**
 * Ligne du journal pour un événement, ou null s'il ne mérite pas d'être affiché. `inContext` : la
 * ligne suit son coup sur la table (explosion, duel, tir), qui en dit déjà la cause ; seule la cause
 * qui apprend quelque chose reste (un Magot défaussé sous une explosion).
 */
export function describeEvent(e: GameEvent, me: Seat, names: readonly string[], inContext = false): JournalLine | null {
  const sp: Speaker = { me, names };
  const line = (text: string, tone: Tone = 'info'): JournalLine => ({ text, tone });
  switch (e.type) {
    case 'roundStarted': {
      const start = e.starter === me ? 'tu commences' : `${name(sp, e.starter)} commence`;
      const faceUp = e.faceUp.length > 0 ? ` Cartes retirées face visible : ${e.faceUp.map((c) => cardLabel(c)).join(', ')}.` : '';
      return line(`Manche ${e.round} : ${start}.${faceUp}`, 'round');
    }
    case 'dealt':
      return line(`Tu reçois ${theCardValued(e.card)}.`);
    case 'placed':
      return line(`Ta planque de départ : planque ${cellNumber(e.cell)}.`);
    case 'turnStarted':
      return line(e.seat === me ? 'À ton tour.' : `Tour de ${name(sp, e.seat)}.`, 'turn');
    case 'protectionEnded':
      return line(e.seat === me ? 'Tu n’es plus intouchable.' : `${name(sp, e.seat)} n’est plus intouchable.`);
    case 'drew':
      return null;
    case 'drewCard':
      return line(`Tu pioches ${theCardValued(e.card)}.`);
    case 'played':
      return line(playedText(sp, e));
    case 'noEffect':
      return line('Aucune cible possible : la carte est jouée sans effet.');
    case 'drunkAim': {
      const drawn = e.targets.length > 1 ? 'Cibles tirées' : 'Cible tirée';
      return line(`${drawn} au hasard : ${joinFr(e.targets.map((t) => obj(sp, t)))}.`);
    }
    case 'guessNamed':
      return line(`${says(sp, e.seat, 'nommes', 'nomme')} ${theCard(e.guess)} chez ${obj(sp, e.target)}.`);
    case 'stole':
      if (e.amount === 0) {
        return line(e.victim === me ? 'Tu n’as aucune pépite à voler.' : `${name(sp, e.victim)} n’a aucune pépite à voler.`);
      }
      if (e.victim === me) return line(`${name(sp, e.thief)} te vole ${nuggets(e.amount)}.`, 'bad');
      return line(`${says(sp, e.thief, 'voles', 'vole')} ${nuggets(e.amount)} à ${name(sp, e.victim)}.`, e.thief === me ? 'good' : 'info');
    case 'shotsGranted':
      return line(`Tu as ${e.shots} tirs.`);
    case 'shotsFired':
      return line(`Tu tires sur ${cellsText(e.cells)}.`);
    case 'shotResult':
      if (e.outcome === 'miss') return line('Raté !', e.shooter === me ? 'bad' : e.target === me ? 'good' : 'info');
      if (e.outcome === 'kill') {
        return line('Touché, et la carte nommée était la bonne !', e.shooter === me ? 'good' : e.target === me ? 'bad' : 'info');
      }
      if (e.target === me) return line(`Touché ! Mauvaise carte : ${name(sp, e.shooter)} voit ta carte.`, 'bad');
      if (e.shooter === me) return line('Touché ! Mauvaise carte : tu vois sa carte.', 'good');
      return line(`Touché ! Mauvaise carte : ${name(sp, e.shooter)} voit la carte de ${name(sp, e.target)}.`);
    case 'cardSeen':
      return line(`${name(sp, e.target)} a ${theCardValued(e.card)}.`, 'good');
    case 'contractSigned':
      return line(`Contrat signé sur ${name(sp, e.target)}.`);
    case 'dynamitePlanted':
      return line(`Ta dynamite piège ${cellsText(e.cells)}.`);
    case 'dynamiteExploded': {
      const boom = `${capitalize(dynamiteOf(sp, e.owner))} explose sur ${cellsText(e.cells)}`;
      const victims = e.victims.map((v) => obj(sp, v));
      const text =
        victims.length === 0 ? `${boom} : personne dans la zone.` : `${boom}. ${victims.length > 1 ? 'Victimes' : 'Victime'} : ${joinFr(victims)}.`;
      return line(text, e.victims.includes(me) ? 'bad' : 'info');
    }
    case 'dynamiteDefused':
      return line(`${says(sp, e.by, 'désamorces', 'désamorce')} ${dynamiteOf(sp, e.owner)}.`, e.owner === me ? 'bad' : 'info');
    case 'dynamiteRemoved':
      return line(`${capitalize(dynamiteOf(sp, e.owner))} est retirée.`);
    case 'inspected':
      return line(`Tu inspectes ${cellsText(e.cells)}.`);
    case 'served':
      return line(`Tu sers ${cellsText(e.cells)}.`);
    case 'gotDrunk':
      return line(`${says(sp, e.seat, 'es ivre', 'est ivre')} : carte ${highLowText(e.high)}.`, e.seat === me ? 'bad' : 'info');
    case 'duelGuess':
      return line(`Tu annonces ${theCard(e.guess)}.`);
    case 'reacted':
      return line(e.seat === me ? 'Tu as dégainé.' : `${name(sp, e.seat)} a dégainé.`);
    case 'duelTimes': {
      const part = (seat: Seat, time: number | null, timedOut: boolean) =>
        `${seat === me ? 'toi' : name(sp, seat)} ${time === null ? 'faux départ' : ms(time)}${timedOut ? ' (médiane)' : ''}`;
      return line(`Temps du duel : ${part(e.attacker, e.times[0], e.timedOut[0])}, ${part(e.defender, e.times[1], e.timedOut[1])}.`);
    }
    case 'duelResult': {
      if (e.loser === null) return line('Duel sans perdant.');
      const winner = e.loser === e.attacker ? e.defender : e.attacker;
      if (winner === me) return line(`Tu gagnes le duel contre ${name(sp, e.loser)}.`, 'good');
      if (e.loser === me) return line(`${name(sp, winner)} gagne le duel contre toi.`, 'bad');
      return line(`${name(sp, winner)} gagne le duel contre ${name(sp, e.loser)}.`);
    }
    case 'cardsSwapped':
      if (e.seat === me) {
        return line(`Échange avec ${name(sp, e.target)} : tu reçois ${theCardValued(e.seatGot)} et donnes ${theCardValued(e.targetGot)}.`);
      }
      return line(`Échange avec ${name(sp, e.seat)} : tu reçois ${theCardValued(e.targetGot)} et donnes ${theCardValued(e.seatGot)}.`);
    case 'forcedDiscard': {
      const why = inContext ? '' : e.cause === 'dynamite' ? ' à cause de la dynamite' : ' après le duel';
      return line(`${says(sp, e.seat, 'défausses', 'défausse')} ${theCardValued(e.card)}${why}.`, e.seat === me ? 'bad' : 'info');
    }
    case 'nothingToDraw':
      return line(`${says(sp, e.seat, 'gardes ta', 'garde sa')} carte : plus rien à piocher.`);
    case 'redrew':
      if (e.seat === me) return null;
      return line(`${name(sp, e.seat)} pioche une nouvelle carte${e.from === 'setAside' ? ' (la carte retirée)' : ''}.`);
    case 'redrewCard':
      return line(`Tu pioches ${theCardValued(e.card)}.`);
    case 'eliminated': {
      const revealed = e.revealed.length > 0 ? ` Carte révélée : ${e.revealed.map((c) => cardLabel(c)).join(', ')}.` : '';
      const why = inContext && e.cause !== 'loot' ? '' : ` (${causeText(e.cause)})`;
      return line(
        `${says(sp, e.seat, 'es hors jeu', 'est hors jeu')} pour la manche${why}.${revealed}`,
        e.seat === me ? 'bad' : 'info',
      );
    }
    case 'bountyPaid': {
      const whose = e.target === me ? 'ton élimination' : `l’élimination de ${name(sp, e.target)}`;
      return line(
        `Prime : ${e.hunter === me ? 'tu touches' : `${name(sp, e.hunter)} touche`} ${nuggets(e.amount)} pour ${whose}.`,
        e.hunter === me ? 'good' : 'info',
      );
    }
    case 'hidden':
      return e.seat === me ? null : line(`${name(sp, e.seat)} se cache.`);
    case 'hideoutChosen':
      return line(`Tu te caches en planque ${cellNumber(e.cell)}.`);
    case 'roundEnded': {
      const prefix = e.result.reason === 'midi' ? 'Midi ! ' : '';
      return line(`${prefix}${roundResultText(e.result, me, names)}`, 'round');
    }
    case 'gameEnded':
      return e.winner === me
        ? line(`Tu gagnes la partie avec ${nuggets(e.nuggets[e.winner] ?? 0)} !`, 'round')
        : line(`${name(sp, e.winner)} gagne la partie avec ${nuggets(e.nuggets[e.winner] ?? 0)}.`, 'round');
  }
}
