// test/integration/club-permissions.test.ts
// What a club rep can and cannot do before clubs are handed their accounts:
// which drafts they can see, what they may edit on their club, officers,
// organizing-club changes, and managing events they were asked to direct.
// And, once the clubs' regions are filled (migration 0065), what a person
// admitted to a club by a regional seat alone sees of its members: the club
// without its roster or any officer's email, while an LCA admin, an
// observer and the club's own rep get today's answer, byte for byte.
import { afterEach, describe, it, expect, vi } from 'vitest'
import { env } from 'cloudflare:test'
import { expectContract, flushWaitUntil, invoke } from './harness'
import {
  seedAdmin,
  seedClub,
  seedMember,
  seedTournament,
  seedTournamentDirector,
} from './factories'

import { onRequestGet as tournamentsGet } from '../../functions/api/tournaments'
import { onRequestPatch as tournamentPatch } from '../../functions/api/admin/tournaments/[id]'
import { onRequestDelete as adminClubDelete, onRequestGet as adminClubGet, onRequestPatch as adminClubPatch } from '../../functions/api/admin/clubs/[id]'
import { onRequestPost as clubCreate } from '../../functions/api/admin/clubs'
import { onRequestGet as officersGet, onRequestOptions as officersOptions, onRequestPost as officersPost } from '../../functions/api/admin/clubs/[id]/officers'
import { onRequestDelete as officerDelete, onRequestOptions as officerOptions } from '../../functions/api/admin/clubs/[id]/officers/[officerId]'
import { onRequestGet as rosterGet, onRequestOptions as rosterOptions, ROSTER_NOT_KEPT } from '../../functions/api/admin/clubs/[id]/roster'
import { onRequestGet as newsGet } from '../../functions/api/admin/clubs/[id]/news'
import { ROSTER_KEPT_BACK } from '../../functions/utils/clubs/memberView'
import { onRequestPut as placesPut, PLACES_CLOSED } from '../../functions/api/admin/clubs/[id]/places'

// CLUB_KEEPERS_ON is false in the tree, and every case above the keepers'
// save runs with it unset; the cases of criterion 9 at the end set it through
// a getter on the mocked module, as functions/utils/clubs/pages.ts describes.
// CLUB_PAGES_ON is held unset for every case but those of WS09 step 37 at the
// end, which set it through a getter in the same way.
const flags = vi.hoisted(() => ({ keepersOn: false, pagesOn: false }))
vi.mock('../../functions/utils/clubs/pages', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/clubs/pages')>()
  return {
    ...real,
    get CLUB_KEEPERS_ON() {
      return flags.keepersOn
    },
    get CLUB_PAGES_ON() {
      return flags.pagesOn
    },
    // These cases were written with REGION_EVENTS_ON unset, so it is held unset here;
    // test/integration/region-events-answers.test.ts holds the answers with it set.
    get REGION_EVENTS_ON() {
      return false
    },
  }
})
afterEach(() => {
  flags.keepersOn = false
  flags.pagesOn = false
})

async function listIds(as?: string): Promise<string[]> {
  const res = await invoke(tournamentsGet, as ? { as } : {})
  const { tournaments } = await res.json<{ tournaments: { id: string }[] }>()
  return tournaments.map((t) => t.id)
}

describe('tournament list: who sees hidden drafts', () => {
  it('a club rep sees their own club drafts but not other clubs’', async () => {
    const own = await seedClub()
    const other = await seedClub()
    const rep = await seedMember({ role: 'club_rep', clubId: own })
    const ownDraft = await seedTournament({ clubId: own, isVisible: false })
    const otherDraft = await seedTournament({ clubId: other, isVisible: false })
    const publicEvent = await seedTournament({ clubId: other })

    const ids = await listIds(rep)
    expect(ids).toContain(ownDraft)
    expect(ids).toContain(publicEvent)
    expect(ids).not.toContain(otherDraft)
  })

  it('a director sees drafts they direct, and no other drafts', async () => {
    const td = await seedMember({ role: 'tournament_director' })
    const directed = await seedTournament({ isVisible: false })
    const unrelated = await seedTournament({ isVisible: false })
    await seedTournamentDirector(directed, td)

    const ids = await listIds(td)
    expect(ids).toContain(directed)
    expect(ids).not.toContain(unrelated)
  })

  it('a rep with no club sees only the public list', async () => {
    const rep = await seedMember({ role: 'club_rep' })
    const clubless = await seedTournament({ isVisible: false })
    expect(await listIds(rep)).not.toContain(clubless)
  })
})

describe('club edits by a club rep', () => {
  it('can edit details but not rename, change region, or set an image URL', async () => {
    const clubId = await seedClub({ name: 'Original Name' })
    const rep = await seedMember({ role: 'club_rep', clubId })

    const ok = await invoke(adminClubPatch, {
      method: 'PATCH', as: rep, params: { id: clubId },
      body: { name: 'Original Name', description: 'We meet weekly', contactEmail: 'club@example.com' },
    })
    expect(ok.status).toBe(200)

    for (const body of [
      { name: 'New Name' },
      { region: 'Bayou Region' },
      { imageUrl: 'https://elsewhere.example/logo.png' },
    ]) {
      const res = await invoke(adminClubPatch, { method: 'PATCH', as: rep, params: { id: clubId }, body })
      expect(res.status).toBe(403)
    }

    const row = await env.DB.prepare('SELECT name, description, region FROM clubs WHERE id = ?')
      .bind(clubId).first<{ name: string; description: string; region: string | null }>()
    expect(row?.name).toBe('Original Name')
    expect(row?.description).toBe('We meet weekly')
    expect(row?.region).toBeNull()
  })

  it('an admin can rename and set the region; an invalid email is refused', async () => {
    const clubId = await seedClub()
    const admin = await seedAdmin()
    const res = await invoke(adminClubPatch, {
      method: 'PATCH', as: admin, params: { id: clubId }, body: { name: 'Renamed', region: 'Bayou Region' },
    })
    expect(res.status).toBe(200)
    const bad = await invoke(adminClubPatch, {
      method: 'PATCH', as: admin, params: { id: clubId }, body: { contactEmail: 'not-an-email' },
    })
    expect(bad.status).toBe(400)
  })

  it('the manage view includes the club’s drafts', async () => {
    const clubId = await seedClub()
    const rep = await seedMember({ role: 'club_rep', clubId })
    const draft = await seedTournament({ clubId, isVisible: false })
    const res = await invoke(adminClubGet, { as: rep, params: { id: clubId } })
    expect(res.status).toBe(200)
    const { tournaments } = await res.json<{ tournaments: { id: string }[] }>()
    expect(tournaments.map((t) => t.id)).toContain(draft)
  })
})

