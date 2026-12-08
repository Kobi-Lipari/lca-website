// test/unit/fixtures/heritage-pages-today.ts
//
// What the six heritage pages draw today (WS01 step 31), with the
// themeHeritage switch off: each page drawn on its own, as src/App.tsx lists
// the six with the switch off, from the files at 0cc7c30, before the step
// changed them, with the made-up answers of test/unit/helpers/heritageAnswers.ts
// and the clock at Thu, Oct 22, 2026, for a visitor and for an LCA admin,
// with newLook off and on. Each is the length and the sha256 of the page's
// markup as the test environment draws it, the logo's address being the one
// it gives the imported file. test/unit/heritage-layout.test.tsx draws the
// pages from today's files the same way and holds each to its entry, so
// with the switch off every page draws the markup it drew, to the attribute.
// The About page's markup is also held in full, as literals, by
// test/unit/brand-placements.test.tsx.
//
// They were made by drawing the files of 0cc7c30 in a copy of that tree with
// the same answers; to make them again after a page changes on purpose,
// draw the page as heritage-layout.test.tsx does and record what it prints
// on a failure. The champions entries were made again on Friday, October 23,
// 2026, when the page became two lists with one entry per person, and again
// when the reigning champion's card took the latest photo and the record;
// and again after the notes on the preview of Monday, November 16, 2026,
// when a champion's wins came to run in one row across and a chess title
// came to be written in its short form before the name; and again with decision 119, when the two lists became tabs grouped by decade with a row of decades, the year lookup one row and a single title said by its year alone. The About entries were made again on Thursday, November 19, 2026, when the page's count of club regions went from 7 to 5 with the regions' list. The about, board, bylaws, minutes and meeting entries were made again for the member pages' target change: the governance links gained a 44 pixel box (min-h-11), the side link of the page shown aria-current, the tab of the page shown an underline, and the meeting page's small button min-h-11; the board entries again when each seat's Message link and the open seat's Contact link took min-h-11, and the bylaws entries when Read more took min-h-11; the note is on this line so no entry's line moves. The About entries were made again on Thursday, December 3, 2026, when their words came to say US Chess, never USCF. The board, bylaws and minutes entries were made again for the last small targets on the board pages: a document's Edit and Delete icons named, 44 pixels and beside its open and close button, the Add, Save and Cancel buttons, the Write and Upload tabs, the Download link, the photo controls and Contact us min-h-11, and every text field h-11. The about, board, bylaws and minutes entries were made again on Friday, December 4, 2026, when their words lost their long and short dashes (the About page keeping the LCA's own "we") and a document's date came to carry its weekday. The board entries were made again on Friday, December 4, 2026, when boardBios was turned on: a visitor's page features the first officer in a seat with a large photo and their short bio and draws every other officer and every representative as a square photo of one size, each role in bold capitals above the name, and an admin's seat card gains a box for the bio of each holder or of the unlinked seat. The two board admin entries were made again the same Friday, December 4, 2026, when each seat card an admin edits took an id (seat-card- and the seat's id) and tabindex -1, so the Board page list in Admin can link to it and the card itself takes the focus. The bylaws and minutes entries were made again on Tuesday, December 8, 2026, for decision 119: a Bylaws document lost its chevron, keeping Read more as its one control, and shows its first lines as plain words in full contrast; a Minutes document's preview keeps a space between blocks; and a list with no documents follows the filled lists, hidden from a visitor while another has documents. The board entries were made again the same Tuesday, December 8, 2026, for decision 119: each officer after the featured one and each representative became a card with a small square photo, the initials in light gold on navy while there is none, two to a row from a small tablet up, an odd last card running the full row. The about, board, bylaws, minutes and champions entries were made again for decision 121, when the governance side navigation and tabs took Title Case labels and State Champions as their last tab and the champions page came to be drawn inside GovLayout.

export interface DrawnToday {
  length: number
  sha256: string
}

