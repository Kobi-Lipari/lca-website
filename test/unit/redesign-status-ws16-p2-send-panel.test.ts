// test/unit/redesign-status-ws16-p2-send-panel.test.ts
//
// REDESIGN_STATUS.md records decision 86: the choice of who gets one send of
// the newsletter moves into its own window, "Who gets it", and the tick box
// takes in every past member. Light, as the record test of the block before
// it is, this file reads only this block, from its heading to the next
// heading. Pinned: the block's heading, once, directly after the block for
// the Send widened and before the WS16 decisions (a later block may stand
// between it and the decisions); the bold names of its bullets, in order;
// that every file it names is in the tree; and the facts a later change must
// not let drift, each read from the source: the field kept by its name, the
// past members' rule, the switch and its value, the size of "Add people", and
// each new sentence the block quotes, found in its file. Also the words,
// quoted exactly, the merge it records, the three choices, the dated
// sentences left in the two older blocks, and the plain-language rules over
// the block. It pins no count a later change would move without being wrong.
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

const SEND_BLOCK = "#### WS16 part two: the page's own Send"
const BEFORE = '#### WS16 part two: the Send can reach members whose membership has ended, and extra addresses'
const BLOCK = '#### WS16 part two: who gets it, apart from the Send, and past members'
const AFTER = '### WS16 decisions'
/** A block of the record, from its heading to the next heading of any level. */
const blockOf = (heading: string) => (status.includes(`\n${heading}\n`) ? between(status.slice(status.indexOf(`\n${heading}\n`) + 1), heading, '\n#') : '')
const block = blockOf(BLOCK)
/** The opening paragraph, before the first bullet. */
const opening = between(block, `${BLOCK}\n`, '\n- **')
/** One bullet of the block, by its bold name, to the next bullet at its own level. */
const bullet = (name: string) => between(block, `\n- **${name}**`, '\n- **')

/** The bold names of the block's bullets, in their order. */
const NAMES = [
  'What a person can do.', 'Who receives.', 'The number.', 'The server.', 'The page.', 'Every word a person reads.', 'What is kept and logged.',
  'The reviews.', 'What was not tested.', 'Files.', 'Tests.', "Choices.", 'Checks.', 'The way back.',
]

/** the three sentences, Saturday, November 28, 2026, as written. */
const K_WORDS = [
  'maybe we should change the text or design of the "Send to XXX people" button to reflect this functionality and design and not scare people into thinking it just immediately sends.',
  'Maybe the 149 people will get it thing should be interactable to add more, maybe a plus button on the right of insdie of it? what do you think would look good to make our visuals plainly show that they can add more without them risking going into sending?',
  'Include the account but never a member people too because they were past members on other systems. 1',
]

/** The sentence an older block gains after each of its sentences this change made untrue. */
const DATED = "Changed on Saturday, November 28, 2026, by decision 86, as the block for who gets it, apart from the Send, and past members records:"

const CONTRACT = 'domain/contracts/newsletter.ts'
const LISTS = 'functions/utils/mail/lists.ts'
const FEATURES = 'src/lib/features.ts'
const QUESTION = 'src/areas/admin/newsletter/SendQuestion.tsx'
const WHO = 'src/areas/admin/newsletter/WhoGetsIt.tsx'
const CARD = 'src/areas/admin/newsletter/CountCard.tsx'
const LINE = 'src/areas/admin/newsletter/countLine.ts'
const BAR = 'src/areas/admin/newsletter/FootBar.tsx'
const PAGE = 'src/pages/AdminNewsletterPage.tsx'
const THIS_TEST = 'test/unit/redesign-status-ws16-p2-send-panel.test.ts'

/** The new words the block quotes, each with the file that draws it and, where the source builds it, the part it holds. */
const QUOTED: { quote: string; file: string; source?: string | RegExp }[] = [
  { quote: 'Add people', file: CARD },
  { quote: 'Who gets it', file: WHO, source: '>Who gets it<' },
  { quote: 'The LCA newsletter list: 155 people', file: WHO, source: 'The LCA newsletter list: {people}' },
  { quote: 'Also send to past members', file: QUESTION },
  { quote: 'Everyone with an account here whose membership is not active now.', file: QUESTION },
  { quote: 'Done', file: WHO, source: "'Done'" },
  { quote: '212 people will get it', file: LINE, source: ' people will get it`' },
  { quote: '155 on the list, plus past members and 2 extra addresses', file: LINE, source: " on the list, plus ${more.join(' and ')}" },
  { quote: 'Press Add to add the addresses typed, or clear the box.', file: QUESTION },
  { quote: 'Review and send', file: BAR },
  { quote: '155 on the LCA newsletter list', file: PAGE, source: " on the LCA newsletter list`" },
  { quote: 'Change', file: QUESTION, source: /^\s+Change$/m },
  { quote: 'Send to 212 people', file: QUESTION, source: 'yes: review ? `Send to ${people}`' },
  { quote: 'goes to the LCA newsletter list and also to past members', file: QUESTION, source: 'the LCA newsletter list and also to ${more.join(' },
]

