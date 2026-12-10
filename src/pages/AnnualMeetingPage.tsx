// src/pages/AnnualMeetingPage.tsx
//
// The annual business meeting. Public — anyone may attend.
//
// The join details are not in the code. The president, the media manager and
// the LCA admins fill them in under Admin, Annual meeting; the page asks
// GET /api/meeting for them and shows only what is filled in. With none, it
// says the details will be posted here. The details sit on the page, not in
// the announcement banner, because a banner is one line and cannot offer the
// Meeting ID and passcode as text: a raw video-call link behaves differently
// on every platform, and anyone it fails for can read the ID off this page
// and type it into the app, or dial in.
import { useEffect, useState } from 'react'
import { digitsOf, type MeetingDetails } from '@domain/meeting/details'
import { getMeetingDetails } from '@/lib/api'
import { Calendar, Clock, ExternalLink, Phone, Video } from 'lucide-react'
import { GovLayout } from '@/areas/governance/components/GovLayout'
import { Button } from '@/components/ui/button'
import { useHeritageHook } from '@/contexts/heritage-layout'
import { GOLD_BUTTON } from '@/lib/brand'
import { usePageTitle } from '@/hooks/usePageTitle'

// ── Meeting start ────────────────────────────────────────────────────────
// Edit this when the next meeting is scheduled. One meeting a year does not
// justify more than a constant.

/** Start time, with an explicit offset so it is unambiguous. CDT is UTC-5. */
const MEETING_START = new Date('2026-09-06T16:30:00-05:00')

/**
 * One-tap: dials, then keys in the meeting ID and passcode as DTMF tones, or
 * null when there is no number or ID to key in.
 *
 * The commas are pauses and the hashes are literal keypresses, so they must
 * be percent-encoded: a bare # in a URL starts a fragment and everything
 * after it would never reach the dialler. A passcode with anything but
 * digits cannot be keyed, so it is left to be typed.
 */
function oneTapLink(d: Partial<MeetingDetails>): string | null {
  const dial = d.dialIn ? digitsOf(d.dialIn) : ''
  const id = d.meetingId ? digitsOf(d.meetingId) : ''
  if (!dial || !id) return null
  const pass = d.passcode && /^\d+$/.test(d.passcode) ? `,,,,*${d.passcode}%23` : ''
  return `tel:${d.dialIn!.trim().startsWith('+') ? '+' : ''}${dial},,${id}%23${pass}`
}

/*
 * Agenda items, once published. Empty renders the "coming soon" state.
 *
 * There is no agenda for the 2026 meeting, so the whole section is commented
 * out below rather than left showing a promise that will not be kept. Both
 * this and the block in the page body are kept verbatim for next year: fill
 * AGENDA in, uncomment both, and it works as before.
 *
const AGENDA: string[] = []
 */

// ─────────────────────────────────────────────────────────────────────────


const LONG_DATE = MEETING_START.toLocaleDateString('en-US', {
  timeZone: 'America/Chicago',
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  year: 'numeric',
})

/** Counts down to the meeting, then says it is under way. */
function useCountdown(target: Date) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(t)
  }, [])

  const ms = target.getTime() - now
  // Treat the two hours after the start as "in progress" rather than past,
  // so the join button stays prominent for latecomers.
  if (ms < -2 * 60 * 60 * 1000) return { state: 'past' as const, label: 'This meeting has ended' }
  if (ms <= 0) return { state: 'live' as const, label: 'Happening now' }

  const days = Math.floor(ms / 86_400_000)
  const hours = Math.floor((ms % 86_400_000) / 3_600_000)
  const mins = Math.floor((ms % 3_600_000) / 60_000)
  const parts = days > 0
    ? [`${days} day${days === 1 ? '' : 's'}`, `${hours} hour${hours === 1 ? '' : 's'}`]
    : hours > 0
      ? [`${hours} hour${hours === 1 ? '' : 's'}`, `${mins} min`]
      : [`${mins} minute${mins === 1 ? '' : 's'}`]
  return { state: 'upcoming' as const, label: `In ${parts.join(', ')}` }
}

