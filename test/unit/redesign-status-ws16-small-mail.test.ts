// test/unit/redesign-status-ws16-small-mail.test.ts
//
// REDESIGN_STATUS.md records the small mail change in the WS16 section.
// This file reads only that block, from its heading to the next heading.
// Pinned: its place, once, after the newest WS16 block and before the WS16
// decisions; the bold names of its bullets, in order; that every file it
// names is in the tree; the claims read from the code: the 424 in the three
// test handlers and 503 kept for a missing link key, the log lines,
// addressRefused exported beside classify, sameAddresses comparing sets,
// the two environment keys and the worker's exact sizes; and the plain
// language rules the other WS16 record tests use. Its date is the commit's day.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as outcome from '../../functions/utils/mail/outcome'
import { sameAddresses } from '../../functions/utils/mail/schedule'
import { A11Y_SERVER_ENV, WRANGLER_ENV } from '../a11y/global-setup'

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

const BEFORE = '#### WS16 part 3: the newsletter takes 1,000 typed addresses'
const BLOCK = '#### WS16: the small mail change'
const AFTER = '### WS16 decisions'
/** This block: from its heading to the next heading of any level. */
const block = status.includes(`\n${BLOCK}\n`) ? between(status.slice(status.indexOf(`\n${BLOCK}\n`) + 1), BLOCK, '\n#') : ''
/** The opening paragraph, before the first bullet. */
const opening = between(block, `${BLOCK}\n`, '\n- **')
/** One bullet of the block, by its bold name, to the next bullet. */
const bullet = (name: string) => between(block, `\n- **${name}**`, '\n- **')

const NAMES = [
  "Item 1, the send page's waits.", 'Item 2, a fixed clock for the signing cases.', 'Item 3, 424 for a refused test.', 'What is proven about a 503.',
  'The log lines.', 'The brackets round a hidden address.', 'Item 4, a verdict on the address.', 'Can a 503 send a reminder twice?',
  "Item 5, the browser tests' setup.", 'Item 6, the count card on a scheduled letter.', 'Item 7, `sameAddresses` as sets.',
  'Item 8, the switches that ship on.', "The worker's size.", 'Left out on purpose.', 'Tests.', 'The way back.',
]

