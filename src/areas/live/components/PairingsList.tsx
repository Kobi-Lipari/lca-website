// src/areas/live/components/PairingsList.tsx
//
// One section's pairings as a real table: Board, White, Black, Result. A
// collapsed section shows only its heading button. A row that matches the
// typed letters takes an edge in the gold-ink token with the letters marked;
// the row the Enter key is on takes a heavier edge. A game with no result
// yet leaves its cell blank and reads as "No result yet". Byes are written in
// words with the standings' codes.
import type { LiveGame } from '../api'
import { Marked } from './FindYourBoard'
import { ColorMark } from '@/components/ResultCell'
import { byeWords, isBye, matches, matchesName, playerLine, playerRows, resultText, sortGames, type PairingsOrder } from './pairingsModel'
import { useTextSize } from '../textSize'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'

const BODY = { small: 'text-sm', medium: 'text-base', large: 'text-[21px]' } as const
const BOARD = { small: 'text-base', medium: 'text-lg', large: 'text-2xl' } as const

export function PairingsList({ name, games, order, query, open, onToggle, roomNote, viewerId, activeId }: {
  name: string
  games: LiveGame[]
  order: PairingsOrder
  query: string
  open: boolean
  onToggle: () => void
  roomNote: string | null
  viewerId: string | null
  activeId: string | null
}) {
  const size = useTextSize()
  const rows = sortGames(games, order)
  const panelId = `section-${name.replace(/[^a-z0-9]+/gi, '-')}`
  return (
    <section aria-label={`${name} pairings`} className="rounded-lg border border-border bg-card print:break-inside-avoid print:border-0">
      <h2 className="m-0">
        <button type="button" aria-expanded={open} aria-controls={panelId} onClick={onToggle}
          className="flex min-h-11 w-full items-center justify-between gap-2 px-4 py-2 text-left font-heading text-xl font-bold text-foreground">
          <span>{name} <span className="font-sans text-sm font-normal text-muted-foreground">{games.length} {games.length === 1 ? 'game' : 'games'}</span></span>
          <span aria-hidden="true" className="print:hidden">{open ? '−' : '+'}</span>
        </button>
      </h2>
      {roomNote && open && <p className="px-4 pb-2 text-sm text-muted-foreground">{roomNote}</p>}
      <div id={panelId} hidden={!open} className="overflow-x-auto">
        {order === 'name' ? (
          <Table className={BODY[size]}>
            <caption className="sr-only">{name} pairings, alphabetical by player</caption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Player</TableHead>
                <TableHead scope="col">Board</TableHead>
                <TableHead scope="col">Color</TableHead>
                <TableHead scope="col">Opponent</TableHead>
                <TableHead scope="col">Result</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {playerRows(games).map((r) => {
                const hit = matchesName(r.name, query)
                const own = viewerId != null && (r.game.whiteId === viewerId || r.game.blackId === viewerId)
                const result = resultText(r.game)
                return (
                  <TableRow
                    key={r.key}
                    data-game-id={r.game.id}
                    data-match={hit ? 'true' : undefined}
                    data-own={own ? 'true' : undefined}
                    className={cn(hit && 'shadow-[inset_4px_0_0_var(--gold-ink)]', r.game.id === activeId && hit && 'shadow-[inset_8px_0_0_var(--gold-ink)]')}
                  >
                    <TableCell className="font-medium"><Marked text={playerLine(r.name, r.rating) || 'No player'} query={query} /></TableCell>
                    <TableCell className={cn('font-mono font-bold tabular-nums', BOARD[size])}>{r.color ? r.game.board : ''}</TableCell>
                    <TableCell>
                      {r.color ? (
                        <span className="inline-flex items-center gap-2"><ColorMark color={r.color} className="size-4" />{r.color === 'white' ? 'White' : 'Black'}</span>
                      ) : <span className="italic">{byeWords(r.game)}</span>}
                    </TableCell>
                    <TableCell>{r.opponent}</TableCell>
                    <TableCell className="font-mono tabular-nums">
                      {result || (r.color ? <span className="sr-only">No result yet</span> : '')}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        ) : (
        <Table className={BODY[size]}>
          <caption className="sr-only">{name} pairings, by board</caption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Board</TableHead>
              <TableHead scope="col">White</TableHead>
              <TableHead scope="col">Black</TableHead>
              <TableHead scope="col">Result</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((g) => {
              const hit = matches(g, query)
              const own = viewerId != null && (g.whiteId === viewerId || g.blackId === viewerId)
              const bye = isBye(g)
              const result = resultText(g)
              return (
                <TableRow
                  key={g.id}
                  data-game-id={g.id}
                  data-match={hit ? 'true' : undefined}
                  data-own={own ? 'true' : undefined}
                  className={cn(hit && 'shadow-[inset_4px_0_0_var(--gold-ink)]', g.id === activeId && hit && 'shadow-[inset_8px_0_0_var(--gold-ink)]')}
                >
                  <TableCell className={cn('font-mono font-bold tabular-nums', BOARD[size])}>{g.board}</TableCell>
                  <TableCell><Marked text={playerLine(g.whiteName, g.whiteRating) || 'No player'} query={query} /></TableCell>
                  <TableCell>
                    {bye && !g.blackId ? <span className="italic">{byeWords(g)}</span> : <Marked text={playerLine(g.blackName, g.blackRating) || 'No player'} query={query} />}
                  </TableCell>
                  <TableCell className="font-mono tabular-nums">
                    {result || (bye ? '' : <span className="sr-only">No result yet</span>)}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
        )}
      </div>
    </section>
  )
}