describe('club creation', () => {
  it('is admin-only', async () => {
    const clubId = await seedClub()
    const rep = await seedMember({ role: 'club_rep', clubId })
    const denied = await invoke(clubCreate, { method: 'POST', as: rep, body: { name: 'Rogue Club', city: 'Hammond' } })
    expect(denied.status).toBe(403)

    const admin = await seedAdmin()
    const res = await invoke(clubCreate, { method: 'POST', as: admin, body: { name: 'New Club', city: 'Hammond' } })
    expect(res.status).toBe(201)
  })

  it('does not collide with an existing club id', async () => {
    const admin = await seedAdmin()
    const first = await invoke(clubCreate, { method: 'POST', as: admin, body: { name: 'Twin Club', city: 'A' } })
    const second = await invoke(clubCreate, { method: 'POST', as: admin, body: { name: 'Twin Club', city: 'B' } })
    expect(first.status).toBe(201)
    expect(second.status).toBe(201)
    const a = (await first.json<{ club: { id: string } }>()).club.id
    const b = (await second.json<{ club: { id: string } }>()).club.id
    expect(a).not.toBe(b)
  })
})

describe('club officers', () => {
  it('a rep can list roster members as officers and remove them', async () => {
    const clubId = await seedClub()
    const rep = await seedMember({ role: 'club_rep', clubId })
    const onRoster = await seedMember({ clubId })

    const add = await invoke(officersPost, {
      method: 'POST', as: rep, params: { id: clubId }, body: { memberId: onRoster, title: 'President' },
    })
    expect(add.status).toBe(201)
    const { officers } = await add.json<{ officers: { id: string; member_id: string; role: string }[] }>()
    expect(officers).toHaveLength(1)
    expect(officers[0]).toMatchObject({ member_id: onRoster, role: 'President' })

    const del = await invoke(officerDelete, {
      method: 'DELETE', as: rep, params: { id: clubId, officerId: officers[0].id },
    })
    expect(del.status).toBe(200)
    const after = await invoke(officersGet, { as: rep, params: { id: clubId } })
    expect((await after.json<{ officers: unknown[] }>()).officers).toHaveLength(0)
  })

  it('refuses someone who is not on the roster', async () => {
    const clubId = await seedClub()
    const rep = await seedMember({ role: 'club_rep', clubId })
    const stranger = await seedMember()
    const res = await invoke(officersPost, {
      method: 'POST', as: rep, params: { id: clubId }, body: { memberId: stranger, title: 'President' },
    })
    expect(res.status).toBe(400)
  })

  it('another club’s rep cannot add or remove officers', async () => {
    const clubId = await seedClub()
    const otherClub = await seedClub()
    const rep = await seedMember({ role: 'club_rep', clubId })
    const foreignRep = await seedMember({ role: 'club_rep', clubId: otherClub })
    const onRoster = await seedMember({ clubId })

    const add = await invoke(officersPost, {
      method: 'POST', as: foreignRep, params: { id: clubId }, body: { memberId: onRoster, title: 'President' },
    })
    expect(add.status).toBe(403)

    const ok = await invoke(officersPost, {
      method: 'POST', as: rep, params: { id: clubId }, body: { memberId: onRoster, title: 'Secretary' },
    })
    const officerId = (await ok.json<{ officers: { id: string }[] }>()).officers[0].id

    // Guessing the id through their own club's URL must not reach it either.
    const viaOwnClub = await invoke(officerDelete, {
      method: 'DELETE', as: foreignRep, params: { id: otherClub, officerId },
    })
    expect(viaOwnClub.status).toBe(404)
  })
})

describe('organizing club and cross-club directing', () => {
  it('only an admin can change a tournament’s organizing club', async () => {
    const clubA = await seedClub()
    const clubB = await seedClub()
    const rep = await seedMember({ role: 'club_rep', clubId: clubA })
    const tournamentId = await seedTournament({ clubId: clubA })

    const denied = await invoke(tournamentPatch, {
      method: 'PATCH', as: rep, params: { id: tournamentId }, body: { clubId: clubB },
    })
    expect(denied.status).toBe(403)

    const admin = await seedAdmin()
    const ok = await invoke(tournamentPatch, {
      method: 'PATCH', as: admin, params: { id: tournamentId }, body: { clubId: clubB },
    })
    expect(ok.status).toBe(200)
    const row = await env.DB.prepare('SELECT club_id FROM tournaments WHERE id = ?')
      .bind(tournamentId).first<{ club_id: string }>()
    expect(row?.club_id).toBe(clubB)
  })

  it('an ordinary edit leaves the organizing club alone', async () => {
    const clubId = await seedClub()
    const rep = await seedMember({ role: 'club_rep', clubId })
    const tournamentId = await seedTournament({ clubId })
    const res = await invoke(tournamentPatch, {
      method: 'PATCH', as: rep, params: { id: tournamentId }, body: { name: 'Renamed Open' },
    })
    expect(res.status).toBe(200)
    const row = await env.DB.prepare('SELECT club_id FROM tournaments WHERE id = ?')
      .bind(tournamentId).first<{ club_id: string }>()
    expect(row?.club_id).toBe(clubId)
  })

  it('a club rep asked to direct another club’s event can manage it', async () => {
    const ownClub = await seedClub()
    const hostClub = await seedClub()
    const rep = await seedMember({ role: 'club_rep', clubId: ownClub })
    const tournamentId = await seedTournament({ clubId: hostClub })

    const before = await invoke(tournamentPatch, {
      method: 'PATCH', as: rep, params: { id: tournamentId }, body: { name: 'Nope' },
    })
    expect(before.status).toBe(403)

    await seedTournamentDirector(tournamentId, rep)
    const after = await invoke(tournamentPatch, {
      method: 'PATCH', as: rep, params: { id: tournamentId }, body: { name: 'Directed Open' },
    })
    expect(after.status).toBe(200)
  })
})

// The regions fill (migration 0065) lets a regional seat holder into every
// club of the seat's regions on today's admin club page. They keep the
// listing, the news and the logo; the roster and the officers' emails stay
// with LCA admins, observers and the club's own rep.

const REGION = 'Bayou Region'

/** A regional seat covering the regions, held by the member, as the seat screens write one. */
async function regionalSeat(memberId: string, regions: string[] = [REGION]): Promise<string> {
  const id = `seat-${crypto.randomUUID().slice(0, 8)}`
  await env.DB.prepare(
    `INSERT INTO board_members (id, role, name, sort_order, slug, category, is_active)
     VALUES (?, 'Example Region Representative', '', 99, ?, 'regional_rep', 1)`,
  ).bind(id, id).run()
  for (const region of regions) {
    await env.DB.prepare('INSERT INTO seat_regions (seat_id, region) VALUES (?, ?)').bind(id, region).run()
  }
  await env.DB.prepare('INSERT INTO board_seat_assignments (seat_id, member_id) VALUES (?, ?)').bind(id, memberId).run()
  return id
}

/**
 * A made up club in the region with its own rep, an officer and two members
 * who carry every field the roster answers, and a hidden draft.
 */
async function exampleClub(region: string | null = REGION) {
  const clubId = await seedClub({ name: 'Example Chess Club', city: 'Example City' })
  await env.DB.prepare('UPDATE clubs SET region = ?, contact_email = ? WHERE id = ?')
    .bind(region, 'club@example.org', clubId).run()
  const rep = await seedMember({ role: 'club_rep', clubId, fullName: 'Club Rep One', email: 'club.rep.one@example.org' })
  const one = await seedMember({
    clubId, fullName: 'Player One', email: 'player.one@example.org', uscfId: '90000001', uscfRating: 1500, membershipStatus: 'active',
  })
  const two = await seedMember({
    clubId, fullName: 'Player Two', email: 'player.two@example.org', uscfId: '90000002', uscfRating: 1200, membershipStatus: 'expired',
  })
  const admin = await seedAdmin()
  const added = await invoke(officersPost, {
    method: 'POST', as: admin, params: { id: clubId }, body: { memberId: one, title: 'President' },
  })
  expect(added.status).toBe(201)
  const draft = await seedTournament({ clubId, isVisible: false })
  return { clubId, rep, one, two, admin, draft }
}

