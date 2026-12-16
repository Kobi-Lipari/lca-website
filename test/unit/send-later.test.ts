// test/unit/send-later.test.ts
//
// The pure rules of sending the newsletter later (domain/mail/sendLater.ts):
// a typed Central day and time made an instant, or refused in words, across
// both of 2027's clock changes; the one form send_at is written and read in;
// the next date offered from the last newsletter sent; and the test of
// "nobody changed it" that holds a letter back. No database, no clock: every
// "now" is given.
//
// Every heading and word in a letter here is made up.
import { describe, expect, it } from 'vitest'
import { lcaTimeToMs } from '../../domain/format/centralTime'
import { STARTER_IDS } from '../../domain/mail/letter'
import {
  centralInstant,
  EMPTY_WORDS_HASH,
  fromSendAt,
  isUnchanged,
  sameWordsForm,
  suggestNext,
  timeRefusalWords,
  toSendAt,
  wordsHash,
  type TimeRefusal,
} from '../../domain/mail/sendLater'
import { starterLetter } from '../../functions/utils/mail/issues'

/** An instant from a Central wall-clock text, as the tests write their times. */
const central = (text: string) => lcaTimeToMs(text)
const iso = (ms: number) => new Date(ms).toISOString()
const NOW = central('2026-12-01 10:00')

/** The name US Chess no longer goes by, written in two pieces so this file never holds it whole. */
const OLD_NAME = new RegExp(`${'US'}${'CF'}`, 'i')

