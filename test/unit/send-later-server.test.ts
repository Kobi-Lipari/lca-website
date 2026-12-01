// test/unit/send-later-server.test.ts
//
// The pure parts of sending the newsletter later on the server
// (ws16-sending-next.md, Part 1):
// - who may send, one rule (rule 20): listMailerAnswer over plain facts, in
//   the order requireListMailer has always asked, which the worker will ask
//   of the person who scheduled a letter;
// - a time in words, read in Central, as the refusals name it: sendAtWords,
//   and the refusals of a start, a save and Group email's tab, which follow
//   the site's rules (a weekday on every date, "9:00 AM", no "we", no dash);
// - the stored choice of who a letter goes to, written and read back, with
//   who added its typed addresses (K's decision 91).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CLOSE_MINUTES, CLOSE_MODIFIER, HELD_WORDS, centralDayTime, sendAtWords } from '../../domain/mail/sendLater'
import { OBSERVER_ROLES } from '../../functions/utils/auth'
import { closedForChanges, scheduledWhileStarting, SENDING_WHILE_STARTING } from '../../functions/utils/mail/issues'
import { listMailerAnswer, maySendNewsletter, type ListMailerFacts } from '../../functions/utils/mail/listMailers'
import {
  choiceJson,
  EXTRAS_ADDER_MAY_NOT,
  NOT_SCHEDULED,
  parseChoice,
  SENDING_WHILE_SCHEDULING,
  tabWhileScheduled,
} from '../../functions/utils/mail/schedule'
import * as schedule from '../../functions/utils/mail/schedule'

describe('who may send the newsletter, one rule', () => {
  const facts = (over: Partial<ListMailerFacts>): ListMailerFacts => ({ role: 'member', president: false, mediaManager: false, listsOn: true, ...over })

  it('lets in an LCA admin, the President seat\'s holder whatever their role, and the Media manager seat\'s holder while the list is on', () => {
    expect(listMailerAnswer(facts({ role: 'lca_admin' }))).toBe('lca_admin')
    expect(listMailerAnswer(facts({ role: 'lca_admin', listsOn: false }))).toBe('lca_admin')
    expect(listMailerAnswer(facts({ role: 'lca_observer', president: true }))).toBe('president')
    expect(listMailerAnswer(facts({ role: 'member', president: true, listsOn: false }))).toBe('president')
    expect(listMailerAnswer(facts({ role: 'lca_officer', mediaManager: true }))).toBe('media_manager')
    expect(listMailerAnswer(facts({ role: 'member', mediaManager: true }))).toBe('media_manager')
  })

  it('refuses everyone else as the guard does: LIST_MAILERS_ONLY, or Forbidden for anyone but an observer while the list is off', () => {
    expect(listMailerAnswer(facts({ role: 'lca_observer', mediaManager: true, listsOn: false }))).toBe('list_mailers_only')
    expect(listMailerAnswer(facts({ role: 'lca_officer', listsOn: false }))).toBe('list_mailers_only')
    expect(listMailerAnswer(facts({ role: 'club_rep', listsOn: false }))).toBe('forbidden')
    expect(listMailerAnswer(facts({ role: 'club_rep' }))).toBe('list_mailers_only')
    expect(listMailerAnswer(facts({ role: 'lca_observer' }))).toBe('list_mailers_only')
  })

  it('counts an LCA admin as one who sends as themselves, never as the media manager', () => {
    expect(listMailerAnswer(facts({ role: 'lca_admin', mediaManager: true }))).toBe('lca_admin')
    for (const standing of ['lca_admin', 'president', 'media_manager'] as const) expect(maySendNewsletter(standing)).toBe(true)
    for (const standing of ['list_mailers_only', 'forbidden'] as const) expect(maySendNewsletter(standing)).toBe(false)
  })
})

