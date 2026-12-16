// src/areas/live/components/FindYourBoard.tsx
//
// The find box. Typing highlights the matching rows (the page does that) and
// nothing is written beside the box: the highlighted row is the answer. Enter
// moves to the next match. For anyone with no board to pin it also carries
// the invitation to log in.
import { Link } from 'react-router-dom'

export function FindYourBoard({ query, onQuery, onNext, showLogin = true }: { query: string; onQuery: (q: string) => void; onNext: () => void; showLogin?: boolean }) {
  return (
    <div className="print:hidden" data-testid="find-your-board">
      <label htmlFor="find-your-board" className="block text-sm font-semibold text-foreground">Find your board</label>
      <input
        id="find-your-board"
        type="search"
        value={query}
        autoComplete="off"
        placeholder="Type your name"
        onChange={(e) => onQuery(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onNext() } }}
        className="mt-1 min-h-11 w-full rounded-md border border-border bg-card px-3 text-base text-foreground"
      />
      {showLogin && (
        <p className="mt-2 text-sm text-muted-foreground">
          Playing today? <Link to="/login" className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-2">Log in</Link> and your own board is pinned here.
        </p>
      )}
    </div>
  )
}

/** The typed letters marked inside a name. */
export function Marked({ text, query }: { text: string; query: string }) {
  const q = query.trim()
  if (!q) return <>{text}</>
  const i = text.toLowerCase().indexOf(q.toLowerCase())
  if (i < 0) return <>{text}</>
  return <>{text.slice(0, i)}<mark className="rounded-sm bg-transparent font-bold text-inherit underline decoration-2 underline-offset-2">{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length)}</>
}
