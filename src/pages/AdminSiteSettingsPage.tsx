// src/pages/AdminSiteSettingsPage.tsx
//
// /admin/site-settings (siteSettings): the settings an LCA admin turns on and off while the site runs, grouped Email,
// Privacy, Events, Members and News, each with its state and who changed it last, and the change log below. Pausing
// email asks for a reason in a dialog, and turning sends back on asks again. A setting that cannot be turned on yet
// shows why, and its control is disabled. The server checks every change; this page only asks for it.
import { useEffect, useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { usePageTitle } from '@/hooks/usePageTitle'
import { formatDate, formatTime } from '@/lib/format'
import { FEATURES } from '@/lib/features'
import { NEXT_MEETING_LABEL, NEXT_MEETING_LIMITS } from '@domain/settings/nextMeeting'
import { EMPTY_ORG_DETAILS, ORG_DETAILS_FIELD_LABELS, ORG_DETAILS_LABEL, ORG_DETAILS_LIMITS, orgDetailsEmpty, type OrgDetails } from '@domain/settings/orgDetails'
import {
  adminChangeSiteSetting, adminGetSiteSettings, adminSaveNextMeeting, adminSaveOrgDetails, type AdminSiteSettingRequest, type AdminSiteSettingsResponse, type SiteSettingView,
} from '@/areas/admin/siteSettingsApi'

const GROUPS = ['Email', 'Privacy', 'Events', 'Members', 'News'] as const

/** A stored UTC time ("2026-12-12 15:00:00") as a date and a time in words. */
function when(stored: string): string {
  const ms = Date.parse(/[zZ]$/.test(stored) ? stored : `${stored.replace(' ', 'T')}Z`)
  return Number.isFinite(ms) ? `${formatDate(ms)}, ${formatTime(ms)}` : stored
}

function stateWords(s: SiteSettingView): string {
  if (s.name === 'emailPaused') return s.on ? 'Paused' : 'Sending'
  if (s.kind === 'perEvent') {
    if (!s.on) return 'Off'
    return s.value === 'all' ? 'On for all events' : `On for ${s.events.length === 1 ? '1 event' : `${s.events.length} events`}`
  }
  return s.on ? 'On' : 'Off'
}

/** An on and off switch, drawn as a button that says its state. */
function SwitchButton({ checked, disabled, label, onChange, danger = false }: { checked: boolean; disabled: boolean; label: string; onChange: (next: boolean) => void; danger?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={[
        'relative inline-flex h-11 w-[4.25rem] shrink-0 items-center rounded-full border-2 transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        'disabled:cursor-not-allowed disabled:opacity-50',
        checked ? (danger ? 'border-destructive bg-destructive' : 'border-ink bg-ink') : 'border-border bg-muted',
      ].join(' ')}
    >
      <span
        aria-hidden="true"
        className={['inline-block size-7 rounded-full bg-background shadow transition-transform', checked ? 'translate-x-[2.1rem]' : 'translate-x-1'].join(' ')}
      />
    </button>
  )
}

function PerEventControl({ setting, events, busy, onSave }: {
  setting: SiteSettingView
  events: AdminSiteSettingsResponse['events']
  busy: boolean
  onSave: (body: AdminSiteSettingRequest) => void
}) {
  const [value, setValue] = useState(setting.value)
  const [chosen, setChosen] = useState<string[]>(setting.events)
  const groupId = useId()
  const locked = setting.locked !== null
  const choices: Array<{ value: string; label: string }> = [
    { value: 'off', label: 'Off' },
    { value: 'all', label: 'All events' },
    { value: 'chosen', label: 'Chosen events' },
  ]
  const changed = value !== setting.value || (value === 'chosen' && chosen.join() !== setting.events.join())
  return (
    <fieldset className="space-y-3" disabled={busy}>
      <legend className="sr-only">{setting.label}</legend>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {choices.map((c) => (
          <label key={c.value} className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="radio"
              name={groupId}
              value={c.value}
              checked={value === c.value}
              disabled={locked && c.value !== 'off'}
              onChange={() => setValue(c.value)}
              className="size-4"
            />
            {c.label}
          </label>
        ))}
      </div>
      {value === 'chosen' && !locked && (
        events.length === 0 ? <p className="text-sm text-muted-foreground">No events today or to come.</p> : (
          <ul className="max-h-56 space-y-1 overflow-y-auto rounded-md border border-border p-2">
            {events.map((e) => (
              <li key={e.id}>
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="size-4"
                    checked={chosen.includes(e.id)}
                    onChange={(ev) => setChosen((was) => (ev.target.checked ? [...was, e.id] : was.filter((id) => id !== e.id)))}
                  />
                  <span>{e.name} <span className="text-muted-foreground">({formatDate(e.date)})</span></span>
                </label>
              </li>
            ))}
          </ul>
        )
      )}
      {changed && (
        <Button type="button" className="min-h-11" onClick={() => onSave({ name: setting.name, value, events: value === 'chosen' ? chosen : undefined })}>
          Save {setting.label}
        </Button>
      )}
    </fieldset>
  )
}

/**
 * The next annual meeting (governanceTidy): date, time and place or link, with Save and Clear. The date and time are
 * Central time. The server checks them; the fields only ask for them in the right shape.
 */
function NextMeetingRow({ meeting, busy, onSave }: {
  meeting: NonNullable<AdminSiteSettingsResponse['nextMeeting']>
  busy: boolean
  onSave: (value: NonNullable<AdminSiteSettingsResponse['nextMeeting']>['value']) => void
}) {
  const id = useId()
  const [date, setDate] = useState(meeting.value?.date ?? '')
  const [time, setTime] = useState(meeting.value?.time ?? '')
  const [place, setPlace] = useState(meeting.value?.place ?? '')
  const [link, setLink] = useState(meeting.value?.link ?? '')
  const set = meeting.value !== null
  return (
    <li className="space-y-3 p-4">
      <div className="min-w-0 space-y-1">
        <p className="font-semibold text-ink">{NEXT_MEETING_LABEL}</p>
        <p id={`${id}-help`} className="text-sm text-muted-foreground">
          The date, time and place or link the Annual meeting page shows. Times are Central. Give a place, a link, or both. With nothing set, the page says the meeting is held each year in early September and the date is announced. A date that has passed is not shown.
        </p>
        <p className="text-sm">
          <span className={set ? 'font-semibold text-ok' : 'font-semibold text-muted-foreground'}>{set ? 'Set' : 'Not set'}</span>
          <span className="text-muted-foreground">
            {meeting.changedAt ? `. Changed ${when(meeting.changedAt)} by ${meeting.changedBy ?? 'an admin'}.` : '. No date has been entered here yet.'}
          </span>
        </p>
      </div>
      <form
        className="grid gap-3 sm:grid-cols-2"
        aria-describedby={`${id}-help`}
        onSubmit={(e) => { e.preventDefault(); onSave({ date, time, place, link }) }}
      >
        <div className="space-y-1">
          <label htmlFor={`${id}-date`} className="text-sm font-semibold">Date</label>
          <Input id={`${id}-date`} type="date" required className="min-h-11" value={date} disabled={busy} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="space-y-1">
          <label htmlFor={`${id}-time`} className="text-sm font-semibold">Time (Central, optional)</label>
          <Input id={`${id}-time`} type="time" className="min-h-11" value={time} disabled={busy} onChange={(e) => setTime(e.target.value)} />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <label htmlFor={`${id}-place`} className="text-sm font-semibold">Place (optional)</label>
          <Input id={`${id}-place`} type="text" className="min-h-11" maxLength={NEXT_MEETING_LIMITS.place} value={place} disabled={busy} onChange={(e) => setPlace(e.target.value)} />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <label htmlFor={`${id}-link`} className="text-sm font-semibold">Link to join or read more (optional, https only)</label>
          <Input id={`${id}-link`} type="url" inputMode="url" className="min-h-11" maxLength={NEXT_MEETING_LIMITS.link} value={link} disabled={busy} onChange={(e) => setLink(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <Button type="submit" className="min-h-11" disabled={busy}>Save {NEXT_MEETING_LABEL.toLowerCase()}</Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            disabled={busy || !set}
            onClick={() => { setDate(''); setTime(''); setPlace(''); setLink(''); onSave(null) }}
          >
            Clear
            <span className="sr-only"> {NEXT_MEETING_LABEL.toLowerCase()}</span>
          </Button>
        </div>
      </form>
    </li>
  )
}

/**
 * The organization details: legal name, status line, mailing address, contact email and an optional phone. What is filled
 * in shows in the footer and on Contact, Run a tournament and Support; what is left empty shows nothing. The server
 * checks the values; the fields only ask for them in the right shape.
 */
function OrgDetailsRow({ details, busy, onSave }: {
  details: NonNullable<AdminSiteSettingsResponse['orgDetails']>
  busy: boolean
  onSave: (value: OrgDetails | null) => void
}) {
  const id = useId()
  const [form, setForm] = useState<OrgDetails>({ ...EMPTY_ORG_DETAILS, ...(details.value ?? {}) })
  const set = !orgDetailsEmpty(details.value)
  const change = (field: keyof OrgDetails) => (e: { target: { value: string } }) => setForm((now) => ({ ...now, [field]: e.target.value }))
  return (
    <li className="space-y-3 p-4">
      <div className="min-w-0 space-y-1">
        <p className="font-semibold text-ink">{ORG_DETAILS_LABEL}</p>
        <p id={`${id}-help`} className="text-sm text-muted-foreground">
          Shown in the footer, and on Contact, Run a tournament and Support, only for the parts you fill in. Leave a part empty and the public site shows nothing for it. The legal name replaces &ldquo;Louisiana Chess Association&rdquo; in the copyright line.
        </p>
        <p className="text-sm">
          <span className={set ? 'font-semibold text-ok' : 'font-semibold text-muted-foreground'}>{set ? 'Set' : 'Not set'}</span>
          <span className="text-muted-foreground">
            {details.changedAt ? `. Changed ${when(details.changedAt)} by ${details.changedBy ?? 'an admin'}.` : '. Nothing has been entered here yet.'}
          </span>
        </p>
      </div>
      <form
        className="grid gap-3 sm:grid-cols-2"
        aria-describedby={`${id}-help`}
        onSubmit={(e) => { e.preventDefault(); onSave(orgDetailsEmpty(form) ? null : form) }}
      >
        <div className="space-y-1 sm:col-span-2">
          <label htmlFor={`${id}-legalName`} className="text-sm font-semibold">{ORG_DETAILS_FIELD_LABELS.legalName}</label>
          <Input id={`${id}-legalName`} type="text" className="min-h-11" maxLength={ORG_DETAILS_LIMITS.legalName} value={form.legalName} disabled={busy} onChange={change('legalName')} />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <label htmlFor={`${id}-statusLine`} className="text-sm font-semibold">{ORG_DETAILS_FIELD_LABELS.statusLine}</label>
          <Input id={`${id}-statusLine`} type="text" className="min-h-11" maxLength={ORG_DETAILS_LIMITS.statusLine} value={form.statusLine} disabled={busy} onChange={change('statusLine')} aria-describedby={`${id}-statusLine-help`} />
          <p id={`${id}-statusLine-help`} className="text-sm text-muted-foreground">One plain line, in the board&rsquo;s own words. The site never adds one for you.</p>
        </div>
        <div className="space-y-1 sm:col-span-2">
          <label htmlFor={`${id}-mailingAddress`} className="text-sm font-semibold">{ORG_DETAILS_FIELD_LABELS.mailingAddress} (up to four lines)</label>
          <Textarea id={`${id}-mailingAddress`} rows={4} maxLength={ORG_DETAILS_LIMITS.mailingAddress} value={form.mailingAddress} disabled={busy} onChange={change('mailingAddress')} />
        </div>
        <div className="space-y-1">
          <label htmlFor={`${id}-contactEmail`} className="text-sm font-semibold">{ORG_DETAILS_FIELD_LABELS.contactEmail}</label>
          <Input id={`${id}-contactEmail`} type="email" className="min-h-11" maxLength={ORG_DETAILS_LIMITS.contactEmail} value={form.contactEmail} disabled={busy} onChange={change('contactEmail')} />
        </div>
        <div className="space-y-1">
          <label htmlFor={`${id}-phone`} className="text-sm font-semibold">{ORG_DETAILS_FIELD_LABELS.phone} (optional)</label>
          <Input id={`${id}-phone`} type="tel" className="min-h-11" maxLength={ORG_DETAILS_LIMITS.phone} value={form.phone} disabled={busy} onChange={change('phone')} />
        </div>
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <Button type="submit" className="min-h-11" disabled={busy}>Save {ORG_DETAILS_LABEL.toLowerCase()}</Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            disabled={busy || !set}
            onClick={() => { setForm({ ...EMPTY_ORG_DETAILS }); onSave(null) }}
          >
            Clear
            <span className="sr-only"> {ORG_DETAILS_LABEL.toLowerCase()}</span>
          </Button>
        </div>
      </form>
    </li>
  )
}

function SettingRow({ setting, events, busy, onSave, onPause }: {
  setting: SiteSettingView
  events: AdminSiteSettingsResponse['events']
  busy: boolean
  onSave: (body: AdminSiteSettingRequest) => void
  onPause: (pausing: boolean) => void
}) {
  const helpId = useId()
  const isPause = setting.name === 'emailPaused'
  const checked = setting.value === 'on'
  return (
    <li className="space-y-3 p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <p className="font-semibold text-ink">{setting.label}</p>
          <p id={helpId} className="text-sm text-muted-foreground">{setting.help}</p>
          <p className="text-sm">
            <span className={setting.on ? (isPause ? 'font-semibold text-destructive' : 'font-semibold text-ok') : 'font-semibold text-muted-foreground'}>{stateWords(setting)}</span>
            <span className="text-muted-foreground">
              {setting.changedAt ? `. Changed ${when(setting.changedAt)} by ${setting.changedBy ?? 'an admin'}.` : '. As the site runs now; not changed here yet.'}
            </span>
          </p>
          {setting.locked && <p className="text-sm text-muted-foreground"><span className="font-semibold text-ink">Not available yet.</span> {setting.locked}</p>}
        </div>
        {setting.kind === 'switch' && (
          <SwitchButton
            checked={checked}
            danger={isPause}
            label={setting.label}
            disabled={busy || (setting.locked !== null && !checked)}
            onChange={(next) => (isPause ? onPause(next) : onSave({ name: setting.name, value: next ? 'on' : 'off' }))}
          />
        )}
      </div>
      {setting.kind === 'perEvent' && <PerEventControl key={`${setting.value}:${setting.events.join()}`} setting={setting} events={events} busy={busy} onSave={onSave} />}
    </li>
  )
}

export function AdminSiteSettingsPage() {
  usePageTitle('Site settings')
  const [data, setData] = useState<AdminSiteSettingsResponse | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [pauseAsk, setPauseAsk] = useState<null | 'pause' | 'resume'>(null)
  const [reason, setReason] = useState('')
  const reasonId = useId()

  useEffect(() => {
    let cancelled = false
    adminGetSiteSettings()
      .then((d) => { if (!cancelled) setData(d) })
      .catch((e: unknown) => { if (!cancelled) setMessage({ ok: false, text: e instanceof Error ? e.message : 'Could not load the settings.' }) })
    return () => { cancelled = true }
  }, [])

  async function save(body: AdminSiteSettingRequest, done?: string) {
    setBusy(true)
    setMessage(null)
    try {
      const next = await adminChangeSiteSetting(body)
      setData(next)
      setMessage({ ok: true, text: done ?? 'Saved.' })
      return true
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : 'That did not save.' })
      return false
    } finally {
      setBusy(false)
    }
  }

  async function saveMeeting(value: Parameters<typeof adminSaveNextMeeting>[0]) {
    setBusy(true)
    setMessage(null)
    try {
      setData(await adminSaveNextMeeting(value))
      setMessage({ ok: true, text: value === null ? 'The next annual meeting is cleared.' : 'The next annual meeting is saved.' })
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : 'That did not save.' })
    } finally {
      setBusy(false)
    }
  }

  async function saveOrg(value: Parameters<typeof adminSaveOrgDetails>[0]) {
    setBusy(true)
    setMessage(null)
    try {
      setData(await adminSaveOrgDetails(value))
      setMessage({ ok: true, text: value === null ? 'The organization details are cleared.' : 'The organization details are saved.' })
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : 'That did not save.' })
    } finally {
      setBusy(false)
    }
  }

  async function confirmPause() {
    const pausing = pauseAsk === 'pause'
    const ok = await save(
      { name: 'emailPaused', value: pausing ? 'on' : 'off', reason: reason.trim() || undefined },
      pausing ? 'All newsletter and group email is paused.' : 'Sends are back on. Anything that waited goes out with the next run.',
    )
    if (ok) { setPauseAsk(null); setReason('') }
  }

  const paused = data?.settings.find((s) => s.name === 'emailPaused')?.on === true

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold text-ink">Site settings</h1>
        <p className="text-sm text-muted-foreground">
          Turn parts of the site on and off without a site update. A setting works only where the site has it built in, and every change is kept in the log below.
        </p>
        <p className="text-sm"><Link to="/admin" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">Back to Admin</Link></p>
      </div>

      {paused && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-md border-2 border-destructive p-4">
          <p className="font-semibold text-destructive">All newsletter and group email is paused.</p>
          <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => setPauseAsk('resume')}>Turn sends back on</Button>
        </div>
      )}

      {message && <p role={message.ok ? 'status' : 'alert'} className={message.ok ? 'text-sm text-ok' : 'text-sm text-destructive'}>{message.text}</p>}

      {data === null ? (!message && <p className="text-sm text-muted-foreground">Loading&hellip;</p>) : (
        <>
          {GROUPS.map((group) => {
            const rows = data.settings.filter((s) => s.group === group)
            if (rows.length === 0) return null
            const id = `settings-${group.toLowerCase()}`
            return (
              <section key={group} aria-labelledby={id} className="space-y-2">
                <h2 id={id} className="text-lg font-semibold text-ink">{group}</h2>
                <ul className="divide-y divide-border rounded-md border border-border">
                  {rows.map((s) => (
                    <SettingRow
                      key={s.name}
                      setting={s}
                      events={data.events}
                      busy={busy}
                      onSave={(body) => void save(body)}
                      onPause={(pausing) => setPauseAsk(pausing ? 'pause' : 'resume')}
                    />
                  ))}
                </ul>
              </section>
            )
          })}

          {FEATURES.governanceTidy && data.nextMeeting && (
            <section aria-labelledby="settings-meeting" className="space-y-2">
              <h2 id="settings-meeting" className="text-lg font-semibold text-ink">Governance</h2>
              <ul className="divide-y divide-border rounded-md border border-border">
                <NextMeetingRow
                  key={JSON.stringify(data.nextMeeting.value)}
                  meeting={data.nextMeeting}
                  busy={busy}
                  onSave={(value) => void saveMeeting(value)}
                />
              </ul>
            </section>
          )}

          {data.orgDetails && (
            <section aria-labelledby="settings-org" className="space-y-2">
              <h2 id="settings-org" className="text-lg font-semibold text-ink">{ORG_DETAILS_LABEL}</h2>
              <ul className="divide-y divide-border rounded-md border border-border">
                <OrgDetailsRow
                  key={JSON.stringify(data.orgDetails.value)}
                  details={data.orgDetails}
                  busy={busy}
                  onSave={(value) => void saveOrg(value)}
                />
              </ul>
            </section>
          )}

          <section aria-labelledby="settings-log" className="space-y-2">
            <h2 id="settings-log" className="text-lg font-semibold text-ink">Change log</h2>
            <p className="text-sm text-muted-foreground">Every change, newest first. The log cannot be edited or deleted from the site.</p>
            {data.log.length === 0 ? <p className="text-sm text-muted-foreground">No changes yet.</p> : (
              <div className="overflow-x-auto rounded-md border border-border">
                <table className="w-full text-left text-sm">
                  <thead className="bg-muted/40">
                    <tr>
                      <th scope="col" className="p-2 font-semibold">When</th>
                      <th scope="col" className="p-2 font-semibold">Who</th>
                      <th scope="col" className="p-2 font-semibold">Setting</th>
                      <th scope="col" className="p-2 font-semibold">Change</th>
                      <th scope="col" className="p-2 font-semibold">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.log.map((row, i) => (
                      <tr key={`${row.at}-${i}`}>
                        <td className="p-2 align-top whitespace-nowrap">{when(row.at)}</td>
                        <td className="p-2 align-top">{row.by}</td>
                        <td className="p-2 align-top">{row.label}</td>
                        <td className="p-2 align-top whitespace-nowrap">{row.from} to {row.to}</td>
                        <td className="p-2 align-top">{row.reason ?? ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      <Dialog open={pauseAsk !== null} onOpenChange={(open) => { if (!open && !busy) { setPauseAsk(null); setReason('') } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{pauseAsk === 'pause' ? 'Pause all newsletter and group email?' : 'Turn sends back on?'}</DialogTitle>
            <DialogDescription>
              {pauseAsk === 'pause'
                ? 'Nothing goes out until sends are turned back on, including sends under way and letters scheduled for later. Say why, for the log.'
                : 'Sends under way and letters whose time has come go out with the next run, in a few minutes.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label htmlFor={reasonId} className="text-sm font-semibold">{pauseAsk === 'pause' ? 'Reason (required)' : 'Reason (optional)'}</label>
            <Textarea id={reasonId} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} rows={3} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => { setPauseAsk(null); setReason('') }}>Cancel</Button>
            <Button
              type="button"
              variant={pauseAsk === 'pause' ? 'destructive' : 'default'}
              className="min-h-11"
              disabled={busy || (pauseAsk === 'pause' && reason.trim() === '')}
              onClick={() => void confirmPause()}
            >
              {pauseAsk === 'pause' ? 'Pause all email' : 'Turn sends back on'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
