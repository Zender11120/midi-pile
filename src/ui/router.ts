/** Routeur minimal par le fragment d'URL (#/…), compatible avec GitHub Pages. */
import { useCallback, useEffect, useState } from 'react';

export type Route = 'home' | 'rules' | 'new' | 'solo';

const HASHES: Readonly<Record<Route, string>> = {
  home: '#/',
  rules: '#/rules',
  new: '#/new',
  solo: '#/solo',
};

export function routeFromHash(hash: string): Route {
  const entry = Object.entries(HASHES).find(([, h]) => h === hash);
  return entry === undefined ? 'home' : (entry[0] as Route);
}

export function useRoute(): [Route, (route: Route) => void] {
  const [route, setRoute] = useState<Route>(() => routeFromHash(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(routeFromHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  const go = useCallback((next: Route) => {
    if (window.location.hash !== HASHES[next]) window.location.hash = HASHES[next];
    setRoute(next);
  }, []);
  return [route, go];
}
