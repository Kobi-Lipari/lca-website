// src/areas/live/components/BoardTable.tsx
//
// One section's boards as a scoreboard (switch scoreboard): Bd, White, Result,
// Black, as a tournament hall's wall sheet reads. The header row stays in view
// under the site's header while the page scrolls; the table fits the narrowest
// phone, long names wrapping, so nothing scrolls sideways. A result is a small
// chip; a game with none says Playing once its round has begun and is blank
// before that. The rows of the people the reader looks for (themselves, their
// children, a name they typed) sit on pale gold with a gold edge and bold
// names, so they show by more than colour.
import type { LiveGame } from '../api'
import { useTextSize } from '../textSize'
import { chipText } from '../scoreboardModel'
import { Marked } from './FindYourBoard'
import { isBye, resultText, sortGames } from './pairingsModel'
import { cn } from '@/lib/utils'

const BODY = { small: 'text-sm', medium: 'text-base', large: 'text-[21px]' } as const

const HEAD = 'sticky top-[var(--header-h,0px)] z-10 border-b border-hairline bg-surface-2 px-2 py-2.5 text-xs font-semibold uppercase tracking-wide text-ink-muted sm:px-3 print:static'
const CELL = 'border-b border-hairline px-2 py-2.5 align-middle group-last/row:border-b-0 sm:px-3'

function Side({ name, rating, query, strong }: { name: string | null; rating: number | null; query: string; strong: boolean }) {
  if (!name) return <span className="text-ink-muted">No player</span>
  return (
    <>
      <span className={cn('break-words text-ink', strong ? 'font-bold' : 'font-medium')}><Marked text={name} query={query} /></span>
      {rating != null && <span className={cn('block text-sm tabular-nums sm:ml-2 sm:inline', strong ? 'text-ink' : 'text-ink-muted')}>{rating}</span>}
    </>
  )
}

/** The result of one game as a chip, with the words a screen reader hears when it is blank. */
function ResultChip({ game, started }: { game: LiveGame; started: boolean }) {
  const text = chipText(game, resultText(game))
  if (text) return <span data-slot="result-chip" className="inline-flex min-w-11 justify-center rounded-md bg-quiet-100 px-1.5 py-1 text-sm leading-none font-bold whitespace-nowrap text-ink">{text}</span>
  if (started) return <span data-slot="result-chip" data-state="playing" className="inline-flex rounded-md border border-hairline bg-surface px-1.5 py-1 text-xs leading-none font-medium text-ink">Playing</span>
  return <span className="sr-only">No result yet</span>
}

export function BoardTable({ name, games, started, people, query = '', activeId = null }: {
  /** The section's name, for the table's own name. */
  name: string
  games: LiveGame[]
  /** Whether the round has begun, so a game with no result is being played. */
  started: boolean
  /** The ids of the people whose rows stand out. */
  people: ReadonlySet<string>
  /** Letters to mark inside the names. */
  query?: string
  /** The game the Enter key is on, on the live page. */
  activeId?: string | null
}) {
  const size = useTextSize()
  return (
    <div className="rounded-xl border border-hairline bg-surface print:border-0">
      <table className={cn('w-full table-fixed border-separate border-spacing-0 text-left', BODY[size])}>
        <caption className="sr-only">{name} pairings, by board</caption>
        <colgroup><col className="w-12 sm:w-16" /><col /><col className="w-[5.25rem] sm:w-28" /><col /></colgroup>
        <thead>
          <tr>
            <th scope="col" aria-label="Board" className={cn(HEAD, 'rounded-tl-xl')}>Bd</th>
            <th scope="col" className={HEAD}>White</th>
            <th scope="col" className={cn(HEAD, 'text-center')}>Result</th>
            <th scope="col" className={cn(HEAD, 'rounded-tr-xl')}>Black</th>
          </tr>
        </thead>
        <tbody>
          {sortGames(games, 'board').map((g) => {
            const white = !!g.whiteId && people.has(g.whiteId)
            const black = !!g.blackId && people.has(g.blackId)
            const mine = white || black
            const bye = isBye(g)
            return (
              <tr
                key={g.id} data-game-id={g.id} data-own={mine ? 'true' : undefined} data-match={mine ? 'true' : undefined}
                className={cn('group/row break-inside-avoid', mine && 'bg-status-soon-tint', g.id === activeId && 'outline outline-2 -outline-offset-2 outline-gold-ink')}
              >
                <td className={cn(CELL, 'font-bold text-ink tabular-nums', mine && 'shadow-[inset_4px_0_0_var(--gold-ink)]')}>
                  {bye ? <span className="sr-only">No board</span> : g.board}
                </td>
                <td className={CELL}><Side name={g.whiteName} rating={g.whiteRating} query={query} strong={white} /></td>
                <td className={cn(CELL, 'text-center')}><ResultChip game={g} started={started} /></td>
                <td className={CELL}>
                  {bye && !g.blackId
                    ? <span className={cn(mine ? 'text-ink' : 'text-ink-muted')}>{g.result === 'bye' ? 'Full-point bye' : g.result === 'bye-half' ? 'Half-point bye' : 'Not paired'}</span>
                    : <Side name={g.blackName} rating={g.blackRating} query={query} strong={black} />}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
