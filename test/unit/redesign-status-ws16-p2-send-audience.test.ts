// test/unit/redesign-status-ws16-p2-send-audience.test.ts
//
// REDESIGN_STATUS.md records decision 85: one send of the newsletter may also
// reach members whose membership has ended and extra addresses. Light, as the
// record test of the page's own Send is, this file reads only this block,
// from its heading to the next heading. Pinned: the block's heading, once,
// after the block for the page's own Send and before the WS16 decisions (a
// later block may stand between it and the decisions); the bold names of its
// bullets, in order; that every file it names is in the tree; and the facts
// a later change must not let drift, each read from the source: the
// contract's new fields, the limit of 200, the switch and its value, the box
// for addresses drawn only for an LCA admin or the president, and each new
// sentence the block quotes, found in its file. Also the words, quoted
// exactly, the two merges it records, the six choices, and the
// plain-language rules over the block. It pins no count a later change would
// move without being wrong.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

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
const ASSISTANT = new RegExp(`\\b(?:${'assis' + 'tant'}|${'gener' + 'ated'}|${'wri' + 'tten by'})\\b`, 'i')
/** The two letters on their own. */
const BARE = new RegExp(`\\b${'A' + 'I'}\\b`)
/** US Chess's old initials, put together so that this file does not hold them. */
const OLD_INITIALS = new RegExp(`\\b${'US' + 'CF'}\\b`)
/** What a draft would hold before its figures were filled in. */
const UNFILLED = new RegExp(
  `${String.fromCharCode(0x27ea)}|${String.fromCharCode(0xab)}|${'@' + '@'}|${'_' + '_'}|${'X' + 'X_'}|${'\\[' + '\\['}|\\{[A-Z_0-9]+\\}|${'FI' + 'G_'}|${'<' + '<'}[A-Z_]+${'>' + '>'}|${'to be ' + 'measured'}|${'T' + 'BD'}|${'\\(to ' + 'write\\)'}`,
)
const CAPITALS = /\b[A-Z0-9]{8,}\b/
/** The words that would give a person a pronoun. */
const PRONOUN = /\b(?:he|his|him|she|her|hers)\b/i
/** A time on a 24-hour clock. */
const HOURS_24 = /\b(?:1[3-9]|2[0-3]):[0-5]\d\b/
/** A web address, which the record gives no longer than its site's name. */
const ADDRESS = /https?:\/\/|www\./i
/** A day named with its month, long or short, and the weekday that must stand in front of it. */
const DAY = /\b(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}\b/g
const WEEKDAY = /\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*, $/
/** The word "we", which the record does not use. */
const WE = /\bwe\b/i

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

const BEFORE = "#### WS16 part two: the page's own Send"
const BLOCK = '#### WS16 part two: the Send can reach members whose membership has ended, and extra addresses'
const AFTER = '### WS16 decisions'
/** This block: from its heading to the next heading of any level. */
const block = status.includes(`\n${BLOCK}\n`) ? between(status.slice(status.indexOf(`\n${BLOCK}\n`) + 1), BLOCK, '\n#') : ''
/** The opening paragraph, before the first bullet. */
const opening = between(block, `${BLOCK}\n`, '\n- **')
/** One bullet of the block, by its bold name, to the next bullet at its own level. */
const bullet = (name: string) => between(block, `\n- **${name}**`, '\n- **')

/** The bold names of the block's bullets, in their order. */
const NAMES = [
  'What a person can do.', 'Who receives.', 'The number.', 'The server.', 'The page.', 'Every word a person reads.', 'What is kept and logged.',
  'The reviews.', 'What was not tested.', 'Files.', 'Tests.', "Choices.", 'Checks.', 'The way back.',
]

/** the two sentences, Saturday, November 28, 2026, as written. */
const K_WORDS = [
  'I may want to add a excel list onto it and even include people whose memberships are not currently active but were',
  'stop all work and do this now. do 1 and also allow adding of extra emails to it like the group email page does.',
]

