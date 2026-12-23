// src/areas/admin/siteHealthSummary.ts
//
// The words of the Site health page (controlRoom) that are worked out from its data: the one line at the top, and the
// short lines of the Summary tab. Each summary line names the tab and the place on it where the whole story is, so
// the page can open that tab and bring the place into view. Pure: no reads, no clock of its own.
import type { ControlRoomResponse } from '@domain/contracts'

export type HealthTab = 'summary' | 'health' | 'controls' | 'wellness'

/** One line of the Summary tab. */
export interface SummaryLine {
  /** Unique on the page. */
  key: string
  title: string
  note: string
  /** When the trouble began, as the database stores a time; null where the line has none. */
  since: string | null
  tone: 'bad' | 'warn' | 'plain'
  tab: Exclude<HealthTab, 'summary'>
  /** The id of the element on that tab the line is about. */
  target: string
}

const TAB_WORDS: Record<Exclude<HealthTab, 'summary'>, string> = { health: 'Health', controls: 'Controls', wellness: 'Wellness' }

/** "See in Health". */
export const seeIn = (tab: Exclude<HealthTab, 'summary'>): string => `See in ${TAB_WORDS[tab]}`

/** The id a check's row carries on the Health tab. */
export const checkTarget = (id: string): string => `health-${id.replace(/_/g, '-')}`

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`

/** The one line at the top: "All is well." or "2 things need a look." */
export function overallWords(health: ControlRoomResponse['health']): { tone: 'ok' | 'warn' | 'bad'; head: string; rest: string } {
  if (health.needLook === 0) return { tone: 'ok', head: 'All is well.', rest: 'Every check that could be made passed.' }
  return { tone: health.overall, head: `${health.needLook === 1 ? '1 thing needs' : `${health.needLook} things need`} a look.`, rest: 'Everything else is working.' }
}

/** The checks that need a look, the failing ones first. */
export function needsYouLines(health: ControlRoomResponse['health']): SummaryLine[] {
  return health.checks
    .filter((c) => c.state === 'bad' || c.state === 'warn')
    .sort((a, b) => Number(b.state === 'bad') - Number(a.state === 'bad'))
    .map((c) => ({ key: `check:${c.id}`, title: c.label, note: c.summary, since: c.since, tone: c.state === 'bad' ? 'bad' : 'warn', tab: 'health', target: checkTarget(c.id) }))
}

/** The id a pause's row carries on the Controls tab. */
export const pauseTarget = (name: string): string => `control-${name}`

/** The pauses that are on. */
export function pausedLines(controls: ControlRoomResponse['controls']): SummaryLine[] {
  return controls.pauses
    .filter((p) => p.paused)
    .map((p) => ({ key: `pause:${p.name}`, title: p.label.replace(/^Pause /, '').replace(/^./, (c) => c.toUpperCase()), note: p.help, since: p.changedAt, tone: 'warn', tab: 'controls', target: pauseTarget(p.name) }))
}

/** The changes set to happen later, soonest first. */
export function comingUpLines(controls: ControlRoomResponse['controls']): SummaryLine[] {
  return controls.scheduled.map((c) => ({ key: `schedule:${c.name}`, title: `${c.label}: ${c.to}`, note: `${c.when}, Central time`, since: null, tone: 'plain', tab: 'controls', target: `control-schedule-${c.name}` }))
}

/** The wellness numbers worth a look: only those that are not zero. */
export function worthALookLines(wellness: ControlRoomResponse['wellness']): SummaryLine[] {
  const out: SummaryLine[] = []
  const line = (key: string, title: string, note: string, since: string | null = null): void => {
    out.push({ key: `well:${key}`, title, note, since, tone: 'plain', tab: 'wellness', target: `wellness-${key === 'payments-failed' ? 'payments' : key}` })
  }
  const { stuckPayments, failedPayments, messages, memberships, stale } = wellness
  if (stuckPayments.count > 0) line('payments', `${plural(stuckPayments.count, 'payment is', 'payments are')} stuck`, 'A checkout was begun and never confirmed.', stuckPayments.oldestSince)
  if (failedPayments && failedPayments.count > 0) line('payments-failed', `${plural(failedPayments.count, 'payment', 'payments')} failed in the last 30 days`, 'A card was refused or a checkout ran out of time.', failedPayments.latestAt)
  if (messages.waitingLong > 0) line('messages', `${plural(messages.waitingLong, 'message has', 'messages have')} waited more than 3 days`, `${plural(messages.open, 'message is', 'messages are')} open in all.`, messages.oldestSince)
  if (memberships.lapsing30 > 0) line('memberships', `${plural(memberships.lapsing30, 'membership lapses', 'memberships lapse')} in the next 30 days`, memberships.joined30 !== undefined ? `${memberships.joined30} joined, ${memberships.renewed30 ?? 0} renewed and ${memberships.lapsed30} lapsed in the last 30 days.` : `${memberships.paid30} joined or renewed and ${memberships.lapsed30} lapsed in the last 30 days.`)
  const staleCount = stale.clubs + stale.events
  if (staleCount > 0) line('stale', `${plural(staleCount, 'listing is', 'listings are')} out of date`, `${plural(stale.clubs, 'club', 'clubs')} not confirmed in a year, ${plural(stale.events, 'past event', 'past events')} still marked upcoming.`)
  return out
}

/** A size in words: "212 MB". */
export function bytesWords(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${value >= 100 ? Math.round(value) : Math.round(value * 10) / 10} ${units[unit]}`
}
