// functions/utils/events/cancelSwitch.ts
//
// The server half of the cancelEvent switch: a constant and its comment, and nothing else. The functions cannot read
// src/lib/features.ts, so the two are changed together. The caller reads the constant inside its function, at each
// call, so a test can turn it on through a getter on the mocked module. This file imports nothing.

/**
 * Set: cancelling and restoring an event on the server, POST and DELETE /api/admin/tournaments/:id/cancel, which
 * answer a person who may manage the event 409 while it is unset, before reading the event, and anyone else as they always would. Turned on with cancelEvent in
 * src/lib/features.ts, in the same change; test/unit/cancel-event-rules.test.ts holds the two equal. It needs
 * migration 0113 (tournaments.cancelled_at), and until that has run the handler answers as it does with this unset.
 */
export const CANCEL_EVENT_ON = true
