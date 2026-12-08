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
// came to be written in its short form before the name; and again with decision 119, when the two lists became tabs grouped by decade with a row of decades, the year lookup one row and a single title said by its year alone. The About entries were made again on Thursday, November 19, 2026, when the page's count of club regions went from 7 to 5 with the regions' list. The about, board, bylaws, minutes and meeting entries were made again for the member pages' target change: the governance links gained a 44 pixel box (min-h-11), the side link of the page shown aria-current, the tab of the page shown an underline, and the meeting page's small button min-h-11; the board entries again when each seat's Message link and the open seat's Contact link took min-h-11, and the bylaws entries when Read more took min-h-11; the note is on this line so no entry's line moves. The About entries were made again on Thursday, December 3, 2026, when their words came to say US Chess, never USCF. The board, bylaws and minutes entries were made again for the last small targets on the board pages: a document's Edit and Delete icons named, 44 pixels and beside its open and close button, the Add, Save and Cancel buttons, the Write and Upload tabs, the Download link, the photo controls and Contact us min-h-11, and every text field h-11. The about, board, bylaws and minutes entries were made again on Friday, December 4, 2026, when their words lost their long and short dashes (the About page keeping the LCA's own "we") and a document's date came to carry its weekday. The board entries were made again on Friday, December 4, 2026, when boardBios was turned on: a visitor's page features the first officer in a seat with a large photo and their short bio and draws every other officer and every representative as a square photo of one size, each role in bold capitals above the name, and an admin's seat card gains a box for the bio of each holder or of the unlinked seat. The two board admin entries were made again the same Friday, December 4, 2026, when each seat card an admin edits took an id (seat-card- and the seat's id) and tabindex -1, so the Board page list in Admin can link to it and the card itself takes the focus.

export interface DrawnToday {
  length: number
  sha256: string
}

/** Keyed by page, visitor and the newLook switch. */
export const HERITAGE_PAGES_TODAY: Record<string, DrawnToday> = {
  'about visitor newLook off': { length: 4971, sha256: '36be1f9998312b9e4700643f3575a42dbff76b6cdf54ee1fe14c2e40a4ff24c7' },
  'about admin newLook off': { length: 4971, sha256: '36be1f9998312b9e4700643f3575a42dbff76b6cdf54ee1fe14c2e40a4ff24c7' },
  'board visitor newLook off': { length: 10534, sha256: '5ee77cbf170cd99b6060ecc3595213d68e6501edc28c9aab09f1770c6f0b679b' },
  'board admin newLook off': { length: 21230, sha256: 'f18e9365451148775d9ad23cf354af2f7540fe9892f595be0006ef792de6cfc6' },
  'bylaws visitor newLook off': { length: 6001, sha256: 'cd482f11d3f162ac528c3bb83af9bce9b9450cced5a479ec1aeade4414790403' },
  'bylaws admin newLook off': { length: 11324, sha256: 'e86782761f713ff930736d18deadb6ad6d496a3eb76b2e9dbac4abe5e4a20ff9' },
  'minutes visitor newLook off': { length: 4846, sha256: '7a3a1a08f088e8aaa6781bb062b8e3e6fe6585f8b6bc6105ad133b281a5067f0' },
  'minutes admin newLook off': { length: 10134, sha256: '0e2f7b9dc70199f18b9bfcf144396e255e010efdc1120c6112fe6a21cd66fb79' },
  'meeting visitor newLook off': { length: 6893, sha256: '26eb3b727d328b67875fc24a2037fe9324e03a9557ec652dc9678e49ae7a9471' },
  'meeting admin newLook off': { length: 6893, sha256: '26eb3b727d328b67875fc24a2037fe9324e03a9557ec652dc9678e49ae7a9471' },
  'champions visitor newLook off': { length: 11095, sha256: 'bd158a2ed859e692d50694b8956577338cf59490cba33075028b435c8f3e3966' },
  'champions admin newLook off': { length: 11095, sha256: 'bd158a2ed859e692d50694b8956577338cf59490cba33075028b435c8f3e3966' },
  'about visitor newLook on': { length: 5221, sha256: 'daa090928ca8535b7f342ab42d1a60b66a7de80d87cca792bc2b28df50fb3bc3' },
  'about admin newLook on': { length: 5221, sha256: 'daa090928ca8535b7f342ab42d1a60b66a7de80d87cca792bc2b28df50fb3bc3' },
  'board visitor newLook on': { length: 10534, sha256: '5ee77cbf170cd99b6060ecc3595213d68e6501edc28c9aab09f1770c6f0b679b' },
  'board admin newLook on': { length: 21230, sha256: 'f18e9365451148775d9ad23cf354af2f7540fe9892f595be0006ef792de6cfc6' },
  'bylaws visitor newLook on': { length: 6001, sha256: 'cd482f11d3f162ac528c3bb83af9bce9b9450cced5a479ec1aeade4414790403' },
  'bylaws admin newLook on': { length: 11324, sha256: 'e86782761f713ff930736d18deadb6ad6d496a3eb76b2e9dbac4abe5e4a20ff9' },
  'minutes visitor newLook on': { length: 4846, sha256: '7a3a1a08f088e8aaa6781bb062b8e3e6fe6585f8b6bc6105ad133b281a5067f0' },
  'minutes admin newLook on': { length: 10134, sha256: '0e2f7b9dc70199f18b9bfcf144396e255e010efdc1120c6112fe6a21cd66fb79' },
  'meeting visitor newLook on': { length: 6893, sha256: '26eb3b727d328b67875fc24a2037fe9324e03a9557ec652dc9678e49ae7a9471' },
  'meeting admin newLook on': { length: 6893, sha256: '26eb3b727d328b67875fc24a2037fe9324e03a9557ec652dc9678e49ae7a9471' },
  'champions visitor newLook on': { length: 11095, sha256: 'bd158a2ed859e692d50694b8956577338cf59490cba33075028b435c8f3e3966' },
  'champions admin newLook on': { length: 11095, sha256: 'bd158a2ed859e692d50694b8956577338cf59490cba33075028b435c8f3e3966' },
}
