// test/unit/redesign-status-ws16-p3-d.test.ts
//
// REDESIGN_STATUS.md records WS16 part 3's change D: the tournament starter
// and the events to announce. Light, as change C's record test is, this file
// reads only this block, from its heading to the next heading. Pinned: the
// place, once, after change C and before the WS16 decisions; the bold names
// of its bullets, in order; that every file it names is in the tree; the
// claims that keep the record and the code from drifting, each read from the
// source: the starter and its headings, the starters by kind, the subject's
// form, the words a person reads, the read's limits, the switch still off,
// the handler count and the worker's two sizes against the guard; and the
// plain-language rules over what the block wrote, among them that no person
// is spoken of by title or initial and a decision is named by its number. Its date is the commit's day.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { collectRoutes } from './routes'
import { SUBJECT_MAX } from '../../domain/contracts/newsletter'
import { LCA_LISTING_WORDS, type EventFacts } from '../../domain/mail/eventFacts'
import { ANNOUNCEMENT_HELD_WORDS, ANNOUNCEMENT_SEND_WORDS } from '../../domain/mail/sendLater'
import { NEWSLETTER_STARTERS, STARTERS, STARTER_IDS, TOURNAMENT_STARTERS } from '../../domain/mail/letter'
import { STARTER_OTHER_KIND_WORDS } from '../../domain/mail/letterKinds'
import { announcementSubject } from '../../domain/mail/letterSubject'
import { EVENTS_AHEAD_DAYS, EVENTS_MAX, EVENTS_NEWSLETTER_WORDS, EVENT_FULL_NOTE } from '../../functions/utils/mail/eventsToAnnounce'

const ROOT = resolve(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')
const status = read('docs/history/REDESIGN_STATUS-2026-11-18.md')

/** An en dash or an em dash, written by code so that this file holds neither. */
const DASHES = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`)
/** The working words a record does not use, in the plural as well, and the two words that name a person's role in the work. */
const BANNED = new RegExp(`\\b(${['sli' + 'ce', 'buil' + 'der', 'sco' + 'ut', 'plan' + 'ner', 'recor' + 'der', 'mani' + 'fest', 'sub' + 'agent', 'work' + 'flow', 'revie' + 'wer', 'tes' + 'ter', 'age' + 'nt', 'mod' + 'el'].join('|')})s?\\b|${'the ' + 'lead'}`, 'i')
/** The tools a record must not mention, split up so that this file does not mention them either. */
const TOOLS = new RegExp(`\\b(${['cla' + 'ude', 'anthr' + 'opic', 'chat' + 'gpt', 'open' + 'ai', 'copi' + 'lot', 'gem' + 'ini', 'l' + 'lm', 'A' + 'I-generated', 'generated ' + 'with', 'co-' + 'authored'].join('|')})\\b`, 'i')
/** An assistant named, or a line about how the words came to be. */
const ASSISTANT = new RegExp(`\\b(?:${'assis' + 'tant'}|${'gener' + 'ated'}|${'wri' + 'tten by'}|${'sess' + 'ion'})\\b`, 'i')
/** The two letters on their own. */
const BARE = new RegExp(`\\b${'A' + 'I'}\\b`)
/** US Chess's old initials, put together so that this file does not hold them. */
const OLD_INITIALS = new RegExp(`\\b${'US' + 'CF'}\\b`)
/** What a draft would hold before its figures were filled in. */
const UNFILLED = new RegExp(`${'_' + '_'}|\\{[A-Z_0-9]+\\}|${'T' + 'BD'}|${'to be ' + 'measured'}|${'\\(to ' + 'write\\)'}`)
/** The one capital letter that would stand for a person's name, written by code so that this file holds it nowhere. */
const INITIAL = String.fromCharCode(75)
/** A person spoken of from outside, by a title or by that lone capital used as a name; a decision is named by its number. */
const SPOKEN_OF = new RegExp(`\\b[Tt]he [Oo]${'wn' + 'er'}\\b|\\b${INITIAL}\\b|\\b${INITIAL}'s\\b`)
/** The words that would give a person a pronoun. */
const PRONOUN = /\b(?:he|his|him|she|her|hers)\b/i
/** A time on a 24-hour clock. */
const HOURS_24 = /\b(?:1[3-9]|2[0-3]):[0-5]\d\b/
/** UTC, which this block does not use: its times are Central. */
const UTC = /\bUTC\b/
/** A web address, which the record gives no longer than its site's name. */
const ADDRESS = /https?:\/\/|www\.|@[a-z0-9-]+\.[a-z]/i
/** A day named with its month, and the weekday that must stand in front of it. */
const DAY = /\b(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}\b/g
const WEEKDAY = /\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), $/
/** The words "we" and "our", which the record does not use. */
const WE = /\b(?:we|our)\b/i

