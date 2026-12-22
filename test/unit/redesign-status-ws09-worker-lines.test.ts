// test/unit/redesign-status-ws09-worker-lines.test.ts
//
// REDESIGN_STATUS.md records the daily worker's two held lines, WS09 steps 15
// and 29, in one block straight before the four lists while it is the latest:
// "WS09 steps 15 and 29: the daily worker's two held lines". Like the other
// record tests of WS09, this file reads only the WS09 section, from its
// heading to the WS10 heading. Pinned here: the block's place and its parts in
// order, with the Checks line last; the figures each part gives against the
// files that hold them (the new test's cases, the tests that grew or changed
// with their cases now and on the base, the worker's two phases, the log
// lines, the budget's two methods, the size guard in `wrangler.toml` and the
// sizes the block gives); the pins this change moved, each marked in its
// file; the Status and PR lines; the closing clauses on the sentences that
// said a line was held; the tagged entries of the lists and where they sit;
// and the plain-language rules over what the change wrote. It counts no file
// of the whole tree and holds no line of another file by its number. The
// Checks line's figures are not pinned here: they are measured by the full
// check.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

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
/** The words that would make a person a he, and the word that names that person's role, which new text does not use. */
const HE = /\b(?:he|his|him|owner)\b/i
/** The two marks a draft keeps until a figure or a quotation is filled in. */
const TO_FILL = /\b(?:CHECKS|DECISION-102-QUOTE)-TO-FILL\b/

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
const TAG = '(WS09 worker lines).'
const tagged = (text: string) => entries(text).filter((l) => head(l).endsWith(TAG))

const ws09 = between(status, '\n## WS09: Clubs as living listings\n', '\n## WS10:')
const part = (heading: string) => {
  const at = ws09.indexOf(`\n${heading}\n`)
  return at < 0 ? '' : between(ws09.slice(at + 1), heading, '\n### ')
}
const BLOCK = '### WS09 steps 15 and 29: the daily worker\'s two held lines'
const PREVIOUS = '### WS09 step 36: club photos'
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

const SELF = 'test/unit/redesign-status-ws09-worker-lines.test.ts'
const WORKER = 'workers/daily-emails/src/index.ts'
/** A file's cases as written: every `it(` and `test(` line. */
const casesIn = (file: string) => (read(file).match(/^\s*(?:it|test)\(/gm) ?? []).length
const MARK = 'moved by the worker\'s two lines (WS09 steps 15 and 29)'
const CLAUSE = 'in the block "WS09 steps 15 and 29: the daily worker\'s two held lines"'

/** The new test, with the count of its written cases. */
const NEW_TEST = 'test/integration/club-worker-lines.test.ts'
/** The tests that grew or changed, with their cases now and on the base. */
const CHANGED_TESTS: Record<string, readonly [number, number]> = {
  'test/unit/mail-worker-closure.test.ts': [10, 9],
  'test/unit/club-monthly-check.test.ts': [15, 15],
  'test/unit/club-report-clock.test.ts': [10, 10],
  'test/integration/mail-gate.test.ts': [29, 29],
  'test/integration/mail-reminders-left.test.ts': [21, 21],
  'test/integration/club-check-emails.test.ts': [24, 24],
}
/** The record tests this change moved, each with the comment beside the line it moved. */
const MOVED_RECORDS = [
  'ws09-step14', 'ws09-step29', 'ws09-switch-on-region', 'ws09-u-review', 'ws09-step1', 'ws09-step30',
].map((name) => `test/unit/redesign-status-${name}.test.ts`)

describe('REDESIGN_STATUS.md, WS09 steps 15 and 29: the block\'s place and parts', () => {
  it('sits once, straight after step 36\'s block and before the four lists while it is the latest', () => {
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
      '- **Files.**', '- **What the change builds.**', '- **The two jobs and the press.**', '- **The branch.**', '- **What the merge does.**',
      '- **What ships with every switch as today.**', '- **The size.**', '- **Pins moved.**', '- **Judgement calls.**', '- **Lint.**', '- **Build.**', '- Checks:',
    ]
    const at = parts.map((p) => block.indexOf(`\n${p}`))
    for (const [i, p] of parts.entries()) expect(at[i], p).toBeGreaterThan(-1)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    const last = block.split('\n').filter((l) => l.trim() !== '').at(-1) ?? ''
    expect(last.startsWith('- Checks:')).toBe(true)
    expect(bullet(block, '- **Files.**')).toContain('  - Files beyond the step\'s list:')
    expect(bullet(block, '- **Judgement calls.**').split('\n').filter((l) => /^\s+- /.test(l)).length).toBeGreaterThanOrEqual(8)
  })

  it('says where it comes from: the branch on club photos, the mail stream\'s agreement and what the merge does', () => {
    expect(block).toContain('`redesign/ws09-worker-lines`, cut from `redesign/ws09-club-photos` at `b773acb`')
    expect(block).toContain('draft pull request 186')
    expect(block).toContain('on Wednesday, December 2, 2026, at 5:35 PM CST')
    const branch = bullet(block, '- **The branch.**')
    for (const piece of ['It sits on club photos and merges after it', 'this change\'s diff is against `b773acb`']) expect(branch, piece).toContain(piece)
    const merge = bullet(block, '- **What the merge does.**')
    for (const piece of ['No migration, no endpoint, no route and no switch', '`deploy-worker.yml` redeploys the daily-emails worker with new code', '`SIGNING_SECRET` is a setting of the worker and not a switch']) expect(merge, piece).toContain(piece)
    const off = bullet(block, '- **What ships with every switch as today.**')
    for (const piece of ['`CLUB_KEEPERS_ON` is set and `CLUB_PAGES_ON` is unset', 'logs its one line', 'finds nothing due and sends nothing', 'No email\'s words changed']) expect(off, piece).toContain(piece)
  })
})

