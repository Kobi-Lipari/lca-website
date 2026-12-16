// functions/utils/membershipSwitch.ts
//
// The server half of the newMembership switch in src/lib/features.ts: a
// constant and its comment, and nothing else; this file imports nothing.
//
// The caller, POST /api/donations/checkout, reads it inside the handler at
// each call, so a test can turn it on through a getter on the mocked module.

/**
 * Set: the donation checkout honors returnTo 'give' and sends the donor back
 * to the Give pages. Unset, it ignores returnTo and keeps today's addresses.
 * Turned on with newMembership in src/lib/features.ts, in the same change;
 * test/unit/membership-switch.test.ts holds the two equal.
 */
export const NEW_MEMBERSHIP_ON = false
