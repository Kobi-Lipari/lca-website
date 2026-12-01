// test/unit/send-later-held.test.ts
//
// Sending the newsletter later, what a held letter says (ws16-sending-next.md,
// rules 17 to 19; K's decision 90, choices 5 and 6): the reasons the worker
// writes and the page shows, where a letter's time stands from send_at
// alone, and the email everyone who may send gets when a scheduled letter
// is held. Each is held to the site's words: one sentence, plain, no "we",
// no em or en dash, a weekday on every date, times as "9:00 AM", nothing
// about how the site is built in the email, and no postal address.
import { describe, expect, it } from 'vitest'
import {
  GIVE_UP_HOURS,
  GIVE_UP_MODIFIER,
  HELD_WORDS,
  NOT_SENT_YET_MINUTES,
  WAITING_WORDS,
  fromSendAt,
  sendAtWords,
  timeStanding,
} from '../../domain/mail/sendLater'
import { newsletterHeldEmail } from '../../functions/utils/email'

const MINUTE = 60_000
const SEND_AT = '2027-01-04 15:00:00'
const AT = fromSendAt(SEND_AT)

/** The site's rules for words a person reads. */
function plainWords(text: string) {
  expect(text, text).not.toMatch(/\bwe\b|\bus\b|\bour\b/i)
  expect(text, text).not.toMatch(/[–—]/)
  expect(text, text).not.toMatch(/\bUSCF\b/)
}

describe('the reasons a scheduled letter did not go', () => {
  it('are each one plain sentence, held ones saying "Not sent:" and waiting ones "Not sent yet"', () => {
    for (const words of Object.values(HELD_WORDS)) {
      plainWords(words)
      expect(words).toMatch(/^Not sent: [a-z].*\.$/)
      expect(words.match(/\. /g)).toBeNull()
    }
    for (const words of Object.values(WAITING_WORDS)) {
      plainWords(words)
      expect(words).toMatch(/^Not sent yet[.:]/)
    }
  })

  it('name the 6 hours the worker and the page both use', () => {
    expect(GIVE_UP_HOURS).toBe(6)
    expect(GIVE_UP_MODIFIER).toBe('-6 hours')
    expect(HELD_WORDS.tooLate).toContain('6 hours')
    expect(WAITING_WORDS.notPickedUp).toContain('6 hours')
  })
})

describe('timeStanding', () => {
  it('reads scheduled until 15 minutes past the time, not sent yet from then, and too late from 6 hours and a minute', () => {
    expect(NOT_SENT_YET_MINUTES).toBe(15)
    expect(timeStanding(SEND_AT, AT - 60 * MINUTE)).toBe('scheduled')
    expect(timeStanding(SEND_AT, AT + 14 * MINUTE)).toBe('scheduled')
    expect(timeStanding(SEND_AT, AT + 15 * MINUTE)).toBe('not_sent_yet')
    expect(timeStanding(SEND_AT, AT + 6 * 60 * MINUTE)).toBe('not_sent_yet')
    expect(timeStanding(SEND_AT, AT + (6 * 60 + 1) * MINUTE)).toBe('too_late')
  })

  it('reads nothing from a text not in send_at\'s form', () => {
    expect(timeStanding('2027-01-04T15:00:00Z', AT)).toBeNull()
    expect(timeStanding('', AT)).toBeNull()
  })
})

describe('the held email', () => {
  const due = sendAtWords(SEND_AT)!.when
  const email = newsletterHeldEmail({ siteUrl: 'https://www.louisianachess.org', month: 'January 2027', due, reason: HELD_WORDS.unchanged })

  it('says which letter, when it was due with its weekday, why in one sentence, and that it is a draft again on the Newsletter page', () => {
    expect(email.to).toBe('')
    expect(email.subject).toBe('The newsletter was not sent')
    expect(due).toBe('Monday, January 4, 2027 at 9:00 AM')
    expect(email.text).toBe(
      'The newsletter for January 2027 was due on Monday, January 4, 2027 at 9:00 AM.\n\n' +
        `${HELD_WORDS.unchanged}\n\n` +
        'It is back as a draft on the Newsletter page, where it can be changed and scheduled again.\n\n' +
        'Open the Newsletter page: https://www.louisianachess.org/admin/newsletter',
    )
    expect(email.html).toContain('The newsletter for January 2027 was due on Monday, January 4, 2027 at 9:00 AM.')
    expect(email.html).toContain('href="https://www.louisianachess.org/admin/newsletter"')
  })

  it('keeps to the site\'s words, names no address, and says nothing of how the site is built', () => {
    plainWords(email.text ?? '')
    plainWords(email.subject)
    const visible = email.html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ')
    plainWords(visible)
    expect(visible).not.toMatch(/\bworker\b|\bcron\b|\bdatabase\b|\bserver\b|\bversion\b/i)
    expect(visible).not.toMatch(/\b\d{5}\b/)
    expect(visible).not.toContain('@')
  })

  it('escapes a month a person typed', () => {
    const odd = newsletterHeldEmail({ siteUrl: 'https://www.louisianachess.org', month: '<b>June</b>', due, reason: HELD_WORDS.tooLate })
    expect(odd.html).toContain('The newsletter for &lt;b&gt;June&lt;/b&gt; was due')
    expect(odd.html).not.toContain('<b>June</b>')
  })
})
