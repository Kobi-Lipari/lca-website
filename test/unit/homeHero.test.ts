// WS03: which hero the homepage draws, rung by rung, at every window edge
// (functions/utils/events/homeHero.ts). Every name is made up.
import { describe, expect, it } from 'vitest'
import {
  ANNOUNCED_DAYS, LAST_CALL_DAYS, LAST_CALL_EARLY_DAYS, NEARBY_DAYS, NEXT_LCA_DAYS, REGISTER_DAYS, REGISTER_EARLY_DAYS,
  SYNC_STALE_DAYS, UPCOMING_COUNT, heroShowsHallPhoto, partnersFresh, selectHeroMode, type HomeEvents, type LcaRow, type PartnerRow,
} from '../../functions/utils/events/homeHero'

/** Saturday, Oct 10, 2026, noon in Louisiana (CDT, UTC-5). */
const NOW = Date.parse('2026-10-10T17:00:00Z')
const DAY = 86_400_000

/** A calendar day `n` days from NOW's Central day, as YYYY-MM-DD. */
function day(n: number): string {
  return new Date(Date.UTC(2026, 9, 10) + n * DAY).toISOString().slice(0, 10)
}

function lca(id: string, startIn: number, o: Partial<LcaRow> = {}): LcaRow {
  return {
    source: 'lca', id, name: `Sample ${id}`, location: 'Kenner, LA', date: day(startIn), end_date: null, status: 'upcoming', organizer: null,
    time_control: 'G/60', rounds: 4, registration_status: 'open', registration_opens_at: null, registration_closes_at: null,
    registration_url: null, early_deadline: null, max_players: null, registered: 0, sections: ['Open'], priceFrom: 25, ...o,
  }
}

function partner(id: string, startIn: number, o: Partial<PartnerRow> = {}): PartnerRow {
  return { source: 'partner', id, name: `Partner ${id}`, date: day(startIn), end_date: null, city: 'Baton Rouge', state: 'LA', organizer: 'Sample Club', link: `https://example.test/${id}`, ...o }
}

const FRESH = '2026-10-09 12:00:00'
const events = (lcaRows: LcaRow[] = [], partners: PartnerRow[] = [], syncedAt: string | null = FRESH): HomeEvents => ({ lca: lcaRows, partners, partnersSyncedAt: syncedAt })
const pick = (e: HomeEvents, now = NOW) => selectHeroMode(now, e).hero

describe('the constants', () => {
  it('are the brief\'s windows', () => {
    expect([LAST_CALL_DAYS, LAST_CALL_EARLY_DAYS, REGISTER_DAYS, REGISTER_EARLY_DAYS, ANNOUNCED_DAYS, NEARBY_DAYS, NEXT_LCA_DAYS, SYNC_STALE_DAYS])
      .toEqual([14, 7, 30, 14, 60, 14, 180, 3])
  })
})

describe('event day', () => {
  it('takes an LCA event played today, and a multi-day one in its middle and on its last day', () => {
    expect(pick(events([lca('a', 0)])).mode).toBe('eventDay')
    expect(pick(events([lca('a', -1, { end_date: day(1) })])).mode).toBe('eventDay')
    expect(pick(events([lca('a', -1, { end_date: day(0) })])).mode).toBe('eventDay')
  })

  it('is over the day after the last day (end_date NULL means the start day)', () => {
    expect(pick(events([lca('a', -1)])).mode).toBe('clubs')
    expect(pick(events([lca('a', -2, { end_date: day(-1) })])).mode).toBe('clubs')
  })

  it('beats every registration rung, and a partner event today never takes it', () => {
    expect(pick(events([lca('soon', 3), lca('today', 0)])).mode).toBe('eventDay')
    expect(pick(events([], [partner('p', 0)])).mode).toBe('nearby')
  })

  it('ignores a completed event', () => {
    expect(pick(events([lca('a', 0, { status: 'completed' })])).mode).toBe('clubs')
  })
})

