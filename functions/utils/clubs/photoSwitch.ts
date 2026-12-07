// functions/utils/clubs/photoSwitch.ts
//
// The server half of the clubPhotos switch, and nothing else: one constant
// and its comment. The functions cannot read src/lib/features.ts, so the
// switch for a club's photos (WS09 step 36) has its constant here, set in the
// same change that turns the switch on. test/unit/club-photos-switch.test.ts
// holds the two equal. CLUB_KEEPERS_ON (./pages.ts) was already on when the
// photos came, so the keepers' half of the photos waits for this constant as
// well, and nothing a keeper sees changes until both are set.
//
// The caller imports the constant from this file and reads it inside the
// function, at each call, never copied into a variable of its own module, so
// a test can turn it on through a getter on the mocked module. Nothing here
// reads a setting of the server's surroundings, and nothing is imported.

/**
 * Set: while CLUB_KEEPERS_ON is set too, the people who keep a club list,
 * add, describe, order and remove its photos (GET, POST, PATCH and DELETE on
 * functions/api/admin/clubs/[id]/photos.ts), the keepers' preview of the
 * club page answers them, and a photo is served at its address. Unset, those
 * four answer 403, the preview's answer is as it was and a photo's address
 * answers 404 until CLUB_PAGES_ON is set. Turned on with clubPhotos in
 * src/lib/features.ts, in the same change;
 * test/unit/club-photos-switch.test.ts holds the two equal.
 */
export const CLUB_PHOTOS_ON = false
