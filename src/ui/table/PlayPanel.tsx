/**
 * Le bas de l'écran : ma place (pépites, état, cartes jouées), ma main et la question du moment
 * (carte, mode, cible, carte nommée, confirmation). Les planques, elles, se touchent dans la rue.
 */
import { useEffect, useRef, useState } from 'react';
import { CARD, type Card } from '../../engine/cards.ts';
import { trackerLookCount } from '../../engine/targeting.ts';
import type { Action, PlayerView, Seat } from '../../engine/types.ts';
import { CardFace } from '../components/CardView.tsx';
import { cardEffect, cardLabel } from '../text/cards.ts';
import { cellNumber, frenchSpaces } from '../text/format.ts';
import { confirmText } from '../text/prompts.ts';
import { EMPTY_DRAFT, type Draft, type Interaction } from './interaction.ts';
import { DiscardChips, drunkRange, seatLabel } from './Seats.tsx';

export interface PlayPanelProps {
  view: PlayerView;
  names: readonly string[];
  interaction: Interaction;
  draft: Draft;
  onDraft: (draft: Draft) => void;
  /** Carte dont on lit l'effet hors de son tour. */
  info: Card | null;
  onInfo: (card: Card | null) => void;
  onSend: (action: Action) => void;
  /** Tape sur ma place : mes cartes jouées. */
  onSeat: (seat: Seat) => void;
  /** Je suis visé par le coup en cours. */
  aimed: boolean;
  error: string | null;
  /** D'autres joueurs vont jouer avant ma prochaine décision. */
  pending: boolean;
  /** Les fait jouer tout de suite. */
  onSkip: () => void;
}

/** Ma place, en bas de la table : une tape montre mes cartes jouées. */
function MySeat({ view, names, onSeat, aimed }: PlayPanelProps) {
  const me = view.players[view.seat];
  if (me === undefined) return null;
  const contracts = view.myContracts.filter((c) => !c.paid);
  const classes = ['me__seat'];
  if (view.round?.current === view.seat && view.step.kind !== 'newRound' && view.step.kind !== 'gameOver') classes.push('is-current');
  if (aimed) classes.push('is-aimed');
  return (
    <button type="button" className={classes.join(' ')} data-seat={view.seat} aria-label={seatLabel(me, view)} onClick={() => onSeat(view.seat)}>
      <span className="me__name">Toi</span>
      <span className="nuggets">{me.nuggets}</span>
      {!me.alive && view.round !== null && <span className="badge badge--out">Hors jeu</span>}
      {me.protected && <span className="badge badge--safe">🛡️ Intouchable</span>}
      {me.drunk && <span className="badge badge--drunk">🥃 Ivre{me.drunkReveal === null ? '' : ` · ${drunkRange(me.drunkReveal)}`}</span>}
      {contracts.map((c) => (
        <span key={c.target} className="badge badge--contract">
          📜 {names[c.target]}
        </span>
      ))}
      {view.myDynamite !== null && (
        <span className="badge badge--dynamite">
          🧨{' '}
          {[...view.myDynamite]
            .sort((a, b) => a - b)
            .map(cellNumber)
            .join(', ')}
        </span>
      )}
      {aimed && <span className="mark-icon mark-icon--aim">🎯</span>}
      <DiscardChips player={me} />
    </button>
  );
}

function Hand({ view, interaction, draft, onDraft, info, onInfo }: PlayPanelProps) {
  const choosing = view.step.kind === 'play' && interaction.kind !== 'wait' && interaction.kind !== 'duel';
  const selected = choosing ? draft.card : info;
  // Une fois la carte choisie, la main rapetisse pour laisser la place aux choix suivants.
  const size = choosing && draft.card !== null ? 'sm' : 'md';
  return (
    <div className="hand" role="group" aria-label="Ta main">
      {view.hand.map((card, i) => {
        const isSelected = selected === card && view.hand.indexOf(card) === i;
        return (
          <button
            key={`${i}-${card}`}
            type="button"
            className={`hand__card${isSelected ? ' is-selected' : ''}`}
            aria-label={cardLabel(card)}
            aria-pressed={isSelected}
            onClick={() => {
              if (choosing) onDraft({ ...EMPTY_DRAFT, card });
              else onInfo(info === card ? null : card);
            }}
          >
            <CardFace card={card} size={size} />
          </button>
        );
      })}
    </div>
  );
}

