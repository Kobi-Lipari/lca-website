// src/areas/workspace/consoleState.ts
//
// What the TD console works out from the event as the manage answer gives it:
// each stage's state in words, the one next step, the check-in counts, the
// check-in search and the checks that come before the rating report's files.
// No React and no calls, so each rule is tested on its own.
import type { ApiManageRosterPlayer, ApiRatingReport, ApiTournamentGame } from '@/lib/api'
import { formatDate } from '@domain/format'

export type StageId = 'checkin' | `round-${number}` | 'tv' | 'closeout'

export interface Stage {
  id: StageId
  label: string
  /** The stage's state in words: "Done", "8 of 13 confirmed", "Not paired yet". */
  state: string
}

export interface ConsoleEvent {
  rounds: number
  sections: readonly string[]
  roster: readonly ApiManageRosterPlayer[]
  games: readonly ApiTournamentGame[]
  status: string
}

const isBye = (g: ApiTournamentGame) => g.black_member_id === null || g.white_member_id === null

/** A board whose result is in. A bye needs no result. */
export const isEntered = (g: ApiTournamentGame) => g.result !== 'pending' || isBye(g)

/** The players still in the event: not withdrawn and not on the waitlist. */
export const activePlayers = (roster: readonly ApiManageRosterPlayer[]) =>
  roster.filter((p) => !p.withdrawn_at && !p.waitlisted_at)

export interface RoundCount {
  round: number
  boards: number
  entered: number
  /** Boards still waiting for a result. */
  left: number
}

export function roundCount(games: readonly ApiTournamentGame[], round: number): RoundCount {
  const boards = games.filter((g) => g.round === round && !isBye(g))
  const entered = boards.filter(isEntered).length
  return { round, boards: boards.length, entered, left: boards.length - entered }
}

/** The highest round with any board, 0 before the first pairing. */
/** The question before an event is finished: it names the sections with players that have rounds still unpaired. */
export function finishQuestion(
  sections: readonly string[], roster: readonly ApiManageRosterPlayer[], games: readonly ApiTournamentGame[], rounds: number,
): string {
  const short = sections
    .filter((name) => activePlayers(roster).some((p) => p.section === name))
    .map((name) => ({ name, paired: lastPairedRound(games.filter((g) => g.section === name)) }))
    .filter((s) => s.paired < rounds)
  return short.length > 0
    ? `Not every round has been played: ${short.map((s) => `${s.name} has ${s.paired} of ${rounds} rounds paired`).join(', ')}. Finish this event anyway? The public page will show these as final standings.`
    : 'Finish this event? The public page will show final standings.'
}

export function lastPairedRound(games: readonly ApiTournamentGame[]): number {
  return games.reduce((n, g) => Math.max(n, g.round), 0)
}

export type NextStepKey = 'checkin' | 'results' | 'pair' | 'closeout' | 'done'

export interface NextStep {
  key: NextStepKey
  /** The big button's words. */
  action: string
  /** How many are left, in words, when the step counts something. */
  detail: string | null
  /** The round the step is about. */
  round: number | null
}

/**
 * The one step to take next. Results of the last paired round come first;
 * pairing the next round waits for them (the same rule the pairing endpoint
 * holds); the close-out follows the last round.
 */
export function nextStep(event: ConsoleEvent): NextStep {
  const paired = lastPairedRound(event.games)
  if (event.status === 'completed') return { key: 'done', action: 'The event is marked completed', detail: null, round: null }
  if (paired === 0) {
    const active = activePlayers(event.roster)
    const here = active.filter((p) => p.checked_in_at).length
    return {
      key: 'checkin',
      action: 'Pair round 1',
      detail: `${here} of ${active.length} here`,
      round: 1,
    }
  }
  const counts = roundCount(event.games, paired)
  if (counts.left > 0) {
    return {
      key: 'results',
      action: `Confirm round ${paired} results`,
      detail: `${counts.left} left`,
      round: paired,
    }
  }
  if (paired < event.rounds) {
    return { key: 'pair', action: `Pair round ${paired + 1}`, detail: `Round ${paired} is complete`, round: paired + 1 }
  }
  return { key: 'closeout', action: 'Close out the event', detail: 'Every round is complete', round: null }
}

/** The stage rail: Check-in, each round, Hall TV, Close-out, each with its state in words. */
export function stages(event: ConsoleEvent): Stage[] {
  const paired = lastPairedRound(event.games)
  const active = activePlayers(event.roster)
  const here = active.filter((p) => p.checked_in_at).length
  const out: Stage[] = [{
    id: 'checkin',
    label: 'Check-in',
    state: paired > 0 ? 'Closed' : `${here} of ${active.length} here`,
  }]
  for (let round = 1; round <= Math.max(event.rounds, paired); round++) {
    const c = roundCount(event.games, round)
    out.push({
      id: `round-${round}`,
      label: `Round ${round}`,
      state: c.boards === 0 && round > paired
        ? 'Not paired yet'
        : c.left === 0 ? 'Done' : `${c.entered} of ${c.boards} confirmed`,
    })
  }
  out.push({ id: 'tv', label: 'Hall TV', state: 'Settings' })
  out.push({ id: 'closeout', label: 'Close-out', state: event.status === 'completed' ? 'Completed' : 'Rating report' })
  return out
}

