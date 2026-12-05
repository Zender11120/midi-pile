/**
 * La table de jeu, en portrait : la rue sert de plateau et occupe l'écran, les adversaires sont
 * assis autour, ma place et ma main sont en bas. Chaque carte jouée est posée en grand au milieu
 * de la rue, puis rangée dans la défausse de son joueur ; une tape sur un joueur montre ses cartes
 * jouées. L'écran ne connaît que la vue du joueur et son journal, fournis par un `GameClient`.
 */
import { useCallback, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { GameClient, LogEntry } from '../../client/types.ts';
import { isPlayerCount } from '../../config/players.ts';
import type { Card } from '../../engine/cards.ts';
import { RuleError } from '../../engine/errors.ts';
import type { Action, EventType, PlayerView, Reaction, Seat } from '../../engine/types.ts';
import { DuelOutcome, QuickDraw, type DuelReport } from '../../minigames/QuickDraw.tsx';
import { RulesContent } from '../screens/Rules.tsx';
import { cardLabel } from '../text/cards.ts';
import { frenchSpaces } from '../text/format.ts';
import { describeEvent } from '../text/journal.ts';
import { cellsPrompt } from '../text/prompts.ts';
import { useSnapshot } from '../useSnapshot.ts';
import { Banner } from './Banner.tsx';
import { EMPTY_DRAFT, interactionFor, toggleCell, toggleTarget, type Draft, type Interaction } from './interaction.ts';
import { JournalSheet } from './JournalSheet.tsx';
import { PlayerSheet } from './PlayerSheet.tsx';
import { PlayPanel } from './PlayPanel.tsx';
import { GameOver, RoundEnd } from './RoundEnd.tsx';
import { roundGains } from './roundGains.ts';
import { Seats } from './Seats.tsx';
import { hasSideSeats } from './seating.ts';
import { latestStory, storyMark, type Story } from './story.ts';
import { MARKS, Street, type Flash } from './Street.tsx';
import { TableStory, type StoryHold } from './TableStory.tsx';

export interface GameTableProps {
  client: GameClient;
  onHome: () => void;
  onReplay: () => void;
  /** Délai du signal du Dégainé (remplaçable dans les tests). */
  signalDelay?: () => number;
}

/** Ce qui identifie l'étape en cours : un brouillon de coup ne survit pas à un changement d'étape. */
function stepKey(view: PlayerView): string {
  return `${view.round?.number ?? 0}/${view.round?.turn ?? 0}/${view.step.kind}`;
}

/** Planques à animer après le dernier coup visible. */
function lastFlash(log: readonly LogEntry[]): Flash | null {
  const last = log.at(-1);
  if (last === undefined) return null;
  for (let i = log.length - 1; i >= 0; i--) {
    const entry = log[i];
    if (entry === undefined || entry.batch !== last.batch) break;
    const e = entry.event;
    if (e.type === 'dynamiteExploded') return { key: entry.id, cells: e.cells, kind: 'boom' };
    if (e.type === 'shotsFired') return { key: entry.id, cells: e.cells, kind: 'shoot' };
    if (e.type === 'served') return { key: entry.id, cells: e.cells, kind: 'serve' };
    if (e.type === 'inspected') return { key: entry.id, cells: e.cells, kind: 'inspect' };
  }
  return null;
}

/** Suites d'un duel racontées sur l'écran de résultat. */
const DUEL_AFTERMATH: ReadonlySet<EventType> = new Set(['eliminated', 'forcedDiscard', 'nothingToDraw', 'redrewCard', 'bountyPaid']);

/** Le dernier duel où le joueur a dégainé, d'après son journal. */
export function lastDuel(log: readonly LogEntry[], me: Seat, names: readonly string[]): DuelReport | null {
  for (let i = log.length - 1; i >= 0; i--) {
    const entry = log[i];
    if (entry === undefined) continue;
    const e = entry.event;
    if (e.type !== 'duelResult' || (e.attacker !== me && e.defender !== me)) continue;
    const batch = log.filter((x) => x.batch === entry.batch);
    const times = batch.map((x) => x.event).find((x) => x.type === 'duelTimes');
    const details = batch
      .filter((x) => x.id > entry.id && DUEL_AFTERMATH.has(x.event.type))
      .map((x) => describeEvent(x.event, me, names)?.text)
      .filter((text) => text !== undefined);
    return { id: entry.id, result: e, times: times?.type === 'duelTimes' ? times : null, details };
  }
  return null;
}

/** Joueurs visés par le coup en cours : la cible d'un tireur ou d'un duel, ou celle que je choisis. */
export function aimedSeats(view: PlayerView, draft: Draft): Seat[] {
  const step = view.step;
  if (step.kind === 'shoot' || step.kind === 'guess') return [step.target];
  if (step.kind === 'duel') return [step.defender];
  if (step.kind === 'play' && step.seat === view.seat && draft.card !== null) return draft.targets;
  return [];
}

/**
 * Combien de temps la carte posée reste sur la table : jusqu'au passage du tour, sauf quand je dois
 * toucher la rue (elle s'écarte : aussitôt pour viser, après le temps de lire pour me cacher) ou quand
 * la manche finit sur ce coup (le temps de lire, puis le bilan).
 */
export function storyHold(story: Story, interaction: Interaction): StoryHold {
  if (story.end === 'turn') return 'none';
  if (interaction.kind === 'cells') return interaction.purpose === 'hide' ? 'read' : 'none';
  return story.end === 'round' ? 'read' : 'turn';
}

type Sheet = { kind: 'none' } | { kind: 'journal' } | { kind: 'rules' } | { kind: 'menu' } | { kind: 'seat'; seat: Seat };

const NO_SHEET: Sheet = { kind: 'none' };

/** L'horloge : cartes restantes avant Midi. */
function clockText(deckCount: number, roundOver: boolean): string {
  if (roundOver) return 'Fin de la manche';
  if (deckCount === 0) return 'Pioche vide : Midi au prochain tour';
  return `${deckCount} carte${deckCount > 1 ? 's' : ''} avant Midi`;
}

export function GameTable({ client, onHome, onReplay, signalDelay }: GameTableProps) {
  const snap = useSnapshot(client);
  const view = snap.view;
  const names = view.players.map((p) => p.name);
  const key = stepKey(view);

  const [local, setLocal] = useState<{ key: string; draft: Draft; cells: number[] }>({ key, draft: EMPTY_DRAFT, cells: [] });
  const draft = local.key === key ? local.draft : EMPTY_DRAFT;
  const cells = local.key === key ? local.cells : [];
  const [info, setInfo] = useState<Card | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Sheet>(NO_SHEET);
  const closeSheet = () => setSheet(NO_SHEET);
  // Résultat du Dégainé : montré une fois, pour les duels joués pendant que l'écran est ouvert.
  const duelReport = useMemo(() => lastDuel(snap.log, view.seat, view.players.map((p) => p.name)), [snap.log, view]);
  const [seenDuel, setSeenDuel] = useState(() => duelReport?.id ?? 0);
  // Carte posée en grand : pour les coups joués pendant que l'écran est ouvert, et de retour sur
  // la table quand une suite arrive (repère : dernière ligne racontée).
  const story = useMemo(() => latestStory(snap.log, view.seat, view.players.map((p) => p.name)), [snap.log, view]);
  const [told, setTold] = useState(() => (story === null ? 0 : storyMark(story)));
  const showingStory = story !== null && storyMark(story) > told;

  const tableRef = useRef<HTMLElement>(null);
  // La place telle qu'on la voit : son bouton (une place sur le côté peut occuper une case plus grande).
  const seatElement = useCallback((seat: Seat) => {
    const place = tableRef.current?.querySelector<HTMLElement>(`[data-seat="${seat}"]`) ?? null;
    return place?.querySelector<HTMLElement>('.seat__button') ?? place;
  }, []);

  const send = useCallback(
    async (action: Action) => {
      setError(null);
      try {
        await client.send(action);
        setLocal({ key: '', draft: EMPTY_DRAFT, cells: [] });
      } catch (e) {
        setError(e instanceof RuleError ? e.message : 'Action impossible pour le moment.');
      }
    },
    [client],
  );

  const interaction = interactionFor(view, draft);
  const picking = interaction.kind === 'cells' ? { purpose: interaction.purpose, cells, count: interaction.count } : null;
  const aimed = aimedSeats(view, draft);

  const changeDraft = (next: Draft) => {
    setError(null);
    setLocal({ key, draft: next, cells: [] });
  };

  const pick = (cell: number) => {
    if (interaction.kind !== 'cells') return;
    const next = toggleCell(cells, cell, interaction.count);
    setLocal({ key, draft, cells: next });
    if (next.length === interaction.count) void send(interaction.build(next));
  };

  // Une tape sur un joueur : il devient ma cible si j'en choisis une, sinon on ouvre sa fiche.
  const onSeat = (seat: Seat) => {
    if (interaction.kind === 'targets' && interaction.candidates.includes(seat)) {
      changeDraft(toggleTarget(draft, seat, interaction.count));
      return;
    }
    setSheet({ kind: 'seat', seat });
  };

  const duel = view.step.kind === 'duel' && interaction.kind === 'duel' ? view.step : null;
  const round = view.round;
  const playerCount = view.players.length;
  const ended = interaction.kind === 'newRound' || interaction.kind === 'gameOver';
  const gains = ended ? roundGains(snap.log, playerCount) : null;

  return (
    <main className="table" ref={tableRef}>
      <header className="table__header">
        <span className="table__round">{round === null ? 'Midi pile' : `Manche ${round.number}`}</span>
        {round !== null && (
          <span className="clock" aria-label={`Pioche : ${round.deckCount} cartes`}>
            🕛 {frenchSpaces(clockText(round.deckCount, view.step.kind === 'newRound' || view.step.kind === 'gameOver'))}
          </span>
        )}
        <span className="table__tools">
          <button type="button" className="icon-button" onClick={() => setSheet({ kind: 'journal' })}>
            Journal
          </button>
          <button type="button" className="icon-button" aria-label="Menu" onClick={() => setSheet({ kind: 'menu' })}>
            ☰
          </button>
        </span>
      </header>

      <Banner snap={snap} names={names} onSkip={() => client.skip()} />

      {round !== null && round.faceUp.length > 0 && (
        <p className="face-up" aria-label={`Retirées face visible : ${round.faceUp.map(cardLabel).join(', ')}`}>
          Retirées face visible&nbsp;:{' '}
          {round.faceUp.map((card, i) => (
            <span key={i} className={`chip card--v${card}`}>
              {card}
            </span>
          ))}
        </p>
      )}

      {/* Pendant La Planque, la rue garde des planques assez grandes pour le pouce (l'écran défile au besoin). */}
      <div
        className={`arena${hasSideSeats(playerCount - 1) ? ' has-sides' : ''}${picking === null ? '' : ' is-picking'}`}
        style={{ '--rows': view.table.rows } as CSSProperties}
      >
        <Seats view={view} aimed={aimed} candidates={interaction.kind === 'targets' ? interaction.candidates : null} onSeat={onSeat} />
        <div className="board">
          <Street
            table={view.table}
            hideout={view.hideout}
            myDynamite={view.myDynamite}
            picking={picking}
            onPick={pick}
            flash={lastFlash(snap.log)}
            caption={
              picking === null
                ? undefined
                : `${MARKS[picking.purpose]} ${cellsPrompt(picking.purpose, picking.count)}${picking.count > 1 ? ` (${picking.cells.length}/${picking.count})` : ''}`
            }
          />
          {showingStory && (
            <TableStory
              key={story.id}
              story={story}
              hold={storyHold(story, interaction)}
              dock={interaction.kind === 'cells' && interaction.purpose !== 'hide'}
              seatElement={seatElement}
              onDone={setTold}
            />
          )}
        </div>
      </div>

      <PlayPanel
        view={view}
        names={names}
        interaction={interaction}
        draft={draft}
        onDraft={changeDraft}
        info={info}
        onInfo={setInfo}
        onSend={(action) => void send(action)}
        onSeat={onSeat}
        aimed={aimed.includes(view.seat)}
        error={error}
        pending={snap.pending}
        onSkip={() => client.skip()}
      />

      {duel !== null && (
        <QuickDraw
          key={key}
          opponent={names[duel.attacker === view.seat ? duel.defender : duel.attacker] ?? '?'}
          guess={duel.guess}
          signalDelay={signalDelay}
          onReact={(reaction: Reaction) => void send({ type: 'react', seat: view.seat, reaction })}
        />
      )}

      {/* Le bilan attend que la carte du dernier coup ait été lue. */}
      {interaction.kind === 'newRound' && sheet.kind === 'none' && client.isHost && !showingStory && (
        <RoundEnd view={view} gains={gains} onNext={() => void send({ type: 'startRound' })} onJournal={() => setSheet({ kind: 'journal' })} />
      )}
      {interaction.kind === 'gameOver' && sheet.kind === 'none' && !showingStory && (
        <GameOver view={view} gains={gains} onReplay={onReplay} onHome={onHome} />
      )}

      {duel === null && duelReport !== null && duelReport.id > seenDuel && (
        <DuelOutcome
          me={view.seat}
          names={names}
          report={duelReport}
          duelMode={view.options.duelMode}
          onClose={() => setSeenDuel(duelReport.id)}
        />
      )}

      {sheet.kind === 'seat' && <PlayerSheet view={view} seat={sheet.seat} onClose={closeSheet} />}
      {sheet.kind === 'journal' && <JournalSheet log={snap.log} me={view.seat} names={names} onClose={closeSheet} />}
      {sheet.kind === 'rules' && (
        <div className="overlay sheet-backdrop" onClick={closeSheet}>
          <section className="sheet sheet--tall" role="dialog" aria-label="Règles" onClick={(e) => e.stopPropagation()}>
            <header className="sheet__header">
              <h2>Règles</h2>
              <button type="button" className="link-button" onClick={closeSheet}>
                Fermer
              </button>
            </header>
            <RulesContent initialPlayers={isPlayerCount(playerCount) ? playerCount : 4} />
          </section>
        </div>
      )}
      {sheet.kind === 'menu' && (
        <div className="overlay sheet-backdrop" onClick={closeSheet}>
          <section className="sheet" role="dialog" aria-label="Menu" onClick={(e) => e.stopPropagation()}>
            <div className="menu">
              <button type="button" className="button" onClick={() => setSheet({ kind: 'rules' })}>
                Règles
              </button>
              <button type="button" className="button" onClick={onHome}>
                Accueil (la partie est gardée)
              </button>
              <button type="button" className="link-button" onClick={closeSheet}>
                Fermer
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
