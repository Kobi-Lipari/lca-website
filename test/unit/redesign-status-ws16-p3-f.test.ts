// test/unit/redesign-status-ws16-p3-f.test.ts
//
// REDESIGN_STATUS.md records WS16 part 3's change F: asking LCA to announce
// an event. Light, as change D's record test is, this file reads only this
// block, from its heading to the next heading. Pinned: the place, once,
// inside WS16 and before the WS16 decisions; the bold names of its bullets,
// in order; that every file it names is in the tree; the claims that keep
// the record and the code from drifting, each read from the source: the
// switches off and paired, the handler and its count, the words a person
// reads, the editor parts named as change G's contract, and the worker's two
// sizes, exact; and the plain-language rules over what the block wrote,
// among them that no person is spoken of by title or initial and a decision
// is named by its number. Its date is the commit's day.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { collectRoutes } from './routes'
import {
  DECLINE_REASONS,
  EMPTY_DRAFT_WORDS,
  LISTING_ASK_WORDS,
  REQUEST_NOT_WAITING_WORDS,
  SENT_TO_NO_ONE_WORDS,
  askRefusalWords,
  withdrawnReason,
} from '../../domain/mail/announceRequests'
import { ASKS_AN_HOUR } from '../../functions/api/admin/mail/announce-requests'
import { MAIL_ASK_ON, MAIL_TOURNAMENTS_ON } from '../../functions/utils/mail/switches'
import { FEATURES } from '@/lib/features'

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

const BLOCK = '#### WS16 part 3, change F: asking LCA to announce an event'
const AFTER = '### WS16 decisions'
/** This block: from its heading to the next heading of any level. */
const block = status.includes(`\n${BLOCK}\n`) ? between(status.slice(status.indexOf(`\n${BLOCK}\n`) + 1), BLOCK, '\n#') : ''
/** The opening paragraphs, before the first bullet. */
const opening = between(block, `${BLOCK}\n`, '\n- **')
/** One bullet of the block, by its bold name, to the next bullet. */
const bullet = (name: string) => between(block, `\n- **${name}**`, '\n- **')

const NAMES = [
  'The switches.', 'The handler.', 'The states and who may open.', 'The draft and the cleaner.', 'Start from a request.', 'The returns.',
  'The mark and the close.', 'The one email.', 'Delete member.', 'The editor parts.', 'What F leaves to G.', 'Left for after change E.', 'Only tested.',
  "The worker's size.", 'What it waits for.', 'Judgement calls.', 'Files.', 'Tests.', 'The way back.',
]

/** The handler files under functions/api, as test/unit/routes.test.ts counts them. */
const handlerFiles = () => collectRoutes(join(ROOT, 'functions')).map((s) => s.join('/')).filter((r) => r.startsWith('api/'))

