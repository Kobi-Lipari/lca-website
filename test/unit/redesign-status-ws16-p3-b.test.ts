// test/unit/redesign-status-ws16-p3-b.test.ts
//
// REDESIGN_STATUS.md records WS16 part 3's change B: a club tournament
// announcement carries its club and its event (decision 96, migration 0076).
// Light, as change A's record test is, this file reads only this block, from
// its heading to the next heading. Pinned: the place, once, after change A
// and before the WS16 decisions; the bold names of its bullets, in order;
// that every file it names is in the tree; the claims that keep the record
// and the code from drifting, each read from the source: the migration's
// number and what it adds, 0075 held for Delete member and who renumbers the
// snapshot, what "cancelled" was found to mean, the switch still off, the
// words quoted, the handler count and the worker's two sizes against the
// guard; and the plain-language rules over what the block wrote. Its date is
// the commit's day.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { collectRoutes } from './routes'
import { ANNOUNCE_REQUEST_STATUSES } from '../../domain/mail/announceRequests'
import { EVENT_FULL_WORDS, FACTS_CHANGED_WORDS, LETTER_CLUB_GONE_WORDS, NEWSLETTER_NO_EVENT_WORDS } from '../../domain/mail/eventFacts'
import { ANNOUNCEMENT_HELD_WORDS, ANNOUNCEMENT_SEND_WORDS } from '../../domain/mail/sendLater'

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
/** The site's person spoken of from outside, by title or by a lone capital K used as a name; a decision is named by its number. */
const OWNER_SPOKEN_OF = /\b[Tt]he [Oo]wner\b|\bK\b|\bK's\b/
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

const BEFORE = '#### WS16 part 3, change A: either kind of letter on the same endpoints'
const BLOCK = '#### WS16 part 3, change B: a tournament letter carries its club and its event'
const AFTER = '### WS16 decisions'
/** This block: from its heading to the next heading of any level. */
const block = status.includes(`\n${BLOCK}\n`) ? between(status.slice(status.indexOf(`\n${BLOCK}\n`) + 1), BLOCK, '\n#') : ''
/** The opening paragraphs, before the first bullet. */
const opening = between(block, `${BLOCK}\n`, '\n- **')
/** One bullet of the block, by its bold name, to the next bullet. */
const bullet = (name: string) => between(block, `\n- **${name}**`, '\n- **')

const NAMES = [
  'The migration.', 'The facts.', 'Cancelled.', 'Start.', 'The issue read and save.', 'The mark.', 'The lasting causes.', 'The switch.',
  "The worker's size.", 'What it waits for.', 'Judgement calls.', 'Files.', 'Tests.', 'The way back.',
]

const MIGRATION = 'migrations/0076_ws16_club_event.sql'

/** The handler files under functions/api, as test/unit/routes.test.ts counts them. */
const handlerFiles = () => collectRoutes(join(ROOT, 'functions')).map((s) => s.join('/')).filter((r) => r.startsWith('api/'))

