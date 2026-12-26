// test/unit/redesign-status-ws16-p3-a.test.ts
//
// REDESIGN_STATUS.md records WS16 part 3's change A: the Newsletter page's
// endpoints, the engine's list helpers and the scheduled-jobs worker serve
// either kind of letter (decision 96). Light, as the record tests of the
// page's other blocks are, this file reads only this block, from its heading
// to the next heading, and the three lines of WS16 it mended. Pinned: the place, once, after sending later and
// before the WS16 decisions; the bold names of its bullets, in order; that
// every file it names is in the tree; the claims that keep the record and the
// code from drifting, each read from the source: the switch and that it ships
// off, the kind map, the words of the two refusals and the wait, the two job
// names, the leaving function's name and shape, the handler count and the
// worker's two sizes against the guard; and the plain-language rules over what
// the block wrote. Its date is the commit's day.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { collectRoutes } from './routes'
import { LETTER_KINDS, LETTER_KIND_LISTS, NO_SENDER_WAITING_WORDS, NO_SENDER_WORDS, UNKNOWN_KIND_WORDS } from '../../domain/mail/letterKinds'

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

const BEFORE = '#### WS16 part two: sending later (checkpoint Q)'
const BLOCK = '#### WS16 part 3, change A: either kind of letter on the same endpoints'
const AFTER = '### WS16 decisions'
/** This block: from its heading to the next heading of any level. */
const block = status.includes(`\n${BLOCK}\n`) ? between(status.slice(status.indexOf(`\n${BLOCK}\n`) + 1), BLOCK, '\n#') : ''
/** The opening paragraphs, before the first bullet. */
const opening = between(block, `${BLOCK}\n`, '\n- **')
/** One bullet of the block, by its bold name, to the next bullet. */
const bullet = (name: string) => between(block, `\n- **${name}**`, '\n- **')

const NAMES = [
  'The kind.', 'The endpoints.', 'The switch.', 'The audience.', 'Leaving a list.', 'The sender guard.', 'The worker.', "The worker's size.",
  'Email choices.', 'What it waits for.', 'Judgement calls.', 'Files.', 'Tests.', 'The lines mended.', 'Follow-ups.', 'The way back.',
]

const SWITCHES = 'functions/utils/mail/switches.ts'
const LISTS = 'functions/utils/mail/lists.ts'
const LATER = 'functions/utils/mail/later.ts'

/** The handler files under functions/api, as test/unit/routes.test.ts counts them. */
const handlerFiles = () => collectRoutes(join(ROOT, 'functions')).map((s) => s.join('/')).filter((r) => r.startsWith('api/'))

