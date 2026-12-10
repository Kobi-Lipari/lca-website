// src/areas/scanner/components/ReviewPanes.tsx
//
// The review of a scanned game (WS15 parts 3 and 4, Scan-H with Scan-K's fix
// in place). On a laptop, three panes side by side: Your photo, Moves and
// Board. On a phone, the same three as tabs, Photo · Moves · Board, sharing
// one selected move, with the board held at the top while a move is open to
// fix and the fix panel as a bottom sheet that scrolls inside itself.
// Selecting a move in any pane, or any tab, moves the other two to it.
//
// The component takes the reading, the game as first worked out (with any
// fixes already replayed onto it), the photos and the game's details, and
// hands every change back through onFixesChange; it calls no server itself.
// Fixes are worked out here in the browser with the decoder (decode, which
// a test may replace). The states are all in words: Loading (the board's
// space kept), Failure with Try again, All clear, Check · 1 move left, Game
// cut short, Result mismatch (in the game checks), No header read, Photo
// not kept, Offline and a junior's game.
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { CloudOff, Loader2, Lock, TriangleAlert } from 'lucide-react'

import { ScrollPanel } from '@/components/ScrollPanel'
import { Button } from '@/components/ui/button'
import { formatDate } from '@/lib/format'
import type { RawScan } from '@/lib/scanner/types'
import { cn } from '@/lib/utils'
import {
  boardLabel,
  cellsForMoves,
  changedSquares,
  cutShort,
  describeSan,
  fenAfter,
  flagSummary,
  flaggedPlies,
  gameChecks,
  nextCellAfter,
  nextMoveAfterCut,
  positionLabel,
  rankFixCandidates,
  reviewMoves,
  sanLabel,
  slotsOf,
  walkPlies,
  type CheckAction,
  type FlagSummary,
  type MoveFilter,
  type PlacedCell,
} from '../reviewModel'
import { useReviewSession, type DecodeFn, type ReviewFix, type ReviewSnapshot, type ReviewSummary } from '../reviewSession'
import type { GameDetails, ReadingCell, ReviewPhoto } from '../reviewTypes'
import { BoardAtMove, BoardNav } from './BoardAtMove'
import { FixPanel, FixPanelIdle, type FixWalk } from './FixPanel'
import { GameChecks } from './GameChecks'
import { MoveList } from './MoveList'
import { PhotoPane } from './PhotoPane'
import { FOCUS_RING, TARGET } from './reviewClasses'
import { useReviewLayout, type ReviewLayout } from './useReviewLayout'

export interface ReviewPanesProps {
  /** The reading as written, its pages joined (mergePages), with any cell places. Null while loading. */
  scan: RawScan | null
  /** The game as worked out, with the saved fixes replayed (replayFixes). Null while loading. */
  initial: ReviewSnapshot | null
  /** The saved fixes the initial game already holds, so new ones follow them. */
  initialFixes?: readonly ReviewFix[]
  /** The pages' photos; null when the photo was not kept. */
  photos: ReviewPhoto[] | null
  details: GameDetails
  /** The game could not be loaded. */
  failed?: boolean
  onRetry?: () => void
  /** This browser is offline: checking and fixing work, and sending waits. */
  offline?: boolean
  decode?: DecodeFn
  /** Every fix so far, after each change and each undo, to send to the draft. */
  onFixesChange?: (fixes: ReviewFix[], summary: ReviewSummary) => void
  onEditDetails?: () => void
  /** Draw this layout whatever the window's width (the fixture and the tests). */
  layout?: ReviewLayout
  className?: string
}

export function ReviewPanes(props: ReviewPanesProps) {
  const layout = useReviewLayout(props.layout)
  if (props.failed) return <ReviewFailed onRetry={props.onRetry} className={props.className} />
  if (!props.scan || !props.initial) return <ReviewLoading layout={layout} className={props.className} />
  return <ReviewReady {...props} scan={props.scan} initial={props.initial} layout={layout} />
}

// ── Loading and failure ──────────────────────────────────────────────

