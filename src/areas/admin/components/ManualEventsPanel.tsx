// src/areas/admin/components/ManualEventsPanel.tsx
//
// Add an external tournament the feed does not carry, change or remove the
// ones added by hand, and (for an LCA admin) see the events merged into one
// card and split a wrong merge with "Not the same event".
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  FieldError, addManualEvent, approveManualEvent, listManualEvents, listMergeGroups, markNotSame, removeManualEvent, saveManualEvent,
  type ApiEventBrief, type ApiManualEvent, type ApiManualScope, type ApiMergeGroup,
} from '@/areas/admin/selfServeApi'
import { validateManualEvent, type ManualEventErrors, type ManualEventField } from '@domain/events/manual'
import { formatDate } from '@domain/format'

const FIELDS: { key: ManualEventField; label: string; hint?: string; type?: string; required?: boolean }[] = [
  { key: 'name', label: 'Tournament title', required: true },
  { key: 'start_date', label: 'Start date', type: 'date', required: true },
  { key: 'end_date', label: 'End date', type: 'date', hint: 'Leave empty for a one-day event.' },
  { key: 'city', label: 'City', required: true },
  { key: 'state', label: 'State', hint: 'Two letters, such as LA.', required: true },
  { key: 'venue', label: 'Venue' },
  { key: 'organizer', label: 'Organizer', required: true },
  { key: 'link', label: 'Link to the event page', type: 'url', hint: 'Starts with https://', required: true },
  { key: 'rating_system', label: 'Rating system', hint: 'For example US Chess regular.' },
  { key: 'eligibility', label: 'Eligibility', hint: 'For example open to all, or K-12 only.' },
  { key: 'contact', label: 'Contact', hint: 'An email address, phone number or name. It is shown publicly on the event card.' },
]

const EMPTY: Record<ManualEventField, string> = {
  name: '', start_date: '', end_date: '', organizer: '', city: '', state: '', venue: '', rating_system: '', eligibility: '', contact: '', link: '',
}

function toForm(e: ApiManualEvent): Record<ManualEventField, string> {
  const out = { ...EMPTY }
  for (const k of Object.keys(EMPTY) as ManualEventField[]) out[k] = (e[k] as string | null) ?? ''
  return out
}

/** Data a page that draws the panel from fixed data gives it, so nothing is asked of the server. */
export interface ManualEventsPreload { events: ApiManualEvent[]; groups: ApiMergeGroup[]; possible?: [ApiEventBrief, ApiEventBrief][] }

