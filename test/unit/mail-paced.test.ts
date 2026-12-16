// test/unit/mail-paced.test.ts
//
// The paced loop of functions/utils/mail/paced.ts, with made-up addresses and
// answers, no mail service and no real wait: a refusal for sending too fast
// in the middle of the list, a try again that then goes, a hard failure for
// one address, the deadline and the most calls; tooFast in
// functions/utils/mail/outcome.ts; and the words the sender reads, from
// domain/mail/groupSendWords.ts.
import { describe, expect, it } from 'vitest'
import { ENTRANT_SEND_REFUSED_WORDS, groupSendWords } from '../../domain/mail/groupSendWords'
import { tooFast } from '../../functions/utils/mail/outcome'
import { sendPaced, verdictOf, type PacedVerdict } from '../../functions/utils/mail/paced'
import { SEND_INTERVAL_MS, TOO_FAST_WAITS_MS } from '../../functions/utils/mail/plan'
import type { SendResult } from '../../functions/utils/mail/send'

const OK: SendResult = { ok: true }
const TOO_FAST: SendResult = { ok: false, status: 429, code: 'TooManyRequestsException', fromSes: true, error: 'Too many requests' }
const REJECTED: SendResult = { ok: false, status: 400, code: 'MessageRejected', fromSes: true, error: 'Rejected' }
const PAUSED: SendResult = { ok: false, status: 400, code: 'SendingPausedException', fromSes: true, error: 'Paused' }

/** A run over made-up addresses: each address answers from its own queue of answers, OK once the queue is empty. */
function run(answers: Record<string, SendResult[]>, addresses: string[], options: { deadline?: number; maxSends?: number; now?: () => number } = {}) {
  const waits: number[] = []
  const sends: string[] = []
  const records: Array<[string, PacedVerdict]> = []
  const result = sendPaced(addresses, {
    send: async (to) => {
      sends.push(to)
      return answers[to]?.shift() ?? OK
    },
    record: async (to, verdict) => {
      records.push([to, verdict])
    },
  }, { wait: async (ms) => { waits.push(ms) }, ...options })
  return { result, waits, sends, records }
}

const five = ['a@example.org', 'b@example.org', 'c@example.org', 'd@example.org', 'e@example.org']

describe('sendPaced', () => {
  it('pauses between sends, never before the first, and sends to everyone', async () => {
    const { result, waits, sends } = run({}, five)
    expect(await result).toEqual({ sent: 5, failed: 0, left: 0, skipped: 0, stopped: null })
    expect(sends).toEqual(five)
    expect(waits).toEqual([SEND_INTERVAL_MS, SEND_INTERVAL_MS, SEND_INTERVAL_MS, SEND_INTERVAL_MS])
  })

  it('tries a refusal for sending too fast again after a growing wait, and counts it sent when a try goes', async () => {
    const { result, waits, sends } = run({ 'b@example.org': [TOO_FAST, TOO_FAST] }, five)
    expect(await result).toEqual({ sent: 5, failed: 0, left: 0, skipped: 0, stopped: null })
    expect(sends.filter((s) => s === 'b@example.org')).toHaveLength(3)
    expect(waits).toEqual([SEND_INTERVAL_MS, 1_000, 2_000, SEND_INTERVAL_MS, SEND_INTERVAL_MS, SEND_INTERVAL_MS])
    expect(TOO_FAST_WAITS_MS).toEqual([1_000, 2_000, 4_000])
  })

  it('stops at a refusal in the middle of the list still too fast after three more tries, and counts the rest as left', async () => {
    const { result, sends, records } = run({ 'c@example.org': [TOO_FAST, TOO_FAST, TOO_FAST, TOO_FAST] }, five)
    expect(await result).toEqual({ sent: 2, failed: 0, left: 3, skipped: 0, stopped: 'too_fast' })
    // Four calls for the address that stopped it, and none for the two after it.
    expect(sends).toEqual(['a@example.org', 'b@example.org', 'c@example.org', 'c@example.org', 'c@example.org', 'c@example.org'])
    // The one that stopped it is recorded as left, so its claim is given back; the two never reached were never claimed.
    expect(records).toEqual([['a@example.org', 'sent'], ['b@example.org', 'sent'], ['c@example.org', 'left']])
  })

  it('counts a hard failure for one address as not sent, and goes on to the rest', async () => {
    const { result, sends, records } = run({ 'b@example.org': [REJECTED] }, five)
    expect(await result).toEqual({ sent: 4, failed: 1, left: 0, skipped: 0, stopped: null })
    expect(sends).toEqual(five)
    expect(records[1]).toEqual(['b@example.org', 'failed'])
  })

  it('stops at once, with no try again, for an answer every address would meet', async () => {
    const { result, sends } = run({ 'b@example.org': [PAUSED] }, five)
    expect(await result).toEqual({ sent: 1, failed: 0, left: 4, skipped: 0, stopped: 'service' })
    expect(sends).toEqual(['a@example.org', 'b@example.org'])
  })

  it('leaves the rest at its deadline, and once it has made the most calls it may', async () => {
    let clock = 0
    const timed = run({}, five, { deadline: 2, now: () => clock++ })
    expect(await timed.result).toEqual({ sent: 2, failed: 0, left: 3, skipped: 0, stopped: 'time' })
    const capped = run({ 'a@example.org': [TOO_FAST] }, five, { maxSends: 3 })
    // Two calls for a, one for b: three in all, so c, d and e are left.
    expect(await capped.result).toEqual({ sent: 2, failed: 0, left: 3, skipped: 0, stopped: 'time' })
  })

  it('makes no try again that would start past its deadline or past its calls, and leaves that address', async () => {
    let clock = 0
    const timed = run({ 'a@example.org': [TOO_FAST, TOO_FAST] }, five, { deadline: 1_500, now: () => clock })
    // The first try again, 1 second on, fits; the second, 2 seconds after that, would not.
    const waitsSeen = timed.waits
    const tally = await timed.result
    expect(tally).toEqual({ sent: 0, failed: 0, left: 5, skipped: 0, stopped: 'too_fast' })
    expect(waitsSeen).toEqual([1_000])
    clock = 0
    const capped = run({ 'a@example.org': [TOO_FAST, TOO_FAST] }, five, { maxSends: 2 })
    expect(await capped.result).toEqual({ sent: 0, failed: 0, left: 5, skipped: 0, stopped: 'too_fast' })
    expect(capped.sends).toEqual(['a@example.org', 'a@example.org'])
  })

  it('skips an address another run has claimed, and counts a database fault around one address as not sent', async () => {
    const tally = await sendPaced(five, {
      claim: async (to) => {
        if (to === 'd@example.org') throw new Error('made-up database fault')
        return to !== 'b@example.org'
      },
      send: async () => OK,
      record: async () => {},
    }, { wait: async () => {} })
    expect(tally).toEqual({ sent: 3, failed: 1, left: 0, skipped: 1, stopped: null })
  })
})