function ReviewFailed({ onRetry, className }: { onRetry?: () => void; className?: string }) {
  return (
    <div role="alert" data-slot="review-failed" className={cn('flex flex-col gap-3 rounded-md border border-bad-200 bg-bad-50 p-5 text-bad-900', className)}>
      <p className="flex items-center gap-2 text-base font-semibold">
        <TriangleAlert className="size-5" aria-hidden="true" /> Couldn't load this game
      </p>
      <p className="text-sm">Your draft is still in My games. Check your connection and try again.</p>
      {onRetry && (
        <Button type="button" variant="gold" className="h-11 self-start px-5" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  )
}

function ReviewLoading({ layout, className }: { layout: ReviewLayout; className?: string }) {
  return (
    <div data-slot="review-panes" data-state="loading" data-layout={layout} className={cn('flex flex-col gap-4', className)}>
      <p role="status" className="flex items-center gap-2 text-sm text-ink-muted">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading your game…
      </p>
      <div className={cn('grid gap-6', layout === 'laptop' && 'grid-cols-3')}>
        {layout === 'laptop' && <div className="min-h-64 rounded-md border border-hairline bg-surface-2" />}
        {layout === 'laptop' && <div className="min-h-64 rounded-md border border-hairline bg-surface-2" />}
        <BoardAtMove fen={null} label="" />
      </div>
    </div>
  )
}

// ── The review ───────────────────────────────────────────────────────

type Tab = 'photo' | 'moves' | 'board'
const TABS: ReadonlyArray<{ id: Tab; label: string }> = [
  { id: 'photo', label: 'Photo' },
  { id: 'moves', label: 'Moves' },
  { id: 'board', label: 'Board' },
]

interface ReadyProps extends ReviewPanesProps {
  scan: RawScan
  initial: ReviewSnapshot
  layout: ReviewLayout
}

function ReviewReady({
  scan,
  initial,
  initialFixes,
  photos,
  details,
  offline,
  decode,
  onFixesChange,
  onEditDetails,
  layout,
  className,
}: ReadyProps) {
  const ids = useId()
  const root = useRef<HTMLDivElement>(null)
  const session = useReviewSession({ scan, initial, initialFixes, decode, onFixesChange })
  const { game, fixed, cutAt, resultKept } = session.snapshot

  const cells = useMemo(() => cellsForMoves(scan, game), [scan, game])
  const moves = useMemo(() => reviewMoves(game, fixed, session.skipped, cells), [game, fixed, session.skipped, cells])
  const summary = flagSummary(moves)
  const short = useMemo(() => cutShort(game), [game])
  const nextCell = useMemo(() => (short ? nextCellAfter(scan, cells) : null), [short, scan, cells])
  const pending = useMemo(() => (short ? nextMoveAfterCut(game, nextCell) : null), [short, game, nextCell])
  const lastPly = game.moves.length
  const writtenResult = details.result ?? scan.header.result ?? null
  const checks = useMemo(() => gameChecks(game, { writtenResult, resultKept, cutAt }), [game, writtenResult, resultKept, cutAt])

  const [selected, setSelected] = useState(() => flaggedPlies(moves)[0] ?? lastPly)
  const [fixPly, setFixPly] = useState<number | null>(null)
  const [filter, setFilter] = useState<MoveFilter>('all')
  const [tab, setTab] = useState<Tab>('moves')
  const [walkStart, setWalkStart] = useState<number[] | null>(null)
  // Where the focus goes after the next render, set by the handlers below.
  const focusTarget = useRef<{ kind: 'move' | 'panel'; ply: number } | null>(null)

  const boardPly = Math.min(selected, lastPly)
  const fixMove = fixPly === null ? null : fixPly <= lastPly ? game.moves[fixPly - 1] ?? null : pending && fixPly === pending.ply ? pending : null
  const fixCell: PlacedCell | null = fixMove === null ? null : fixMove.ply <= lastPly ? cells[fixMove.ply - 1]?.cell ?? null : nextCell?.cell ?? null
  const candidates = useMemo(() => (fixMove ? rankFixCandidates(game, fixMove, fixCell) : []), [game, fixMove, fixCell])
  const fixPhoto = useMemo(() => {
    const page = (fixCell as PlacedCell | null)?.place?.page ?? 1
    return photos?.find((p) => p.page === page) ?? photos?.[0] ?? null
  }, [photos, fixCell])

  const openNow = useMemo(() => [...flaggedPlies(moves), ...(pending ? [pending.ply] : [])], [moves, pending])
  const walkList = walkStart ? walkPlies(walkStart, openNow) : null
  const walkIndex = walkList && fixPly !== null ? walkList.indexOf(fixPly) : -1
  const walk: FixWalk | null =
    walkList && walkIndex !== -1
      ? {
          index: walkIndex + 1,
          total: walkList.length,
          onPrevious: walkIndex > 0 ? () => open(walkList[walkIndex - 1]!) : null,
          onNext: walkIndex < walkList.length - 1 ? () => open(walkList[walkIndex + 1]!) : null,
        }
      : null

  const reading: ReadingCell[] = useMemo(() => {
    const plyOf = new Map<number, number>()
    cells.forEach((ref, i) => ref && plyOf.set(ref.slot, i + 1))
    if (pending && nextCell) plyOf.set(nextCell.slot, pending.ply)
    return slotsOf(scan).map((ref) => ({ ref, ply: plyOf.get(ref.slot) ?? null }))
  }, [scan, cells, pending, nextCell])

  // Moves the focus where a change left it: into the fix panel when it
  // opens, and back to the move in the list when it closes. Nothing else
  // moves the focus, and nothing moves on by itself.
  useEffect(() => {
    const want = focusTarget.current
    if (!want) return
    focusTarget.current = null
    const box = root.current
    const target =
      want.kind === 'panel'
        ? box?.querySelector<HTMLElement>('[data-slot="fix-panel"] h3')
        : box?.querySelector<HTMLElement>(`[data-slot="move-list"] button[data-ply="${want.ply}"]`)
    target?.focus()
  })

  function select(ply: number) {
    setSelected(ply)
    if (fixPly !== null) {
      if (ply === 0) setFixPly(null)
      else setFixPly(ply)
    }
  }

  function open(ply: number) {
    setSelected(ply)
    setFixPly(ply)
    focusTarget.current = { kind: 'panel', ply }
  }

  function close() {
    const ply = fixPly
    setFixPly(null)
    setWalkStart(null)
    if (ply !== null && layout === 'laptop') focusTarget.current = { kind: 'move', ply }
  }

  async function confirm(san: string) {
    if (fixPly === null) return
    const ok = await session.confirm(fixPly, san)
    if (ok && !walk) close()
  }

  function skip() {
    if (fixPly === null) return
    session.skip(fixPly)
    if (!walk) close()
  }

  async function cutAtPly(ply: number) {
    const ok = await session.cut(ply)
    if (ok) {
      setFixPly(null)
      setWalkStart(null)
      setSelected((s) => Math.min(s, ply - 1))
    }
  }

  function startWalk() {
    if (openNow.length === 0) return
    setWalkStart(openNow)
    open(openNow[0]!)
  }

  function onCheckAction(action: CheckAction) {
    if (action === 'keep-result') void session.keepResult()
    else if (action === 'edit-details') onEditDetails?.()
    else if (action === 'keep-first' && short) void cutAtPly(short.nextPly)
    else if (action === 'fix-next' && short) open(short.nextPly)
  }

  const highlight = boardPly > 0 ? changedSquares(game.moves[boardPly - 1]!.fenBefore, fenAfter(game, boardPly)) : undefined
  const selectedMove = boardPly > 0 ? game.moves[boardPly - 1] : undefined

  const gameLine = <GameLine details={details} header={scan.header} onEditDetails={onEditDetails} />

  const photoPane = <PhotoPane photos={photos} reading={reading} selectedPly={selected} onSelect={open} />
  const movesPane = (
    <MoveList
      moves={moves}
      selectedPly={selected}
      filter={filter}
      onFilterChange={setFilter}
      onSelect={select}
      onOpen={open}
      header={gameLine}
      busy={session.updating}
    />
  )

  const fixPanel = fixMove ? (
    <FixPanel
      // A fresh panel for each move and each version of the game, so its
      // choice starts from that move's own candidates.
      key={`${fixMove.ply}:${session.fixes.length}`}
      move={fixMove}
      cell={fixCell}
      photo={fixPhoto}
      candidates={candidates}
      showBoard={layout === 'laptop'}
      updating={session.updating}
      error={session.error}
      canUndo={session.canUndo}
      skipped={session.skipped.has(fixMove.ply)}
      walk={walk}
      onConfirm={(san) => void confirm(san)}
      onSkip={skip}
      onCut={fixMove.ply > 1 ? () => void cutAtPly(fixMove.ply) : null}
      onUndo={session.undo}
      onClose={close}
    />
  ) : null

  const idle = (
    <FixPanelIdle
      summary={summary}
      onStart={openNow.length > 0 ? () => open(openNow[0]!) : undefined}
      onWalk={startWalk}
      busy={session.updating}
    />
  )

  const boardPane = (hideBoard: boolean) => (
    <div className="flex flex-col gap-4">
      {!hideBoard && <BoardAtMove fen={fenAfter(game, boardPly)} label={boardLabel(game, boardPly)} highlight={highlight} />}
      <BoardNav ply={boardPly} lastPly={lastPly} onGo={select} />
      {selectedMove && (
        <p data-slot="board-move" className="text-sm text-ink">
          <span className="font-semibold">{sanLabel(boardPly, selectedMove.san)}</span> · {describeSan(selectedMove.san)}
        </p>
      )}
      {layout === 'laptop' && (fixPanel ?? idle)}
      {layout === 'phone' && !fixPanel && idle}
      <GameChecks checks={checks} writtenResult={writtenResult} short={short} onAction={onCheckAction} busy={session.updating} />
    </div>
  )

  const top = (
    <ReviewTop
      summary={summary}
      offline={offline}
      details={details}
      updating={session.updating && !fixMove}
      canUndo={session.canUndo && !fixMove}
      onUndo={session.undo}
    />
  )

  if (layout === 'laptop') {
    return (
      <div ref={root} data-slot="review-panes" data-layout="laptop" className={cn('flex flex-col gap-4', className)}>
        {top}
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)] gap-6">
          <Pane id={`${ids}-photo`} title="Your photo">
            {photoPane}
          </Pane>
          <Pane id={`${ids}-moves`} title="Moves">
            {movesPane}
          </Pane>
          <Pane id={`${ids}-board`} title="Board">
            {boardPane(false)}
          </Pane>
        </div>
      </div>
    )
  }

  return (
    <div ref={root} data-slot="review-panes" data-layout="phone" className={cn('flex flex-col gap-3', fixMove && 'pb-[65vh]', className)}>
      {top}
      {fixMove && (
        <div data-slot="held-board" className="sticky top-0 z-30 flex items-center gap-3 border-b border-hairline bg-ground py-2">
          <BoardAtMove
            fen={fixMove.fenBefore}
            label={`Board before move ${Math.ceil(fixMove.ply / 2)}, ${fixMove.ply % 2 === 1 ? 'White' : 'Black'}`}
            className="w-36 flex-none"
          />
          <p className="text-sm text-ink">
            The board before {positionLabel(fixMove.ply).replace('Move', 'move')}
          </p>
        </div>
      )}
      <PhoneTabs ids={ids} tab={tab} onTab={setTab} />
      <div role="tabpanel" id={`${ids}-panel`} aria-labelledby={`${ids}-tab-${tab}`} data-tab={tab}>
        {tab === 'photo' && photoPane}
        {tab === 'moves' && movesPane}
        {tab === 'board' && boardPane(fixMove !== null)}
      </div>
      {fixPanel && (
        <div data-slot="fix-sheet" className="fixed inset-x-0 bottom-0 z-40 px-2 pb-2">
          <ScrollPanel label="Fix a move" className="max-h-[60vh] p-4 shadow-lg">
            {fixPanel}
          </ScrollPanel>
        </div>
      )}
    </div>
  )
}

