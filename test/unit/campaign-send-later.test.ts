// test/unit/campaign-send-later.test.ts
//
// The pure rules of sending a letter to chosen people later
// (domain/mail/sendLater.ts, migration 0084): a time given as send_at's own
// text taken or refused in words, by the newsletter's rules (a whole minute,
// more than CLOSE_MINUTES ahead so it can still be changed or stopped, and
// within LATEST_DAYS); the words of a hold; and how Sent names a letter that
// waits. Also the SQL that tells a waiting send from every other
// (functions/utils/admin/campaignLater.ts). No database, no clock: every
// "now" is given.
import { describe, expect, it } from 'vitest'
import { lcaTimeToMs } from '../../domain/format/centralTime'
import {
  CAMPAIGN_HELD_WORDS,
  CLOSE_MINUTES,
  HELD_WORDS,
  LATEST_DAYS,
  centralInstant,
  checkSendAt,
  scheduledForWords,
  toSendAt,
} from '../../domain/mail/sendLater'
import { WAITING_STATUS, heldReasonSql, staleSql, statusSql, waitingSql } from '../../functions/utils/admin/campaignLater'

const MINUTE = 60_000
/** Friday, December 4, 2026 at 10:00 AM Central. */
const NOW = lcaTimeToMs('2026-12-04 10:00')
const at = (minutes: number) => toSendAt(NOW + minutes * MINUTE) as string

/** The name US Chess no longer goes by, written in two pieces so this file never holds it whole. */
const OLD_NAME = new RegExp(`${'US'}${'CF'}`, 'i')
const DASHES = /[\u2013\u2014]/

describe('checkSendAt', () => {
  it('takes a whole minute more than 10 minutes ahead, as the text centralInstant gives for a Central day and time', () => {
    const typed = centralInstant('2026-12-15', '19:00', NOW)
    expect(typed.ok).toBe(true)
    if (!typed.ok) return
    expect(typed.sendAt).toBe('2026-12-16 01:00:00')
    expect(checkSendAt(typed.sendAt, NOW)).toEqual({ ok: true, ms: typed.ms, sendAt: '2026-12-16 01:00:00' })
    expect(checkSendAt(at(CLOSE_MINUTES + 1), NOW).ok).toBe(true)
  })

  it('refuses a time not more than 10 minutes ahead, so it can still be changed or stopped once given', () => {
    for (const minutes of [1, 5, CLOSE_MINUTES]) {
      const got = checkSendAt(at(minutes), NOW)
      expect(got.ok, `${minutes}`).toBe(false)
      if (got.ok) continue
      expect(got.reason).toBe('too-soon')
      expect(got.words).toMatch(/^Friday, December 4, 2026 at 10:\d\d AM is too soon\. Pick a time more than 10 minutes from now\.$/)
    }
  })

  it('refuses a time that has passed, naming it in Central', () => {
    const got = checkSendAt(at(-60), NOW)
    expect(got).toEqual({ ok: false, reason: 'in-the-past', words: 'Friday, December 4, 2026 at 9:00 AM has already passed. Pick a later time.' })
    expect(checkSendAt(at(0), NOW)).toMatchObject({ ok: false, reason: 'in-the-past' })
  })

  it('refuses a time more than a year ahead, and takes one a year ahead to the minute', () => {
    expect(checkSendAt(at(LATEST_DAYS * 24 * 60), NOW).ok).toBe(true)
    const got = checkSendAt(at(LATEST_DAYS * 24 * 60 + 1), NOW)
    expect(got).toMatchObject({ ok: false, reason: 'too-far' })
    if (!got.ok) expect(got.words).toBe('Saturday, December 4, 2027 at 10:01 AM is more than a year away. Pick a time within a year.')
  })

  it('refuses seconds, as a scheduled time is a whole minute', () => {
    expect(checkSendAt('2026-12-16 01:00:30', NOW)).toEqual({ ok: false, reason: 'not-whole-minute', words: 'Pick a time on the minute, with no seconds.' })
  })

  it('refuses anything not in send_at\'s form, and a day or hour that does not exist, in the same words', () => {
    const unreadable = 'The time could not be read. Pick a day and a time.'
    for (const text of ['2026-12-16T01:00:00Z', '2026-12-16 01:00', '2026-02-30 12:00:00', '2026-12-16 24:00:00', '', 'soon', 1796000000000, null, undefined]) {
      expect(checkSendAt(text, NOW), String(text)).toEqual({ ok: false, reason: 'bad-form', words: unreadable })
    }
    expect(checkSendAt(at(60), Number.NaN)).toMatchObject({ ok: false, reason: 'bad-form' })
  })
})

describe('scheduledForWords', () => {
  it('names a waiting letter as Sent shows it, in Central, with its weekday', () => {
    expect(scheduledForWords('2026-12-16 01:00:00')).toBe('Scheduled for Tuesday, December 15, 2026 at 7:00 PM')
    expect(scheduledForWords('2026-12-16 01:00')).toBeNull()
  })
})

describe('CAMPAIGN_HELD_WORDS', () => {
  it('holds six causes, the newsletter\'s words where they fit, each one plain sentence', () => {
    expect(Object.keys(CAMPAIGN_HELD_WORDS).sort()).toEqual(['laterOff', 'schedulerGone', 'schedulerMayNotSend', 'tooLate', 'typerGone', 'typerMayNotSend'])
    expect(CAMPAIGN_HELD_WORDS.tooLate).toBe(HELD_WORDS.tooLate)
    expect(CAMPAIGN_HELD_WORDS.schedulerGone).toBe(HELD_WORDS.schedulerGone)
    for (const words of Object.values(CAMPAIGN_HELD_WORDS)) {
      expect(words).toMatch(/^Not sent: [^.]+\.$/)
      expect(words).not.toMatch(/\bwe\b|newsletter/i)
      expect(words).not.toMatch(OLD_NAME)
      expect(words).not.toMatch(DASHES)
    }
  })
})

describe('the SQL that tells a waiting send', () => {
  it('is a send with a time, the status the CHECK allows, and no completed_at', () => {
    expect(WAITING_STATUS).toBe('failed')
    expect(waitingSql('c.')).toBe("(c.send_at IS NOT NULL AND c.status = 'failed' AND c.completed_at IS NULL)")
  })

  it('reads as scheduled only until 6 hours past its time, then as not sent with the too late words', () => {
    const waiting = "(send_at IS NOT NULL AND status = 'failed' AND completed_at IS NULL)"
    const stale = `(${waiting} AND send_at < datetime('now', '-6 hours'))`
    expect(staleSql()).toBe(stale)
    expect(statusSql()).toBe(`CASE WHEN ${waiting} AND NOT ${stale} THEN 'scheduled' ELSE status END`)
    expect(heldReasonSql()).toBe(`CASE WHEN ${stale} THEN '${CAMPAIGN_HELD_WORDS.tooLate}' ELSE held_reason END`)
  })
})
