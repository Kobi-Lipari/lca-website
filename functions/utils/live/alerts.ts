// functions/utils/live/alerts.ts
//
// The server halves of the round email switches, and the few values the emails and their link share, in a file of
// their own so a test can turn a switch on through a getter on this module, as the other switch files allow.
//
// ROUND_ALERTS_ON and FOLLOWER_ALERTS_ON are the server halves of roundAlerts and followerAlerts in
// src/lib/features.ts, which the functions and the workers cannot read; turn each on in the same change as its switch.
// test/unit/follower-alerts-switch.test.ts holds both equal. Each is read inside the function that uses it, at each
// call, never copied into a variable. The emails themselves are queued and sent by ./roundAlerts.

/** Set: round emails go to registered players and their guardians when a publish asks. Turned on with roundAlerts. */
export const ROUND_ALERTS_ON = false

/** Set: the same emails go to the people who follow a player or the event. Turned on with followerAlerts, after the pilot review. */
export const FOLLOWER_ALERTS_ON = false

/** The purpose a round email's unsubscribe link is signed for. */
export const UNSUBSCRIBE_PURPOSE = 'round-alerts-off'

/** How long an unsubscribe link lives, in seconds: well past any event. */
export const UNSUBSCRIBE_TTL_SECONDS = 90 * 24 * 60 * 60

/** A queued row older than this many hours is dropped as stale rather than sent after its round is over. */
export const STALE_AFTER_HOURS = 18

/** The most rows one run sends. */
export const SEND_LIMIT = 40