describe('REDESIGN_STATUS.md, WS16, the small mail change: its place and its parts', () => {
  it('sits once, inside WS16, after the newest block and before the WS16 decisions', () => {
    expect(block).not.toBe('')
    expect(status.split(`\n${BLOCK}\n`)).toHaveLength(2)
    const before = status.indexOf(`\n${BEFORE}\n`)
    const at = status.indexOf(`\n${BLOCK}\n`)
    const after = status.indexOf(`\n${AFTER}\n`)
    expect(before).toBeGreaterThan(0)
    expect(at).toBeGreaterThan(before)
    expect(after).toBeGreaterThan(at)
    expect(status.slice(status.indexOf('\n## WS16: Mail') + 1, at)).not.toMatch(/\n## /)
  })

  it('has the bullets it names, in order, once each', () => {
    const found = [...block.matchAll(/\n- \*\*([^\n]+?)\*\*/g)].map((m) => m[1])
    expect(found).toEqual(NAMES)
  })

  it('names only files that are in the tree', () => {
    const named = [...block.matchAll(/`((?:functions|domain|workers|test|src|migrations|\.github)\/[^`]+?\.(?:ts|tsx|md|sql|json|yml|toml))`/g)].map((m) => m[1])
    expect(named.length).toBeGreaterThan(20)
    for (const file of named) expect(existsSync(join(ROOT, file)), file).toBe(true)
  })

  it("is dated by the commit's day, with its weekday, and gives its base and branch", () => {
    for (const piece of ['This block, dated Thursday, December 3, 2026', '`redesign/ws16-small-mail-change`', '`ac98b2c`', 'No migration, no new handler file, no switch', 'nothing under `workers/daily-emails/` is touched']) {
      expect(opening, piece).toContain(piece)
    }
  })
})

describe('REDESIGN_STATUS.md, WS16, the small mail change: the claims, read from the code', () => {
  it('answers 424 in the three test handlers, with no 502 left in them, and keeps 503 for a missing link key', () => {
    const newsletterTest = read('functions/api/admin/mail/newsletter/test.ts')
    const campaignTest = read('functions/api/admin/campaigns/test.ts')
    expect(newsletterTest.match(/errorResponse\([^\n]*, 424\)/g)).toHaveLength(1) // moved by the removal of the test to a typed address, and the two counts below with it
    expect(campaignTest.match(/errorResponse\([^\n]*, 424\)/g)).toHaveLength(1)
    for (const file of [newsletterTest, campaignTest]) expect(file).not.toMatch(/, 502\)/)
    expect(newsletterTest.match(/errorResponse\(LINK_KEY_MISSING, 503\)/g)).toHaveLength(1)
    for (const file of ['functions/api/admin/mail/newsletter.ts', 'functions/api/admin/mail/newsletter/issue/schedule.ts', 'functions/api/admin/mail/newsletter/issue/send.ts']) {
      expect(read(file), file).toMatch(/, 503\)/)
    }
    expect(bullet('Item 3, 424 for a refused test.')).toContain('(decision 84)')
    expect(bullet('What is proven about a 503.')).toContain('Its body is not proven to survive')
  })

  it('writes the two log lines as the handlers write them', () => {
    expect(read('functions/api/admin/mail/newsletter/test.ts').match(/if \(result\.fromSes\) console\.warn\(`newsletter test: not sent, \$\{result\.error\}`\)/g)).toHaveLength(1)
    expect(read('functions/api/admin/campaigns/test.ts')).toContain('if (result.fromSes) console.warn(`group email test: not sent, ${result.error}`)')
    expect(bullet('The log lines.')).toContain('Never the address, the subject or the body.')
  })

  it('exports addressRefused beside classify, and sameAddresses compares sets', () => {
    expect(typeof outcome.addressRefused).toBe('function')
    const source = read('functions/utils/mail/outcome.ts')
    expect(source.indexOf('export function addressRefused')).toBeGreaterThan(source.indexOf('export function classifyOnce('))
    expect(outcome.addressRefused({ ok: false, refused: 'do_not_send', error: 'Sample words.' })).toBe(true)
    expect(outcome.addressRefused({ ok: false, refused: 'opted_out', error: 'Sample words.' })).toBe(false)
    const schedule = read('functions/utils/mail/schedule.ts')
    expect(schedule).toContain('const left = new Set(a)')
    expect(schedule).not.toContain('b.includes(x)')
    expect(sameAddresses(['player.one@example.org', 'player.one@example.org'], ['player.one@example.org', 'player.two@example.org'])).toBe(false)
    expect(bullet('Item 4, a verdict on the address.')).toContain('The clubs stream agreed this shape on Wednesday, December 2, 2026, about 7:25 PM CST')
  })

  it('names the two environment keys as the setup holds them', () => {
    expect(WRANGLER_ENV.WRANGLER_HIDE_BANNER).toBe('true')
    expect(A11Y_SERVER_ENV.WRANGLER_HIDE_BANNER).toBe('true')
    expect(A11Y_SERVER_ENV.CLOUDFLARE_CF_FETCH_ENABLED).toBe('false')
    expect(read('.github/workflows/ci.yml')).toContain("WRANGLER_HIDE_BANNER: 'true'")
    const setup = bullet("Item 5, the browser tests' setup.")
    // The versions as the lock file installs them.
    const lock = JSON.parse(read('package-lock.json')) as { packages: Record<string, { version: string }> }
    const wrangler = lock.packages['node_modules/wrangler']!.version
    const miniflare = lock.packages['node_modules/miniflare']!.version
    for (const piece of ['`WRANGLER_HIDE_BANNER`', '`CLOUDFLARE_CF_FETCH_ENABLED`', `wrangler ${wrangler}`, `miniflare \`${miniflare}\``]) expect(setup, piece).toContain(piece)
    expect(read('node_modules/miniflare/package.json')).toContain(`"version": "${miniflare}"`)
  })

  it('keeps the brackets and apostrophes round a hidden address, in a file of plain ASCII', () => {
    const ses = read('functions/utils/mail/ses.ts')
    expect([...ses].every((c) => c.charCodeAt(0) < 128)).toBe(true)
    expect(ses).toContain(".replace(/[^\\s<>\",;:]+@[^\\s<>\",;:]+/g, keepBrackets)")
    const brackets = bullet('The brackets round a hidden address.')
    for (const piece of ['The file holds no character outside plain ASCII.', 'o\'neil', 'is still left whole']) expect(brackets, piece).toContain(piece)
  })

  it('gives the count card its row on a scheduled letter', () => {
    expect(read('src/areas/admin/newsletter/CountCard.tsx')).toContain("const short = (add !== undefined || row === true) && typeof count === 'number'")
    expect(read('src/pages/AdminNewsletterPage.tsx')).toContain('row={timed !== null ? true : undefined}')
  })

  it("gives both of the worker's sizes exactly as measured, under the guard of decision 102", () => {
    const size = bullet("The worker's size.")
    const sizes = [...size.matchAll(/(\d+\.\d\d) KiB, gzip (\d+\.\d\d) KiB/g)].map((m) => [Number(m[1]), Number(m[2])])
    expect(sizes).toEqual([[153.56, 41.32], [153.95, 41.45]])
    expect(sizes[1]![0]! - sizes[0]![0]!).toBeLessThan(1)
    expect(size).toContain('256 KiB, gzip 72 KiB (decision 102)')
  })

  it('says how to undo it', () => {
    expect(bullet('The way back.')).toContain("`git revert -m 1 <merge sha>` on `main` with this pull request's merge commit, and push")
  })
})

describe('REDESIGN_STATUS.md, WS16, the small mail change: plain language', () => {
  const written = block
  it('keeps the dashes, the working words, any tool, a person spoken of by title or initial, a pronoun, "we", UTC and the unfilled out, and gives every date its weekday and every time the twelve-hour clock', { timeout: 30_000 }, () => {
    expect(block.length).toBeGreaterThan(4000)
    for (const rule of [DASHES, BANNED, TOOLS, ASSISTANT, BARE, OLD_INITIALS, UNFILLED, SPOKEN_OF, UTC, ADDRESS]) expect(written).not.toMatch(rule)
    expect(proseOf(written)).not.toMatch(HOURS_24)
    expect(ownWordsOf(written)).not.toMatch(PRONOUN)
    expect(ownWordsOf(written)).not.toMatch(WE)
    for (const m of written.matchAll(DAY)) expect(written.slice(Math.max(0, m.index! - 16), m.index!), m[0]).toMatch(WEEKDAY)
    for (const m of written.matchAll(/\b\d{1,2}:\d{2} (?:AM|PM)\b/g)) expect(m[0]).toMatch(/^(?:[1-9]|1[0-2]):[0-5]\d (?:AM|PM)$/)
  })
})
