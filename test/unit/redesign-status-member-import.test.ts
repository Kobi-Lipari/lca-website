// test/unit/redesign-status-member-import.test.ts
//
// REDESIGN_STATUS.md records Admin's "Add past members" (decision 103).
// Light, as the typed addresses' record test is, this file reads only this
// block, from its heading to the next heading. Pinned: the place, once, after
// the typed addresses' block and before the WS16 decisions; the bold names of
// its bullets, in order; that every file it names is in the tree; the claims
// that keep the record and the code from drifting, each read from the source:
// the switch and its server half both off, the placeholder name, the sizes of
// a request and a run, the words a person meets, no migration and the handler
// count; and the plain-language rules over what the block wrote. Its date is
// the commit's day.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PAST_MEMBER_NAME, PAST_MEMBERS_PER_REQUEST, PAST_MEMBERS_PER_RUN } from '../../domain/members/pastMember'
import { MEMBER_IMPORT_ON } from '../../functions/utils/admin/switches'

const ROOT = resolve(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')
const status = read('REDESIGN_STATUS.md')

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

const BEFORE = '#### WS16 part 3: the newsletter takes 1,000 typed addresses'
const BLOCK = '#### WS16: Add past members as accounts they can claim'
const AFTER = '### WS16 decisions'
/** This block: from its heading to the next heading of any level. */
const block = status.includes(`\n${BLOCK}\n`) ? between(status.slice(status.indexOf(`\n${BLOCK}\n`) + 1), BLOCK, '\n#') : ''
/** One bullet of the block, by its bold name, to the next bullet. */
const bullet = (name: string) => between(block, `\n- **${name}**`, '\n- **')

const NAMES = [
  'The tool.', 'The server.', 'Sign-in.', 'Counts in Admin.', 'The placeholder name.', 'Delete member.', 'Families.', 'Other sign-in providers.',
  'Settings it depends on.', 'The hand check.', 'Migration.', "The worker's size.", 'Files.', 'Tests.', 'The way back.',
]

describe('REDESIGN_STATUS.md, Add past members: its place and its parts', () => {
  it('sits once, inside WS16, after the typed addresses and before the WS16 decisions', () => {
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
    const named = [...block.matchAll(/`((?:functions|domain|workers|test|src)\/[^`]+?\.(?:ts|tsx|toml|json))`/g)].map((m) => m[1])
    expect(named.length).toBeGreaterThan(30)
    for (const file of named) expect(existsSync(join(ROOT, file)), file).toBe(true)
  })

  it("is dated by the commit's day, with its weekday, and names its base and decision", () => {
    expect(block).toContain('This block, dated Wednesday, December 2, 2026, about 7:55 PM CST')
    expect(block).toContain('cut from `main` at `ac98b2c`')
    expect(block).toContain('(decision 103)')
  })
})

describe('REDESIGN_STATUS.md, Add past members: the claims, read from the code', () => {
  it('the switch and its server half both ship off', () => {
    expect(read('src/lib/features.ts')).toMatch(/^ {2}memberImport: false,$/m)
    expect(MEMBER_IMPORT_ON).toBe(false)
    expect(block).toContain('the switch `memberImport` off and the server constant `MEMBER_IMPORT_ON` off')
  })

  it('gives the placeholder name, the sizes and the words as the code holds them', () => {
    expect(bullet('The server.')).toContain(`"${PAST_MEMBER_NAME}"`)
    expect(PAST_MEMBERS_PER_REQUEST).toBe(25)
    expect(PAST_MEMBERS_PER_RUN).toBe(2000)
    expect(bullet('The tool.')).toContain('25 at a time')
    expect(bullet('The tool.')).toContain('at most 2,000 a run')
    const words: Array<[string, string]> = [
      ['src/pages/RegisterPage.tsx', 'To set your'],
      ['src/pages/LoginPage.tsx', 'No password yet? Use Forgot password to set one.'],
      ['src/pages/ForgotPasswordPage.tsx', 'Too many requests just now. Try again in an hour.'],
      ['functions/api/me.ts', "'Enter your name.'"],
      ['src/areas/admin/components/MembersTable.tsx', "'No name yet'"],
      ['src/areas/admin/components/MembersTable.tsx', 'with no name yet'],
    ]
    for (const [file, piece] of words) expect(read(file), `${file}: ${piece}`).toContain(piece)
    expect(bullet('Sign-in.')).toContain('"No password yet? Use Forgot password to set one."')
    expect(bullet('Counts in Admin.')).toContain('"No name yet"')
  })

  it('has no migration, and the handler files are 120', () => {
    expect(readdirSync(join(ROOT, 'migrations')).some((f) => /member.?import/i.test(f))).toBe(false)
    expect(bullet('Migration.')).toContain('None.')
    expect(bullet('The server.')).toContain('the 120th handler file')
    expect(read('test/unit/routes.test.ts')).toContain('finds the 120 handler files')
  })

  it("says the worker's size was not measured, and why the bundle barely moves", () => {
    expect(bullet("The worker's size.")).toContain('Not measured')
    expect(bullet("The worker's size.")).toContain('The dry run is owed before the merge.')
    expect(read('functions/utils/mail/lists.ts')).toMatch(/^export const MEMBER_ADDRESS = /m)
    expect(read('workers/daily-emails/src/index.ts')).not.toContain('pastMember')
  })
})

describe('REDESIGN_STATUS.md, Add past members: plain language', () => {
  it('keeps the dashes, the working words, any tool, a person spoken of, a pronoun, "we", UTC and the unfilled out, and gives every date its weekday', () => {
    expect(block.length).toBeGreaterThan(4000)
    for (const rule of [DASHES, BANNED, TOOLS, ASSISTANT, BARE, OLD_INITIALS, UNFILLED, SPOKEN_OF, UTC, ADDRESS]) expect(block).not.toMatch(rule)
    expect(proseOf(block)).not.toMatch(HOURS_24)
    expect(ownWordsOf(block)).not.toMatch(PRONOUN)
    expect(ownWordsOf(block)).not.toMatch(WE)
    for (const m of block.matchAll(DAY)) expect(block.slice(Math.max(0, m.index! - 16), m.index!), m[0]).toMatch(WEEKDAY)
    for (const m of block.matchAll(/\b\d{1,2}:\d{2} (?:AM|PM)\b/g)) expect(m[0]).toMatch(/^(?:[1-9]|1[0-2]):[0-5]\d (?:AM|PM)$/)
  })
})
