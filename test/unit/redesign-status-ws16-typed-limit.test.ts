// test/unit/redesign-status-ws16-typed-limit.test.ts
//
// REDESIGN_STATUS.md records the newsletter taking 1,000 typed addresses for
// one send. Light, as change D's record test is, this file reads only this
// block, from its heading to the next heading. Pinned: the place, once, after
// change D and before the WS16 decisions; the bold names of its bullets, in
// order; that every file it names is in the tree; the claims that keep the
// record and the code from drifting, each read from the source: the shared
// limit and its words, Group email's 200, the switch still off and the
// worker's size; and the plain-language rules over what the block wrote. Its
// date is the commit's day.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { NEWSLETTER_MAX_EXTRA_EMAILS, tooManyTypedWords } from '../../domain/mail/typedAddresses'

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
/** A web address or an email address. */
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

const BEFORE = '#### WS16 part 3, change D: the tournament starter and the events to announce'
const BLOCK = '#### WS16 part 3: the newsletter takes 1,000 typed addresses'
const AFTER = '### WS16 decisions'
/** This block: from its heading to the next heading of any level. */
const block = status.includes(`\n${BLOCK}\n`) ? between(status.slice(status.indexOf(`\n${BLOCK}\n`) + 1), BLOCK, '\n#') : ''
/** One bullet of the block, by its bold name, to the next bullet. */
const bullet = (name: string) => between(block, `\n- **${name}**`, '\n- **')

const NAMES = ['The limit.', 'Group email.', 'Other limits.', 'The page.', 'A pasted column.', 'The switch.', "The worker's size.", 'Files.', 'Tests.', 'The way back.']

const CAMPAIGNS = 'functions/utils/admin/campaigns.ts'
const QUESTION = 'src/areas/admin/newsletter/SendQuestion.tsx'

describe('REDESIGN_STATUS.md, the newsletter takes 1,000 typed addresses: its place and its parts', () => {
  it('sits once, inside WS16, after change D and before the WS16 decisions', () => {
    expect(block).not.toBe('')
    expect(status.split(`\n${BLOCK}\n`)).toHaveLength(2)
    const before = status.indexOf(`\n${BEFORE}\n`)
    const at = status.indexOf(`\n${BLOCK}\n`)
    const after = status.indexOf(`\n${AFTER}\n`)
    expect(before).toBeGreaterThan(0)
    expect(at).toBeGreaterThan(before)
    expect(after).toBeGreaterThan(at)
    expect(status.slice(before, at)).not.toContain('\n### ')
  })

  it('has the bullets it names, in order, once each', () => {
    expect([...block.matchAll(/\n- \*\*([^*]+)\*\*/g)].map((m) => m[1])).toEqual(NAMES)
  })

  it('names only files that are in the tree', () => {
    const named = [...block.matchAll(/`((?:functions|domain|workers|test|src)\/[^`]+?\.(?:ts|tsx|toml))`/g)].map((m) => m[1])
    expect(named.length).toBeGreaterThan(8)
    for (const file of named) expect(existsSync(join(ROOT, file)), file).toBe(true)
  })

  it("is dated by the commit's day, with its weekday, and names its base and decisions", () => {
    expect(block).toContain('This block, dated Wednesday, December 2, 2026, about 5:50 PM CST')
    expect(block).toContain('cut from `main` at `df2e1ea`')
    expect(block).toContain('(decisions 85 and 86)')
  })
})

describe('REDESIGN_STATUS.md, the newsletter takes 1,000 typed addresses: the claims, read from the code', () => {
  it('gives the shared limit and its words as the code holds them', () => {
    expect(NEWSLETTER_MAX_EXTRA_EMAILS).toBe(1000)
    expect(tooManyTypedWords(NEWSLETTER_MAX_EXTRA_EMAILS)).toBe('At most 1,000 typed-in addresses per email')
    expect(bullet('The limit.')).toContain(`"${tooManyTypedWords(NEWSLETTER_MAX_EXTRA_EMAILS)}"`)
    for (const file of ['functions/api/admin/mail/newsletter/issue/send.ts', 'functions/api/admin/mail/newsletter/issue/schedule.ts']) {
      expect(read(file), file).toMatch(/typedAddresses\((?:named|asked)\.extraEmails, NEWSLETTER_MAX_EXTRA_EMAILS\)/)
    }
    expect(read(QUESTION)).toContain('FEATURES.mailExtrasThousand ? NEWSLETTER_MAX_EXTRA_EMAILS : MAX_EXTRA_EMAILS')
  })

  it("keeps Group email's 200 and its words", () => {
    expect(read(CAMPAIGNS)).toMatch(/^export const MAX_EXTRA_EMAILS = 200$/m)
    expect(read('functions/api/admin/campaigns.ts')).toContain('typedAddresses(body.extraEmails)')
    expect(bullet('Group email.')).toContain(`"${tooManyTypedWords(200)}"`)
  })

  it('the switch ships on', () => {
    expect(read('src/lib/features.ts')).toMatch(/^ {2}mailExtrasThousand: true,$/m)
    expect(bullet('The switch.')).toContain('`mailExtrasThousand` in `src/lib/features.ts`, on')
  })

  it("gives the worker's size as measured, the same before and after", () => {
    const sizes = [...bullet("The worker's size.").matchAll(/(\d+\.\d\d) KiB, gzip (\d+\.\d\d) KiB/g)].map((m) => [Number(m[1]), Number(m[2])])
    expect(sizes).toEqual([[153.56, 41.32]])
    expect(bullet("The worker's size.")).toContain("byte for byte the base's")
    expect(read('workers/daily-emails/src/index.ts')).not.toContain('typedAddresses')
  })
})

describe('REDESIGN_STATUS.md, the newsletter takes 1,000 typed addresses: plain language', () => {
  it('keeps the dashes, the working words, any tool, a person spoken of, a pronoun, "we", UTC and the unfilled out, and gives every date its weekday', () => {
    expect(block.length).toBeGreaterThan(2000)
    for (const rule of [DASHES, BANNED, TOOLS, ASSISTANT, BARE, OLD_INITIALS, UNFILLED, SPOKEN_OF, UTC, ADDRESS]) expect(block).not.toMatch(rule)
    expect(proseOf(block)).not.toMatch(HOURS_24)
    expect(ownWordsOf(block)).not.toMatch(PRONOUN)
    expect(ownWordsOf(block)).not.toMatch(WE)
    for (const m of block.matchAll(DAY)) expect(block.slice(Math.max(0, m.index! - 16), m.index!), m[0]).toMatch(WEEKDAY)
    for (const m of block.matchAll(/\b\d{1,2}:\d{2} (?:AM|PM)\b/g)) expect(m[0]).toMatch(/^(?:[1-9]|1[0-2]):[0-5]\d (?:AM|PM)$/)
  })
})
