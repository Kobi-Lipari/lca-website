// "List or update your club" on the homepage (src/components/home/listClubTarget.ts): a signed-in club keeper
// goes straight to the club's editor, everyone else to the contact form.
import { describe, expect, it } from 'vitest'
import { FEATURES, type Features } from '@/lib/features'
import { listClubTarget, type ListClubSession } from '@/components/home/listClubTarget'
import { navEntry } from '@/lib/nav'

const FORM = '/contact?subject=club'
const ON: Features = { ...FEATURES, clubKeepers: true }
const OFF: Features = { ...FEATURES, clubKeepers: false }

const session = (over: Partial<ListClubSession>): ListClubSession => ({ role: 'member', member: { club_id: null }, managedClubs: [], ...over })

describe('listClubTarget', () => {
  it('is the contact form entry of the navigation model', () => {
    expect(navEntry('listClub').href).toBe(FORM)
  })
  it('sends a signed-out visitor to the contact form', () => {
    expect(listClubTarget(null, ON)).toBe(FORM)
    expect(listClubTarget(session({ member: null }), ON)).toBe(FORM)
  })
  it('sends a plain member to the contact form', () => {
    expect(listClubTarget(session({}), ON)).toBe(FORM)
  })
  it('sends a club rep to their club, by its id, which the editor turns into its page address', () => {
    expect(listClubTarget(session({ role: 'club_rep', member: { club_id: 'club-9' } }), ON)).toBe('/my/club/club-9')
  })
  it('encodes the club in the address', () => {
    expect(listClubTarget(session({ role: 'club_rep', member: { club_id: 'a b/c' } }), ON)).toBe('/my/club/a%20b%2Fc')
  })
  it('sends a club rep with no club to the contact form', () => {
    expect(listClubTarget(session({ role: 'club_rep', member: { club_id: null } }), ON)).toBe(FORM)
  })
  it('sends a region representative of one club to that club, and of several to the list of them in My LCA', () => {
    expect(listClubTarget(session({ managedClubs: [{ id: 'c1' }] }), ON)).toBe('/my/club/c1')
    expect(listClubTarget(session({ managedClubs: [{ id: 'c1' }, { id: 'c2' }] }), ON)).toBe(navEntry('myRegionClubs').href)
  })
  it('keeps an LCA admin on the contact form: no one club is theirs', () => {
    expect(listClubTarget(session({ role: 'lca_admin' }), ON)).toBe(FORM)
  })
  it('sends everyone to the contact form while clubKeepers is off', () => {
    expect(listClubTarget(session({ role: 'club_rep', member: { club_id: 'club-9' } }), OFF)).toBe(FORM)
    expect(listClubTarget(session({ managedClubs: [{ id: 'c1' }] }), OFF)).toBe(FORM)
  })
})
