// test/unit/admin-newsletter-kind-words.test.ts
//
// The Newsletter page's words by kind (WS16 part 3, change E,
// src/areas/admin/newsletter/kindWords.ts) and its one subject rule:
// - every newsletter entry is the words the page wrote before the kinds,
//   written out here as they were, and the constants the page still exports
//   for them agree;
// - the tournament kind's entries name no newsletter, and keep the copy
//   rules: no "we", no em or en dash;
// - untouchedSubject is the server's startSubject for both kinds, and the
//   page's holdsWords agrees with the server's holdsWords
//   (functions/utils/mail/issues.ts) for both kinds over the same letters.
// Every name, word and number here is made up.
import { describe, expect, it } from 'vitest'
import { defaultSubject } from '@domain/mail/letter'
import { announcementSubject, startSubject } from '@domain/mail/letterSubject'
import { holdsWords as serverHoldsWords, starterLetter } from '../../functions/utils/mail/issues'
import { KIND_WORDS, NEWSLETTER_KIND_WORDS, TOURNAMENT_KIND_WORDS, untouchedSubject } from '@/areas/admin/newsletter/kindWords'
import { SAME_AS_LAST, SAME_AS_LAST_LATER, SENT_RECENTLY, keptLine } from '@/areas/admin/newsletter/laterWords'
import { sentWords } from '@/areas/admin/newsletter/useSend'
import { holdsWords } from '@/areas/admin/newsletter/useIssue'
import { ALREADY_SENDING, NOBODY_ON_THE_LIST, WAITS_FOR_SES } from '@domain/mail/newsletterWords'

/** The newsletter's words as the page wrote them on main before the kinds, one by one. */
const AS_BEFORE: Record<string, string> = {
  pageTitle: 'Admin · Newsletter',
  heading: 'Newsletter',
  startNotFound: 'That newsletter could not be found, so no letter was started.',
  sendFailed: 'The newsletter could not be sent. Try again in a moment.',
  stopTitle: 'Stop the newsletter?',
  list: 'the LCA newsletter list',
  List: 'The LCA newsletter list',
  turnedOff: 'who turned the newsletter off',
  cannotTakeBack: 'A sent newsletter cannot be taken back.',
  sameAsLast: 'This letter has the same words as the last newsletter sent.',
  sameAsLastLater: 'This letter has the same words as the last newsletter sent. If its words are not changed by 10 minutes before its time, it will not be sent.',
  sentRecently: 'Another newsletter went out in the last 12 hours.',
  sentOne: 'sent a newsletter',
  lastLetters: 'Your last newsletters',
  readingLast: 'Reading your last newsletters...',
  lastUnread: 'Your last newsletters could not be read.',
  keptUnder: 'Your words are kept under Your last newsletters.',
  blankLine: "Just the month's band and an empty page.",
  jump: 'In this issue',
}

