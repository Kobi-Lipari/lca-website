// src/areas/admin/newsletter/EventStep.tsx
//
// The first part of a tournament announcement's Start (WS16 part 3, change
// E): the event it is for, then, for a partner listing, the club it is for.
// It is drawn at the top of the chooser for the tournament kind, and read
// each time the chooser opens, never as the page opens.
//
// - The events are the server's list (GET .../issue/start?kind=tournament,
//   change D), soonest first, as one radio group with a legend: each with
//   its name, its dates with a weekday (eventDates), its city and its club.
//   One the server marks not available is drawn with its note, its choice
//   aria-disabled and still named, and cannot be chosen. While they are
//   read, the group says so; none says so in words; a read that fails says
//   so, with Try again. Names and notes are drawn as text.
// - A partner listing has no club of its own, so choosing one asks for the
//   club: a plain select of the clubs, "Choose a club" first and chosen, a
//   refusal of the Start tied to it by aria-describedby. A tournament with a
//   club, and one of LCA's own events, take no club here: the server checks
//   the club against the event.

import { useEffect, useId, useState, type ReactNode } from 'react'
import { eventDates } from '@domain/mail/tournamentLayout'
import { getAnnouncementEvents, getClubs, type ApiAnnouncementEvent, type ApiClubListItem } from '@/lib/api'
import { cn } from '@/lib/utils'

/** What the event step holds: the event chosen, and for a partner listing the club chosen ('' for none yet). */
export interface EventChoice {
  event: ApiAnnouncementEvent | null
  clubId: string
}

export const NO_EVENT_CHOSEN: EventChoice = { event: null, clubId: '' }

/** Whether the choice names everything a Start needs: an event, and a club for a partner listing. */
export function eventChosen(choice: EventChoice): boolean {
  return choice.event !== null && (choice.event.kind !== 'listing' || choice.clubId !== '')
}

/** The line under the starters while a Start cannot be made yet, or '' once it can. */
export function chooseFirstWords(choice: EventChoice): string {
  if (choice.event === null) return 'Choose an event first.'
  return choice.event.kind === 'listing' && choice.clubId === '' ? 'Choose a club first.' : ''
}

/** An event's dates, city and club in one line: "Sat, Jan 9 to Sun, Jan 10, 2027 · Sample City · Example Chess Club". */
export function eventLine(event: Pick<ApiAnnouncementEvent, 'startDate' | 'endDate' | 'city' | 'clubName' | 'kind'>): string {
  const whose = event.clubName ?? (event.kind === 'listing' ? 'Partner listing' : "LCA's own event")
  return [eventDates(event.startDate, event.endDate), event.city, whose].filter((part): part is string => part !== null && part !== '').join(' · ')
}

type Events = { state: 'reading' } | { state: 'failed' } | { state: 'ready'; events: ApiAnnouncementEvent[] }
type Clubs = { state: 'reading' } | { state: 'failed' } | { state: 'ready'; clubs: ApiClubListItem[] }

const GROUP_HEAD = 'mb-2 text-[12.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground'
const QUIET_LINK =
  'inline-flex min-h-11 items-center rounded-md px-2 text-[15px] font-semibold text-ink underline underline-offset-3 outline-none hover:no-underline focus-visible:ring-3 focus-visible:ring-focus'

export interface EventStepProps {
  choice: EventChoice
  onChange: (choice: EventChoice) => void
  /** The id of the chooser's line that says why a Start was refused, tied to the club's select. */
  refusalId?: string
  /** A link back to the newsletter, kept when there is no event to choose. */
  emptyLink?: ReactNode
  /** While a letter is being started, nothing in it can be changed. */
  busy: boolean
}

