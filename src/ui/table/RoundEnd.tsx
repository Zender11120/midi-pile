import type { PlayerView, Seat } from '../../engine/types.ts';
import { CardFace } from '../components/CardView.tsx';
import { frenchSpaces, nuggets } from '../text/format.ts';
import { roundResultText } from '../text/journal.ts';

/** « +3 », « −1 » (vrai signe moins). */
export function signedNuggets(n: number): string {
  return n > 0 ? `+${n}` : `\u2212${-n}`;
}

/**
 * Les pépites de chacun, avec ce que la manche lui a rapporté ou coûté (victoire, prime, vol).
 * `highlight` : les vainqueurs (de la manche, ou de la partie).
 */
function Scores({ view, gains, highlight }: { view: PlayerView; gains: readonly number[] | null; highlight: readonly Seat[] }) {
  return (
    <table className="scores">
      {gains !== null && (
        <thead>
          <tr>
            <th scope="col">
              <span className="visually-hidden">Joueur</span>
            </th>
            <th scope="col">Manche</th>
            <th scope="col">Total</th>
          </tr>
        </thead>
      )}
      <tbody>
        {view.players.map((p) => {
          const gain = gains?.[p.seat] ?? 0;
          return (
            <tr key={p.seat} className={highlight.includes(p.seat) ? 'is-winner' : undefined}>
              <th scope="row">{p.seat === view.seat ? 'Toi' : p.name}</th>
              {gains !== null && (
                <td className={`scores__gain${gain > 0 ? ' is-up' : gain < 0 ? ' is-down' : ''}`}>{gain === 0 ? '' : signedNuggets(gain)}</td>
              )}
              <td>{nuggets(p.nuggets)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Cartes des survivants, puis la liste des joueurs hors jeu. */
function Hands({ view }: { view: PlayerView }) {
  const result = view.lastRound;
  if (result === null) return null;
  const nameOf = (seat: number) => (seat === view.seat ? 'Toi' : (view.players[seat]?.name ?? '?'));
  const survivors = view.players.filter((p) => (result.hands[p.seat] ?? []).length > 0);
  const out = view.players.filter((p) => (result.hands[p.seat] ?? []).length === 0);
  return (
    <>
      <ul className="revealed" aria-label="Cartes en main">
        {survivors.map((p) => (
          <li key={p.seat}>
            <span className="revealed__name">{nameOf(p.seat)}</span>
            {(result.hands[p.seat] ?? []).map((card, i) => (
              <CardFace key={i} card={card} size="sm" />
            ))}
          </li>
        ))}
      </ul>
      {out.length > 0 && <p className="out-list">Hors jeu&nbsp;: {out.map((p) => nameOf(p.seat)).join(', ')}.</p>}
    </>
  );
}

function Contracts({ view }: { view: PlayerView }) {
  const contracts = view.lastRound?.contracts ?? [];
  if (contracts.length === 0) return null;
  const nm = (seat: number) => (seat === view.seat ? 'toi' : (view.players[seat]?.name ?? '?'));
  return (
    <p className="contracts">
      Contrats&nbsp;:{' '}
      {contracts
        .map((c) => `${c.hunter === view.seat ? 'Toi' : nm(c.hunter)} → ${nm(c.target)}${c.paid ? ' (prime payée)' : ''}`)
        .join(' · ')}
    </p>
  );
}

export interface RoundEndProps {
  view: PlayerView;
  /** Pépites gagnées ou perdues par chacun pendant la manche (null : inconnues). */
  gains: readonly number[] | null;
}

export function RoundEnd({ view, gains, onNext, onJournal }: RoundEndProps & { onNext: () => void; onJournal: () => void }) {
  const result = view.lastRound;
  if (result === null) return null;
  const names = view.players.map((p) => p.name);
  return (
    <div className="overlay sheet-backdrop">
      <section className="sheet" role="dialog" aria-label={`Fin de la manche ${result.number}`}>
        <h2>{frenchSpaces(result.reason === 'midi' ? 'Midi !' : 'Dernier survivant')}</h2>
        <p className="sheet__lead">{frenchSpaces(roundResultText(result, view.seat, names))}</p>
        <Hands view={view} />
        <Contracts view={view} />
        <Scores view={view} gains={gains} highlight={result.winners} />
        <p className="hint">Objectif&nbsp;: {nuggets(view.table.targetNuggets)}.</p>
        <div className="choices sheet__footer">
          <button type="button" className="button" onClick={onJournal}>
            Journal
          </button>
          <button type="button" className="button button--primary" onClick={onNext}>
            Manche suivante
          </button>
        </div>
      </section>
    </div>
  );
}

export function GameOver({ view, gains, onReplay, onHome }: RoundEndProps & { onReplay: () => void; onHome: () => void }) {
  const winner = view.winner;
  const names = view.players.map((p) => p.name);
  const title = winner === view.seat ? 'Tu gagnes la partie !' : `${names[winner ?? 0] ?? '?'} gagne la partie.`;
  return (
    <div className="overlay sheet-backdrop">
      <section className="sheet" role="dialog" aria-label="Fin de la partie">
        <h2>{frenchSpaces(title)}</h2>
        {view.lastRound !== null && <p className="sheet__lead">{frenchSpaces(roundResultText(view.lastRound, view.seat, names))}</p>}
        <Hands view={view} />
        <Scores view={view} gains={gains} highlight={winner === null ? [] : [winner]} />
        <p className="hint">Objectif&nbsp;: {nuggets(view.table.targetNuggets)}.</p>
        <div className="choices sheet__footer">
          <button type="button" className="button" onClick={onHome}>
            Accueil
          </button>
          <button type="button" className="button button--primary" onClick={onReplay}>
            Rejouer
          </button>
        </div>
      </section>
    </div>
  );
}
