// domain/members/boardBio.ts
//
// A short bio on the Board page: the one rule for it, read by the server
// (PUT on functions/api/admin/officer-photo.ts and on functions/api/board/my-seats.ts) and
// by the boxes that edit it (the Board page's editable view and My Profile),
// so the two can never disagree on what is kept. It is plain text: spaces at
// either end are taken off, an empty bio is no bio (null), and a bio longer
// than BOARD_BIO_MAX characters is refused in words, never cut short.

/** The longest bio kept, in characters: about three short sentences. */
export const BOARD_BIO_MAX = 400

/** The words for a bio over the limit, the same on the server and in the box. */
export const BOARD_BIO_TOO_LONG = `A bio can be up to ${BOARD_BIO_MAX} characters. Make it shorter and save again.`

/** The bio to keep (null for none), or the words for what is wrong with it. */
export function cleanBoardBio(raw: string | null | undefined): { bio: string | null } | { problem: string } {
  const bio = (raw ?? '').trim()
  if (bio.length > BOARD_BIO_MAX) return { problem: BOARD_BIO_TOO_LONG }
  return { bio: bio === '' ? null : bio }
}
