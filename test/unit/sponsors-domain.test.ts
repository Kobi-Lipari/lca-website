// The rules of the Sponsors setting (domain/settings/sponsors.ts): what is accepted, what is refused with which words,
// which sponsors show on a day, and what the public answer carries. Every name and address is made up.
import { describe, expect, it } from 'vitest'
import {
  EVENT_SECONDS, MAX_SPONSORS, SPONSOR_LIMITS, SPONSOR_SECONDS, cleanSponsor, cleanSponsorSettings, httpsProblem, lcaToday, parseSponsorSettings, publicSponsors, sponsorActive, sponsorsWords,
} from '../../domain/settings/sponsors'

const ONE = { name: 'Sample Sponsor', link: 'https://example.org/a', logo: 'https://example.org/a.png', message: '', label: '', activeFrom: '', activeUntil: '', order: 1 }

describe('the limits', () => {
  it('are the ones the owner asked for', () => {
    expect(MAX_SPONSORS).toBe(6)
    expect(SPONSOR_LIMITS.message).toBe(90)
    expect(EVENT_SECONDS).toEqual({ min: 8, max: 20, fallback: 10 })
    expect(SPONSOR_SECONDS).toEqual({ min: 4, max: 12, fallback: 6 })
  })
})

describe('https addresses', () => {
  it.each(['https://example.org', 'https://example.org/a/b?c=d', 'HTTPS://EXAMPLE.ORG/x'])('accepts %s', (url) => expect(httpsProblem(url)).toBeNull())
  it.each(['http://example.org', 'ftp://example.org', 'javascript:alert(1)', '//example.org', 'example.org', 'https://', 'https://localhost', 'https://u:p@example.org', 'https://example.org/a b', 'https://example.org/<x>', 'https://example.org/"x"'])('refuses %s', (url) => {
    expect(httpsProblem(url)).not.toBeNull()
  })
})

describe('one sponsor', () => {
  it('trims, and takes its place in the list for an order that is not given', () => {
    const { order: _order, ...rest } = ONE
    void _order
    const got = cleanSponsor({ ...rest, name: '  Sample Sponsor  ' }, 3)
    expect(got.value).toMatchObject({ name: 'Sample Sponsor', order: 3 })
  })
  it('names the sponsor and the problem, in plain words', () => {
    expect(cleanSponsor({ ...ONE, link: 'http://example.org' }, 2).error).toBe('Sponsor 2: the link must start with https://.')
    expect(cleanSponsor({ ...ONE, message: 'x'.repeat(91) }, 1).error).toBe('Sponsor 1: message must be 90 characters or fewer.')
    expect(cleanSponsor({ ...ONE, name: '' }, 1).error).toBe("Sponsor 1: give the sponsor's name.")
  })
  it('refuses a value that is not an object, and a field that is not text', () => {
    expect(cleanSponsor(null, 1).value).toBeNull()
    expect(cleanSponsor([], 1).value).toBeNull()
    expect(cleanSponsor({ ...ONE, name: 5 }, 1).value).toBeNull()
  })
  it('keeps no dash in the words it says', () => {
    for (const bad of [{ link: 'x' }, { logo: 'x' }, { name: '' }, { message: 'x'.repeat(91) }, { activeFrom: 'x' }, { order: 200 }]) {
      const error = cleanSponsor({ ...ONE, ...bad }, 1).error ?? ''
      expect(error, error).not.toMatch(/[‒-―-]/)
    }
  })
})

describe('the whole setting', () => {
  it('uses the default seconds when none are given, and an empty list', () => {
    expect(cleanSponsorSettings({}).value).toEqual({ eventSeconds: 10, sponsorSeconds: 6, randomOrder: false, packageUrl: '', sponsors: [] })
  })
  it('refuses seconds out of range and more than six', () => {
    expect(cleanSponsorSettings({ eventSeconds: 7 }).error).toBe('Seconds for the event card must be a whole number from 8 to 20.')
    expect(cleanSponsorSettings({ sponsorSeconds: 13 }).error).toBe('Seconds for each sponsor must be a whole number from 4 to 12.')
    expect(cleanSponsorSettings({ sponsors: Array.from({ length: 7 }, () => ONE) }).error).toBe('Add at most 6 sponsors.')
  })
  it('puts sponsors in order and keeps ties in the order typed', () => {
    const got = cleanSponsorSettings({ sponsors: [{ ...ONE, name: 'C', order: 2 }, { ...ONE, name: 'A', order: 1 }, { ...ONE, name: 'B', order: 1 }] })
    expect(got.value?.sponsors.map((s) => s.name)).toEqual(['A', 'B', 'C'])
  })
  it('reads a stored value back, and nothing from a value it cannot hold', () => {
    const stored = JSON.stringify({ eventSeconds: 9, sponsorSeconds: 5, sponsors: [ONE] })
    expect(parseSponsorSettings(stored)?.eventSeconds).toBe(9)
    expect(parseSponsorSettings('not json')).toBeNull()
    expect(parseSponsorSettings('{"sponsors":[{"name":"x"}]}')).toBeNull()
  })
})