/** The stage to open first: the round in progress, the next to pair, or the close-out. */
export function startingStage(event: ConsoleEvent): StageId {
  const next = nextStep(event)
  if (next.key === 'checkin') return 'checkin'
  if (next.key === 'results') return `round-${next.round ?? 1}`
  if (next.key === 'pair') return `round-${lastPairedRound(event.games)}`
  return 'closeout'
}

export interface CheckInCounts {
  here: number
  byes: number
  notHere: number
  withdrew: number
}

/** Counts in words' order: Here · Byes · Not here yet · Withdrew. A player asking for a bye in round 1 is counted under Byes. */
export function checkInCounts(roster: readonly ApiManageRosterPlayer[]): CheckInCounts {
  const withdrew = roster.filter((p) => p.withdrawn_at && !p.waitlisted_at).length
  const active = activePlayers(roster)
  return {
    here: active.filter((p) => p.checked_in_at).length,
    byes: active.filter((p) => !p.checked_in_at && p.bye_rounds.includes(1)).length,
    notHere: active.filter((p) => !p.checked_in_at && !p.bye_rounds.includes(1)).length,
    withdrew,
  }
}

const norm = (text: string) => text.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim()

/**
 * The check-in search: by name or by US Chess ID. A parent's name is not in
 * the roster the manage answer gives, so it is not searched until the server
 * answers it (GET /api/admin/tournaments/:id/checkin-search, still to come).
 */
export function searchRoster(roster: readonly ApiManageRosterPlayer[], query: string): ApiManageRosterPlayer[] {
  const q = norm(query)
  if (!q) return [...roster]
  const words = q.split(' ')
  return roster.filter((p) => {
    const name = norm(p.full_name)
    const id = (p.uscf_id ?? '').toLowerCase()
    return words.every((w) => name.includes(w)) || (id !== '' && id.includes(q.replace(/\s/g, '')))
  })
}

/**
 * What a scanned or typed card code names: a registration id, or a US Chess
 * ID. Returns the one matching row, or null when none or more than one does
 * (two sections for the same ID), so a code never checks in the wrong person.
 */
export function findByCode(roster: readonly ApiManageRosterPlayer[], code: string): ApiManageRosterPlayer | null {
  const text = code.trim()
  if (!text) return null
  const byRegistration = roster.filter((p) => p.registration_id === text)
  if (byRegistration.length === 1) return byRegistration[0]
  const digits = text.replace(/\D/g, '')
  if (digits.length < 7) return null
  const byId = roster.filter((p) => !p.withdrawn_at && p.uscf_id === digits)
  return byId.length === 1 ? byId[0] : null
}

export interface RatingCheck {
  key: string
  label: string
  passed: boolean
  /** What to fix, in words; empty when the check passed. */
  fix: string
}

/**
 * The checks before the rating report's files are built, from what the site
 * holds now. Each says Passed or what to fix. The report's own validation
 * errors follow as one check of their own.
 */
export function ratingChecks(event: ConsoleEvent, report: ApiRatingReport | null, eventDate: string): RatingCheck[] {
  const checks: RatingCheck[] = []
  const pending = event.games.filter((g) => !isEntered(g)).length
  checks.push({
    key: 'results',
    label: 'Every result is entered',
    passed: event.games.length > 0 && pending === 0,
    fix: event.games.length === 0 ? 'No round has been paired.' : `${pending} result${pending === 1 ? ' is' : 's are'} still to enter.`,
  })
  const active = activePlayers(event.roster).filter((p) => !p.member_id.startsWith('guest-'))
  const noId = active.filter((p) => !p.uscf_id)
  checks.push({
    key: 'ids',
    label: 'US Chess IDs are on file',
    passed: noId.length === 0,
    fix: `No US Chess ID for ${noId.map((p) => p.full_name).slice(0, 3).join(', ')}${noId.length > 3 ? ` and ${noId.length - 3} more` : ''}.`,
  })
  const lapsed = active.filter((p) => p.uscf_expiration && p.uscf_expiration < eventDate)
  checks.push({
    key: 'memberships',
    label: 'US Chess memberships are current',
    passed: lapsed.length === 0,
    fix: `${lapsed.map((p) => p.full_name).slice(0, 3).join(', ')}${lapsed.length > 3 ? ` and ${lapsed.length - 3} more` : ''} lapsed before ${formatDate(eventDate, { year: true })}.`,
  })
  if (report) {
    const s = report.upload?.suggested
    const missing = [
      !s?.chiefTdId && "the Chief TD's US Chess ID", !s?.city && 'the city', !s?.state && 'the state', !s?.zip && 'the ZIP code',
    ].filter(Boolean) as string[]
    checks.push({
      key: 'details',
      label: "The Chief TD's US Chess ID, city, state and ZIP are filled in",
      passed: missing.length === 0,
      fix: `Fill in ${missing.join(', ')}.`,
    })
    checks.push({
      key: 'report',
      label: 'The report has nothing to fix',
      passed: report.validationErrors.length === 0,
      fix: report.validationErrors.slice(0, 3).join(' '),
    })
  }
  return checks
}
