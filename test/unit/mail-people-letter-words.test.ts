// test/unit/mail-people-letter-words.test.ts
//
// The letter to chosen people's rules that need no screen (src/areas/admin/mail/peopleLetter.ts): the send list, who it
// goes to in one line, what holds a send or a test back, and a picked Central day and time made the sendAt the server
// takes, refused in the server's own words. Every address here is made up.
import { describe, expect, it } from 'vitest'
import { checkSendAt } from '@domain/mail/sendLater'
import { hasWords, isTyped, pickedTime, sendHeldWords, sendList, testHeldWords, whoWords } from '@/areas/admin/mail/peopleLetter'

/** Friday, December 4, 2026, 4:00 PM Central. */
const NOW = Date.parse('2026-12-04T22:00:00Z')

describe('the send list', () => {
  it('puts the members first, then each typed address that is not a member\'s', () => {
    const list = sendList([{ id: 'member-two', email: 'player.two@example.org', full_name: 'Player Two' }], ['player.two@example.org', 'guest@example.org'])
    expect(list.map((r) => [r.id, isTyped(r)])).toEqual([['member-two', false], ['ext:guest@example.org', true]])
  })
})

describe('who it goes to', () => {
  it('names members and typed addresses, each with its number', () => {
    expect(whoWords(1, 0)).toBe('1 member picked by name')
    expect(whoWords(3, 2)).toBe('3 members picked by name and 2 typed addresses')
    expect(whoWords(0, 1)).toBe('1 typed address')
    expect(whoWords(0, 0)).toBe('Nobody yet')
  })
})

describe('what holds it back', () => {
  it('says what is missing before Review and send asks', () => {
    expect(sendHeldWords('', '<p></p>', 0)).toBe('Add a subject and write the letter before sending.')
    expect(sendHeldWords('Sample', '<p></p>', 1)).toBe('Write the letter before sending.')
    expect(sendHeldWords(' ', '<p>Words</p>', 1)).toBe('Add a subject before sending.')
    expect(sendHeldWords('Sample', '<p>Words</p>', 0)).toBe('Add at least one person in To before sending.')
    expect(sendHeldWords('Sample', '<p>Words</p>', 1)).toBeNull()
  })

  it('says what is missing before a test', () => {
    expect(testHeldWords('', '<p>Words</p>', 'sender@example.org')).toBe('Add a subject and write the letter before sending a test.')
    expect(testHeldWords('Sample', '<p>Words</p>', '')).toBe('Your account has no email address, so no test can be sent.')
    expect(testHeldWords('Sample', '<p>Words</p>', 'sender@example.org')).toBeNull()
  })

  it('counts a line alone as words, and an empty paragraph as none', () => {
    expect(hasWords('<p></p>')).toBe(false)
    expect(hasWords('<p>&nbsp;</p>')).toBe(false)
    expect(hasWords('<hr><p></p>')).toBe(true)
  })
})

describe('a picked Central day and time', () => {
  it('is send_at\'s text in UTC, as the server checks it', () => {
    const picked = pickedTime('2026-12-15', '19:00', NOW)
    expect(picked).toEqual({ ok: true, sendAt: '2026-12-16 01:00:00' })
    expect(checkSendAt(picked.ok ? picked.sendAt : '', NOW).ok).toBe(true)
  })

  it('is refused in the server\'s own words when too soon, too far, past or not a day', () => {
    expect(pickedTime('2026-12-04', '16:05', NOW)).toEqual({ ok: false, words: 'Friday, December 4, 2026 at 4:05 PM is too soon. Pick a time more than 10 minutes from now.' })
    expect(pickedTime('2027-12-15', '19:00', NOW)).toEqual({ ok: false, words: 'Wednesday, December 15, 2027 at 7:00 PM is more than a year away. Pick a time within a year.' })
    expect(pickedTime('2026-12-03', '19:00', NOW)).toEqual({ ok: false, words: 'Thursday, December 3, 2026 at 7:00 PM has already passed. Pick a later time.' })
    expect(pickedTime('2026-02-30', '19:00', NOW)).toEqual({ ok: false, words: 'There is no February 30, 2026. Pick another day.' })
  })
})
