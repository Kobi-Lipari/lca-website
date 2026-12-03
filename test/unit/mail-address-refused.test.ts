// test/unit/mail-address-refused.test.ts
//
// Two small answers about addresses in the mail code:
// - addressRefused, beside classify in functions/utils/mail/outcome.ts:
//   true only for the seam's own refusals of an address (do_not_send and
//   not_sendable), with the engine's rules on and off, and false for every
//   other kind of result, Amazon's and Resend's answers among them; it agrees
//   with classify that a refusal of the gate is 'never'. A 503 stays 'later'
//   under the rules, for list mail and a reminder alike.
// - sameAddresses in functions/utils/mail/schedule.ts compares two lists as
//   sets of the same length, so a list that repeats an address no longer
//   matches a different list, and a thousand addresses compare at once.
//
// Every address here is plainly made up.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { addressRefused, classify } from '../../functions/utils/mail/outcome'
import type { SendResult } from '../../functions/utils/mail/send'
import { sameAddresses } from '../../functions/utils/mail/schedule'

const flags = vi.hoisted(() => ({ listsOn: false, sender: 'resend' }))
vi.mock('../../functions/utils/mail/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/mail/switches')>()
  return {
    ...real,
    get MAIL_LISTS_ON() {
      return flags.listsOn
    },
    get MAIL_SENDER() {
      return flags.sender
    },
  }
})

beforeEach(() => {
  flags.listsOn = false
  flags.sender = 'resend'
})

const fail = (extra: Partial<Exclude<SendResult, { ok: true }>>): SendResult => ({ ok: false, error: 'Sample words.', ...extra })

// [what the result is, the result, whether it is a verdict on the address]
const ROWS: ReadonlyArray<readonly [string, SendResult, boolean]> = [
  ['an address on the do-not-send list', fail({ refused: 'do_not_send' }), true],
  ['an address the site does not send to', fail({ refused: 'not_sendable' }), true],
  ['a sent message', { ok: true, providerId: 'sample-id' }, false],
  ['a person who turned the email off', fail({ refused: 'opted_out' }), false],
  ['list mail without its headers', fail({ refused: 'not_list_mail' }), false],
  ['a request with no answer', fail({ noAnswer: true }), false],
  ['a missing key', fail({ keyMissing: true }), false],
  ['a gate that could not be read', fail({ gateUnread: true }), false],
  ['list mail held for Amazon SES', fail({ waitForSes: true }), false],
  ['a request the runtime would not make', fail({ limitRefused: true }), false],
  ['a configuration fault from Amazon SES', fail({ status: 400, code: 'NotFoundException', fromSes: true }), false],
  ['a refusal of the key', fail({ status: 403, code: 'AccessDeniedException', fromSes: true }), false],
  ['Amazon SES refusing the message with a 400', fail({ status: 400, code: 'MessageRejected', fromSes: true }), false],
  ['Amazon SES calling a parameter bad, its invalid address error among them', fail({ status: 400, code: 'BadRequestException', fromSes: true }), false],
  ['Amazon SES answering 503', fail({ status: 503, code: 'ServiceUnavailable', fromSes: true }), false],
  ['Amazon SES answering 500', fail({ status: 500, fromSes: true }), false],
  ['Resend refusing with a 422', fail({ status: 422 }), false],
  ['Resend answering 429', fail({ status: 429 }), false],
  ['a result with no mark at all', fail({}), false],
]

describe('addressRefused: a verdict on the address, beside classify', () => {
  for (const rulesOn of [false, true]) {
    describe(`with the engine's rules ${rulesOn ? 'on' : 'off'}`, () => {
      beforeEach(() => {
        flags.sender = rulesOn ? 'ses' : 'resend'
      })

      it.each(ROWS)('%s', (_, result, refused) => {
        expect(addressRefused(result)).toBe(refused)
      })

      it('agrees with classify that a refusal of the gate is never, and a true answer is never anything but never', () => {
        for (const reason of ['do_not_send', 'not_sendable'] as const) {
          const result = fail({ refused: reason })
          expect(addressRefused(result)).toBe(true)
          expect(classify(result)).toBe('never')
        }
        for (const [, result] of ROWS) if (addressRefused(result)) expect(classify(result)).toBe('never')
      })
    })
  }

  it('reads a 503 as later under the rules, for list mail and for a reminder alike, and never as a verdict on the address', () => {
    flags.sender = 'ses'
    for (const result of [fail({ status: 503, code: 'ServiceUnavailable', fromSes: true }), fail({ status: 503 })]) {
      expect(classify(result)).toBe('later')
      expect(addressRefused(result)).toBe(false)
    }
  })
})

describe('sameAddresses: two lists compared as sets', () => {
  const a = 'player.one@example.org'
  const b = 'player.two@example.org'
  const c = 'parent.one@example.net'

  it('is true for the same addresses in another order, and for two empty lists', () => {
    expect(sameAddresses([a, b, c], [c, a, b])).toBe(true)
    expect(sameAddresses([], [])).toBe(true)
  })

  it('is false when one address differs, or the lengths differ', () => {
    expect(sameAddresses([a, b], [a, c])).toBe(false)
    expect(sameAddresses([a], [a, b])).toBe(false)
    expect(sameAddresses([a, a], [a])).toBe(false)
    expect(sameAddresses([a], [a, a])).toBe(false)
  })

  it('is false for a list that repeats an address against a different list of the same length, either way round', () => {
    expect(sameAddresses([a, a], [a, b])).toBe(false)
    expect(sameAddresses([a, b], [a, a])).toBe(false)
    expect(sameAddresses([b, a, a], [a, b, c])).toBe(false)
  })

  it('compares two lists of 1,000 addresses in well under a second', () => {
    const many = Array.from({ length: 1000 }, (_, i) => `player.${i}@example.org`)
    const turned = [...many].reverse()
    const start = performance.now()
    expect(sameAddresses(many, turned)).toBe(true)
    expect(sameAddresses(many, [...turned.slice(1), 'player.other@example.org'])).toBe(false)
    expect(performance.now() - start).toBeLessThan(250)
  })
})
