// src/areas/workspace/checkInList.ts
//
// The rules of the check-in list on an event's Registration tab (the
// checkInList switch): who is on the list, what a search and the filters
// leave on it, the order of its rows and the counts over it. No React and no
// calls, so each rule is tested on its own (test/unit/check-in-list.test.ts).
//
// The list holds the players still in the event: a withdrawn entry and an
// entry on the waitlist are never on it, so neither can be checked in from
// it. The server has the last word either way (PATCH /api/registrations/:id
// refuses to check in a withdrawn entry).
import type { ApiManageRosterPlayer } from '@/lib/api'
import { activePlayers, searchRoster } from './consoleState'

/** Which players the list shows: everyone, those not here yet, or those already here. */
export type CheckInShow = 'all' | 'notHere' | 'here'

/** Every section, in the section filter. */
export const EVERY_SECTION = ''

export interface CheckInQuery {
  /** A name, part of one, or a US Chess ID. */
  search: string
  show: CheckInShow
  /** A section's name, or EVERY_SECTION. */
  section: string
}

export const CHECK_IN_START: CheckInQuery = { search: '', show: 'all', section: EVERY_SECTION }

const inSection = (section: string) => (p: ApiManageRosterPlayer) => section === EVERY_SECTION || p.section === section

/** The players of one section (or of every section) who can be checked in. */
export function checkInPlayers(roster: readonly ApiManageRosterPlayer[], section: string = EVERY_SECTION): ApiManageRosterPlayer[] {
  return activePlayers(roster).filter(inSection(section))
}

export interface CheckInTally {
  all: number
  here: number
  notHere: number
}

/** How many players are on the list, here and not here yet, in one section or in all of them. */
export function checkInTally(roster: readonly ApiManageRosterPlayer[], section: string = EVERY_SECTION): CheckInTally {
  const players = checkInPlayers(roster, section)
  const here = players.filter((p) => p.checked_in_at).length
  return { all: players.length, here, notHere: players.length - here }
}

/**
 * The rows the list draws: the section's players that the search finds and the filter keeps, by name from A to Z, and
 * two of the same name by their entry's id, so a row never changes place between two readings of the roster.
 */
export function checkInRows(roster: readonly ApiManageRosterPlayer[], query: CheckInQuery): ApiManageRosterPlayer[] {
  return searchRoster(checkInPlayers(roster, query.section), query.search)
    .filter((p) => query.show === 'all' || (query.show === 'here') === Boolean(p.checked_in_at))
    .sort((a, b) => a.full_name.localeCompare(b.full_name, 'en', { sensitivity: 'base' }) || a.registration_id.localeCompare(b.registration_id))
}

/**
 * The line under a player's name: section, rating and any byes asked for. The end of the US Chess ID is added only
 * when another player on the list has the same name, so the two can be told apart; a phone has no room for it on every row.
 */
export function checkInDetail(player: ApiManageRosterPlayer, roster: readonly ApiManageRosterPlayer[] = []): string {
  const parts = [player.section, player.uscf_rating != null ? String(player.uscf_rating) : 'Unrated']
  const same = (other: ApiManageRosterPlayer) =>
    other.registration_id !== player.registration_id && other.full_name.trim().toLowerCase() === player.full_name.trim().toLowerCase()
  if (checkInPlayers(roster).some(same)) parts.push(player.uscf_id ? `ID ending ${player.uscf_id.slice(-4)}` : 'No US Chess ID')
  const byes = player.bye_rounds ?? []
  if (byes.length > 0) parts.push(`Bye round ${byes.join(', ')}`)
  return parts.join(' · ')
}

/** Whether the player still owes the entry fee, which the director collects at the door. */
export const owesFee = (player: ApiManageRosterPlayer) => player.payment_status === 'pending'

/** What the list says when it has no row to draw. */
export function checkInEmptyWords(roster: readonly ApiManageRosterPlayer[], query: CheckInQuery): string {
  const tally = checkInTally(roster, query.section)
  if (tally.all === 0) return query.section === EVERY_SECTION ? 'No players registered yet.' : `No players in ${query.section} yet.`
  if (query.search.trim()) return 'No player matches that search.'
  if (query.show === 'notHere') return 'Everyone is checked in.'
  if (query.show === 'here') return 'Nobody is checked in yet.'
  return 'No players in this view.'
}
