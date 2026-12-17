// test/unit/redesign-status-ws16-cutover.test.ts
//
// REDESIGN_STATUS.md's record of the cutover to Amazon SES, "The cutover: every email through Amazon SES", written
// with the Not delivered list (decision 107), and WS16's status line as that change corrected it, each held against
// the files: the sender constant, the plan it waits for, the list's start, the endpoints, their contracts, the
// activity action, the panel and its switch pair. Read only.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FEATURES } from '@/lib/features'
import { contracts } from '../../domain/contracts'
import { NOT_DELIVERED_SINCE, storedTimeWords } from '../../domain/mail/notDelivered'
import { MAIL_SENDER, MAIL_TOOLS_ON, WORKERS_PLAN } from '../../functions/utils/mail/switches'

const ROOT = join(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')
const status = read('docs/history/REDESIGN_STATUS-2026-11-18.md')
const HEADING = '### The cutover: every email through Amazon SES'

/** The block from its heading to the next heading of its level. */
function block(): string {
  const at = status.indexOf(`\n${HEADING}\n`)
  expect(at, 'the cutover block').toBeGreaterThan(0)
  const end = status.indexOf('\n### ', at + 1)
  return status.slice(at + 1, end < 0 ? undefined : end)
}
const bullet = (text: string, start: string) => text.split('\n').find((l) => l.startsWith(start)) ?? ''

describe('REDESIGN_STATUS.md, the cutover to Amazon SES', () => {
  it('sits once in WS16\'s section, after the switch-on and before the next section', () => {
    expect(status.split(`\n${HEADING}\n`)).toHaveLength(2)
    const at = status.indexOf(HEADING)
    expect(at).toBeGreaterThan(status.indexOf('### The switch-on: the newsletter list turned on'))
    expect(at).toBeLessThan(status.indexOf('## Phase 0: the public-answer trim'))
  })

  it('gives the merge, its time with its weekday, and the constant as the file holds it', () => {
    const text = block()
    for (const piece of ['pull request 152', '`4b47372`', 'Friday, November 27, 2026 at 9:29 PM CST', "`MAIL_SENDER` `'ses'`", '(D31; decision 84)']) expect(text, piece).toContain(piece)
    expect(MAIL_SENDER).toBe('ses')
    expect(WORKERS_PLAN).toBe('paid')
    expect(read('functions/utils/mail/switches.ts')).toMatch(/^export const MAIL_SENDER: MailSender = 'ses'$/m)
    expect(bullet(text, '- **What changed.**')).toContain("Amazon SES sends only with `WORKERS_PLAN` `'paid'`")
    expect(bullet(text, '- **When.**')).toContain('pull request 155, followed at 10:05 PM CST')
  })

  it('gives the clean period\'s end and the night\'s facts as decision 84 gives them', () => {
    const text = block()
    expect(bullet(text, '- **The clean period.**')).toContain('about 30 days (D31), that is, until about Sunday, December 27, 2026')
    expect(new Date(Date.UTC(2026, 11, 27)).getUTCDay()).toBe(0)
    expect(bullet(text, '- **The night of the cutover.**')).toContain('the services in use proved afterwards')
    expect(bullet(text, '- **The night of the cutover.**')).toContain('2:36 AM UTC on Saturday, November 28, 2026 (decision 84)')
  })

  it('gives the list\'s start as the code holds it, the cutover in UTC', () => {
    const start = bullet(block(), '- **The Not delivered list counts from it.**')
    expect(start).toContain(`\`NOT_DELIVERED_SINCE\` in \`domain/mail/notDelivered.ts\` is \`${NOT_DELIVERED_SINCE}\``)
    expect(NOT_DELIVERED_SINCE).toBe('2026-11-28 03:29:00')
    expect(storedTimeWords(NOT_DELIVERED_SINCE)).toBe('Friday, November 27, 2026 at 9:29 PM')
  })

  it('names the endpoints, contracts, action, panel and switch as the tree holds them', () => {
    const list = bullet(block(), '- **The Not delivered list.**')
    for (const file of ['functions/api/admin/mail/not-delivered.ts', 'functions/api/admin/mail/not-delivered/clear.ts', 'domain/contracts/notDelivered.ts', 'src/areas/admin/components/NotDeliveredPanel.tsx', 'test/unit/redesign-status-ws16-cutover.test.ts']) {
      expect(existsSync(join(ROOT, file)), file).toBe(true)
    }
    for (const piece of ['`GET /api/admin/mail/not-delivered`', '`POST /api/admin/mail/not-delivered/clear`', '`mail_address_cleared`', 'answer 404 while `MAIL_TOOLS_ON` is unset', 'drawn only while `mailTools` is on', 'No migration.']) expect(list, piece).toContain(piece)
    expect(Object.keys(contracts)).toEqual(expect.arrayContaining(['admin/mail/not-delivered', 'admin/mail/not-delivered/clear']))
    expect(read('functions/utils/admin/audit.ts')).toContain("| 'mail_address_cleared'")
    expect(read('src/pages/AdminEmailPage.tsx')).toContain('{FEATURES.mailTools && canSend && <NotDeliveredPanel />}')
    // On since the change "Mail tools: on", both halves together; they were off when this block was written.
    expect(MAIL_TOOLS_ON).toBe(true)
    expect(FEATURES.mailTools).toBe(true)
    expect(list).toContain('Both halves of the switch, `mailTools` and `MAIL_TOOLS_ON`, are on since Friday, December 4, 2026, in the change "Mail tools: on"')
  })

  it('follows the plain-language rules: no dash character, no "we", "US Chess" never the old short name', () => {
    const text = block()
    expect(text).not.toMatch(/[\u2013\u2014]/)
    expect(text).not.toMatch(/\bwe\b/i)
    expect(text).not.toContain('USCF')
  })
})

describe('REDESIGN_STATUS.md, WS16\'s status line as the cutover\'s record corrected it', () => {
  const line = status.split('\n').find((l) => l.startsWith('**Status:** in progress: part one, the mail engine')) ?? ''

  it('names the cutover, changes A to F as joined, checkpoint N built again behind its switch pair, and O not built', () => {
    for (const piece of [
      'steps 1 to 8 are built and merged, switched on by the switch-on change.',
      'every email has gone through Amazon SES since the cutover on Friday, November 27, 2026 at 9:29 PM CST',
      "part 3's changes A to F joined `main` in pull requests 169, 171, 174, 177, 185 and 182, from Wednesday, December 2 to Thursday, December 3, 2026",
      'Checkpoint N is built again from its plan (decision 107)', '`mailTools` and `MAIL_TOOLS_ON`, shipped off', 'checkpoint O is not built.',
    ]) expect(line, piece).toContain(piece)
    // The stale words are gone: change A is no longer waiting, and N is no longer unbuilt.
    expect(line).not.toContain('waits in a draft pull request')
    expect(line).not.toContain('checkpoints N and O are not built')
    expect(line).not.toMatch(/[\u2013\u2014]/)
  })

  it('gives the PR line change A merged as 169, no longer waiting', () => {
    const pr = status.split('\n').find((l) => l.startsWith('**PR:** checkpoint M (steps 1 to 8) was draft pull request 126')) ?? ''
    expect(pr).toContain("Part 3's change A followed from `redesign/ws16-p3-a-kinds` as pull request 169, on Wednesday, December 2, 2026 at 1:33 AM CST, and changes B to F after it.")
    expect(pr).not.toContain('waits in a draft pull request')
  })
})
