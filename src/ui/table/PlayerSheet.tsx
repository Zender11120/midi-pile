/** Fiche d'un joueur, ouverte d'une tape sur sa place : son état et les cartes qu'il a jouées. */
import { RULES } from '../../config/players.ts';
import type { PlayerView, PublicPlayer, Seat } from '../../engine/types.ts';
import { CardFace } from '../components/CardView.tsx';
import { cardLabel, highLowText } from '../text/cards.ts';
import { cellsText, frenchSpaces, nuggets } from '../text/format.ts';
import { displayName } from './Seats.tsx';

/** Ce qu'on sait de l'état d'un joueur, en phrases courtes. */
export function playerFacts(player: PublicPlayer, view: PlayerView): string[] {
  const mine = player.seat === view.seat;
  const facts: string[] = [];
  if (view.round === null) return facts;
  if (!player.alive) {
    facts.push('Hors jeu pour la manche.');
  } else if (!mine) {
    facts.push(`${player.handCount} carte${player.handCount > 1 ? 's' : ''} en main.`);
  }
  if (player.protected) facts.push(`Intouchable jusqu’à ${mine ? 'ton' : 'son'} prochain tour.`);
  if (player.drunk) {
    const card = player.drunkReveal === null ? '' : ` : ${mine ? 'ta' : 'sa'} carte est ${highLowText(player.drunkReveal === 'high')}`;
    facts.push(`Ivre${card}. ${mine ? 'Ta' : 'Sa'} prochaine carte ciblée visera un adversaire au hasard.`);
  }
  if (mine && view.myDynamite !== null) {
    facts.push(`Ta dynamite piège ${cellsText(view.myDynamite)} : elle explosera au début de ton prochain tour.`);
  } else if (player.pendingDynamite) {
    facts.push('Une dynamite posée : elle explosera au début de son prochain tour.');
  }
  if (mine) {
    for (const c of view.myContracts.filter((x) => !x.paid)) {
      const target = view.players[c.target]?.name ?? '?';
      facts.push(`Ton contrat sur ${target} : +${nuggets(RULES.bountyNuggets)} à son élimination.`);
    }
  } else if (view.myContracts.some((c) => c.target === player.seat && !c.paid)) {
    facts.push(`Ton contrat : +${nuggets(RULES.bountyNuggets)} à son élimination.`);
  }
  return facts;
}

export function PlayerSheet({ view, seat, onClose }: { view: PlayerView; seat: Seat; onClose: () => void }) {
  const player = view.players[seat];
  if (player === undefined) return null;
  const mine = seat === view.seat;
  const name = displayName(player, view);
  const facts = playerFacts(player, view);
  return (
    <div className="overlay sheet-backdrop" onClick={onClose}>
      <section
        className="sheet"
        role="dialog"
        aria-label={mine ? 'Tes cartes jouées' : `Cartes jouées par ${name}`}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="sheet__header">
          <h2>{name}</h2>
          <button type="button" className="link-button" onClick={onClose}>
            Fermer
          </button>
        </header>
        <p className="sheet__lead">
          <span className="nuggets">{nuggets(player.nuggets)}</span>
        </p>
        {facts.length > 0 && (
          <ul className="facts">
            {facts.map((fact) => (
              <li key={fact}>{frenchSpaces(fact)}</li>
            ))}
          </ul>
        )}
        <h3 className="sheet__title">Cartes jouées pendant la manche</h3>
        {player.discards.length === 0 ? (
          <p className="hint">Aucune carte pour l’instant.</p>
        ) : (
          <>
            <ol className="discard-pile" aria-label={mine ? 'Tes cartes jouées' : `Cartes de ${name}`}>
              {player.discards.map((card, i) => (
                <li key={i} aria-label={cardLabel(card)}>
                  <CardFace card={card} size="md" />
                </li>
              ))}
            </ol>
            <p className="hint">De la première à la dernière, cartes perdues comprises (dynamite, duel, élimination).</p>
          </>
        )}
      </section>
    </div>
  );
}