export function EventStep({ choice, onChange, refusalId, emptyLink, busy }: EventStepProps) {
  const [events, setEvents] = useState<Events>({ state: 'reading' })
  const [attempt, setAttempt] = useState(0)
  const [clubs, setClubs] = useState<Clubs>({ state: 'reading' })
  const [clubAttempt, setClubAttempt] = useState(0)
  const ids = useId()
  const listing = choice.event?.kind === 'listing'

  useEffect(() => {
    let gone = false
    getAnnouncementEvents().then(
      ({ events: rows }) => {
        if (!gone) setEvents({ state: 'ready', events: rows })
      },
      () => {
        if (!gone) setEvents({ state: 'failed' })
      },
    )
    return () => {
      gone = true
    }
  }, [attempt])

  // The clubs are read once a partner listing is chosen, and again after Try again.
  useEffect(() => {
    if (!listing) return
    let gone = false
    getClubs().then(
      (rows) => {
        if (!gone) setClubs({ state: 'ready', clubs: [...rows].sort((a, b) => a.name.localeCompare(b.name)) })
      },
      () => {
        if (!gone) setClubs({ state: 'failed' })
      },
    )
    return () => {
      gone = true
    }
  }, [listing, clubAttempt])

  const reading = events.state === 'reading' ? 'Reading the events...' : events.state === 'ready' && events.events.length === 0 ? 'No events to announce right now.' : ''
  return (
    <div className="grid gap-2" data-slot="event-step">
      <fieldset className="min-w-0">
        <legend className={GROUP_HEAD}>Event</legend>
        <p role="status" className="text-[15px] text-ink">
          {reading}
        </p>
        {events.state === 'ready' && events.events.length === 0 && emptyLink}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p role="alert" className="text-[15px] text-ink">
            {events.state === 'failed' ? 'The events could not be read.' : ''}
          </p>
          {events.state === 'failed' && (
            <button
              type="button"
              onClick={() => {
                setEvents({ state: 'reading' })
                setAttempt((at) => at + 1)
              }}
              className={QUIET_LINK}
            >
              Try again
            </button>
          )}
        </div>
        {events.state === 'ready' && events.events.length > 0 && (
          <ul className="grid gap-1.5">
            {events.events.map((event) => {
              const id = `${ids}-event-${event.kind}-${event.id}`
              const unavailable = !event.available
              const chosen = choice.event?.kind === event.kind && choice.event.id === event.id
              return (
                <li key={`${event.kind}-${event.id}`}>
                  <label
                    htmlFor={id}
                    className={cn(
                      'flex min-h-11 items-start gap-3 rounded-[10px] border bg-background px-3 py-2',
                      chosen ? 'border-2 border-ink' : 'border-border',
                      unavailable ? 'cursor-default' : 'cursor-pointer',
                    )}
                  >
                    <input
                      id={id}
                      type="radio"
                      name={`${ids}-event`}
                      checked={chosen}
                      aria-disabled={unavailable || busy || undefined}
                      aria-describedby={unavailable && event.note ? `${id}-note` : undefined}
                      onChange={() => {
                        if (unavailable || busy) return
                        onChange({ event, clubId: '' })
                      }}
                      onClick={(press) => {
                        // A choice that cannot be made stays unchosen, though it keeps the focus and its name.
                        if (unavailable || busy) press.preventDefault()
                      }}
                      className="mt-1 size-5 flex-none accent-brand-navy outline-none focus-visible:ring-3 focus-visible:ring-focus"
                    />
                    <span className="min-w-0 flex-1">
                      <span className={cn('block text-[15px] font-semibold leading-[1.3] [overflow-wrap:anywhere]', unavailable ? 'text-muted-foreground' : 'text-ink')}>{event.name}</span>
                      <span className="block text-[13px] leading-[1.35] text-muted-foreground [overflow-wrap:anywhere]">{eventLine(event)}</span>
                      {unavailable && event.note && (
                        <span id={`${id}-note`} className="mt-0.5 block text-[13px] font-semibold leading-[1.35] text-ink [overflow-wrap:anywhere]">
                          {event.note}
                        </span>
                      )}
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
        )}
      </fieldset>
      {listing && (
        <div className="grid gap-1.5" data-slot="club-step">
          <label htmlFor={`${ids}-club`} className="text-[15px] font-semibold text-ink">
            Club
          </label>
          <select
            id={`${ids}-club`}
            required
            value={choice.clubId}
            aria-describedby={refusalId}
            aria-disabled={busy || undefined}
            onChange={(change) => {
              if (!busy) onChange({ ...choice, clubId: change.target.value })
            }}
            className="min-h-11 w-full rounded-lg border border-ink bg-background px-3 text-[15px] text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus"
          >
            <option value="">Choose a club</option>
            {clubs.state === 'ready' &&
              clubs.clubs.map((club) => (
                <option key={club.id} value={club.id}>
                  {club.name}
                </option>
              ))}
          </select>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p role="alert" className="text-[15px] text-ink">
              {clubs.state === 'failed' ? 'The clubs could not be read.' : ''}
            </p>
            {clubs.state === 'failed' && (
              <button
                type="button"
                onClick={() => {
                  setClubs({ state: 'reading' })
                  setClubAttempt((at) => at + 1)
                }}
                className={QUIET_LINK}
              >
                Try again
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
