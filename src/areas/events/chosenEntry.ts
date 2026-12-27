// src/areas/events/chosenEntry.ts
//
// What a visitor chose on an event before signing in: the section, the bye
// rounds and the grade boxes. It rides along in the event's address, so it is
// still there after Log in, a new account or "Finish your profile", and is
// ticked again on the way back.
import type { ApiTournamentDetail } from '@/lib/api'
import { gradeBoxes, NO_TICKS, type GradeTicks } from './gradeConfirm'

export interface ChosenEntry {
  /** '' when none was chosen. */
  section: string
  byes: number[]
  ticks: GradeTicks
}

/** The query to add to the event's address, with its "?", or '' when nothing was chosen. */
export function chosenQuery({ section, byes, ticks }: ChosenEntry): string {
  const chosen = new URLSearchParams()
  if (section) chosen.set('section', section)
  if (byes.length > 0) chosen.set('byes', byes.join(','))
  const grade = [...(ticks.section ? ['section'] : []), ...ticks.prizes]
  if (grade.length > 0) chosen.set('grade', grade.join(','))
  return chosen.size > 0 ? `?${chosen}` : ''
}

/** What the address brings back, held to what this event allows. */
export function chosenFrom(query: string, tournament: Pick<ApiTournamentDetail, 'sections' | 'rounds'>): ChosenEntry {
  const asked = new URLSearchParams(query)
  const found = tournament.sections.find((s) => s.name === asked.get('section'))
  const byes = [...new Set((asked.get('byes') ?? '').split(',').map(Number))]
    .filter((r) => Number.isInteger(r) && r >= 1 && r <= tournament.rounds)
    .sort((a, b) => a - b)
    .slice(0, Math.max(tournament.rounds - 1, 0))
  const grade = (asked.get('grade') ?? '').split(',')
  const boxes = gradeBoxes(found)
  const ticks = {
    section: grade.includes('section') && boxes.some((b) => b.required),
    prizes: boxes.filter((b) => !b.required && grade.includes(b.key)).map((b) => b.key),
  }
  return { section: found?.name ?? '', byes, ticks: ticks.section || ticks.prizes.length ? ticks : NO_TICKS }
}
