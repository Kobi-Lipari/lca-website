// src/areas/admin/components/QueueRecipients.tsx
//
// "Morning email" on the Needs attention page, for an LCA admin: who gets the daily email about what is waiting, besides every LCA
// admin, who always do and cannot be removed. More can be added by role (LCA Officer, LCA Observer), by board seat in use, or by
// picking a member account by name; nobody types an address. Each change is saved at once, and the server writes it to the
// audit log. The email itself is sent by the scheduled-jobs worker (functions/utils/admin/queueNotice.ts).
import { useCallback, useEffect, useState } from 'react'
import { X } from 'lucide-react'

import { adminGetQueueRecipients, adminSetQueueRecipients, type QueueRecipientsChange, type QueueRecipientsResponse } from '@/areas/admin/queueRecipientsApi'
import { memberSearchWords, useMemberSearch } from '@/areas/admin/useMemberSearch'

interface Props {
  /** Reads and saves, given by a page that draws the panel from fixed data; otherwise the site's own calls. */
  load?: () => Promise<QueueRecipientsResponse>
  save?: (change: QueueRecipientsChange) => Promise<QueueRecipientsResponse>
}

const BUTTON = 'inline-flex min-h-11 items-center justify-center rounded-md border bg-card px-3 text-sm font-medium text-ink outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-focus disabled:opacity-60'
const FIELD = 'min-h-11 rounded-md border bg-background px-3 text-sm text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus'

