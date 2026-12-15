// test/unit/org-details-rules.test.ts
//
// The rules for the "Organization details" setting (domain/settings/orgDetails.ts), shared by the server route and
// the admin form: every field optional, plain words only, an email that looks like one, a phone that looks like one,
// an address of at most four lines, and an empty value that draws nothing. Every name and address here is made up.
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_ORG_NAME, EMPTY_ORG_DETAILS, MAX_ADDRESS_LINES, ORG_DETAILS_LIMITS,
  cleanOrgDetails, orgDetailsEmpty, orgDetailsWords, orgName, parseOrgDetails,
} from '../../domain/settings/orgDetails'

const FULL = {
  legalName: 'Sample Chess Association, Inc.',
  statusLine: 'A sample status line written by the board.',
  mailingAddress: '100 Sample Street\nBaton Rouge, LA 70801',
  contactEmail: 'info@example.org',
  phone: '(225) 555-0100',
}

describe('cleanOrgDetails', () => {
  it('accepts every field filled, and an empty object', () => {
    expect(cleanOrgDetails(FULL)).toEqual({ value: FULL, error: null })
    expect(cleanOrgDetails({})).toEqual({ value: EMPTY_ORG_DETAILS, error: null })
  })

  it('trims, drops blank address lines and normalizes line breaks', () => {
    const { value } = cleanOrgDetails({ legalName: '  A Name  ', mailingAddress: ' 1 A St \r\n\r\n  City, ST 70000 \n' })
    expect(value?.legalName).toBe('A Name')
    expect(value?.mailingAddress).toBe('1 A St\nCity, ST 70000')
  })

  it('refuses what is not an object or has a field that is not text', () => {
    for (const bad of [null, 'x', 4, [], [FULL]]) expect(cleanOrgDetails(bad).value).toBeNull()
    expect(cleanOrgDetails({ phone: 5 }).error).toMatch(/Phone must be text/)
  })

  it('refuses markup and control characters in every field', () => {
    for (const field of ['legalName', 'statusLine', 'mailingAddress'] as const) {
      expect(cleanOrgDetails({ [field]: '<b>x</b>' }).value, field).toBeNull()
      expect(cleanOrgDetails({ [field]: 'a\u0007b' }).value, field).toBeNull()
    }
  })

  it('keeps one-line fields to one line', () => {
    expect(cleanOrgDetails({ legalName: 'a\nb' }).error).toMatch(/Legal name must be plain words/)
  })

  it('holds each field to its limit and the address to four lines', () => {
    expect(cleanOrgDetails({ legalName: 'x'.repeat(ORG_DETAILS_LIMITS.legalName + 1) }).error).toMatch(/120 characters/)
    expect(cleanOrgDetails({ mailingAddress: Array.from({ length: MAX_ADDRESS_LINES + 1 }, () => 'a').join('\n') }).error).toMatch(/at most 4 lines/)
    expect(cleanOrgDetails({ mailingAddress: Array.from({ length: MAX_ADDRESS_LINES }, () => 'a').join('\n') }).error).toBeNull()
  })

  it('checks the email and the phone', () => {
    for (const bad of ['nope', 'a@b', 'a b@c.org', '@example.org', 'a@example.org>']) expect(cleanOrgDetails({ contactEmail: bad }).value, bad).toBeNull()
    for (const bad of ['call me', '12345', '555-CHESS']) expect(cleanOrgDetails({ phone: bad }).value, bad).toBeNull()
    for (const good of ['225-555-0100', '+1 (225) 555-0100', '225.555.0100 ext. 12']) expect(cleanOrgDetails({ phone: good }).error, good).toBeNull()
  })
})

describe('the helpers', () => {
  it('knows when nothing is filled in', () => {
    expect(orgDetailsEmpty(null)).toBe(true)
    expect(orgDetailsEmpty(undefined)).toBe(true)
    expect(orgDetailsEmpty(EMPTY_ORG_DETAILS)).toBe(true)
    expect(orgDetailsEmpty({ ...EMPTY_ORG_DETAILS, phone: '225-555-0100' })).toBe(false)
  })

  it('names the organization by its legal name, else by the name the site already uses', () => {
    expect(orgName(null)).toBe(DEFAULT_ORG_NAME)
    expect(orgName(EMPTY_ORG_DETAILS)).toBe('Louisiana Chess Association')
    expect(orgName(FULL)).toBe(FULL.legalName)
  })

  it('reads a stored value back, or null for one it cannot hold', () => {
    expect(parseOrgDetails(JSON.stringify(FULL))).toEqual(FULL)
    expect(parseOrgDetails('not json')).toBeNull()
    expect(parseOrgDetails(JSON.stringify({ contactEmail: 'bad' }))).toBeNull()
  })

  it('words the log with field names, never values', () => {
    expect(orgDetailsWords(null)).toBe('Not set')
    const words = orgDetailsWords(FULL)
    expect(words).toContain('legal name')
    expect(words).not.toContain('Sample')
    expect(words).not.toContain('example.org')
  })
})