/** Keyed by page, visitor and the newLook switch. */
export const HERITAGE_PAGES_TODAY: Record<string, DrawnToday> = {
  'about visitor newLook off': { length: 5466, sha256: '6aa06ce791ef099e473c8a2be2e8210224043f0e34b67fe17428abe8ff81bdcd' },
  'about admin newLook off': { length: 5466, sha256: '6aa06ce791ef099e473c8a2be2e8210224043f0e34b67fe17428abe8ff81bdcd' },
  'board visitor newLook off': { length: 11474, sha256: 'a6430cdd296ed70f19646ac80e7867d6d2c987a885259dc7fc698a0d2f72aeee' },
  'board admin newLook off': { length: 21953, sha256: '42e9f796d5738552d20d21110ec8045a07059a7791f3511b02f5b718822edbad' },
  'bylaws visitor newLook off': { length: 6139, sha256: '7d8ba48d54fefa724f518518a683cb18622cc2b89641204c486a3611ee4a250c' },
  'bylaws admin newLook off': { length: 11442, sha256: '3653c694dace63db4eb64e3758cf6aaeafa7d82bfdd75a3a4b2f6486deceffc1' },
  'minutes visitor newLook off': { length: 5639, sha256: '0e767df1d66302c5296fe6dafc4ab6c7cacbd75052be2b6efd6c83d757a2c0fd' },
  'minutes admin newLook off': { length: 10927, sha256: '699b54f48bcd7c6949caf2ea99221de5f834f4d55b1b6075d94dcd064d1885f9' },
  'meeting visitor newLook off': { length: 6893, sha256: '26eb3b727d328b67875fc24a2037fe9324e03a9557ec652dc9678e49ae7a9471' },
  'meeting admin newLook off': { length: 6893, sha256: '26eb3b727d328b67875fc24a2037fe9324e03a9557ec652dc9678e49ae7a9471' },
  'champions visitor newLook off': { length: 14140, sha256: '17b7ff63160e6cd3ea248db27a33323c8900cfba7996fab108ea9f8bb71e7d17' },
  'champions admin newLook off': { length: 14140, sha256: '17b7ff63160e6cd3ea248db27a33323c8900cfba7996fab108ea9f8bb71e7d17' },
  'about visitor newLook on': { length: 5716, sha256: 'e93b20791198591d88c2d7ba55990873c3c9df548d2be8dcf286d9ddb3b2405f' },
  'about admin newLook on': { length: 5716, sha256: 'e93b20791198591d88c2d7ba55990873c3c9df548d2be8dcf286d9ddb3b2405f' },
  'board visitor newLook on': { length: 11474, sha256: 'a6430cdd296ed70f19646ac80e7867d6d2c987a885259dc7fc698a0d2f72aeee' },
  'board admin newLook on': { length: 21953, sha256: '42e9f796d5738552d20d21110ec8045a07059a7791f3511b02f5b718822edbad' },
  'bylaws visitor newLook on': { length: 6139, sha256: '7d8ba48d54fefa724f518518a683cb18622cc2b89641204c486a3611ee4a250c' },
  'bylaws admin newLook on': { length: 11442, sha256: '3653c694dace63db4eb64e3758cf6aaeafa7d82bfdd75a3a4b2f6486deceffc1' },
  'minutes visitor newLook on': { length: 5639, sha256: '0e767df1d66302c5296fe6dafc4ab6c7cacbd75052be2b6efd6c83d757a2c0fd' },
  'minutes admin newLook on': { length: 10927, sha256: '699b54f48bcd7c6949caf2ea99221de5f834f4d55b1b6075d94dcd064d1885f9' },
  'meeting visitor newLook on': { length: 6893, sha256: '26eb3b727d328b67875fc24a2037fe9324e03a9557ec652dc9678e49ae7a9471' },
  'meeting admin newLook on': { length: 6893, sha256: '26eb3b727d328b67875fc24a2037fe9324e03a9557ec652dc9678e49ae7a9471' },
  'champions visitor newLook on': { length: 14140, sha256: '17b7ff63160e6cd3ea248db27a33323c8900cfba7996fab108ea9f8bb71e7d17' },
  'champions admin newLook on': { length: 14140, sha256: '17b7ff63160e6cd3ea248db27a33323c8900cfba7996fab108ea9f8bb71e7d17' },
}