describe('centralInstant', () => {
  it('makes a Central day and time an instant, with the text send_at stores', () => {
    const got = centralInstant('2026-12-07', '09:00', NOW)
    expect(got).toEqual({ ok: true, ms: Date.parse('2026-12-07T15:00:00Z'), sendAt: '2026-12-07 15:00:00' })
  })

  it('reads a summer day as Central daylight time', () => {
    const got = centralInstant('2027-07-05', '18:30', NOW)
    expect(got.ok && iso(got.ms)).toBe('2027-07-05T23:30:00.000Z')
  })

  it.each([
    ['2026-12-7', '09:00'],
    ['2026-12-07', '9:00'],
    ['2026-12-07', '09:00:00'],
    ['2026-12-07T09:00', '09:00'],
    [' 2026-12-07', '09:00'],
    ['2026-12-07', '09:00 '],
    ['2026-12-07', '24:00'],
    ['2026-12-07', '09:60'],
    ['2026-13-01', '09:00'],
    ['2026-00-10', '09:00'],
    ['2026-12-00', '09:00'],
    ['2026-12-32', '09:00'],
    ['0099-12-07', '09:00'],
    ['', ''],
    ['2026-12-07', '9 AM'],
  ])('refuses %j %j as not in the form', (day, time) => {
    expect(centralInstant(day, time, NOW)).toEqual({ ok: false, refusal: { reason: 'bad-form', day, time } })
  })

  it.each([['2027-02-30'], ['2027-02-29'], ['2026-04-31'], ['2027-06-31']])('refuses %s, a day that does not exist', (day) => {
    expect(centralInstant(day, '09:00', NOW)).toEqual({ ok: false, refusal: { reason: 'no-such-day', day, time: '09:00' } })
  })

  it('takes February 29 in a leap year', () => {
    expect(centralInstant('2028-02-29', '09:00', NOW).ok).toBe(true)
  })

  describe('Sunday, March 14, 2027, when the clocks go forward an hour at 2:00 AM', () => {
    it.each([['02:00'], ['02:30'], ['02:59']])('refuses %s, an hour that does not exist that day', (time) => {
      expect(centralInstant('2027-03-14', time, NOW)).toEqual({ ok: false, refusal: { reason: 'no-such-hour', day: '2027-03-14', time } })
    })

    it('takes 1:59 AM in standard time and 3:00 AM in daylight time, one minute apart', () => {
      const before = centralInstant('2027-03-14', '01:59', NOW)
      const after = centralInstant('2027-03-14', '03:00', NOW)
      expect(before.ok && iso(before.ms)).toBe('2027-03-14T07:59:00.000Z')
      expect(after.ok && iso(after.ms)).toBe('2027-03-14T08:00:00.000Z')
    })
  })

  describe('Sunday, November 7, 2027, when 1:00 AM to 1:59 AM happens twice', () => {
    it('means the first time, the earlier instant in Central daylight time', () => {
      const first = centralInstant('2027-11-07', '01:00', NOW)
      const last = centralInstant('2027-11-07', '01:59', NOW)
      expect(first.ok && iso(first.ms)).toBe('2027-11-07T06:00:00.000Z')
      expect(last.ok && iso(last.ms)).toBe('2027-11-07T06:59:00.000Z')
    })

    it('reads 2:00 AM after the change, in standard time', () => {
      const got = centralInstant('2027-11-07', '02:00', NOW)
      expect(got.ok && iso(got.ms)).toBe('2027-11-07T08:00:00.000Z')
    })

    it('holds lcaTimeToMs to the same choice', () => {
      expect(iso(lcaTimeToMs('2027-11-07 01:30'))).toBe('2027-11-07T06:30:00.000Z')
    })
  })

  it('refuses any time when now is not a number, as not in the form, so nothing goes through as still to come', () => {
    for (const now of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(centralInstant('2026-12-07', '09:00', now), String(now)).toEqual({ ok: false, refusal: { reason: 'bad-form', day: '2026-12-07', time: '09:00' } })
    }
  })

  describe('2026\'s two clock Sundays', () => {
    const NEW_YEAR = central('2026-01-01 00:00')

    it('refuses 2:30 AM on Sunday, March 8, 2026, when the clocks go forward, and takes 3:00 AM', () => {
      expect(centralInstant('2026-03-08', '02:30', NEW_YEAR)).toEqual({ ok: false, refusal: { reason: 'no-such-hour', day: '2026-03-08', time: '02:30' } })
      expect(timeRefusalWords({ reason: 'no-such-hour', day: '2026-03-08', time: '02:30' })).toBe(
        'There is no 2:30 AM on Sunday, March 8, 2026: the clocks go forward an hour that night. Pick another time.',
      )
      const three = centralInstant('2026-03-08', '03:00', NEW_YEAR)
      expect(three.ok && iso(three.ms)).toBe('2026-03-08T08:00:00.000Z')
    })

    it('reads 1:30 AM on Sunday, November 1, 2026, which comes twice, as the first, and 2:00 AM in standard time', () => {
      const twice = centralInstant('2026-11-01', '01:30', NEW_YEAR)
      const two = centralInstant('2026-11-01', '02:00', NEW_YEAR)
      expect(twice.ok && iso(twice.ms)).toBe('2026-11-01T06:30:00.000Z')
      expect(two.ok && iso(two.ms)).toBe('2026-11-01T08:00:00.000Z')
    })
  })

  it('refuses a time at or before now, and takes the next minute', () => {
    const at = central('2026-12-07 09:00')
    expect(centralInstant('2026-12-07', '09:00', at)).toEqual({ ok: false, refusal: { reason: 'in-the-past', day: '2026-12-07', time: '09:00' } })
    expect(centralInstant('2026-12-07', '09:00', at + 1)).toMatchObject({ ok: false, refusal: { reason: 'in-the-past' } })
    expect(centralInstant('2026-12-07', '09:00', at - 1)).toMatchObject({ ok: true, ms: at })
    expect(centralInstant('2026-12-07', '09:01', at)).toMatchObject({ ok: true, ms: at + 60_000 })
  })
})

