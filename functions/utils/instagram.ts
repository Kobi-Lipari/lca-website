// functions/utils/instagram.ts
//
// The server half of the instagram switch in src/lib/features.ts: LCA's
// Instagram links and the home page's Instagram section. A constant and its
// comment, and nothing else; this file imports nothing.
//
// The caller, GET /api/instagram-posts (functions/api/instagram-posts.ts),
// reads it inside the handler at each call, never copied into a variable of
// its own module, so a test can turn it on through a getter on the mocked
// module.

/**
 * Set: GET /api/instagram-posts reads LCA's latest Instagram posts with
 * Instagram's own key (INSTAGRAM_ACCESS_TOKEN and INSTAGRAM_ACCOUNT_ID) and
 * keeps a copy for when Instagram does not answer. Unset, it answers 404 before it reads anything or asks Instagram.
 * Turned on with instagram in src/lib/features.ts, in the same change;
 * test/unit/instagram-switch.test.ts holds the two equal.
 */
export const INSTAGRAM_ON = false