const between = (text: string, from: string, to: string) => {
  const start = text.indexOf(from)
  if (start < 0) return ''
  const end = text.indexOf(to, start + from.length)
  return text.slice(start, end < 0 ? undefined : end)
}
/** Text with what sits in backticks taken out, since code is not prose. */
const proseOf = (text: string) => text.replace(/`[^`\n]*`/g, '``')
/** Prose with what sits in double quotes taken out, since a quote keeps its speaker's words. */
const ownWordsOf = (text: string) => proseOf(text).replace(/"[^"\n]*"/g, '""')

const BEFORE = "#### WS16 part 3, change C: the tournament announcement's look and sender"
const BLOCK = '#### WS16 part 3, change D: the tournament starter and the events to announce'
const AFTER = '### WS16 decisions'
/** This block: from its heading to the next heading of any level. */
const block = status.includes(`\n${BLOCK}\n`) ? between(status.slice(status.indexOf(`\n${BLOCK}\n`) + 1), BLOCK, '\n#') : ''
/** The opening paragraphs, before the first bullet. */
const opening = between(block, `${BLOCK}\n`, '\n- **')
/** One bullet of the block, by its bold name, to the next bullet. */
const bullet = (name: string) => between(block, `\n- **${name}**`, '\n- **')

const NAMES = [
  'The starter.', 'The starters by kind.', 'The subject.', 'The events read.', 'Its limits.', 'Agreement with Start.', 'Only tested.', 'The switch.',
  "The worker's size.", 'What it waits for.', 'Judgement calls.', 'Files.', 'Tests.', 'The way back.',
]

/** The handler files under functions/api, as test/unit/routes.test.ts counts them. */
const handlerFiles = () => collectRoutes(join(ROOT, 'functions')).map((s) => s.join('/')).filter((r) => r.startsWith('api/'))

const facts = (over: Partial<EventFacts>): EventFacts => ({
  v: 1, kind: 'tournament', id: 'sample', name: 'Sample Winter Open', startDate: '2027-01-09', endDate: '2027-01-09', venue: null, city: null,
  organizer: null, registersHere: true, link: null, clubId: null, clubName: null, ...over,
})

describe('REDESIGN_STATUS.md, WS16 part 3, change D: its place and its parts', () => {
  it('sits once, inside WS16, after change C and before the WS16 decisions', () => {
    expect(block).not.toBe('')
    expect(status.split(`\n${BLOCK}\n`)).toHaveLength(2)
    const before = status.indexOf(`\n${BEFORE}\n`)
    const at = status.indexOf(`\n${BLOCK}\n`)
    const after = status.indexOf(`\n${AFTER}\n`)
    expect(before).toBeGreaterThan(0)
    expect(at).toBeGreaterThan(before)
    expect(after).toBeGreaterThan(at)
    expect(status.slice(before, at)).not.toContain('\n### ')
    expect(status.slice(status.indexOf('\n## WS16: Mail') + 1, at)).not.toMatch(/\n## /)
  })

  it('gives its plan, its decisions, and where the changes stand', () => {
    for (const piece of [
      '`docs/redesign/ws16-p3-plan.md`', '`redesign/docs-phase2`', 'decisions 40 and 96', 'decision 96 (3)', 'pull requests 169, 171 and 174',
      'change D waits in a draft pull request, switched off', 'changes E to G are not built', 'No migration, no new handler file',
    ]) {
      expect(opening, piece).toContain(piece)
    }
  })

  it('has the bullets it names, in order, once each', () => {
    const found = [...block.matchAll(/\n- \*\*([^*]+)\*\*/g)].map((m) => m[1])
    expect(found).toEqual(NAMES)
  })

  it('names only files that are in the tree', () => {
    const named = [...block.matchAll(/`((?:functions|domain|workers|test|src|migrations|drizzle|docs)\/[^`]+?\.(?:ts|tsx|md|sql|json|html))`/g)].map((m) => m[1]).filter((f) => !f.startsWith('docs/'))
    expect(named.length).toBeGreaterThan(20)
    for (const file of named) expect(existsSync(join(ROOT, file)), file).toBe(true)
  })

  it("is dated by the commit's day, with its weekday", () => {
    expect(block).toContain('This block, dated Wednesday, December 2, 2026, records change D of part 3')
    expect(block).toContain('`1b08ab7`')
    expect(block).toContain('moved onto `2078432`, pull request 176, before its first commit')
    expect(opening).toContain('Its first round of mends, after two reviews, was made on Wednesday, December 2, 2026')
    expect(opening).toContain('and its second on Wednesday, December 2, 2026')
    expect(bullet('Agreement with Start.')).toContain("read from the facts' kind, never from the shape of the row")
    expect(read('domain/mail/eventFacts.ts')).toContain("if (facts.kind === 'listing') {")
    expect(block).toContain('`redesign/ws16-p3-d-starter`')
  })
})

