// src/areas/live/components/ResultsEntry.tsx
//
// Entering results at the board: one round of every section at once (or
// just one section), with one-tap buttons for the common results and a menu for forfeits and byes.
// Each result saves on its own; the table never reloads under the director.
import { useRef, useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeftRight, Check, Printer } from 'lucide-react'

import type { ApiTournamentGame } from '@/lib/api'
import { FEATURES } from '@/lib/features'
import { cn } from '@/lib/utils'

const QUICK = [
  { value: '1-0', label: '1-0' },
  { value: '1/2-1/2', label: '½-½' },
  { value: '0-1', label: '0-1' },
]
const OTHER = [
  { value: 'pending', label: 'Clear result' },
  { value: '1-0 F', label: '1-0 forfeit' },
  { value: '0-1 F', label: '0-1 forfeit' },
  { value: '0-0 F', label: 'Double forfeit' },
]

const ALL = '__all__'

/**
 * A chosen round or result. Navy with white words in the light look; in dark mode the card is navy too, so the chosen
 * one takes the ink colour instead and still stands out.
 */
const CHOSEN = 'border-brand-navy bg-brand-navy text-white dark:border-ink dark:bg-ink dark:text-ground'

export function ResultsEntry({ games, sections, onResult, onSwap, savedGameId, tournamentId, waitingGameIds, waitingNotes, keyboard, next, byes }: {
  /** Pairing the next round from here, once every result shown is in. */
  next?: { sections: (section: string) => boolean; pair: (sections: string[]) => void; busy: boolean; notes: readonly string[] }
  /** Players with no board in a section's latest round, who may be given a bye. */
  byes?: { unpaired: (section: string, round: number) => Array<{ id: string; name: string }>; give: (section: string, round: number, memberId: string, bye: 'half' | 'zero', board?: number) => void }
  /** Keyboard-first entry for a laptop: arrow keys move between boards, 1, 0 and D set the result, and the next board waiting is next. */
  keyboard?: boolean
  waitingNotes?: Readonly<Record<string, string>>
  /** Games whose shown result is still waiting to upload from this device. */
  waitingGameIds?: readonly string[]
  /** Shows print links for the selected round. */
  tournamentId?: string
  games: ApiTournamentGame[]
  sections: string[]
  onResult: (gameId: string, result: string) => void
  /** Swap White and Black on a board. */
  onSwap?: (game: ApiTournamentGame) => void
  savedGameId: string | null
}) {
  const withGames = sections.filter((s) => games.some((g) => g.section === s))
  // All sections at once by default; one section is a click away.
  const [section, setSection] = useState(withGames.length > 1 ? ALL : (withGames[0] ?? sections[0] ?? ''))
  const showAll = section === ALL && withGames.length > 1
  const shownSections = showAll ? withGames : [section === ALL ? withGames[0] ?? '' : section]
  // Each section opens on its own latest round, until the director picks a round for all of them.
  const latestIn = (sec: string) => games.reduce((n, g) => (g.section === sec && g.round > n ? g.round : n), 0)
  const rounds = [...new Set(games.filter((g) => shownSections.includes(g.section)).map((g) => g.round))].sort((a, b) => a - b)
  const [roundChoice, setRoundChoice] = useState<number | null>(null)
  const choice = roundChoice !== null && rounds.includes(roundChoice) ? roundChoice : null
  const roundOf = (sec: string) => choice ?? latestIn(sec)
  const own = new Set(shownSections.map(roundOf))
  /** The one round on screen, or undefined when the sections shown are on different rounds. */
  const round = own.size === 1 ? [...own][0] : undefined

  const boardsFor = (sec: string) => games
    .filter((g) => g.section === sec && g.round === roundOf(sec))
    .sort((a, b) => a.board - b.board)
  const missing = shownSections.reduce((n, sec) => n + boardsFor(sec).filter((g) => g.result === 'pending').length, 0)
  const printSection = showAll ? 'all' : shownSections[0]
  const toPair = next ? shownSections.filter((sec) => roundOf(sec) === latestIn(sec) && next.sections(sec)) : []

  const printLinks = (where: string, at: number) => (
    <span className="flex gap-3 text-sm">
      <Link to={`/tournaments/${tournamentId}/print?what=pairings&section=${encodeURIComponent(where)}&round=${at}`}
        className="inline-flex items-center gap-1 text-ink hover:underline">
        <Printer className="size-3.5" /> Print pairings
      </Link>
      <Link to={`/tournaments/${tournamentId}/print?what=alpha&section=${encodeURIComponent(where)}&round=${at}`}
        className="text-ink hover:underline">
        Alphabetical
      </Link>
    </span>
  )

  /** Swapping an unplayed board is asked about first; one with a result is asked about by the save itself. */
  const swap = onSwap && ((g: ApiTournamentGame) => {
    if (g.result === 'pending' && !window.confirm(
      `Swap colors on board ${g.board}? ${g.black_name ?? 'Black'} will have White and ${g.white_name ?? 'White'} will have Black.`,
    )) return
    onSwap(g)
  })

  if (games.length === 0) return <p className="mt-4 text-sm text-muted-foreground">No pairings yet.</p>

  return (
    <div className="mt-4">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        {withGames.length > 1 && (
          <select aria-label="Section" className="rounded-md border bg-background px-2.5 py-1.5 text-sm"
            value={section} onChange={(e) => { setSection(e.target.value); setRoundChoice(null) }}>
            <option value={ALL}>All sections</option>
            {withGames.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        )}
        <div className="flex flex-wrap gap-1" role="group" aria-label="Round">
          {rounds.map((r) => (
            <button key={r} type="button" onClick={() => setRoundChoice(r)} aria-pressed={r === round}
              className={cn('rounded-md border px-2.5 py-1 text-sm font-medium',
                r === round ? CHOSEN : 'text-muted-foreground hover:text-foreground')}>
              Rd {r}
            </button>
          ))}
        </div>
        {tournamentId && round !== undefined && printLinks(printSection, round)}
        <span className="ml-auto flex flex-wrap items-center gap-2">
          <span className={cn('text-sm', missing ? 'font-medium text-gold-ink-badge' : 'text-ok-700')}>
            {missing ? `${missing} result${missing === 1 ? '' : 's'} missing` : 'All results in'}
          </span>
          {next && !missing && toPair.length > 0 && (
            <button type="button" disabled={next.busy} onClick={() => { setRoundChoice(null); next.pair(toPair) }}
              className="rounded-md border border-transparent bg-primary px-3 py-1 text-sm font-semibold text-primary-foreground disabled:opacity-60">
              {next.busy ? 'Pairing…' : 'Pair next round'}
            </button>
          )}
        </span>
      </div>
      {next && next.notes.length > 0 && (
        <ul role="status" className="mb-3 space-y-1 rounded-lg border border-lca-gold/40 bg-lca-gold/10 px-3 py-2 text-sm text-ink">
          {next.notes.map((note) => <li key={note}>{note}</li>)}
        </ul>
      )}

      {keyboard && (
        <p id="result-keys" className="mb-3 hidden text-sm text-ink-muted sm:block">
          Keyboard: <kbd>Tab</kbd> into the boards, <kbd>↑</kbd> <kbd>↓</kbd> move, <kbd>1</kbd> White wins, <kbd>0</kbd> Black wins,{' '}
          <kbd>D</kbd> draw, <kbd>Delete</kbd> clears, <kbd>N</kbd> next board waiting. The next board waiting is selected after each result.
        </p>
      )}

      <div className="space-y-5">
        {shownSections.map((sec) => {
          const shown = boardsFor(sec)
          const secMissing = shown.filter((g) => g.result === 'pending').length
          const at = roundOf(sec)
          const out = byes && at === latestIn(sec) ? byes.unpaired(sec, at) : []
          return (
            <section key={sec} aria-label={showAll ? `${sec} section` : undefined}>
              {showAll && (
                <div className="mb-1.5 flex items-baseline justify-between gap-3 border-b-2 border-ink pb-1">
                  <h3 className="text-sm font-bold uppercase tracking-wide text-ink">
                    {sec}{round === undefined && <span className="ml-2 font-medium normal-case text-muted-foreground">Round {at}</span>}
                  </h3>
                  {shown.length > 0 && (
                    <span className={cn('text-xs', secMissing ? 'font-medium text-gold-ink-badge' : 'text-ok-700')}>
                      {secMissing ? `${secMissing} missing` : 'All in'}
                    </span>
                  )}
                </div>
              )}
              {showAll && round === undefined && tournamentId && <div className="mb-1.5">{printLinks(sec, at)}</div>}
              {shown.length === 0 ? (
                <p className="rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground">
                  Round {at} isn't paired in {sec} yet.
                </p>
              ) : (
                <BoardsTable shown={shown} onResult={onResult} onSwap={swap} onZero={byes && ((g) => { if (g.white_member_id) byes.give(sec, g.round, g.white_member_id, 'zero', g.board) })} savedGameId={savedGameId} waitingGameIds={waitingGameIds} waitingNotes={waitingNotes} keyboard={keyboard} />
              )}
              {out.length > 0 && (
                <div className="mt-2 rounded-lg border border-dashed px-3 py-2 text-sm">
                  <p className="text-muted-foreground">No board in round {at}. A late player can take a bye.</p>
                  <ul className="mt-1 space-y-1">
                    {out.map((p) => (
                      <li key={p.id} className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium text-ink">{p.name}</span>
                        <span className="flex gap-2">
                          {([['half', 'Half-point', '½ point bye'], ['zero', 'Zero-point', '0 point bye']] as const).map(([kind, words, label]) => (
                            <button key={kind} type="button" aria-label={`${words} bye for ${p.name}`} onClick={() => byes!.give(sec, at, p.id, kind)}
                              className="rounded-md border px-2 py-1 text-xs font-medium hover:border-ink/40">
                              {label}
                            </button>
                          ))}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )
        })}
      </div>
    </div>
  )
}

/** On a phone the column heads are not drawn, so each name carries its colour as a small letter, W or B, which a screen reader skips (the heads are still read). */
const PHONE_MARK = 'mr-1.5 inline-block w-3.5 text-xs font-semibold text-muted-foreground sm:hidden'
const PHONE_WHITE = <span aria-hidden="true" className={PHONE_MARK}>W</span>
const PHONE_BLACK = <span aria-hidden="true" className={PHONE_MARK}>B</span>

function BoardsTable({ shown, onResult, onZero, onSwap, savedGameId, waitingGameIds, waitingNotes, keyboard }: {
  keyboard?: boolean
  waitingNotes?: Readonly<Record<string, string>>
  waitingGameIds?: readonly string[]
  shown: ApiTournamentGame[]
  onResult: (gameId: string, result: string) => void
  onSwap?: (game: ApiTournamentGame) => void
  /** Makes a half-point bye worth nothing. */
  onZero?: (game: ApiTournamentGame) => void
  savedGameId: string | null
}) {
  // Under the new look each header cell says it heads its column; with
  // newLook off the cells are today's. A half point here is already ½.
  const headScope = FEATURES.newLook ? 'col' : undefined
  // Keyboard entry: one board at a time is in the tab order (the active one); the others are reached with the arrow keys.
  const [active, setActive] = useState<string | null>(null)
  const rowRefs = useRef(new Map<string, HTMLTableRowElement>())
  const activeId = active && shown.some((g) => g.id === active) ? active : shown[0]?.id
  const focusRow = (id: string | undefined) => { if (!id) return; setActive(id); rowRefs.current.get(id)?.focus() }
  const nextWaiting = (from: number) => {
    const after = [...shown.slice(from + 1), ...shown.slice(0, from)]
    return after.find((g) => g.black_member_id && g.result === 'pending') ?? shown[Math.min(from + 1, shown.length - 1)]
  }
  const onRowKey = (e: KeyboardEvent<HTMLTableRowElement>, g: ApiTournamentGame) => {
    if (!keyboard || e.ctrlKey || e.metaKey || e.altKey) return
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) return
    const i = shown.findIndex((x) => x.id === g.id)
    const enter = (result: string) => {
      e.preventDefault()
      if (!g.black_member_id) return
      onResult(g.id, result)
      focusRow(nextWaiting(i)?.id)
    }
    switch (e.key.toLowerCase()) {
      case 'arrowdown': e.preventDefault(); focusRow(shown[Math.min(i + 1, shown.length - 1)]?.id); break
      case 'arrowup': e.preventDefault(); focusRow(shown[Math.max(i - 1, 0)]?.id); break
      case 'home': e.preventDefault(); focusRow(shown[0]?.id); break
      case 'end': e.preventDefault(); focusRow(shown[shown.length - 1]?.id); break
      case 'n': e.preventDefault(); focusRow(nextWaiting(i)?.id); break
      case '1': enter('1-0'); break
      case '0': enter('0-1'); break
      case 'd': case '=': enter('1/2-1/2'); break
      case 'delete': case 'backspace': enter('pending'); break
      default:
    }
  }
  return (
      // On a phone each board is a block: the two names, then the result buttons across the full width, so a
      // result is one tap with no sideways scroll. From 640 pixels up it is the table it always was.
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-left text-sm max-sm:block sm:min-w-[560px]">
          <thead className="max-sm:sr-only">
            <tr className="border-b bg-muted/50">
              <th scope={headScope} className="w-12 px-3 py-2">Bd</th>
              <th scope={headScope} className="px-3 py-2">White</th>
              <th scope={headScope} className="px-3 py-2">Black</th>
              <th scope={headScope} className="px-3 py-2">Result</th>
            </tr>
          </thead>
          <tbody className="max-sm:block">
            {shown.map((g) => {
              const bye = !g.black_member_id
              return (
                <tr key={g.id} className={cn('border-b last:border-0 max-sm:grid max-sm:grid-cols-[2rem_minmax(0,1fr)] max-sm:gap-x-2 max-sm:px-3 max-sm:py-2', g.result === 'pending' && 'bg-lca-gold/[0.06]')}
                  ref={keyboard ? (el) => { if (el) rowRefs.current.set(g.id, el); else rowRefs.current.delete(g.id) } : undefined}
                  tabIndex={keyboard ? (g.id === activeId ? 0 : -1) : undefined}
                  onKeyDown={keyboard ? (e) => onRowKey(e, g) : undefined}
                  onFocus={keyboard ? () => setActive(g.id) : undefined}
                  aria-keyshortcuts={keyboard && !bye ? '1 0 D Delete N ArrowUp ArrowDown' : undefined}
                  aria-describedby={keyboard ? 'result-keys' : undefined}>
                  <td className="px-3 py-2 font-medium tabular-nums max-sm:row-span-2 max-sm:p-0 max-sm:pt-0.5">{g.board}</td>
                  <td className="px-3 py-2 max-sm:p-0 max-sm:py-0.5">{PHONE_WHITE}{g.white_name ?? g.white_member_id}</td>
                  <td className="px-3 py-2 max-sm:col-start-2 max-sm:p-0 max-sm:py-0.5">{bye ? <span className="text-muted-foreground">Bye</span> : <>{PHONE_BLACK}{g.black_name ?? g.black_member_id}</>}</td>
                  <td className="px-3 py-2 max-sm:col-span-2 max-sm:p-0 max-sm:pt-1.5">
                    {bye ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-muted-foreground">{g.result === 'bye-half' ? '½ point' : g.result === '0-0 F' ? '0 points' : '1 point'}</span>
                        <button type="button" onClick={() => onResult(g.id, g.result === 'bye-half' ? 'bye' : 'bye-half')}
                          aria-label={`Board ${g.board}: ${g.result === 'bye-half' ? 'make it a full-point bye' : 'make it a half-point bye'}`}
                          className="rounded-md border px-2 py-1 text-xs font-medium hover:border-ink/40">
                          {g.result === 'bye-half' ? 'Make it 1 point' : 'Make it ½ point'}
                        </button>
                        {onZero && g.result === 'bye-half' && (
                          <button type="button" onClick={() => onZero(g)} aria-label={`Board ${g.board}: make it a zero-point bye`}
                            className="rounded-md border px-2 py-1 text-xs font-medium hover:border-ink/40">
                            Make it 0 points
                          </button>
                        )}
                        {savedGameId === g.id && <Check className="size-4 text-ok-600" aria-label="Saved" />}
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1">
                        {QUICK.map((q) => (
                          <button key={q.value} type="button" onClick={() => onResult(g.id, q.value)}
                            aria-pressed={g.result === q.value}
                            className={cn('min-w-[3rem] rounded-md border px-2 py-1 text-sm font-medium tabular-nums whitespace-nowrap max-sm:min-w-11 max-sm:flex-1 max-sm:px-1',
                              g.result === q.value ? CHOSEN : 'hover:border-ink/40')}>
                            {q.label}
                          </button>
                        ))}
                        <select aria-label={`More results for board ${g.board}`}
                          className={cn('rounded-md border bg-background px-1.5 py-1 text-xs max-sm:w-[4.25rem]',
                            g.result.endsWith('F') && 'border-ink font-medium text-ink')}
                          value={OTHER.some((o) => o.value === g.result) && g.result !== 'pending' ? g.result : ''}
                          onChange={(e) => e.target.value && onResult(g.id, e.target.value)}>
                          <option value="">More…</option>
                          {OTHER.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                        {onSwap && (
                          <button type="button" onClick={() => onSwap(g)} title="Swap colors"
                            aria-label={`Swap colors on board ${g.board}`}
                            className="rounded-md p-1 text-muted-foreground hover:text-ink">
                            <ArrowLeftRight className="size-3.5" />
                          </button>
                        )}
                        {savedGameId === g.id && <Check className="size-4 text-ok-600" aria-label="Saved" />}
                        {waitingGameIds?.includes(g.id) && <span className="text-xs font-medium text-ink-muted">{waitingNotes?.[g.id] ?? 'Waiting to upload'}</span>}
                      </div>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
  )
}
