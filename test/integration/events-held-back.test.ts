// test/integration/events-held-back.test.ts
// An event with no real name ("", "Untitled ...", "TBD") is held back from every public answer (the events list and
// its calendar feed, the home page's feed and the site search) and still comes to the people who manage events; a
// place part that is only "TBD" is left out of what a visitor reads. Every name is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { onRequestGet as eventsGet } from '../../functions/api/events'
import { onRequestGet as feedGet } from '../../functions/api/clearinghouse'
import { onRequestGet as listGet } from '../../functions/api/tournaments'
import { seedMember, seedTournament } from './factories'
import { invoke, resetHarness } from './harness'

beforeEach(async () => {
  await resetHarness()
  await env.DB.batch([env.DB.prepare('DELETE FROM clearinghouse'), env.DB.prepare('DELETE FROM tournaments')])
})

async function seedPartner(id: string, name: string, over: { city?: string | null; venue?: string | null } = {}): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO clearinghouse (id, slug, name, start_date, organizer, city, state, venue, rating_system, link, is_lca)
     VALUES (?, ?, ?, '2099-03-10', 'Gulf Chess Club', ?, 'LA', ?, 'US Chess', 'chess.example.org/entry', 0)`,
  ).bind(id, id, name, over.city === undefined ? 'Kenner' : over.city, over.venue === undefined ? 'Hall B' : over.venue).run()
}

async function seedNamed(name: string, location = 'Kenner, LA'): Promise<string> {
  const id = await seedTournament({ name, date: '2099-03-06' })
  await env.DB.prepare('UPDATE tournaments SET location = ? WHERE id = ?').bind(location, id).run()
  return id
}

const eventIds = async () => ((await invoke(eventsGet, { path: '/api/events' })).json<{ events: Array<{ id: string }> }>()).then((b) => b.events.map((e) => e.id))
const feedNames = async () => ((await invoke(feedGet, { path: '/api/clearinghouse' })).json<{ tournaments: Array<{ name: string }> }>()).then((b) => b.tournaments.map((e) => e.name))

describe('names held back from the public answers', () => {
  it('leaves an untitled, TBD or empty name out of the events list, and keeps the real ones', async () => {
    const real = await seedNamed('Bayou Open')
    await seedNamed('Untitled Pelicans Chess Tournament')
    await seedNamed('TBD')
    await seedNamed('   ')
    await seedPartner('tbd-partner', 'Spring Classic TBD')
    await seedPartner('real-partner', 'Houma Open')
    expect((await eventIds()).sort()).toEqual([real, 'real-partner'].sort())
  })

  it('does the same in the home page feed', async () => {
    await seedNamed('Bayou Open')
    await seedNamed('Untitled Pelicans Chess Tournament')
    await seedPartner('tbd-partner', 'TBD Open')
    await seedPartner('real-partner', 'Houma Open')
    expect((await feedNames()).sort()).toEqual(['Bayou Open', 'Houma Open'])
  })

  it('still lists the unnamed event to an admin, and not to a visitor', async () => {
    const admin = await seedMember({ role: 'lca_admin' })
    await seedNamed('Untitled Pelicans Chess Tournament')
    const result = await invoke(listGet, { path: '/api/tournaments', as: admin })
    const body = await result.json<{ tournaments: Array<{ name: string }> }>()
    expect(body.tournaments.map((t) => t.name)).toEqual(['Untitled Pelicans Chess Tournament'])
    const publicBody = await (await invoke(listGet, { path: '/api/tournaments' })).json<{ tournaments: Array<{ name: string }> }>()
    expect(publicBody.tournaments).toEqual([])
  })
})

describe('a place with an unknown part', () => {
  it('shows "venue, city" by leaving out the part that is TBD', async () => {
    await seedPartner('p1', 'Houma Open', { venue: 'TBD', city: 'Houma' })
    await seedPartner('p2', 'Gretna Open', { venue: 'Hall B', city: 'TBD' })
    await seedNamed('Bayou Open', 'TBD, LA')
    const events = (await (await invoke(eventsGet, { path: '/api/events' })).json<{ events: Array<{ id: string; venue: string | null; city: string | null }> }>()).events
    const by = (id: string) => events.find((e) => e.id === id)!
    expect([by('p1').venue, by('p1').city]).toEqual([null, 'Houma'])
    expect([by('p2').venue, by('p2').city]).toEqual(['Hall B', null])
    expect(events.find((e) => e.id !== 'p1' && e.id !== 'p2')!.city).toBeNull()
    const feed = (await (await invoke(feedGet, { path: '/api/clearinghouse' })).json<{ tournaments: Array<{ name: string; city: string | null; venue: string | null }> }>()).tournaments
    expect(feed.find((t) => t.name === 'Bayou Open')!.city).toBe('LA')
    expect(feed.find((t) => t.name === 'Houma Open')!.venue).toBeNull()
  })
})