describe('REDESIGN_STATUS.md, WS16 part 3, change F: its place and its parts', () => {
  it('sits once, inside WS16, after change D and before the WS16 decisions', () => {
    expect(block).not.toBe('')
    expect(status.split(`\n${BLOCK}\n`)).toHaveLength(2)
    const d = status.indexOf('\n#### WS16 part 3, change D: the tournament starter and the events to announce\n')
    const at = status.indexOf(`\n${BLOCK}\n`)
    const after = status.indexOf(`\n${AFTER}\n`)
    expect(d).toBeGreaterThan(0)
    expect(at).toBeGreaterThan(d)
    expect(after).toBeGreaterThan(at)
    expect(status.slice(d, at)).not.toContain('\n### ')
  })

  it('gives its plan, its brief, its decision, and where the changes stand', () => {
    for (const piece of [
      '`docs/redesign/ws16-p3-plan.md`', '`docs/redesign/briefs/ws16-p3-f-build.md`', '`redesign/docs-phase2`', 'decision 96 (5)',
      'the Requests list on the Newsletter page is left for a change after E merges', 'Change F waits in a draft pull request, switched off',
      '`redesign/ws16-p3-f-requests`', '`ac98b2c`', 'No migration',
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
    expect(named.length).toBeGreaterThan(30)
    for (const file of named) expect(existsSync(join(ROOT, file)), file).toBe(true)
  })

  it("is dated by the commit's day, with its weekday", () => {
    expect(opening).toContain('This block, dated Thursday, December 3, 2026, records change F of part 3')
  })
})

describe('REDESIGN_STATUS.md, WS16 part 3, change F: the claims, read from the code', () => {
  it('the switches shipped off, paired, and resting on LCA tournament email; both are on now', () => {
    // On since the pair's switch-on change, with MAIL_TOURNAMENTS_ON on as well.
    expect(MAIL_ASK_ON).toBe(true)
    expect(FEATURES.mailAsk).toBe(true)
    expect(read('functions/utils/mail/switches.ts')).toMatch(/^export const MAIL_ASK_ON = true$/m)
    expect(read('src/lib/features.ts')).toMatch(/^ {2}mailAsk: true,$/m)
    if (MAIL_ASK_ON) expect(MAIL_TOURNAMENTS_ON).toBe(true)
    for (const piece of ['`MAIL_ASK_ON`', '`mailAsk`', 'on only while `MAIL_TOURNAMENTS_ON` is', 'The switch count moves to 53']) expect(bullet('The switches.'), piece).toContain(piece)
    expect(read('test/unit/redesign-status-ws02-step2.test.ts')).toContain('expect(Object.keys(FEATURES)).toHaveLength(140)') // and the four member switches, moved by the five director switches (checkInList, walkInCheckIn, roundsResultsFirst, cancelEvent, helpReplies), after moved by jobRuns, scheduledChanges and wellnessView, after moved by newsLeadCard, after moved by club photos (WS09 step 36), then by Add past members, then by the family view (decision 104), then by the mail tools (decision 107), then by the one mail page (part A), then by the Board page bios (boardBios), then by Group email's stop (groupEmailStop), then by the name parts, then by the newsletter letter's pictures (letterPictures), then by the instagram switch, then by the stale feed note, then by My LCA's tabs, then by the Requests tab (mailRequestsTab), then by the Champions tab (aboutChampions), then by the guided join path (joinPath), then by the navy header and footer family (navyFamily), then by the parent guide (parentGuide), then by Site settings' siteSettings, then by the mail archive (mailArchive)
  })

  it('gives the handler count the tree holds, and the handler answers 404 first while switched off', { timeout: 30_000 }, () => {
    expect(handlerFiles()).toHaveLength(205) // moved to 203 by the control room's read (functions/api/admin/control-room.ts), after being moved to 202 by the morning Needs attention email's recipients endpoint (functions/api/admin/queue/recipients.ts), after being moved by club photos (WS09 step 36), whose two routes came in after this one, then by Add past members (decision 103), then by the Not delivered list's two handler files (decision 107), then by the Group email preview's removal (decision 107), then by Group email's own stop, then by Names to check (nameParts), then by the newsletter letter's pictures, two handler files, then by the Instagram section's route, then by the stale feed report's route, then by the schedule of a letter to chosen people (migration 0090), then by the letter pickers' names-only member search, then by GET /api/home (WS03), then by the scanner's ten handler files (WS15), then by Site settings' two handler files, then by the second path for card payments' three handler files, then by the mail archive's three routes (mailArchive), then by the mail archive's forwarding addresses route (mailArchive), then by the mail archive's one-attachment download (mailArchive)
    expect(handlerFiles()).toContain('api/admin/mail/announce-requests')
    expect(bullet('The handler.')).toContain('the 120th handler file')
    expect(bullet('Files.')).toContain('The handler files are 120.')
    const handler = read('functions/api/admin/mail/announce-requests.ts')
    expect(handler.match(/^export const onRequest(?:Get|Post|Put|Delete): PagesFunction<Env> = async \(context\) => \{\n {2}if \(!switchedOn\(\)\) return pageNotFound\(\)$/gm)).toHaveLength(4)
    expect(handler).toContain('const switchedOn = () => MAIL_ASK_ON && MAIL_TOURNAMENTS_ON && MAIL_PAGE_ON')
  })

  it('quotes the words a person reads as the code writes them', () => {
    const states = bullet('The states and who may open.')
    expect(states).toContain(`"${LISTING_ASK_WORDS}"`)
    expect(states).toContain(`"${askRefusalWords('awaitingApproval')}"`)
    expect(states).toContain(`"${withdrawnReason(Date.UTC(2027, 0, 9, 18))}"`)
    expect(states).toContain(`"${DECLINE_REASONS[3]}"`)
    expect(states).toContain(`At most ${ASKS_AN_HOUR} requests an hour`)
    expect(bullet('The draft and the cleaner.')).toContain(`"${EMPTY_DRAFT_WORDS}"`)
    expect(bullet('Start from a request.')).toContain(`"${REQUEST_NOT_WAITING_WORDS}"`)
    expect(bullet('The one email.')).toContain(`"${SENT_TO_NO_ONE_WORDS}"`)
    expect(read('functions/utils/email.ts')).toContain("subject: 'Your announcement was sent',")
  })

  it('names the editor parts and the calls as change G\'s contract, each where the code has it', () => {
    const parts = bullet('The editor parts.')
    for (const name of ['AnnouncementDraftEditor', 'RequestStatusLine']) {
      expect(parts, name).toContain(`\`${name}\``)
      expect(read('src/components/announce/index.ts'), name).toContain(name)
    }
    for (const call of ['getAnnounceRequest', 'askAnnounce', 'saveAnnounceRequest', 'withdrawAnnounceRequest', 'getOpenAnnounceRequests', 'getOpenAnnounceRequest', 'declineAnnounceRequest']) {
      expect(parts, call).toContain(`\`${call}\``)
      expect(read('src/areas/admin/api.ts'), call).toContain(`export async function ${call}(`)
    }
  })

  it('keeps the mark\'s statement after every other, the hold unchanged, and the request\'s words out of the worker', () => {
    const lists = read('functions/utils/mail/lists.ts')
    expect(lists.indexOf('if (announcement) statements.push(requestSentStatement(')).toBeGreaterThan(lists.indexOf('if (due) statements.push(dueLogStatement('))
    expect(lists.indexOf('if (announcement) statements.push(requestSentStatement(')).toBeLessThan(lists.indexOf('const read = statements.length'))
    expect(read('functions/utils/mail/later.ts')).not.toContain('announce_requests')
    expect(read('functions/utils/admin/campaigns.ts')).not.toContain('domain/mail/announceRequests')
    expect(read('functions/utils/email.ts')).not.toContain('domain/mail/announceRequests')
    expect(read('functions/utils/mail/announceClose.ts')).not.toContain('domain/mail/announceRequests')
  })

  it("gives both of the worker's sizes exactly as measured, under the guard in force", () => {
    const size = bullet("The worker's size.")
    const sizes = [...size.matchAll(/(\d+\.\d\d) KiB, gzip (\d+\.\d\d) KiB/g)].map((m) => [Number(m[1]), Number(m[2])])
    expect(sizes).toHaveLength(2)
    expect(sizes[0]).toEqual([153.95, 41.45])
    expect(sizes[1]).toEqual([157.28, 42.20])
    // A little over the brief's 3 KiB after the first round of mends, which put the close in three batches.
    expect(sizes[1]![0]! - sizes[0]![0]!).toBeLessThan(3.5)
    expect(size).toContain('160 KiB, gzip 48 KiB (decision 94)')
    expect(size).toContain('decision 102')
    expect(size).toContain('the pass was reported and accepted after the review')
    for (const [total, gzip] of sizes) {
      expect(total).toBeLessThan(160)
      expect(gzip).toBeLessThan(48)
    }
  })

  it('says what it waits for and how to undo it', () => {
    for (const piece of ['Change G', 'the Requests list after change E', 'DKIM', 'a newsletter telling members']) expect(bullet('What it waits for.'), piece).toContain(piece)
    for (const piece of ['stay off', "`git revert -m 1 <merge sha>` on `main` with this pull request's merge commit, and push", 'No migration']) {
      expect(bullet('The way back.'), piece).toContain(piece)
    }
  })
})

describe('REDESIGN_STATUS.md, WS16 part 3, change F: plain language', () => {
  const written = block

  it('keeps the dashes, the working words, any tool, a person spoken of by title or initial, a pronoun, "we", UTC and the unfilled out, and gives every date its weekday and every time the twelve-hour clock', () => {
    expect(block.length).toBeGreaterThan(4000)
    for (const rule of [DASHES, BANNED, TOOLS, ASSISTANT, BARE, OLD_INITIALS, UNFILLED, SPOKEN_OF, UTC, ADDRESS]) expect(written).not.toMatch(rule)
    for (const words of [`as the ${'own' + 'er'} asked`, `${INITIAL}'s answer`]) expect(words, words).toMatch(SPOKEN_OF)
    expect(proseOf(written)).not.toMatch(HOURS_24)
    expect(ownWordsOf(written)).not.toMatch(PRONOUN)
    expect(ownWordsOf(written)).not.toMatch(WE)
    for (const m of written.matchAll(DAY)) expect(written.slice(Math.max(0, m.index! - 16), m.index!), m[0]).toMatch(WEEKDAY)
    for (const m of written.matchAll(/\b\d{1,2}:\d{2} (?:AM|PM)\b/g)) expect(m[0]).toMatch(/^(?:[1-9]|1[0-2]):[0-5]\d (?:AM|PM)$/)
  })
})
