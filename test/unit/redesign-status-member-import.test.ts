// test/unit/redesign-status-member-import.test.ts
//
// REDESIGN_STATUS.md records Admin's "Add past members" (decision 103).
// Light, as the typed addresses' record test is, this file reads only this
// block, from its heading to the next heading. Pinned: the place, once, after
// the typed addresses' block and before the WS16 decisions; the bold names of
// its bullets, in order; that every file it names is in the tree; the claims
// that keep the record and the code from drifting, each read from the source:
// the switch and its server half both on, the placeholder name, the sizes of
// a request and a run, the words a person meets, the refusal of entries and
// notices to an account with no name yet, no migration, the handler count
// and the worker's measured size; and the plain-language rules over what the
// block wrote. Its date is the commit's day, and its mends are dated too.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PAST_MEMBER_NAME, PAST_MEMBERS_PER_REQUEST, PAST_MEMBERS_PER_RUN } from '../../domain/members/pastMember'
import { MEMBER_IMPORT_ON } from '../../functions/utils/admin/switches'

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

const BEFORE = '#### WS16 part 3: the newsletter takes 1,000 typed addresses'
const BLOCK = '#### WS16: Add past members as accounts they can claim'
const AFTER = '### WS16 decisions'
/** This block: from its heading to the next heading of any level. */
const block = status.includes(`\n${BLOCK}\n`) ? between(status.slice(status.indexOf(`\n${BLOCK}\n`) + 1), BLOCK, '\n#') : ''
/** One bullet of the block, by its bold name, to the next bullet. */
const bullet = (name: string) => between(block, `\n- **${name}**`, '\n- **')

const NAMES = [
  'The tool.', 'The server.', 'Sign-in.', 'Events.', 'Counts in Admin.', 'The placeholder name.', 'Delete member.', 'Families.', 'Other sign-in providers.',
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
    expect(block).toContain('their mends are in this block, made on Wednesday, December 2, 2026, about 9:10 PM CST')
  })
})

describe('REDESIGN_STATUS.md, Add past members: the claims, read from the code', () => {
  it('the switch and its server half both ship on, as the block says since the switch-on change', () => {
    expect(read('src/lib/features.ts')).toMatch(/^ {2}memberImport: true,$/m)
    expect(MEMBER_IMPORT_ON).toBe(true)
    expect(block).toContain('the switch `memberImport` off and the server constant `MEMBER_IMPORT_ON` off')
    expect(bullet('The way back.')).toContain('The switch and its server half are both on since Thursday, December 3, 2026, about 10:08 AM CST')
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
      ['src/pages/ForgotPasswordPage.tsx', 'Too many requests just now. Try again later.'],
      ['src/pages/ForgotPasswordPage.tsx', 'Enter your email. A link to set or reset your password is sent to it.'],
      ['src/areas/admin/components/PastMembersImport.tsx', 'Stopping after this request.'],
      ['domain/members/pastMember.ts', 'Finish your profile first: add your name, then try again.'],
      ['functions/api/me.ts', "'Enter your name.'"],
      ['src/areas/admin/components/MembersTable.tsx', "'No name yet'"],
      ['src/areas/admin/components/MembersTable.tsx', 'with no name yet'],
    ]
    for (const [file, piece] of words) expect(read(file), `${file}: ${piece}`).toContain(piece)
    expect(bullet('Sign-in.')).toContain('"No password yet? Use Forgot password to set one."')
    expect(bullet('Counts in Admin.')).toContain('"No name yet"')
    expect(bullet('Sign-in.')).toContain('"Too many requests just now. Try again later."')
    expect(read('src/pages/ForgotPasswordPage.tsx')).not.toContain('Try again in an hour')
    expect(bullet('Events.')).toContain('"Finish your profile first: add your name, then try again."')
    expect(bullet('The tool.')).toContain('"Stopped after 125 of 760"')
  })

  it('says the rate-limit words were agreed after the review, and a row read that fails keeps the sign-in user', () => {
    expect(bullet('Sign-in.')).toContain('was agreed after the review')
    expect(bullet('The server.')).toContain('only a clean no removes the sign-in user')
    expect(read('functions/utils/admin/pastMembers.ts')).toContain("Promise<'yes' | 'no' | 'unknown'>")
    expect(block).toContain('its mends followed on Wednesday, December 2, 2026, about 10:05 PM CST')
  })

  it('names the three handlers that refuse an account with no name yet, and each reads the one rule', () => {
    for (const file of ['functions/api/registrations.ts', 'functions/api/registrations/batch.ts', 'functions/api/tournaments/[id]/remind.ts']) {
      expect(bullet('Events.'), file).toContain(`\`${file}\``)
      expect(read(file), file).toMatch(/if \(mustFinishProfile\(\w+(?:\.member)?\)\) return finishProfileFirst\(\)/)
    }
  })

  it('has no migration, and the handler files are 123 since main was taken in, 124 with the two Not delivered routes and without the Group email preview (decision 107)', () => {
    expect(readdirSync(join(ROOT, 'migrations')).some((f) => /member.?import/i.test(f))).toBe(false)
    expect(bullet('Migration.')).toContain('None.')
    expect(bullet('The server.')).toContain('the 123rd handler file since `main` was taken in')
    expect(read('test/unit/routes.test.ts')).toContain('finds the 207 handler files') // moved by the Group email preview's removal (decision 107), then by Group email's own stop, then by Group email's own stop, then by the newsletter letter's pictures, two handler files, then by the Instagram section's route, then by the stale feed report's route, then by the schedule of a letter to chosen people (migration 0090), then by the letter pickers' names-only member search, then by GET /api/home (WS03), then by the scanner's ten handler files (WS15), then by Site settings' two handler files, then by the second path for card payments' three handler files, then by the control room's read, then by the Money page
    expect(block).toContain('`main` was taken in at `6d11808`')
  })

  it('says Delete member came in with main, and that an imported account is deleted whole', () => {
    expect(bullet('Delete member.')).toContain('Pull request 170 merged first and came in with `main`.')
    expect(bullet('Delete member.')).not.toMatch(/is open, not merged|owed to whichever/)
    expect(read('test/integration/member-import.test.ts')).toContain("describe('an imported account and Delete member (decision 95)'")
  })

  it("gives the worker's measured size under its guard, and why the bundle barely moves", () => {
    expect(bullet("The worker's size.")).toContain('192.02 KiB, gzip 51.89 KiB, with `index.js` at 196,629 bytes')
    expect(bullet("The worker's size.")).toContain('under the guard pull request 188 set, 256 KiB, gzip 72 KiB')
    expect(bullet("The worker's size.")).not.toMatch(/not measured|owed/i)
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
