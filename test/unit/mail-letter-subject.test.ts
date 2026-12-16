// test/unit/mail-letter-subject.test.ts
//
// The subject a letter starts with (WS16 part 3, change D), in
// domain/mail/letterSubject.ts: the newsletter's month subject as before,
// and for a club tournament announcement the event's name and its dates as
// the look's band writes them, cleaned as the subject field is and cut to
// the subject's limit on a word. Every name here is made up. Nothing here
// makes a request.
import { describe, expect, it } from 'vitest'
import { SUBJECT_MAX, newsletterIssueSaveRequestSchema } from '../../domain/contracts/newsletter'
import { factsJson, type EventFacts } from '../../domain/mail/eventFacts'
import { defaultSubject } from '../../domain/mail/letter'
import { announcementSubject, startSubject } from '../../domain/mail/letterSubject'
import { eventDates } from '../../domain/mail/tournamentLayout'

const facts = (over: Partial<EventFacts> = {}): EventFacts => ({
  v: 1,
  kind: 'tournament',
  id: 'sample-event-1',
  name: 'Sample Winter Open',
  startDate: '2027-01-09',
  endDate: '2027-01-09',
  venue: null,
  city: 'Sample City',
  organizer: null,
  registersHere: true,
  link: null,
  clubId: null,
  clubName: null,
  ...over,
})

/** Whether the subject field of a save takes `subject` as it is, trimmed to itself. */
function fieldTakes(subject: string): boolean {
  const parsed = newsletterIssueSaveRequestSchema.safeParse({ id: null, version: 0, monthLabel: 'January 2027', subject, preheader: '', bodyHtml: '' })
  return parsed.success && parsed.data.subject === subject
}

describe("an announcement's subject", () => {
  it("is the event's name and its one day, as the band writes it", () => {
    expect(announcementSubject(facts())).toBe('Sample Winter Open, Sat, Jan 9, 2027')
  })

  it('writes two days as the band does, and both years when they differ', () => {
    expect(announcementSubject(facts({ endDate: '2027-01-10' }))).toBe('Sample Winter Open, Sat, Jan 9 to Sun, Jan 10, 2027')
    expect(announcementSubject(facts({ startDate: '2026-12-31', endDate: '2027-01-01' }))).toBe('Sample Winter Open, Thu, Dec 31, 2026 to Fri, Jan 1, 2027')
    expect(announcementSubject(facts({ endDate: '2027-01-10' }))).toBe(`Sample Winter Open, ${eventDates('2027-01-09', '2027-01-10')}`)
  })

  it('cleans the name as the subject field would take it: hidden characters made spaces, spaces run together, trimmed', () => {
    const subject = announcementSubject(facts({ name: ' Sample\tWinter\u2028Open\u202e\u0007 ' }))
    expect(subject).toBe('Sample Winter Open, Sat, Jan 9, 2027')
    expect(fieldTakes(subject)).toBe(true)
  })

  it('takes every character the subject field takes, and leaves out every one it refuses', { timeout: 30_000 }, () => {
    for (let code = 0; code < 0x10000; code += 1) {
      if (code >= 0xd800 && code <= 0xdfff) continue
      const ch = String.fromCharCode(code)
      const subject = announcementSubject(facts({ name: `Sample${ch}Open` }))
      expect(fieldTakes(subject), code.toString(16)).toBe(true)
      if (fieldTakes(`Sample${ch}Open`)) expect(subject, code.toString(16)).toBe(`Sample${ch}Open, Sat, Jan 9, 2027`.replace(/\s+/g, ' '))
    }
  })

  it('cuts a long name on a word so the subject keeps its dates and fits the subject field, never over its limit', () => {
    const name = Array.from({ length: 60 }, (_, i) => `Sample${i}`).join(' ')
    const subject = announcementSubject(facts({ name, endDate: '2027-01-10' }))
    expect(subject.length).toBeLessThanOrEqual(SUBJECT_MAX)
    expect(subject.endsWith(', Sat, Jan 9 to Sun, Jan 10, 2027')).toBe(true)
    const kept = subject.slice(0, subject.indexOf(', Sat'))
    expect(name.startsWith(kept)).toBe(true)
    expect(name.charAt(kept.length)).toBe(' ')
    expect(fieldTakes(subject)).toBe(true)
  })

  it('cuts a name with no space at the limit, never leaving half of a character of two parts', () => {
    const tail = ', Sat, Jan 9, 2027'
    const plain = announcementSubject(facts({ name: 'a'.repeat(400) }))
    expect(plain).toBe(`${'a'.repeat(SUBJECT_MAX - tail.length)}${tail}`)
    const pairs = announcementSubject(facts({ name: '\u{1F3C6}'.repeat(200) }))
    expect(pairs.length).toBeLessThanOrEqual(SUBJECT_MAX)
    expect(pairs.endsWith(tail)).toBe(true)
    expect(/[\ud800-\udbff](?![\udc00-\udfff])/.test(pairs)).toBe(false)
    expect(fieldTakes(pairs)).toBe(true)
  })

  it('drops a comma or a space the cut leaves at the end of the name', () => {
    const tail = ', Sat, Jan 9, 2027'
    const room = SUBJECT_MAX - tail.length
    const name = `${'a'.repeat(room - 2)}, Sample`
    expect(announcementSubject(facts({ name }))).toBe(`${'a'.repeat(room - 2)}${tail}`)
  })
})

describe('the subject a Start gives, one rule for the kind and the stored facts', () => {
  it("is the month's subject for the newsletter, as before, whatever facts are given", () => {
    expect(startSubject('newsletter', 'January 2027', null)).toBe(defaultSubject('January 2027'))
    expect(startSubject('newsletter', '  January   2027 ', factsJson(facts()))).toBe(defaultSubject('January 2027'))
    expect(startSubject('newsletter', '', null)).toBe('LCA Newsletter')
  })

  it("is the event's for an announcement, whatever the month", () => {
    expect(startSubject('tournament', 'January 2027', factsJson(facts()))).toBe('Sample Winter Open, Sat, Jan 9, 2027')
    expect(startSubject('tournament', '', factsJson(facts()))).toBe('Sample Winter Open, Sat, Jan 9, 2027')
  })

  it('is empty for an announcement with no facts, or facts that cannot be used', () => {
    expect(startSubject('tournament', 'January 2027', null)).toBe('')
    expect(startSubject('tournament', 'January 2027', 'not facts')).toBe('')
    expect(startSubject('tournament', 'January 2027', factsJson(facts({ endDate: '2027-01-08' })))).toBe('')
  })
})
