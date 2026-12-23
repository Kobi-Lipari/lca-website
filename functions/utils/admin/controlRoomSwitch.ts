// functions/utils/admin/controlRoomSwitch.ts
//
// The server half of the control room's switch: one constant and its comment, and nothing else. The functions cannot
// read src/lib/features.ts, so the two are changed together. Each caller reads the constant inside its function, at
// each call, so a test can turn it on through a getter on the mocked module. This file imports nothing.

/**
 * Set: the control room's read on the server, GET /api/admin/control-room, which answers 404 while it is unset, before
 * reading who asks or the database. Turned on with controlRoom in src/lib/features.ts, in the same change;
 * test/unit/control-room-switch.test.ts holds the two equal.
 */
export const CONTROL_ROOM_ON = false