describe('random order', () => {
  it('is off when it is not given, and on only when it is true', () => {
    expect(cleanSponsorSettings({}).value?.randomOrder).toBe(false)
    expect(cleanSponsorSettings({ randomOrder: null }).value?.randomOrder).toBe(false)
    expect(cleanSponsorSettings({ randomOrder: false }).value?.randomOrder).toBe(false)
    expect(cleanSponsorSettings({ randomOrder: true }).value?.randomOrder).toBe(true)
  })
  it('refuses anything that is not on or off, in words', () => {
    for (const bad of ['yes', 1, 0, 'true', [], {}]) expect(cleanSponsorSettings({ randomOrder: bad }).error).toBe('Random order must be on or off.')
  })
  it('keeps the order numbers whether it is on or off, and sorts the saved list by them either way', () => {
    const sponsors = [{ ...ONE, name: 'B', order: 2 }, { ...ONE, name: 'A', order: 1 }]
    for (const randomOrder of [false, true]) expect(cleanSponsorSettings({ randomOrder, sponsors }).value?.sponsors.map((s) => `${s.name}${s.order}`)).toEqual(['A1', 'B2'])
  })
  it('reaches the public answer, which carries it with the active sponsors', () => {
    const settings = cleanSponsorSettings({ randomOrder: true, sponsors: [ONE] }).value
    expect(publicSponsors(settings)?.randomOrder).toBe(true)
    expect(publicSponsors(cleanSponsorSettings({ sponsors: [ONE] }).value)?.randomOrder).toBe(false)
    expect(publicSponsors(cleanSponsorSettings({ randomOrder: true, sponsors: [{ ...ONE, activeUntil: '2020-01-01' }] }).value)).toBeNull()
  })
  it('says it in the log line, and nothing extra when it is off', () => {
    expect(sponsorsWords(cleanSponsorSettings({ randomOrder: true, sponsors: [ONE] }).value)).toBe('1 sponsor: Sample Sponsor; event 10 seconds, each sponsor 6 seconds, random order')
    expect(sponsorsWords(cleanSponsorSettings({ sponsors: [ONE] }).value)).not.toContain('random')
  })
})

describe('which sponsors show', () => {
  it('shows from the first day through the last day, either end open when empty', () => {
    const a = { activeFrom: '2027-01-10', activeUntil: '2027-01-12' }
    expect(sponsorActive(a, '2027-01-09')).toBe(false)
    expect(sponsorActive(a, '2027-01-10')).toBe(true)
    expect(sponsorActive(a, '2027-01-12')).toBe(true)
    expect(sponsorActive(a, '2027-01-13')).toBe(false)
    expect(sponsorActive({ activeFrom: '', activeUntil: '' }, '2030-01-01')).toBe(true)
    expect(sponsorActive({ activeFrom: '2027-01-10', activeUntil: '' }, '2027-01-09')).toBe(false)
    expect(sponsorActive({ activeFrom: '', activeUntil: '2027-01-10' }, '2027-01-11')).toBe(false)
  })
  it('reads the day in Louisiana, not in UTC', () => {
    // 01:00 UTC on January 11 is still the evening of January 10 in Central time.
    expect(lcaToday(Date.parse('2027-01-11T01:00:00Z'))).toBe('2027-01-10')
    expect(lcaToday(Date.parse('2027-01-11T07:00:00Z'))).toBe('2027-01-11')
  })
  it('answers null with no sponsor active, and the label "Sponsor" when none is given', () => {
    const settings = cleanSponsorSettings({ sponsors: [{ ...ONE, activeUntil: '2027-01-01' }] }).value
    expect(publicSponsors(null)).toBeNull()
    expect(publicSponsors(settings, Date.parse('2027-02-01T18:00:00Z'))).toBeNull()
    expect(publicSponsors(settings, Date.parse('2026-12-01T18:00:00Z'))?.items[0].label).toBe('Sponsor')
  })
  it('says the setting in one line for the log, without addresses', () => {
    expect(sponsorsWords(null)).toBe('No sponsors')
    const words = sponsorsWords(cleanSponsorSettings({ sponsors: [ONE] }).value)
    expect(words).toBe('1 sponsor: Sample Sponsor; event 10 seconds, each sponsor 6 seconds')
  })
})
