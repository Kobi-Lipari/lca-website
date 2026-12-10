// src/areas/workspace/setupSteps.ts
//
// The setup checklist's ten steps, in order, and what each one says about the
// event as the manage answer holds it: Done, To do, 1 note, Off or Last step.
// The current step is the page's choice, so "Now" is not decided here. No
// React and no calls. A step's fields are edited where they are saved today
// (the manage page's tabs); each step names the tab that holds them.
import { formatDate } from '@domain/format'

export type SetupStepId =
  | 'basics' | 'sections' | 'fees' | 'schedule' | 'byes' | 'venue' | 'prizes' | 'side' | 'directors' | 'publish'

export type SetupStatusWord = 'Done' | 'To do' | '1 note' | 'Off' | 'Last step'

/** The event as the checklist reads it. */
export interface SetupSource {
  name: string
  date: string
  endDate: string | null
  location: string
  venue: string | null
  timeControl: string | null
  rounds: number
  roundSchedule: ReadonlyArray<{ round: number; date: string; time: string }>
  sections: ReadonlyArray<{ name: string; entryFee: number; fees?: { regular: number }; prizes?: unknown; prizeFund?: string }>
  entryFee: number
  directors: number
  published: boolean
}

export interface SetupStepState {
  id: SetupStepId
  number: number
  title: string
  status: SetupStatusWord
  /** The step in a sentence, with what it holds now. */
  summary: string
  /** What this step changes on the public page. */
  changes: string
  /** Whether the event cannot be published without it. */
  required: boolean
  /** The manage page's tab that holds the step's fields, or null when none does yet. */
  tab: 'details' | 'registration' | 'rounds' | null
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export function buildSetupSteps(e: SetupSource): SetupStepState[] {
  const named = e.name.trim() !== '' && e.date !== '' && e.location.trim() !== ''
  const sectionsSet = e.sections.length > 0
  const feeOf = (s: SetupSource['sections'][number]) => s.fees?.regular ?? s.entryFee
  const free = sectionsSet && e.sections.every((s) => feeOf(s) === 0)
  const scheduled = e.rounds > 0 && e.roundSchedule.length >= e.rounds
  const prized = e.sections.filter((s) => s.prizes || (s.prizeFund ?? '') !== '').length

  const steps: Omit<SetupStepState, 'number'>[] = [
    {
      id: 'basics', title: 'Basics', required: true, tab: 'details',
      status: named && e.timeControl ? 'Done' : 'To do',
      summary: named
        ? `${e.name}, ${formatDate(e.date, { year: true })}${e.endDate && e.endDate !== e.date ? ` to ${formatDate(e.endDate, { year: true })}` : ''}, ${e.location}${e.timeControl ? `, ${e.timeControl}` : ''}.`
        : 'Name, dates, place and the time control.',
      changes: 'The title, the dates with their weekdays, the place and the time control.',
    },
    {
      id: 'sections', title: 'Sections', required: true, tab: 'details',
      status: sectionsSet ? 'Done' : 'To do',
      summary: sectionsSet ? `${plural(e.sections.length, 'section')}: ${e.sections.map((s) => s.name).join(', ')}.` : 'Pick the sections players enter.',
      changes: 'The sections list and each section’s rules.',
    },
    {
      id: 'fees', title: 'Fees', required: true, tab: 'registration',
      status: !sectionsSet ? 'To do' : free ? '1 note' : 'Done',
      summary: !sectionsSet ? 'Fees follow the sections.'
        : free ? 'Every section is free. There is one price per section, the same for everyone.'
          : `${e.sections.map((s) => `${s.name} $${feeOf(s)}`).join(', ')}. One price per section, the same for everyone.`,
      changes: 'The entry fee shown on each section.',
    },
    {
      id: 'schedule', title: 'Schedule', required: true, tab: 'rounds',
      status: scheduled ? 'Done' : 'To do',
      summary: scheduled ? `${plural(e.rounds, 'round')} with their weekdays and times.` : `${plural(e.roundSchedule.length, 'round')} timed of ${e.rounds}.`,
      changes: 'The round times on the event page.',
    },
    {
      id: 'byes', title: 'Byes & rules', required: false, tab: 'details',
      status: 'Off',
      summary: 'Half-point byes, the last round and the lapsed US Chess membership choice are set with each section’s rules.',
      changes: 'The bye rules players see when they enter.',
    },
    {
      id: 'venue', title: 'Venue & travel', required: false, tab: 'details',
      status: e.venue ? 'Done' : 'Off',
      summary: e.venue ? `${e.venue}.` : 'Add the venue, parking and where to eat.',
      changes: 'The venue and travel notes.',
    },
    {
      id: 'prizes', title: 'Prizes', required: false, tab: 'details',
      status: prized > 0 ? 'Done' : 'Off',
      summary: prized > 0 ? `Prizes set for ${plural(prized, 'section')}.` : 'No prizes yet.',
      changes: 'The prizes listed under each section.',
    },
    {
      id: 'side', title: 'Side events', required: false, tab: null,
      status: 'Off',
      summary: 'Side events are not available yet.',
      changes: 'Nothing yet.',
    },
    {
      id: 'directors', title: 'Directors', required: false, tab: null,
      status: e.directors > 0 ? 'Done' : 'To do',
      summary: e.directors > 0 ? `${plural(e.directors, 'director')} named.` : 'Name the Chief TD.',
      changes: 'Who can run the event day.',
    },
    {
      id: 'publish', title: 'Publish', required: false, tab: 'registration',
      status: 'Last step',
      summary: e.published ? 'The event is listed.' : 'Make the event visible and open registration.',
      changes: 'Whether the event is listed and open for entries.',
    },
  ]
  return steps.map((s, i) => ({ ...s, number: i + 1 }))
}

/** The required steps still to do, by title. Publish waits for them. */
export function publishBlockers(steps: readonly SetupStepState[]): string[] {
  return steps.filter((s) => s.required && s.status === 'To do').map((s) => s.title)
}
