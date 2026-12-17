// The sponsorship levels and the rule for the home panel (domain/settings/sponsorLevels.ts), and how a sponsor's level,
// show until day and the package address are checked and carried (domain/settings/sponsors.ts). Every name is made up.
import { describe, expect, it } from 'vitest'
import {
  SPONSOR_LEVELS, SPONSOR_LEVEL_IDS, dollars, isLevel, levelShowsInPanel, levelWords, showUntilHolds, showsInPanel,
} from '../../domain/settings/sponsorLevels'
import { cleanSponsor, cleanSponsorSettings, parseSponsorSettings, publicSponsors } from '../../domain/settings/sponsors'

const ONE = { name: 'Sample Sponsor', link: 'https://example.org/a', logo: 'https://example.org/a.png', message: '', label: '', activeFrom: '', activeUntil: '', order: 1 }
const at = (iso: string) => Date.parse(iso)

describe('the levels', () => {
  it('are the seven sponsorship levels and Other, with the prices of the package', () => {
    expect(SPONSOR_LEVELS.map((l) => [l.name, l.price])).toEqual([
      ['Grandmaster Partner', 10000],
      ['Champion Partner', 5000],
      ['Statewide Partner', 2500],
      ['High School Chess Package', 1500],
      ['Regional Partner', 1000],
      ['Event Partner', 500],
      ['Community Partner', 250],
      ['Other', null],
    ])
    expect(SPONSOR_LEVELS.map((l) => l.id)).toEqual([...SPONSOR_LEVEL_IDS])
  })
  it('write a price with a dollar sign and a comma, and a level as its name and price', () => {
    expect(dollars(10000)).toBe('$10,000')
    expect(dollars(250)).toBe('$250')
    expect(levelWords('champion')).toBe('Champion Partner, $5,000')
    expect(levelWords('other')).toBe('Other')
    expect(levelWords('')).toBe('Not set')
  })
  it('know their own ids', () => {
    for (const id of SPONSOR_LEVEL_IDS) expect(isLevel(id)).toBe(true)
    for (const bad of ['', 'gold', 'Champion', 'champion ', 'GRANDMASTER']) expect(isLevel(bad)).toBe(false)
  })
})

describe('which levels show in the panel', () => {
  it.each([
    ['grandmaster', true], ['champion', true], ['highSchool', true], ['other', true], ['', true],
    ['statewide', false], ['regional', false], ['event', false], ['community', false],
  ] as const)('%s: %s', (level, shows) => expect(levelShowsInPanel(level)).toBe(shows))
})

describe('the show until day', () => {
  it('is no limit when empty, and holds through the whole of its own day', () => {
    expect(showUntilHolds('', '2099-01-01')).toBe(true)
    expect(showUntilHolds('2027-03-10', '2027-03-09')).toBe(true)
    expect(showUntilHolds('2027-03-10', '2027-03-10')).toBe(true)
    expect(showUntilHolds('2027-03-10', '2027-03-11')).toBe(false)
    expect(showUntilHolds('2027-03-10', '2028-01-01')).toBe(false)
  })
})

describe('the panel rule: show until not passed, and a level that shows', () => {
  it.each([
    ['champion, no end', 'champion', '', '2030-01-01', true],
    ['champion, last day today', 'champion', '2027-03-10', '2027-03-10', true],
    ['champion, last day yesterday', 'champion', '2027-03-09', '2027-03-10', false],
    ['statewide, no end', 'statewide', '', '2027-03-10', false],
    ['statewide, last day to come', 'statewide', '2099-01-01', '2027-03-10', false],
    ['high school package, last day to come', 'highSchool', '2027-03-11', '2027-03-10', true],
    ['grandmaster, last day passed', 'grandmaster', '2020-01-01', '2027-03-10', false],
    ['other, no end (an entry as it was)', 'other', '', '2027-03-10', true],
    ['not set, no end (an entry as it was)', '', '', '2027-03-10', true],
    ['not set, last day passed', '', '2027-03-09', '2027-03-10', false],
    ['community, last day passed', 'community', '2020-01-01', '2027-03-10', false],
  ] as const)('%s: %s', (_what, level, showUntil, today, shows) => expect(showsInPanel({ level, showUntil }, today)).toBe(shows))
})

