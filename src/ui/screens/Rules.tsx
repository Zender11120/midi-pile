/** Écran « Règles ». Les chiffres viennent de `config/players.ts` (jamais écrits en dur ici). */
import { useState } from 'react';
import { deckSize, MAX_PLAYERS, MIN_PLAYERS, RULES, TABLE_SETUPS, type PlayerCount } from '../../config/players.ts';
import { ALL_CARDS, CARD_NAME_FR, ROLES } from '../../engine/cards.ts';
import { range } from '../../engine/util.ts';
import { CardFace } from '../components/CardView.tsx';
import { cardEffect, highLowText } from '../text/cards.ts';
import { frenchSpaces, nuggets } from '../text/format.ts';

const COUNTS = range(MAX_PLAYERS - MIN_PLAYERS + 1).map((i) => (i + MIN_PLAYERS) as PlayerCount);

/** « 10 pépites à 2 joueurs », « 8 à 3 joueurs », « 7 de 4 à 6 joueurs » (tables voisines regroupées). */
function targetGroups(): string[] {
  const groups: { target: number; from: number; to: number }[] = [];
  for (const n of COUNTS) {
    const target = TABLE_SETUPS[n].targetNuggets;
    const last = groups.at(-1);
    if (last !== undefined && last.target === target && last.to === n - 1) last.to = n;
    else groups.push({ target, from: n, to: n });
  }
  return groups.map((g, i) => {
    const amount = i === 0 ? nuggets(g.target) : String(g.target);
    return g.from === g.to ? `${amount} à ${g.from} joueurs` : `${amount} de ${g.from} à ${g.to} joueurs`;
  });
}

