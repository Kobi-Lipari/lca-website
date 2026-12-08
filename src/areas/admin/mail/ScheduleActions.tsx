// src/areas/admin/mail/ScheduleActions.tsx
//
// "Change the time" and "Stop it" for a letter to chosen people waiting for its time (S1: PUT and DELETE
// /api/admin/campaigns/:id/schedule), shared by the letter page once it is scheduled (PeopleLetter.tsx) and by its row
// in the Sent tab (SentTab.tsx).
//
// - "Change the time", with mailLater on, opens the Newsletter page's own window for it (ChangeTime in
//   ../newsletter/SendLater.tsx), filled with the letter's Central day and time, in this letter's words. The picked
//   time is made send_at's text by the same rules the server checks (pickedTime in peopleLetter.ts). The server's
//   refusal is said inside the window in its own words.
// - "Stop it" asks once, in the Send question's form (SendQuestion.tsx), then stops the letter. It works whatever
//   mailLater says, as the server's DELETE does, so a waiting letter can always be stopped. A refusal is said beside the
//   buttons in the server's words.

import { useRef, useState } from 'react'
import { Clock, XCircle } from 'lucide-react'
import { changeCampaignSchedule, stopCampaignSchedule } from '@/lib/api'
import { FEATURES } from '@/lib/features'
import { cn } from '@/lib/utils'
import { MarkedLine } from '@/areas/admin/newsletter/ScheduleFields'
import { ChangeTime } from '@/areas/admin/newsletter/SendLater'
import { SendQuestion } from '@/areas/admin/newsletter/SendQuestion'
import { boxesOf, todayCentral } from '@/areas/admin/newsletter/laterWords'
import { STOPPED_LINE, pickedTime, refusalWords } from './peopleLetter'

/** An outlined button, 44 pixels tall at every width. */
const OUTLINED = 'inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-muted-foreground bg-background px-4 text-[15px] font-semibold text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus'

/** The words of "Change the time" for this letter. */
const CHANGE_WORDS = {
  title: 'Change the time',
  description: 'It goes to the people picked, with the words it has now. To change who gets it or its words, stop it, then write it again.',
}

export interface ScheduleActionsProps {
  /** The id PUT and DELETE take (the POST's scheduleId, or the Sent row's id). */
  scheduleId: string
  subject: string
  /** The letter's time, as send_at holds it, in UTC. */
  sendAt: string
  /** The time was changed: the new time, as the server holds it. */
  onChanged: (sendAt: string) => void
  /** The letter was stopped: the server's words for it. */
  onStopped: (words: string) => void
}

export function ScheduleActions({ scheduleId, subject, sendAt, onChanged, onStopped }: ScheduleActionsProps) {
  const changeButton = useRef<HTMLButtonElement>(null)
  const stopButton = useRef<HTMLButtonElement>(null)
  const [changing, setChanging] = useState<{ day: string; time: string } | null>(null)
  // Today's Central day as the window opens: no earlier day can be picked.
  const [minDay, setMinDay] = useState('')
  const [posting, setPosting] = useState(false)
  const [changeError, setChangeError] = useState<string | null>(null)
  const [stopAsking, setStopAsking] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [said, setSaid] = useState<string | null>(null)

  function openChange() {
    setSaid(null)
    setChangeError(null)
    setMinDay(todayCentral(Date.now()))
    setChanging(boxesOf(sendAt) ?? { day: '', time: '' })
  }

  async function saveChange(day: string, time: string) {
    const picked = pickedTime(day, time, Date.now())
    if (!picked.ok) return setChangeError(picked.words)
    setPosting(true)
    setChangeError(null)
    try {
      const answer = await changeCampaignSchedule(scheduleId, picked.sendAt)
      setChanging(null)
      onChanged(answer.schedule.sendAt)
    } catch (err) {
      setChangeError(refusalWords(err, 'The time could not be changed. Try again.'))
    } finally {
      setPosting(false)
    }
  }

  async function stop(yes: boolean) {
    setStopAsking(false)
    if (!yes) return
    setStopping(true)
    setSaid(null)
    try {
      const answer = await stopCampaignSchedule(scheduleId)
      onStopped(answer.heldReason || STOPPED_LINE)
    } catch (err) {
      setSaid(refusalWords(err, 'It could not be stopped. Try again.'))
    } finally {
      setStopping(false)
    }
  }

  const busy = posting || stopping
  return (
    <div data-slot="schedule-actions">
      <div className="flex flex-wrap gap-2">
        {FEATURES.mailLater && (
          <button
            ref={changeButton}
            type="button"
            aria-disabled={busy || undefined}
            onClick={() => {
              if (!busy) openChange()
            }}
            className={cn(OUTLINED, busy && 'cursor-default')}
          >
            <Clock className="size-4" aria-hidden="true" />
            Change the time<span className="sr-only">: {subject}</span>
          </button>
        )}
        <button
          ref={stopButton}
          type="button"
          aria-disabled={busy || undefined}
          onClick={() => {
            if (busy) return
            setSaid(null)
            setStopAsking(true)
          }}
          className={cn(OUTLINED, busy && 'cursor-default')}
        >
          <XCircle className="size-4" aria-hidden="true" />
          {stopping ? 'Stopping...' : 'Stop it'}<span className="sr-only">: {subject}</span>
        </button>
      </div>
      <div role="status" className="mt-2 empty:hidden">
        {said && <MarkedLine words={said} />}
      </div>
      {FEATURES.mailLater && (
        <ChangeTime
          asking={changing}
          who="the people picked"
          minDay={minDay}
          posting={posting}
          error={changeError}
          onSave={(day, time) => void saveChange(day, time)}
          onClose={() => setChanging(null)}
          returnTo={() => changeButton.current}
          words={CHANGE_WORDS}
        />
      )}
      <SendQuestion
        asking={stopAsking ? { willGet: 0, subject } : null}
        posting={false}
        onAnswer={(yes) => void stop(yes)}
        returnTo={() => stopButton.current}
        words={{
          title: 'Stop it?',
          description: `“${subject}” will not be sent. This cannot be undone.`,
          no: 'Not now',
          yes: 'Stop it',
        }}
      />
    </div>
  )
}