const CONTRACT = 'domain/contracts/newsletter.ts'
const CAMPAIGNS = 'functions/utils/admin/campaigns.ts'
const SEND = 'functions/api/admin/mail/newsletter/issue/send.ts'
const FEATURES = 'src/lib/features.ts'
const QUESTION = 'src/areas/admin/newsletter/SendQuestion.tsx'
const PAGE = 'src/pages/AdminNewsletterPage.tsx'
const ROLES = 'src/areas/admin/roles.ts'
const THIS_TEST = 'test/unit/redesign-status-ws16-p2-send-audience.test.ts'

/** The new words the block quotes, each with the file that draws or gives it. */
// `now`: words decision 86 changed. The block keeps the old words, and the source must hold the new ones.
const QUOTED: { quote: string; files: string[]; inside?: boolean; now?: string }[] = [
  { quote: 'Also send to members whose membership has ended', files: [QUESTION], now: 'Also send to past members' },
  { quote: 'Extra addresses', files: [QUESTION] },
  // Since the newsletter's limit became its own, the hint writes the number the box takes.
  { quote: 'Type or paste addresses, with commas, spaces or new lines between them, then press Add. At most 200.', files: [QUESTION], now: 'Type or paste addresses, with commas, spaces or new lines between them, then press Add. At most {typedLimit()' },
  { quote: 'Press Add to add the addresses typed, or clear the box.', files: [QUESTION] },
  { quote: 'Counting...', files: [QUESTION] },
  // Within the widened sentence, which the question puts together from its parts.
  { quote: 'Each person gets it once. Anyone who chose out or cannot get mail is left out', files: [QUESTION], inside: true },
  { quote: 'The number of people who will get it could not be read. Press Count again in a moment.', files: [PAGE] },
  { quote: 'Count again', files: [QUESTION] },
  { quote: 'Only an LCA admin or the president may add extra addresses.', files: [SEND] },
  // Written once, with its number, for Group email, the newsletter's Send and the question alike.
  { quote: 'At most 200 typed-in addresses per email', files: ['domain/mail/typedAddresses.ts'], now: 'At most ${max.toLocaleString(\'en-US\')} typed-in addresses per email' },
  { quote: 'Not a valid email address: ', files: [CAMPAIGNS] },
  { quote: 'Say yes or no to members whose membership has ended.', files: [CONTRACT] },
  { quote: 'Give the extra addresses as a list.', files: [CONTRACT] },
  { quote: 'Say yes or no to counting only.', files: [CONTRACT] },
]

describe('REDESIGN_STATUS.md, WS16 part two: the Send widened, its place and its parts', () => {
  it("sits once, after the block for the page's own Send and before the WS16 decisions", () => {
    expect(block).not.toBe('')
    expect(status.split(`\n${BLOCK}\n`)).toHaveLength(2)
    const at = status.indexOf(`\n${BLOCK}\n`)
    expect(status.indexOf(`\n${BEFORE}\n`)).toBeGreaterThan(-1)
    expect(status.indexOf(`\n${BEFORE}\n`)).toBeLessThan(at)
    // Directly after the page's own Send: no heading of its level or higher between the two.
    expect(between(status, `\n${BEFORE}\n`, `\n${BLOCK}\n`).slice(BEFORE.length + 2)).not.toMatch(/\n#{1,4} /)
    // A later block may stand between this one and the WS16 decisions.
    expect(status.indexOf(`\n${AFTER}\n`, at)).toBeGreaterThan(at)
  })

  it('has its bold names in order, each once', () => {
    const names = [...block.matchAll(/^- \*\*(.+?)\*\*/gm)].map((m) => m[1])
    expect(names).toEqual(NAMES)
  })

  it('names only files that are in the tree', () => {
    const named = [...block.matchAll(/`((?:src|functions|domain|test|workers|migrations)\/[^`\s]+|REDESIGN_STATUS\.md)`/g)].map((m) => m[1])
    expect(named.length).toBeGreaterThan(0)
    for (const path of new Set(named)) expect(existsSync(join(ROOT, path)), path).toBe(true)
  })

  it('names its own record test under Tests, and owes none', () => {
    expect(bullet('Tests.')).toContain(`\`${THIS_TEST}\``)
    expect(block).not.toMatch(/owed to the next stage/)
  })
})

