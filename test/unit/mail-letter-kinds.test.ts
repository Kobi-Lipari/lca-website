// test/unit/mail-letter-kinds.test.ts
//
// WS16 part 3, change A (decision 96): the Newsletter page's endpoints, the
// engine helpers and the scheduled-jobs worker serve either kind of letter,
// the newsletter or a club tournament announcement. This holds the pure
// half on its own: the kind map in domain/mail/letterKinds.ts, from a kind
// to its list and back; the parser of the ?kind= value, where no kind is
// the newsletter and anything else unknown is refused; the guard that a
// list with no sender cannot send; the words a person reads for each; and
// the held email's words for each kind. Every word here is made up.
import { describe, expect, it } from 'vitest'
import { LIST_SENDERS } from '../../domain/mail/addresses'
import { NEWSLETTER_LIST_ID, TOURNAMENTS_LIST_ID } from '../../domain/mail/lists'
import {
  DEFAULT_LETTER_KIND,
  LETTER_KINDS,
  LETTER_KIND_LISTS,
  NO_SENDER_WAITING_WORDS,
  NO_SENDER_WORDS,
  UNKNOWN_KIND_WORDS,
  kindOfList,
  listHasSender,
  parseLetterKind,
} from '../../domain/mail/letterKinds'
import { newsletterHeldEmail } from '../../functions/utils/email'

const SITE = 'https://www.louisianachess.org'
const DUE = 'Monday, January 4, 2027 at 9:00 AM'
const REASON = 'Not sent: it has no subject.'

describe('the kind map', () => {
  it('names the two kinds, the newsletter first, and no kind means the newsletter', () => {
    expect(LETTER_KINDS).toEqual(['newsletter', 'tournament'])
    expect(DEFAULT_LETTER_KIND).toBe('newsletter')
  })

  it('maps each kind to its list and each list back to its kind', () => {
    expect(LETTER_KIND_LISTS).toEqual({ newsletter: NEWSLETTER_LIST_ID, tournament: TOURNAMENTS_LIST_ID })
    expect(LETTER_KIND_LISTS.tournament).toBe('lca-tournaments')
    for (const kind of LETTER_KINDS) expect(kindOfList(LETTER_KIND_LISTS[kind])).toBe(kind)
  })

  it('knows no kind for any other list', () => {
    for (const list of ['club-example', '', 'tournaments', 'newsletter', 'LCA-NEWSLETTER']) expect(kindOfList(list), list).toBeNull()
  })
})

describe('parseLetterKind, the ?kind= value', () => {
  it('reads no value as the newsletter, so every request made before the kinds is answered as before', () => {
    expect(parseLetterKind([])).toBe('newsletter')
  })

  it('reads each kind by its own name', () => {
    expect(parseLetterKind(['newsletter'])).toBe('newsletter')
    expect(parseLetterKind(['tournament'])).toBe('tournament')
  })

  it('refuses anything else: an empty value, another word, another case, the list\'s own id, or two values', () => {
    for (const values of [[''], ['tournaments'], ['Tournament'], ['NEWSLETTER'], [' tournament'], ['lca-tournaments'], ['club'], ['newsletter', 'tournament'], ['tournament', 'tournament']]) {
      expect(parseLetterKind(values), JSON.stringify(values)).toBeNull()
    }
  })
})

describe('the sender guard', () => {
  it('answers whether a list has a sender, as LIST_SENDERS holds them', () => {
    expect(listHasSender(NEWSLETTER_LIST_ID)).toBe(true)
    expect(listHasSender('club-example')).toBe(false)
    expect(listHasSender(TOURNAMENTS_LIST_ID)).toBe(LIST_SENDERS[TOURNAMENTS_LIST_ID] !== undefined)
  })

  it('finds no sender for LCA tournament email until its sender is written (change C)', () => {
    expect(LIST_SENDERS[TOURNAMENTS_LIST_ID]).toBeUndefined()
    expect(listHasSender(TOURNAMENTS_LIST_ID)).toBe(false)
  })
})

describe('the words a person reads', () => {
  const WORDS = { UNKNOWN_KIND_WORDS, NO_SENDER_WORDS, NO_SENDER_WAITING_WORDS }

  it('are short and plain: no "we", no dash of any length but a hyphen, one or two sentences', () => {
    for (const [name, words] of Object.entries(WORDS)) {
      expect(words, name).not.toMatch(/\bwe\b|\bour\b|\bus\b/i)
      expect(words, name).not.toMatch(new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`))
      expect(words.length, name).toBeLessThan(120)
      expect(words.trim(), name).toBe(words)
      expect(words.endsWith('.'), name).toBe(true)
    }
  })

  it('name both kinds for a kind not known', () => {
    expect(UNKNOWN_KIND_WORDS).toContain('newsletter')
    expect(UNKNOWN_KIND_WORDS).toContain('tournament')
  })

  it('say that nothing was sent for a list with no sender, and that the worker tries again', () => {
    expect(NO_SENDER_WORDS).toMatch(/sender/)
    expect(NO_SENDER_WAITING_WORDS).toMatch(/^Not sent yet: /)
    expect(NO_SENDER_WAITING_WORDS).toContain('every 5 minutes')
  })
})

describe('the held email, by kind', () => {
  it('keeps the newsletter\'s words as they are when no kind is named, and when the newsletter is', () => {
    const before = newsletterHeldEmail({ siteUrl: SITE, month: 'January 2027', due: DUE, reason: REASON })
    const named = newsletterHeldEmail({ siteUrl: SITE, month: 'January 2027', due: DUE, reason: REASON, kind: 'newsletter' })
    expect(named).toEqual(before)
    expect(before.subject).toBe('The newsletter was not sent')
    expect(before.text).toContain('The newsletter for January 2027 was due on Monday, January 4, 2027 at 9:00 AM.')
  })

  it('names a tournament announcement, with the same reason, the same page and its link', () => {
    const email = newsletterHeldEmail({ siteUrl: SITE, month: 'January 2027', due: DUE, reason: REASON, kind: 'tournament' })
    expect(email.subject).toBe('The tournament announcement was not sent')
    expect(email.html).toContain('The tournament announcement was not sent')
    expect(email.text).toContain(`The tournament announcement for January 2027 was due on ${DUE}.`)
    expect(email.text).toContain(REASON)
    expect(email.text).toContain(`${SITE}/admin/newsletter`)
    expect(email.html).toContain(`${SITE}/admin/newsletter`)
    expect(email.html).toContain('Sent to each person who may send LCA tournament email.')
    expect(email.text).not.toMatch(/newsletter for|The newsletter/)
  })

  it('reads a tournament announcement with no month as the announcement alone', () => {
    const email = newsletterHeldEmail({ siteUrl: SITE, month: '  ', due: DUE, reason: REASON, kind: 'tournament' })
    expect(email.text.startsWith(`The tournament announcement was due on ${DUE}.`)).toBe(true)
  })
})
