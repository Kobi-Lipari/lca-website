// test/integration/announcement-window.test.ts
//
// A banner's start and end are typed by an admin as Louisiana wall-clock time
// and stored that way, with no zone ("2026-10-15 14:00:00"). The public
// endpoint (functions/api/announcement.ts) has to read them the same way. It
// used to compare them with the database's UTC clock, so a banner set to end
// at 6:00 PM came down at 1:00 PM (noon in winter), and one set to start at
// 6:00 PM was already up.
//
// Every read runs on a fixed clock (Date only): first an ordinary afternoon,
// then either side of both clock changes in 2026: Sun, Mar 8 at 2:00 AM, when
// Louisiana moves from UTC-6 to UTC-5, and Sun, Nov 1 at 2:00 AM, when it
// moves back. Banners are saved on the real clock and only the public read
// runs on the fixed one. The last cases cover what the admin endpoints accept
// as a start and an end. The table is emptied before each case, as the
// database lasts the whole file. Every banner is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { invoke, resetHarness } from './harness'
import { seedAdmin } from './factories'

import { onRequestGet as publicGet } from '../../functions/api/announcement'
import {
  BANNER_END_REFUSAL,
  BANNER_ORDER_REFUSAL,
  BANNER_START_REFUSAL,
  onRequestPost as adminPost,
} from '../../functions/api/admin/announcement'
import { onRequestPatch as adminPatch } from '../../functions/api/admin/announcement/[id]'

beforeEach(async () => {
  resetHarness()
  await env.DB.prepare('DELETE FROM site_announcements').run()
})
afterEach(() => {
  vi.useRealTimers()
})

const HOUR = 60 * 60_000

/**
 * Louisiana wall-clock time at an instant, as the admin form sends it. Built
 * here from Intl directly rather than from the code under test.
 */
