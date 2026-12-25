// test/unit/walk-in-look-up.test.ts
//
// The walk-in form's US Chess look-up (src/areas/events/walkInLookup.ts). A look-up of a second ID used to keep the
// first player's name, and the first player's rating when the second had none, so a walk-in could be added under
// another player's name or seeded by another player's rating. Every name and ID is made up.
import { describe, expect, it } from 'vitest'
import { applyWalkInLookup, type WalkInForm } from '@/areas/events/walkInLookup'

const empty: WalkInForm = { fullName: '', uscfId: '', uscfRating: '', section: 'Open' }

describe('the walk-in look-up', () => {
  it('fills an empty form with the name and rating found', () => {
    const { form } = applyWalkInLookup({ ...empty, uscfId: '30000001' }, { name: 'First Sample', rating: 1875 }, null)
    expect(form).toEqual({ fullName: 'First Sample', uscfId: '30000001', uscfRating: '1875', section: 'Open' })
  })

  it('replaces the name and rating an earlier look-up filled in when another ID is looked up', () => {
    const first = applyWalkInLookup({ ...empty, uscfId: '30000001' }, { name: 'First Sample', rating: 1875 }, null)
    // The first player's entry was refused, say, and the director types the next player's ID over it.
    const second = applyWalkInLookup({ ...first.form, uscfId: '30000002' }, { name: 'Second Sample', rating: 1210 }, first.filled)
    expect(second.form).toMatchObject({ fullName: 'Second Sample', uscfId: '30000002', uscfRating: '1210' })
  })

  it('empties a rating an earlier look-up filled in when the next player has none', () => {
    const first = applyWalkInLookup({ ...empty, uscfId: '30000001' }, { name: 'First Sample', rating: 1875 }, null)
    const second = applyWalkInLookup({ ...first.form, uscfId: '30000003' }, { name: 'Unrated Sample', rating: null }, first.filled)
    expect(second.form).toMatchObject({ fullName: 'Unrated Sample', uscfRating: '' })
  })

  it('keeps a name and a rating the director typed', () => {
    const typed: WalkInForm = { ...empty, fullName: 'Typed By Hand', uscfId: '30000001', uscfRating: '900' }
    const { form } = applyWalkInLookup(typed, { name: 'First Sample', rating: 1875 }, null)
    expect(form).toMatchObject({ fullName: 'Typed By Hand', uscfRating: '900' })
  })

  it('keeps a name typed over a looked-up one through the next look-up, and still replaces the looked-up rating', () => {
    const first = applyWalkInLookup({ ...empty, uscfId: '30000001' }, { name: 'First Sample', rating: 1875 }, null)
    const corrected: WalkInForm = { ...first.form, fullName: 'First Q. Sample', uscfId: '30000002' }
    const second = applyWalkInLookup(corrected, { name: 'Second Sample', rating: 1210 }, first.filled)
    expect(second.form).toMatchObject({ fullName: 'First Q. Sample', uscfRating: '1210' })
  })

  it('remembers what it filled in across a look-up that changed one field only', () => {
    const first = applyWalkInLookup({ ...empty, fullName: 'Typed By Hand', uscfId: '30000001' }, { name: 'First Sample', rating: 1875 }, null)
    const { form } = applyWalkInLookup({ ...first.form, uscfId: '30000002' }, { name: 'Second Sample', rating: 1210 }, first.filled)
    expect(form).toMatchObject({ fullName: 'Typed By Hand', uscfRating: '1210' })
  })
})