export function ManualEventsPanel({ isAdmin, preload }: { isAdmin: boolean; preload?: ManualEventsPreload }) {
  const [events, setEvents] = useState<ApiManualEvent[] | null>(preload?.events ?? null)
  const [scope, setScope] = useState<ApiManualScope>({ kind: 'all' })
  const [groups, setGroups] = useState<ApiMergeGroup[] | null>(preload?.groups ?? null)
  const [possible, setPossible] = useState<[ApiEventBrief, ApiEventBrief][]>(preload?.possible ?? [])
  const [form, setForm] = useState<Record<ManualEventField, string>>(EMPTY)
  const [editing, setEditing] = useState<string | null>(null)
  const [errors, setErrors] = useState<ManualEventErrors>({})
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const noteRef = useRef<HTMLParagraphElement>(null)

  const [reloadKey, setReloadKey] = useState(0)
  const load = useCallback(async () => { setReloadKey((k) => k + 1) }, [])
  useEffect(() => {
    if (preload) return
    let cancelled = false
    listManualEvents()
      .then(async (a) => {
        const m = isAdmin ? await listMergeGroups() : null
        if (cancelled) return
        setEvents(a.events); setScope(a.scope); setGroups(m?.groups ?? null); setPossible(m?.possible ?? [])
      })
      .catch((err) => {
        if (cancelled) return
        setNote({ text: err instanceof Error ? err.message : 'The list could not be read.', bad: true })
        setEvents((e) => e ?? [])
      })
    return () => { cancelled = true }
  }, [isAdmin, reloadKey, preload])
  useEffect(() => { if (note) noteRef.current?.focus() }, [note])

  async function submit(e: FormEvent) {
    e.preventDefault()
    const checked = validateManualEvent(form, scope)
    if (!checked.ok) {
      setErrors(checked.errors)
      setNote({ text: 'Some fields need attention. Fix the marked fields and save again.', bad: true })
      return
    }
    setErrors({}); setBusy(true)
    try {
      if (editing) await saveManualEvent(editing, checked.value)
      else await addManualEvent(checked.value)
      setNote({ text: isAdmin ? (editing ? 'Saved.' : 'Added. It shows with the partner events once manual events are turned on.') : 'Saved. An LCA admin reviews it before it shows on the public lists.', bad: false })
      setForm(EMPTY); setEditing(null)
      await load()
    } catch (err) {
      if (err instanceof FieldError) setErrors(err.errors as ManualEventErrors)
      setNote({ text: err instanceof Error ? err.message : 'Not saved.', bad: true })
    } finally { setBusy(false) }
  }

  async function remove(ev: ApiManualEvent) {
    if (!window.confirm(`Remove “${ev.name}”? This cannot be undone.`)) return
    try { await removeManualEvent(ev.id); setNote({ text: 'Removed.', bad: false }); await load() }
    catch (err) { setNote({ text: err instanceof Error ? err.message : 'Not removed.', bad: true }) }
  }

  async function approve(ev: ApiManualEvent) {
    try { await approveManualEvent(ev.id); setNote({ text: `Approved “${ev.name}”.`, bad: false }); await load() }
    catch (err) { setNote({ text: err instanceof Error ? err.message : 'Not approved.', bad: true }) }
  }

  async function split(a: string, b: string) {
    try { await markNotSame(a, b); setNote({ text: 'Marked as two different events. Each now shows its own card.', bad: false }); await load() }
    catch (err) { setNote({ text: err instanceof Error ? err.message : 'Not saved.', bad: true }) }
  }

  return (
    <div className="space-y-8">
      <p ref={noteRef} tabIndex={-1} role={note?.bad ? 'alert' : 'status'}
        className={note ? `rounded-lg border px-3 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-focus ${note.bad ? 'border-destructive bg-destructive/10 text-ink' : 'bg-muted text-ink'}` : 'sr-only'}>
        {note?.text}
      </p>

      <form onSubmit={submit} noValidate aria-labelledby="me-form-title" className="rounded-xl border bg-card p-5 shadow-sm">
        <h3 id="me-form-title" className="mb-1 text-base font-semibold text-ink">{editing ? 'Change an outside tournament' : isAdmin ? 'Add an external tournament' : 'Add an outside tournament'}</h3>
        <p className="mb-4 text-sm text-muted-foreground">
          For an event the US Chess feed does not carry.{scope.kind === 'state' ? ` You can add events in ${scope.state}.` : ''} Fields marked required must be filled in.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          {FIELDS.map((f) => {
            const err = errors[f.key]
            const id = `mev-${f.key}`
            const describedBy = [f.hint ? `${id}-hint` : '', err ? `${id}-err` : ''].filter(Boolean).join(' ') || undefined
            return (
              <div key={f.key} className="space-y-1.5">
                <Label htmlFor={id}>{f.label}{f.required ? <span className="text-muted-foreground"> (required)</span> : null}</Label>
                <Input id={id} className="h-11" type={f.type ?? 'text'} value={form[f.key]} aria-invalid={err ? true : undefined}
                  aria-describedby={describedBy} maxLength={f.type === 'date' ? undefined : 300}
                  onChange={(e) => setForm((p) => ({ ...p, [f.key]: e.target.value }))} />
                {f.hint && <p id={`${id}-hint`} className="text-xs text-muted-foreground">{f.hint}</p>}
                {err && <p id={`${id}-err`} className="text-xs text-destructive">{err}</p>}
              </div>
            )
          })}
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          <Button type="submit" className="min-h-11" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Add tournament'}</Button>
          {editing && <Button type="button" variant="outline" className="min-h-11" onClick={() => { setEditing(null); setForm(EMPTY); setErrors({}) }}>Cancel</Button>}
        </div>
      </form>

      <section aria-labelledby="me-list-title">
        <h3 id="me-list-title" className="mb-3 text-base font-semibold text-ink">{isAdmin ? 'Added by hand' : 'Your outside tournaments'}</h3>
        {events === null ? <p className="text-sm text-muted-foreground">Loading…</p>
          : events.length === 0 ? <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">No tournaments added by hand yet. Use the form above to add the first one.</p>
            : (
              <ul className="divide-y rounded-xl border bg-card">
                {events.map((ev) => (
                  <li key={ev.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <p className="font-medium text-ink">{ev.name}
                        {isAdmin && <span className="ml-2 rounded border px-1.5 py-0.5 text-xs font-normal text-ink">Added by hand</span>}
                        {!ev.reviewed_at && <span className="ml-2 rounded border border-lca-gold px-1.5 py-0.5 text-xs font-normal text-ink">Waiting for approval</span>}
                      </p>
                      <p className="text-sm text-muted-foreground">{formatDate(ev.start_date, { year: true })} · {[ev.city, ev.state].filter(Boolean).join(', ')}{isAdmin && ev.created_by_name ? ` · added by ${ev.created_by_name}` : ''}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {isAdmin && !ev.reviewed_at && <Button type="button" className="min-h-11" aria-label={`Approve ${ev.name}`} onClick={() => void approve(ev)}>Approve</Button>}
                      <Button type="button" variant="outline" className="min-h-11" aria-label={`Change ${ev.name}`} onClick={() => { setEditing(ev.id); setForm(toForm(ev)); setErrors({}); document.getElementById("mev-name")?.focus() }}>Change</Button>
                      <Button type="button" variant="outline" className="min-h-11" aria-label={`Remove ${ev.name}`} onClick={() => void remove(ev)}>Remove</Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
      </section>

      {isAdmin && (
        <section aria-labelledby="me-merge-title">
          <h3 id="me-merge-title" className="mb-1 text-base font-semibold text-ink">Events shown as one card</h3>
          <p className="mb-3 text-sm text-muted-foreground">Two external events with the same title (ignoring the year and small words) starting within 90 days show once. If two are really different events, choose “Not the same event”.</p>
          {groups === null ? <p className="text-sm text-muted-foreground">Loading…</p>
            : groups.length === 0 ? <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">No events are merged right now.</p>
              : (
                <ul className="space-y-3">
                  {groups.map((g) => (
                    <li key={g.kept.id} className="rounded-xl border bg-card p-4">
                      <p className="font-medium text-ink">{g.kept.name} <span className="text-sm font-normal text-muted-foreground">· shown, {g.kept.origin === 'feed' ? 'from the feed' : 'added by hand'}</span></p>
                      <ul className="mt-2 space-y-2">
                        {g.merged.map((m) => (
                          <li key={m.id} className="flex flex-wrap items-center justify-between gap-3">
                            <span className="text-sm text-muted-foreground">{m.name} · {formatDate(m.start_date, { year: true })} · {m.origin === 'feed' ? 'from the feed' : 'added by hand'}, hidden</span>
                            <Button type="button" variant="outline" className="min-h-11" aria-label={`Not the same event: ${m.name} and ${g.kept.name}`} onClick={() => void split(g.kept.id, m.id)}>Not the same event</Button>
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              )}
        </section>
      )}

      {isAdmin && possible.length > 0 && (
        <section aria-labelledby="me-possible-title">
          <h3 id="me-possible-title" className="mb-1 text-base font-semibold text-ink">Possible duplicates</h3>
          <p className="mb-3 text-sm text-muted-foreground">These have the same title and nearby dates but are shown as separate cards, because they come from different people or different places. If they are different events, choose “Not the same event” to stop listing them here; to remove one, use the list above.</p>
          <ul className="space-y-3">
            {possible.map(([a, b]) => (
              <li key={`${a.id}|${b.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
                <span className="text-sm text-ink">{a.name} ({a.origin === 'feed' ? 'feed' : 'by hand'}, {[a.city, a.state].filter(Boolean).join(', ') || 'no place'}) and {b.name} ({b.origin === 'feed' ? 'feed' : 'by hand'}, {[b.city, b.state].filter(Boolean).join(', ') || 'no place'})</span>
                <Button type="button" variant="outline" className="min-h-11" aria-label={`Not the same event: ${a.name} and ${b.name}`} onClick={() => void split(a.id, b.id)}>Not the same event</Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