/** GET /api/admin/clubs/[id] as the code before migration 0065 answered it, for anyone it admitted; its club is the row's 13 columns of that time, which SELECT * read before migration 0066 added more. */
async function todaysClubAnswer(clubId: string): Promise<string> {
  const club = await env.DB.prepare(
    'SELECT id, name, city, location, description, meeting_schedule, contact_email, created_at, color, image_url, region, latitude, longitude FROM clubs WHERE id = ?',
  ).bind(clubId).first()
  const officers = await env.DB.prepare(
    `SELECT co.id, co.member_id, co.role, m.full_name, m.email
     FROM club_officers co
     JOIN members m ON co.member_id = m.id
     WHERE co.club_id = ? ORDER BY co.created_at`,
  ).bind(clubId).all()
  const roster = await env.DB.prepare(
    `SELECT m.id, m.full_name, m.email, m.uscf_id, m.uscf_rating, m.membership_status
     FROM members m WHERE m.club_id = ? AND m.role != 'guest' ORDER BY m.full_name`,
  ).bind(clubId).all()
  const tournaments = await env.DB.prepare(
    `SELECT id, name, date, end_date, status, is_visible, registration_status
     FROM tournaments WHERE club_id = ? ORDER BY date DESC`,
  ).bind(clubId).all()
  return JSON.stringify({ club, officers: officers.results, roster: roster.results, tournaments: tournaments.results })
}

/** GET /api/admin/clubs/[id]/roster as the code before migration 0065 answered it. */
async function todaysRoster(clubId: string): Promise<string> {
  const roster = await env.DB.prepare(
    `SELECT m.id, m.full_name, m.email, m.uscf_id,
            m.membership_status, m.role, m.created_at
     FROM members m
     WHERE m.club_id = ?
     ORDER BY m.full_name`,
  ).bind(clubId).all()
  return JSON.stringify({ roster: roster.results })
}

/** GET /api/admin/clubs/[id]/officers as the code before migration 0065 answered it. */
async function todaysOfficers(clubId: string): Promise<string> {
  const { results } = await env.DB.prepare(
    `SELECT co.id, co.member_id, co.role, m.full_name, m.email
     FROM club_officers co
     JOIN members m ON co.member_id = m.id
     WHERE co.club_id = ?
     ORDER BY co.created_at`,
  ).bind(clubId).all()
  return JSON.stringify({ officers: results ?? [] })
}

const text = (res: { response: Response }) => res.response.clone().text()

/** Holds that no member's email, US Chess ID, rating or membership status is in an answer. */
function holdsNoMemberData(body: string) {
  for (const piece of ['player.one@example.org', 'player.two@example.org', 'club.rep.one@example.org', '90000001', '90000002', '"uscf_rating"', '"membership_status"', '"email"']) {
    expect(body, piece).not.toContain(piece)
  }
}

