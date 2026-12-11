// src/areas/admin/components/MeetingDetailsPanel.tsx
//
// Admin → Communications → Annual meeting. What the public /meeting page shows and says: its title and intro line,
// when it is (Central time) and for how long, an agenda note, the join link, the meeting ID, the passcode and a dial-in
// number, and whether, and how early, the site-wide banner with its Join link appears. Everything is blank until
// someone fills it in; blank boxes keep their part off the page, or give its default words. The server holds the same
// limits (domain/meeting/details), so a message from it reads as one from this form.
import { useEffect, useId, useState, type FormEvent } from 'react'
import { Video } from 'lucide-react'
import {
  DEFAULT_BANNER_LEAD_HOURS, DEFAULT_MEETING_INTRO, DEFAULT_MEETING_MINUTES, DEFAULT_MEETING_TITLE,
  MEETING_FIELDS, MEETING_LABELS, MEETING_LIMITS, cleanMeetingField, type MeetingField,
} from '@domain/meeting/details'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { adminGetMeetingDetails, adminSaveMeetingDetails, type ApiMeetingDetails } from '@/lib/api'

const BLANK = Object.fromEntries(MEETING_FIELDS.map((f) => [f, ''])) as unknown as ApiMeetingDetails

const HINTS: Record<MeetingField, string> = {
  title: `Left blank, the page says "${DEFAULT_MEETING_TITLE}".`,
  intro: `One short line under the title. Left blank, it says "${DEFAULT_MEETING_INTRO}"`,
  startsAt: 'Central time. Left blank, the page shows no date, time or countdown, and no banner appears.',
  lengthMinutes: `In minutes, from 15 to 720. Left blank, ${DEFAULT_MEETING_MINUTES}.`,
  agenda: 'Plain words; line breaks are kept. Left blank, the page has no agenda.',
  joinUrl: 'The full link, starting with https:// and on zoom.us or zoomgov.com.',
  meetingId: 'For anyone who joins from the app by typing the number.',
  passcode: 'What the app asks for after the number.',
  dialIn: 'A phone number for joining by phone, with the country code.',
  bannerLeadHours: `Hours before the start. Left blank, ${DEFAULT_BANNER_LEAD_HOURS}. The banner needs a start and a join link, and comes down two hours after the meeting ends.`,
  banner: '',
}

const INPUT_MODE: Partial<Record<MeetingField, 'url' | 'numeric' | 'text' | 'tel'>> = { joinUrl: 'url', meetingId: 'numeric', dialIn: 'tel', lengthMinutes: 'numeric', bannerLeadHours: 'numeric' }

/** The stored "2026-09-06 16:30" as a datetime-local box holds it, and back. */
const toBox = (v: string) => v.replace(' ', 'T')
const fromBox = (v: string) => v.replace('T', ' ')

const TEXT_ORDER: MeetingField[] = ['title', 'intro']
const WHEN_ORDER: MeetingField[] = ['startsAt', 'lengthMinutes']
const JOIN_ORDER: MeetingField[] = ['joinUrl', 'meetingId', 'passcode', 'dialIn']

export function MeetingDetailsPanel({ onSaved }: { onSaved?: () => void } = {}) {
  const id = useId()
  const [form, setForm] = useState<ApiMeetingDetails>(BLANK)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    adminGetMeetingDetails()
      .then(({ meeting }) => { if (!cancelled) setForm({ ...BLANK, ...meeting }) })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load the meeting details.') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  async function save(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setSaved(null)
    for (const field of MEETING_FIELDS) {
      const r = cleanMeetingField(field, form[field])
      if (r.error !== null) { setError(r.error); return }
    }
    setSaving(true)
    try {
      const { meeting } = await adminSaveMeetingDetails(form)
      setForm({ ...BLANK, ...meeting })
      onSaved?.()
      setSaved(MEETING_FIELDS.every((f) => !meeting[f]) ? 'Saved. The meeting page shows its default words and no details.' : 'Saved. The meeting page shows these details now.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the meeting details.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <p className="text-sm text-muted-foreground">Loading the meeting details…</p>

  const box = (field: MeetingField) => (
    <div key={field} className="space-y-1.5">
      <Label htmlFor={`${id}-f-${field}`}>{MEETING_LABELS[field]}</Label>
      {field === 'agenda' ? (
        <textarea
          id={`${id}-f-${field}`}
          className="flex min-h-28 w-full rounded-md border border-input bg-background px-3 py-2 text-base md:text-sm"
          rows={5}
          value={form.agenda}
          maxLength={MEETING_LIMITS.agenda}
          aria-describedby={`${id}-f-${field}-hint`}
          onChange={(e) => setForm({ ...form, agenda: e.target.value })}
        />
      ) : (
        <Input
          id={`${id}-f-${field}`}
          className="min-h-11"
          type={field === 'startsAt' ? 'datetime-local' : 'text'}
          value={field === 'startsAt' ? toBox(form.startsAt) : form[field]}
          inputMode={INPUT_MODE[field]}
          maxLength={field === 'startsAt' ? undefined : MEETING_LIMITS[field]}
          autoComplete="off"
          spellCheck={false}
          aria-describedby={`${id}-f-${field}-hint`}
          onChange={(e) => setForm({ ...form, [field]: field === 'startsAt' ? fromBox(e.target.value) : e.target.value })}
        />
      )}
      <p id={`${id}-f-${field}-hint`} className="text-xs text-muted-foreground">{HINTS[field]}</p>
    </div>
  )

  return (
    <form onSubmit={save} className="max-w-xl space-y-4 rounded-xl border bg-card p-5 shadow-sm" aria-labelledby={`${id}-title`}>
      <div className="flex items-center gap-2">
        <Video className="size-5 text-ink" aria-hidden="true" />
        <h3 id={`${id}-title`} className="text-lg font-semibold text-ink">Meeting page</h3>
      </div>
      <p className="text-sm text-muted-foreground">
        Shown to everyone on the public Annual meeting page. Leave a box empty to keep it off the page or to use its default words.
      </p>
      {TEXT_ORDER.map(box)}
      {WHEN_ORDER.map(box)}
      {box('agenda')}
      <h4 className="pt-2 text-sm font-semibold text-ink">How to join</h4>
      {JOIN_ORDER.map(box)}
      <h4 className="pt-2 text-sm font-semibold text-ink">Site-wide banner</h4>
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-f-banner`}>Banner with a Join link on every page</Label>
        <select
          id={`${id}-f-banner`}
          className="min-h-11 w-full rounded-md border border-input bg-background px-3 text-base md:text-sm"
          value={form.banner === 'off' ? 'off' : 'on'}
          onChange={(e) => setForm({ ...form, banner: e.target.value === 'off' ? 'off' : '' })}
        >
          <option value="on">Show it before the meeting</option>
          <option value="off">Never show it</option>
        </select>
      </div>
      {box('bannerLeadHours')}
      <div aria-live="polite">
        {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        {saved && <p role="status" className="text-sm text-ink">{saved}</p>}
      </div>
      <Button type="submit" size="lg" className="min-h-11" disabled={saving}>
        {saving ? 'Saving…' : 'Save meeting page'}
      </Button>
    </form>
  )
}