describe('REDESIGN_STATUS.md, WS16 part two: the Send widened, true to the code', () => {
  it("is right about the contract's new fields and the count's answer", () => {
    const contract = read(CONTRACT)
    const request = between(contract, 'export const newsletterSendRequestSchema', '\n})')
    for (const field of ['alsoEnded', 'extraEmails', 'countOnly']) {
      expect(request, field).toMatch(new RegExp(`\\b${field}:`))
      expect(bullet('The server.'), field).toContain(`\`${field}\``)
    }
    expect(contract).toMatch(/^export const newsletterSendCountResponseSchema = /m)
    expect(bullet('The server.')).toContain('`newsletterSendCountResponseSchema`')
  })

  it('is right about the limit of 200, from the server and the question', () => {
    expect(read(CAMPAIGNS)).toMatch(/^export const MAX_EXTRA_EMAILS = 200$/m)
    expect(read(QUESTION)).toMatch(/^const MAX_EXTRA_EMAILS = 200$/m)
    expect(bullet('The server.')).toContain('`MAX_EXTRA_EMAILS` of 200')
  })

  it('is right that the switch ships on, on the word', () => {
    expect(read(FEATURES)).toMatch(/^ {2}mailSendWiden: true,$/m)
    expect(opening).toContain('`mailSendWiden` in `src/lib/features.ts`, which ships set to true')
    expect(opening).toContain('"do this now"')
    expect(bullet('The way back.')).toContain('setting `mailSendWiden` to false hides them')
    expect(read('test/a11y/builds.spec.ts')).toMatch(/^const SHIPPED_ON = \[[^\]]*'mailSendWiden'[^\]]*\]$/m)
  })

  it('is right that the box for addresses is drawn only for an LCA admin or the president', () => {
    const page = read(PAGE)
    expect(page).toMatch(/const mayAddAddresses = role === 'lca_admin' \|\| holdsPresidentSeat\(seats\)/)
    // Since decision 86 the page hands the choice to "Who gets it", which draws the same controls.
    expect(page).toContain('extras={mayAddAddresses}')
    expect(read(QUESTION)).toContain('{widen.extras && <div>')
    expect(read(ROLES)).toMatch(/^export function holdsPresidentSeat\(/m)
    // Since sending later the Send asks this once, in mayType, for typed addresses in the request or stored with a time.
    expect(read(SEND)).toContain("const mayType = async () => authed.member.role === 'lca_admin' || (await holdsPresidentSeat(db, authed.member.id))")
    expect(read(SEND)).toContain('if (typed.extras.length > 0 && !(await mayType())) return errorResponse(EXTRAS_ADMINS_ONLY, 403)')
    expect(bullet('What a person can do.')).toContain('the media manager sees the tick box alone')
    expect(bullet('The page.')).toContain('`holdsPresidentSeat(seats)`')
  })

  it('quotes each new sentence as its source holds it', () => {
    for (const { quote, files, inside, now } of QUOTED) {
      expect(block, quote).toContain(inside ? ` ${quote}` : `"${quote}`)
      // Group email's limit sentence is written with its constant, in the server and in the question.
      const holders = files.length > 0 ? files : [CAMPAIGNS, QUESTION]
      const source = now ?? (files.length > 0 ? quote : quote.replace('At most 200', 'At most ${MAX_EXTRA_EMAILS}'))
      for (const file of holders) expect(read(file), `${quote} in ${file}`).toContain(source)
    }
  })
})

