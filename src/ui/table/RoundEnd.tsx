import type { PlayerView } from '../../engine/types.ts';
import { CardFace } from '../components/CardView.tsx';
import { nuggets } from '../text/format.ts';
import { roundResultText } from '../text/journal.ts';

function Scores({ view }: { view: PlayerView }) {
  const winners = view.lastRound?.winners ?? [];
  return (
    <table className="scores">
      <tbody>
        {view.players.map((p) => (
          <tr key={p.seat} className={winners.includes(p.seat) ? 'is-winner' : undefined}>
            <th scope="row">{p.seat === view.seat ? 'Toi' : p.name}</th>
            <td>{nuggets(p.nuggets)}</td>
          </tr>
        ))}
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
      {out.length > 0 && <p className="out-list">Hors jeu : {out.map((p) => nameOf(p.seat)).join(', ')}.</p>}
    </>
  );
}

function Contracts({ view }: { view: PlayerView }) {
  const contracts = view.lastRound?.contracts ?? [];
  if (contracts.length === 0) return null;
  const nm = (seat: number) => (seat === view.seat ? 'toi' : (view.players[seat]?.name ?? '?'));
  return (
    <p className="contracts">
      Contrats :{' '}
      {contracts
        .map((c) => `${c.hunter === view.seat ? 'Toi' : nm(c.hunter)} → ${nm(c.target)}${c.paid ? ' (prime payée)' : ''}`)
        .join(' · ')}
    </p>
  );
}

export function RoundEnd({ view, onNext, onJournal }: { view: PlayerView; onNext: () => void; onJournal: () => void }) {
  const result = view.lastRound;
  if (result === null) return null;
  const names = view.players.map((p) => p.name);
  return (
    <div className="overlay sheet-backdrop">
      <section className="sheet" role="dialog" aria-label={`Fin de la manche ${result.number}`}>
        <h2>{result.reason === 'midi' ? 'Midi !' : 'Dernier survivant'}</h2>
        <p className="sheet__lead">{roundResultText(result, view.seat, names)}</p>
        <Hands view={view} />
        <Contracts view={view} />
        <Scores view={view} />
        <p className="hint">Objectif : {nuggets(view.table.targetNuggets)}.</p>
        <div className="choices">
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

export function GameOver({ view, onReplay, onHome }: { view: PlayerView; onReplay: () => void; onHome: () => void }) {
  const winner = view.winner;
  const names = view.players.map((p) => p.name);
  const title = winner === view.seat ? 'Tu gagnes la partie !' : `${names[winner ?? 0] ?? '?'} gagne la partie.`;
  return (
    <div className="overlay sheet-backdrop">
      <section className="sheet" role="dialog" aria-label="Fin de la partie">
        <h2>{title}</h2>
        {view.lastRound !== null && <p className="sheet__lead">{roundResultText(view.lastRound, view.seat, names)}</p>}
        <Hands view={view} />
        <Scores view={view} />
        <div className="choices">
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