export function QueueRecipients({ load = adminGetQueueRecipients, save = adminSetQueueRecipients }: Props) {
  const [data, setData] = useState<QueueRecipientsResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [role, setRole] = useState('')
  const [seat, setSeat] = useState('')
  const [typed, setTyped] = useState('')

  useEffect(() => {
    let live = true
    load().then((d) => { if (live) setData(d) }).catch((e) => { if (live) setError(e instanceof Error ? e.message : 'The list could not be loaded. Try again in a moment.') })
    return () => { live = false }
  }, [load])

  const chosenMembers = (data?.members ?? []).map((m) => m.id)
  const search = useMemberSearch(typed, { minLength: 2, exclude: chosenMembers })

  const change = useCallback(async (next: QueueRecipientsChange, saidDone: string) => {
    setBusy(true)
    setError(null)
    setNote(null)
    try {
      setData(await save(next))
      setNote(saidDone)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The change could not be saved. Nothing was changed.')
    } finally {
      setBusy(false)
    }
  }, [save])

  const current = (d: QueueRecipientsResponse): QueueRecipientsChange => ({ roles: d.roles.map((r) => r.value), seats: d.seats.map((s) => s.slug), members: d.members.map((m) => m.id) })

  const roleChoices = data?.options.roles.filter((o) => !data.roles.some((r) => r.value === o.value)) ?? []
  const seatChoices = data?.options.seats.filter((o) => !data.seats.some((s) => s.slug === o.slug)) ?? []
  const extras = data ? data.roles.length + data.seats.length + data.members.length : 0
  const words = memberSearchWords(search)

  return (
    <section aria-labelledby="morning-email-heading" className="mt-8 rounded-lg border bg-card p-4">
      <h2 id="morning-email-heading" className="text-base font-bold text-ink">Morning email</h2>
      <p className="mt-1 max-w-[70ch] text-sm text-ink-muted">
        Each morning that something is waiting here, one email lists how many items each source holds and the ones that have waited longest, with a link to this page. It holds no member&rsquo;s words.
      </p>
      {error && <p role="alert" className="mt-3 text-sm text-bad-800">{error}</p>}
      {!data && !error && <p className="mt-3 text-sm text-ink-muted">Loading…</p>}
      {data && (
        <>
          <p className="mt-3 text-sm text-ink">
            LCA admins always get it{data.admins > 0 ? ` (${data.admins})` : ''} and cannot be taken off the list. It goes to {data.people} {data.people === 1 ? 'person' : 'people'} now.
          </p>

          <h3 className="mt-4 text-sm font-semibold text-ink">Also sent to</h3>
          {extras === 0 ? (
            <p className="mt-1 text-sm text-ink-muted">Nobody else yet.</p>
          ) : (
            <ul className="mt-1 flex flex-wrap gap-2">
              {data.roles.map((r) => (
                <li key={`role:${r.value}`}><Chip label={r.label} kind="Role" busy={busy} onRemove={() => void change({ ...current(data), roles: current(data).roles.filter((v) => v !== r.value) }, `${r.label} removed.`)} /></li>
              ))}
              {data.seats.map((s) => (
                <li key={`seat:${s.slug}`}><Chip label={s.label} kind="Board seat" busy={busy} onRemove={() => void change({ ...current(data), seats: current(data).seats.filter((v) => v !== s.slug) }, `${s.label} removed.`)} /></li>
              ))}
              {data.members.map((m) => (
                <li key={`member:${m.id}`}><Chip label={m.name} kind="Person" busy={busy} onRemove={() => void change({ ...current(data), members: current(data).members.filter((v) => v !== m.id) }, `${m.name} removed.`)} /></li>
              ))}
            </ul>
          )}

          <h3 className="mt-5 text-sm font-semibold text-ink">Add more people</h3>
          <div className="mt-2 grid gap-4 md:grid-cols-3">
            <div>
              <label htmlFor="na-role" className="block text-sm font-medium text-ink">By role</label>
              <div className="mt-1 flex gap-2">
                <select id="na-role" className={`${FIELD} min-w-0 flex-1`} value={role} onChange={(e) => setRole(e.target.value)} disabled={roleChoices.length === 0 || busy}>
                  <option value="">{roleChoices.length === 0 ? 'All roles added' : 'Choose a role'}</option>
                  {roleChoices.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
                <button type="button" aria-label="Add role" className={BUTTON} disabled={role === '' || busy} onClick={() => { const label = roleChoices.find((o) => o.value === role)?.label ?? 'Role'; void change({ ...current(data), roles: [...current(data).roles, role] }, `${label} added.`); setRole('') }}>Add</button>
              </div>
            </div>
            <div>
              <label htmlFor="na-seat" className="block text-sm font-medium text-ink">By board seat</label>
              <div className="mt-1 flex gap-2">
                <select id="na-seat" className={`${FIELD} min-w-0 flex-1`} value={seat} onChange={(e) => setSeat(e.target.value)} disabled={seatChoices.length === 0 || busy}>
                  <option value="">{seatChoices.length === 0 ? 'All seats added' : 'Choose a seat'}</option>
                  {seatChoices.map((o) => <option key={o.slug} value={o.slug}>{o.label}</option>)}
                </select>
                <button type="button" aria-label="Add seat" className={BUTTON} disabled={seat === '' || busy} onClick={() => { const label = seatChoices.find((o) => o.slug === seat)?.label ?? 'Seat'; void change({ ...current(data), seats: [...current(data).seats, seat] }, `${label} added.`); setSeat('') }}>Add</button>
              </div>
            </div>
            <div>
              <label htmlFor="na-person" className="block text-sm font-medium text-ink">A member, by name</label>
              <input id="na-person" type="search" autoComplete="off" className={`${FIELD} mt-1 w-full`} value={typed} onChange={(e) => setTyped(e.target.value)} disabled={busy} aria-describedby="na-person-hint" />
              <p id="na-person-hint" className="mt-1 text-xs text-ink-muted">Type two letters of a name. Pick the account from the list.</p>
            </div>
          </div>
          {typed.trim().length >= 2 && (
            <div className="mt-2">
              {words && <p className="text-sm text-ink-muted">{words}</p>}
              {!words && search.searched !== '' && search.matches.length === 0 && <p className="text-sm text-ink-muted">No members match.</p>}
              {search.matches.length > 0 && (
                <ul aria-label="Members found" className="divide-y divide-hairline rounded-md border">
                  {search.matches.map((m) => (
                    <li key={m.id}>
                      <button type="button" disabled={busy} className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm text-ink hover:bg-muted focus-visible:ring-3 focus-visible:ring-focus" onClick={() => { void change({ ...current(data), members: [...current(data).members, m.id] }, `${m.full_name} added.`); setTyped('') }}>
                        <span>{m.full_name}<span className="sr-only">, add to the morning email</span></span>
                        <span className="text-ink-muted">{m.email}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <p role="status" className="mt-3 min-h-5 text-sm text-ink">{note}</p>
        </>
      )}
    </section>
  )
}

function Chip({ label, kind, busy, onRemove }: { label: string; kind: string; busy: boolean; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border bg-background pl-3 text-sm text-ink">
      <span><span className="sr-only">{kind}: </span>{label}</span>
      <button type="button" disabled={busy} onClick={onRemove} className="inline-flex size-11 items-center justify-center rounded-full outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-focus">
        <X className="size-4" aria-hidden="true" /><span className="sr-only">Remove {label}</span>
      </button>
    </span>
  )
}
