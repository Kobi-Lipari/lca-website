// functions/utils/boardPhotos.ts
//
// The server half of the boardPhotosSelf switch, and nothing else: one
// constant and its comment. The functions cannot read src/lib/features.ts,
// so the switch that lets a seat holder put up their own picture for the
// Board page has its constant here, set in the same change that turns the
// switch on. test/unit/board-photos-switch.test.ts holds the two equal.
//
// The caller imports the constant from this file and reads it inside the
// function, at each call, never copied into a variable of its own module, so
// a test can turn it on through a getter on the mocked module. Nothing here
// reads a setting of the server's surroundings, and nothing is imported.

/**
 * Set: a signed-in member who holds a current term on a seat listed on the
 * Board page may put up their own picture there, and any signed-in member
 * may take their own down (POST and DELETE on
 * functions/api/board/my-seats.ts, decision 19). Unset, both answer 404 and
 * nothing changes. Turned on with boardPhotosSelf in src/lib/features.ts, in
 * the same change; test/unit/board-photos-switch.test.ts holds the two equal.
 */
export const BOARD_PHOTOS_SELF_ON = false
