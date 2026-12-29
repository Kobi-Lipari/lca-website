// src/areas/clubs/addClub.ts
//
// What My region's Add a club form shares with its test (components/AddRegionClub.tsx).

/** The contract's caps (CLUB_PLACE_LIMITS.name, CLUB_TEXT_LIMITS.howWeMeetText), written out so no zod comes into the page; test/unit/my-region-add-club.test.tsx holds them equal. */
export const ADD_CLUB_MAX = { where: 120, when: 500 } as const
