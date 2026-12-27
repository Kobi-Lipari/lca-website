// src/areas/eventday/eventDayModel.ts
//
// What the event-day card draws, worked out from one item of GET
// /api/me/event-mode (WS13, behind eventDayCard). The phase words come from
// the shared module (domain/events/eventModeCopy.ts), so the card, the strip
// and the event page never disagree; this file only lays out the player rows
// and picks the two links the site has an address for. Round, board, colour
// and result appear only once the endpoint sends them (WS07 fills them), and
// a row without them reads as the entry alone, so nothing is invented.
import type { EventModeItem, EventModePlayer } from '@domain/contracts/eventMode'
import { eventModeWords, type EventModeFacts } from '@domain/events/eventModeCopy'

export interface PlayerRow {
  readonly memberId: string
  /** The first name, then the section: "Maya · Open". */
  readonly who: string
  /** What the row says about the player now, in words, most important first. */
  readonly facts: readonly string[]
}

export interface DayCard {
  readonly key: string
  readonly name: string
  readonly live: boolean
  /** The strip's line: "Round 2 posted · Saturday, Oct 24 · …", from the shared words. */
  readonly line: string
  readonly rows: readonly PlayerRow[]
  readonly links: ReadonlyArray<{ readonly label: string; readonly to: string }>
}

const COLOR: Record<NonNullable<EventModePlayer['color']>, string> = { white: 'White', black: 'Black' }
const RESULT: Record<NonNullable<EventModePlayer['result']>, string> = { won: 'Won', lost: 'Lost', draw: 'Draw' }

/** One player's facts for the day, as words. */
export function playerFacts(p: EventModePlayer, withName: boolean): PlayerRow {
  const facts: string[] = []
  if (p.waitlistPosition) facts.push(`On the waitlist, number ${p.waitlistPosition}`)
  else if (!p.paid) facts.push('Not paid yet')
  if (p.checkedInAt) facts.push('Checked in')
  if (p.bye) facts.push(`Bye in round ${p.bye.round} (${p.bye.points} point)`)
  if (p.board !== undefined) {
    const seat = [`Board ${p.board}`, p.color ? COLOR[p.color] : null].filter(Boolean).join(', ')
    facts.push(seat)
  }
  if (p.opponent) facts.push(`vs ${p.opponent}${p.opponentRating !== undefined ? ` (${p.opponentRating})` : ''}`)
  if (p.result) facts.push(RESULT[p.result])
  if (p.score) facts.push(`Score ${p.score}`)
  const section = p.section ? ` · ${p.section}` : ''
  return { memberId: p.memberId, who: withName ? `${p.firstName}${section}` : p.section || 'Your entry', facts }
}

export function dayCard(item: EventModeItem): DayCard {
  const { playersSee: _echo, key, ...facts } = item
  void _echo
  const words = eventModeWords(facts as EventModeFacts)
  const staff = item.viewer === 'td' || item.viewer === 'admin'
  const links = [{ label: 'Event details', to: item.href }]
  if (item.phase !== 'week' && item.phase !== 'dayBefore') links.push({ label: 'Pairings', to: `/tournaments/${encodeURIComponent(item.tournamentId)}/pairings` })
  return {
    key,
    name: item.name,
    live: words.tint === 'live',
    // The card's heading is the event's name, so its line leaves the name out.
    line: words.parts.filter((part) => part !== item.name).join(' · '),
    rows: staff ? [] : item.players.map((p) => playerFacts(p, item.viewer === 'guardian')),
    links,
  }
}
