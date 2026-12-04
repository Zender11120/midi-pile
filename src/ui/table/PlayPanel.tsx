import type { Ref } from 'react';
import { CARD, type Card } from '../../engine/cards.ts';
import { trackerLookCount } from '../../engine/targeting.ts';
import type { Action, PlayerView, Seat } from '../../engine/types.ts';
import { CardFace } from '../components/CardView.tsx';
import { cardEffect, cardLabel } from '../text/cards.ts';
import { cellsText, nuggets } from '../text/format.ts';
import { cellsPrompt, confirmText } from '../text/prompts.ts';
import { EMPTY_DRAFT, toggleTarget, type Draft, type Interaction } from './interaction.ts';

export interface PlayPanelProps {
  view: PlayerView;
  names: readonly string[];
  interaction: Interaction;
  draft: Draft;
  onDraft: (draft: Draft) => void;
  /** Carte dont on lit l'effet hors de son tour. */
  info: Card | null;
  onInfo: (card: Card | null) => void;
  picked: number;
  onSend: (action: Action) => void;
  error: string | null;
}

function MyStatus({ view, names }: { view: PlayerView; names: readonly string[] }) {
  const me = view.players[view.seat];
  if (me === undefined) return null;
  const contracts = view.myContracts.filter((c) => !c.paid);
  return (
    <div className="me__status">
      <span className="me__name">Toi</span>
      <span className="nuggets" aria-label={nuggets(me.nuggets)}>
        {me.nuggets}
      </span>
      {!me.alive && view.round !== null && <span className="badge badge--out">Hors jeu</span>}
      {me.protected && <span className="badge badge--safe">Intouchable</span>}
      {me.drunk && (
        <span className="badge badge--drunk">Ivre{me.drunkReveal === null ? '' : ` · ${me.drunkReveal === 'high' ? 'haute' : 'basse'}`}</span>
      )}
      {contracts.map((c) => (
        <span key={c.target} className="badge badge--contract">
          📜 {names[c.target]}
        </span>
      ))}
      {view.myDynamite !== null && <span className="badge badge--dynamite">🧨 {cellsText(view.myDynamite)}</span>}
    </div>
  );
}

function Hand({ view, interaction, draft, onDraft, info, onInfo }: PlayPanelProps) {
  const choosing = view.step.kind === 'play' && interaction.kind !== 'wait' && interaction.kind !== 'duel';
  const selected = choosing ? draft.card : info;
  // Une fois la carte choisie, la main rapetisse pour laisser la place aux choix suivants.
  const size = choosing && draft.card !== null ? 'md' : 'lg';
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

function Step(props: PlayPanelProps) {
  const { view, names, interaction, draft, onDraft, onSend, picked } = props;
  const me = view.seat;
  const nm = (seat: Seat) => names[seat] ?? `Joueur ${seat + 1}`;
  switch (interaction.kind) {
    case 'card':
      return <p className="prompt">Choisis la carte à jouer.</p>;
    case 'mode': {
      const candidates = view.players.filter((p) => p.seat !== me && p.alive && !p.protected).length;
      const look = Math.max(1, trackerLookCount(candidates));
      return (
        <div className="choices" role="group" aria-label="Mode du Pisteur">
          <button type="button" className="button" onClick={() => onDraft({ ...draft, mode: 'look', targets: [] })}>
            Regarder {look === 1 ? 'la carte d’un joueur' : `la carte de ${look} joueurs`}
          </button>
          <button type="button" className="button" onClick={() => onDraft({ ...draft, mode: 'inspect', targets: [] })}>
            Inspecter {view.table.trackerInspects} planques
          </button>
        </div>
      );
    }
    case 'targets':
      return (
        <>
          <p className="prompt">{interaction.count === 1 ? 'Choisis ta cible.' : `Choisis ${interaction.count} joueurs.`}</p>
          <div className="choices" role="group" aria-label="Cibles">
            {interaction.candidates.map((seat) => (
              <button
                key={seat}
                type="button"
                className={`button button--chip${draft.targets.includes(seat) ? ' is-selected' : ''}`}
                aria-pressed={draft.targets.includes(seat)}
                onClick={() => onDraft(toggleTarget(draft, seat, interaction.count))}
              >
                {nm(seat)}
              </button>
            ))}
          </div>
        </>
      );
    case 'guess': {
      const verb = interaction.card === CARD.duelist ? `Annonce la carte de ${nm(interaction.target)}.` : `Nomme une carte chez ${nm(interaction.target)}.`;
      return (
        <>
          <p className="prompt">{verb}</p>
          <div className="guess-grid" role="group" aria-label="Cartes à nommer">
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
        </>
      );
    }
    case 'cells':
      return (
        <p className="prompt">
          {cellsPrompt(interaction.purpose, interaction.count)}{' '}
          {interaction.count > 1 && (
            <span className="progress">
              ({picked}/{interaction.count})
            </span>
          )}
        </p>
      );
    case 'confirm': {
      const danger = interaction.reason === 'loot';
      return (
        <>
          <p className={`prompt${danger ? ' prompt--danger' : ''}`}>{confirmText(interaction.action, interaction.reason, names, me)}</p>
          <div className="choices">
            <button
              type="button"
              className={`button button--primary${danger ? ' button--danger' : ''}`}
              onClick={() => onSend(interaction.action)}
            >
              {interaction.action.type === 'guess' ? 'Valider' : 'Jouer'}
            </button>
          </div>
        </>
      );
    }
    default:
      return null;
  }
}

/** Le bas de l'écran : mon état, ma main et la consigne du moment. */
export function PlayPanel(props: PlayPanelProps & { panelRef?: Ref<HTMLElement> }) {
  const { view, interaction, draft, onDraft, info, error } = props;
  const inPlay = view.step.kind === 'play' && interaction.kind !== 'wait';
  const shown = inPlay ? draft.card : info;
  const canGoBack = inPlay && draft.card !== null;
  return (
    <section className="me" aria-label="Ton jeu" ref={props.panelRef}>
      <MyStatus view={view} names={props.names} />
      {view.hand.length > 0 && <Hand {...props} />}
      <div className="panel">
        {shown !== null && view.hand.includes(shown) && <p className="effect">{cardEffect(shown, view.table)}</p>}
        <Step {...props} />
        {interaction.kind === 'wait' && view.hand.length > 0 && info === null && (
          <p className="hint">Touche une carte pour lire son effet.</p>
        )}
        {canGoBack && (
          <button type="button" className="link-button" onClick={() => onDraft(EMPTY_DRAFT)}>
            ↩ Changer de carte
          </button>
        )}
        {error !== null && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
