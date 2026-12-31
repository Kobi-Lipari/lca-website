// test/unit/mail-worker-closure.test.ts
//
// What WS16 step 1 does to the daily-emails worker. Its deploy runs on any
// change under functions/utils/ or domain/, so the merge redeploys it, and
// this time its bundle grows: the worker sends through
// functions/utils/email.ts and functions/utils/admin/campaigns.ts, which
// now hand every message to the seam. This walks the worker's imports
// from its entry, workers/daily-emails/src/index.ts, file by file, as its
// bundler would, types included, relative imports followed and anything
// else recorded as a package, the walk test/unit/published-review-closure.test.ts
// makes, and holds that the seam's five files and domain/mail/addresses.ts
// are in it, that it names no package anywhere, and that it reaches nothing
// under functions/api or domain/contracts and none of the six files the two
// earlier closure tests keep out of the worker. Those two tests,
// test/unit/search-worker-closure.test.ts and
// test/unit/published-review-closure.test.ts, are not changed. Since WS16
// step 7 the seam holds Amazon SES's transport, functions/utils/mail/ses.ts,
// and its signer, functions/utils/mail/sigv4.ts, Web Crypto alone, so the
// worker's closure holds both, still with no package. The worker receives
// nothing: the receiver of Amazon's reports (WS16 step 8), its endpoint
// functions/api/mail/ses-events.ts, the check of SNS's signature
// functions/utils/mail/sns.ts and the code that applies a report
// functions/utils/mail/sesEvents.ts, stays out of its closure, so its
// upload does not grow by them. Since sending later, the five-minute run
// holds or marks the newsletter whose time has come
// (functions/utils/mail/later.ts), so the worker takes in the letters, the
// list's writes, the schedule's reads, the rule of who may send and the run
// record, and only those: the audit log's helpers and the answers the
// newsletter's endpoints share stay out, with the id of an activity row in
// a file of its own (functions/utils/admin/auditId.ts). Since WS09 steps 15
// and 29 the worker runs the clubs' monthly check and the 14 days, and takes in the
// eleven files CLUB_FILES names, and only those, still with no package.
// Since a letter to chosen people may be sent later, the five-minute run
// holds or starts each one whose time has come
// (functions/utils/admin/campaignLater.ts), which reaches only files the
// worker already takes in, and none of the audit log's helpers.
// Moved by the Email page's letter to chosen people: the email layout itself
// now lives in domain/mail/emailLayout.ts, so the site can preview it, and
// functions/utils/emailLayout.ts re-exports it unchanged; the worker takes in
// both, and the layout still imports nothing.
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const ROOT = resolve(__dirname, '../..')
const ENTRY = 'workers/daily-emails/src/index.ts'

/** The specifiers a file names, as its bundler reads them: imports, re-exports and import(), types included. */
const specifiersOf = (file: string) => ts.preProcessFile(readFileSync(join(ROOT, file), 'utf8'), true, true).importedFiles.map((f) => f.fileName)

/** The file a relative import names, as a bundler finds it: the path, with .ts or .tsx, or its folder's index. */
function resolveImport(from: string, specifier: string): string | null {
  const base = resolve(dirname(join(ROOT, from)), specifier)
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts')]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return relative(ROOT, candidate).split('\\').join('/')
  }
  return null
}

/** Every file an entry reaches through relative imports, the packages it names, and the specifiers none of them could find. */
function closure(entry: string, skip: (from: string, file: string) => boolean = () => false): { files: Set<string>; packages: string[]; missing: string[] } {
  const files = new Set<string>()
  const packages: string[] = []
  const missing: string[] = []
  const queue = [entry]
  while (queue.length > 0) {
    const file = queue.shift()!
    if (files.has(file)) continue
    files.add(file)
    for (const specifier of specifiersOf(file)) {
      if (!specifier.startsWith('.')) {
        packages.push(`${file}: ${specifier}`)
        continue
      }
      const found = resolveImport(file, specifier)
      if (found && skip(file, found)) continue
      if (found) queue.push(found)
      else missing.push(`${file}: ${specifier}`)
    }
  }
  return { files, packages, missing }
}