export function AnnualMeetingPage() {
  usePageTitle('Annual Business Meeting')
  const countdown = useCountdown(MEETING_START)
  // In the heritage layout the card takes the look's card hook, and under
  // the new look a thick-thin rule opens the page under its heading band.
  const hook = useHeritageHook()
  // undefined while the details load; {} once they are known to hold nothing (or could not be read).
  const [details, setDetails] = useState<Partial<MeetingDetails> | undefined>(undefined)
  useEffect(() => {
    let cancelled = false
    getMeetingDetails()
      .then(({ meeting }) => { if (!cancelled) setDetails(meeting ?? {}) })
      .catch(() => { if (!cancelled) setDetails({}) })
    return () => { cancelled = true }
  }, [])
  const joinUrl = details?.joinUrl && /^https:\/\//i.test(details.joinUrl) ? details.joinUrl : undefined
  const hasCredentials = !!(details?.meetingId || details?.passcode)
  const oneTap = details ? oneTapLink(details) : null
  const hasAny = !!(joinUrl || hasCredentials || details?.dialIn)

  return (
    <GovLayout
      eyebrow="Louisiana Chess Association"
      title="Annual business meeting"
      subtitle="Open to all members and anyone interested in chess in Louisiana. Join online from anywhere in the state."
      meta={
          <>
            <span className="flex items-center gap-1.5">
              <Calendar className="size-4 text-lca-gold" />
              {LONG_DATE}
            </span>
            <span className="flex items-center gap-1.5">
              <Clock className="size-4 text-lca-gold" />
              4:30 PM Central
            </span>
            <span className="flex items-center gap-1.5 font-medium text-lca-gold">
              {countdown.label}
            </span>
          </>
        }
    >
      {/* Room for the page held at a window's height, as the About tabs hold theirs, so the footer sits below the fold whether or not details are posted and does not rise into view as the page arrives. */}
      <div className="min-h-[40rem] max-w-3xl">
        {/* ── Join ── */}
        <div data-heritage={hook('card')} className="rounded-xl border bg-card p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <Video className="size-5 text-gold-ink" />
            <h2 className="text-lg font-semibold text-ink">Join the meeting</h2>
          </div>

          <p className="mt-2 text-sm text-muted-foreground">
            {countdown.state === 'live'
              ? 'The meeting is under way. Join any time.'
              : countdown.state === 'past'
                ? 'This meeting has finished. Minutes will be posted to the governance pages.'
                : 'The room opens a few minutes before the start. No account is needed to join.'}
          </p>

          {details === undefined ? (
            <p role="status" className="mt-3 text-sm text-muted-foreground">Loading the meeting details…</p>
          ) : !hasAny ? (
            <p className="mt-3 text-sm font-medium text-ink">Meeting details will be posted here.</p>
          ) : (
            <>
              {joinUrl && (
                <Button asChild className={`mt-3 min-h-11 ${GOLD_BUTTON}`} size="lg">
                  <a href={joinUrl} target="_blank" rel="noopener noreferrer">
                    Join online
                    <ExternalLink className="ml-2 size-4" aria-hidden="true" />
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </Button>
              )}

              {/*
                Up to three columns, only those with something in them. The
                credentials sit in the middle: both routes either side need
                the same two values, so they sit between rather than being
                repeated in each. Same label treatment throughout, uppercase
                caption over content, so they read as one row.
              */}
              <div className="mt-4 grid gap-5 border-t pt-4 sm:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] sm:gap-6">
                {joinUrl && (
                  <div>
                    <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      If the link doesn&apos;t open
                    </h3>
                    <p className="mt-1.5 text-sm text-muted-foreground">
                      Open the meeting app and choose{' '}
                      <strong className="text-ink">Join a Meeting</strong>.
                    </p>
                  </div>
                )}

                {hasCredentials && (
                  <div className="space-y-3 sm:text-center">
                    {details.meetingId && (
                      <div>
                        <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Meeting ID
                        </h3>
                        <p className="mt-1.5 font-mono text-base font-medium tabular-nums text-ink select-all">
                          {details.meetingId}
                        </p>
                      </div>
                    )}
                    {details.passcode && (
                      <div>
                        <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Passcode
                        </h3>
                        <p className="mt-1.5 font-mono text-base font-medium tabular-nums text-ink select-all">
                          {details.passcode}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {details.dialIn && (
                  <div>
                    <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      <Phone className="size-3.5 text-gold-ink" aria-hidden="true" />
                      Join by phone
                    </h3>
                    <a
                      href={`tel:${details.dialIn.trim().startsWith('+') ? '+' : ''}${digitsOf(details.dialIn)}`}
                      className="mt-1.5 flex min-h-11 items-center font-mono text-base font-medium tabular-nums text-ink hover:underline select-all"
                    >
                      {details.dialIn}
                    </a>
                    {/* One tap enters the ID and passcode itself, the reliable route on a phone, where keying
                        eleven digits into a live call is where people give up. Hidden on wider screens, where
                        tel: does little. */}
                    {oneTap && (
                      <Button asChild variant="outline" size="sm" className="mt-2 min-h-11 sm:hidden">
                        <a href={oneTap}>
                          <Phone className="mr-1.5 size-3.5" aria-hidden="true" />
                          Tap to call and join
                        </a>
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>


        {/*
          ── Agenda ──
          No agenda for the 2026 meeting. Kept whole so next year is three
          steps: restore the AGENDA constant above, remove these two comment
          wrappers, and put FileText back in the lucide-react import — it is
          used only here, so lint removes it while this is commented out.

        <div className="mt-5 rounded-xl border bg-card p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <FileText className="size-5 text-gold-ink" />
            <h2 className="text-lg font-semibold text-ink">Agenda</h2>
          </div>
          {AGENDA.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">
              Agenda coming this evening. Check back before the meeting — it will be posted here.
            </p>
          ) : (
            <ol className="mt-3 space-y-2 text-sm">
              {AGENDA.map((item, i) => (
                <li key={item} className="flex gap-3">
                  <span className="font-mono text-xs tabular-nums text-muted-foreground">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span className="text-ink">{item}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
        */}
      </div>
    </GovLayout>
  )
}
