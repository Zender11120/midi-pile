import { useState } from 'react';
import { tableSetup } from '../../config/players.ts';
import { range } from '../../engine/util.ts';
import { MAX_BOTS, MIN_BOTS, type SoloSettings } from '../../solo/index.ts';
import { nuggets } from '../text/format.ts';

export function NewGameScreen({
  initial,
  replacesGame,
  onStart,
  onBack,
}: {
  initial: SoloSettings;
  replacesGame: boolean;
  onStart: (settings: SoloSettings) => void;
  onBack: () => void;
}) {
  const [bots, setBots] = useState(initial.bots);
  const [duelMode, setDuelMode] = useState(initial.duelMode);
  const table = tableSetup(bots + 1);
  return (
    <main className="page">
      <header className="page__header">
        <button type="button" className="link-button" onClick={onBack}>
          ↩ Retour
        </button>
        <h1>Nouvelle partie</h1>
      </header>

      <section className="setting">
        <h2>Adversaires</h2>
        <div className="choices" role="group" aria-label="Nombre de bots">
          {range(MAX_BOTS - MIN_BOTS + 1).map((i) => {
            const n = i + MIN_BOTS;
            return (
              <button
                key={n}
                type="button"
                className={`button button--chip${n === bots ? ' is-selected' : ''}`}
                aria-pressed={n === bots}
                onClick={() => setBots(n)}
              >
                {n} bot{n > 1 ? 's' : ''}
              </button>
            );
          })}
        </div>
        <p className="hint">
          Partie à {bots + 1} joueurs&nbsp;: {table.hideouts} planques, objectif {nuggets(table.targetNuggets)}, perdant du Dégainé{' '}
          {table.duelLoser === 'eliminated' ? 'éliminé' : 'blessé'}.
        </p>
      </section>

      <section className="setting">
        <h2>Le Dégainé</h2>
        <div className="choices choices--column" role="radiogroup" aria-label="Comparaison des temps">
          <label className={`option${duelMode === 'raw' ? ' is-selected' : ''}`}>
            <input type="radio" name="duel" checked={duelMode === 'raw'} onChange={() => setDuelMode('raw')} />
            <span>
              <strong>Temps bruts</strong>
              <span className="hint">Le plus rapide gagne (avec le bonus des cartes).</span>
            </span>
          </label>
          <label className={`option${duelMode === 'median' ? ' is-selected' : ''}`}>
            <input type="radio" name="duel" checked={duelMode === 'median'} onChange={() => setDuelMode('median')} />
            <span>
              <strong>Chacun contre sa médiane</strong>
              <span className="hint">Chaque temps est comparé à tes temps habituels&nbsp;: utile si ton écran tactile est lent.</span>
            </span>
          </label>
        </div>
      </section>

      {replacesGame && <p className="hint">La partie en cours sera remplacée.</p>}
      <button type="button" className="button button--primary button--big" onClick={() => onStart({ bots, duelMode })}>
        Commencer
      </button>
    </main>
  );
}
