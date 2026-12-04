import { useEffect, useState } from 'react';
import { createSoloGame, loadSave, persist, type KeyValueStore, type SoloGame } from '../../solo/index.ts';
import { GameTable } from '../table/GameTable.tsx';

/** Ouvre la partie solo sauvegardée (la sauvegarde suit chaque coup). */
export function SoloScreen({
  store,
  version,
  onHome,
  onReplay,
  signalDelay,
}: {
  store: KeyValueStore;
  /** Change quand une nouvelle partie remplace la sauvegarde. */
  version: number;
  onHome: () => void;
  onReplay: () => void;
  signalDelay?: () => number;
}) {
  const [game, setGame] = useState<SoloGame | null>(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    const save = loadSave(store);
    if (save === null) {
      setMissing(true);
      return undefined;
    }
    const opened = createSoloGame(save, { onChange: (s) => persist(store, s) });
    setGame(opened);
    setMissing(false);
    return () => opened.dispose();
  }, [store, version]);

  if (missing) {
    return (
      <main className="page">
        <p>Aucune partie en cours.</p>
        <button type="button" className="button button--primary" onClick={onHome}>
          Accueil
        </button>
      </main>
    );
  }
  if (game === null) return null;
  return <GameTable key={version} client={game} onHome={onHome} onReplay={onReplay} signalDelay={signalDelay} />;
}