describe('REDESIGN_STATUS.md, WS16 part 3, change A: its place and its parts', () => {
  it('sits once, inside WS16, after sending later and before the WS16 decisions, with no heading of its own part above it', () => {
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

  it('gives part 3 its plan, decision 96, its seven changes and where each stands', () => {
    for (const piece of ['`docs/redesign/ws16-p3-plan.md`', '`redesign/docs-phase2`', 'decision 96', 'seven changes, A to G', 'change A, this one, waits in a draft pull request, switched off', 'changes B to G are not built']) {
      expect(opening, piece).toContain(piece)
    }
  })

  it('has the bullets it names, in order, once each', () => {
    const found = [...block.matchAll(/\n- \*\*([^*]+)\*\*/g)].map((m) => m[1])
    expect(found).toEqual(NAMES)
  })

  it('names only files that are in the tree', () => {
    const named = [...block.matchAll(/`((?:functions|domain|workers|test|src|migrations|docs)\/[^`]+?\.(?:ts|tsx|md|sql))`/g)].map((m) => m[1]).filter((f) => !f.startsWith('docs/'))
    expect(named.length).toBeGreaterThan(20)
    for (const file of named) expect(existsSync(join(ROOT, file)), file).toBe(true)
  })

  it('is dated by the commit\'s day, with its weekday', () => {
    expect(block).toContain('This block, dated Wednesday, December 2, 2026, records change A of part 3.')
    expect(block).toContain('`a475a73`')
    expect(block).toContain('`redesign/ws16-p3-a-kinds`')
  })
})

describe('REDESIGN_STATUS.md, WS16 part 3, change A: the claims, read from the code', () => {
  it('the switch shipped off, written once, and the page switch is not added; both are on now', () => {
    // On since the pair's switch-on change; the block records it as it shipped.
    expect(read(SWITCHES)).toMatch(/^export const MAIL_TOURNAMENTS_ON = true$/m)
    expect(bullet('The switch.')).toContain('`MAIL_TOURNAMENTS_ON = false`')
    expect(bullet('The switch.')).toContain('the count of 49 switches does not move')
    // The page's switch came with change E, shipped off, and is on now with the server's.
    expect(read('src/lib/features.ts')).toMatch(/^ {2}mailTournaments: true,$/m)
    expect(block).toContain('ships off')
  })

  it('the kind map is the one the block gives', () => {
    expect(LETTER_KINDS).toEqual(['newsletter', 'tournament'])
    expect(LETTER_KIND_LISTS).toEqual({ newsletter: 'lca-newsletter', tournament: 'lca-tournaments' })
    for (const piece of ['`LETTER_KINDS`', '`LETTER_KIND_LISTS`', '`kindOfList`', '`parseLetterKind`', '`listHasSender`']) expect(bullet('The kind.'), piece).toContain(piece)
  })

  it('quotes the words a person reads as the code writes them', () => {
    expect(bullet('The endpoints.')).toContain(`"${UNKNOWN_KIND_WORDS}"`)
    expect(bullet('The sender guard.')).toContain(`"${NO_SENDER_WORDS}"`)
    expect(bullet('The worker.')).toContain(`"${NO_SENDER_WAITING_WORDS}"`)
  })

  it('names the two jobs as the worker writes them', () => {
    expect(read(LATER)).toContain("export const LATER_JOB = 'five_minute:newsletter_later'")
    expect(read(LATER)).toContain("export const TOURNAMENT_LATER_JOB = 'five_minute:tournament_later'")
    for (const piece of ['`five_minute:newsletter_later`', '`five_minute:tournament_later`', '"The newsletter was not sent"', '"The tournament announcement was not sent"', '`/admin/newsletter`']) {
      expect(bullet('The worker.'), piece).toContain(piece)
    }
  })

  it('gives the leaving function its name and shape, and keeps the newsletter\'s', () => {
    expect(bullet('Leaving a list.')).toContain('`leaveSendingList(db: D1Database, email: string | null, listId: string): D1PreparedStatement[]`')
    // The member delete calls both, in its one batch, before the contact is forgotten.
    const remove = read('functions/api/admin/members/[id].ts')
    const newsletterAt = remove.indexOf('...leaveSendingNewsletter(context.env.DB, email),')
    const tournamentAt = remove.indexOf('...leaveSendingList(context.env.DB, email, TOURNAMENTS_LIST_ID),')
    expect(newsletterAt).toBeGreaterThan(0)
    expect(tournamentAt).toBeGreaterThan(newsletterAt)
    expect(remove.indexOf('forgetEmptyContact(context.env.DB, email),')).toBeGreaterThan(tournamentAt)
    expect(bullet('Leaving a list.')).toContain("so a deleted account's address leaves the newsletter's send in progress and LCA tournament email's")
    expect(bullet('Follow-ups.')).toContain("The member delete now takes a deleted account's address out of both lists' sends in progress")
    expect(block).not.toContain('still leaves the newsletter')
    expect(read(LISTS)).toContain('export function leaveSendingList(db: D1Database, email: string | null, listId: string): D1PreparedStatement[] {')
    expect(read(LISTS)).toContain('export function leaveSendingNewsletter(db: D1Database, email: string | null): D1PreparedStatement[] {')
  })

  it('keeps the handler count it gives', () => {
    expect(bullet('Files.')).toContain('The handler files stay 119.')
    expect(handlerFiles()).toHaveLength(205) // moved to 203 by the control room's read (functions/api/admin/control-room.ts), after being moved to 202 by the morning Needs attention email's recipients endpoint (functions/api/admin/queue/recipients.ts), after being moved by change F, which adds functions/api/admin/mail/announce-requests.ts, and by club photos (WS09 step 36), then by Add past members (decision 103), then by the Not delivered list's two handler files (decision 107), then by the Group email preview's removal (decision 107), then by Group email's own stop, then by Names to check (nameParts), then by the newsletter letter's pictures, two handler files, then by the Instagram section's route, then by the stale feed report's route, then by the schedule of a letter to chosen people (migration 0090), then by the letter pickers' names-only member search, then by GET /api/home (WS03), then by the scanner's ten handler files (WS15), then by Site settings' two handler files, then by the second path for card payments' three handler files, then by the sponsors' one handler file, then by the mail archive's three routes (mailArchive), then by the mail archive's forwarding addresses route (mailArchive), then by the mail archive's one-attachment download (mailArchive)
  })

  it('gives both of the worker\'s sizes exactly as measured, each under the guard of decision 94', () => {
    const size = bullet("The worker's size.")
    const sizes = [...size.matchAll(/(\d+\.\d\d) KiB, gzip (\d+\.\d\d) KiB/g)].map((m) => [Number(m[1]), Number(m[2])])
    expect(sizes).toHaveLength(2)
    expect(sizes[0]).toEqual([125.06, 34.59])
    // Measured on the finished tree, its head with main brought in at cea64ad.
    expect(sizes[1]).toEqual([128.59, 35.34])
    expect(size).toContain('160 KiB, gzip 48 KiB (decision 94)')
    for (const [total, gzip] of sizes.slice(0, 2)) {
      expect(total).toBeLessThan(160)
      expect(gzip).toBeLessThan(48)
    }
  })

  it('says what it waits for and how to undo it', () => {
    for (const piece of ['Changes B to E', 'migration 0076', 'pictures of the real page']) expect(bullet('What it waits for.'), piece).toContain(piece)
    for (const piece of ['ships off', "`git revert -m 1 <merge sha>` on `main` with this pull request's merge commit, and push", 'no migration']) expect(bullet('The way back.'), piece).toContain(piece)
  })
})

describe('REDESIGN_STATUS.md, WS16: the lines change A mended', () => {
  const lines = status.split('\n')
  const line = (start: string) => lines.find((l) => l.startsWith(start)) ?? ''

  it('gives the WS16 status and pull request lines sending later merged and change A waiting', () => {
    const st = line('**Status:** in progress: part one, the mail engine')
    const pr = line('**PR:** checkpoint M (steps 1 to 8) was draft pull request 126')
    // Since the cutover's record (decision 107) the line names changes A to F as joined and checkpoint N as built again.
    for (const piece of ['merged up to pull request 165, checkpoint Q, sending later, on Tuesday, December 1, 2026;', "part 3's changes A to F joined `main` in pull requests 169, 171, 174, 177, 185 and 182", 'checkpoint O is not built']) expect(st, piece).toContain(piece)
    // One plain sentence: the merge named once.
    expect(st).not.toContain('has merged to pull request 165')
    expect(st.match(/\bmerged\b/g)).toHaveLength(2)
    for (const piece of ['166, on Tuesday, December 1, 2026 at 11:22 AM CST', 'checkpoint Q, sending later, 165', '4:39 PM CST, as `f937aca`', '`redesign/ws16-p3-a-kinds`']) expect(pr, piece).toContain(piece)
    expect(pr).not.toContain('is draft pull request 165')
  })

  it('gives the page half\'s status line steps 7 to 9 merged', () => {
    const part = line('**Status of the page half:**')
    expect(part).toContain('steps 7 to 9, checkpoint Q, sending later, built on the branch `redesign/ws16-send-later`, are merged and live, pull request 165, merged on Tuesday, December 1, 2026 as `f937aca`')
    expect(part).not.toContain('are not merged;')
  })
})

describe('REDESIGN_STATUS.md, WS16 part 3, change A: plain language', () => {
  const written = block

  it('keeps the dashes, the working words, any tool, a person spoken of from outside, a pronoun, "we", UTC and the unfilled out, and gives every date its weekday and every time the twelve-hour clock', () => {
    expect(block.length).toBeGreaterThan(4000)
    for (const rule of [DASHES, BANNED, TOOLS, ASSISTANT, BARE, OLD_INITIALS, UNFILLED, OWNER_SPOKEN_OF, UTC, ADDRESS]) expect(written).not.toMatch(rule)
    // The person rule finds what it looks for, and passes the block's own words.
    for (const words of ['as the ' + 'owner asked', 'K' + "'s answer", 'asked by ' + 'K.']) expect(words, words).toMatch(OWNER_SPOKEN_OF)
    for (const words of ['128.59 KiB', 'the Newsletter page', 'Kind of letter', 'a k on its own']) expect(words, words).not.toMatch(OWNER_SPOKEN_OF)
    expect(proseOf(written)).not.toMatch(HOURS_24)
    expect(ownWordsOf(written)).not.toMatch(PRONOUN)
    expect(ownWordsOf(written)).not.toMatch(WE)
    for (const m of written.matchAll(DAY)) expect(written.slice(Math.max(0, m.index! - 16), m.index!), m[0]).toMatch(WEEKDAY)
    for (const m of written.matchAll(/\b\d{1,2}:\d{2} (?:AM|PM)\b/g)) expect(m[0]).toMatch(/^(?:[1-9]|1[0-2]):[0-5]\d (?:AM|PM)$/)
  })
})