describe('timeRefusalWords', () => {
  it('names the missing hour and its day', () => {
    expect(timeRefusalWords({ reason: 'no-such-hour', day: '2027-03-14', time: '02:30' })).toBe(
      'There is no 2:30 AM on Sunday, March 14, 2027: the clocks go forward an hour that night. Pick another time.',
    )
  })

  it('names a day that does not exist, a time already gone and a form that cannot be read', () => {
    expect(timeRefusalWords({ reason: 'no-such-day', day: '2027-02-30', time: '09:00' })).toBe('There is no February 30, 2027. Pick another day.')
    expect(timeRefusalWords({ reason: 'in-the-past', day: '2026-12-07', time: '21:15' })).toBe(
      'Monday, December 7, 2026 at 9:15 PM has already passed. Pick a later time.',
    )
    expect(timeRefusalWords({ reason: 'bad-form', day: 'x', time: 'y' })).toBe('The day or the time could not be read. Pick a day and a time.')
  })

  it('follows the site\'s word rules in every refusal', () => {
    const refusals: TimeRefusal[] = [
      { reason: 'bad-form', day: '', time: '' },
      { reason: 'no-such-day', day: '2026-04-31', time: '12:00' },
      { reason: 'no-such-hour', day: '2027-03-14', time: '02:00' },
      { reason: 'in-the-past', day: '2026-11-30', time: '00:05' },
      { reason: 'in-the-past', day: '2026-11-30', time: '12:00' },
    ]
    for (const refusal of refusals) {
      const words = timeRefusalWords(refusal)
      expect(words, refusal.reason).not.toMatch(/\bwe\b|\bus\b|\bour\b/i)
      expect(words, refusal.reason).not.toMatch(/[\u2012-\u2015-]/)
      expect(words, refusal.reason).not.toMatch(OLD_NAME)
      expect(words, refusal.reason).toMatch(/\.$/)
    }
    expect(timeRefusalWords(refusals[3])).toContain('12:05 AM')
    expect(timeRefusalWords(refusals[4])).toContain('12:00 PM')
  })

  it('carries a weekday on every date that exists', () => {
    expect(timeRefusalWords({ reason: 'no-such-hour', day: '2027-03-14', time: '02:00' })).toContain('Sunday, March 14, 2027')
    expect(timeRefusalWords({ reason: 'in-the-past', day: '2026-11-30', time: '12:00' })).toContain('Monday, November 30, 2026')
  })
})

describe('toSendAt and fromSendAt, the one form of send_at', () => {
  it('writes an instant in UTC, as datetime(\'now\') writes the table\'s other times, and reads it back', () => {
    const ms = Date.parse('2026-12-07T15:00:00Z')
    expect(toSendAt(ms)).toBe('2026-12-07 15:00:00')
    expect(fromSendAt('2026-12-07 15:00:00')).toBe(ms)
  })

  it('writes the evening of a Central Sunday on the Monday in UTC, and reads it back to the same instant', () => {
    const ms = central('2026-12-06 20:30')
    expect(toSendAt(ms)).toBe('2026-12-07 02:30:00')
    expect(fromSendAt(toSendAt(ms)!)).toBe(ms)
  })

  it('sorts as text in the same order as the instants, so SQL can compare it', () => {
    const times = ['2027-11-07 01:00', '2026-12-07 09:00', '2027-03-14 03:00', '2027-01-04 23:45'].map(central)
    const texts = times.map((ms) => toSendAt(ms)!)
    expect([...texts].sort()).toEqual([...times].sort((a, b) => a - b).map((ms) => toSendAt(ms)))
  })

  it('refuses an instant that is not a whole minute, or not a number', () => {
    expect(toSendAt(Date.parse('2026-12-07T15:00:30Z'))).toBeNull()
    expect(toSendAt(Date.parse('2026-12-07T15:00:00.001Z'))).toBeNull()
    expect(toSendAt(Number.NaN)).toBeNull()
    expect(toSendAt(Number.POSITIVE_INFINITY)).toBeNull()
  })

  it.each([
    ['2026-12-07T15:00:00'],
    ['2026-12-07 15:00:00Z'],
    ['2026-12-07T15:00:00Z'],
    ['2026-12-07 15:00'],
    ['2026-12-07 15:00:30'],
    ['2026-12-07 15:00:00.000'],
    [' 2026-12-07 15:00:00'],
    ['2026-02-30 15:00:00'],
    ['2026-12-07 24:00:00'],
    ['2026-12-07 15:60:00'],
    [''],
  ])('reads %j as nothing', (text) => {
    expect(fromSendAt(text)).toBeNaN()
  })
})

