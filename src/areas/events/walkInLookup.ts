// What a US Chess look-up writes into the walk-in form.
//
// The look-up fills the name and the rating, and never writes over what the director typed. What an earlier look-up
// filled in is not something the director typed: a look-up of the next ID replaces it, so the form never holds one
// player's ID beside another player's name or rating (as it did after an entry was refused, or after a second ID was
// looked up before the first was added).

export interface WalkInForm {
  fullName: string
  uscfId: string
  uscfRating: string
  section: string
}

/** The name and rating the last look-up put in the form, or null when none has since the form was last empty. */
export type WalkInFilled = { fullName: string; uscfRating: string } | null

export interface WalkInFound {
  name?: string | null
  rating?: number | null
}

/**
 * The form after a look-up answered, and what that look-up filled in. A field holding what the director typed is
 * kept; an empty field, or one still holding what the last look-up put there, takes the answer, and is emptied when
 * the answer has no value for it (an unrated player has no rating).
 */
export function applyWalkInLookup(form: WalkInForm, found: WalkInFound, filled: WalkInFilled): { form: WalkInForm; filled: WalkInFilled } {
  const name = found.name ?? ''
  const rating = found.rating != null ? String(found.rating) : ''
  const takesName = form.fullName === '' || form.fullName === filled?.fullName
  const takesRating = form.uscfRating === '' || form.uscfRating === filled?.uscfRating
  return {
    form: {
      ...form,
      fullName: takesName ? name : form.fullName,
      uscfRating: takesRating ? rating : form.uscfRating,
    },
    filled: { fullName: takesName ? name : filled?.fullName ?? '', uscfRating: takesRating ? rating : filled?.uscfRating ?? '' },
  }
}
