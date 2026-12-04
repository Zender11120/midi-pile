import type { PlayerView, PublicPlayer, Seat } from '../../engine/types.ts';
import { CardBack } from '../components/CardView.tsx';
import { nuggets } from '../text/format.ts';

/** Places des adversaires dans l'ordre du tour, en partant du joueur qui suit. */
export function opponentsInOrder(view: PlayerView): PublicPlayer[] {
  const n = view.players.length;
  const out: PublicPlayer[] = [];
  for (let k = 1; k < n; k++) {
    const p = view.players[(view.seat + k) % n];
    if (p !== undefined) out.push(p);
  }
  return out;
}

/** Joueurs dont la partie attend une action (pour les signaler à l'écran). */
export function actingSeats(view: PlayerView): Seat[] {
  const step = view.step;
  switch (step.kind) {
    case 'play':
    case 'guess':
    case 'shoot':
    case 'hide':
      return [step.seat];
    case 'duel': {
      const out: Seat[] = [];
      if (!step.reacted[0]) out.push(step.attacker);
      if (!step.reacted[1]) out.push(step.defender);
      return out;
    }
    default:
      return [];
  }
}

function Tile({ player, view, acting }: { player: PublicPlayer; view: PlayerView; acting: boolean }) {
  const current = view.round !== null && view.round.current === player.seat && view.step.kind !== 'newRound';
  const contract = view.myContracts.some((c) => c.target === player.seat && !c.paid);
  const classes = ['opponent'];
  if (!player.alive) classes.push('is-out');
  if (current) classes.push('is-current');
  if (acting) classes.push('is-acting');
  return (
    <li className={classes.join(' ')} aria-label={player.name}>
      <div className="opponent__head">
        <span className="opponent__name">{player.name}</span>
        <span className="nuggets" aria-label={nuggets(player.nuggets)}>
          {player.nuggets}
        </span>
      </div>
      <div className="opponent__state">
        {player.alive ? (
          Array.from({ length: player.handCount }, (_, i) => <CardBack key={i} />)
        ) : (
          <span className="badge badge--out">Hors jeu</span>
        )}
        {player.protected && <span className="badge badge--safe">Intouchable</span>}
        {player.drunk && (
          <span className="badge badge--drunk">Ivre{player.drunkReveal === null ? '' : ` · ${player.drunkReveal === 'high' ? 'haute' : 'basse'}`}</span>
        )}
        {player.pendingDynamite && (
          <span className="badge badge--dynamite" title="Dynamite posée">
            🧨
          </span>
        )}
        {contract && (
          <span className="badge badge--contract" title="Ton contrat">
            📜
          </span>
        )}
      </div>
      {player.discards.length > 0 && (
        <div className="opponent__discards" aria-label={`Défausse : ${player.discards.join(', ')}`}>
          {player.discards.map((card, i) => (
            <span key={i} className={`chip card--v${card}`}>
              {card}
            </span>
          ))}
        </div>
      )}
    </li>
  );
}

export function Opponents({ view }: { view: PlayerView }) {
  const acting = actingSeats(view);
  return (
    <ul className="opponents" aria-label="Adversaires">
      {opponentsInOrder(view).map((p) => (
        <Tile key={p.seat} player={p} view={view} acting={acting.includes(p.seat)} />
      ))}
    </ul>
  );
}
