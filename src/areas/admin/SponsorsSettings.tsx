// src/areas/admin/SponsorsSettings.tsx
//
// The "Sponsors" group on Admin's Site settings page (sponsors): up to six sponsors for the home page's "Next up" panel,
// each with a name, an https link, the address of an https logo picture, an optional line of 90 characters, a label,
// first and last days and an order, and the two timings (seconds on the event card, seconds on each sponsor). Only a
// sponsor whose days include today shows. The server checks every field; the form runs the same rules first so a
// mistake is named beside the button.
import { useEffect, useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatDate, formatTime } from '@/lib/format'
import {
  DEFAULT_SPONSOR_LABEL, EVENT_SECONDS, MAX_SPONSORS, SPONSOR_LIMITS, SPONSOR_SECONDS, SPONSORS_LABEL, cleanSponsorSettings,
} from '@domain/settings/sponsors'
import { adminGetSponsors, adminSaveSponsors, type AdminSponsors } from '@/areas/admin/sponsorsApi'

interface Draft {
  name: string
  link: string
  logo: string
  message: string
  label: string
  activeFrom: string
  activeUntil: string
  order: string
}

const BLANK: Draft = { name: '', link: '', logo: '', message: '', label: DEFAULT_SPONSOR_LABEL, activeFrom: '', activeUntil: '', order: '' }

function when(stored: string): string {
  const ms = Date.parse(/[zZ]$/.test(stored) ? stored : `${stored.replace(' ', 'T')}Z`)
  return Number.isFinite(ms) ? `${formatDate(ms)}, ${formatTime(ms)}` : stored
}

/** What the server will be sent: the drafts as the setting's own shape (an empty order takes the sponsor's place in the list). */
function toValue(eventSeconds: string, sponsorSeconds: string, drafts: Draft[]) {
  return {
    eventSeconds: Number(eventSeconds),
    sponsorSeconds: Number(sponsorSeconds),
    sponsors: drafts.map((d, i) => ({ ...d, order: d.order.trim() === '' ? i + 1 : Number(d.order) })),
  }
}

function Field({ label, children }: { label: string; children: (id: string) => React.ReactNode }) {
  const id = useId()
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-sm font-semibold">{label}</label>
      {children(id)}
    </div>
  )
}