function ParameterTable() {
  const rows: { label: string; value: (n: PlayerCount) => string }[] = [
    { label: 'Planques dans la rue', value: (n) => String(TABLE_SETUPS[n].hideouts) },
    { label: 'Tirs du Pistolero (bonne carte)', value: (n) => String(TABLE_SETUPS[n].shotsRightGuess) },
    { label: 'Tirs du Pistolero (mauvaise carte)', value: (n) => String(TABLE_SETUPS[n].shotsWrongGuess) },
    { label: 'Planques piégées (Dynamite)', value: (n) => String(TABLE_SETUPS[n].dynamiteZone) },
    { label: 'Planques servies (Barman)', value: (n) => String(TABLE_SETUPS[n].barmanServes) },
    { label: 'Planques inspectées (Pisteur)', value: (n) => String(TABLE_SETUPS[n].trackerInspects) },
    { label: 'Perdant du Dégainé', value: (n) => (TABLE_SETUPS[n].duelLoser === 'eliminated' ? 'éliminé' : 'blessé') },
    { label: 'Cartes dans la pioche', value: (n) => String(deckSize(TABLE_SETUPS[n])) },
    { label: 'Pépites pour gagner', value: (n) => String(TABLE_SETUPS[n].targetNuggets) },
  ];
  return (
    <div className="table-scroll">
      <table className="params">
        <thead>
          <tr>
            <th scope="col">Joueurs</th>
            {COUNTS.map((n) => (
              <th key={n} scope="col">
                {n}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <th scope="row">{row.label}</th>
              {COUNTS.map((n) => (
                <td key={n}>{row.value(n)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DeckTable() {
  return (
    <div className="table-scroll">
      <table className="params">
        <thead>
          <tr>
            <th scope="col">Carte</th>
            {COUNTS.map((n) => (
              <th key={n} scope="col">
                {n} j
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ALL_CARDS.map((card) => (
            <tr key={card}>
              <th scope="row">
                {card} · {CARD_NAME_FR[card]}
              </th>
              {COUNTS.map((n) => (
                <td key={n}>{TABLE_SETUPS[n].deck[ROLES[card]]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Le texte des règles ; les effets des cartes suivent le nombre de joueurs choisi. */
export function RulesContent({ initialPlayers = 4 }: { initialPlayers?: PlayerCount }) {
  const [players, setPlayers] = useState<PlayerCount>(initialPlayers);
  const table = TABLE_SETUPS[players];
  const targets = targetGroups().join(', ');
  return (
    <div className="rules">
      <section>
        <h2>Le but</h2>
        <p>
          Chaque manche gagnée rapporte {nuggets(RULES.roundWinNuggets)}. La partie se gagne en atteignant l’objectif&nbsp;: {targets}.
          Si plusieurs joueurs l’atteignent, le plus riche gagne&nbsp;; en cas d’égalité, on joue une manche de plus.
        </p>
      </section>

      <section>
        <h2>Mise en place</h2>
        <p>
          On mélange la pioche et on retire 1 carte face cachée (à 2 joueurs, on en retire aussi 3 face visible). Chacun reçoit 1
          carte et se cache dans une planque de la rue, au hasard. Les planques sont secrètes&nbsp;: chacun ne voit que la sienne, et
          plusieurs joueurs peuvent partager la même. Le gagnant de la manche précédente commence.
        </p>
      </section>

      <section>
        <h2>Ton tour</h2>
        <ol>
          <li>Tes dynamites posées explosent.</li>
          <li>Ta protection (Croque-mort) prend fin.</li>
          <li>Tu pioches&nbsp;: tu as 2 cartes.</li>
          <li>Tu joues l’une des deux et tu appliques son effet.</li>
          <li>Tu choisis ta planque&nbsp;: tu y restes jusqu’à ton prochain tour.</li>
        </ol>
        <p>
          Une carte ciblée vise un autre joueur, jamais un joueur intouchable. Sans cible possible, elle est jouée sans effet.
        </p>
      </section>

      <section>
        <h2>Fin de la manche</h2>
        <p>La manche s’arrête quand il ne reste qu’un survivant, ou quand la pioche est vide au début d’un tour&nbsp;: c’est Midi.</p>
        <ul>
          <li>
            Si un survivant garde le Hors-la-loi, il gagne… sauf si un Chasseur de primes vivant a un contrat sur lui&nbsp;: la capture
            fait gagner le Chasseur.
          </li>
          <li>Sinon, la plus forte carte gagne. En cas d’égalité, la plus forte somme des cartes défaussées pendant la manche.</li>
          <li>Si l’égalité persiste, tous les ex-aequo gagnent la manche.</li>
        </ul>
      </section>

      <section>
        <h2>Les cartes</h2>
        <div className="choices" role="group" aria-label="Nombre de joueurs">
          {COUNTS.map((n) => (
            <button
              key={n}
              type="button"
              className={`button button--chip${n === players ? ' is-selected' : ''}`}
              aria-pressed={n === players}
              onClick={() => setPlayers(n)}
            >
              {n} joueurs
            </button>
          ))}
        </div>
        <ul className="card-list">
          {ALL_CARDS.map((card) => (
            <li key={card}>
              <CardFace card={card} size="sm" />
              <div>
                <h3>
                  {card} · {CARD_NAME_FR[card]}
                </h3>
                <p>{frenchSpaces(cardEffect(card, table))}</p>
              </div>
            </li>
          ))}
        </ul>
        <p>
          Ivre&nbsp;: la carte {highLowText(true)} ou {highLowText(false)} est annoncée à tous. L’ivresse dure jusqu’à ta prochaine carte
          ciblée (ou la fin de la manche)&nbsp;; sa cible est tirée au hasard et montrée avant que tu nommes une carte.
        </p>
      </section>

      <section>
        <h2>La Planque</h2>
        <p>
          Tirer, piéger, servir, inspecter ou se cacher&nbsp;: touche les planques de la rue, une tape chacune. Le choix part dès la
          dernière tape&nbsp;; touche à nouveau une planque pour la retirer.
        </p>
      </section>

      <section>
        <h2>Le Dégainé</h2>
        <p>
          Le signal tombe entre {RULES.duel.signalDelayMinMs / 1000} et {RULES.duel.signalDelayMaxMs / 1000} secondes après
          «&nbsp;Prêt&nbsp;». Tape dès qu’il s’affiche&nbsp;: taper trop tôt fait perdre. Score&nbsp;: ton temps, moins{' '}
          {RULES.duel.msPerCardValue} ms par
          point de la carte que tu gardes, moins {RULES.duel.rightGuessBonusMs} ms pour le duelliste qui a bien annoncé la carte
          adverse. Le plus petit score gagne.
        </p>
        <p>
          Option «&nbsp;médiane&nbsp;»&nbsp;: chaque temps est comparé à la médiane de tes {RULES.duel.medianWindow} derniers Dégainés (
          {RULES.duel.defaultMedianMs} ms sans historique) plutôt qu’en valeur brute.
        </p>
      </section>

      <section>
        <h2>Les chiffres selon le nombre de joueurs</h2>
        <ParameterTable />
        <h3>Composition de la pioche</h3>
        <DeckTable />
      </section>
    </div>
  );
}

export function RulesScreen({ onBack }: { onBack: () => void }) {
  return (
    <main className="page">
      <header className="page__header">
        <button type="button" className="link-button" onClick={onBack}>
          ↩ Retour
        </button>
        <h1>Règles</h1>
      </header>
      <RulesContent />
    </main>
  );
}