function louisianaTime(ms: number): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago', hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(new Date(ms))
  const get = (type: string) => parts.find((p) => p.type === type)?.value
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}:00`
}

async function banner(admin: string, message: string, window: { startsAt?: string; endsAt?: string }) {
  const res = await invoke(adminPost, { method: 'POST', as: admin, body: { message, ...window } })
  expect(res.status).toBe(201)
}

async function onScreen(): Promise<string[]> {
  const res = await invoke(publicGet)
  expect(res.status).toBe(200)
  const { announcements } = await res.json<{ announcements: Array<{ message: string }> }>()
  return announcements.map((a) => a.message)
}

/** Four banners around `nowMs`: starting and ending one hour either side of it, Louisiana time. */
async function fourBanners(admin: string, nowMs: number) {
  await banner(admin, 'Starts in an hour', { startsAt: louisianaTime(nowMs + HOUR) })
  await banner(admin, 'Started an hour ago', { startsAt: louisianaTime(nowMs - HOUR) })
  await banner(admin, 'Ends in an hour', { endsAt: louisianaTime(nowMs + HOUR) })
  await banner(admin, 'Ended an hour ago', { endsAt: louisianaTime(nowMs - HOUR) })
}

function expectOnlyTheCurrentOnes(shown: string[]) {
  expect(shown).not.toContain('Starts in an hour')
  expect(shown).toContain('Started an hour ago')
  expect(shown).toContain('Ends in an hour')
  expect(shown).not.toContain('Ended an hour ago')
}

describe('a banner with a start or an end, on an ordinary afternoon', () => {
  // 1:00 PM CDT on Thu, Oct 15, 2026 (6:00 PM UTC), well away from either clock change.
  const AFTERNOON = Date.UTC(2026, 9, 15, 18, 0)

  async function readAt(nowMs: number): Promise<string[]> {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(nowMs)
    return onScreen()
  }

  it('does not go up before its start time in Louisiana', async () => {
    const admin = await seedAdmin()
    await banner(admin, 'Starts in an hour', { startsAt: louisianaTime(AFTERNOON + HOUR) })
    await banner(admin, 'Started an hour ago', { startsAt: louisianaTime(AFTERNOON - HOUR), endsAt: louisianaTime(AFTERNOON + HOUR) })

    const shown = await readAt(AFTERNOON)
    expect(shown).not.toContain('Starts in an hour')
    expect(shown).toContain('Started an hour ago')
  })

  it('stays up until its end time in Louisiana', async () => {
    const admin = await seedAdmin()
    await banner(admin, 'Ends in an hour', { endsAt: louisianaTime(AFTERNOON + HOUR) })
    await banner(admin, 'Ended an hour ago', { endsAt: louisianaTime(AFTERNOON - HOUR) })

    const shown = await readAt(AFTERNOON)
    expect(shown).toContain('Ends in an hour')
    expect(shown).not.toContain('Ended an hour ago')
  })

  it('reads a time typed with a T the same as one typed with a space', async () => {
    const admin = await seedAdmin()
    const later = louisianaTime(AFTERNOON + HOUR).replace(' ', 'T').slice(0, 16)
    const earlier = louisianaTime(AFTERNOON - HOUR).replace(' ', 'T').slice(0, 16)
    await banner(admin, 'Starts in an hour, with a T', { startsAt: later })
    await banner(admin, 'Ends in an hour, with a T', { startsAt: earlier, endsAt: later })

    const shown = await readAt(AFTERNOON)
    expect(shown).not.toContain('Starts in an hour, with a T')
    expect(shown).toContain('Ends in an hour, with a T')
  })
})

describe('either side of a clock change', () => {
  const clocks: Array<[string, number, string]> = [
    // 1:30 AM CST on Sun, Mar 8, 2026; an hour on is 3:30 AM CDT.
    ['before the spring change (1:30 AM Sun, Mar 8, 2026)', Date.UTC(2026, 2, 8, 7, 30), '2026-03-08 01:30'],
    // 3:30 AM CDT; an hour back is 1:30 AM CST.
    ['after the spring change (3:30 AM Sun, Mar 8, 2026)', Date.UTC(2026, 2, 8, 8, 30), '2026-03-08 03:30'],
    // 12:30 AM CDT on Sun, Nov 1, 2026; an hour on is 1:30 AM CDT, an hour back is 11:30 PM on Sat, Oct 31.
    ['before the fall change (12:30 AM Sun, Nov 1, 2026)', Date.UTC(2026, 10, 1, 5, 30), '2026-11-01 00:30'],
    // 2:30 AM CST; an hour back is 1:30 AM CST, an hour on is 3:30 AM CST.
    ['after the fall change (2:30 AM Sun, Nov 1, 2026)', Date.UTC(2026, 10, 1, 8, 30), '2026-11-01 02:30'],
  ]

  it.each(clocks)('shows only the banners that are current %s', async (_when, nowMs, wallClock) => {
    // The clock is the Louisiana time the case says it is.
    expect(louisianaTime(nowMs)).toBe(`${wallClock}:00`)
    const admin = await seedAdmin()
    await fourBanners(admin, nowMs)

    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(nowMs)
    expectOnlyTheCurrentOnes(await onScreen())
  })

  it('takes a banner down at its end time on the night the clocks go back', async () => {
    const admin = await seedAdmin()
    // Ends at 3:00 AM CST on Sun, Nov 1, 2026, which is 9:00 AM UTC.
    await banner(admin, 'Ends at 3:00 AM', { endsAt: '2026-11-01 03:00:00' })

    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.UTC(2026, 10, 1, 8, 59))
    expect(await onScreen()).toContain('Ends at 3:00 AM')
    vi.setSystemTime(Date.UTC(2026, 10, 1, 9, 1))
    expect(await onScreen()).not.toContain('Ends at 3:00 AM')
  })

  it('takes a banner ending at 1:30 AM on Sun, Nov 1, 2026 down once, at the first 1:30 AM (Central daylight time), and keeps it down through the repeated hour', async () => {
    const admin = await seedAdmin()
    // 1:30 AM happens twice that night. It is read as the first one, 1:30 AM
    // CDT, which is 6:30 AM UTC; the second, 1:30 AM CST, is 7:30 AM UTC.
    await banner(admin, 'Ends at 1:30 AM', { endsAt: '2026-11-01 01:30:00' })

    vi.useFakeTimers({ toFake: ['Date'] })
    // 1:25 AM CDT: five minutes before the end.
    vi.setSystemTime(Date.UTC(2026, 10, 1, 6, 25))
    expect(await onScreen()).toContain('Ends at 1:30 AM')
    // 1:35 AM CDT: five minutes after.
    vi.setSystemTime(Date.UTC(2026, 10, 1, 6, 35))
    expect(await onScreen()).not.toContain('Ends at 1:30 AM')
    // 1:25 AM and 1:35 AM again, now CST: the clock reads those times a
    // second time, and the banner stays down.
    vi.setSystemTime(Date.UTC(2026, 10, 1, 7, 25))
    expect(await onScreen()).not.toContain('Ends at 1:30 AM')
    vi.setSystemTime(Date.UTC(2026, 10, 1, 7, 35))
    expect(await onScreen()).not.toContain('Ends at 1:30 AM')
  })

  it('puts a banner up at its start time on the morning the clocks go forward', async () => {
    const admin = await seedAdmin()
    // Starts at 3:00 AM CDT on Sun, Mar 8, 2026, which is 8:00 AM UTC, the moment of the change.
    await banner(admin, 'Starts at 3:00 AM', { startsAt: '2026-03-08 03:00:00' })

    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.UTC(2026, 2, 8, 7, 59))
    expect(await onScreen()).not.toContain('Starts at 3:00 AM')
    vi.setSystemTime(Date.UTC(2026, 2, 8, 8, 0))
    expect(await onScreen()).toContain('Starts at 3:00 AM')
  })
})

describe('what the admin endpoints take as a start and an end', () => {
  type Saved = { announcement: { id: string; starts_at: string | null; ends_at: string | null } }

  async function create(admin: string, window: Record<string, unknown>) {
    return invoke(adminPost, { method: 'POST', as: admin, body: { message: 'Made-up meeting', ...window } })
  }

  async function storedRow(id: string) {
    return env.DB.prepare('SELECT starts_at, ends_at FROM site_announcements WHERE id = ?')
      .bind(id).first<{ starts_at: string | null; ends_at: string | null }>()
  }

  it('takes what the banners panel sends, and stores it as sent', async () => {
    const admin = await seedAdmin()
    const res = await create(admin, { startsAt: '2026-10-15 09:00:00', endsAt: '2026-10-15 17:00:00' })
    expect(res.status).toBe(201)
    const { announcement } = await res.json<Saved>()
    expect(await storedRow(announcement.id)).toEqual({ starts_at: '2026-10-15 09:00:00', ends_at: '2026-10-15 17:00:00' })
  })

  it('refuses a start or an end that is not a date and a time, on create and on edit', async () => {
    const admin = await seedAdmin()
    const refusals: Array<[Record<string, unknown>, string]> = [
      [{ startsAt: 'tomorrow' }, BANNER_START_REFUSAL],
      [{ startsAt: '2026-10-15' }, BANNER_START_REFUSAL],
      [{ startsAt: '2026-10-15T25:00' }, BANNER_START_REFUSAL],
      [{ startsAt: '2026-10-15 09:00:00Z' }, BANNER_START_REFUSAL],
      [{ endsAt: '2026-02-30 10:00' }, BANNER_END_REFUSAL],
      [{ endsAt: 1760547600000 }, BANNER_END_REFUSAL],
    ]
    for (const [window, words] of refusals) {
      const res = await create(admin, window)
      expect(res.status, JSON.stringify(window)).toBe(400)
      expect((await res.json<{ error: string }>()).error).toBe(words)
    }
    expect(BANNER_START_REFUSAL).toBe('Enter the start as a date and time.')
    expect(BANNER_END_REFUSAL).toBe('Enter the end as a date and time.')

    const made = await create(admin, {})
    const { announcement } = await made.json<Saved>()
    const edit = await invoke(adminPatch, { method: 'PATCH', as: admin, params: { id: announcement.id }, body: { endsAt: 'next week' } })
    expect(edit.status).toBe(400)
    expect((await edit.json<{ error: string }>()).error).toBe(BANNER_END_REFUSAL)
    expect(await storedRow(announcement.id)).toEqual({ starts_at: null, ends_at: null })
  })

  it('takes a "T" start and a space end on the same day in the right order, and stores both with a space and seconds', async () => {
    const admin = await seedAdmin()
    const res = await create(admin, { startsAt: '2026-10-15T09:00', endsAt: '2026-10-15 17:00' })
    expect(res.status).toBe(201)
    const { announcement } = await res.json<Saved>()
    expect(await storedRow(announcement.id)).toEqual({ starts_at: '2026-10-15 09:00:00', ends_at: '2026-10-15 17:00:00' })

    const edit = await invoke(adminPatch, { method: 'PATCH', as: admin, params: { id: announcement.id }, body: { startsAt: '2026-10-15T10:30' } })
    expect(edit.status).toBe(200)
    expect(await storedRow(announcement.id)).toEqual({ starts_at: '2026-10-15 10:30:00', ends_at: '2026-10-15 17:00:00' })
  })

  it('refuses a start after the end, on create and on edit', async () => {
    const admin = await seedAdmin()
    const res = await create(admin, { startsAt: '2026-10-15 17:00', endsAt: '2026-10-15T09:00' })
    expect(res.status).toBe(400)
    expect((await res.json<{ error: string }>()).error).toBe(BANNER_ORDER_REFUSAL)

    const made = await create(admin, { endsAt: '2026-10-15 12:00:00' })
    const { announcement } = await made.json<Saved>()
    const edit = await invoke(adminPatch, { method: 'PATCH', as: admin, params: { id: announcement.id }, body: { startsAt: '2026-10-15T13:00' } })
    expect(edit.status).toBe(400)
    expect((await edit.json<{ error: string }>()).error).toBe(BANNER_ORDER_REFUSAL)
    expect(await storedRow(announcement.id)).toEqual({ starts_at: null, ends_at: '2026-10-15 12:00:00' })
  })
})

describe('who may read the banners', () => {
  it('anyone, signed in or not, gets the same list, and only the public fields', async () => {
    const admin = await seedAdmin()
    await banner(admin, 'Open to all', {})

    const anonymous = await invoke(publicGet)
    const signedIn = await invoke(publicGet, { as: admin })
    const a = await anonymous.json<{ announcements: Array<Record<string, unknown>> }>()
    const b = await signedIn.json<{ announcements: Array<Record<string, unknown>> }>()
    expect(a).toEqual(b)
    const mine = a.announcements.find((x) => x.message === 'Open to all')
    expect(mine && Object.keys(mine).sort()).toEqual(['id', 'linkLabel', 'linkUrl', 'message', 'size', 'tone'])
  })
})
