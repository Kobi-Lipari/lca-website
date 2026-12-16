// test/unit/observer-creation-grant.test.ts
//
// Decision 18: an LCA Observer (members.role lca_observer) creates with the
// standing director's grant, behind the same gate as the tournament_director
// role, CREATION_ROLES_ON, passed in as rolesOn. With it unset the Observer
// has no grant, as today; the President seat still wins over the role; an
// lca_officer, the other view-only role, gains nothing. The rules then give
// the Observer what they give a standing director: LCA-run events only, a
// fee as D24 allows, and no naming of directors.
import { describe, expect, it } from 'vitest'
import { canAssignDirectors, canChargeFees, canCreate } from '../../domain/events/creation'
import { creationGrant, creationPerson, type GrantMember } from '../../functions/utils/events/creation'

/** A database that answers the President seat's one read: held or not. */
function seatDb(holdsSeat: boolean): D1Database {
  const statement = {
    bind: () => statement,
    first: async () => (holdsSeat ? { 1: 1 } : null),
    all: async () => ({ results: [] }),
  }
  return { prepare: () => statement } as unknown as D1Database
}

const member = (role: string): GrantMember => ({ id: 'mem-sample', role, club_id: null })

describe('grantOf for an LCA Observer (decision 18)', () => {
  it('gives standing_director to lca_observer with rolesOn, as it gives it to tournament_director', async () => {
    expect(await creationGrant(seatDb(false), member('lca_observer'), true)).toBe('standing_director')
    expect(await creationGrant(seatDb(false), member('tournament_director'), true)).toBe('standing_director')
  })

  it('gives nothing to lca_observer while rolesOn is unset, as for tournament_director', async () => {
    expect(await creationGrant(seatDb(false), member('lca_observer'), false)).toBe('none')
    expect(await creationGrant(seatDb(false), member('tournament_director'), false)).toBe('none')
  })

  it('lets the President seat win over the role', async () => {
    expect(await creationGrant(seatDb(true), member('lca_observer'), true)).toBe('president')
  })

  it('gives lca_officer nothing, in either state', async () => {
    expect(await creationGrant(seatDb(false), member('lca_officer'), true)).toBe('none')
    expect(await creationGrant(seatDb(false), member('lca_officer'), false)).toBe('none')
  })

  it('the rules give the Observer a standing director\'s rights: LCA-run events only, a fee, and no naming of directors', async () => {
    const person = await creationPerson(seatDb(false), member('lca_observer'), true)
    expect(person).toMatchObject({ grant: 'standing_director', memberId: 'mem-sample', repClubId: null })
    expect(canCreate(person, null, true)).toBe(true)
    expect(canCreate(person, 'club-sample', true)).toBe(false)
    expect(canChargeFees(person, { clubId: null, createdBy: 'mem-sample' }, true)).toBe(true)
    expect(canAssignDirectors(person, { clubId: null, createdBy: 'mem-sample' }, true)).toBe(false)
  })
})