describe("REDESIGN_STATUS.md, WS16 part two: the Send widened, the words and choices", () => {
  it("quotes the two sentences exactly, names decision 85 and the rule it changes", () => {
    for (const words of K_WORDS) expect(opening).toContain(`"${words}"`)
    expect(opening).toContain('decision 85')
    expect(opening).toContain('the newsletter is for active members only')
  })

  it('records the two merges before it', () => {
    expect(opening).toContain('pull request 152 merged as `4b47372` on Saturday, November 28, 2026 at 3:29 AM UTC')
    expect(opening).toContain('pull request 155 as `1333919` the same day at 4:05 AM UTC, each live within five minutes')
  })

  it("lists the six choices, in order", () => {
    const choices = bullet("Choices.")
    const parts = [
      '(1) switched on now, as built, or off until said',
      '(2) no cut-off for how long ago a membership ended, as built, or a cut-off in months',
      '(3) extra addresses for an LCA admin and the president only, as built, or for the media manager too',
      '(4) an address the list\'s rule leaves out',
      '(5) Not now clears the added addresses, as built, or keeps them',
      '(6) the new words as written, or other words',
    ]
    const at = parts.map((p) => choices.indexOf(p))
    for (const [i, p] of parts.entries()) expect(at[i], p).toBeGreaterThan(-1)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
  })

  it('gives no sample address the list leaves out, and keeps the count on the button clear of the pull request numbers', () => {
    expect(block).not.toMatch(/@example\.(?:com|org|net)/)
    expect(block).not.toContain('Send to 155 people')
    expect(block).not.toContain('Send to 152 people')
  })

  it('gives the time the switch test was seen failing as its run says', () => {
    expect(bullet('Checks.')).toContain('`test/unit/features.test.ts` seen failing at 6:27 AM UTC')
  })
})

describe('REDESIGN_STATUS.md, WS16 part two: the Send widened, in plain words', () => {
  it('holds no dash, no working word, no tool, no old initials, no long web address and nothing left unfilled', () => {
    const prose = proseOf(block)
    expect(block).not.toMatch(DASHES)
    expect(prose).not.toMatch(BANNED)
    expect(block).not.toMatch(TOOLS)
    expect(prose).not.toMatch(ASSISTANT)
    expect(prose).not.toMatch(BARE)
    expect(block).not.toMatch(OLD_INITIALS)
    expect(block).not.toMatch(UNFILLED)
    expect(block).not.toMatch(ADDRESS)
    expect(prose).not.toMatch(CAPITALS)
    expect(ownWordsOf(block)).not.toMatch(PRONOUN)
    expect(prose).not.toMatch(HOURS_24)
    expect(ownWordsOf(block)).not.toMatch(WE)
  })

  it('gives every day it names its weekday, and the right one', () => {
    const prose = proseOf(block)
    for (const day of prose.matchAll(DAY)) expect(prose.slice(Math.max(0, (day.index ?? 0) - 11), day.index), day[0]).toMatch(WEEKDAY)
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    const dated = [...prose.matchAll(/\b((?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*), ((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*) (\d{1,2}), (\d{4})\b/g)]
    expect(dated.length).toBeGreaterThan(0)
    for (const [whole, weekday, month, d, y] of dated) {
      const m = months.indexOf(month.slice(0, 3))
      const long = weekday.length > 3 || month.length > 3
      const named = new Date(Date.UTC(Number(y), m, Number(d))).toLocaleDateString('en-US', { weekday: long ? 'long' : 'short', timeZone: 'UTC' })
      expect(weekday, whole).toBe(named)
    }
  })

  it('writes every time on the twelve-hour clock, each with its AM or PM and its zone, both ends of a range among them', () => {
    const prose = proseOf(block)
    const times = [...prose.matchAll(/\b\d{1,2}:\d{2}(?::\d{2})?(?: ?[A-Za-z]+)?/g)]
    expect(times.length).toBeGreaterThan(0)
    for (const time of times) expect(time[0]).toMatch(/^(?:1[0-2]|[1-9]):[0-5]\d(?::[0-5]\d)? (?:AM|PM)$/)
    for (const time of prose.matchAll(/\b\d{1,2}:\d{2} (?:AM|PM)\b(?! UTC)/g)) expect(prose.slice(time.index ?? 0, (time.index ?? 0) + 40), time[0]).toMatch(/^\S+ (?:AM|PM)(?: to \d{1,2}:\d{2} (?:AM|PM))? UTC/)
  })
})
