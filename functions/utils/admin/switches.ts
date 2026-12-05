// functions/utils/admin/switches.ts
//
// The server half of the members switches: constants and their comments,
// and nothing else. MEMBER_IMPORT_ON is the server half of memberImport in
// src/lib/features.ts, which the functions cannot read, and NAME_PARTS_ON the
// server half of nameParts.
//
// Each caller imports the constant from this file and reads it inside the
// function, at each call, never copied into a variable of its own module,
// so a test can turn it on through a getter on the mocked module, as
// test/integration/member-import.test.ts does. Nothing here reads a setting
// of the environment, and this file imports nothing.

/**
 * Set: Admin's "Add past members" on the server, POST /api/admin/members/import, which answers an LCA admin 404 while
 * it is unset, before reading the body or calling anything (decision 103). The refusal of the placeholder name in PATCH /api/me follows no switch. Turned
 * on with memberImport in src/lib/features.ts, in the same change; test/unit/admin-switches.test.ts holds the two equal.
 */
export const MEMBER_IMPORT_ON = true

/**
 * Set: Admin's "Names to check" on the server, GET and POST /api/admin/members/names, which answer an LCA admin 404
 * while it is unset, before reading the body or the database. The first and last name each path writes follow no
 * switch. Turned on with nameParts in src/lib/features.ts, in the same change; test/unit/admin-switches.test.ts holds
 * the two equal.
 */
export const NAME_PARTS_ON = false
