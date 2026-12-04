/**
 * La table de jeu, en portrait : adversaires en haut, la rue au milieu, ma main en bas.
 * Elle ne connaît que la vue du joueur et son journal, fournis par un `GameClient`.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameClient, LogEntry } from '../../client/types.ts';
import { isPlayerCount } from '../../config/players.ts';
import type { Card } from '../../engine/cards.ts';
import { RuleError } from '../../engine/errors.ts';
import type { Action, EventType, PlayerView, Reaction, Seat } from '../../engine/types.ts';
import { DuelOutcome, QuickDraw, type DuelReport } from '../../minigames/QuickDraw.tsx';
import { RulesContent } from '../screens/Rules.tsx';
import { describeEvent } from '../text/journal.ts';
import { cellsPrompt } from '../text/prompts.ts';
import { useSnapshot } from '../useSnapshot.ts';
import { Banner } from './Banner.tsx';
import { EMPTY_DRAFT, interactionFor, toggleCell, type Draft } from './interaction.ts';
import { JournalSheet } from './JournalSheet.tsx';
import { Opponents } from './Opponents.tsx';
import { PlayPanel } from './PlayPanel.tsx';
import { GameOver, RoundEnd } from './RoundEnd.tsx';
import { MARKS, Street, type Flash } from './Street.tsx';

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

type Sheet = 'none' | 'journal' | 'rules' | 'menu';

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
  const [sheet, setSheet] = useState<Sheet>('none');
  // Résultat du Dégainé : montré une fois, pour les duels joués pendant que l'écran est ouvert.
  const duelReport = useMemo(() => lastDuel(snap.log, view.seat, view.players.map((p) => p.name)), [snap.log, view]);
  const [seenDuel, setSeenDuel] = useState(() => duelReport?.id ?? 0);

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

  // Sur un petit écran, amener sous le doigt ce qu'il faut toucher maintenant.
  const streetRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const focus = interaction.kind === 'cells' ? 'street' : ['targets', 'guess', 'mode', 'confirm'].includes(interaction.kind) ? 'panel' : null;
  useEffect(() => {
    const target = focus === 'street' ? streetRef.current : focus === 'panel' ? panelRef.current : null;
    target?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [focus, key, draft.card]);

  const pick = (cell: number) => {
    if (interaction.kind !== 'cells') return;
    const next = toggleCell(cells, cell, interaction.count);
    if (next.length === interaction.count) {
      setLocal({ key, draft, cells: next });
      void send(interaction.build(next));
    } else {
      setLocal({ key, draft, cells: next });
    }
  };

  const duel = view.step.kind === 'duel' && interaction.kind === 'duel' ? view.step : null;
  const round = view.round;
  const playerCount = view.players.length;

  return (
    <main className="table">
      <header className="table__header">
        <span className="table__round">{round === null ? 'Midi pile' : `Manche ${round.number}`}</span>
        {round !== null && (
          <span className="clock" aria-label={`Pioche : ${round.deckCount} cartes`}>
            🕛 {clockText(round.deckCount, view.step.kind === 'newRound' || view.step.kind === 'gameOver')}
          </span>
        )}
        <span className="table__tools">
          <button type="button" className="icon-button" onClick={() => setSheet('journal')}>
            Journal
          </button>
          <button type="button" className="icon-button" aria-label="Menu" onClick={() => setSheet('menu')}>
            ☰
          </button>
        </span>
      </header>

      <Opponents view={view} />

      {round !== null && round.faceUp.length > 0 && (
        <p className="face-up">Retirées face visible : {round.faceUp.join(', ')}</p>
      )}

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
        streetRef={streetRef}
      />

      <Banner snap={snap} names={names} onSkip={() => client.skip()} />

      <PlayPanel
        view={view}
        names={names}
        interaction={interaction}
        draft={draft}
        onDraft={(d) => {
          setError(null);
          setLocal({ key, draft: d, cells: [] });
        }}
        info={info}
        onInfo={setInfo}
        picked={cells.length}
        onSend={(action) => void send(action)}
        error={error}
        panelRef={panelRef}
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

      {interaction.kind === 'newRound' && sheet === 'none' && client.isHost && (
        <RoundEnd view={view} onNext={() => void send({ type: 'startRound' })} onJournal={() => setSheet('journal')} />
      )}
      {interaction.kind === 'gameOver' && sheet === 'none' && <GameOver view={view} onReplay={onReplay} onHome={onHome} />}

      {duel === null && duelReport !== null && duelReport.id > seenDuel && (
        <DuelOutcome
          me={view.seat}
          names={names}
          report={duelReport}
          duelMode={view.options.duelMode}
          onClose={() => setSeenDuel(duelReport.id)}
        />
      )}

      {sheet === 'journal' && <JournalSheet log={snap.log} me={view.seat} names={names} onClose={() => setSheet('none')} />}
      {sheet === 'rules' && (
        <div className="overlay sheet-backdrop" onClick={() => setSheet('none')}>
          <section className="sheet sheet--tall" role="dialog" aria-label="Règles" onClick={(e) => e.stopPropagation()}>
            <header className="sheet__header">
              <h2>Règles</h2>
              <button type="button" className="link-button" onClick={() => setSheet('none')}>
                Fermer
              </button>
            </header>
            <RulesContent initialPlayers={isPlayerCount(playerCount) ? playerCount : 4} />
          </section>
        </div>
      )}
      {sheet === 'menu' && (
        <div className="overlay sheet-backdrop" onClick={() => setSheet('none')}>
          <section className="sheet" role="dialog" aria-label="Menu" onClick={(e) => e.stopPropagation()}>
            <div className="menu">
              <button type="button" className="button" onClick={() => setSheet('rules')}>
                Règles
              </button>
              <button type="button" className="button" onClick={onHome}>
                Accueil (la partie est gardée)
              </button>
              <button type="button" className="link-button" onClick={() => setSheet('none')}>
                Fermer
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
