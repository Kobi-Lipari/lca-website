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
// came to be written in its short form before the name; and again with decision 119, when the two lists became tabs grouped by decade with a row of decades, the year lookup one row and a single title said by its year alone; and again when the reigning champion's card took its photo at the left edge with the count and years of titles, and the year menu and row of decades gave way to one "Jump to a decade" menu. The About entries were made again on Thursday, November 19, 2026, when the page's count of club regions went from 7 to 5 with the regions' list. The About entries were made again when its history moved to the History page. The about, board, bylaws, minutes and meeting entries were made again for the member pages' target change: the governance links gained a 44 pixel box (min-h-11), the side link of the page shown aria-current, the tab of the page shown an underline, and the meeting page's small button min-h-11; the board entries again when each seat's Message link and the open seat's Contact link took min-h-11, and the bylaws entries when Read more took min-h-11; the note is on this line so no entry's line moves. The About entries were made again on Thursday, December 3, 2026, when their words came to say US Chess, never USCF. The board, bylaws and minutes entries were made again for the last small targets on the board pages: a document's Edit and Delete icons named, 44 pixels and beside its open and close button, the Add, Save and Cancel buttons, the Write and Upload tabs, the Download link, the photo controls and Contact us min-h-11, and every text field h-11. The about, board, bylaws and minutes entries were made again on Friday, December 4, 2026, when their words lost their long and short dashes (the About page keeping the LCA's own "we") and a document's date came to carry its weekday. The board entries were made again on Friday, December 4, 2026, when boardBios was turned on: a visitor's page features the first officer in a seat with a large photo and their short bio and draws every other officer and every representative as a square photo of one size, each role in bold capitals above the name, and an admin's seat card gains a box for the bio of each holder or of the unlinked seat. The two board admin entries were made again the same Friday, December 4, 2026, when each seat card an admin edits took an id (seat-card- and the seat's id) and tabindex -1, so the Board page list in Admin can link to it and the card itself takes the focus. The bylaws and minutes entries were made again on Tuesday, December 8, 2026, for decision 119: a Bylaws document lost its chevron, keeping Read more as its one control, and shows its first lines as plain words in full contrast; a Minutes document's preview keeps a space between blocks; and a list with no documents follows the filled lists, hidden from a visitor while another has documents. The board entries were made again the same Tuesday, December 8, 2026, for decision 119: each officer after the featured one and each representative became a card with a small square photo, the initials in light gold on navy while there is none, two to a row from a small tablet up, an odd last card running the full row. The about, board, bylaws, minutes and champions entries were made again for decision 121, when the governance side navigation and tabs took Title Case labels and State Champions as their last tab and the champions page came to be drawn inside GovLayout. The about, board, bylaws, minutes, meeting and champions entries were made again for decision 123, when the governance side navigation and tabs gained an Annual Meeting tab before State Champions and the meeting page came to be drawn inside GovLayout. The meeting entries were made again when the join details left the code: the page draws its Join the meeting card with the line saying the details will be posted here, from an empty answer, in a column that holds 40rem so the footer stays below the fold as the page arrives, and with no date, time or countdown in the heading band until a start is set. The two board visitor entries were made again on Friday, December 11, 2026, when the featured officer's picture came to be drawn whole in a round frame, as the photos are stored square, and never wider than its own pixels allow, so a photo is not stretched into a blur; the initials there take the same round frame. The four board entries were made again on Monday, December 14, 2026, when every photo came to be drawn over its person's initials in a box of fixed size (one face for a photo, a photo still loading and a photo that fails), so no grey square shows and the page does not move while photos arrive. The four board entries were made again on Tuesday, December 15, 2026, when the page's heading came to read Board & Regions, as the header and the footer name it (it read Board & regional leadership). The four About entries were made again when the page's words took the size and color of the Board page's opening paragraph, "Get involved" moved above "US Chess affiliation", and the history strip (which keeps its room until the champion rows arrive) took its place under "Who we are". The two board visitor entries were made again when every officer and representative took the same card, with a 72 pixel photo and the President's first across the row. The two board visitor entries and the two admin entries were made again on Friday, December 18, 2026, for the button roles: the seat form's Add seat became a navy button and the Contact us button outline. The four About entries were made again when the page gained the "In the press" list. The About entries were made again when "In the press" gained the clipping of the founding notice, a figure with its picture and the link to the scanned page, and nothing else on the page changed.

export interface DrawnToday {
  length: number
  sha256: string
}

