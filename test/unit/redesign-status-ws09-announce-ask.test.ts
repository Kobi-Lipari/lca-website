// test/unit/redesign-status-ws09-announce-ask.test.ts
//
// REDESIGN_STATUS.md records "Ask LCA to announce this", the clubs side, change
// G of the mail plan, in one block straight before the four lists while it is
// the latest. Like the other record tests of WS09, this file reads only the
// WS09 section, from its heading to the WS10 heading. Pinned here: the block's
// place and its parts in order, with the Checks line last; its figures against
// the files that hold them (the new test's cases, the words it lists, the
// files it says are unchanged); the pins, none moved; the Status and PR lines;
// the closing clauses on the change F block; the tagged entries of the lists
// and where they sit; and the plain-language rules over what the change wrote.
// It counts no file of the whole tree and holds no line of another file by its
// number. The Checks line's figures are not pinned here: they are measured by
// the full check.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { askWords } from '@/areas/clubs/announceAskWords'

const ROOT = resolve(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')
const status = read('docs/history/REDESIGN_STATUS-2026-11-18.md')

/** An en dash or an em dash, written by code so that this file holds neither. */
const DASHES = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`)
/** The working words a record does not use, in the plural as well, and the two words that name a person's role in the work. */
const BANNED = new RegExp(`\\b(${['sli' + 'ce', 'buil' + 'der', 'sco' + 'ut', 'plan' + 'ner', 'recor' + 'der', 'mani' + 'fest', 'sub' + 'agent', 'work' + 'flow'].join('|')})s?\\b|${'the ' + 'lead'}`, 'i')
/** The tools a record must not mention, split up so that this file does not mention them either. */
const TOOLS = new RegExp(`\\b(${['cla' + 'ude', 'anthr' + 'opic', 'chat' + 'gpt', 'open' + 'ai', 'copi' + 'lot', 'gem' + 'ini', 'l' + 'lm', 'A' + 'I-generated', 'generated ' + 'with', 'co-' + 'authored', 'assis' + 'tant'].join('|')})\\b`, 'i')
/** The two letters on their own. */
const BARE = new RegExp(`\\b${'A' + 'I'}\\b`)
/** US Chess's old initials, put together so that this file does not hold them. */
const OLD_INITIALS = new RegExp(`\\b${'US' + 'CF'}\\b`)
/** The words that would make a person a he, and the word that names a role, which new text does not use. */
const HE = /\b(?:he|his|him|owner)\b/i
/** The two marks a draft keeps until a figure is filled in. */
const TO_FILL = /\b(?:CHECKS|RECORD-CASES)-TO-FILL\b/

const between = (text: string, from: string, to: string) => {
  const start = text.indexOf(from)
  if (start < 0) return ''
  const end = text.indexOf(to, start + from.length)
  return text.slice(start, end < 0 ? undefined : end)
}
/** A bullet and the indented lines under it. */
function bullet(text: string, start: string): string {
  const all = text.split('\n')
  const at = all.findIndex((l) => l.startsWith(start))
  if (at < 0) return ''
  let end = at + 1
  while (end < all.length && /^\s+\S/.test(all[end])) end++
  return all.slice(at, end).join('\n')
}
const proseOf = (text: string) => text.replace(/`[^`\n]*`/g, '``')
const entries = (text: string) => text.split('\n').filter((l) => l.startsWith('- **'))
const head = (entry: string) => entry.slice(4, entry.indexOf('**', 4))
const TAG = '(WS09 announce ask).'
const tagged = (text: string) => entries(text).filter((l) => head(l).endsWith(TAG))

const ws09 = between(status, '\n## WS09: Clubs as living listings\n', '\n## WS10:')
const part = (heading: string) => {
  const at = ws09.indexOf(`\n${heading}\n`)
  return at < 0 ? '' : between(ws09.slice(at + 1), heading, '\n### ')
}
/** The block's heading names the mail plan's own letter for this change, so it is the one place the working word may stand. */
const BLOCK = '### WS09: Ask LCA to announce this, the clubs side (change G of the mail plan)'
const NAME = BLOCK.slice(4)
const PREVIOUS = '### WS09 steps 15 and 29: the daily worker\'s two held lines'
const LISTS = ['### WS09 decisions', '### WS09 deviations from the brief', '### WS09 verify items resolved', '### WS09 follow-ups']
const block = part(BLOCK)
const decisions = part(LISTS[0])
const deviations = part(LISTS[1])
const followUps = ws09.includes(`\n${LISTS[3]}\n`) ? ws09.slice(ws09.indexOf(`\n${LISTS[3]}\n`) + 1) : ''
const lines = ws09.split('\n')
const statusLine = lines.find((l) => l.startsWith('**Status:**')) ?? ''
const prLine = lines.find((l) => l.startsWith('**PR:**')) ?? ''
const headings = lines.filter((l) => l.startsWith('### '))
/** Read as the latest block only while no later block stands between it and the lists. */
const latest = headings[headings.indexOf(LISTS[0]) - 1] === BLOCK

const CLAUSE = `in the block "${NAME}"`
const TEST = 'test/unit/announce-ask-panel.test.tsx'
/** A file's cases as written: every `it(` and `test(` line. */
const casesIn = (text: string) => (text.match(/^\s*(?:it|test)\(/gm) ?? []).length
/** The block without its heading, which holds the one word the rules below keep out of the text. */
const withoutName = (text: string) => text.split(NAME).join('')

describe('REDESIGN_STATUS.md, Ask LCA to announce this: the block\'s place and parts', () => {
  it('sits once, straight after the daily worker\'s block and before the four lists while it is the latest', () => {
    expect(block).not.toBe('')
    expect(headings.filter((h) => h === BLOCK)).toHaveLength(1)
    for (const list of LISTS) expect(headings.filter((h) => h === list), list).toHaveLength(1)
    expect(headings.indexOf(BLOCK)).toBe(headings.indexOf(PREVIOUS) + 1)
    expect(headings.indexOf(BLOCK)).toBeLessThan(headings.indexOf(LISTS[0]))
    if (latest) expect(headings[headings.indexOf(BLOCK) + 1]).toBe(LISTS[0])
    expect(status.indexOf('\n## WS10:')).toBeGreaterThan(status.indexOf(BLOCK))
  })

  it('has every part, in order, and the Checks line last', () => {
    const parts = [
      '- **Files.**', '- **What the change builds.**', '- **Each state.**', '- **The branch.**', '- **What the merge does.**',
      '- **What ships with every switch as today.**', '- **Owed before `mailAsk` goes on.**', '- **Pins moved.**', '- **Judgement calls.**', '- **Lint.**', '- **Build.**', '- Checks:',
    ]
    const at = parts.map((p) => block.indexOf(`\n${p}`))
    for (const [i, p] of parts.entries()) expect(at[i], p).toBeGreaterThan(-1)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    const last = block.split('\n').filter((l) => l.trim() !== '').at(-1) ?? ''
    expect(last.startsWith('- Checks:')).toBe(true)
    const files = bullet(block, '- **Files.**')
    for (const piece of ['  - Grown:', '  - Not changed, as the brief asks:', '  - Files beyond the brief\'s list:']) expect(files, piece).toContain(piece)
    expect(bullet(block, '- **Judgement calls.**').split('\n').filter((l) => /^\s+- /.test(l)).length).toBeGreaterThanOrEqual(8)
  })

  it('says where it comes from: the plan, the agreement, decision 96 (5), change F\'s merge and the branch', () => {
    for (const piece of ['`docs/redesign/ws16-p3-plan.md`', 'line 22', 'pull request 182', 'Thursday, December 3, 2026', 'Tuesday, December 1, 2026, at 7:48 PM CST', 'decision 96 (5)', '`FEATURES.mailAsk`', '`MAIL_ASK_ON`', '`MAIL_TOURNAMENTS_ON`', '`MAIL_PAGE_ON`']) expect(block, piece).toContain(piece)
    const branch = bullet(block, '- **The branch.**')
    for (const piece of ['`redesign/ws09-announce-ask`, cut from `main` at `c381aeb`', 'which holds change F\'s merge', 'There is no pull request yet']) expect(branch, piece).toContain(piece)
    const merge = bullet(block, '- **What the merge does.**')
    for (const piece of ['No migration, no endpoint, no route, no worker change and no switch', '`mailAsk` stays off']) expect(merge, piece).toContain(piece)
    const off = bullet(block, '- **What ships with every switch as today.**')
    for (const piece of ['`FEATURES.mailAsk` is off', 'no request is made to `/api/admin/mail/announce-requests`', 'No email\'s words changed']) expect(off, piece).toContain(piece)
    const owed = bullet(block, '- **Owed before `mailAsk` goes on.**')
    for (const piece of ['Pictures of each state', 'decision 96', '"What it waits for" in the change F block', 'turned on together in the mail stream\'s change']) expect(owed, piece).toContain(piece)
  })
})

describe('REDESIGN_STATUS.md, Ask LCA to announce this: the figures against the files', () => {
  it('names the files it adds and grows, and each new test with its written cases, group by group', () => {
    const files = bullet(block, '- **Files.**')
    for (const name of ['src/areas/clubs/components/AnnounceAskPanel.tsx', 'src/areas/clubs/announceAskWords.ts', TEST, 'test/unit/redesign-status-ws09-announce-ask.test.ts', 'src/pages/TournamentManagePage.tsx']) {
      expect(files, name).toContain(`\`${name}\``)
      expect(existsSync(join(ROOT, name)), name).toBe(true)
    }
    const test = read(TEST)
    expect(files).toContain(`\`${TEST}\` (33 cases, run as 37 tests, since two of them run once for each of two answers: `)
    expect(casesIn(test)).toBe(33)
    expect(files).toContain('and on the manage page, 4)')
    expect(casesIn(test.split("describe('on the manage page'")[1])).toBe(4)
    const groups: Array<[string, number, string]> = [
      ['the switch', 2, 'the switch, 2 cases'], ['reading the request', 2, 'reading the request, 2'], ['each state', 10, 'each state, 10'],
      ['Ask, Save and Withdraw', 4, 'Ask, Save and Withdraw, 4'], ['refusals', 8, 'the refusals, 8'], ['while a call runs', 2, 'while a call runs, 2'], ['an LCA Observer (viewOnly)', 1, 'an LCA Observer, 1'],
    ]
    for (const [name, count, said] of groups) {
      const from = test.indexOf(`describe('${name}'`)
      expect(from, name).toBeGreaterThan(-1)
      const next = test.indexOf('\ndescribe(', from + 1)
      expect(casesIn(test.slice(from, next < 0 ? undefined : next)), name).toBe(count)
      expect(files, said).toContain(said)
    }
    expect(files).toContain('`test/unit/redesign-status-ws09-announce-ask.test.ts` (17: ')
    expect(casesIn(read('test/unit/redesign-status-ws09-announce-ask.test.ts'))).toBe(17)
    expect(files).toContain('an import, one drawn line and the comment above it')
  })

  it('draws the panel on the page once, under the switch, now on, and leaves the files it says are unchanged without it', () => {
    // The panel is on the manage page's Details tab, which moved into a file of its own; the page itself draws none.
    expect(read('src/pages/TournamentManagePage.tsx')).not.toContain('AnnounceAskPanel')
    const page = read('src/pages/tournamentManage/ManageDetailsTab.tsx')
    expect(page.match(/<AnnounceAskPanel\b/g)).toHaveLength(1)
    expect(page).toContain("import { AnnounceAskPanel } from '@/areas/clubs/components/AnnounceAskPanel'")
    expect(page.indexOf('<AnnounceAskPanel')).toBeLessThan(page.indexOf('Danger zone: an LCA admin sees it'))
    const panel = read('src/areas/clubs/components/AnnounceAskPanel.tsx')
    expect(panel).toContain('if (!FEATURES.mailAsk) return null')
    expect(panel).toContain("from '@/components/announce'")
    expect(panel).toContain("import { keepableAddress } from '@domain/mail/letterLink'")
    expect(panel).toContain('role="status"')
    // The calls moved into the panel's hook, shared with the asker's view of the one Email page, which the panel calls.
    expect(panel).toContain("import { useAskRequest } from '@/areas/clubs/useAskRequest'")
    const hook = read('src/areas/clubs/useAskRequest.ts')
    for (const call of ['askAnnounce', 'getAnnounceRequest', 'saveAnnounceRequest', 'withdrawAnnounceRequest']) expect(hook, call).toContain(call)
    expect(read('src/areas/clubs/components/ClubEventsList.tsx')).not.toContain('AnnounceAskPanel')
    // The switch is on since its switch-on change, with MAIL_ASK_ON, written once.
    expect(read('src/lib/features.ts')).toMatch(/^ {2}mailAsk: true,$/m)
    const features = read('src/lib/features.ts')
    expect(features).not.toMatch(/mailAsk: false/)
    expect(block).not.toMatch(/ClubEventsList\.tsx`, an? (?:import|drawn)/)
  })

  it('lists every word the panel draws that change F does not give, as the words file holds them', () => {
    const builds = bullet(block, '- **What the change builds.**')
    for (const [key, value] of Object.entries(askWords)) {
      if (typeof value !== 'string') continue
      expect(builds, key).toContain(value)
    }
    expect(builds).toContain('"Withdraw the request that LCA announce (the event\'s name)? LCA\'s senders will no longer see it."')
    expect(askWords.confirmWithdraw('Example Fall Open')).toBe('Withdraw the request that LCA announce Example Fall Open? LCA\'s senders will no longer see it.')
    expect(builds).toContain('"The request could not be loaded: (the reason)"')
    expect(askWords.failed('(the reason)')).toBe('The request could not be loaded: (the reason)')
    expect(builds).toContain('Your words are still in the box.')
    expect(askWords.keptAfterAsk('X')).toBe('X Your words are still in the box.')
    const states = bullet(block, '- **Each state.**')
    for (const piece of ['`whyNot`', 'Sent to N people on', 'never says "Sent to 0 people"', 'An answer of 403 or 404 draws nothing at all', 'no `whyNot` and no status line', 'no Try again', 'the focus moves to the status line', 'a `role="status"` paragraph']) expect(states, piece).toContain(piece)
  })

  it('moves the pin it names, the record test marked in its file, and no case with it', () => {
    const pins = bullet(block, '- **Pins moved.**')
    for (const piece of ['no case is deleted, skipped or emptied', '`test/unit/announce-editor-parts.test.tsx`', '10 files and 181 tests together with the new one', 'Record tests, 1 file and 2 cases: `test/unit/redesign-status-ws09-step1.test.ts`']) expect(pins, piece).toContain(piece)
    const mark = 'moved by Ask LCA to announce this'
    const moved = readdirSync(join(ROOT, 'test/unit')).filter((f) => f.startsWith('redesign-status-') && f.endsWith('.test.ts') && f !== 'redesign-status-ws09-announce-ask.test.ts' && read(`test/unit/${f}`).includes(mark))
    expect(moved).toEqual(['redesign-status-ws09-step1.test.ts'])
    expect(read('test/unit/redesign-status-ws09-step1.test.ts').split('\n').filter((l) => l.includes(`// ${mark}`))).toHaveLength(2)
  })
})

describe('REDESIGN_STATUS.md, Ask LCA to announce this: the Status and PR lines and the change F block', () => {
  it('gives the Status line a clause after the worker lines\', ahead of the tail, which stays last and ends "built."', () => {
    const clause = 'WS09\'s "Ask LCA to announce this", the clubs side, change G of the mail plan, is built on `redesign/ws09-announce-ask`, cut from `main` at `c381aeb`'
    for (const piece of [clause, 'only with `FEATURES.mailAsk` on, which is off as the code ships', 'with it off the page asks for nothing and draws nothing', 'the pictures of each state are owed before it goes on']) expect(statusLine, piece).toContain(piece)
    expect(statusLine.indexOf('WS09 steps 15 and 29, the daily worker\'s two held lines, are built')).toBeLessThan(statusLine.indexOf(clause))
    expect(statusLine.indexOf(clause)).toBeLessThan(statusLine.indexOf('; steps 1 to 14 and 16 to 23,'))
    const tail = statusLine.slice(statusLine.lastIndexOf('; ') + 2)
    expect(tail.startsWith('steps 1 to 14 and 16 to 23,')).toBe(true)
    expect(tail).toMatch(/\bbuilt\.$/)
  })

  it('gives the PR line a clause after the worker lines\', naming what the pull request adds', () => {
    const clause = 'WS09\'s "Ask LCA to announce this", the clubs side, is built on `redesign/ws09-announce-ask`, cut from `main` at `c381aeb`, which holds change F\'s merge'
    for (const piece of [clause, 'adds no migration, endpoint, route or switch', 'with `FEATURES.mailAsk` off, draws and asks for nothing']) expect(prLine, piece).toContain(piece)
    expect(prLine.indexOf('WS09 steps 15 and 29, the daily worker\'s two held lines, are built')).toBeLessThan(prLine.indexOf(clause))
    expect(prLine.indexOf(clause)).toBeLessThan(prLine.indexOf('checkpoint X, steps 25 to 31, is built and reviewed'))
    expect(prLine.endsWith('wait in pull request 151 for the word.')).toBe(true)
  })

  it('closes, with a narrow clause each, the three sentences of the change F block that left G to come', () => {
    const f = between(status, '#### WS16 part 3, change F: asking LCA to announce an event', '\n#### ')
    expect(f).not.toBe('')
    expect(f).toContain(`is the clubs stream's (it has since been built on the manage page, behind \`mailAsk\`, off, ${CLAUSE}).`)
    expect(f).toContain(`G reads \`mailAsk\`. The manage page's panel is built since, behind \`mailAsk\`, off, ${CLAUSE}; the region event pages are not changed, since each row of the region's Events tab already links to Manage, and the pictures are not made.`)
    expect(f).toContain(`when the switches go on. Change G itself is built since, behind \`mailAsk\`, off, ${CLAUSE}; what it still waits for is its pictures.`)
  })
})

describe('REDESIGN_STATUS.md, Ask LCA to announce this: the lists', () => {
  it('records the decision: the plan\'s G, the agreement and decision 96 (5) in its words', () => {
    expect(tagged(decisions).map(head)).toEqual(['Ask LCA to announce this, the clubs side (WS09 announce ask).'])
    const decision = tagged(decisions)[0]
    for (const piece of ['"The button, clubs side"', 'Tuesday, December 1, 2026, at 7:48 PM CST', 'decision 96 (5)', 'it would be nice for us to allow them to draft their own full email, the title, body, etc for us to check and send if it\'s all good. But we can stilll edit, etc.', 'Built behind `FEATURES.mailAsk`, which is off', `the block "${NAME}"`]) expect(decision, piece).toContain(piece)
  })

  it('records the six departures, in order', () => {
    expect(tagged(deviations).map(head)).toEqual([
      'The panel lives in the clubs area, not in the page file (WS09 announce ask).', 'The region\'s Events tab is unchanged (WS09 announce ask).',
      'The read-only words go through a kept-tags renderer (WS09 announce ask).', 'The "being sent" state shows the version being sent (WS09 announce ask).',
      'A refused save keeps the typed words (WS09 announce ask).', 'An observer\'s failed read shows no Try again (WS09 announce ask).',
    ])
    expect(tagged(deviations)[0]).toContain('`src/areas/clubs/components/AnnounceAskPanel.tsx`')
    expect(tagged(deviations)[1]).toContain('`src/areas/clubs/components/ClubEventsList.tsx`')
  })

  it('records the two follow-ups: the pictures, and the switch pair in the mail stream\'s change', () => {
    expect(tagged(followUps).map(head)).toEqual([
      'Pictures of each state before `mailAsk` goes on (WS09 announce ask).', 'The switch pair goes on in the mail stream\'s change (WS09 announce ask).',
    ])
    const entry = tagged(followUps)[1]
    for (const piece of ['`FEATURES.mailAsk` and the server\'s `MAIL_ASK_ON` in `functions/utils/mail/switches.ts`', 'turned on together, in the mail stream\'s change', '"What it waits for"']) expect(entry, piece).toContain(piece)
  })

  it('sits each list\'s entries straight after the worker lines\' last entry', () => {
    for (const list of [decisions, deviations, followUps]) {
      const all = entries(list)
      const first = all.findIndex((l) => head(l).endsWith(TAG))
      expect(first, 'the first entry of this change').toBeGreaterThan(0)
      expect(head(all[first - 1]), 'the entry before it').toMatch(/\(WS09 worker lines\)\.$/)
    }
  })
})

describe('REDESIGN_STATUS.md, Ask LCA to announce this: plain language', () => {
  const written = () => {
    const checks = block.split('\n').findIndex((l) => l.startsWith('- Checks:'))
    return withoutName([block.split('\n').slice(0, checks).join('\n'), ...tagged(decisions), ...tagged(deviations), ...tagged(followUps)].join('\n'))
  }

  it('keeps the dashes, the working words, any tool\'s name, the old initials, a he and the role word out of what the change wrote', () => {
    const text = written()
    expect(text).not.toBe('')
    expect(text).not.toMatch(DASHES)
    expect(text).not.toMatch(BANNED)
    expect(text).not.toMatch(TOOLS)
    expect(text).not.toMatch(BARE)
    expect(text).not.toMatch(OLD_INITIALS)
    expect(proseOf(text)).not.toMatch(HE)
    expect(proseOf(text)).not.toMatch(/\bK\b/)
  })

  it('writes every time on the twelve-hour clock and gives every date its weekday', () => {
    const prose = proseOf(written())
    for (const time of prose.matchAll(/\b\d{1,2}:\d{2}(?::\d{2})?(?: ?[A-Za-z]+)?/g)) expect(time[0]).toMatch(/^(?:1[0-2]|[1-9]):[0-5]\d(?::[0-5]\d)? (?:AM|PM)$/)
    const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
    for (const found of prose.matchAll(new RegExp(`\\b(?:${MONTHS.join('|')}|${MONTHS.map((m) => m.slice(0, 3)).join('|')}) \\d{1,2}\\b`, 'g'))) {
      expect(prose.slice(Math.max(0, (found.index ?? 0) - 11), found.index), found[0]).toMatch(/\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*, $/)
    }
    expect(prose).toContain('Tuesday, December 1, 2026')
    expect(new Date(Date.UTC(2026, 11, 1)).getUTCDay()).toBe(2)
    expect(new Date(Date.UTC(2026, 11, 3)).getUTCDay()).toBe(4)
  })

  it('leaves Lint and Build to point to the Checks line, and the two marks of a draft in the block alone, each at most once', () => {
    expect(bullet(block, '- **Lint.**')).toContain('Checks line')
    expect(bullet(block, '- **Build.**')).toContain('Checks line')
    expect((ws09.match(new RegExp(TO_FILL.source, 'g')) ?? []).length).toBeLessThanOrEqual(2)
    for (const entry of [...tagged(decisions), ...tagged(deviations), ...tagged(followUps), statusLine, prLine]) expect(entry).not.toMatch(TO_FILL)
  })
})