describe('last call and register, at their edges', () => {
  it('last call from tomorrow to 14 days out, register from 15 to 30, announced beyond for an event not taking entries', () => {
    expect(pick(events([lca('a', 1)])).mode).toBe('lastCall')
    expect(pick(events([lca('a', 14)])).mode).toBe('lastCall')
    expect(pick(events([lca('a', 15)])).mode).toBe('register')
    expect(pick(events([lca('a', 30)])).mode).toBe('register')
    expect(pick(events([lca('a', 31)])).mode).toBe('quiet')
  })

  it('takes early entry ending within 7 days as last call, and within 14 days as register, whatever the start', () => {
    const early = (n: number) => lca('a', 45, { early_deadline: `${day(n)}T23:59` })
    expect(pick(events([early(7)])).mode).toBe('lastCall')
    expect(pick(events([early(8)])).mode).toBe('register')
    expect(pick(events([early(14)])).mode).toBe('register')
    expect(pick(events([early(15)])).mode).toBe('quiet')
    expect(pick(events([early(-1)])).mode).toBe('quiet')
  })

  it('a closed-online event inside 30 days takes the register rungs with its details primary; an announced one does not', () => {
    const closed = pick(events([lca('a', 20, { registration_status: 'closed' })]))
    expect(closed).toMatchObject({ mode: 'register', registration: 'closedOnline' })
    const url = pick(events([lca('a', 5, { registration_url: 'https://example.test/enter' })]))
    expect(url).toMatchObject({ mode: 'lastCall', registration: 'closedOnline' })
    const draft = pick(events([lca('a', 20, { registration_status: 'draft' })]))
    expect(draft.mode).toBe('announced')
  })

  it('shows the waitlist when full and Register when open', () => {
    expect(pick(events([lca('a', 20, { max_players: 10, registered: 10 })]))).toMatchObject({ registration: 'full', maxPlayers: 10, registered: 10 })
    expect(pick(events([lca('a', 20, { max_players: 10, registered: 9 })]))).toMatchObject({ registration: 'open' })
  })

  it('a closed event does not take early entry, and the earliest event wins a tie (then the lower id)', () => {
    expect(pick(events([lca('a', 45, { registration_status: 'closed', early_deadline: day(3) })])).mode).toBe('quiet')
    const tie = pick(events([lca('b', 9), lca('a', 9)]))
    expect(tie).toMatchObject({ mode: 'lastCall', event: { id: 'a' } })
    expect(pick(events([lca('later', 12), lca('sooner', 10)]))).toMatchObject({ event: { id: 'sooner' } })
  })

  it('carries the lowest price, the early deadline with its weekday and how soon it starts', () => {
    const hero = pick(events([lca('a', 20, { priceFrom: 15, early_deadline: `${day(5)}T23:59` })]))
    expect(hero).toMatchObject({ priceFrom: 15, earlyDeadline: 'Thu, Oct 15', startsIn: 'Starts in 20 days' })
    expect(pick(events([lca('a', 1)]))).toMatchObject({ startsIn: 'Starts tomorrow' })
  })

  it('lastCall wins over an earlier-starting register-only event', () => {
    const hero = pick(events([lca('far', 25), lca('near', 13)]))
    expect(hero).toMatchObject({ mode: 'lastCall', event: { id: 'near' } })
  })
})

describe('announced', () => {
  it('takes an event with no entries yet within 60 days, not 61', () => {
    expect(pick(events([lca('a', 60, { registration_status: 'draft' })])).mode).toBe('announced')
    expect(pick(events([lca('a', 61, { registration_status: 'draft' })])).mode).toBe('quiet')
  })

  it('treats an open switch with a future opening time as announced, and says when it opens', () => {
    const hero = pick(events([lca('a', 40, { registration_opens_at: `${day(10)}T09:00` })]))
    expect(hero).toMatchObject({ mode: 'announced', registrationOpensAt: 'Tue, Oct 20' })
  })
})

