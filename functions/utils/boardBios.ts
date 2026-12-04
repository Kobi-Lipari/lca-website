// functions/utils/boardBios.ts
//
// The server half of the boardBios switch, and nothing else: one constant
// and its comment. The functions cannot read src/lib/features.ts, so the
// switch for the Board page's short bios has its constant here, set in the
// same change that turns the switch on. test/unit/board-bios-switch.test.ts
// holds the two equal.
//
// The caller imports the constant from this file and reads it inside the
// function, at each call, never copied into a variable of its own module, so
// a test can turn it on through a getter on the mocked module. Nothing here
// reads a setting of the server's surroundings, and nothing is imported.

/**
 * Set: an LCA admin may write the short bio shown on the Board page for a
 * seat holder or a seat with no member linked (PUT on
 * functions/api/admin/officer-photo.ts), and, with BOARD_PHOTOS_SELF_ON set too,
 * a seat holder their own (PUT on functions/api/board/my-seats.ts). Unset,
 * both answer 404 and nothing changes. Turned on with boardBios in
 * src/lib/features.ts, in the same change; test/unit/board-bios-switch.test.ts
 * holds the two equal.
 */
export const BOARD_BIOS_ON = false