/** La question du moment, en une phrase (null : rien à demander ici). */
function promptText({ view, names, interaction, draft }: PlayPanelProps): string | null {
  const nm = (seat: Seat) => names[seat] ?? `Joueur ${seat + 1}`;
  switch (interaction.kind) {
    case 'startTurn':
      return 'Pioche quand tu veux pour commencer ton tour.';
    case 'card':
      return 'Choisis la carte à jouer.';
    case 'mode':
      return 'Que fait ton Pisteur ?';
    case 'targets': {
      // Les cibles se touchent autour de la table, comme les planques dans la rue.
      if (interaction.count === 1) return 'Touche ta cible, autour de la table.';
      const chosen = draft.targets.filter((t) => interaction.candidates.includes(t)).length;
      return `Touche ${interaction.count} joueurs, autour de la table. (${chosen}/${interaction.count})`;
    }
    case 'guess':
      return interaction.card === CARD.duelist ? `Annonce la carte de ${nm(interaction.target)}.` : `Nomme une carte chez ${nm(interaction.target)}.`;
    case 'cells':
      return '↑ Touche la rue.';
    case 'confirm':
      return confirmText(interaction.action, interaction.reason, names, view.seat);
    default:
      return null;
  }
}

/** Le coup en cours peut encore changer de carte. */
function canChangeCard({ view, interaction, draft }: PlayPanelProps): boolean {
  return view.step.kind === 'play' && interaction.kind !== 'wait' && draft.card !== null;
}

/** Bouton « Changer de carte » : retour au choix de la carte. */
function BackButton({ onDraft }: PlayPanelProps) {
  return (
    <button type="button" className="link-button" onClick={() => onDraft(EMPTY_DRAFT)}>
      ↩ Changer de carte
    </button>
  );
}

/**
 * Les boutons du moment, en bas du panneau : piocher, mode du Pisteur, confirmation (les cibles se
 * touchent sur la table, les planques dans la rue).
 */
function Choices(props: PlayPanelProps) {
  const { view, interaction, draft, onDraft, onSend } = props;
  switch (interaction.kind) {
    case 'startTurn':
      return (
        <div className="choices">
          <button type="button" className="button button--primary" onClick={() => onSend(interaction.action)}>
            Piocher
          </button>
        </div>
      );
    case 'mode': {
      const candidates = view.players.filter((p) => p.seat !== view.seat && p.alive && !p.protected).length;
      const look = Math.max(1, trackerLookCount(candidates));
      return (
        <div className="choices choices--split" role="group" aria-label="Mode du Pisteur">
          <button type="button" className="button" onClick={() => onDraft({ ...draft, mode: 'look', targets: [] })}>
            Regarder {look === 1 ? 'la carte d’un joueur' : `la carte de ${look} joueurs`}
          </button>
          <button type="button" className="button" onClick={() => onDraft({ ...draft, mode: 'inspect', targets: [] })}>
            Inspecter {view.table.trackerInspects} planques
          </button>
        </div>
      );
    }
    case 'confirm': {
      const danger = interaction.reason === 'loot';
      // « Changer de carte » rejoint le bouton qui joue : les deux réponses possibles, côte à côte.
      const back = canChangeCard(props);
      return (
        <div className={`choices${back ? ' choices--back' : ''}`}>
          {back && <BackButton {...props} />}
          <button
            type="button"
            className={`button button--primary${danger ? ' button--danger' : ''}`}
            onClick={() => onSend(interaction.action)}
          >
            {interaction.action.type === 'guess' ? 'Valider' : 'Jouer'}
          </button>
        </div>
      );
    }
    default:
      return null;
  }
}

/** Les cartes à nommer (Pistolero) ou à annoncer (Duelliste). */
function GuessGrid(props: PlayPanelProps) {
  return props.interaction.kind === 'guess' ? <GuessCards {...props} /> : null;
}

