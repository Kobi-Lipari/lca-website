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
import { OWN_LOGO_PATH, ownLogoKey } from '@domain/settings/sponsorLogo'
import { SPONSOR_LEVELS, dollars } from '@domain/settings/sponsorLevels'
import { adminGetSponsors, adminRemoveSponsorLogo, adminSaveSponsors, adminUploadSponsorLogo, type AdminSponsors } from '@/areas/admin/sponsorsApi'
import { prepareLogoFile } from '@/areas/admin/sponsorLogoFile'
import { needsSecondStep } from '@/areas/admin/secondStep'
import { SecondStepNeeded } from '@/areas/admin/components/SecondStepNeeded'

interface Draft {
  name: string
  link: string
  logo: string
  message: string
  label: string
  activeFrom: string
  activeUntil: string
  order: string
  level: string
  showUntil: string
}

const BLANK: Draft = { name: '', link: '', logo: '', message: '', label: DEFAULT_SPONSOR_LABEL, activeFrom: '', activeUntil: '', order: '', level: '', showUntil: '' }

function when(stored: string): string {
  const ms = Date.parse(/[zZ]$/.test(stored) ? stored : `${stored.replace(' ', 'T')}Z`)
  return Number.isFinite(ms) ? `${formatDate(ms)}, ${formatTime(ms)}` : stored
}

