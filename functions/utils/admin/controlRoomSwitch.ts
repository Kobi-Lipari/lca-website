// functions/utils/admin/controlRoomSwitch.ts
//
// The server half of the control room's switches: constants and their comments, and nothing else. The functions cannot
// read src/lib/features.ts, so the two are changed together. Each caller reads the constant inside its function, at
// each call, so a test can turn it on through a getter on the mocked module. This file imports nothing.

/**
 * Set: the control room's read on the server, GET /api/admin/control-room, which answers 404 while it is unset, before
 * reading who asks or the database. Turned on with controlRoom in src/lib/features.ts, in the same change;
 * test/unit/control-room-switch.test.ts holds the two equal.
 */
export const CONTROL_ROOM_ON = true

/**
 * Set: the control room's pauses on the server. While it is unset no pause can be turned on (PATCH
 * /api/admin/site-settings answers 409 for it), Site settings does not list them, and no pause applies anywhere,
 * whatever is stored. Turned on with sitePauses in src/lib/features.ts, in the same change;
 * test/unit/control-room-switch.test.ts holds the two equal.
 */
export const PAUSES_ON = false

/**
 * Set: running a listed scheduled job by hand from Site health, POST /api/admin/control-room, which answers 404 while
 * it is unset, before reading who asks or the body, and the page offers no job. Turned on with jobRuns in
 * src/lib/features.ts, in the same change; test/unit/control-room-switch.test.ts holds the two equal.
 */
export const JOB_RUNS_ON = false

/**
 * Set: changes to a site setting that are set to happen later. While it is unset none can be set (PATCH
 * /api/admin/site-settings answers 409 for one), and a change that is stored never takes effect. Turned on with
 * scheduledChanges in src/lib/features.ts, in the same change; test/unit/control-room-switch.test.ts holds the two equal.
 */
export const SCHEDULED_CHANGES_ON = false

/**
 * Set: the fuller wellness numbers in the control room's read: joins and renewals counted apart, and failed payments.
 * While it is unset the read carries neither and the page draws as before. Turned on with wellnessView in
 * src/lib/features.ts, in the same change; test/unit/control-room-switch.test.ts holds the two equal.
 */
export const WELLNESS_VIEW_ON = false