describe('tooFast and verdictOf', () => {
  it('reads a 429 and Amazon\'s throttle codes as too fast, and nothing else', () => {
    expect(tooFast(TOO_FAST)).toBe(true)
    expect(tooFast({ ok: false, status: 400, code: 'ThrottlingException', error: 'Maximum sending rate exceeded.' })).toBe(true)
    expect(tooFast({ ok: false, status: 429, error: 'Resend: too many requests' })).toBe(true)
    for (const other of [OK, REJECTED, PAUSED, { ok: false, status: 503, error: 'down' } as SendResult]) expect(tooFast(other)).toBe(false)
  })

  it('leaves only what the service proved it did not take', () => {
    expect(verdictOf(OK)).toBe('sent')
    expect(verdictOf(TOO_FAST)).toBe('left')
    expect(verdictOf(PAUSED)).toBe('left')
    expect(verdictOf(REJECTED)).toBe('failed')
    // No answer may come after the service took the message, so it is never sent again.
    expect(verdictOf({ ok: false, noAnswer: true, error: 'lost' })).toBe('failed')
  })
})

describe('the words the sender reads', () => {
  it('says what was sent, what could not be and what is left, in plain words', () => {
    expect(groupSendWords({ sent: 41, failed: 2, left: 0 })).toBe('Sent to 41. 2 could not be sent.')
    expect(groupSendWords({ sent: 41, failed: 0, left: 0 })).toBe('Sent to 41.')
    expect(groupSendWords({ sent: 30, failed: 1, left: 12 })).toBe('Sent to 30. 1 could not be sent. 12 still to go. They go out within the next few minutes.')
    expect(groupSendWords({ sent: 0, failed: 0, left: 5 }, 'morning')).toBe("Nothing sent yet. 5 still to go. They go out with the next morning's reminders.")
    expect(groupSendWords({ sent: 0, failed: 3, left: 0 })).toBe('Nothing was sent. 3 could not be sent.')
    expect(groupSendWords({ sent: 9, failed: 0, left: 1 })).toBe('Sent to 9. 1 still to go. It goes out within the next few minutes.')
  })

  it('says it in the past for the activity log, whose row is read long after', () => {
    expect(groupSendWords({ sent: 30, failed: 1, left: 12 }, 'minutes', 'past')).toBe('Sent to 30. 1 could not be sent. 12 were left to go out a few minutes later.')
    expect(groupSendWords({ sent: 0, failed: 0, left: 1 }, 'morning', 'past')).toBe("Nothing was sent. 1 was left for the next morning's reminders.")
    expect(groupSendWords({ sent: 4, failed: 0, left: 0 }, 'morning', 'past')).toBe('Sent to 4.')
  })

  it('holds no dash and no "we" in any of its words', () => {
    const all = [
      ...Object.values(ENTRANT_SEND_REFUSED_WORDS),
      groupSendWords({ sent: 1, failed: 1, left: 1 }),
      groupSendWords({ sent: 1, failed: 1, left: 1 }, 'morning'),
      groupSendWords({ sent: 1, failed: 1, left: 2 }, 'minutes', 'past'),
      groupSendWords({ sent: 1, failed: 1, left: 2 }, 'morning', 'past'),
    ]
    for (const words of all) {
      expect([...words].some((c) => c.codePointAt(0) === 0x2013 || c.codePointAt(0) === 0x2014), words).toBe(false)
      expect(words).not.toMatch(/\bwe\b/i)
    }
  })
})
