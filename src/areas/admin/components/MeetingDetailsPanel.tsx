// src/areas/admin/components/MeetingDetailsPanel.tsx
//
// Admin → Communications → Annual meeting. The join details the public /meeting page shows: the link, the meeting ID,
// the passcode and a dial-in number. Blank until someone fills them in; saving all four blank takes them off the page.
// The server holds the same limits (domain/meeting/details), so a message from it reads as one from this form.
import { useEffect, useId, useState, type FormEvent } from 'react'
import { Video } from 'lucide-react'
import { MEETING_FIELDS, MEETING_LABELS, MEETING_LIMITS, cleanMeetingField, type MeetingDetails, type MeetingField } from '@domain/meeting/details'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { adminGetMeetingDetails, adminSaveMeetingDetails } from '@/lib/api'

const HINTS: Record<MeetingField, string> = {
  joinUrl: 'The full link, starting with https://.',
  meetingId: 'For anyone who joins from the app by typing the number.',
  passcode: 'What the app asks for after the number.',
  dialIn: 'A phone number for joining by phone, with the country code.',
}

const INPUT_MODE: Record<MeetingField, 'url' | 'numeric' | 'text' | 'tel'> = { joinUrl: 'url', meetingId: 'numeric', passcode: 'text', dialIn: 'tel' }

const BLANK: MeetingDetails = { joinUrl: '', meetingId: '', passcode: '', dialIn: '' }

export function MeetingDetailsPanel() {
  const id = useId()
  const [form, setForm] = useState<MeetingDetails>(BLANK)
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
      setSaved(MEETING_FIELDS.every((f) => !meeting[f]) ? 'Saved. The meeting page shows no details.' : 'Saved. The meeting page shows these details now.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the meeting details.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <p className="text-sm text-muted-foreground">Loading the meeting details…</p>

  return (
    <form onSubmit={save} className="max-w-xl space-y-4 rounded-xl border bg-card p-5 shadow-sm" aria-labelledby={`${id}-title`}>
      <div className="flex items-center gap-2">
        <Video className="size-5 text-ink" aria-hidden="true" />
        <h3 id={`${id}-title`} className="text-lg font-semibold text-ink">Meeting details</h3>
      </div>
      <p className="text-sm text-muted-foreground">
        Shown to everyone on the public Annual meeting page. Leave a box empty to keep it off the page.
      </p>
      {MEETING_FIELDS.map((field) => (
        <div key={field} className="space-y-1.5">
          <Label htmlFor={`${id}-${field}`}>{MEETING_LABELS[field]}</Label>
          <Input
            id={`${id}-${field}`}
            className="min-h-11"
            value={form[field]}
            inputMode={INPUT_MODE[field]}
            maxLength={MEETING_LIMITS[field]}
            autoComplete="off"
            spellCheck={false}
            aria-describedby={`${id}-${field}-hint`}
            onChange={(e) => setForm({ ...form, [field]: e.target.value })}
          />
          <p id={`${id}-${field}-hint`} className="text-xs text-muted-foreground">{HINTS[field]}</p>
        </div>
      ))}
      <div aria-live="polite">
        {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        {saved && <p role="status" className="text-sm text-ink">{saved}</p>}
      </div>
      <Button type="submit" size="lg" className="min-h-11" disabled={saving}>
        {saving ? 'Saving…' : 'Save meeting details'}
      </Button>
    </form>
  )
}