/** Keyed by page, visitor and the newLook switch. */
export const HERITAGE_PAGES_TODAY: Record<string, DrawnToday> = {
  'about visitor newLook off': { length: 6152, sha256: '489c0e337e65baadac2ef9f2b1c1e5d3b075dc648e94c25f48d4a68ec152fa18' },
  'about admin newLook off': { length: 6152, sha256: '489c0e337e65baadac2ef9f2b1c1e5d3b075dc648e94c25f48d4a68ec152fa18' },
  'board visitor newLook off': { length: 11448, sha256: '6f7df76c64b9189688e2b923b4e33a59186ee254453e33232c3a71642f099846' },
  'board admin newLook off': { length: 22791, sha256: 'b963cae9427d94fdb5a22d4dfa19b339e3a7ccf508cb0d7783d673f1ffc13086' },
  'bylaws visitor newLook off': { length: 6658, sha256: '01b877e4fb043617024a5bb193b914d6023ddee5b90bf5838d320a9f68d3787b' },
  'bylaws admin newLook off': { length: 11961, sha256: 'df4b1a31fb4b39aee68aae8eb43376449f77beca749a0df51af3da8193388d9b' },
  'minutes visitor newLook off': { length: 6120, sha256: 'ba021302d0ecccf246082242aaeab8d37ee40e7f6ebe1e63b624fa237ac14a7d' },
  'minutes admin newLook off': { length: 11408, sha256: '18702839ba9b7e91620e9aa99776ea7d7ec83726d8965990d69c5bd5f331950f' },
  'meeting visitor newLook off': { length: 4995, sha256: '431bb2d5ed65e58b50c264c7547e62c59fe555dde7ccc29d0c156a0af8ad0290' },
  'meeting admin newLook off': { length: 4995, sha256: '431bb2d5ed65e58b50c264c7547e62c59fe555dde7ccc29d0c156a0af8ad0290' },
  'champions visitor newLook off': { length: 14435, sha256: '7f22f732fc337db10a0f4c33cd6347feb1b7565780186d38be663c325b51dee3' },
  'champions admin newLook off': { length: 14435, sha256: '7f22f732fc337db10a0f4c33cd6347feb1b7565780186d38be663c325b51dee3' },
  'about visitor newLook on': { length: 6152, sha256: '489c0e337e65baadac2ef9f2b1c1e5d3b075dc648e94c25f48d4a68ec152fa18' },
  'about admin newLook on': { length: 6152, sha256: '489c0e337e65baadac2ef9f2b1c1e5d3b075dc648e94c25f48d4a68ec152fa18' },
  'board visitor newLook on': { length: 11448, sha256: '6f7df76c64b9189688e2b923b4e33a59186ee254453e33232c3a71642f099846' },
  'board admin newLook on': { length: 22791, sha256: 'b963cae9427d94fdb5a22d4dfa19b339e3a7ccf508cb0d7783d673f1ffc13086' },
  'bylaws visitor newLook on': { length: 6658, sha256: '01b877e4fb043617024a5bb193b914d6023ddee5b90bf5838d320a9f68d3787b' },
  'bylaws admin newLook on': { length: 11961, sha256: 'df4b1a31fb4b39aee68aae8eb43376449f77beca749a0df51af3da8193388d9b' },
  'minutes visitor newLook on': { length: 6120, sha256: 'ba021302d0ecccf246082242aaeab8d37ee40e7f6ebe1e63b624fa237ac14a7d' },
  'minutes admin newLook on': { length: 11408, sha256: '18702839ba9b7e91620e9aa99776ea7d7ec83726d8965990d69c5bd5f331950f' },
  'meeting visitor newLook on': { length: 4995, sha256: '431bb2d5ed65e58b50c264c7547e62c59fe555dde7ccc29d0c156a0af8ad0290' },
  'meeting admin newLook on': { length: 4995, sha256: '431bb2d5ed65e58b50c264c7547e62c59fe555dde7ccc29d0c156a0af8ad0290' },
  'champions visitor newLook on': { length: 14435, sha256: '7f22f732fc337db10a0f4c33cd6347feb1b7565780186d38be663c325b51dee3' },
  'champions admin newLook on': { length: 14435, sha256: '7f22f732fc337db10a0f4c33cd6347feb1b7565780186d38be663c325b51dee3' },
}

// The Bylaws page's tournament rules paragraph was reworded in plain language on Monday, December 14, 2026 (house style:
// "US Chess", never the old letters; the time control, pairing and tiebreak words explained), which moved the Bylaws
// records: 6628 to 6660 and 11931 to 11963 characters.
