/**
 * Réglages des bots. Ce ne sont pas des règles du jeu : ces chiffres décrivent la façon de jouer des
 * bots et peuvent être ajustés d'après `npm run sim`. Les temps de réaction des bots sont dans
 * `RULES.duel` (players.ts), car ils font partie des règles.
 *
 * Unité commune des scores : la probabilité de gagner la manche ; une pépite vaut un tiers de manche.
 */
export const BOT_TUNING = {
  /** Valeur d'une pépite, en manches (une manche gagnée rapporte 3 pépites). */
  nuggetValue: 1 / 3,
  /** Probabilité qu'un adversaire attaque quelqu'un (Pistolero, Duelliste) d'ici mon prochain tour. */
  attackRate: 0.4,
  /** Probabilité qu'une attaque élimine sa cible quand l'attaquant connaît sa carte. */
  killChanceKnown: 0.7,
  /** Idem quand l'attaquant ne la connaît pas. */
  killChanceUnknown: 0.12,
  /** Risque propre au Magot (tirs alourdis, Dégainé à 2-3 joueurs), en plus de la dynamite. */
  lootExtraRisk: 0.04,
  /** Part des adversaires non protégés au moment où ma dynamite explose. */
  unprotectedShare: 0.85,
  /** Valeur d'une carte adverse découverte (Pisteur), doublée si la carte gardée peut s'en servir. */
  infoValue: 0.03,
  /** Valeur d'un adversaire rendu ivre (indice public, prochaine cible tirée au hasard). */
  drunkValue: 0.02,
  /** Valeur d'un contrat sur le porteur du Hors-la-loi quand Midi est imminent. */
  captureValue: 0.6,
  /** Probabilité qu'un joueur sous contrat soit éliminé avant la fin de la manche. */
  bountyChance: 0.25,
  /** Valeur de faire perdre sa carte à un adversaire blessé ou dynamité (hors Magot). */
  disruptValue: 0.02,
  /** Pénalité pour donner le Hors-la-loi (Tricheur) quand Midi est imminent. */
  outlawGiveaway: 0.4,
  /** Supplément pour voler le joueur le plus riche (Hors-la-loi), en fraction de pépite. */
  leaderStealBonus: 0.25,
  /** Temps de réaction supposé d'un humain en mode brut (ms) : le bot ne voit pas son historique. */
  humanReactionMeanMs: 300,
  humanReactionSdMs: 60,
  /** Bruit ajouté aux scores pour varier le jeu et départager les égalités. */
  noise: 0.004,
} as const;