describe('suggestNext', () => {
  it('offers nothing when no newsletter has been sent', () => {
    expect(suggestNext(null, NOW)).toBeNull()
  })

  it('offers the same weekday, the same one of the month and the same time, next month', () => {
    // Monday, December 7, 2026 is the first Monday; Monday, January 4, 2027 is the next.
    expect(suggestNext(central('2026-12-07 09:00'), central('2026-12-07 12:00'))).toEqual({
      day: '2027-01-04', time: '09:00', weekday: 1, which: 1, clockSkipped: false,
    })
  })

  it('goes from a December send into January of the next year', () => {
    // Tuesday, December 15, 2026 is the third Tuesday; Tuesday, January 19, 2027 is the next.
    expect(suggestNext(central('2026-12-15 19:00'), central('2026-12-20 08:00'))).toMatchObject({ day: '2027-01-19', time: '19:00', which: 3 })
  })

  it('rounds the time down to the quarter hour', () => {
    expect(suggestNext(central('2026-12-07 09:07'), NOW + 7 * 86_400_000)).toMatchObject({ time: '09:00' })
    expect(suggestNext(central('2026-12-07 09:59'), NOW + 7 * 86_400_000)).toMatchObject({ time: '09:45' })
    expect(suggestNext(central('2026-12-07 09:15'), NOW + 7 * 86_400_000)).toMatchObject({ time: '09:15' })
  })

  it('keeps a Sunday evening send on Sunday, though its UTC day is Monday', () => {
    // 8:30 PM on Sunday, December 6, 2026 is 2:30 AM on Monday in UTC. The first Sunday of January 2027 is the 3rd.
    const sent = central('2026-12-06 20:30')
    expect(new Date(sent).getUTCDay()).toBe(1)
    expect(suggestNext(sent, central('2026-12-07 09:00'))).toEqual({ day: '2027-01-03', time: '20:30', weekday: 0, which: 1, clockSkipped: false })
  })

  it('reads a fifth weekday as the last one of the month', () => {
    // Tuesday, December 29, 2026 is the fifth Tuesday. January 2027 has four; its last is the 26th.
    expect(suggestNext(central('2026-12-29 18:00'), central('2026-12-30 09:00'))).toEqual({
      day: '2027-01-26', time: '18:00', weekday: 2, which: 'last', clockSkipped: false,
    })
    // Monday, March 29, 2027 is the fifth Monday; the last Monday of April 2027 is the 26th.
    expect(suggestNext(central('2027-03-29 09:00'), central('2027-03-30 09:00'))).toMatchObject({ day: '2027-04-26', which: 'last' })
  })

  it('keeps a fourth weekday the fourth, in a month that has five', () => {
    // Monday, February 22, 2027 is the fourth Monday (and the last in February). March 2027 has five; its fourth is the 22nd.
    expect(suggestNext(central('2027-02-22 09:00'), central('2027-02-23 09:00'))).toMatchObject({ day: '2027-03-22', which: 4 })
  })

  it('moves on to the next month when now is exactly the time it would offer', () => {
    const sent = central('2026-12-07 09:00')
    const candidate = central('2027-01-04 09:00')
    expect(suggestNext(sent, candidate)).toMatchObject({ day: '2027-02-01', time: '09:00' })
    expect(suggestNext(sent, candidate - 1)).toMatchObject({ day: '2027-01-04', time: '09:00' })
  })

  it('offers this month\'s day when it is still to come', () => {
    // Sent on the first Monday of November; on Tuesday, December 1, 2026 the first Monday of December is still to come.
    expect(suggestNext(central('2026-11-02 09:00'), NOW)).toMatchObject({ day: '2026-12-07', time: '09:00' })
  })

  it('goes from standard time into daylight time at the same Central time', () => {
    // Monday, March 1, 2027 at 9:00 AM is standard time; Monday, April 5, 2027 at 9:00 AM is daylight time.
    const got = suggestNext(central('2027-03-01 09:00'), central('2027-03-02 09:00'))
    expect(got).toEqual({ day: '2027-04-05', time: '09:00', weekday: 1, which: 1, clockSkipped: false })
    expect(iso(central(`${got!.day} ${got!.time}`))).toBe('2027-04-05T14:00:00.000Z')
  })

  it('goes from daylight time back into standard time at the same Central time', () => {
    // Monday, October 11, 2027 at 9:00 AM, the second Monday, is daylight time; Monday, November 8, 2027 at 9:00 AM,
    // the day after the clocks go back, is standard time.
    const got = suggestNext(central('2027-10-11 09:00'), central('2027-10-12 09:00'))
    expect(got).toEqual({ day: '2027-11-08', time: '09:00', weekday: 1, which: 2, clockSkipped: false })
    expect(iso(central('2027-10-11 09:00'))).toBe('2027-10-11T14:00:00.000Z')
    expect(iso(central(`${got!.day} ${got!.time}`))).toBe('2027-11-08T15:00:00.000Z')
  })

  it('offers 3:00 AM, and says so, when the time does not exist on the day it lands on', () => {
    // Sunday, February 14, 2027 at 2:30 AM is the second Sunday; the second Sunday of March 2027 is the 14th, when the
    // clocks go forward and there is no 2:30 AM.
    expect(suggestNext(central('2027-02-14 02:30'), central('2027-02-15 09:00'))).toEqual({
      day: '2027-03-14', time: '03:00', weekday: 0, which: 2, clockSkipped: true,
    })
  })

  it('offers a time that comes twice as it is, which centralInstant reads as the first', () => {
    // Sunday, October 3, 2027 is the first Sunday; Sunday, November 7, 2027 is the next, when 1:30 AM comes twice.
    const got = suggestNext(central('2027-10-03 01:30'), central('2027-10-04 09:00'))
    expect(got).toEqual({ day: '2027-11-07', time: '01:30', weekday: 0, which: 1, clockSkipped: false })
    const instant = centralInstant(got!.day, got!.time, central('2027-10-04 09:00'))
    expect(instant.ok && iso(instant.ms)).toBe('2027-11-07T06:30:00.000Z')
  })

  it('offers a day and time centralInstant takes, for every weekday and place in the month across a year', () => {
    for (let day = 0; day < 365; day += 3) {
      const sent = Date.parse('2027-01-01T15:00:00Z') + day * 86_400_000
      const now = sent + 86_400_000
      const got = suggestNext(sent, now)!
      expect(centralInstant(got.day, got.time, now).ok, `${iso(sent)} gave ${got.day} ${got.time}`).toBe(true)
    }
  })

  it('offers nothing for an instant that is not a number', () => {
    expect(suggestNext(Number.NaN, NOW)).toBeNull()
  })
})

