// functions/utils/memberCard.ts
//
// The server half of memberCardQr in src/lib/features.ts: the member card's
// signed QR. A constant and its comment, and nothing else; this file imports
// nothing.
//
// The two callers, GET /api/me/card (functions/api/me/card.ts) and POST
// /api/admin/tournaments/:id/checkin-card (functions/api/admin/tournaments/
// [id]/checkin-card.ts), read it inside the handler at each call, never
// copied into a variable of their own module, so a test can turn it on
// through a getter on the mocked module.

/**
 * Set: GET /api/me/card issues the signed member card and the console's
 * check-in reads it. Unset, both answer 404 before they read anything. Turned
 * on with memberCardQr in src/lib/features.ts, in the same change;
 * test/unit/member-card-qr-switch.test.ts holds the two equal.
 */
export const MEMBER_CARD_QR_ON = false