describe('the roster stays back from a region\'s representative', () => {
  it('a region\'s representative gets the club without its roster or any officer\'s email', async () => {
    const { clubId, one, draft } = await exampleClub()
    const holder = await seedMember({ fullName: 'Region Holder One', email: 'region.holder.one@example.org' })
    await regionalSeat(holder)

    const res = await invoke(adminClubGet, { as: holder, aal: 'aal1', params: { id: clubId } })
    expect(res.status).toBe(200)
    const body = await res.json<{
      club: { id: string; contact_email: string; region: string }
      officers: Array<Record<string, unknown>>
      roster: unknown[]
      tournaments: Array<{ id: string }>
    }>()
    expect(Object.keys(body)).toEqual(['club', 'officers', 'roster', 'rosterKeptBack', 'tournaments'])
    expect(body.club).toMatchObject({ id: clubId, region: REGION, contact_email: 'club@example.org' })
    expect(body.roster).toEqual([])
    expect(body.officers).toHaveLength(1)
    expect(Object.keys(body.officers[0])).toEqual(['id', 'member_id', 'role', 'full_name'])
    expect(body.officers[0]).toMatchObject({ member_id: one, role: 'President', full_name: 'Player One' })
    expect(body.tournaments.map((t) => t.id), draft).toEqual([])
    holdsNoMemberData(await text(res))

    // The listing stays theirs to keep, and the news to read.
    const edit = await invoke(adminClubPatch, {
      method: 'PATCH', as: holder, aal: 'aal1', params: { id: clubId }, body: { description: 'We meet on Tuesdays' },
    })
    expect(edit.status).toBe(200)
    expect((await invoke(newsGet, { as: holder, aal: 'aal1', params: { id: clubId } })).status).toBe(200)
  })

  it('the club\'s rep and an admin get today\'s answer', async () => {
    const { clubId, rep, admin } = await exampleClub()
    await regionalSeat(await seedMember())
    // A rep who holds the region's seat too is still the club's own rep.
    await regionalSeat(rep)
    for (const who of [rep, admin]) {
      const res = await invoke(adminClubGet, { as: who, params: { id: clubId } })
      expect(res.status, who).toBe(200)
      expect(await text(res), who).toBe(await todaysClubAnswer(clubId))
      const roster = await res.json<{ roster: Array<{ email: string; uscf_id: string }> }>()
      expect(roster.roster.map((m) => m.email).sort(), who).toEqual(['club.rep.one@example.org', 'player.one@example.org', 'player.two@example.org'])
    }
  })

  it('an observer and an LCA officer get today\'s answer from the club and its roster', async () => {
    const { clubId } = await exampleClub()
    for (const role of ['lca_observer', 'lca_officer']) {
      const who = await seedMember({ role })
      const club = await invoke(adminClubGet, { as: who, aal: 'aal1', params: { id: clubId } })
      expect(club.status, role).toBe(200)
      expect(await text(club), role).toBe(await todaysClubAnswer(clubId))
      const roster = await invoke(rosterGet, { as: who, aal: 'aal1', params: { id: clubId } })
      expect(roster.status, role).toBe(200)
      expect(await text(roster), role).toBe(await todaysRoster(clubId))
    }
  })

  it('the roster endpoint answers 403 in words to a region\'s representative, and today\'s roster to an admin and the club\'s rep', async () => {
    const { clubId, rep, admin } = await exampleClub()
    const holder = await seedMember({ email: 'region.holder.two@example.org' })
    await regionalSeat(holder)

    const refused = await invoke(rosterGet, { as: holder, aal: 'aal1', params: { id: clubId } })
    expect(refused.status).toBe(403)
    expect(await text(refused)).toBe(JSON.stringify({ error: ROSTER_KEPT_BACK }))
    expect(ROSTER_KEPT_BACK).toBe('A club\'s roster is kept for LCA admins and the club\'s own rep.')

    for (const who of [rep, admin]) {
      const res = await invoke(rosterGet, { as: who, params: { id: clubId } })
      expect(res.status, who).toBe(200)
      expect(await text(res), who).toBe(await todaysRoster(clubId))
    }
  })

  it('the officers list comes without emails for a region\'s representative, and as today for the rest', async () => {
    const { clubId, rep, admin } = await exampleClub()
    const observer = await seedMember({ role: 'lca_observer' })
    const holder = await seedMember()
    await regionalSeat(holder)

    const listed = await invoke(officersGet, { as: holder, aal: 'aal1', params: { id: clubId } })
    expect(listed.status).toBe(200)
    const { officers } = await listed.json<{ officers: Array<Record<string, unknown>> }>()
    expect(officers.map((o) => Object.keys(o))).toEqual([['id', 'member_id', 'role', 'full_name']])
    holdsNoMemberData(await text(listed))

    for (const who of [rep, admin, observer]) {
      const res = await invoke(officersGet, { as: who, params: { id: clubId } })
      expect(res.status, who).toBe(200)
      expect(await text(res), who).toBe(await todaysOfficers(clubId))
    }
    const byRep = await invoke(officersPost, {
      method: 'POST', as: rep, params: { id: clubId }, body: { memberId: rep, title: 'Treasurer' },
    })
    expect(byRep.status).toBe(201)
    expect(await text(byRep)).toBe(await todaysOfficers(clubId))
  })

  it('a region\'s representative cannot add an officer, so the answer never tells who is on the roster', async () => {
    const { clubId, rep, admin, two } = await exampleClub()
    const holder = await seedMember()
    await regionalSeat(holder)
    const officerRows = async () => (await env.DB.prepare('SELECT COUNT(*) AS n FROM club_officers WHERE club_id = ?').bind(clubId).first<{ n: number }>())?.n

    // A member on the roster and an id that is not on it get the same answer, and no row is written.
    for (const memberId of [two, `${two}-x`]) {
      const res = await invoke(officersPost, {
        method: 'POST', as: holder, aal: 'aal1', params: { id: clubId }, body: { memberId, title: 'Secretary' },
      })
      expect(res.status, memberId).toBe(403)
      expect(await text(res), memberId).toBe(JSON.stringify({ error: ROSTER_KEPT_BACK }))
    }
    expect(await officerRows()).toBe(1)

    // The club's rep and an admin add officers as today, and refuse an id off the roster as today.
    for (const who of [rep, admin]) {
      const off = await invoke(officersPost, {
        method: 'POST', as: who, params: { id: clubId }, body: { memberId: `${two}-x`, title: 'Treasurer' },
      })
      expect(off.status, who).toBe(400)
      expect(await off.json(), who).toEqual({ error: 'That member is not on this club\'s roster' })
    }
    const byAdmin = await invoke(officersPost, {
      method: 'POST', as: admin, params: { id: clubId }, body: { memberId: two, title: 'Secretary' },
    })
    expect(byAdmin.status).toBe(201)
    expect(await text(byAdmin)).toBe(await todaysOfficers(clubId))
  })

  it('another club\'s rep who holds the region\'s seat is held back here, and keeps today\'s answer on their own club', async () => {
    const { clubId } = await exampleClub()
    const own = await exampleClub(null)
    await regionalSeat(own.rep)

    const here = await invoke(adminClubGet, { as: own.rep, params: { id: clubId } })
    expect(here.status).toBe(200)
    expect((await here.json<{ roster: unknown[] }>()).roster).toEqual([])
    expect((await invoke(rosterGet, { as: own.rep, params: { id: clubId } })).status).toBe(403)

    const home = await invoke(adminClubGet, { as: own.rep, params: { id: own.clubId } })
    expect(await text(home)).toBe(await todaysClubAnswer(own.clubId))
    const homeRoster = await invoke(rosterGet, { as: own.rep, params: { id: own.clubId } })
    expect(await text(homeRoster)).toBe(await todaysRoster(own.clubId))
  })

  it('role safety: signed out, a member with no seat and another region\'s representative get today\'s refusals', async () => {
    const { clubId } = await exampleClub()
    const member = await seedMember()
    const elsewhere = await seedMember()
    await regionalSeat(elsewhere, ['North Louisiana'])
    for (const handler of [adminClubGet, rosterGet, officersGet]) {
      expect((await invoke(handler, { params: { id: clubId } })).status).toBe(401)
      for (const who of [member, elsewhere]) {
        const res = await invoke(handler, { as: who, aal: 'aal1', params: { id: clubId } })
        expect(res.status, who).toBe(403)
        expect(await res.json(), who).toEqual({ error: 'Forbidden' })
      }
    }
  })

  it('an LCA admin who also holds the region\'s seat gets today\'s answer', async () => {
    const { clubId, admin } = await exampleClub()
    await regionalSeat(admin)
    expect(await text(await invoke(adminClubGet, { as: admin, params: { id: clubId } }))).toBe(await todaysClubAnswer(clubId))
    expect(await text(await invoke(rosterGet, { as: admin, params: { id: clubId } }))).toBe(await todaysRoster(clubId))
  })
})

// Criterion 9 for the keepers' save (WS09 step 6): only an LCA admin, the
// club's named rep and the representative for the club's region save a
// listing or its places, and only an LCA admin changes its region or its page
// address. With CLUB_KEEPERS_ON unset the GET answers each person the base's
// own answer.

/** The listing's columns the keepers' save writes, read to see that a refusal wrote nothing. */
async function listing(clubId: string) {
  return env.DB.prepare('SELECT * FROM clubs WHERE id = ?').bind(clubId).first()
}
async function places(clubId: string) {
  return (await env.DB.prepare('SELECT name, sort FROM club_places WHERE club_id = ? ORDER BY sort').bind(clubId).all()).results
}

/**
 * GET /api/admin/clubs/[id] as the base answers a person admitted by the
 * region alone: no roster, the officers without their email, rosterKeptBack
 * and the visible events only, by answer 2 (a) to checkpoint S's review.
 */
async function baseRegionAloneAnswer(clubId: string): Promise<string> {
  const today = JSON.parse(await todaysClubAnswer(clubId)) as { club: unknown; officers: Array<Record<string, unknown>>; tournaments: Array<{ is_visible: number }> }
  return JSON.stringify({
    club: today.club,
    officers: today.officers.map((officer) => Object.fromEntries(Object.entries(officer).filter(([key]) => key !== 'email'))),
    roster: [],
    rosterKeptBack: true,
    tournaments: today.tournaments.filter((event) => event.is_visible === 1),
  })
}

/**
 * Asks PATCH and PUT places as one person the keepers' save does not admit,
 * and holds that each answers 403 (in the words given, where the case names
 * them) and that neither the club nor its places changed.
 */
async function expectSaveRefused(clubId: string, who: string, body: Record<string, unknown>, placesBody: unknown[], words?: string) {
  const before = { club: await listing(clubId), places: await places(clubId) }
  const saved = await invoke(adminClubPatch, { method: 'PATCH', as: who, aal: 'aal1', params: { id: clubId }, body })
  expect(saved.status).toBe(403)
  if (words) expect(await saved.json()).toEqual({ error: words })
  const placed = await invoke(placesPut, { method: 'PUT', as: who, aal: 'aal1', params: { id: clubId }, body: { places: placesBody } })
  expect(placed.status).toBe(403)
  if (words) expect(await placed.json()).toEqual({ error: words })
  expect(await listing(clubId)).toEqual(before.club)
  expect(await places(clubId)).toEqual(before.places)
}

