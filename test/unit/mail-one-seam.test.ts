// test/unit/mail-one-seam.test.ts
//
// Every email the site sends goes through one seam (WS16 step 1): this
// reads every .ts, .tsx, .js and .mjs file under functions/, workers/,
// domain/ and scripts/, installed packages and build state left out, and
// lists the files that name a mail service's address, Amazon's
// (amazonaws.com) or Resend's (api.resend.com), which the site no longer
// uses (WS16 step 12). Under functions/ the files are the transport,
// functions/utils/mail/ses.ts, whose signer, functions/utils/mail/sigv4.ts,
// names no address; and, since WS16 step 8, the check of the reports Amazon
// SNS posts to the site, functions/utils/mail/sns.ts, which names SNS's own
// host for the region its certificates come from, while the receiver's
// endpoint and the code that applies a report name none. Outside functions/
// no file names either.
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = resolve(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')

/** Every file of code under a folder, its own folders included, but for installed packages and build state such as .wrangler. */
function codeUnder(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`
    if (entry.isDirectory()) return entry.name === 'node_modules' || entry.name.startsWith('.') ? [] : codeUnder(path)
    return /\.(?:ts|tsx|js|mjs)$/.test(entry.name) ? [path] : []
  })
}

/** A mail service's address: Resend's API, or any of Amazon's, where SES and SNS live. */
const SERVICE = /api\.resend\.com|amazonaws\.com/

/** The transport: Amazon SES's. */
const TRANSPORT = 'functions/utils/mail/ses.ts'

/** The check of the reports Amazon SNS posts back (WS16 step 8), the third file under functions/ that may name a mail service's address. */
const RECEIVER = 'functions/utils/mail/sns.ts'

const files = ['functions', 'workers', 'domain', 'scripts'].flatMap(codeUnder)
const naming = files.filter((file) => SERVICE.test(read(file)))

describe('one seam for every email', () => {
  it('reads the server, the workers, the shared rules and the scripts, so the search is not blind', () => {
    expect(files.length).toBeGreaterThan(150)
    for (const file of [
      'functions/utils/email.ts', 'functions/utils/admin/campaigns.ts', 'functions/utils/mail/send.ts', 'workers/daily-emails/src/index.ts',
      'domain/mail/addresses.ts', 'scripts/provision-users.mjs',
    ]) expect(files, file).toContain(file)
    expect(files.filter((file) => file.includes('/node_modules/') || file.includes('/.'))).toEqual([])
  })

  it('finds a mail service\'s address under functions/ in the transport and the receiver\'s check alone, so the two senders of before, the seam, the signer and the receiver\'s other files name none', () => {
    expect(naming.filter((file) => file.startsWith('functions/')).sort()).toEqual([TRANSPORT, RECEIVER].sort())
    for (const file of [
      'functions/utils/email.ts', 'functions/utils/admin/campaigns.ts', 'functions/utils/mail/send.ts', 'functions/utils/mail/sigv4.ts',
      'functions/utils/mail/sesEvents.ts', 'functions/api/mail/ses-events.ts',
    ]) {
      expect(read(file), file).not.toMatch(SERVICE)
    }
  })

  it('finds none in the workers, the shared rules or the scripts', () => {
    expect(naming.filter((file) => !file.startsWith('functions/'))).toEqual([])
  })

  it('Amazon SES\'s transport names Amazon\'s address once, where it sends, from its one region', () => {
    const ses = read(TRANSPORT)
    expect(ses.match(/amazonaws\.com/g)).toHaveLength(1)
    expect(ses).toContain('`https://email.${SES_REGION}.amazonaws.com/v2/email/outbound-emails`')
    expect(ses).not.toMatch(/api\.resend\.com/)
  })

  it('the receiver\'s check names Amazon\'s address once, SNS\'s own host made from the region it is given, and Resend\'s never', () => {
    const sns = read(RECEIVER)
    expect(sns.match(/amazonaws\.com/g)).toHaveLength(1)
    expect(sns).toContain('`sns.${region}.amazonaws.com`')
    expect(sns).not.toMatch(/api\.resend\.com|email\.\$\{|outbound-emails/)
  })

  it('reads a mail service\'s address where one is written, so the search finds what it looks for', () => {
    for (const text of ["fetch('https://api.resend.com/emails')", 'https://email.us-east-1.amazonaws.com/v2/email/outbound-emails', 'sns.us-east-1.amazonaws.com']) {
      expect(SERVICE.test(text), text).toBe(true)
    }
    expect(SERVICE.test('noreply@louisianachess.org')).toBe(false)
  })
})
