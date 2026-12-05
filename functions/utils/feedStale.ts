// functions/utils/feedStale.ts
//
// The server half of the feedStaleNote switch in src/lib/features.ts: the
// yellow dot on the home page's Facebook and Instagram feeds while they show
// saved posts, and its "Let the webmaster know". A constant and its comment,
// and nothing else; this file imports nothing.
//
// The caller, POST /api/feed-stale-report (functions/api/feed-stale-report.ts),
// reads it inside the handler at each call, never copied into a variable of
// its own module, so a test can turn it on through a getter on the mocked
// module.

/**
 * Set: POST /api/feed-stale-report opens one plain ticket for the LCA admins
 * that a home page feed is showing saved posts, at most one in any 24 hours
 * for the whole site, with nothing about the visitor. Unset, it answers 404
 * before it reads anything. Turned on with feedStaleNote in
 * src/lib/features.ts, in the same change; test/unit/feed-stale-switch.test.ts
 * holds the two equal.
 */
export const FEED_STALE_REPORT_ON = false
