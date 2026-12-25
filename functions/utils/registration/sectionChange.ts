// functions/utils/registration/sectionChange.ts
//
// The server half of changeSection in src/lib/features.ts: a player, or a
// parent for their child, moves an entry that is not paid yet to another
// section without asking the director. A constant and its comment, and
// nothing else; this file imports nothing.
//
// The caller, PATCH /api/registrations/:id
// (functions/api/registrations/[id].ts), reads it inside the handler at each
// call, never copied into a variable of its own module, so a test can turn it
// on through a getter on the mocked module, as
// test/integration/section-change.test.ts does.

/**
 * Set: a player's or a parent's own move of an unpaid entry may carry the grade box they ticked for the new section,
 * and may change a fee that is on a family payment page still open, by closing that page first. Unset, both are
 * refused as before. Turned on with changeSection in src/lib/features.ts, in the same change;
 * test/unit/section-change-switch.test.ts holds the two equal.
 */
export const SECTION_CHANGE_ON = false
