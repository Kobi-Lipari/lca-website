// functions/utils/familyView.ts
//
// The server half of familyView in src/lib/features.ts (decision 104): a
// parent switches to a child's page. A constant and its comment, and
// nothing else; this file imports nothing.
//
// The caller, GET /api/me/children/:id (functions/api/me/children/[id].ts),
// reads it inside the handler at each call, never copied into a variable of
// its own module, so a test can turn it on through a getter on the mocked
// module, as test/integration/family-view.test.ts does.

/**
 * Set: GET /api/me/children/:id, the one read a child's page makes, answers a
 * parent with their own child's details and entries. Unset, it answers 404
 * before it reads anything. Turned on with familyView in src/lib/features.ts,
 * in the same change; test/unit/family-view-switch.test.ts holds the two equal.
 */
export const FAMILY_VIEW_ON = false