describe('nearby, quiet and clubs', () => {
  it('shows Louisiana partner events within 14 days, "This weekend" when one falls on it', () => {
    expect(pick(events([], [partner('p', 0, { end_date: day(1) })]))).toMatchObject({ mode: 'nearby', heading: 'This weekend in Louisiana' })
    expect(pick(events([], [partner('p', 10)]))).toMatchObject({ mode: 'nearby', heading: 'Coming up in Louisiana' })
    expect(pick(events([], [partner('p', 14)])).mode).toBe('nearby')
    expect(pick(events([], [partner('p', 15)])).mode).toBe('quiet')
  })

  it('never lets an out-of-state event take the hero, or a partner event a registration rung', () => {
    expect(pick(events([], [partner('p', 3, { state: 'TX' })])).mode).toBe('clubs')
    const hero = pick(events([], [partner('p', 3)]))
    expect(hero.mode).toBe('nearby')
    expect(JSON.stringify(hero)).not.toMatch(/register|registered|maxPlayers/i)
  })

  it('goes to clubs when nothing is listed, and to quiet when events exist but none is close', () => {
    expect(pick(events())).toMatchObject({ mode: 'clubs' })
    expect(pick(events([lca('a', 100)]))).toMatchObject({ mode: 'quiet' })
    const quiet = pick(events([lca('a', 100)])) as { regions: unknown[] }
    expect(quiet.regions).toHaveLength(5)
  })

  it('ends the quiet and clubs heroes with the Next LCA line: open, opens on a day, or details', () => {
    expect(pick(events([lca('a', 100)]))).toMatchObject({ nextLca: { status: 'open', event: { id: 'a' } } })
    expect(pick(events([lca('a', 100, { registration_status: 'draft', registration_opens_at: `${day(80)}T09:00` })])))
      .toMatchObject({ nextLca: { status: 'opensAt', opensAt: 'Tue, Dec 29' } })
    expect(pick(events([lca('a', 100, { registration_status: 'closed' })]))).toMatchObject({ nextLca: { status: 'details' } })
    expect((pick(events([lca('a', 181)])) as { nextLca?: unknown }).nextLca).toBeUndefined()
    expect((pick(events([lca('a', 180)])) as { nextLca?: unknown }).nextLca).toBeDefined()
  })

  it('puts no Next LCA line under an LCA hero', () => {
    expect((pick(events([lca('a', 5)])) as { nextLca?: unknown }).nextLca).toBeUndefined()
  })
})

describe('the partner sync', () => {
  it('drops partner rows when the newest sync is more than 3 days old, and keeps LCA rows', () => {
    expect(partnersFresh('2026-10-07 17:00:00', NOW)).toBe(true)
    expect(partnersFresh('2026-10-07 16:59:59', NOW)).toBe(false)
    expect(partnersFresh(null, NOW)).toBe(false)
    expect(pick(events([], [partner('p', 3)], '2026-10-01 00:00:00')).mode).toBe('clubs')
    expect(pick(events([lca('a', 3)], [partner('p', 3)], '2026-10-01 00:00:00')).mode).toBe('lastCall')
    expect(selectHeroMode(NOW, events([lca('a', 3)], [partner('p', 4)], null)).upcoming.map((e) => e.id)).toEqual([])
  })
})

