// src/areas/admin/components/DirectorsModal.tsx
// Assign or remove tournament directors. Used by admins and club reps, and,
// with standingDirectors on, by the president on the LCA-run events the
// president created; the server (directors.ts) enforces who may assign for
// which event. Naming a director gives them that event alone and never
// changes their role.
import { useEffect, useState, useRef } from 'react'
import { X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  adminAssignTournamentDirector,
  adminGetTournamentDirectors,
  adminRemoveTournamentDirector,
  type ApiTournamentDirector,
  type ApiTournamentListItem,
} from '@/lib/api'
import { FEATURES } from '@/lib/features'
import { cn } from '@/lib/utils'
import { GOLD_BUTTON as GOLD } from '@/lib/brand'
import { memberSearchWords, useMemberSearch } from '@/areas/admin/useMemberSearch'
import { useDirectorNameSearch } from '@/areas/admin/useDirectorNameSearch'

/**
 * The note under the search with standingDirectors on. Naming a director
 * writes a tournament_directors row and nothing else, so the note says so;
 * today's note, kept while the switch is off, says the member is given a
 * role, which no request does.
 */
export const DIRECTOR_NOTE = 'A director you add runs this event only. Adding one never changes their role.'

export function DirectorsModal({ tournament, onClose }: {
  tournament: Pick<ApiTournamentListItem, 'id' | 'name'>
  onClose: () => void
}) {
  // The sheet takes the focus as it opens, so it is read out and Escape closes it.
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { box.current?.focus() }, [])
  const [directors, setDirectors] = useState<ApiTournamentDirector[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const dirs = await adminGetTournamentDirectors(tournament.id)
        if (!cancelled) setDirectors(dirs)
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load directors')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [tournament.id])

  // Directors are often not members of the organizing club, so reps search the whole (read-only) directory, same as
  // admins. The server finds them by name or email, leaving out the event's directors.
  const chosen = directors.map((d) => d.member_id)
  // Someone the member list is closed to, a regional representative among them, searches by name instead.
  const [namesOnly, setNamesOnly] = useState(false)
  const list = useMemberSearch(namesOnly ? '' : search, { minLength: 2, exclude: chosen })
  if (list.refused && !namesOnly) setNamesOnly(true)
  const names = useDirectorNameSearch(tournament.id, namesOnly ? search : '', chosen)
  const found = namesOnly ? names : list
  const problem = namesOnly ? names.problem : list.refused ? null : memberSearchWords(list)
  const matches: Array<{ id: string; full_name: string; email?: string; uscf_id?: string | null }> = found.matches

  async function assign(memberId: string) {
    setBusyId(memberId)
    setError(null)
    try {
      const dirs = await adminAssignTournamentDirector(tournament.id, memberId)
      setDirectors(dirs)
      setSearch('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign director')
    } finally {
      setBusyId(null)
    }
  }

  async function remove(memberId: string) {
    setBusyId(memberId)
    setError(null)
    try {
      const dirs = await adminRemoveTournamentDirector(tournament.id, memberId)
      setDirectors(dirs)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove director')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
      style={{ background: 'rgba(0,0,0,0.45)' }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby="directors-title" tabIndex={-1} onKeyDown={(e) => { if (e.key === 'Escape') onClose() }}
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-2xl border bg-background p-6 shadow-lg outline-none sm:rounded-xl">
        <div className="mx-auto mb-4 h-1 w-9 rounded-full bg-border sm:hidden" />
        <div className="mb-1 flex items-start justify-between">
          <h3 id="directors-title" className="text-base font-semibold text-ink">Tournament directors</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="text-muted-foreground hover:text-foreground"><X className="size-4" /></button>
        </div>
        <p className="mb-5 text-sm text-muted-foreground">
          {tournament.name}: directors can manage the roster, pairings, and results.
        </p>

        {error && (
          <p className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {error}
          </p>
        )}

        {loading ? (
          <p className="text-sm text-muted-foreground" role="status">Loading…</p>
        ) : (
          <>
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Current directors
            </p>
            {directors.length === 0 ? (
              <p className="mb-4 text-sm text-muted-foreground">No directors assigned yet.</p>
            ) : (
              <div className="mb-4">
                {directors.map((d) => (
                  <div key={d.member_id} className="flex items-center justify-between border-b border-border py-2 last:border-0">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{d.full_name}</p>
                      {d.email !== null && <p className="truncate text-xs text-muted-foreground">{d.email}</p>}
                    </div>
                    <button
                      type="button"
                      disabled={busyId === d.member_id}
                      onClick={() => remove(d.member_id)}
                      className="text-xs text-muted-foreground hover:text-destructive disabled:opacity-50"
                    >
                      {busyId === d.member_id ? 'Removing…' : 'Remove'}
                    </button>
                  </div>
                ))}
              </div>
            )}

            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Add a director
            </p>
            <Input
              placeholder={namesOnly ? 'Search members by name…' : 'Search members by name or email…'}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {problem ? (
              <p className="mt-2 text-xs text-muted-foreground">{problem}</p>
            ) : found.searched && (
              matches.length > 0 ? (
                <div className="mt-2 overflow-hidden rounded-lg border">
                  {matches.map((m) => (
                    <div key={m.id} className="flex items-center justify-between border-b border-border px-3 py-2 last:border-0">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{m.full_name}</p>
                        {namesOnly
                          ? m.uscf_id && <p className="truncate text-xs text-muted-foreground">US Chess ID {m.uscf_id}</p>
                          : <p className="truncate text-xs text-muted-foreground">{m.email}</p>}
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        className={cn('h-7 text-xs', GOLD)}
                        disabled={busyId === m.id}
                        onClick={() => assign(m.id)}
                      >
                        {busyId === m.id ? 'Adding…' : 'Add'}
                      </Button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-xs text-muted-foreground">No members match "{search.trim()}".</p>
              )
            )}
            <p className="mt-3 text-xs text-muted-foreground">
              {FEATURES.standingDirectors ? DIRECTOR_NOTE : (
                <>
                  Members you add are given the Tournament Director role automatically,
                  and it's removed again when they no longer direct any tournaments.
                </>
              )}
            </p>
          </>
        )}

        <Button variant="outline" className="mt-5 w-full" onClick={onClose}>Done</Button>
      </div>
    </div>
  )
}