describe('"nobody changed it"', () => {
  const LETTER = '<h2>Sample heading one</h2><p>Example words for a sample letter.</p><h2>Sample heading two</h2><p>More example words.</p>'

  it('gives a SHA-256 hex hash, and the empty letter the hash of nothing', async () => {
    expect(await wordsHash(LETTER)).toMatch(/^[0-9a-f]{64}$/)
    expect(EMPTY_WORDS_HASH).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')
    expect(await wordsHash('')).toBe(EMPTY_WORDS_HASH)
  })

  it('reads an empty letter as the empty letter however it was left', async () => {
    for (const body of ['', '<p></p>', '<p><br></p>', ' \n ', '<p>&nbsp;</p>', '<p></p>\n<p></p>']) {
      expect(await wordsHash(body), JSON.stringify(body)).toBe(EMPTY_WORDS_HASH)
      expect(await isUnchanged(body, [EMPTY_WORDS_HASH]), JSON.stringify(body)).toBe(true)
    }
  })

  it('does not count Enter pressed at the end as a change', async () => {
    const known = [await wordsHash(LETTER)]
    for (const body of [`${LETTER}<p></p>`, `${LETTER}<p><br></p>`, `${LETTER}\n`, `${LETTER}<p></p><p></p>\n`]) {
      expect(await isUnchanged(body, known), body).toBe(true)
    }
  })

  it('does not count a non-breaking space, in any of its forms, as a change', async () => {
    const plain = '<h2>Sample heading</h2><p>Example words here.</p>'
    const known = [await wordsHash(plain)]
    for (const nbsp of ['\u00a0', '&nbsp;', '&NonBreakingSpace;', '&#160;', '&#0160;', '&#00160;', '&#xa0;', '&#xA0;', '&#x00a0;']) {
      expect(await isUnchanged(`<h2>Sample heading</h2><p>Example${nbsp}words here.</p>`, known), nbsp).toBe(true)
    }
  })

  it('does not count a run of spaces made one, or a space round the letter, as a change', async () => {
    const known = [await wordsHash('<p>Example words here.</p>')]
    expect(await isUnchanged('<p>Example   words\n here.</p>', known)).toBe(true)
    expect(await isUnchanged('  <p>Example words here.</p>  ', known)).toBe(true)
  })

  it('reads a line break between two words as a space, so "a<br>b" is not "ab"', async () => {
    const joined = [await wordsHash('<p>Examplewords here.</p>')]
    expect(await isUnchanged('<p>Example<br>words here.</p>', joined)).toBe(false)
    expect(await wordsHash('<p>Example<br>words here.</p>')).toBe(await wordsHash('<p>Example words here.</p>'))
  })

  it('keeps two words either side of a line break apart, between two tags too', async () => {
    const joined = await wordsHash('<p><strong>Chess</strong><em>Club</em></p>')
    const broken = await wordsHash('<p><strong>Chess</strong><br><em>Club</em></p>')
    expect(broken).not.toBe(joined)
    expect(sameWordsForm('<p><strong>Chess</strong><br><em>Club</em></p>')).toBe('<p><strong>Chess</strong> <em>Club</em></p>')
    expect(await isUnchanged('<p><strong>Chess</strong><br><em>Club</em></p>', [joined])).toBe(false)
  })

  it('reads a paragraph of line breaks alone, or one between two blocks, as nothing', async () => {
    const known = [await wordsHash(LETTER)]
    expect(await isUnchanged(LETTER.replace('</h2>', '</h2><p><br><br></p>'), known)).toBe(true)
    expect(await isUnchanged(LETTER.replace('</h2>', '</h2><br>'), known)).toBe(true)
  })

  it('does not count a line break at the end of a paragraph, Enter pressed at the end, as a change', async () => {
    const known = [await wordsHash(LETTER)]
    const lastLine = LETTER.replace(/<\/p>$/, '<br></p>')
    expect(lastLine).not.toBe(LETTER)
    expect(await isUnchanged(lastLine, known)).toBe(true)
    expect(await isUnchanged(`${LETTER}<br>`, known)).toBe(true)
    expect(await isUnchanged(LETTER.replace(/<\/p>$/, '<br><br></p>'), known)).toBe(true)
  })

  it('counts one changed word as a change', async () => {
    const known = [await wordsHash(LETTER), EMPTY_WORDS_HASH]
    expect(await isUnchanged(LETTER.replace('More', 'Fewer'), known)).toBe(false)
    expect(await isUnchanged(LETTER.replace('two', 'three'), known)).toBe(false)
  })

  it('counts a word made bold, or a heading made a paragraph, as a change', async () => {
    const known = [await wordsHash('<p>Example words here.</p>')]
    expect(await isUnchanged('<p>Example <strong>words</strong> here.</p>', known)).toBe(false)
    expect(await isUnchanged('<h2>Example words here.</h2>', known)).toBe(false)
  })

  it('finds a built-in starter untouched equal to its own hash, and not to another\'s', async () => {
    const hashes = new Map<string, string>()
    for (const id of STARTER_IDS) hashes.set(id, await wordsHash(starterLetter(id)))
    for (const id of STARTER_IDS) {
      expect(await isUnchanged(starterLetter(id), [hashes.get(id)!]), id).toBe(true)
      expect(await isUnchanged(`${starterLetter(id)}<p><br></p>`, [hashes.get(id)!]), id).toBe(true)
    }
    expect(hashes.get('monthly')).not.toBe(hashes.get('results-and-thanks'))
    // The blank and short-notice starters hold no headings, so they are the empty letter.
    expect(hashes.get('blank')).toBe(EMPTY_WORDS_HASH)
    expect(hashes.get('short-notice')).toBe(EMPTY_WORDS_HASH)
  })

  it('finds a starter with a word written in it changed', async () => {
    const known = [await wordsHash(starterLetter('monthly'))]
    expect(await isUnchanged(starterLetter('monthly').replace('<p></p>', '<p>Example opening.</p>'), known)).toBe(false)
  })

  it('is false when no hash is given', async () => {
    expect(await isUnchanged('', [])).toBe(false)
  })

  it('normalises to the same words however the editor left the spaces', () => {
    expect(sameWordsForm('<h2>Sample</h2>\n  <p>Words&nbsp;here</p><p><br></p>\n')).toBe('<h2>Sample</h2><p>Words here</p>')
  })
})
