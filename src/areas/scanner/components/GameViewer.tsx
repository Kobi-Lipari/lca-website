// src/areas/scanner/components/GameViewer.tsx
//
// A scanned game, read only (WS15 parts 5 and 7): for a game shared with
// Anyone with the link (/g/:slug), and ready for the crosstable's game sheet
// and the Key game block on the event's results page. The board in piece
// images, the moves, Play through (First · Back · Forward · Last, and the
// arrow keys), Open in lichess and Download PGN. Never the photo, the
// reading or who scanned it: it is given the PGN and the game line only.
import { useId, useMemo, useState } from 'react'
import { Download, ExternalLink } from 'lucide-react'

import { ScrollPanel } from '@/components/ScrollPanel'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHeader } from '@/components/ui/table'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { downloadText, lichessUrl, pgnFileName, playPgn } from '../gamePgn'
import { resultWords } from '../gameWords'
import { describeSan, moveNumber, sanLabel, sideOf } from '../reviewModel'
import { BoardAtMove, BoardNav } from './BoardAtMove'
import { FOCUS_RING, TARGET } from './reviewClasses'

export interface GameViewerProps {
  pgn: string
  whiteName: string | null
  blackName: string | null
  eventName?: string | null
  section?: string | null
  round?: number | null
  board?: number | null
  /** 'YYYY-MM-DD'. */
  playedOn?: string | null
  result?: string | null
  /** The heading level of the game's title, so it fits the page it sits in. */
  headingLevel?: 1 | 2 | 3
  /** Where the board starts: the final position (the default) or the start. */
  startAt?: 'end' | 'start'
  className?: string
}

const ACTION = cn(TARGET, FOCUS_RING, 'inline-flex items-center gap-2 rounded-md border border-hairline bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-2')

export function GameViewer({
  pgn,
  whiteName,
  blackName,
  eventName,
  section,
  round,
  board,
  playedOn,
  result,
  headingLevel = 2,
  startAt = 'end',
  className,
}: GameViewerProps) {
  const ids = useId()
  const played = useMemo(() => playPgn(pgn), [pgn])
  const last = played?.sans.length ?? 0
  const [ply, setPly] = useState(startAt === 'end' ? last : 0)
  const Heading = `h${headingLevel}` as 'h1' | 'h2' | 'h3'
  const white = whiteName || 'White'
  const black = blackName || 'Black'
  const facts = [eventName, section, round ? `Round ${round}` : null, board ? `Board ${board}` : null, playedOn ? formatDate(playedOn) : null].filter(Boolean)

  const rows = useMemo(() => {
    const sans = played?.sans ?? []
    const out: Array<{ n: number; white: string; black: string | null }> = []
    for (let i = 0; i < sans.length; i += 2) out.push({ n: i / 2 + 1, white: sans[i]!, black: sans[i + 1] ?? null })
    return out
  }, [played])

  const title = (
    <div className="flex flex-col gap-1">
      <Heading id={`${ids}-title`} className="text-xl font-bold text-ink">
        {white} <span className="font-normal text-ink-muted">vs</span> {black}
      </Heading>
      <p className="text-sm text-ink">{resultWords(result ?? played?.result ?? null)}</p>
      {facts.length > 0 && <p className="text-sm text-ink-muted">{facts.join(' · ')}</p>}
    </div>
  )

  if (!played) {
    return (
      <section aria-labelledby={`${ids}-title`} data-slot="game-viewer" className={cn('flex flex-col gap-4', className)}>
        {title}
        <p role="alert" className="text-sm text-ink">This game's moves could not be read.</p>
      </section>
    )
  }

  const move = ply > 0 ? played.sans[ply - 1] : undefined
  const label = ply === 0 ? `Starting position, ${white} vs ${black}` : `Board after move ${moveNumber(ply)}, ${sideOf(ply)}: ${move}, ${describeSan(move!)}`

  return (
    <section aria-labelledby={`${ids}-title`} data-slot="game-viewer" className={cn('flex flex-col gap-4', className)}>
      {title}
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-3">
          <BoardAtMove fen={played.fens[ply]!} label={label} />
          <section aria-labelledby={`${ids}-play`} className="flex flex-col gap-2">
            <h3 id={`${ids}-play`} className="text-sm font-semibold text-ink">
              Play through
            </h3>
            <BoardNav ply={ply} lastPly={last} onGo={setPly} />
            {move && (
              <p className="text-sm text-ink">
                <span className="font-semibold">{sanLabel(ply, move)}</span> · {describeSan(move)}
              </p>
            )}
          </section>
        </div>
        <div className="flex flex-col gap-3">
          <ScrollPanel label="Moves" className="max-h-96">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Move</TableHead>
                  <TableHead scope="col">White</TableHead>
                  <TableHead scope="col">Black</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.n}>
                    <TableRowHeader className="tabular-nums">{row.n}</TableRowHeader>
                    <TableCell>
                      <MoveButton san={row.white} ply={row.n * 2 - 1} current={ply} onGo={setPly} />
                    </TableCell>
                    <TableCell>{row.black && <MoveButton san={row.black} ply={row.n * 2} current={ply} onGo={setPly} />}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </ScrollPanel>
          <div className="flex flex-wrap gap-2">
            <a href={lichessUrl(played.sans)} target="_blank" rel="noopener noreferrer" className={ACTION}>
              <ExternalLink className="size-4" aria-hidden="true" /> Open in lichess
            </a>
            <button type="button" className={ACTION} onClick={() => downloadText(pgnFileName({ whiteName, blackName, playedOn }), pgn)}>
              <Download className="size-4" aria-hidden="true" /> Download PGN
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}

function MoveButton({ san, ply, current, onGo }: { san: string; ply: number; current: number; onGo: (ply: number) => void }) {
  const on = ply === current
  return (
    <button
      type="button"
      aria-current={on ? 'step' : undefined}
      aria-label={`${sanLabel(ply, san)}, ${describeSan(san)}`}
      onClick={() => onGo(ply)}
      className={cn(TARGET, FOCUS_RING, 'rounded-sm px-2 font-mono text-sm tabular-nums text-ink', on ? 'border border-ink bg-surface-2 font-semibold' : 'border border-transparent hover:bg-surface-2')}
    >
      {san}
    </button>
  )
}