describe('checking a sponsor\'s level, show until day and the package address', () => {
  it('an entry saved before levels existed is still valid, with no level and no end', () => {
    expect(cleanSponsor(ONE, 1).value).toMatchObject({ level: '', showUntil: '' })
    expect(parseSponsorSettings(JSON.stringify({ eventSeconds: 10, sponsorSeconds: 6, sponsors: [ONE] }))?.sponsors[0]).toMatchObject({ level: '', showUntil: '' })
    expect(parseSponsorSettings(JSON.stringify({ eventSeconds: 10, sponsorSeconds: 6, sponsors: [ONE] }))?.packageUrl).toBe('')
  })
  it('takes each level and an empty one, and refuses any other word in plain words', () => {
    for (const level of [...SPONSOR_LEVEL_IDS, '']) expect(cleanSponsor({ ...ONE, level }, 1).value?.level).toBe(level)
    for (const level of ['gold', 'Champion', 'champions', 7, true]) {
      const got = cleanSponsor({ ...ONE, level }, 2)
      expect(got.value).toBeNull()
      expect(got.error).toBe('Sponsor 2: choose one of the levels in the list.')
    }
  })
  it('takes a real show until day or none, and refuses anything else', () => {
    expect(cleanSponsor({ ...ONE, showUntil: '2027-03-10' }, 1).value?.showUntil).toBe('2027-03-10')
    expect(cleanSponsor({ ...ONE, showUntil: '' }, 1).value?.showUntil).toBe('')
    for (const bad of ['2027-02-30', 'soon', '03/10/2027', '2027-13-01']) expect(cleanSponsor({ ...ONE, showUntil: bad }, 1).error).toBe('Sponsor 1: the show until day must be a real day.')
    expect(cleanSponsor({ ...ONE, showUntil: 5 }, 1).value).toBeNull()
  })
  it('keeps the package address only as an https address, or empty', () => {
    expect(cleanSponsorSettings({}).value?.packageUrl).toBe('')
    expect(cleanSponsorSettings({ packageUrl: '  https://example.org/package.pdf ' }).value?.packageUrl).toBe('https://example.org/package.pdf')
    expect(cleanSponsorSettings({ packageUrl: '' }).value?.packageUrl).toBe('')
    for (const bad of ['http://example.org/p.pdf', 'javascript:alert(1)', 'example.org/p.pdf', 'https://example.org/a b.pdf', 'https://u:p@example.org/p.pdf']) {
      expect(cleanSponsorSettings({ packageUrl: bad }).error, bad).toMatch(/^The package address /)
    }
    expect(cleanSponsorSettings({ packageUrl: 5 }).error).toBe('The package address must be text.')
    expect(cleanSponsorSettings({ packageUrl: `https://example.org/${'a'.repeat(300)}` }).error).toBe('The package address must be 300 characters or fewer.')
  })
})

describe('the public answer holds to the panel rule', () => {
  const settings = (sponsors: unknown[]) => cleanSponsorSettings({ sponsors }).value
  const names = (now: string, sponsors: unknown[]) => publicSponsors(settings(sponsors), at(now))?.items.map((i) => i.name) ?? null

  it('leaves out the levels that get no website logo, though they stay saved', () => {
    // Six entries fit in one setting, so the eight levels are tried in two.
    const make = (ids: readonly string[]) => ids.map((level, i) => ({ ...ONE, name: level, level, order: i }))
    const first = make(SPONSOR_LEVEL_IDS.slice(0, 4))
    const second = make(SPONSOR_LEVEL_IDS.slice(4))
    expect(settings(first)?.sponsors).toHaveLength(4)
    expect(names('2027-03-10T18:00:00Z', first)).toEqual(['grandmaster', 'champion', 'highSchool'])
    expect(names('2027-03-10T18:00:00Z', second)).toEqual(['other'])
  })
  it('an entry with no level still shows, as it did', () => {
    expect(names('2027-03-10T18:00:00Z', [ONE])).toEqual(['Sample Sponsor'])
  })
  it('shows a sponsor through its whole last day in Central time, and not the day after', () => {
    const sponsors = [{ ...ONE, level: 'champion', showUntil: '2027-07-10' }]
    // In July Louisiana is on daylight time, UTC minus 5: 04:00 UTC on July 11 is still the evening of July 10.
    expect(names('2027-07-11T04:00:00Z', sponsors)).toEqual(['Sample Sponsor'])
    expect(names('2027-07-10T18:00:00Z', sponsors)).toEqual(['Sample Sponsor'])
    // 05:00 UTC on July 11 is the first minute of July 11 in Louisiana.
    expect(names('2027-07-11T05:00:00Z', sponsors)).toBeNull()
    // In winter it is UTC minus 6, so the last day ends an hour later by the UTC clock.
    const winter = [{ ...ONE, level: 'champion', showUntil: '2027-01-10' }]
    expect(names('2027-01-11T05:59:00Z', winter)).toEqual(['Sample Sponsor'])
    expect(names('2027-01-11T06:00:00Z', winter)).toBeNull()
  })
  it('is null when every sponsor is left out', () => {
    expect(names('2027-03-10T18:00:00Z', [{ ...ONE, level: 'community' }, { ...ONE, level: 'champion', showUntil: '2020-01-01' }])).toBeNull()
  })
  it('both dates together: the active days and the show until day must both hold', () => {
    const sponsors = [{ ...ONE, level: 'grandmaster', activeFrom: '2027-03-01', activeUntil: '2027-03-31', showUntil: '2027-03-15' }]
    expect(names('2027-02-28T18:00:00Z', sponsors)).toBeNull()
    expect(names('2027-03-15T18:00:00Z', sponsors)).toEqual(['Sample Sponsor'])
    expect(names('2027-03-16T18:00:00Z', sponsors)).toBeNull()
  })
})