describe('REDESIGN_STATUS.md, WS16 part two: who gets it, its place and its parts', () => {
  it('sits once, directly after the block for the Send widened and before the WS16 decisions', () => {
    expect(block).not.toBe('')
    expect(status.split(`\n${BLOCK}\n`)).toHaveLength(2)
    const at = status.indexOf(`\n${BLOCK}\n`)
    expect(status.indexOf(`\n${BEFORE}\n`)).toBeGreaterThan(-1)
    expect(status.indexOf(`\n${BEFORE}\n`)).toBeLessThan(at)
    // Directly after the Send widened: no heading of its level or higher between the two.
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

  it('names its own record test and both new files', () => {
    expect(bullet('Tests.')).toContain(`\`${THIS_TEST}\``)
    expect(bullet('Files.')).toContain(`New: \`${WHO}\` and \`${LINE}\``)
    expect(block).not.toMatch(/owed to the next stage/)
  })
})

describe('REDESIGN_STATUS.md, WS16 part two: who gets it, true to the code', () => {
  it('is right that the field keeps its name, so the contract does not move', () => {
    const request = between(read(CONTRACT), 'export const newsletterSendRequestSchema', '\n})')
    for (const field of ['alsoEnded', 'extraEmails', 'countOnly']) expect(request, field).toMatch(new RegExp(`\\b${field}:`))
    expect(bullet('The server.')).toContain('keeps its name, `alsoEnded`')
    expect(read(LISTS)).toMatch(/^ {2}ended: number$/m)
    expect(bullet('The server.')).toContain('keeps its key, `ended`')
  })

  it("is right about the past members' rule: an ended membership and an account that never had one", () => {
    const lists = read(LISTS)
    expect(lists).toMatch(/^const ENDED_MEMBER = memberOf\('expired', 'none'\)$/m)
    expect(lists).toContain("m.role <> 'guest'")
    expect(bullet('Who receives.')).toContain("`memberOf('expired', 'none')`")
    expect(bullet('The way back.')).toContain("`memberOf('expired')`")
  })

  it('is right that it ships behind the switch of the block before, set on', () => {
    expect(read(FEATURES)).toMatch(/^ {2}mailSendWiden: true,$/m)
    expect(opening).toContain('`mailSendWiden` in `src/lib/features.ts`, which ships set to true')
    expect(read(PAGE)).toMatch(/FEATURES\.mailSendWiden \? whoChoice : NO_ONE_ADDED/)
    expect(bullet('The way back.')).toContain('Setting `mailSendWiden` to false hides "Add people"')
  })

  it('is right about the size of "Add people", outlined and never gold', () => {
    const card = read(CARD)
    const button = between(card, 'export function AddPeopleButton', '\n}')
    expect(button).toContain('min-h-12')
    expect(button).toContain('md:min-h-11')
    expect(button).toContain('<Plus className="size-4" aria-hidden="true" />')
    expect(button).not.toMatch(/gold/)
    expect(bullet('The page.')).toContain('at least 48 pixels high on a phone and 44 above')
  })

  it('quotes each new sentence as its source holds it', () => {
    for (const { quote, file, source } of QUOTED) {
      expect(block, quote).toContain(`"${quote}`)
      const text = read(file)
      if (source instanceof RegExp) expect(text, `${quote} in ${file}`).toMatch(source)
      else expect(text, `${quote} in ${file}`).toContain(source ?? quote)
    }
    expect(read(LINE)).toContain("more.push('past members')")
    expect(read(QUESTION)).toContain("more.push('past members')")
  })
})

describe("REDESIGN_STATUS.md, WS16 part two: who gets it, the words, choices and the older blocks", () => {
  it("quotes the three sentences exactly, names decision 86 and the merge before it", () => {
    for (const words of K_WORDS) expect(opening).toContain(`"${words}"`)
    expect(opening).toContain("decision 86")
    expect(opening).toContain('merged as `54c96cb` on Saturday, November 28, 2026 at 3:09 PM UTC and was live by 3:11 PM UTC')
  })

  it("lists the three choices, in order", () => {
    const choices = bullet("Choices.")
    const parts = [
      '(1) the new words as written, or other words',
      '(2) the choice kept while the page is open, as built, or cleared each time "Who gets it" closes',
      '(3) on a tablet',
    ]
    const at = parts.map((p) => choices.indexOf(p))
    for (const [i, p] of parts.entries()) expect(at[i], p).toBeGreaterThan(-1)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
  })

  it('leaves the older blocks their words, each untrue sentence followed by a dated one', () => {
    const widened = blockOf(BEFORE)
    // The old words stay as written.
    expect(widened).toContain('a tick box, "Also send to members whose membership has ended"')
    expect(widened).toContain("an account that never held a membership, `'none'`, is not included")
    expect(widened.split(DATED).length - 1).toBeGreaterThanOrEqual(6)
    expect(widened).toContain(`is not included, and there is no cut-off in months. ${DATED}`)
    const send = blockOf(SEND_BLOCK)
    expect(send).toContain('presses the gold Send on the page\'s bar, for example "Send to 155 people".')
    expect(send).toContain(`for example "Send to 155 people". ${DATED} with \`mailSendWiden\` on, as it ships, the gold button reads "Review and send".`)
  })
})

describe('REDESIGN_STATUS.md, WS16 part two: who gets it, in plain words', () => {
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
    expect(block).not.toMatch(/@example\.(?:com|org|net)/)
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