/** What the server will be sent: the drafts as the setting's own shape (an empty order takes the sponsor's place in the list). */
function toValue(eventSeconds: string, sponsorSeconds: string, randomOrder: boolean, packageUrl: string, drafts: Draft[]) {
  return {
    randomOrder,
    packageUrl,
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

/** How the sponsors are shown and what a picture must be; the Sponsors page folds it under "More about this page". */
export function SponsorsHow() {
  return (
    <p className="text-sm text-muted-foreground">
      Sponsors take turns with the next event in the home page's top panel: the event for {EVENT_SECONDS.fallback} seconds, then each sponsor for {SPONSOR_SECONDS.fallback} seconds. Add up to {MAX_SPONSORS}. A sponsor shows from its first day through its last day (Central time); leave a day empty for no limit. With no sponsor showing, the panel is the event card alone. Pick a logo picture to upload (PNG, JPEG or WebP, up to 2 MB, at least 200 pixels wide; a wider one is shrunk to 600), or paste the https address of one kept elsewhere.
    </p>
  )
}

/** `title` null leaves out the group's own heading, for a page that has its own. */
export function SponsorsSettings({ title = SPONSORS_LABEL, howItWorks = true }: { title?: string | null; howItWorks?: boolean } = {}) {
  const [data, setData] = useState<AdminSponsors | null>(null)
  const [eventSeconds, setEventSeconds] = useState(String(EVENT_SECONDS.fallback))
  const [sponsorSeconds, setSponsorSeconds] = useState(String(SPONSOR_SECONDS.fallback))
  const [randomOrder, setRandomOrder] = useState(false)
  const [packageUrl, setPackageUrl] = useState('')
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [failed, setFailed] = useState(false)
  // The server refused for want of the second sign-in step: the page says so, with the way to set it up.
  const [secondStep, setSecondStep] = useState(false)
  const headingId = useId()
  /** The logo picture's busy row and the words under each row's picture control. */
  const [uploading, setUploading] = useState<number | null>(null)
  const [logoNote, setLogoNote] = useState<Record<number, { ok: boolean; text: string }>>({})

  function load(next: AdminSponsors) {
    setData(next)
    setEventSeconds(String(next.value?.eventSeconds ?? EVENT_SECONDS.fallback))
    setSponsorSeconds(String(next.value?.sponsorSeconds ?? SPONSOR_SECONDS.fallback))
    setRandomOrder(next.value?.randomOrder === true)
    setPackageUrl(next.value?.packageUrl ?? '')
    setDrafts((next.value?.sponsors ?? []).map((s) => ({ ...s, order: String(s.order), level: s.level ?? '', showUntil: s.showUntil ?? '' })))
  }

  useEffect(() => {
    let live = true
    adminGetSponsors().then((next) => { if (live) load(next) }).catch((e: unknown) => { if (live) { if (needsSecondStep(e)) setSecondStep(true); else setFailed(true) } })
    return () => { live = false }
  }, [])

  async function save(clear: boolean) {
    setMessage(null)
    if (!clear) {
      const check = cleanSponsorSettings(toValue(eventSeconds, sponsorSeconds, randomOrder, packageUrl, drafts))
      if (check.value === null) { setMessage({ ok: false, text: check.error }); return }
    }
    setBusy(true)
    try {
      const next = await adminSaveSponsors(clear ? null : toValue(eventSeconds, sponsorSeconds, randomOrder, packageUrl, drafts))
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

  const note = (i: number, value: { ok: boolean; text: string } | null) =>
    setLogoNote((all) => {
      const next = { ...all }
      if (value) next[i] = value
      else delete next[i]
      return next
    })

  /** Deletes a stored picture when no other row of the form uses it; what the saved sponsors use stays until a save. */
  async function dropStored(logo: string, except: number) {
    if (!ownLogoKey(logo) || drafts.some((d, at) => at !== except && d.logo === logo)) return
    try {
      await adminRemoveSponsorLogo(logo)
    } catch {
      // A stray file is harmless; the form is already clear of it.
    }
  }

  async function pickLogo(i: number, file: File | undefined) {
    if (!file) return
    note(i, null)
    setUploading(i)
    try {
      const ready = await prepareLogoFile(file)
      const sent = await adminUploadSponsorLogo(ready)
      const before = drafts[i]?.logo ?? ''
      change(i, 'logo', sent.logo)
      if (before && before !== sent.logo) void dropStored(before, i)
      note(i, { ok: true, text: `Picture added (${sent.width} by ${sent.height} pixels). Save the sponsors to keep it.` })
    } catch (e) {
      note(i, { ok: false, text: e instanceof Error ? e.message : 'That picture did not upload.' })
    } finally {
      setUploading(null)
    }
  }

  async function removeLogo(i: number) {
    const logo = drafts[i]?.logo ?? ''
    change(i, 'logo', '')
    note(i, { ok: true, text: 'Picture removed. Save the sponsors to keep the change.' })
    await dropStored(logo, i)
  }

  return (
    <section aria-labelledby={title === null ? undefined : headingId} aria-label={title === null ? SPONSORS_LABEL : undefined} className="space-y-2" data-slot="sponsors-settings">
      {title !== null && <h2 id={headingId} className="text-lg font-semibold text-ink">{title}</h2>}
      <div className="space-y-4 rounded-md border border-border p-4">
        {howItWorks && <SponsorsHow />}
        <p id={`${headingId}-logo-help`} className="sr-only">PNG, JPEG or WebP, up to 2 MB, at least 200 pixels wide.</p>
        {secondStep && <SecondStepNeeded what="manage the sponsors" />}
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
            <div className="flex items-start gap-3" data-slot="random-order">
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
                <input type="checkbox" className="size-6 flex-none" style={{ accentColor: '#1A2744' }} checked={randomOrder} disabled={busy} aria-describedby={`${headingId}-random-help`} onChange={(e) => setRandomOrder(e.target.checked)} />
                Show sponsors in random order
              </label>
            </div>
            <p id={`${headingId}-random-help`} className="-mt-2 text-sm text-muted-foreground">
              Off: sponsors show in the order numbers you set. On: each visitor sees them in a different order.
              {randomOrder ? ' The order numbers below are kept, but they do not rank the sponsors while this is on.' : ''}
            </p>
            <div className="space-y-1">
              <label htmlFor={`${headingId}-package`} className="text-sm font-semibold">Sponsorship package PDF address (optional, https only)</label>
              <Input id={`${headingId}-package`} type="url" inputMode="url" className="min-h-11" maxLength={SPONSOR_LIMITS.link} value={packageUrl} disabled={busy} onChange={(e) => setPackageUrl(e.target.value)} aria-describedby={`${headingId}-package-help`} />
              <p id={`${headingId}-package-help`} className="text-sm text-muted-foreground">The Become a sponsor page shows a download link for it only when an address is set. Leave it empty for no link.</p>
            </div>
            <ul className="space-y-4">
              {drafts.map((d, i) => (
                <li key={i} className="space-y-3 rounded-md border border-border p-3" aria-label={`Sponsor ${i + 1}`}>
                  <p className="font-semibold text-ink">Sponsor {i + 1}</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Name">{(id) => <Input id={id} type="text" required className="min-h-11" maxLength={SPONSOR_LIMITS.name} value={d.name} disabled={busy} onChange={(e) => change(i, 'name', e.target.value)} />}</Field>
                    <Field label="Label on the card">{(id) => <Input id={id} type="text" className="min-h-11" maxLength={SPONSOR_LIMITS.label} placeholder="Sponsor or Official sponsor" value={d.label} disabled={busy} onChange={(e) => change(i, 'label', e.target.value)} />}</Field>
                    <Field label="Link (https only)">{(id) => <Input id={id} type="url" inputMode="url" required className="min-h-11" maxLength={SPONSOR_LIMITS.link} value={d.link} disabled={busy} onChange={(e) => change(i, 'link', e.target.value)} />}</Field>
                    <div className="space-y-2 sm:col-span-2" role="group" aria-label={`Logo for sponsor ${i + 1}`}>
                      <p className="text-sm font-semibold">Logo</p>
                      <div className="flex flex-wrap items-center gap-3">
                        <span data-slot="logo-preview" className="flex h-16 w-28 flex-none items-center justify-center rounded-md border border-border p-1.5" style={{ background: '#FFFFFF' }}>
                          {d.logo && (d.logo.startsWith('https://') || OWN_LOGO_PATH.test(d.logo)) ? (
                            <img src={d.logo} alt={`Logo of sponsor ${i + 1}`} referrerPolicy="no-referrer" className="max-h-full max-w-full object-contain" />
                          ) : (
                            <span className="text-center text-xs" style={{ color: '#525252' }}>No picture yet</span>
                          )}
                        </span>
                        <label className="inline-flex min-h-11 cursor-pointer items-center rounded-md border border-input bg-background px-4 text-sm font-semibold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
                          {uploading === i ? 'Sending…' : d.logo ? 'Choose another picture' : 'Choose a picture'}
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="sr-only"
                            disabled={busy || uploading !== null}
                            aria-describedby={`${headingId}-logo-help`}
                            onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; void pickLogo(i, file) }}
                          />
                        </label>
                        {d.logo && (
                          <Button type="button" variant="outline" className="min-h-11" disabled={busy || uploading !== null} onClick={() => void removeLogo(i)}>
                            Remove picture<span className="sr-only"> for sponsor {i + 1}</span>
                          </Button>
                        )}
                      </div>
                      {logoNote[i] && <p role={logoNote[i].ok ? 'status' : 'alert'} className={logoNote[i].ok ? 'text-sm text-ok' : 'text-sm text-destructive'}>{logoNote[i].text}</p>}
                      <Field label="Or paste the address of a logo kept elsewhere (https only)">{(id) => <Input id={id} type="url" inputMode="url" className="min-h-11" maxLength={SPONSOR_LIMITS.logo} value={d.logo} disabled={busy} onChange={(e) => change(i, 'logo', e.target.value)} />}</Field>
                    </div>
                    <div className="sm:col-span-2">
                      <Field label={`One line to show (optional, ${d.message.length} of ${SPONSOR_LIMITS.message} characters)`}>{(id) => <Input id={id} type="text" className="min-h-11" maxLength={SPONSOR_LIMITS.message} value={d.message} disabled={busy} onChange={(e) => change(i, 'message', e.target.value)} />}</Field>
                    </div>
                    <Field label="First day it shows (optional)">{(id) => <Input id={id} type="date" className="min-h-11" value={d.activeFrom} disabled={busy} onChange={(e) => change(i, 'activeFrom', e.target.value)} />}</Field>
                    <Field label="Last day it shows (optional)">{(id) => <Input id={id} type="date" className="min-h-11" value={d.activeUntil} disabled={busy} onChange={(e) => change(i, 'activeUntil', e.target.value)} />}</Field>
                    <Field label="Order (0 to 99, lower comes first)">{(id) => <Input id={id} type="number" inputMode="numeric" min={0} max={99} step={1} className="min-h-11" placeholder={String(i + 1)} value={d.order} disabled={busy} onChange={(e) => change(i, 'order', e.target.value)} />}</Field>
                    <Field label="Level">{(id) => (
                      <select id={id} className="min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm" value={d.level} disabled={busy} onChange={(e) => change(i, 'level', e.target.value)}>
                        <option value="">Not set</option>
                        {SPONSOR_LEVELS.map((l) => <option key={l.id} value={l.id}>{l.price === null ? l.name : `${l.name}, ${dollars(l.price)}`}</option>)}
                      </select>
                    )}</Field>
                    <Field label="Show in the home page panel until (optional)">{(id) => <Input id={id} type="date" className="min-h-11" value={d.showUntil} disabled={busy} onChange={(e) => change(i, 'showUntil', e.target.value)} />}</Field>
                    <p className="text-sm text-muted-foreground sm:col-span-2" data-slot="level-help">
                      The logo is promised on the website for 12 months for Champion Partner and above and for the High School Chess Package. Lower levels get no website logo, so those sponsors stay saved here but do not show in the home page panel. Other, or no level, shows as before. Leave the day empty for no end; the sponsor shows through the whole of that day (Central time).
                    </p>
                  </div>
                  <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => { void dropStored(d.logo, i); setLogoNote({}); setDrafts((all) => all.filter((_, at) => at !== i)) }}>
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