describe('a time in words', () => {
  it('reads send_at in Central, with its weekday and the time it closes for changes', () => {
    expect(sendAtWords('2027-01-04 15:00:00')).toEqual({ when: 'Monday, January 4, 2027 at 9:00 AM', time: '9:00 AM', closes: '8:50 AM' })
    // Late on a Sunday evening in Central is Monday in UTC; the words keep Central's day.
    expect(sendAtWords('2027-07-05 01:30:00')).toEqual({ when: 'Sunday, July 4, 2027 at 8:30 PM', time: '8:30 PM', closes: '8:20 PM' })
    // Ten minutes before midnight's hour closes the day before.
    expect(sendAtWords('2027-01-04 06:05:00')?.closes).toBe('11:55 PM')
    expect(sendAtWords('2027-01-04T15:00:00Z')).toBeNull()
    expect(CLOSE_MINUTES).toBe(10)
    expect(CLOSE_MODIFIER).toBe('+10 minutes')
  })

  it('writes each refusal by the site\'s rules', () => {
    const all = [
      scheduledWhileStarting('2027-01-04 15:00:00', 'Player One'),
      scheduledWhileStarting('2027-01-04 15:00:00', null),
      closedForChanges('2027-01-04 15:00:00'),
      tabWhileScheduled('2027-01-04 15:00:00'),
      SENDING_WHILE_STARTING,
      SENDING_WHILE_SCHEDULING,
      NOT_SCHEDULED,
      EXTRAS_ADDER_MAY_NOT,
    ]
    expect(all[0]).toBe('Player One scheduled the newsletter\'s letter for Monday, January 4, 2027 at 9:00 AM, so no new letter was started. To start another, choose "Do not send it" on that letter first.')
    expect(all[1]).toMatch(/^The newsletter's letter is scheduled for Monday, January 4, 2027 at 9:00 AM, so no new letter/)
    expect(all[2]).toBe('This letter goes on Monday, January 4, 2027 at 9:00 AM and closed for changes at 8:50 AM, so your words were not saved. To change it, change the time or choose "Do not send it".')
    expect(all[3]).toContain('scheduled for Monday, January 4, 2027 at 9:00 AM')
    for (const words of all) {
      expect(words, words).not.toMatch(/\bwe\b|\bour\b|\bus\b/i)
      expect(words, words).not.toMatch(/[\u2010-\u2015-]/)
      expect(words, words).not.toMatch(/\bUSCF\b|\d:\d\d(?! [AP]M)/)
    }
  })
})

describe('the stored choice', () => {
  it('reads back what it writes, and nothing else', () => {
    const choice = { alsoEnded: true, extras: ['first.sample@example.org'], extrasBy: 'member-sample-1' }
    expect(parseChoice(choiceJson(choice))).toEqual(choice)
    expect(parseChoice(choiceJson({ alsoEnded: false, extras: [] }))).toEqual({ alsoEnded: false, extras: [], extrasBy: null })
    for (const text of [null, undefined, '', 'not json', '[]', '{"alsoEnded":"yes","extras":[]}', '{"alsoEnded":true,"extras":[3]}', '{"alsoEnded":true}']) {
      expect(parseChoice(text), String(text)).toBeNull()
    }
  })
})

describe('the one list of observers, and the agreed number', () => {
  const read = (path: string) => readFileSync(join(__dirname, '../..', path), 'utf8')

  it('takes the observer roles from the one list the guard reads, never a copy', () => {
    const rule = read('functions/utils/mail/listMailers.ts')
    expect(rule).toMatch(/import \{ OBSERVER_ROLES \} from '\.\.\/admin\/observerRoles'/)
    expect(rule).not.toMatch(/\['lca_observer', 'lca_officer'\]/)
    expect(OBSERVER_ROLES).toEqual(['lca_observer', 'lca_officer'])
    for (const role of OBSERVER_ROLES) expect(listMailerAnswer({ role, president: false, mediaManager: false, listsOn: false })).toBe('list_mailers_only')
  })

  it('says the number 0074 was agreed with the clubs stream on Tuesday, December 1, 2026, in the file and the README', () => {
    const sentence = 'The number 0074 was agreed with the clubs stream on Tuesday, December 1, 2026.'
    expect(read('migrations/0074_send_later.sql').replace(/\n-- /g, ' ')).toContain(sentence)
    expect(read('migrations/README.md').replace(/\s+/g, ' ')).toContain(sentence)
  })
})

describe('a time in Central, as the activity rows carry it', () => {
  it('gives the Central day and time of a send_at text', () => {
    expect(centralDayTime('2027-02-02 00:15:00')).toEqual({ day: '2027-02-01', time: '18:15' })
    expect(centralDayTime('2027-07-04 14:00:00')).toEqual({ day: '2027-07-04', time: '09:00' })
    expect(centralDayTime('not a time')).toBeNull()
  })
})

describe('who added the typed addresses (K\'s decision 91)', () => {
  it('keeps who added them in the stored choice, and reads a choice stored without it as nobody', () => {
    expect(JSON.parse(choiceJson({ alsoEnded: false, extras: ['first.sample@example.org'], extrasBy: 'member-sample-1' }))).toEqual({
      alsoEnded: false,
      extras: ['first.sample@example.org'],
      extrasBy: 'member-sample-1',
    })
    // A letter scheduled before the person who added them was kept: its addresses count as nobody's, so not allowed.
    expect(parseChoice('{"alsoEnded":false,"extras":["first.sample@example.org"]}')).toEqual({ alsoEnded: false, extras: ['first.sample@example.org'], extrasBy: null })
    expect(parseChoice('{"alsoEnded":false,"extras":[],"extrasBy":7}')).toEqual({ alsoEnded: false, extras: [], extrasBy: null })
  })

  it('no longer refuses a time to the media manager for the addresses alone', () => {
    expect('STORED_EXTRAS_ADMINS_ONLY' in schedule).toBe(false)
  })

  it('says a held letter\'s reason in words about the person who added the addresses, never the one who scheduled it', () => {
    expect(HELD_WORDS.extrasNotAllowed).toBe('Not sent: it also goes to extra addresses, and the person who added them is no longer an LCA admin or the president.')
    expect(HELD_WORDS.extrasNotAllowed).not.toMatch(/scheduled|media manager/i)
    expect(EXTRAS_ADDER_MAY_NOT).toMatch(/the person who added them is no longer an LCA admin or the president/)
  })
})