describe('REDESIGN_STATUS.md, WS16 part 3, change B: its place and its parts', () => {
  it('sits once, inside WS16, after change A and before the WS16 decisions', () => {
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

  it('gives its plan, decision 96, and where the changes stand', () => {
    for (const piece of ['`docs/redesign/ws16-p3-plan.md`', '`redesign/docs-phase2`', 'decision 96', 'pull request 169', 'change B waits in a draft pull request, switched off', 'changes C to G are not built']) {
      expect(opening, piece).toContain(piece)
    }
  })

  it('has the bullets it names, in order, once each', () => {
    const found = [...block.matchAll(/\n- \*\*([^*]+)\*\*/g)].map((m) => m[1])
    expect(found).toEqual(NAMES)
  })

  it('names only files that are in the tree', () => {
    const named = [...block.matchAll(/`((?:functions|domain|workers|test|src|migrations|drizzle|docs)\/[^`]+?\.(?:ts|tsx|md|sql|json))`/g)].map((m) => m[1]).filter((f) => !f.startsWith('docs/'))
    expect(named.length).toBeGreaterThan(30)
    for (const file of named) expect(existsSync(join(ROOT, file)), file).toBe(true)
  })

  it("is dated by the commit's day, with its weekday", () => {
    expect(block).toContain('This block, dated Wednesday, December 2, 2026, records change B of part 3')
    expect(block).toContain('`7e1b947`')
    expect(block).toContain('`redesign/ws16-p3-b-club-event`')
  })
})

describe('REDESIGN_STATUS.md, WS16 part 3, change B: the claims, read from the code', () => {
  it('names the migration, 0076, with 0075 held for Delete member and who renumbers the snapshot', () => {
    const migration = bullet('The migration.')
    expect(migration).toContain(`\`${MIGRATION}\``)
    const numbered = readdirSync(join(ROOT, 'migrations')).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort()
    expect(numbered.at(-32)).toBe('0076_ws16_club_event.sql') // moved to the twenty-first from last by the manual events (0102) and their approval (0103), to the nineteenth from last by the events slug (0093), to the eighteenth from last by the alert tables (0101), to the seventeenth from last by the News rebuild's 0097 (WS10), and before it by club photos (WS09 step 36), then by the newsletter hidden column, then by the entrant sends (migration 0079), then by the kept mail (migration 0081), then by the newsletter's logo (migration 0086), then by the payments indexes (migration 0082) and the board bios (migration 0085), merged after it, then by a member's first and last name (migration 0087), then by the Instagram feed's copy (migration 0089), then by a letter to chosen people sent later (migration 0090), then by the rating's checked time (migration 0091), then by the player's US Chess state (migration 0092), then by live mode's data model (migration 0094), then by the scanned games (migration 0098), then to the twenty-seventh from last by a news post's last day to show (0110), to the twenty-eighth from last by the mail archive (0111), then by the mail archive's searchable text and junk flag (migration 0112), then by the price tick on payments (migration 0114)
    // Since Delete member, which merges second, took main in: its 0075 stands before this 0076, the only 0075 file.
    expect(numbered.filter((f) => f.startsWith('0075_'))).toEqual(['0075_member_delete.sql'])
    for (const piece of ['Migration 0075 is held for Delete member (decision 95)', 'Whichever of this change and Delete member merges second renumbers its own drizzle snapshot', '`drizzle/meta/0020_snapshot.json`', '`announce_requests_one_open`', 'with no CHECK']) {
      expect(migration, piece).toContain(piece)
    }
    const sql = read(MIGRATION)
    expect(sql).toContain('ALTER TABLE `newsletter_issues` ADD `club_id` text REFERENCES clubs(id) ON DELETE SET NULL;')
    expect(sql).toContain('ALTER TABLE `newsletter_issues` ADD `request_id` text REFERENCES announce_requests(id) ON DELETE SET NULL;')
    // Its statements, the header's comment lines left out, rebuild no table and hold no CHECK.
    const statements = sql.split('\n').filter((line) => !line.startsWith('--')).join('\n')
    expect(statements).not.toMatch(/DROP TABLE|CHECK/i)
    expect(ANNOUNCE_REQUEST_STATUSES).toEqual(['asked', 'being_written', 'sent', 'withdrawn', 'declined'])
  })

  it('says what "cancelled" was found to mean', () => {
    const cancelled = bullet('Cancelled.')
    for (const piece of ['There is no "cancelled" status or column', 'deleting its row', '`is_visible` 0', '`needs_lca_approval` 1', 'a re-dated listing reads as gone']) expect(cancelled, piece).toContain(piece)
  })

  it('the switch stayed off in this change, and is on now', () => {
    // On since the pair's switch-on change; the block records it as it stood.
    expect(read('functions/utils/mail/switches.ts')).toMatch(/^export const MAIL_TOURNAMENTS_ON = true$/m)
    expect(bullet('The switch.')).toContain('`MAIL_TOURNAMENTS_ON` stays false')
    // The page's switch came with change E, shipped off, and is on now with the server's.
    expect(read('src/lib/features.ts')).toMatch(/^ {2}mailTournaments: true,$/m)
  })

  it('quotes the words a person reads as the code writes them', () => {
    expect(bullet('Start.')).toContain(`"${NEWSLETTER_NO_EVENT_WORDS}"`)
    expect(bullet('Start.')).toContain(`"${EVENT_FULL_WORDS}"`)
    expect(bullet('The issue read and save.')).toContain(`"${FACTS_CHANGED_WORDS}"`)
    expect(bullet('The lasting causes.')).toContain(`"${ANNOUNCEMENT_HELD_WORDS.eventChanged}"`)
    expect(bullet('The lasting causes.')).toContain(`"${ANNOUNCEMENT_SEND_WORDS.eventHidden}"`)
    expect(bullet('Judgement calls.')).toContain(`"${LETTER_CLUB_GONE_WORDS}"`)
  })

  it('keeps the handler count it gives', { timeout: 30_000 }, () => {
    expect(bullet('Files.')).toContain('The handler files stay 119.')
    expect(handlerFiles()).toHaveLength(206) // moved to 203 by the control room's read (functions/api/admin/control-room.ts), after being moved to 202 by the morning Needs attention email's recipients endpoint (functions/api/admin/queue/recipients.ts), after being moved by change F, which adds functions/api/admin/mail/announce-requests.ts, and by club photos (WS09 step 36), then by Add past members (decision 103), then by the Not delivered list's two handler files (decision 107), then by the Group email preview's removal (decision 107), then by Group email's own stop, then by Names to check (nameParts), then by the newsletter letter's pictures, two handler files, then by the Instagram section's route, then by the stale feed report's route, then by the schedule of a letter to chosen people (migration 0090), then by the letter pickers' names-only member search, then by GET /api/home (WS03), then by the scanner's ten handler files (WS15), then by Site settings' two handler files, then by the second path for card payments' three handler files, then by the sponsors' one handler file, then by the mail archive's three routes (mailArchive), then by the mail archive's forwarding addresses route (mailArchive), then by the mail archive's one-attachment download (mailArchive)
  })

  it("gives both of the worker's sizes exactly as measured, each under the guard of decision 94", () => {
    const size = bullet("The worker's size.")
    const sizes = [...size.matchAll(/(\d+\.\d\d) KiB, gzip (\d+\.\d\d) KiB/g)].map((m) => [Number(m[1]), Number(m[2])])
    expect(sizes).toHaveLength(2)
    expect(sizes[0]).toEqual([128.59, 35.34])
    // Measured on the finished tree after the first round of mends.
    expect(sizes[1]).toEqual([137.21, 37.58])
    expect(size).toContain('160 KiB, gzip 48 KiB (decision 94)')
    for (const [total, gzip] of sizes) {
      expect(total).toBeLessThan(160)
      expect(gzip).toBeLessThan(48)
    }
  })

  it('says what it waits for and how to undo it', () => {
    for (const piece of ['Change C', 'change D', 'change E', 'pictures of the real page', 'Change F']) expect(bullet('What it waits for.'), piece).toContain(piece)
    for (const piece of ['stays off', "`git revert -m 1 <merge sha>` on `main` with this pull request's merge commit, and push", 'The migration only adds columns and a table, and stays']) {
      expect(bullet('The way back.'), piece).toContain(piece)
    }
  })
})

describe('REDESIGN_STATUS.md, WS16 part 3, change B: plain language', () => {
  const written = block

  it('keeps the dashes, the working words, any tool, a person spoken of from outside, a pronoun, "we", UTC and the unfilled out, and gives every date its weekday and every time the twelve-hour clock', () => {
    expect(block.length).toBeGreaterThan(4000)
    for (const rule of [DASHES, BANNED, TOOLS, ASSISTANT, BARE, OLD_INITIALS, UNFILLED, OWNER_SPOKEN_OF, UTC, ADDRESS]) expect(written).not.toMatch(rule)
    // The person rule finds what it looks for, and passes the block's own words.
    for (const words of ['as the ' + 'owner asked', 'K' + "'s answer", 'asked by ' + 'K.']) expect(words, words).toMatch(OWNER_SPOKEN_OF)
    for (const words of ['137.21 KiB', 'the Newsletter page', 'Kind of letter', 'a k on its own']) expect(words, words).not.toMatch(OWNER_SPOKEN_OF)
    expect(proseOf(written)).not.toMatch(HOURS_24)
    expect(ownWordsOf(written)).not.toMatch(PRONOUN)
    expect(ownWordsOf(written)).not.toMatch(WE)
    for (const m of written.matchAll(DAY)) expect(written.slice(Math.max(0, m.index! - 16), m.index!), m[0]).toMatch(WEEKDAY)
    for (const m of written.matchAll(/\b\d{1,2}:\d{2} (?:AM|PM)\b/g)) expect(m[0]).toMatch(/^(?:[1-9]|1[0-2]):[0-5]\d (?:AM|PM)$/)
  })
})
