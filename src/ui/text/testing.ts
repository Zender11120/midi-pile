/**
 * Aide aux tests : fautes d'espacement du français dans un texte affiché, c'est-à-dire une espace
 * ordinaire (sécable) avant « : ; ! ? » ou », ou après «. Chaque faute vient avec son contexte.
 */
export function frenchSpacingFaults(text: string): string[] {
  return [...text.matchAll(/ [:;!?»]|« /g)].map((m) => text.slice(Math.max(0, m.index - 24), m.index + 24));
}

/** Les fautes d'espacement de tout ce que montre la page. */
export function pageSpacingFaults(): string[] {
  return frenchSpacingFaults(document.body.textContent ?? '');
}
