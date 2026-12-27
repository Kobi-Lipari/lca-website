// src/areas/events/registerWords.ts
//
// The words the event page's register card and its phone bar share (switch
// eventRegister): the price in one line, how full the event is, and the tag
// for the stage the event is in. Plain functions, so the card and the bar
// always say the same thing. The amounts come in already priced as checkout
// prices them; nothing here works out a fee.
import type { BadgeStatus } from '@/components/StatusBadge'
import type { EventStage } from '@domain/events/eventPage'

const dollars = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`

/** "$30", "From $25", "Free", or "Free to $30" where some sections cost nothing; null with no amounts. */
export function fromPrice(amounts: readonly number[]): string | null {
  if (amounts.length === 0) return null
  const low = Math.min(...amounts)
  const high = Math.max(...amounts)
  if (high <= 0) return 'Free'
  if (low <= 0) return `Free to ${dollars(high)}`
  return low === high ? dollars(low) : `From ${dollars(low)}`
}

/** "38 of 60 spots filled", or "12 registered" for an event with no limit. */
export function spotsWords(entered: number, limit: number | null): string {
  if (limit) return `${entered} of ${limit} spots filled`
  return entered === 0 ? 'No players registered yet' : `${entered} registered`
}

/** The status tag at the head of the register card. */
export function registerTag(stage: EventStage, full: boolean): { status: BadgeStatus; words: string } {
  switch (stage) {
    case 'before':
      return { status: 'soon', words: 'Opens soon' }
    case 'open':
      return full ? { status: 'waitlist', words: 'Full, waitlist open' } : { status: 'open', words: 'Registration open' }
    case 'closed':
      return { status: 'closed', words: 'Registration closed' }
    case 'live':
      return { status: 'live', words: 'In progress' }
    case 'finished':
      return { status: 'closed', words: 'Finished' }
  }
}