describe('REDESIGN_STATUS.md, WS16 part 3, change D: the claims, read from the code', () => {
  it('names the starter and its headings as the code writes them', () => {
    const starter = bullet('The starter.')
    expect(STARTER_IDS[STARTER_IDS.length - 1]).toBe('club-tournament')
    expect(starter).toContain(`"${STARTERS['club-tournament'].name}"`)
    expect(starter).toContain(STARTERS['club-tournament'].headings.map((h) => `"${h}"`).join(', '))
    expect(starter).toContain('`untouchedStarter` and `startedHashes` loop every starter')
    expect(read('functions/utils/mail/issues.ts')).toContain('return STARTER_IDS.some((id) => form === dropEditorForm(starterLetter(id)))')
    expect(read('functions/utils/mail/schedule.ts')).toContain('STARTER_IDS.map((id) => wordsHash(starterLetter(id)))')
  })

  it('gives the starters by kind as the map makes them, and the refusal\'s words', () => {
    expect(NEWSLETTER_STARTERS).toEqual(['blank', 'monthly', 'results-and-thanks', 'short-notice'])
    expect(TOURNAMENT_STARTERS).toEqual(['blank', 'club-tournament'])
    const kinds = bullet('The starters by kind.')
    expect(kinds).toContain('the newsletter keeps exactly its four, in their order')
    expect(kinds).toContain('the blank letter and `club-tournament` alone')
    expect(kinds).toContain(`"${STARTER_OTHER_KIND_WORDS}"`)
    expect(read('src/areas/admin/newsletter/TemplateChooser.tsx')).toContain("NEWSLETTER_STARTERS.filter((id) => id !== 'blank')")
  })

  it('writes the subject\'s two forms as the rule makes them, and its limit', () => {
    const subject = bullet('The subject.')
    expect(subject).toContain(`"${announcementSubject(facts({}))}"`)
    expect(subject).toContain(`"${announcementSubject(facts({ endDate: '2027-01-10' }))}"`)
    expect(subject).toContain(`subject's ${SUBJECT_MAX} characters`)
    expect(subject).toContain('`holdsWords` in `functions/utils/mail/issues.ts` compares')
    expect(subject).toContain('moves the subject on only while it is the one a Start gave for the old details')
    expect(read('functions/api/admin/mail/newsletter/issue.ts')).toContain("if (subject === startSubject('tournament', save.monthLabel, event.event_json))")
    for (const piece of ['about line 412', '`src/areas/admin/newsletter/TemplateChooser.tsx` 245', '`src/pages/AdminNewsletterPage.tsx` 803', "are change E's"]) expect(subject, piece).toContain(piece)
  })

  it('quotes the words a person reads as the code writes them', () => {
    expect(bullet('The events read.')).toContain(`"${EVENTS_NEWSLETTER_WORDS}"`)
    expect(bullet('The events read.')).toContain(`"${EVENT_FULL_NOTE}"`)
    expect(bullet('Agreement with Start.')).toContain(`"${LCA_LISTING_WORDS}"`)
    expect(bullet('Agreement with Start.')).toContain(`"${ANNOUNCEMENT_HELD_WORDS.listingIsLca}"`)
    expect(ANNOUNCEMENT_SEND_WORDS.listingIsLca).toBe(ANNOUNCEMENT_HELD_WORDS.listingIsLca)
    expect(bullet('Agreement with Start.')).toContain('send now and the schedule refuse it in the same words')
  })

  it('gives the read\'s limits as the code holds them', () => {
    expect(EVENTS_AHEAD_DAYS).toBe(180)
    expect(EVENTS_MAX).toBe(100)
    const limits = bullet('Its limits.')
    expect(limits).toContain(`the next ${EVENTS_AHEAD_DAYS} days`)
    expect(limits).toContain(`at most ${EVENTS_MAX} rows`)
    expect(limits).toContain('(`json_each`)')
    expect(limits).toContain('(`trim(x, char(9, 10, 13, 32))`)')
    expect(read('functions/utils/mail/eventsToAnnounce.ts')).toContain('trim(${column}, char(9, 10, 13, 32))')
    expect(read('functions/utils/mail/eventsToAnnounce.ts')).toContain('FROM json_each(?2) e')
    // The worker never reads the query file.
    expect(read('functions/utils/mail/later.ts')).not.toContain('eventsToAnnounce')
    expect(read('workers/daily-emails/src/index.ts')).not.toContain('eventsToAnnounce')
  })

  it('the switch stayed off in this change, and is on now', () => {
    // On since the pair's switch-on change; the block records it as it stood.
    expect(read('functions/utils/mail/switches.ts')).toMatch(/^export const MAIL_TOURNAMENTS_ON = true$/m)
    expect(bullet('The switch.')).toContain('`MAIL_TOURNAMENTS_ON` stays false')
    // The page's switch came with change E, shipped off, and is on now with the server's.
    expect(read('src/lib/features.ts')).toMatch(/^ {2}mailTournaments: true,$/m)
  })

  it('keeps the handler count it gives', { timeout: 30_000 }, () => {
    expect(bullet('Files.')).toContain('The handler files stay 119.')
    expect(bullet('The events read.')).toContain('so the handler files stay 119')
    expect(handlerFiles()).toHaveLength(203) // moved to 203 by the control room's read (functions/api/admin/control-room.ts), after being moved to 202 by the morning Needs attention email's recipients endpoint (functions/api/admin/queue/recipients.ts), after being moved by change F, which adds functions/api/admin/mail/announce-requests.ts, and by club photos (WS09 step 36), then by Add past members (decision 103), then by the Not delivered list's two handler files (decision 107), then by the Group email preview's removal (decision 107), then by Group email's own stop, then by Names to check (nameParts), then by the newsletter letter's pictures, two handler files, then by the Instagram section's route, then by the stale feed report's route, then by the schedule of a letter to chosen people (migration 0090), then by the letter pickers' names-only member search, then by GET /api/home (WS03), then by the scanner's ten handler files (WS15), then by Site settings' two handler files, then by the second path for card payments' three handler files, then by the sponsors' one handler file, then by the mail archive's three routes (mailArchive), then by the mail archive's forwarding addresses route (mailArchive), then by the mail archive's one-attachment download (mailArchive)
  })

  it("gives both of the worker's sizes exactly as measured, each under the guard of decision 94, and what is left", () => {
    const size = bullet("The worker's size.")
    const sizes = [...size.matchAll(/(\d+\.\d\d) KiB, gzip (\d+\.\d\d) KiB/g)].map((m) => [Number(m[1]), Number(m[2])])
    expect(sizes).toHaveLength(2)
    expect(sizes[0]).toEqual([152.74, 41.09])
    // With the second round of mends.
    expect(sizes[1]).toEqual([153.56, 41.32])
    expect(size).toContain('160 KiB, gzip 48 KiB (decision 94)')
    expect(size).toContain('About 6.4 KiB is left')
    expect(sizes[1]![0]! - sizes[0]![0]!).toBeLessThan(1.5)
    for (const [total, gzip] of sizes) {
      expect(total).toBeLessThan(160)
      expect(gzip).toBeLessThan(48)
    }
  })

  it('says what was only tested, what it waits for, and how to undo it', () => {
    for (const piece of ['marked and sent by the worker\'s later phase in the tournament look', '"LCA Tournaments"', 'nothing on the tournament list runs', 'test send', 'held as the newsletter\'s are']) {
      expect(bullet('Only tested.'), piece).toContain(piece)
    }
    expect(bullet('Tests.')).toContain('a fresh copy of the details keeping a subject the sender wrote')
    expect(bullet('Tests.')).not.toContain('keeping the subject')
    for (const piece of ['Change E', 'change F', 'pictures of the real page', 'DKIM', 'a newsletter telling members']) expect(bullet('What it waits for.'), piece).toContain(piece)
    for (const piece of ['stays off', "`git revert -m 1 <merge sha>` on `main` with this pull request's merge commit, and push", 'No migration']) {
      expect(bullet('The way back.'), piece).toContain(piece)
    }
  })
})