describe('also this weekend, and the upcoming six', () => {
  it('names another Louisiana event on the hero event\'s days, a partner\'s with its organizer link', () => {
    const hero = pick(events([lca('a', 6, { end_date: day(7) })], [partner('p', 7)])) as { alsoThisWeekend?: { id: string; tag: string; external?: boolean } }
    expect(hero.alsoThisWeekend).toMatchObject({ id: 'p', tag: 'partner', external: true })
    expect((pick(events([lca('a', 6)], [partner('p', 9)])) as { alsoThisWeekend?: unknown }).alsoThisWeekend).toBeUndefined()
  })

  it('leaves the hero\'s own events out of the list, and keeps the next six in order', () => {
    const rows = Array.from({ length: 9 }, (_, i) => lca(`e${i}`, 40 + i))
    const { hero, upcoming } = selectHeroMode(NOW, events(rows))
    expect(hero).toMatchObject({ mode: 'quiet' })
    expect(upcoming).toHaveLength(UPCOMING_COUNT)
    expect(upcoming.map((e) => e.id)).toEqual(['e0', 'e1', 'e2', 'e3', 'e4', 'e5'])
    const withHero = selectHeroMode(NOW, events([lca('now', 3), ...rows]))
    expect(withHero.upcoming.map((e) => e.id)).not.toContain('now')
  })

  it('leaves out every event the nearby hero lists', () => {
    const { hero, upcoming } = selectHeroMode(NOW, events([], [partner('p1', 2), partner('p2', 3), partner('p3', 4), partner('p4', 5)]))
    expect(hero).toMatchObject({ mode: 'nearby' })
    expect((hero as { events: unknown[] }).events).toHaveLength(3)
    expect(upcoming.map((e) => e.id)).toEqual(['p4'])
  })
})

describe('dates', () => {
  it('writes every date with its weekday, and both dates for an event of more than one day', () => {
    const hero = pick(events([lca('a', 20, { end_date: day(21) })]))
    expect(hero).toMatchObject({ event: { date: day(20), endDate: day(21), dates: 'Fri, Oct 30 – Sat, Oct 31' } })
    expect(pick(events([lca('a', 20)]))).toMatchObject({ event: { dates: 'Fri, Oct 30' } })
    expect((pick(events([lca('a', 20, { end_date: day(20) })])) as { event: { endDate?: string } }).event.endDate).toBeUndefined()
  })

  it('moves the window by Central days at midnight, either side of 11:59 PM', () => {
    const lateNight = Date.parse('2026-10-11T04:59:00Z') // 11:59 PM Saturday, Oct 10 in Louisiana
    const afterMidnight = Date.parse('2026-10-11T05:01:00Z') // 12:01 AM Sunday, Oct 11
    const rows = events([lca('a', 14)]) // Saturday, Oct 24
    expect(pick(rows, lateNight)).toMatchObject({ mode: 'lastCall' })
    expect(pick(rows, afterMidnight)).toMatchObject({ mode: 'lastCall', startsIn: 'Starts in 13 days' })
    expect(pick(events([lca('a', 15)]), lateNight).mode).toBe('register')
  })

  it('counts days across the clock change in November without drifting', () => {
    const before = Date.parse('2026-10-31T17:00:00Z') // Sat, Oct 31
    const rows = events([lca('a', 0, { date: '2026-11-14' })]) // 14 days later, across Sun, Nov 1
    expect(pick(rows, before)).toMatchObject({ mode: 'lastCall', startsIn: 'Starts in 14 days' })
    expect(pick(rows, before - DAY).mode).toBe('register')
  })

  it('reads an event with an end date before its start as a one-day event', () => {
    expect(pick(events([lca('a', 0, { end_date: day(-3) })])).mode).toBe('eventDay')
  })
})

describe('rungs that wait for their data', () => {
  it('never chooses live, featured, results or week, and sends week as null', () => {
    const modes = new Set<string>()
    for (const e of [events(), events([lca('a', 0)]), events([lca('a', 5)]), events([lca('a', 100)]), events([], [partner('p', 1)])]) modes.add(pick(e).mode)
    for (const never of ['live', 'featured', 'results', 'week']) expect(modes.has(never)).toBe(false)
  })

  it('shows the hall photo only in the rungs that draw it', () => {
    expect(heroShowsHallPhoto(pick(events([lca('a', 0)])))).toBe(true)
    expect(heroShowsHallPhoto(pick(events([lca('a', 5)])))).toBe(true)
    expect(heroShowsHallPhoto(pick(events([lca('a', 40, { registration_status: 'draft' })])))).toBe(true)
    expect(heroShowsHallPhoto(pick(events([], [partner('p', 1)])))).toBe(false)
    expect(heroShowsHallPhoto(pick(events()))).toBe(false)
    expect(heroShowsHallPhoto(pick(events([lca('a', 100)])))).toBe(false)
  })
})