describe('who may save a listing and its places (criterion 9)', () => {
  it('with CLUB_KEEPERS_ON set, an LCA admin, the club\'s rep and the region\'s representative save the listing and its places', async () => {
    flags.keepersOn = true
    const { clubId, rep, admin } = await exampleClub()
    const holder = await seedMember()
    await regionalSeat(holder)
    for (const [who, aal] of [[admin, 'aal2'], [rep, 'aal2'], [holder, 'aal1']] as const) {
      const saved = await invoke(adminClubPatch, { method: 'PATCH', as: who, aal, params: { id: clubId }, body: { aboutText: `Saved by ${who}` } })
      expect(saved.status, who).toBe(200)
      const placed = await invoke(placesPut, { method: 'PUT', as: who, aal, params: { id: clubId }, body: { places: [{ name: `Example Hall of ${who}` }] } })
      expect(placed.status, who).toBe(200)
      expect(await listing(clubId), who).toMatchObject({ about_text: `Saved by ${who}`, told_by: who, confirmed_by: who })
      expect(await places(clubId), who).toEqual([{ name: `Example Hall of ${who}`, sort: 0 }])
    }
    await flushWaitUntil()
  })

  it('with CLUB_KEEPERS_ON set, another region\'s representative gets 403 on PATCH and PUT, and nothing is written', async () => {
    flags.keepersOn = true
    const { clubId } = await exampleClub()
    const elsewhere = await seedMember()
    await regionalSeat(elsewhere, ['North Louisiana'])
    await expectSaveRefused(clubId, elsewhere, { aboutText: 'Not theirs to save' }, [{ name: 'Example Hall' }], 'Forbidden')
  })

  it('with CLUB_KEEPERS_ON set, another club\'s rep gets 403 on PATCH and PUT, and nothing is written', async () => {
    flags.keepersOn = true
    const { clubId } = await exampleClub()
    const otherRep = (await exampleClub()).rep
    await expectSaveRefused(clubId, otherRep, { aboutText: 'Not theirs to save' }, [{ name: 'Example Hall' }], 'Forbidden')
  })

  it('with CLUB_KEEPERS_ON set, a one-event director gets 403 on PATCH and PUT, and nothing is written', async () => {
    flags.keepersOn = true
    const { clubId, draft } = await exampleClub()
    const director = await seedMember()
    await seedTournamentDirector(draft, director)
    await expectSaveRefused(clubId, director, { aboutText: 'Not theirs to save' }, [{ name: 'Example Hall' }], 'Forbidden')
  })

  it('with CLUB_KEEPERS_ON set, a member of the club gets 403 on PATCH and PUT, and nothing is written', async () => {
    flags.keepersOn = true
    const { clubId } = await exampleClub()
    const member = await seedMember({ clubId })
    await expectSaveRefused(clubId, member, { aboutText: 'Not theirs to save' }, [{ name: 'Example Hall' }], 'Forbidden')
  })

  it('with CLUB_KEEPERS_ON set, an observer gets 403 on PATCH and PUT, and nothing is written', async () => {
    flags.keepersOn = true
    const { clubId } = await exampleClub()
    const observer = await seedMember({ role: 'lca_observer' })
    await expectSaveRefused(clubId, observer, { description: 'Not theirs to save' }, [])
  })

  it('with CLUB_KEEPERS_ON set, an LCA officer gets 403 on PATCH and PUT, and nothing is written', async () => {
    flags.keepersOn = true
    const { clubId } = await exampleClub()
    const officer = await seedMember({ role: 'lca_officer' })
    await expectSaveRefused(clubId, officer, { description: 'Not theirs to save' }, [])
  })

  it('with CLUB_KEEPERS_ON set, a seat holder whose term has ended gets 403 on PATCH and PUT, and nothing is written', async () => {
    flags.keepersOn = true
    const { clubId } = await exampleClub()
    const ended = await seedMember()
    const seat = await regionalSeat(ended)
    await env.DB.prepare('UPDATE board_seat_assignments SET ended_at = \'2026-10-01 00:00:00\' WHERE seat_id = ?').bind(seat).run()
    await expectSaveRefused(clubId, ended, { description: 'Not theirs to save' }, [])
  })

  it('with CLUB_KEEPERS_ON set, a guest gets 403 on PATCH and PUT, and nothing is written', async () => {
    flags.keepersOn = true
    const { clubId } = await exampleClub()
    const guest = await seedMember({ role: 'guest', clubId })
    await expectSaveRefused(clubId, guest, { description: 'Not theirs to save' }, [])
  })

  it('with CLUB_KEEPERS_ON set, a child account gets 403 on PATCH and PUT, and nothing is written', async () => {
    flags.keepersOn = true
    const { clubId, rep } = await exampleClub()
    const child = await seedMember({ clubId, fullName: 'Player Junior' })
    await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(rep, child).run()
    await expectSaveRefused(clubId, child, { description: 'Not theirs to save' }, [])
  })

  it('with CLUB_KEEPERS_ON set, only an LCA admin changes a club\'s region or its page address', async () => {
    flags.keepersOn = true
    const { clubId, rep, admin } = await exampleClub()
    const holder = await seedMember()
    await regionalSeat(holder)
    for (const who of [rep, holder]) {
      for (const [body, words] of [
        [{ region: 'North Louisiana' }, 'Only LCA admins can change a club\'s region'],
        [{ slug: `moved-${clubId}` }, 'Only LCA admins can change a club\'s page address'],
      ] as const) {
        const res = await invoke(adminClubPatch, { method: 'PATCH', as: who, aal: 'aal1', params: { id: clubId }, body })
        expect(res.status, `${who} ${JSON.stringify(body)}`).toBe(403)
        expect(await res.json()).toEqual({ error: words })
      }
    }
    expect(await listing(clubId)).toMatchObject({ region: REGION, slug: null })
    const res = await invoke(adminClubPatch, { method: 'PATCH', as: admin, params: { id: clubId }, body: { region: 'North Louisiana', slug: `moved-${clubId}` } })
    expect(res.status).toBe(200)
    expect(await listing(clubId)).toMatchObject({ region: 'North Louisiana', slug: `moved-${clubId}` })
  })

  it('with CLUB_KEEPERS_ON unset, the GET answers a region\'s representative the base\'s own answer, and PUT places is refused in words', async () => {
    const { clubId, rep, admin } = await exampleClub()
    const holder = await seedMember()
    await regionalSeat(holder)
    const res = await invoke(adminClubGet, { as: holder, aal: 'aal1', params: { id: clubId } })
    expect(await text(res)).toBe(await baseRegionAloneAnswer(clubId))
    for (const [who, aal] of [[admin, 'aal2'], [rep, 'aal2'], [holder, 'aal1']] as const) {
      const placed = await invoke(placesPut, { method: 'PUT', as: who, aal, params: { id: clubId }, body: { places: [{ name: 'Example Hall' }] } })
      expect(placed.status, who).toBe(403)
      expect(await placed.json(), who).toEqual({ error: PLACES_CLOSED })
    }
    expect(await places(clubId)).toEqual([])
  })
})