function Pane({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} data-pane={title} className="flex min-w-0 flex-col gap-3">
      <h2 id={id} className="text-base font-semibold text-ink">
        {title}
      </h2>
      {children}
    </section>
  )
}

function PhoneTabs({ ids, tab, onTab }: { ids: string; tab: Tab; onTab: (tab: Tab) => void }) {
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const at = TABS.findIndex((t) => t.id === tab)
    const to =
      event.key === 'ArrowRight' ? (at + 1) % TABS.length
        : event.key === 'ArrowLeft' ? (at - 1 + TABS.length) % TABS.length
          : event.key === 'Home' ? 0
            : event.key === 'End' ? TABS.length - 1
              : -1
    if (to === -1) return
    event.preventDefault()
    onTab(TABS[to]!.id)
    document.getElementById(`${ids}-tab-${TABS[to]!.id}`)?.focus()
  }

  return (
    <div role="tablist" aria-label="Review" onKeyDown={onKeyDown} className="grid grid-cols-3 gap-1 rounded-md border border-hairline bg-surface-2 p-1">
      {TABS.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          id={`${ids}-tab-${t.id}`}
          aria-selected={t.id === tab}
          aria-controls={`${ids}-panel`}
          tabIndex={t.id === tab ? 0 : -1}
          onClick={() => onTab(t.id)}
          className={cn(
            TARGET,
            FOCUS_RING,
            'rounded-sm text-sm font-medium',
            t.id === tab ? 'border border-ink bg-surface text-ink' : 'border border-transparent text-ink',
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}

/** The line at the top: where the checking stands, offline, and a junior's privacy line. */
function ReviewTop({
  summary,
  offline,
  details,
  updating,
  canUndo,
  onUndo,
}: {
  summary: FlagSummary
  offline?: boolean
  details: GameDetails
  updating: boolean
  canUndo: boolean
  onUndo: () => void
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <p
          data-slot="review-summary"
          data-clear={summary.clear ? 'true' : 'false'}
          className={cn('rounded-sm px-2 py-1 text-sm font-semibold', summary.clear ? 'bg-mark-ok text-ok-950' : 'bg-mark-warn text-warn-950')}
        >
          {summary.words}
        </p>
        {!summary.clear && <p className="text-sm text-ink-muted">Sharing and export open once every move is checked.</p>}
        {canUndo && (
          <Button type="button" variant="ghost" className="h-11 px-3" disabled={updating} onClick={onUndo}>
            Undo last change
          </Button>
        )}
      </div>
      <p role="status" data-slot="review-updating" className="text-sm text-ink-muted empty:hidden">
        {updating ? 'Updating the rest of the game…' : ''}
      </p>
      {offline && (
        <p role="status" data-slot="review-offline" className="flex items-center gap-2 rounded-md border border-hairline bg-surface-2 p-3 text-sm text-ink">
          <CloudOff className="size-4 flex-none" aria-hidden="true" />
          You're offline. Checking and fixing still work; your changes are sent when you're back online.
        </p>
      )}
      {details.juniorFirstName && (
        <p data-slot="review-junior" className="flex items-center gap-2 text-sm text-ink">
          <Lock className="size-4 flex-none" aria-hidden="true" />
          {details.juniorFirstName}'s game · only you and your family can see it
        </p>
      )}
    </div>
  )
}

/** The game line: the players, the event and the weekday date, and Edit game details. */
function GameLine({
  details,
  header,
  onEditDetails,
}: {
  details: GameDetails
  header: RawScan['header']
  onEditDetails?: () => void
}) {
  const white = details.white || header.whiteName || null
  const black = details.black || header.blackName || null
  const event = details.event || header.event || null
  const round = details.round ?? header.round ?? null
  const board = details.board ?? header.board ?? null
  const nothingRead = !white && !black && !event
  const facts = [
    event,
    details.section,
    round !== null && round !== '' ? `Round ${round}` : null,
    board !== null && board !== '' ? `Board ${board}` : null,
    details.playedOn ? formatDate(details.playedOn) : null,
  ].filter(Boolean)

  return (
    <div data-slot="game-line" className="flex flex-col gap-1">
      {nothingRead ? (
        <p className="text-sm text-ink">We couldn't read the names or the event on the sheet. Add them in Edit game details.</p>
      ) : (
        <p className="text-sm font-semibold text-ink">
          {white ?? 'White'} <span className="font-normal text-ink-muted">vs</span> {black ?? 'Black'}
        </p>
      )}
      {facts.length > 0 && <p className="text-sm text-ink-muted">{facts.join(' · ')}</p>}
      {details.matchedFromPairings && <p className="text-xs text-ink-muted">Names and colours matched from the pairings</p>}
      {onEditDetails && (
        <button
          type="button"
          onClick={onEditDetails}
          className={cn(TARGET, FOCUS_RING, 'self-start rounded-md border border-hairline bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-2')}
        >
          Edit game details
        </button>
      )}
    </div>
  )
}