/** The seam: deliver(), Amazon SES's transport and signer, the switches, the rules that read them and the answer's kinds. */
const SEAM = ['send', 'ses', 'sigv4', 'switches', 'rules', 'outcome'].map((name) => `functions/utils/mail/${name}.ts`)
const ADDRESSES = 'domain/mail/addresses.ts'
/** What the clubs' two jobs bring into the worker (WS09 steps 15 and 29): the monthly check and the 14 days, and what they reach. */
const CLUB_FILES = [
  'domain/clubs/contactMessage.ts', 'domain/clubs/monthlyCheck.ts', 'domain/clubs/regionCards.ts', 'domain/clubs/suggestion.ts',
  'domain/format/clock.ts', 'functions/utils/clubs/emails.ts', 'functions/utils/clubs/migrationLag.ts',
  'functions/utils/clubs/monthlyCheck.ts', 'functions/utils/clubs/reportClock.ts', 'functions/utils/clubs/routing.ts',
  'functions/utils/tokens.ts',
]
/** What the round-ready emails (WS07) bring into the worker: their rules in domain/, their reads, their email and their switches. */
const ROUND_ALERT_FILES: string[] = [
  'domain/live/roundAlerts.ts', 'functions/utils/live/alerts.ts', 'functions/utils/live/alertsDb.ts', 'functions/utils/live/recipients.ts',
  'functions/utils/live/roundAlertEmail.ts', 'functions/utils/live/roundAlerts.ts',
]
/** The files the two earlier closure tests keep out of the worker: the sign-in client and what reaches it, the answer helpers, the audit log, the tickets and the creation rules. */
const KEPT_OUT = [
  'functions/utils/admin/members.ts', 'functions/utils/supabase.ts', 'functions/utils/response.ts', 'functions/utils/admin/audit.ts',
  'functions/utils/admin/tickets.ts', 'functions/utils/events/creation.ts',
]

