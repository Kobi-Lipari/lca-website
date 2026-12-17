// test/unit/redesign-status-family-view.test.ts
//
// REDESIGN_STATUS.md records a parent switching to a child's page (decision
// 104). Light, as the record test of the 1,000 typed addresses is, this file
// reads only this block, from its heading to the next heading. Pinned: the
// place, once, after the 1,000 typed addresses and before the WS16 decisions;
// the bold names of its bullets, in order; that every file it names is in the
// tree; the claims that keep the record and the code from drifting, each read
// from the source: both halves of the switch on, the read refusing before
// sign-in, no migration, the withdrawal's one field, the stored view's key and
// the worker's import graph reaching none of the changed server files; and
// the plain-language rules over what the block wrote. Its date is the day
// the change was made, with the time it was brought up to date.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FEATURES } from '@/lib/features'
import { FAMILY_VIEW_KEY } from '@/areas/households/familyView'
import { FAMILY_VIEW_ON } from '../../functions/utils/familyView'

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
const BLOCK = "#### Families: a parent switches to a child's page"
const AFTER = '### WS16 decisions'
/** This block: from its heading to the next heading of any level. */
const block = status.includes(`\n${BLOCK}\n`) ? between(status.slice(status.indexOf(`\n${BLOCK}\n`) + 1), BLOCK, '\n#') : ''
/** One bullet of the block, by its bold name, to the next bullet. */
const bullet = (name: string) => between(block, `\n- **${name}**`, '\n- **')

const NAMES = [
  'The read.', 'Who may act for whom.', 'The view.', 'Admin impersonation.', 'The banner.', 'Switch to.', "The child's page.",
  'The event page.', 'The dashboard.', 'The switch.', 'The worker.', 'Files.', 'Tests.', 'The way back.',
]
const READ = 'functions/api/me/children/[id].ts'
/** Every file under functions/ and domain/ the change adds or changes. */
const CHANGED_SERVER_FILES = ['functions/utils/familyView.ts', READ, 'domain/contracts/me.ts', 'domain/contracts/registry.ts']

/** The files a module reaches through its relative imports, followed to the end, as paths from the root. */
function workerImportGraph(start: string): Set<string> {
  const seen = new Set<string>()
  const queue = [start]
  while (queue.length > 0) {
    const file = queue.pop()!
    if (seen.has(file)) continue
    seen.add(file)
    const source = read(file)
    for (const m of source.matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
      const base = join(dirname(file), m[1])
      const found = [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts')].find((path) => existsSync(join(ROOT, path)) && !statSync(join(ROOT, path)).isDirectory())
      if (found) queue.push(found)
    }
  }
  return seen
}

describe("REDESIGN_STATUS.md, a parent switches to a child's page: its place and its parts", () => {
  it('sits once, inside WS16, after the 1,000 typed addresses and before the WS16 decisions', () => {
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
    const named = [...block.matchAll(/`((?:functions|domain|workers|test|src)\/[^`]+?\.(?:ts|tsx|json))`/g)].map((m) => m[1])
    expect(named.length).toBeGreaterThan(20)
    for (const file of named) expect(existsSync(join(ROOT, file)), file).toBe(true)
  })

  it('is dated with its weekday, and names its base, its branch and its decision', () => {
    expect(block).toContain('This block, dated Wednesday, December 2, 2026, about 9:49 PM CST, and brought up to date the same day at about 10:50 PM CST')
    expect(block).toContain('built on `feat/family-view`, cut from `main` at `ac98b2c`')
    expect(block).toContain('(decision 104)')
    expect(block).toContain('it is not merged. No migration.')
  })
})

describe("REDESIGN_STATUS.md, a parent switches to a child's page: the claims, read from the code", () => {
  it('both halves of the switch ship on, as the block says since the switch-on change', () => {
    expect(FEATURES.familyView).toBe(true)
    expect(FAMILY_VIEW_ON).toBe(true)
    expect(read('src/lib/features.ts')).toMatch(/^ {2}familyView: true,$/m)
    expect(bullet('The switch.')).toContain('`familyView` in `src/lib/features.ts` and `FAMILY_VIEW_ON` in `functions/utils/familyView.ts`, both on since Thursday, December 3, 2026, about 10:08 AM CST')
  })

  it('the read refuses before sign-in is checked, and gives no-store', () => {
    const get = read(READ).slice(read(READ).indexOf('export const onRequestGet'))
    expect(get.indexOf('if (!FAMILY_VIEW_ON)')).toBeGreaterThan(0)
    expect(get.indexOf('if (!FAMILY_VIEW_ON)')).toBeLessThan(get.indexOf('requireAuthedMember'))
    expect(get).toContain('no-store')
    expect(bullet('The read.')).toContain('before sign-in is checked and before any database read')
  })

  it('adds no migration', () => {
    const migrations = readdirSync(join(ROOT, 'migrations'))
    expect(migrations.some((name) => /family.?view|viewing.?child/i.test(name))).toBe(false)
  })

  it('withdraws with the one field, and keeps the view under its own key, apart from impersonation', () => {
    expect(read('src/pages/FamilyMemberPage.tsx')).toContain('{ withdrawn: true }')
    expect(bullet('Who may act for whom.')).toContain('sent only `{ withdrawn: true }`')
    expect(FAMILY_VIEW_KEY).toBe('lca_viewing_child')
    expect(FAMILY_VIEW_KEY.startsWith('lca_impersonation')).toBe(false)
    expect(bullet('The view.')).toContain(`under \`${FAMILY_VIEW_KEY}\``)
  })

  it('the worker imports none of the changed server and domain files, by its import graph', () => {
    const graph = workerImportGraph('workers/daily-emails/src/index.ts')
    // The walk reaches the shared code the worker does use, so it is not empty by mistake.
    expect(graph.has('functions/utils/email.ts')).toBe(true)
    expect(graph.size).toBeGreaterThan(10)
    for (const file of CHANGED_SERVER_FILES) expect(graph.has(file), file).toBe(false)
    expect(bullet('The worker.')).toContain('checked by its import graph')
    expect(bullet('The worker.')).toContain('so the merge deploys it again, unchanged')
  })
})

describe("REDESIGN_STATUS.md, a parent switches to a child's page: plain language", () => {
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
