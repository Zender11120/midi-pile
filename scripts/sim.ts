/**
 * Simulation bots contre bots, sans interface.
 *
 *   npm run sim                                   10 000 manches pour chaque table de 2 à 6 joueurs
 *   npm run sim -- --players 4 --rounds 50000     une seule table, plus de manches
 *   npm run sim -- --seed autre --median          autre graine ; Dégainé comparé à la médiane
 *   npm run sim -- --json                         résultats bruts en JSON
 */
import { simulate, type SimStats } from '../src/bots/simulate.ts';
import { MAX_PLAYERS, MIN_PLAYERS } from '../src/config/players.ts';
import { ALL_CARDS, CARD_NAME_FR } from '../src/engine/cards.ts';
import type { DuelMode } from '../src/engine/types.ts';
import { range } from '../src/engine/util.ts';

interface Args {
  players: number[];
  rounds: number;
  seed: string;
  duelMode: DuelMode;
  json: boolean;
}

function fail(message: string): never {
  console.error(`Erreur : ${message}`);
  process.exit(1);
}

function parseArgs(argv: readonly string[]): Args {
  const args: Args = {
    players: range(MAX_PLAYERS - MIN_PLAYERS + 1).map((i) => i + MIN_PLAYERS),
    rounds: 10_000,
    seed: 'midi-pile',
    duelMode: 'raw',
    json: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    const value = argv[i + 1];
    switch (flag) {
      case '--players':
        if (value === undefined) fail('--players attend une liste, par exemple 2,4,6');
        args.players = value.split(',').map(Number);
        if (args.players.some((n) => !Number.isInteger(n) || n < MIN_PLAYERS || n > MAX_PLAYERS)) {
          fail(`nombre de joueurs entre ${MIN_PLAYERS} et ${MAX_PLAYERS}`);
        }
        i++;
        break;
      case '--rounds':
        args.rounds = Number(value);
        if (!Number.isInteger(args.rounds) || args.rounds < 1) fail('--rounds attend un entier positif');
        i++;
        break;
      case '--seed':
        if (value === undefined) fail('--seed attend une valeur');
        args.seed = value;
        i++;
        break;
      case '--median':
        args.duelMode = 'median';
        break;
      case '--json':
        args.json = true;
        break;
      default:
        fail(`option inconnue : ${flag}`);
    }
  }
  return args;
}

const decimal = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const twoDecimals = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const integer = new Intl.NumberFormat('fr-FR');
const percent = (x: number) => `${decimal.format(100 * x)} %`;
const signed = (x: number) => `${x >= 0 ? '+' : '−'}${decimal.format(Math.abs(100 * x))}`;

function report(stats: SimStats, seconds: number): string {
  const n = stats.players;
  const r = stats.rounds;
  const average = 1 / n;
  const lines = [
    `━━ ${n} joueurs ━━ (${decimal.format(seconds)} s)`,
    `  Parties terminées         ${integer.format(stats.games)}`,
    `  Tours par manche          ${decimal.format(stats.turns / r)}`,
    `  Manches finies à Midi     ${percent(stats.midiRounds / r)}   (dernier survivant : ${percent(1 - stats.midiRounds / r)})`,
    `  Captures (Chasseur)       ${percent(stats.captures / r)} des manches`,
    `  Éliminations par manche   tir ${twoDecimals.format(stats.eliminations.shot / r)} · Magot ${twoDecimals.format(stats.eliminations.loot / r)} · Dégainé ${twoDecimals.format(stats.eliminations.duel / r)}`,
    '',
    `  Carte de départ           reçue   manches gagnées   écart (moyenne ${percent(average)})`,
  ];
  for (const card of ALL_CARDS) {
    const dealt = stats.startCardDealt[card] ?? 0;
    const rate = dealt > 0 ? (stats.startCardWins[card] ?? 0) / dealt : 0;
    const name = `${card} ${CARD_NAME_FR[card]}`.padEnd(22);
    lines.push(`  ${name} ${integer.format(dealt).padStart(8)}   ${percent(rate).padStart(10)}        ${dealt > 0 ? signed(rate - average) : '—'}`);
  }
  lines.push('', '  Place à table (1 = premier joueur de la manche)');
  stats.seatWins.forEach((wins, place) => {
    lines.push(`  ${String(place + 1).padStart(2)}${place === 0 ? 'er' : 'e '} joueur     ${percent(wins / r).padStart(10)}   ${signed(wins / r - average)}`);
  });
  return lines.join('\n');
}

const args = parseArgs(process.argv.slice(2));
const results: SimStats[] = [];
if (!args.json) {
  console.log('Midi pile — simulation bots contre bots');
  console.log(
    `Graine « ${args.seed} » · ${integer.format(args.rounds)} manches par table · Dégainé : ${
      args.duelMode === 'median' ? 'comparé à la médiane de chacun' : 'temps bruts'
    }\n`,
  );
}
for (const players of args.players) {
  const start = performance.now();
  const stats = simulate({ players, rounds: args.rounds, seed: args.seed, duelMode: args.duelMode });
  results.push(stats);
  if (!args.json) console.log(`${report(stats, (performance.now() - start) / 1000)}\n`);
}
if (args.json) console.log(JSON.stringify({ seed: args.seed, duelMode: args.duelMode, results }, null, 2));
