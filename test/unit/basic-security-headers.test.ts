// test/unit/basic-security-headers.test.ts
//
// The headers every page carries (public/_headers) and the contact file for people who find a problem
// (public/.well-known/security.txt).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..', '..')
const headers = readFileSync(join(ROOT, 'public/_headers'), 'utf8')
const securityTxt = readFileSync(join(ROOT, 'public/.well-known/security.txt'), 'utf8')

describe('public/_headers', () => {
  it('asks browsers to keep to https for a year, with no subdomains named', () => {
    expect(headers).toMatch(/Strict-Transport-Security: max-age=31536000\n/)
    expect(headers).not.toMatch(/includeSubDomains|preload/)
  })

  it('stops file type guessing and trims the referrer on every page', () => {
    expect(headers).toContain('X-Content-Type-Options: nosniff')
    expect(headers).toContain('Referrer-Policy: strict-origin-when-cross-origin')
  })
})

describe('security.txt', () => {
  it('names a contact, an expiry in the future and its own address', () => {
    expect(securityTxt).toMatch(/^Contact: https:\/\/www\.louisianachess\.org\/support$/m)
    const expires = /^Expires: (.+)$/m.exec(securityTxt)?.[1] ?? ''
    expect(new Date(expires).getTime()).toBeGreaterThan(Date.now())
    expect(securityTxt).toMatch(/^Canonical: https:\/\/www\.louisianachess\.org\/\.well-known\/security\.txt$/m)
  })
})