describe('REDESIGN_STATUS.md, WS16 part 3, change D: plain language', () => {
  const written = block

  it('keeps the dashes, the working words, any tool, a person spoken of by title or initial, a pronoun, "we", UTC and the unfilled out, and gives every date its weekday and every time the twelve-hour clock', () => {
    expect(block.length).toBeGreaterThan(4000)
    for (const rule of [DASHES, BANNED, TOOLS, ASSISTANT, BARE, OLD_INITIALS, UNFILLED, SPOKEN_OF, UTC, ADDRESS]) expect(written).not.toMatch(rule)
    // The rule finds what it looks for, and passes the block's own words.
    for (const words of [`as the ${'own' + 'er'} asked`, `${INITIAL}'s answer`, `asked by ${INITIAL}.`]) expect(words, words).toMatch(SPOKEN_OF)
    for (const words of ['153.56 KiB', 'the Newsletter page', 'LCA Tournaments', 'a k on its own']) expect(words, words).not.toMatch(SPOKEN_OF)
    expect(proseOf(written)).not.toMatch(HOURS_24)
    expect(ownWordsOf(written)).not.toMatch(PRONOUN)
    expect(ownWordsOf(written)).not.toMatch(WE)
    for (const m of written.matchAll(DAY)) expect(written.slice(Math.max(0, m.index! - 16), m.index!), m[0]).toMatch(WEEKDAY)
    for (const m of written.matchAll(/\b\d{1,2}:\d{2} (?:AM|PM)\b/g)) expect(m[0]).toMatch(/^(?:[1-9]|1[0-2]):[0-5]\d (?:AM|PM)$/)
  })
})
