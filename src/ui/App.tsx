import { useMemo, useState } from 'react';
import {
  browserStore,
  hasResumableGame,
  loadReactionTimes,
  loadSave,
  loadSettings,
  newSoloSave,
  writeSave,
  writeSettings,
  type KeyValueStore,
  type SoloSettings,
} from '../solo/index.ts';
import { useRoute } from './router.ts';
import { HomeScreen } from './screens/Home.tsx';
import { NewGameScreen } from './screens/NewGame.tsx';
import { RulesScreen } from './screens/Rules.tsx';
import { SoloScreen } from './screens/Solo.tsx';

/** Graine aléatoire d'une nouvelle partie. */
export function randomSeed(): string {
  const words = new Uint32Array(2);
  globalThis.crypto.getRandomValues(words);
  return Array.from(words, (w) => w.toString(36)).join('-');
}

export interface AppProps {
  store?: KeyValueStore;
  newSeed?: () => string;
  signalDelay?: () => number;
}

export function App({ store, newSeed = randomSeed, signalDelay }: AppProps = {}) {
  const kv = useMemo(() => store ?? browserStore(), [store]);
  const [route, go] = useRoute();
  const [version, setVersion] = useState(0);

  const start = (settings: SoloSettings) => {
    writeSettings(kv, settings);
    writeSave(kv, newSoloSave(settings, newSeed(), loadReactionTimes(kv)));
    setVersion((v) => v + 1);
    go('solo');
  };

  switch (route) {
    case 'rules':
      return <RulesScreen onBack={() => go('home')} />;
    case 'new':
      return <NewGameScreen initial={loadSettings(kv)} replacesGame={hasResumableGame(kv)} onStart={start} onBack={() => go('home')} />;
    case 'solo':
      return (
        <SoloScreen
          store={kv}
          version={version}
          onHome={() => go('home')}
          onReplay={() => start(loadSave(kv)?.settings ?? loadSettings(kv))}
          signalDelay={signalDelay}
        />
      );
    default:
      return (
        <HomeScreen
          canResume={hasResumableGame(kv)}
          onResume={() => go('solo')}
          onNew={() => go('new')}
          onRules={() => go('rules')}
        />
      );
  }
}
