// test/unit/redesign-status-member-delete.test.ts
//
// REDESIGN_STATUS.md, the member delete's block (decision 95) in the WS16
// part, read from the record and checked against the tree. Pinned here: the
// heading and its place, after the switch-on's block and before the next
// part; its bullets in their order; one migration, named, and that it is the
// only 0075 file under migrations/; what the merge does to the worker, with
// the size against 160 KiB and gzip 48 KiB; every file the block names is
// there, and each test file's count of cases as the file holds it; the
// Checks line's form, lint at or under 13 errors and 11
// warnings; and the plain-language rules on all of it. Its banned patterns
// are built from split strings, so this file holds none of them, and it is
// plain ASCII.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = resolve(__dirname, '../..')
const status = readFileSync(join(ROOT, 'docs/history/REDESIGN_STATUS-2026-11-18.md'), 'utf8')

const HEADING = '### Delete member: one safe step, with a dialog for what stands in the way'
const SWITCH_ON = '### The switch-on: the newsletter list turned on'
const NEXT_PART = '## Phase 0: the public-answer trim'

const start = status.indexOf(HEADING)
const rest = status.slice(start + HEADING.length)
const end = rest.search(/^#{2,3} /m)
const block = start < 0 ? '' : HEADING + (end < 0 ? rest : rest.slice(0, end))
const lines = block.split('\n')
const bullet = (label: string) => lines.find((l) => l.startsWith(`- **${label}.**`)) ?? ''
const checks = lines.find((l) => l.startsWith('- Checks: ')) ?? ''

/** An en dash or an em dash, written by code so that this file holds neither. */
const DASHES = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`)
/** The working words a record does not use, in the plural as well, and the words that name a person's role in the work. */
const BANNED = new RegExp(
  `\\b(${['sli' + 'ce', 'buil' + 'der', 'sco' + 'ut', 'plan' + 'ner', 'recor' + 'der', 'mani' + 'fest', 'sub' + 'agent', 'work' + 'flow', 'revi' + 'ewer', 'tes' + 'ter'].join('|')})s?\\b|${'the ' + 'lead'}`,
  'i',
)
/** The tools a record must not mention, split up so that this file does not mention them either. */
const TOOLS = new RegExp(`\\b(${['cla' + 'ude', 'anthr' + 'opic', 'chat' + 'gpt', 'open' + 'ai', 'copi' + 'lot', 'gem' + 'ini', 'l' + 'lm', 'generated ' + 'with', 'co-' + 'authored'].join('|')})\\b`, 'i')
const BARE = new RegExp(`\\b${'A' + 'I'}\\b`)
/** US Chess's old initials, put together so that this file does not hold them. */
const OLD_INITIALS = new RegExp(`\\b${'US' + 'CF'}\\b`)
/** What a draft would hold before its figures were filled in. */
const UNFILLED = new RegExp(`${'_' + '_'}|\\{[A-Z_0-9]+\\}|${'T' + 'BD'}|${'CHECKS' + '_LINE'}|${'X' + 'XX'}`)
/** An address, in any form. */
const ADDRESS = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/

describe('the member delete\'s block in REDESIGN_STATUS.md', () => {
  it('sits in the WS16 part, after the switch-on\'s block and before the next part, once', () => {
    expect(status.split('\n').filter((l) => l === HEADING)).toHaveLength(1)
    expect(status.indexOf(SWITCH_ON)).toBeGreaterThan(-1)
    expect(start).toBeGreaterThan(status.indexOf(SWITCH_ON))
    expect(start).toBeLessThan(status.indexOf(NEXT_PART))
    expect(status.slice(start, status.indexOf(NEXT_PART)).split('\n').filter((l) => /^#{2,3} /.test(l))).toEqual([HEADING])
  })

  it('opens on the decision, the branch, its base and its day, and says it is a draft, not merged', () => {
    const opening = lines.slice(1).find((l) => l.trim() !== '') ?? ''
    expect(opening).toMatch(/^Decision 95, built on branch `fix\/member-delete` from `main` at `[0-9a-f]{7}` on [A-Z][a-z]+day, [A-Z][a-z]+ \d{1,2}, \d{4}; a draft pull request of its own, not merged\.$/)
  })

  it('has its bullets in their order', () => {
    const labels = lines.filter((l) => l.startsWith('- **')).map((l) => /^- \*\*(.+?)\.\*\*/.exec(l)?.[1])
    expect(labels).toEqual([
      'What was wrong',
      'What it does now',
      'The migration',
      'What the merge does to production',
      'Worker',
      'Found different on `main` from the decision\'s table',
      'Files',
      'Tests changed, not deleted',
      'Pins moved',
      'Rollback',
    ])
    expect(lines.filter((l) => l.startsWith('- ')).at(-1)).toBe(checks)
  })

  it('names one migration, the only 0075 file under migrations/, and the job that runs it', () => {
    const migration = bullet('The migration')
    expect(migration).toMatch(/^- \*\*The migration\.\*\* One: `migrations\/0075_member_delete\.sql`\./)
    expect(readdirSync(join(ROOT, 'migrations')).filter((f) => f.startsWith('0075'))).toEqual(['0075_member_delete.sql'])
    for (const words of ['`actor_id`', '`actor_email`', '`actor_label`', '`payments.payer_name`', '`migrate-db.yml`', 'Nothing was changed. Try again in a few minutes.']) {
      expect(migration, words).toContain(words)
    }
  })

  it('says what the merge does to the worker, with a size under 160 KiB and gzip 48 KiB', () => {
    const worker = bullet('Worker')
    expect(worker).toContain('`deploy-worker.yml` redeploys the daily-emails worker on the merge')
    for (const file of ['functions/utils/admin/audit.ts', 'domain/membership/memberDelete.ts']) expect(existsSync(join(ROOT, file)), file).toBe(true)
    const size = /at ([\d.]+) KiB and gzip ([\d.]+) KiB, under 160 KiB and gzip 48 KiB/.exec(worker)
    expect(size).not.toBeNull()
    expect(Number(size![1])).toBeLessThan(160)
    expect(Number(size![2])).toBeLessThan(48)
  })

  it('names only files that are in the tree', () => {
    const named = [...bullet('Files').matchAll(/`([^`]+\.(?:ts|tsx|sql|json|md))`/g)].map((m) => m[1])
    expect(named.length).toBeGreaterThan(15)
    for (const file of named) expect(existsSync(join(ROOT, file)), file).toBe(true)
    for (const file of ['member-delete-approver', 'member-delete-club-refs', 'automation-runs', 'ses-path', 'club-rep-requests', 'club-suggest-club']) {
      expect(existsSync(join(ROOT, `test/integration/${file}.test.ts`)), file).toBe(true)
    }
  })

  it('gives each test file the count of its cases, counted from the file', () => {
    const counted = [...bullet('Files').matchAll(/`([^`]+\.test\.tsx?)` \((\d+) tests?\)/g), ...bullet('Tests changed, not deleted').matchAll(/`([^`]+\.test\.tsx?)` \((\d+) tests?\)/g)]
    expect(counted.length).toBeGreaterThanOrEqual(6)
    for (const [, file, n] of counted) {
      const cases = readFileSync(join(ROOT, file), 'utf8').split('\n').filter((line) => /^\s*it\(/.test(line)).length
      expect(cases, file).toBe(Number(n))
    }
  })

  it('ends on a Checks line, with lint at or under 13 errors and 11 warnings', () => {
    expect(checks).not.toBe('')
    const lint = /`npm run lint` (\d+) errors and (\d+) warnings/.exec(checks)
    expect(lint).not.toBeNull()
    expect(Number(lint![1])).toBeLessThanOrEqual(13)
    expect(Number(lint![2])).toBeLessThanOrEqual(11)
    for (const command of ['`npm run build`', '`npm run check:bundle`', '`npm run typecheck:functions`', '`npm test`', '`npm run test:integration`', '`npm run test:a11y`']) {
      expect(checks, command).toContain(command)
    }
  })

  it('keeps the plain-language rules', () => {
    expect(block).not.toMatch(DASHES)
    expect(block).not.toMatch(BANNED)
    expect(block).not.toMatch(TOOLS)
    expect(block).not.toMatch(BARE)
    expect(block).not.toMatch(OLD_INITIALS)
    expect(block).not.toMatch(UNFILLED)
    expect(block).not.toMatch(ADDRESS)
    expect(block).not.toMatch(/\bwe\b/i)
    expect(block).not.toMatch(/\bK\b/)
  })
})
