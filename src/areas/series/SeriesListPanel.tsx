// src/areas/series/SeriesListPanel.tsx
//
// Admin → Tournaments → Grand Prix series (Phase 5, gpSeries; LCA admins only). Each series has a name, a season, how it
// scores and the events that count, picked from a list of the site's events. Saving replaces the whole list; nothing
// changes for visitors until it is saved. The server checks the same limits (domain/series/list) and that every event
// exists. SeriesListEditor draws from props, so it can be seen without a server.
import { useEffect, useId, useMemo, useState, type FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { SERIES_LIMITS, type SeriesEntry } from '@domain/series/list'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { getAdminSeries, saveAdminSeries } from './adminClient'
import { blankDraft, draftsToEntries, toDraft, type Draft, type PickerEvent } from './draftModel'
import { useAuth } from '@/contexts/auth-context'
import { FEATURES } from '@/lib/features'

export function SeriesListEditor({ initial, tournaments, onSave }: { initial: readonly SeriesEntry[]; tournaments: readonly PickerEvent[]; onSave: (list: SeriesEntry[]) => Promise<SeriesEntry[]> }) {
  const base = useId()
  const [drafts, setDrafts] = useState<Draft[]>(() => initial.map(toDraft))
  const [counter, setCounter] = useState(1)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)

  const change = (key: string, patch: Partial<Draft>) => { setSaved(null); setDrafts((all) => all.map((d) => (d.key === key ? { ...d, ...patch } : d))) }

  async function save(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setSaved(null)
    const r = draftsToEntries(drafts)
    if (r.error !== null) { setError(r.error); return }
    setSaving(true)
    try {
      const list = await onSave(r.list)
      setDrafts(list.map(toDraft))
      setSaved(list.length === 0 ? 'Saved. There are no series.' : `Saved. ${list.length === 1 ? '1 series is' : `${list.length} series are`} on the site.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the series.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="space-y-6" noValidate aria-labelledby={`${base}-title`}>
      <h3 id={`${base}-title`} className="text-lg font-bold text-ink">Grand Prix series</h3>
      <p className="text-sm text-muted-foreground">
        A series adds up points from the finished events you pick. Players are placed by their place in their section. Nothing shows on the site until you save.
      </p>
      {drafts.length === 0 && <p>No series yet.</p>}
      {drafts.map((d, i) => (
        <SeriesFields key={d.key} draft={d} index={i} idBase={`${base}-${d.key}`} tournaments={tournaments}
          onChange={(patch) => change(d.key, patch)} onRemove={() => { setSaved(null); setDrafts((all) => all.filter((x) => x.key !== d.key)) }} />
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" className="min-h-11" disabled={drafts.length >= SERIES_LIMITS.series}
          onClick={() => { setSaved(null); setDrafts((all) => [...all, blankDraft(counter)]); setCounter((n) => n + 1) }}>
          <Plus className="size-4" aria-hidden="true" /> Add a series
        </Button>
        <Button type="submit" className="min-h-11" disabled={saving}>{saving ? 'Saving' : 'Save the series list'}</Button>
      </div>
      <div aria-live="polite">
        {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        {saved && <p role="status" className="text-sm text-ink">{saved}</p>}
      </div>
    </form>
  )
}

function SeriesFields({ draft: d, index, idBase, tournaments, onChange, onRemove }: {
  draft: Draft; index: number; idBase: string; tournaments: readonly PickerEvent[]; onChange: (patch: Partial<Draft>) => void; onRemove: () => void
}) {
  const [filter, setFilter] = useState('')
  const known = useMemo(() => new Set(tournaments.map((t) => t.id)), [tournaments])
  const options = useMemo(() => {
    const unknown = d.events.filter((id) => !known.has(id)).map((id) => ({ id, name: `Event ${id} (not in the list below)`, date: '' }))
    return [...unknown, ...tournaments]
  }, [d.events, tournaments, known])
  const shown = options.filter((o) => d.events.includes(o.id) || o.name.toLowerCase().includes(filter.trim().toLowerCase()))
  const toggle = (id: string) => onChange({ events: d.events.includes(id) ? d.events.filter((e) => e !== id) : [...d.events, id] })
  const field = 'mt-1 min-h-11 w-full'

  return (
    <fieldset className="rounded-lg border border-border p-4">
      <legend className="px-1 text-base font-semibold text-ink">{d.name.trim() || `Series ${index + 1}`}</legend>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><Label htmlFor={`${idBase}-name`}>Name</Label><Input id={`${idBase}-name`} className={field} value={d.name} maxLength={SERIES_LIMITS.name} onChange={(e) => onChange({ name: e.target.value })} /></div>
        <div><Label htmlFor={`${idBase}-season`}>Season</Label><Input id={`${idBase}-season`} className={field} value={d.season} maxLength={SERIES_LIMITS.season} placeholder="2026-27" onChange={(e) => onChange({ season: e.target.value })} /></div>
        <div className="sm:col-span-2">
          <Label htmlFor={`${idBase}-points`}>Points for first place, second place and so on</Label>
          <Input id={`${idBase}-points`} className={field} value={d.points} inputMode="decimal" aria-describedby={`${idBase}-points-hint`} onChange={(e) => onChange({ points: e.target.value })} />
          <p id={`${idBase}-points-hint`} className="mt-1 text-sm text-muted-foreground">Separate them with commas. Places past the last one earn the points for playing.</p>
        </div>
        <div><Label htmlFor={`${idBase}-part`}>Points for playing</Label><Input id={`${idBase}-part`} className={field} value={d.participation} inputMode="decimal" onChange={(e) => onChange({ participation: e.target.value })} /></div>
        <div>
          <Label htmlFor={`${idBase}-best`}>Best events counted</Label>
          <Input id={`${idBase}-best`} className={field} value={d.bestOf} inputMode="numeric" aria-describedby={`${idBase}-best-hint`} onChange={(e) => onChange({ bestOf: e.target.value })} />
          <p id={`${idBase}-best-hint`} className="mt-1 text-sm text-muted-foreground">Leave blank to count every event.</p>
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor={`${idBase}-tie`}>When players tie in an event</Label>
          <select id={`${idBase}-tie`} value={d.tieRule} onChange={(e) => onChange({ tieRule: e.target.value === 'top' ? 'top' : 'share' })}
            className="mt-1 min-h-11 w-full rounded-md border border-input bg-background px-3 text-base">
            <option value="share">Share the points of the places they span</option>
            <option value="top">Each gets the points of the highest place</option>
          </select>
        </div>
      </div>

      <div className="mt-4">
        <Label htmlFor={`${idBase}-filter`}>Events that count ({d.events.length} picked)</Label>
        <Input id={`${idBase}-filter`} className={field} value={filter} type="search" placeholder="Find an event by name" onChange={(e) => setFilter(e.target.value)} />
        <ul className="mt-2 max-h-72 divide-y divide-border overflow-y-auto rounded-md border border-border" aria-label={`Events for ${d.name.trim() || `series ${index + 1}`}`}>
          {shown.length === 0 && <li className="px-3 py-3 text-sm">No events match.</li>}
          {shown.map((o) => (
            <li key={o.id}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2">
                <input type="checkbox" className="size-5 shrink-0" checked={d.events.includes(o.id)} onChange={() => toggle(o.id)} />
                <span>{o.name}{o.date ? <span className="text-muted-foreground"> · {o.date}</span> : null}</span>
              </label>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-4">
        <Button type="button" variant="outline" className="min-h-11" onClick={onRemove}>
          <Trash2 className="size-4" aria-hidden="true" /> Remove {d.name.trim() || `series ${index + 1}`}
        </Button>
      </div>
    </fieldset>
  )
}

/** The panel: loads the list and saves it. */
export function SeriesListPanel() {
  const [state, setState] = useState<{ kind: 'loading' } | { kind: 'failed'; message: string } | { kind: 'ready'; series: SeriesEntry[]; tournaments: PickerEvent[] }>({ kind: 'loading' })
  useEffect(() => {
    let cancelled = false
    getAdminSeries()
      .then((r) => { if (!cancelled) setState({ kind: 'ready', series: r.series, tournaments: r.tournaments }) })
      .catch((err) => { if (!cancelled) setState({ kind: 'failed', message: err instanceof Error ? err.message : 'Could not load the series list.' }) })
    return () => { cancelled = true }
  }, [])
  if (state.kind === 'loading') return <p role="status">Loading the series list</p>
  if (state.kind === 'failed') return <p role="alert" className="text-destructive">{state.message}</p>
  return <SeriesListEditor initial={state.series} tournaments={state.tournaments} onSave={async (list) => (await saveAdminSeries(list)).series} />
}

/** Draws the panel for an LCA admin with gpSeries on, and nothing otherwise. */
export function SeriesAdminSection() {
  const { role } = useAuth()
  if (!FEATURES.gpSeries || role !== 'lca_admin') return null
  return <section className="mt-10 border-t border-border pt-8"><SeriesListPanel /></section>
}
