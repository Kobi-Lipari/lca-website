// domain/events/sideCards.ts
//
// Which cards the homepage's side panel shows, and in what order (build spec
// 5.4). Pure: the width of the page, the moment and what each optional card
// has to show go in, the keys of the cards come out.
//
//   1. This weekend is always first.
//   2. Entries close soon is next, only while an LCA event with online entry
//      closes within 7 days.
//   3. One rotating card is third. The pool is the next scholastic event and
//      the newest state champion (the newsletter and the latest results join
//      it once they exist). Only a card with something to show is in the
//      pool. The card is chosen by the day of the year, in Central time,
//      modulo the pool's size, so it changes at midnight in Louisiana and
//      stays the same all day.
//   4. Then Add the calendar, then Running an event?
//   5. The count follows the width: 4 from 1400 pixels, 3 from 1100 to 1399,
//      2 on a tablet (601 to 1099) and 1 on a phone (up to 600). Cards drop
//      from the end of the order.
import { zonedParts } from '@domain/format/date'

export type SideCardKey = 'weekend' | 'closing' | 'scholastic' | 'champion' | 'subscribe' | 'organizers'

/** The cards that can take the rotating place, in the order the pool keeps them. */
export const ROTATING_POOL: readonly SideCardKey[] = ['scholastic', 'champion']

/** What the optional cards have to show today. A missing key means nothing to show. */
export interface SideAvailable {
  closing?: boolean
  scholastic?: boolean
  champion?: boolean
}

/** The widest pages: four cards from here. */
export const WIDTH_FOUR_CARDS = 1400
/** Three cards from here, and the side panel is its own column. */
export const WIDTH_THREE_CARDS = 1100
/** Two cards from here (a tablet); a phone is up to 600. */
export const WIDTH_TWO_CARDS = 601

/** How many cards the page's width shows. */
export function sideCardCount(width: number): 1 | 2 | 3 | 4 {
  if (width >= WIDTH_FOUR_CARDS) return 4
  if (width >= WIDTH_THREE_CARDS) return 3
  if (width >= WIDTH_TWO_CARDS) return 2
  return 1
}

const DAY_MS = 86_400_000

/**
 * The day of the year, 1 to 366, of an instant's Central calendar day. The
 * count is made from the Central year, month and day alone, so it turns over
 * at midnight in Louisiana, daylight saving included, whatever zone the
 * visitor's device is in.
 */
export function centralDayOfYear(date: Date): number {
  const p = zonedParts(date)
  if (!p) return 1
  return Math.round((Date.UTC(p.year, p.month - 1, p.day) - Date.UTC(p.year, 0, 1)) / DAY_MS) + 1
}

/** The card that takes the rotating place that day, or null when none has anything to show. */
export function rotatingCard(date: Date, available: SideAvailable): SideCardKey | null {
  const pool = ROTATING_POOL.filter((key) => available[key as keyof SideAvailable] === true)
  if (pool.length === 0) return null
  return pool[centralDayOfYear(date) % pool.length]
}

/** The cards to show, in order: the full order cut to the width's count. */
export function pickSideCards(width: number, date: Date, available: SideAvailable): SideCardKey[] {
  const order: SideCardKey[] = ['weekend']
  if (available.closing === true) order.push('closing')
  const rotating = rotatingCard(date, available)
  if (rotating) order.push(rotating)
  order.push('subscribe', 'organizers')
  return order.slice(0, sideCardCount(width))
}