// WS09 step 9: Your club's page asks GET /api/admin/clubs/[id] for a club by
// the address it shows. With CLUB_KEEPERS_ON set the GET finds a club by its
// id or by its page address now, under the same check as by its id, and an
// old address finds no club; with it unset a page address that is not an id,
// and an old address, name no club, as at the base. seedClub writes no
// slug, so each case sets one, and its old address, by hand.

/** Gives the club a page address that is not its id, and an old one, as migration 0067 gives six clubs; answers both. */
async function addresses(clubId: string): Promise<{ slug: string; old: string }> {
  const slug = `example-chess-${clubId}`
  const old = `example-old-${clubId}`
  await env.DB.prepare('UPDATE clubs SET slug = ? WHERE id = ?').bind(slug, clubId).run()
  await env.DB.prepare('INSERT INTO club_slug_history (old_slug, club_id) VALUES (?, ?)').bind(old, clubId).run()
  return { slug, old }
}

/** Asks the GET for the value as the person, and answers its status and its text. */
async function getAs(who: string | undefined, aal: 'aal1' | 'aal2', value: string): Promise<{ status: number; body: string }> {
  const res = await invoke(adminClubGet, { ...(who ? { as: who } : {}), aal, params: { id: value } })
  return { status: res.status, body: await text(res) }
}

describe('Your club\'s page asks for a club by its page address (WS09 step 9)', () => {
  it('with CLUB_KEEPERS_ON unset, a page address that is not the club\'s id and an old address name no club, as at the base: not found for an LCA admin and an observer, 403 for the rest', async () => {
    const { clubId, rep, admin } = await exampleClub()
    const { slug, old } = await addresses(clubId)
    const holder = await seedMember()
    await regionalSeat(holder)
    const observer = await seedMember({ role: 'lca_observer' })
    for (const value of [slug, old]) {
      for (const [who, aal, status, error] of [
        [admin, 'aal2', 404, 'Club not found'], [observer, 'aal1', 404, 'Club not found'], [rep, 'aal2', 403, 'Forbidden'], [holder, 'aal1', 403, 'Forbidden'],
      ] as const) {
        const asked = await getAs(who, aal, value)
        // The base's answer to such a value is its answer to an id no club has.
        expect(asked, `${who} ${value}`).toEqual(await getAs(who, aal, `no-club-${clubId}`))
        expect([asked.status, JSON.parse(asked.body)], `${who} ${value}`).toEqual([status, { error }])
      }
    }
    // By the id each of them gets the answer they got before this step.
    expect((await getAs(admin, 'aal2', clubId)).body).toBe(await todaysClubAnswer(clubId))
    expect((await getAs(rep, 'aal2', clubId)).body).toBe(await todaysClubAnswer(clubId))
    expect((await getAs(holder, 'aal1', clubId)).body).toBe(await baseRegionAloneAnswer(clubId))
  })

  it('with CLUB_KEEPERS_ON set, an LCA admin, the club\'s rep and the region\'s representative find the club by its page address, with the answer they get by its id', async () => {
    flags.keepersOn = true
    // Read here rather than at the top, so that every line above keeps the place the earlier record tests pin it at.
    const { adminClubResponseSchema } = await import('../../domain/contracts')
    const { clubId, rep, admin } = await exampleClub()
    const { slug } = await addresses(clubId)
    const holder = await seedMember()
    await regionalSeat(holder)
    for (const [who, aal] of [[admin, 'aal2'], [rep, 'aal2'], [holder, 'aal1']] as const) {
      const byId = await getAs(who, aal, clubId)
      const bySlug = await getAs(who, aal, slug)
      expect(bySlug.status, who).toBe(200)
      expect(bySlug, who).toEqual(byId)
      const answer = JSON.parse(bySlug.body) as { club: { id: string; slug: string } }
      expect([answer.club.id, answer.club.slug], who).toEqual([clubId, slug])
      expect(adminClubResponseSchema.safeParse(answer).success, who).toBe(true)
    }
  })

  it('with CLUB_KEEPERS_ON set, an observer and an LCA officer read the club by its page address as by its id', async () => {
    flags.keepersOn = true
    const { clubId } = await exampleClub()
    const { slug } = await addresses(clubId)
    for (const role of ['lca_observer', 'lca_officer']) {
      const who = await seedMember({ role })
      const bySlug = await getAs(who, 'aal1', slug)
      expect(bySlug.status, role).toBe(200)
      expect(bySlug, role).toEqual(await getAs(who, 'aal1', clubId))
    }
  })

  it('with CLUB_KEEPERS_ON set, by its page address as by its id the GET refuses 403 another region\'s representative, another club\'s rep, a one-event director, a member, a seat holder whose term has ended, a guest and a child account', async () => {
    flags.keepersOn = true
    const { clubId, rep, draft } = await exampleClub()
    const { slug } = await addresses(clubId)
    const elsewhere = await seedMember()
    await regionalSeat(elsewhere, ['North Louisiana'])
    const otherRep = (await exampleClub()).rep
    const director = await seedMember()
    await seedTournamentDirector(draft, director)
    const member = await seedMember({ clubId })
    const ended = await seedMember()
    const seat = await regionalSeat(ended)
    await env.DB.prepare('UPDATE board_seat_assignments SET ended_at = \'2026-10-01 00:00:00\' WHERE seat_id = ?').bind(seat).run()
    const guest = await seedMember({ role: 'guest', clubId })
    const child = await seedMember({ clubId, fullName: 'Player Junior' })
    await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(rep, child).run()
    for (const [label, who] of [
      ['another region\'s representative', elsewhere], ['another club\'s rep', otherRep], ['a one-event director', director], ['a member', member],
      ['a seat holder whose term has ended', ended], ['a guest', guest], ['a child account', child],
    ] as const) {
      const bySlug = await getAs(who, 'aal1', slug)
      expect(bySlug, label).toEqual({ status: 403, body: JSON.stringify({ error: 'Forbidden' }) })
      expect(bySlug, label).toEqual(await getAs(who, 'aal1', clubId))
    }
  })

  it('with CLUB_KEEPERS_ON set, an old address finds no club and never another: not found for an LCA admin, 403 for the club\'s rep and the region\'s representative', async () => {
    flags.keepersOn = true
    const { clubId, rep, admin } = await exampleClub()
    const { old } = await addresses(clubId)
    const other = await exampleClub()
    await addresses(other.clubId)
    const holder = await seedMember()
    await regionalSeat(holder)
    for (const [who, aal, status, error] of [[admin, 'aal2', 404, 'Club not found'], [rep, 'aal2', 403, 'Forbidden'], [holder, 'aal1', 403, 'Forbidden']] as const) {
      const asked = await getAs(who, aal, old)
      expect([asked.status, JSON.parse(asked.body)], who).toEqual([status, { error }])
      expect(asked, who).toEqual(await getAs(who, aal, `no-club-${clubId}`))
      for (const id of [clubId, other.clubId]) expect(asked.body, `${who} ${id}`).not.toContain(id)
    }
  })

  it('with CLUB_KEEPERS_ON set, a value is read as an id before a page address, so it never leads past the club whose id it is', async () => {
    flags.keepersOn = true
    const { clubId, admin } = await exampleClub()
    const other = (await exampleClub()).clubId
    // No save writes this (slugLeadsElsewhere refuses it); it is written here to hold the order of the two reads.
    await env.DB.prepare('UPDATE clubs SET slug = ? WHERE id = ?').bind(clubId, other).run()
    const asked = await getAs(admin, 'aal2', clubId)
    expect(asked.status).toBe(200)
    expect((JSON.parse(asked.body) as { club: { id: string } }).club.id).toBe(clubId)
  })

  it('with CLUB_KEEPERS_ON set, a person admitted by the region alone gets no roster, no officer\'s email and no hidden draft by the page address, and is still refused adding or removing an officer', async () => {
    flags.keepersOn = true
    const { clubId, draft, two } = await exampleClub()
    const { slug } = await addresses(clubId)
    const holder = await seedMember()
    await regionalSeat(holder)
    const bySlug = await getAs(holder, 'aal1', slug)
    expect(bySlug).toEqual(await getAs(holder, 'aal1', clubId))
    holdsNoMemberData(bySlug.body)
    const body = JSON.parse(bySlug.body) as {
      roster: unknown[]; rosterKeptBack?: true; officers: Array<Record<string, unknown>>; tournaments: Array<{ id: string }>
    }
    expect([body.roster, body.rosterKeptBack]).toEqual([[], true])
    expect(body.officers).toHaveLength(1)
    for (const officer of body.officers) expect(officer).not.toHaveProperty('email')
    expect(body.tournaments.map((t) => t.id)).not.toContain(draft)
    const officerRows = async () => (await env.DB.prepare('SELECT id FROM club_officers WHERE club_id = ?').bind(clubId).all<{ id: string }>()).results
    const [officer] = await officerRows()
    // The officers' endpoints take the club's id alone, so the page asks them by the id the GET answers; by either value they refuse.
    for (const value of [clubId, slug]) {
      const added = await invoke(officersPost, { method: 'POST', as: holder, aal: 'aal1', params: { id: value }, body: { memberId: two, title: 'Secretary' } })
      expect(added.status, value).toBe(403)
      const removed = await invoke(officerDelete, { method: 'DELETE', as: holder, aal: 'aal1', params: { id: value, officerId: officer.id } })
      expect(removed.status, value).toBe(403)
    }
    expect(await officerRows()).toEqual([officer])
  })

  it('role safety: signed out, the GET by a page address answers 401, with CLUB_KEEPERS_ON set and unset', async () => {
    const { clubId } = await exampleClub()
    const { slug, old } = await addresses(clubId)
    for (const on of [false, true]) {
      flags.keepersOn = on
      for (const value of [slug, old, clubId]) {
        const asked = await getAs(undefined, 'aal2', value)
        expect(asked.status, `${on} ${value}`).toBe(401)
        expect(asked.body, `${on} ${value}`).not.toContain(clubId)
      }
    }
  })
})