describe('the daily-emails worker\'s imports, with the seam', () => {
  const { files, packages, missing } = closure(ENTRY)

  it('are all found, so the walk below is not blind, and reach the two senders the worker has always used', () => {
    expect(missing).toEqual([])
    for (const file of [ENTRY, 'functions/utils/email.ts', 'functions/utils/admin/campaigns.ts', 'functions/utils/emailLayout.ts']) expect([...files], file).toContain(file)
  })

  it('take in the email layout from domain/, where it moved for the letter to chosen people\'s preview, through its one-line re-export', () => {
    expect([...files]).toContain('domain/mail/emailLayout.ts')
    expect(specifiersOf('functions/utils/emailLayout.ts')).toEqual(['../../domain/mail/emailLayout'])
    // The escape it offers is the one the site shares, which imports nothing.
    expect(specifiersOf('domain/mail/emailLayout.ts')).toEqual(['../format/html'])
    expect(specifiersOf('domain/format/html.ts')).toEqual([])
  })

  it('hold the seam\'s six files and the addresses, each a file of the tree', () => {
    for (const file of [...SEAM, ADDRESSES]) {
      expect(existsSync(join(ROOT, file)), file).toBe(true)
      expect([...files], file).toContain(file)
    }
  })

  it('name no package anywhere, so the worker bundles the seam as it bundles the rest', () => {
    expect(packages).toEqual([])
  })

  it('reach nothing under functions/api, where the endpoints live, and nothing of the contracts, which carry zod', () => {
    expect([...files].filter((file) => file.startsWith('functions/api/') || file.startsWith('domain/contracts/'))).toEqual([])
  })

  it('reach none of the six files the earlier closure tests keep out of the worker', () => {
    for (const file of KEPT_OUT) {
      expect(existsSync(join(ROOT, file)), file).toBe(true)
      expect([...files], file).not.toContain(file)
    }
  })

  it('reach the scheduled newsletter\'s files, and through them no answer helper and none of the audit log\'s', () => {
    const later = [
      'functions/utils/mail/later.ts', 'functions/utils/mail/lists.ts', 'functions/utils/mail/issues.ts', 'functions/utils/mail/schedule.ts',
      'functions/utils/mail/listMailers.ts', 'functions/utils/mail/letterClean.ts', 'functions/utils/admin/automations.ts',
      'functions/utils/admin/auditId.ts', 'domain/mail/sendLater.ts',
      // WS16 part 3, change F: the close of a representative's request and its one email, which every closing batch runs.
      'functions/utils/mail/announceClose.ts',
      // A letter to chosen people sent later (migration 0090): its phase, which holds or starts each one whose time has come.
      'functions/utils/admin/campaignLater.ts',
    ]
    for (const file of later) expect([...files], file).toContain(file)
    for (const file of ['functions/utils/mail/newsletterAnswers.ts', 'functions/utils/admin/audit.ts', 'functions/utils/response.ts']) expect([...files], file).not.toContain(file)
    expect(specifiersOf('functions/utils/admin/auditId.ts')).toEqual([])
  })

  it('reach the two club jobs\' eleven files, and through them no endpoint of the clubs', () => {
    // The walk with the worker's own club imports left out, and only where the worker's entry names them: the two jobs,
    // the due test it reads before the check and the switch it reads before the clock's share.
    const imports = [
      'functions/utils/clubs/monthlyCheck.ts', 'functions/utils/clubs/reportClock.ts', 'domain/clubs/monthlyCheck.ts', 'functions/utils/clubs/pages.ts',
      // The round-ready emails' phases (WS07) reach the token and migration-lag files too; they have their own case below.
      'functions/utils/live/roundAlerts.ts',
    ]
    // The rating run reads the migration-lag file too, for the US Chess names (migration 0117), so that link is left out as well.
    const before = closure(ENTRY, (from, file) => (from === ENTRY && imports.includes(file))
      || (from === 'functions/utils/membership/ratingSnapshots.ts' && file === 'functions/utils/clubs/migrationLag.ts')).files
    expect([...files].filter((file) => !before.has(file) && !ROUND_ALERT_FILES.includes(file)).sort()).toEqual(CLUB_FILES)
    expect([...files].filter((file) => file.startsWith('functions/api/clubs/') || file === 'functions/utils/clubs/suggestions.ts')).toEqual([])
  })

  it('reach the morning Needs attention email\'s files, and through them no endpoint, no contract, no package and none of the audit log\'s helpers', () => {
    const morning = [
      'functions/utils/admin/queueNotice.ts', 'functions/utils/admin/queue.ts', 'functions/utils/admin/health.ts',
      'functions/utils/siteSettingsRead.ts', 'domain/admin/needsAttentionMail.ts',
    ]
    for (const file of morning) expect([...files], file).toContain(file)
    // What it imports is held to the seam's rule: relative files only, none under functions/api or domain/contracts.
    for (const specifier of specifiersOf('functions/utils/admin/queueNotice.ts')) expect(specifier.startsWith('.'), specifier).toBe(true)
    expect(specifiersOf('domain/admin/needsAttentionMail.ts')).toEqual([])
    expect(specifiersOf('functions/utils/admin/queue.ts')).toEqual([])
    // The endpoint that sets who gets it writes the audit log; the worker never reaches it or the log's helpers.
    expect([...files]).not.toContain('functions/api/admin/queue/recipients.ts')
    expect([...files]).not.toContain('functions/utils/admin/audit.ts')
  })

  it('reach the round-ready emails\' files, and through them no endpoint and no package', () => {
    // The walk with the worker's own import of the round emails left out: what only they bring in.
    const before = closure(ENTRY, (from, file) => from === ENTRY && file === 'functions/utils/live/roundAlerts.ts').files
    expect([...files].filter((file) => !before.has(file)).sort()).toEqual(ROUND_ALERT_FILES)
    expect([...files].filter((file) => file.startsWith('functions/api/'))).toEqual([])
  })

  it('reach none of the receiver of Amazon\'s reports, which the worker never runs: its endpoint, the check of SNS\'s signature and the code that applies a report', () => {
    const receiver = ['functions/api/mail/ses-events.ts', 'functions/utils/mail/sns.ts', 'functions/utils/mail/sesEvents.ts']
    for (const file of receiver) {
      expect(existsSync(join(ROOT, file)), file).toBe(true)
      expect([...files], file).not.toContain(file)
    }
    expect([...files].filter((file) => file.startsWith('functions/api/mail/'))).toEqual([])
    // The walk does find the receiver's own imports from its endpoint, so the case above is not blind.
    const { files: endpoint } = closure('functions/api/mail/ses-events.ts')
    for (const file of ['functions/utils/mail/sns.ts', 'functions/utils/mail/sesEvents.ts', 'functions/utils/mail/ses.ts']) expect([...endpoint], file).toContain(file)
  })
})

describe('the seam\'s own files', () => {
  it('import relative files only, each inside functions/utils/mail or domain/mail', () => {
    for (const file of [...SEAM, ADDRESSES]) {
      for (const specifier of specifiersOf(file)) {
        expect(specifier.startsWith('.'), `${file}: ${specifier}`).toBe(true)
        expect(resolveImport(file, specifier), `${file}: ${specifier}`).toMatch(/^(?:functions\/utils\/mail|domain\/mail)\//)
      }
    }
    expect(specifiersOf(ADDRESSES)).toEqual([])
    // The signer is Web Crypto alone: it imports nothing at all.
    expect(specifiersOf('functions/utils/mail/sigv4.ts')).toEqual([])
  })

  it('the walk that says so does find a package where one is named', () => {
    const { packages } = closure('functions/utils/admin/members.ts')
    expect(packages).toContain('functions/utils/supabase.ts: @supabase/supabase-js')
  })
})