/**
 * La grille elle-même. Sur un écran très bas, elle dépasserait sous le bas de l'écran : à son
 * arrivée, la table défile juste assez pour la montrer en entier (rien ne bouge si elle tient).
 */
function GuessCards({ interaction, draft, onDraft }: PlayPanelProps) {
  const grid = useRef<HTMLDivElement>(null);
  useEffect(() => {
    grid.current?.scrollIntoView?.({ block: 'nearest' });
  }, []);
  if (interaction.kind !== 'guess') return null;
  return (
    <div className="guess-grid" role="group" aria-label="Cartes à nommer" ref={grid}>
      {interaction.allowed.map((card) => (
        <button
          key={card}
          type="button"
          className="guess-grid__card"
          aria-label={cardLabel(card)}
          onClick={() => onDraft({ ...draft, guess: card })}
        >
          <CardFace card={card} size="sm" />
        </button>
      ))}
    </div>
  );
}

/**
 * L'effet de la carte choisie. `compact` : 3 lignes, une tape le déplie ou le replie ; pendant La
 * Planque (la place va aux planques), au choix du mode du Pisteur (les boutons disent les deux
 * choix) et à la confirmation (la consigne dit déjà le coup).
 */
function Effect({ text, compact }: { text: string; compact: boolean }) {
  const [open, setOpen] = useState(false);
  if (!compact) return <p className="effect">{text}</p>;
  return (
    <button type="button" className="effect effect--toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
      <span className="effect__text">{text}</span>
    </button>
  );
}

/** Le bas de l'écran : ma place, ma main et la question du moment. */
export function PlayPanel(props: PlayPanelProps) {
  const { view, interaction, draft, info, error } = props;
  const inPlay = view.step.kind === 'play' && interaction.kind !== 'wait';
  const shown = inPlay ? draft.card : info;
  const compact = interaction.kind === 'cells' || interaction.kind === 'mode' || interaction.kind === 'confirm';
  // À la confirmation, « Changer de carte » est en bas, à côté du bouton qui joue.
  const backHere = canChangeCard(props) && interaction.kind !== 'confirm';
  const prompt = promptText(props);
  const danger = interaction.kind === 'confirm' && interaction.reason === 'loot';
  // Éliminé : rien à faire jusqu'à la manche suivante, sauf regarder… ou passer.
  const out = interaction.kind === 'wait' && view.round !== null && view.players[view.seat]?.alive === false;
  const actions =
    interaction.kind === 'startTurn' || interaction.kind === 'mode' || interaction.kind === 'confirm' || (out && props.pending) || error !== null;
  return (
    <section className="me" aria-label="Ton jeu">
      <MySeat {...props} />
      <div className="me__play">
        {view.hand.length > 0 && <Hand {...props} />}
        <div className="me__text">
          {prompt !== null && <p className={`prompt${danger ? ' prompt--danger' : ''}`}>{frenchSpaces(prompt)}</p>}
          {/* Pour nommer une carte, la grille prend la place : l'effet a été lu juste avant. */}
          {shown !== null && view.hand.includes(shown) && interaction.kind !== 'guess' && (
            <Effect key={shown} text={frenchSpaces(cardEffect(shown, view.table))} compact={compact} />
          )}
          {interaction.kind === 'wait' && view.hand.length > 0 && info === null && (
            <p className="hint">Touche une carte pour lire son effet, un joueur pour voir ses cartes jouées.</p>
          )}
          {out && <p className="prompt">Tu es hors jeu pour cette manche&nbsp;: les autres la finissent sans toi.</p>}
          {backHere && <BackButton {...props} />}
        </div>
      </div>
      <GuessGrid {...props} />
      {/* L'action du moment reste à l'écran : quand la table défile (petit écran), elle se colle en bas. */}
      {actions && (
        <div className="me__actions">
          {error !== null && (
            <p className="error" role="alert">
              {frenchSpaces(error)}
            </p>
          )}
          <Choices {...props} />
          {out && props.pending && (
            <div className="choices">
              <button type="button" className="button button--primary" onClick={props.onSkip}>
                Voir la fin de la manche ⏩
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