const FACTS = {
  v: 1, kind: 'tournament', id: 'sample-event-1', name: 'Sample Winter Open', startDate: '2027-01-09', endDate: '2027-01-10', venue: null,
  city: 'Sample City', organizer: null, registersHere: true, link: null, clubId: 'sample-club-1', clubName: 'Example Chess Club',
} as const
const MONTH = 'December 2026'
/** An en dash or an em dash, written by code so that this file holds neither. */
const DASHES = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`)

describe('the newsletter\'s words, each as the page wrote it before the kinds', () => {
  it.each(Object.entries(AS_BEFORE))('%s', (key, words) => {
    expect(NEWSLETTER_KIND_WORDS[key as keyof typeof NEWSLETTER_KIND_WORDS]).toBe(words)
  })

  it('agrees with the constants the page still exports and the server\'s words it showed', () => {
    expect(NEWSLETTER_KIND_WORDS.sameAsLast).toBe(SAME_AS_LAST)
    expect(NEWSLETTER_KIND_WORDS.sameAsLastLater).toBe(SAME_AS_LAST_LATER)
    expect(NEWSLETTER_KIND_WORDS.sentRecently).toBe(SENT_RECENTLY)
    expect(NEWSLETTER_KIND_WORDS.alreadySending).toBe(ALREADY_SENDING)
    expect(NEWSLETTER_KIND_WORDS.nobodyOnList).toBe(NOBODY_ON_THE_LIST)
    expect(NEWSLETTER_KIND_WORDS.waitsForSes).toBe(WAITS_FOR_SES)
    expect(NEWSLETTER_KIND_WORDS.people(1)).toBe('1 member')
    expect(NEWSLETTER_KIND_WORDS.people(1155)).toBe('1,155 members')
  })

  it('leaves the plain functions\' words for the newsletter as they were when no kind is given', () => {
    expect(keptLine(155, false, 0, true)).toBe('155 on the LCA newsletter list')
    expect(keptLine(155, true, 2, false)).toBe('155 on the list, plus past members and 2 typed addresses')
    expect(sentWords({ sentCount: 0, totalRecipients: 5 })).toBe('The newsletter could not be sent. Try again in a moment.')
  })
})

describe('the tournament kind\'s words', () => {
  it('has an entry for every one of the newsletter\'s, and names no newsletter', () => {
    expect(Object.keys(TOURNAMENT_KIND_WORDS).sort()).toEqual(Object.keys(NEWSLETTER_KIND_WORDS).sort())
    for (const [key, words] of Object.entries(TOURNAMENT_KIND_WORDS)) {
      if (typeof words !== 'string' || key === 'kind') continue
      expect(words.toLowerCase(), key).not.toContain('newsletter')
      expect(words, key).not.toMatch(/\bwe\b/i)
      expect(words, key).not.toMatch(DASHES)
    }
    expect(TOURNAMENT_KIND_WORDS.people(1)).toBe('1 person')
    expect(TOURNAMENT_KIND_WORDS.people(8)).toBe('8 people')
    expect(keptLine(8, false, 0, true, TOURNAMENT_KIND_WORDS)).toBe('8 on the LCA tournament email list')
    expect(sentWords({ sentCount: 0, totalRecipients: 5 }, TOURNAMENT_KIND_WORDS)).toBe('The tournament announcement could not be sent. Try again in a moment.')
    expect(KIND_WORDS.tournament).toBe(TOURNAMENT_KIND_WORDS)
    expect(KIND_WORDS.newsletter).toBe(NEWSLETTER_KIND_WORDS)
  })
})

describe('the one subject rule, and holdsWords by kind', () => {
  it('is startSubject itself for both kinds', () => {
    expect(untouchedSubject('newsletter', MONTH, null)).toBe(defaultSubject(MONTH))
    expect(untouchedSubject('newsletter', MONTH, FACTS)).toBe(defaultSubject(MONTH))
    expect(untouchedSubject('tournament', MONTH, FACTS)).toBe(announcementSubject(FACTS))
    expect(untouchedSubject('tournament', MONTH, FACTS)).toBe(startSubject('tournament', MONTH, JSON.stringify(FACTS)))
    expect(untouchedSubject('tournament', MONTH, FACTS)).toBe('Sample Winter Open, Sat, Jan 9 to Sun, Jan 10, 2027')
    expect(untouchedSubject('tournament', MONTH, null)).toBe('')
    expect(untouchedSubject('tournament', MONTH, { ...FACTS, startDate: 'not a day' })).toBe('')
  })

  it('agrees with the server\'s holdsWords for both kinds, over the same letters', () => {
    const subjects = ['', defaultSubject(MONTH), announcementSubject(FACTS), 'Sample subject of our own', `  ${announcementSubject(FACTS)}`]
    const bodies = ['', '<p></p>', starterLetter('club-tournament'), starterLetter('monthly'), '<h2>The details</h2><p>Sample words</p>']
    for (const kind of ['newsletter', 'tournament'] as const) {
      for (const subject of subjects) {
        for (const bodyHtml of bodies) {
          for (const preheader of ['', 'Sample preview line']) {
            const letter = { monthLabel: MONTH, subject, preheader, bodyHtml }
            // The server compares the subject as the page saves it: trimmed.
            const server = serverHoldsWords({ ...letter, subject: subject.trim(), kind, eventJson: kind === 'tournament' ? JSON.stringify(FACTS) : null })
            expect(holdsWords(letter, kind, kind === 'tournament' ? FACTS : null), `${kind} ${JSON.stringify(letter)}`).toBe(server)
          }
        }
      }
    }
  })

  it('reads an announcement\'s untouched subject as no words, and the newsletter\'s month subject on an announcement as words', () => {
    const base = { monthLabel: MONTH, preheader: '', bodyHtml: starterLetter('club-tournament') }
    expect(holdsWords({ ...base, subject: announcementSubject(FACTS) }, 'tournament', FACTS)).toBe(false)
    expect(holdsWords({ ...base, subject: defaultSubject(MONTH) }, 'tournament', FACTS)).toBe(true)
    expect(holdsWords({ ...base, subject: defaultSubject(MONTH) })).toBe(false)
  })
})