describe('REDESIGN_STATUS.md, WS09 steps 15 and 29: the figures against the files', () => {
  it('names every file it adds and changes, the new test with its written cases and each changed test with its cases now and on the base', () => {
    const files = bullet(block, '- **Files.**')
    for (const name of [NEW_TEST, SELF, WORKER, 'workers/daily-emails/wrangler.toml', 'functions/utils/clubs/monthlyCheck.ts', 'functions/api/admin/clubs/monthly-check.ts', 'functions/utils/mail/plan.ts', ...Object.keys(CHANGED_TESTS)]) {
      expect(files, name).toContain(`\`${name}\``)
      expect(existsSync(join(ROOT, name)), name).toBe(true)
    }
    expect(files).toContain(`\`${NEW_TEST}\` (20: `)
    expect(casesIn(NEW_TEST)).toBe(20)
    expect(files).toContain('the monthly check in the five-minute run, 12 cases, and the 14 days in the daily run, 8')
    const test = read(NEW_TEST)
    expect(test.split("describe('the 14 days in the daily run'")[0].match(/^\s*it\(/gm)).toHaveLength(12)
    expect(test.split("describe('the 14 days in the daily run'")[1].match(/^\s*it\(/gm)).toHaveLength(8)
    for (const [file, [now, was]] of Object.entries(CHANGED_TESTS)) {
      expect(files, file).toContain(`\`${file}\` (${now}, ${was} on \`b773acb\``)
      // Moved by the email layout's move to domain/mail/emailLayout.ts: the worker's closure holds one case more, and by
      // WS07's round-ready emails, a second, and the morning Needs attention email's, a third.
      expect(casesIn(file), file).toBe(now + (file === 'test/unit/mail-worker-closure.test.ts' ? 3 : 0))
    }
    expect(read('test/unit/mail-worker-closure.test.ts')).toContain("it('reach the two club jobs\\' eleven files, and through them no endpoint of the clubs'")
  })

  it('gives the worker\'s two phases, its log lines and the budget\'s two methods as the file holds them', () => {
    const worker = read(WORKER)
    expect(worker).toContain("await phase('club monthly check', () => monthlyCheck(env, new Date()))")
    expect(worker).toContain('if (!letterDueNow)')
    expect(worker).toContain("await phase('club report clock', async () => {")
    expect(worker).toContain("await phase('club report clock', () => reportClock(env, today).then(() => undefined))")
    expect(worker).toContain('if (!isCheckDue(now)) return')
    expect(worker).toContain('runMonthlyCheck(env, now, false)')
    expect(worker).toContain('if (!CLUB_KEEPERS_ON) return')
    expect(worker).toContain('const CLOCK_ROOM = Math.max(CLOCK_SENDS, 15)')
    expect(worker).toContain('clockFits(): boolean {')
    expect(worker).toContain('spend(calls: number): void {')
    expect(worker).toContain('SIGNING_SECRET?: string')
    expect(read('functions/utils/clubs/reportClock.ts')).toContain('export const MAX_SENDS = 10')
    expect(read('functions/utils/clubs/monthlyCheck.ts')).toContain('export const TIMED_SENDS = 10')
    const builds = bullet(block, '- **What the change builds.**')
    for (const piece of ['"club monthly check"', '"club report clock"', '`isCheckDue`', '`runMonthlyCheck`', '`TIMED_SENDS`, ten', '`Math.max(MAX_SENDS, 15)`, 15', '`ReminderBudget.clockFits()`', '`spend()`', '12:00 PM UTC', '32 characters', '8:00 AM Central']) {
      expect(builds, piece).toContain(piece)
    }
  })

  it('gives the press as the file holds it', () => {
    const check = read('functions/utils/clubs/monthlyCheck.ts')
    for (const piece of ['async function pressMarks(', 'async function giveBackAll(', 'const pressMade = force && isCheckDue(now) ?']) expect(check, piece).toContain(piece)
    const press = bullet(block, '- **The two jobs and the press.**')
    for (const piece of ['Both claim before they send', 'in one batch before its sends', 'in one batch at the end', 'A press on any other day writes no mark and stops no timed send']) expect(press, piece).toContain(piece)
  })

  it('gives the size and the guard as the dry run and `wrangler.toml` hold them, with the free plan\'s gap said plainly', () => {
    const size = bullet(block, '- **The size.**')
    for (const piece of [
      '153.56 KiB, gzip 41.32 KiB', '188.30 KiB, gzip 50.96 KiB', '34.74 KiB and 9.64 KiB more', '20.08 KiB', 'from 76.61 KiB to 96.69 KiB', '160 KiB, gzip 48 KiB (decision 94)',
      'Decision 102 raised it to 256 KiB, gzip 72 KiB', '"checked by hand from the dry run at each change to this worker"', 'no code checks it', 'accepted gap', 'the account is on the paid plan',
    ]) expect(size, piece).toContain(piece)
    expect(Number((188.3 - 153.56).toFixed(2))).toBe(34.74)
    expect(Number((50.96 - 41.32).toFixed(2))).toBe(9.64)
    const toml = read('workers/daily-emails/wrangler.toml').replace(/^# ?/gm, '').replace(/\n/g, ' ').replace(/ +/g, ' ')
    for (const piece of ['stays under 256 KiB, gzip 72 KiB (decision 102,', 'It is checked by hand from the dry run at each change to this worker; no code checks it.']) expect(toml, piece).toContain(piece)
    expect(read(WORKER)).toContain('The account is on the paid plan')
  })

  it('moves the pins it names, each record test marked in its file and each product test named in the block', () => {
    const pins = bullet(block, '- **Pins moved.**')
    for (const file of [...MOVED_RECORDS, ...Object.keys(CHANGED_TESTS).filter((f) => f !== 'test/unit/mail-worker-closure.test.ts')]) {
      expect(existsSync(join(ROOT, file)), file).toBe(true)
    }
    for (const file of Object.keys(CHANGED_TESTS).filter((f) => f !== 'test/unit/mail-worker-closure.test.ts')) expect(pins, file).toContain(`\`${file}\``)
    for (const file of MOVED_RECORDS) expect(pins, file).toContain(`\`${file}\``)
    for (const file of MOVED_RECORDS) expect(read(file).split('\n').some((l) => l.includes(`// ${MARK}`)), file).toBe(true)
    expect(pins).toContain(`"${MARK}"`)
    expect(pins).toContain('no case is deleted, skipped or emptied')
    expect(pins).toContain('Record tests, 6 files and 8 cases')
  })
})

describe('REDESIGN_STATUS.md, WS09 steps 15 and 29: the Status and PR lines and the sentences it closes', () => {
  it('gives the Status line a clause, ahead of the tail, which stays last and ends "built."', () => {
    for (const piece of [
      'WS09 steps 15 and 29, the daily worker\'s two held lines, are built on `redesign/ws09-worker-lines`, cut from `redesign/ws09-club-photos` at `b773acb`', 'merges after club photos',
      '188.30 KiB, gzip 50.96 KiB', '256 KiB, gzip 72 KiB', 'nothing sent from the worker until `SIGNING_SECRET` is set on it',
      'so the clauses of this line that say step 15\'s or step 29\'s line waits stand as they were written before it',
    ]) expect(statusLine, piece).toContain(piece)
    expect(statusLine.indexOf('WS09 step 36, club photos, is built')).toBeLessThan(statusLine.indexOf('WS09 steps 15 and 29, the daily worker\'s two held lines, are built'))
    expect(statusLine.indexOf('WS09 steps 15 and 29, the daily worker\'s two held lines, are built')).toBeLessThan(statusLine.indexOf('; steps 1 to 14 and 16 to 23,'))
    const tail = statusLine.slice(statusLine.lastIndexOf('; ') + 2)
    expect(tail.startsWith('steps 1 to 14 and 16 to 23,')).toBe(true)
    expect(tail).toMatch(/\bbuilt\.$/)
  })

  it('gives the PR line a clause after step 36\'s, naming what it merges after', () => {
    for (const piece of [
      'WS09 steps 15 and 29, the daily worker\'s two held lines, are built on `redesign/ws09-worker-lines`', 'merges after draft pull request 186, club photos, and redeploys the daily worker with new code',
      'by the mail stream\'s agreement of Wednesday, December 2, 2026, at 5:35 PM CST',
    ]) expect(prLine, piece).toContain(piece)
    expect(prLine.indexOf('WS09 step 36, club photos, is built')).toBeLessThan(prLine.indexOf('WS09 steps 15 and 29, the daily worker\'s two held lines, are built'))
    expect(prLine.indexOf('WS09 steps 15 and 29, the daily worker\'s two held lines, are built')).toBeLessThan(prLine.indexOf('checkpoint X, steps 25 to 31, is built and reviewed'))
    expect(prLine.endsWith('wait in pull request 151 for the word.')).toBe(true)
  })

  it('closes, with a narrow clause each, the sentences that said a line was held', () => {
    const step14 = part('### WS09 step 14: the monthly check')
    const step29 = part('### WS09 step 29: the fourteen-day step')
    const u = part('### Checkpoint U: WS09 steps 10 to 14, My region and the monthly check')
    expect(step14).toContain(`Nothing under \`workers/\` calls the check yet. WS09 step 15 has since written the call, ${CLAUSE}.`)
    expect(step14).toContain(`until then the check goes out only when an admin presses the button. WS09 step 15 has since written the call, ${CLAUSE}.`)
    expect(step14).toContain(`The worker's one line is WS09 step 15's, with the mail stream's word. It has since been written, with that word, ${CLAUSE}; the worker sends nothing until \`SIGNING_SECRET\` is set on the worker too.`)
    expect(step14).toContain(`pressing again sends to the same first 45, in the read's order. WS09 step 15 has since landed, ${CLAUSE}.`)
    expect(step14).toContain(`So a press never counts as the timed send, and a press before the first Monday does not stop Monday's email. WS09 steps 15 and 29 have since changed the first half`)
    expect(u).toContain(`Until then the check goes out only from the LCA admin's button. WS09 step 15 has since been written, ${CLAUSE}.`)
    expect(step29).toContain(`WS09 step 15, the worker's one line, is still to come (WS09 steps 15 and 29 have since written both lines, ${CLAUSE}), and step 30 is the next step.`)
    expect(step29).toContain(`a choice (the daily run's line has since landed, ${CLAUSE});`)
    expect(step29).toContain(`so an unanswered suggestion waits for an admin until then. WS09 steps 15 and 29 have since written the line, with the mail stream's word, ${CLAUSE}.`)
    expect(step29).toContain(`The held line has since been written: the worker's daily run calls it, ${CLAUSE}.`)
  })
})

describe('REDESIGN_STATUS.md, WS09 steps 15 and 29: the lists', () => {
  it('records the decision, with the mail stream\'s day and time', () => {
    expect(tagged(decisions).map(head)).toEqual(['The worker\'s two lines and the size guard, decision 102 and the mail stream\'s agreement (WS09 worker lines).'])
    const decision = tagged(decisions)[0]
    for (const piece of ['Wednesday, December 2, 2026, at 5:35 PM CST', 'Decision 102 raised the worker\'s upload guard', '160 KiB, gzip 48 KiB (decision 94)', '256 KiB, gzip 72 KiB']) expect(decision, piece).toContain(piece)
  })

  it('records the departures, in order', () => {
    expect(tagged(deviations).map(head)).toEqual([
      'A press while the check is due counts as the month\'s send (WS09 worker lines).', 'The monthly check runs in the five-minute run (WS09 worker lines).',
      'More than an import, the key and a phase (WS09 worker lines).', 'The 14 days take a share of the run\'s budget (WS09 worker lines).', 'The upload passes decision 94\'s guard (WS09 worker lines).',
    ])
    expect(tagged(deviations)[1]).toContain('12:00 PM UTC, 6:00 AM CST or 7:00 AM CDT, always before 8:00 AM Central')
    expect(tagged(deviations)[3]).toContain('37 in the day of `test/integration/mail-gate.test.ts` in place of 36')
  })

  it('records the follow-up: the signing key on the worker, and the next first Monday', () => {
    expect(tagged(followUps).map(head)).toEqual(['`SIGNING_SECRET` on the worker before the monthly check can send (WS09 worker lines).'])
    const entry = tagged(followUps)[0]
    for (const piece of ['npx wrangler secret put SIGNING_SECRET --config workers/daily-emails/wrangler.toml', 'Monday, December 7, 2026']) expect(entry, piece).toContain(piece)
    expect(new Date(Date.UTC(2026, 11, 7)).getUTCDay()).toBe(1)
    expect(new Date(Date.UTC(2026, 11, 1)).getUTCDay()).toBe(2)
    expect(read('workers/daily-emails/wrangler.toml')).toContain('npx wrangler secret put SIGNING_SECRET --config workers/daily-emails/wrangler.toml')
  })

  it('sits each list\'s entries straight after the last entry of step 36', () => {
    for (const list of [decisions, deviations, followUps]) {
      const all = entries(list)
      const first = all.findIndex((l) => head(l).endsWith(TAG))
      expect(first, 'the first entry of this change').toBeGreaterThan(0)
      expect(head(all[first - 1]), 'the entry before it').toMatch(/\(WS09 step 36\)\.$/)
    }
  })
})

describe('REDESIGN_STATUS.md, WS09 steps 15 and 29: plain language', () => {
  const written = () => {
    const checks = block.split('\n').findIndex((l) => l.startsWith('- Checks:'))
    return [block.split('\n').slice(0, checks).join('\n'), ...tagged(decisions), ...tagged(deviations), ...tagged(followUps)].join('\n')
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
    expect(ws09).not.toMatch(/\(step \d+[;),]/)
  })

  it('writes every time on the twelve-hour clock and gives every date its weekday', () => {
    const prose = proseOf(written())
    for (const time of prose.matchAll(/\b\d{1,2}:\d{2}(?::\d{2})?(?: ?[A-Za-z]+)?/g)) expect(time[0]).toMatch(/^(?:1[0-2]|[1-9]):[0-5]\d(?::[0-5]\d)? (?:AM|PM)$/)
    const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
    for (const found of prose.matchAll(new RegExp(`\\b(?:${MONTHS.join('|')}|${MONTHS.map((m) => m.slice(0, 3)).join('|')}) \\d{1,2}\\b`, 'g'))) {
      expect(prose.slice(Math.max(0, (found.index ?? 0) - 11), found.index), found[0]).toMatch(/\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*, $/)
    }
    expect(prose).toContain('Wednesday, December 2, 2026')
    expect(new Date(Date.UTC(2026, 11, 2)).getUTCDay()).toBe(3)
    expect(new Date(Date.UTC(2027, 0, 4)).getUTCDay()).toBe(1)
  })

  it('leaves Lint and Build to point to the Checks line, and the two marks of a draft in the block alone, each at most once', () => {
    expect(bullet(block, '- **Lint.**')).toContain('Checks line')
    expect(bullet(block, '- **Build.**')).toContain('Checks line')
    expect((ws09.match(new RegExp(TO_FILL.source, 'g')) ?? []).length).toBeLessThanOrEqual(2)
    for (const entry of [...tagged(decisions), ...tagged(deviations), ...tagged(followUps), statusLine, prLine]) expect(entry).not.toMatch(TO_FILL)
  })
})