// WS09 step 37: with CLUB_PAGES_ON set a player is no longer tied to a club.
// The roster endpoint answers 410 in words after the same checks as today,
// so a person refused before is refused the same way, and reads nothing of a
// roster; the admin club answer carries no roster. The people who run the
// club stay (decision 19): the admin club answer carries them without any
// email, and test/integration/club-people.test.ts holds what the officers
// endpoints do with them. Every case above holds today's answers with the
// constant unset. exampleClub() adds its officer through today's POST, so
// each case sets the constant once the club is built.

/** How many of the statements a call prepares name club_officers, or read members by their club as a roster does. */
async function rosterStatements<T>(call: () => Promise<T>): Promise<{ result: T; statements: number }> {
  const spy = vi.spyOn(env.DB, 'prepare')
  try {
    const result = await call()
    return { result, statements: spy.mock.calls.filter((c) => /\bclub_officers\b|\bm\.club_id\s*=|\bAND club_id = \?/.test(String(c[0]))).length }
  } finally {
    spy.mockRestore()
  }
}

describe('with CLUB_PAGES_ON set, no roster, and the people who run the club stay (WS09 step 37, decision 19)', () => {
  it('the words of the roster\'s refusal are the ones ruled', () => {
    expect(ROSTER_NOT_KEPT).toBe('LCA no longer keeps a roster for each club. Reload the page.')
  })

  it('the roster answers 410 in words to everyone it admits today, and the region\'s representative keeps today\'s 403', async () => {
    const { clubId, rep, admin } = await exampleClub()
    const holder = await seedMember()
    await regionalSeat(holder)
    flags.pagesOn = true
    const people: Array<[string, 'aal1' | 'aal2']> = [[admin, 'aal2'], [rep, 'aal2'], [await seedMember({ role: 'lca_observer' }), 'aal1'], [await seedMember({ role: 'lca_officer' }), 'aal1']]
    for (const [who, aal] of people) {
      const { result, statements } = await rosterStatements(() => invoke(rosterGet, { as: who, aal, params: { id: clubId } }))
      expect(result.status, who).toBe(410)
      expect(await text(result), who).toBe(JSON.stringify({ error: ROSTER_NOT_KEPT }))
      expect(statements, who).toBe(0)
    }
    const refused = await invoke(rosterGet, { as: holder, aal: 'aal1', params: { id: clubId } })
    expect(refused.status).toBe(403)
    expect(await text(refused)).toBe(JSON.stringify({ error: ROSTER_KEPT_BACK }))
  })

  it('the officers list answers everyone it admits today the people who run the club, with no email and no read of one, the region\'s representative among them (decision 19)', async () => {
    const { clubId, rep, admin, one } = await exampleClub()
    const holder = await seedMember()
    await regionalSeat(holder)
    flags.pagesOn = true
    const people: Array<[string, 'aal1' | 'aal2']> = [[admin, 'aal2'], [rep, 'aal2'], [await seedMember({ role: 'lca_observer' }), 'aal1'], [holder, 'aal1']]
    for (const [who, aal] of people) {
      const spy = vi.spyOn(env.DB, 'prepare')
      const result = await invoke(officersGet, { as: who, aal, params: { id: clubId } })
      const reads = spy.mock.calls.map((c) => String(c[0]))
      spy.mockRestore()
      expect(result.status, who).toBe(200)
      expect(JSON.parse(await text(result)), who).toEqual({ officers: [{ id: expect.any(String), member_id: one, role: 'President', full_name: 'Player One' }] })
      holdsNoMemberData(await text(result))
      expect(reads.filter((sql) => /email/.test(sql)), who).toEqual([])
    }
  })

  it('an LCA admin, the club\'s rep and the region\'s representative each add and remove one of the people who run the club, who need not be on the roster; another club\'s rep is refused as today (decision 19)', async () => {
    const { clubId, rep, admin } = await exampleClub()
    const foreign = await exampleClub(null)
    const holder = await seedMember()
    await regionalSeat(holder)
    flags.pagesOn = true
    for (const [who, aal] of [[admin, 'aal2'], [rep, 'aal2'], [holder, 'aal1']] as const) {
      const stranger = await seedMember({ fullName: 'Player Six' })
      const added = await invoke(officersPost, { method: 'POST', as: who, aal, params: { id: clubId }, body: { memberId: stranger, title: 'Secretary' } })
      expect(added.status, who).toBe(201)
      const { officers } = JSON.parse(await text(added)) as { officers: Array<{ id: string; member_id: string }> }
      const entry = officers.find((o) => o.member_id === stranger)
      expect(entry, who).toBeTruthy()
      const removed = await invoke(officerDelete, { method: 'DELETE', as: who, aal, params: { id: clubId, officerId: entry?.id as string } })
      expect(removed.status, who).toBe(200)
    }
    const [officer] = (await env.DB.prepare('SELECT id FROM club_officers WHERE club_id = ?').bind(clubId).all<{ id: string }>()).results
    for (const [res, status] of [
      [await invoke(officersPost, { method: 'POST', as: foreign.rep, params: { id: clubId }, body: { memberId: foreign.one, title: 'Secretary' } }), 403],
      [await invoke(officerDelete, { method: 'DELETE', as: foreign.rep, params: { id: clubId, officerId: officer.id } }), 403],
      [await invoke(officerDelete, { method: 'DELETE', as: foreign.rep, params: { id: foreign.clubId, officerId: officer.id } }), 404],
    ] as const) expect(res.status).toBe(status)
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM club_officers WHERE club_id = ?').bind(clubId).first<{ n: number }>())?.n).toBe(1)
  })

  it('role safety: signed out, a member with no seat and another region\'s representative get today\'s refusals from every method', async () => {
    const { clubId, two } = await exampleClub()
    flags.pagesOn = true
    const officerId = ((await env.DB.prepare('SELECT id FROM club_officers WHERE club_id = ?').bind(clubId).first<{ id: string }>())?.id) as string
    const member = await seedMember()
    const elsewhere = await seedMember()
    await regionalSeat(elsewhere, ['North Louisiana'])
    const asks = [
      (as?: string) => invoke(rosterGet, { as, aal: 'aal1', params: { id: clubId } }),
      (as?: string) => invoke(officersGet, { as, aal: 'aal1', params: { id: clubId } }),
      (as?: string) => invoke(officersPost, { method: 'POST', as, aal: 'aal1', params: { id: clubId }, body: { memberId: two, title: 'Secretary' } }),
      (as?: string) => invoke(officerDelete, { method: 'DELETE', as, aal: 'aal1', params: { id: clubId, officerId } }),
    ]
    for (const [i, ask] of asks.entries()) {
      expect((await ask()).status, String(i)).toBe(401)
      for (const who of [member, elsewhere]) {
        const res = await ask(who)
        expect(res.status, `${i} ${who}`).toBe(403)
        expect(await res.json(), `${i} ${who}`).toEqual({ error: 'Forbidden' })
      }
    }
    // OPTIONS answers as today, whatever the constant.
    for (const options of [rosterOptions, officersOptions, officerOptions]) {
      const on = await (await invoke(options, { method: 'OPTIONS', params: { id: clubId, officerId } })).response.text()
      flags.pagesOn = false
      const off = await (await invoke(options, { method: 'OPTIONS', params: { id: clubId, officerId } })).response.text()
      flags.pagesOn = true
      expect(on).toBe(off)
    }
  })

  it('the admin club answer carries no roster and reads none, and gives everyone it admits the people who run the club without any email; the region\'s representative is still told the roster is kept back', async () => {
    const { adminClubResponseSchema, adminClubWithoutRosterResponseSchema, adminClubAnswerSchema, contracts } = await import('../../domain/contracts')
    const { clubId, rep, admin, one } = await exampleClub()
    const holder = await seedMember()
    await regionalSeat(holder)
    const people: Array<[string, 'aal1' | 'aal2']> = [[admin, 'aal2'], [rep, 'aal2'], [await seedMember({ role: 'lca_observer' }), 'aal1'], [holder, 'aal1']]
    for (const on of [false, true]) {
      flags.pagesOn = on
      for (const [who, aal] of people) {
        const { result, statements } = await rosterStatements(() => invoke(adminClubGet, { as: who, aal, params: { id: clubId } }))
        expect(result.status, `${who} ${on}`).toBe(200)
        const answer = JSON.parse(await text(result)) as Record<string, unknown>
        // The registry's contract takes both answers, strictly.
        await expectContract({ status: result.status, json: async <T>() => answer as T }, contracts['admin/clubs/[id]'].GET.response)
        const keys = who === holder ? ['club', 'officers', 'roster', 'rosterKeptBack', 'tournaments'] : ['club', 'officers', 'roster', 'tournaments']
        // With the constant set the club's reps are named too, by id and name, as who may edit the page.
        expect(Object.keys(answer), `${who} ${on}`).toEqual(on ? keys.filter((k) => k !== 'roster').flatMap((k) => (k === 'club' ? ['club', 'reps'] : [k])) : keys)
        expect(adminClubAnswerSchema.safeParse(answer).success, `${who} ${on}`).toBe(true)
        // Today's answer still passes today's shape strictly; the answer with the constant set passes only the second.
        expect(adminClubResponseSchema.safeParse(answer).success, `${who} ${on}`).toBe(!on)
        expect(adminClubWithoutRosterResponseSchema.safeParse(answer).success, `${who} ${on}`).toBe(on)
        if (on) {
          // One read, of the people who run the club; none of a roster.
          expect(statements, who).toBe(1)
          expect(answer.officers, who).toEqual([{ id: expect.any(String), member_id: one, role: 'President', full_name: 'Player One' }])
          holdsNoMemberData(JSON.stringify(answer))
        } else {
          // The count sees today's reads, so the one above is a true one.
          expect(statements, who).toBe(who === holder ? 1 : 2)
          if (who !== holder) expect(JSON.stringify(answer), who).toBe(await todaysClubAnswer(clubId))
        }
      }
    }
    // The second shape is strict: it still takes rosterKeptBack only as true, takes no roster, and no email on anyone.
    flags.pagesOn = true
    const held = JSON.parse(await text(await invoke(adminClubGet, { as: holder, aal: 'aal1', params: { id: clubId } }))) as { officers: Array<Record<string, unknown>> } & Record<string, unknown>
    expect(adminClubWithoutRosterResponseSchema.safeParse({ ...held, extra: 1 }).success).toBe(false)
    expect(adminClubWithoutRosterResponseSchema.safeParse({ ...held, rosterKeptBack: false }).success).toBe(false)
    expect(adminClubWithoutRosterResponseSchema.safeParse({ ...held, roster: [] }).success).toBe(false)
    expect(adminClubWithoutRosterResponseSchema.safeParse({ ...held, officers: held.officers.map((o) => ({ ...o, email: 'player.one@example.org' })) }).success).toBe(false)
    expect(adminClubWithoutRosterResponseSchema.safeParse({ ...held, officers: [] }).success).toBe(true)
  })

  it('deleting a club still clears its officer rows and its members\' club, with the constant set', async () => {
    const { clubId, admin } = await exampleClub()
    flags.pagesOn = true
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM club_officers WHERE club_id = ?').bind(clubId).first<{ n: number }>())?.n).toBe(1)
    const res = await invoke(adminClubDelete, { method: 'DELETE', as: admin, params: { id: clubId } })
    expect(res.status).toBe(200)
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM club_officers WHERE club_id = ?').bind(clubId).first<{ n: number }>())?.n).toBe(0)
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM members WHERE club_id = ?').bind(clubId).first<{ n: number }>())?.n).toBe(0)
  })
})