export function SponsorsSettings() {
  const [data, setData] = useState<AdminSponsors | null>(null)
  const [eventSeconds, setEventSeconds] = useState(String(EVENT_SECONDS.fallback))
  const [sponsorSeconds, setSponsorSeconds] = useState(String(SPONSOR_SECONDS.fallback))
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [failed, setFailed] = useState(false)
  const headingId = useId()

  function load(next: AdminSponsors) {
    setData(next)
    setEventSeconds(String(next.value?.eventSeconds ?? EVENT_SECONDS.fallback))
    setSponsorSeconds(String(next.value?.sponsorSeconds ?? SPONSOR_SECONDS.fallback))
    setDrafts((next.value?.sponsors ?? []).map((s) => ({ ...s, order: String(s.order) })))
  }

  useEffect(() => {
    let live = true
    adminGetSponsors().then((next) => { if (live) load(next) }).catch(() => { if (live) setFailed(true) })
    return () => { live = false }
  }, [])

  async function save(clear: boolean) {
    setMessage(null)
    if (!clear) {
      const check = cleanSponsorSettings(toValue(eventSeconds, sponsorSeconds, drafts))
      if (check.value === null) { setMessage({ ok: false, text: check.error }); return }
    }
    setBusy(true)
    try {
      const next = await adminSaveSponsors(clear ? null : toValue(eventSeconds, sponsorSeconds, drafts))
      load(next)
      setMessage({ ok: true, text: clear ? 'The sponsors are cleared. The home page shows the event card alone.' : 'The sponsors are saved.' })
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : 'That did not save.' })
    } finally {
      setBusy(false)
    }
  }

  function change(i: number, field: keyof Draft, value: string) {
    setDrafts((all) => all.map((d, at) => (at === i ? { ...d, [field]: value } : d)))
  }

  return (
    <section aria-labelledby={headingId} className="space-y-2" data-slot="sponsors-settings">
      <h2 id={headingId} className="text-lg font-semibold text-ink">{SPONSORS_LABEL}</h2>
      <div className="space-y-4 rounded-md border border-border p-4">
        <p className="text-sm text-muted-foreground">
          Sponsors take turns with the next event in the home page's top panel: the event for {EVENT_SECONDS.fallback} seconds, then each sponsor for {SPONSOR_SECONDS.fallback} seconds. Add up to {MAX_SPONSORS}. A sponsor shows from its first day through its last day (Central time); leave a day empty for no limit. With no sponsor showing, the panel is the event card alone. Logos are pictures at an https address.
        </p>
        {failed && <p role="alert" className="text-sm text-destructive">The sponsors could not be loaded. Reload the page to try again.</p>}
        {data && (
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save(false) }}>
            <p className="text-sm">
              <span className={data.activeNow > 0 ? 'font-semibold text-ok' : 'font-semibold text-muted-foreground'}>
                {data.activeNow === 0 ? 'No sponsor is showing today' : data.activeNow === 1 ? '1 sponsor is showing today' : `${data.activeNow} sponsors are showing today`}
              </span>
              <span className="text-muted-foreground">{data.changedAt ? `. Changed ${when(data.changedAt)} by ${data.changedBy ?? 'an admin'}.` : '. Nothing has been entered here yet.'}</span>
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={`Seconds for the event card (${EVENT_SECONDS.min} to ${EVENT_SECONDS.max})`}>
                {(id) => <Input id={id} type="number" inputMode="numeric" min={EVENT_SECONDS.min} max={EVENT_SECONDS.max} step={1} className="min-h-11" value={eventSeconds} disabled={busy} onChange={(e) => setEventSeconds(e.target.value)} />}
              </Field>
              <Field label={`Seconds for each sponsor (${SPONSOR_SECONDS.min} to ${SPONSOR_SECONDS.max})`}>
                {(id) => <Input id={id} type="number" inputMode="numeric" min={SPONSOR_SECONDS.min} max={SPONSOR_SECONDS.max} step={1} className="min-h-11" value={sponsorSeconds} disabled={busy} onChange={(e) => setSponsorSeconds(e.target.value)} />}
              </Field>
            </div>
            <ul className="space-y-4">
              {drafts.map((d, i) => (
                <li key={i} className="space-y-3 rounded-md border border-border p-3" aria-label={`Sponsor ${i + 1}`}>
                  <p className="font-semibold text-ink">Sponsor {i + 1}</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Name">{(id) => <Input id={id} type="text" required className="min-h-11" maxLength={SPONSOR_LIMITS.name} value={d.name} disabled={busy} onChange={(e) => change(i, 'name', e.target.value)} />}</Field>
                    <Field label="Label on the card">{(id) => <Input id={id} type="text" className="min-h-11" maxLength={SPONSOR_LIMITS.label} placeholder="Sponsor or Official sponsor" value={d.label} disabled={busy} onChange={(e) => change(i, 'label', e.target.value)} />}</Field>
                    <Field label="Link (https only)">{(id) => <Input id={id} type="url" inputMode="url" required className="min-h-11" maxLength={SPONSOR_LIMITS.link} value={d.link} disabled={busy} onChange={(e) => change(i, 'link', e.target.value)} />}</Field>
                    <Field label="Logo picture address (https only)">{(id) => <Input id={id} type="url" inputMode="url" required className="min-h-11" maxLength={SPONSOR_LIMITS.logo} value={d.logo} disabled={busy} onChange={(e) => change(i, 'logo', e.target.value)} />}</Field>
                    <div className="sm:col-span-2">
                      <Field label={`One line to show (optional, ${d.message.length} of ${SPONSOR_LIMITS.message} characters)`}>{(id) => <Input id={id} type="text" className="min-h-11" maxLength={SPONSOR_LIMITS.message} value={d.message} disabled={busy} onChange={(e) => change(i, 'message', e.target.value)} />}</Field>
                    </div>
                    <Field label="First day it shows (optional)">{(id) => <Input id={id} type="date" className="min-h-11" value={d.activeFrom} disabled={busy} onChange={(e) => change(i, 'activeFrom', e.target.value)} />}</Field>
                    <Field label="Last day it shows (optional)">{(id) => <Input id={id} type="date" className="min-h-11" value={d.activeUntil} disabled={busy} onChange={(e) => change(i, 'activeUntil', e.target.value)} />}</Field>
                    <Field label="Order (0 to 99, lower comes first)">{(id) => <Input id={id} type="number" inputMode="numeric" min={0} max={99} step={1} className="min-h-11" placeholder={String(i + 1)} value={d.order} disabled={busy} onChange={(e) => change(i, 'order', e.target.value)} />}</Field>
                  </div>
                  <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => setDrafts((all) => all.filter((_, at) => at !== i))}>
                    Remove<span className="sr-only"> sponsor {i + 1}{d.name ? `, ${d.name}` : ''}</span>
                  </Button>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" className="min-h-11" disabled={busy || drafts.length >= MAX_SPONSORS} onClick={() => setDrafts((all) => [...all, { ...BLANK }])}>Add a sponsor</Button>
              <Button type="submit" className="min-h-11" disabled={busy}>Save sponsors</Button>
              <Button type="button" variant="outline" className="min-h-11" disabled={busy || data.value === null} onClick={() => void save(true)}>Clear all sponsors</Button>
            </div>
            {message && <p role={message.ok ? 'status' : 'alert'} className={message.ok ? 'text-sm text-ok' : 'text-sm text-destructive'}>{message.text}</p>}
          </form>
        )}
      </div>
    </section>
  )
}
