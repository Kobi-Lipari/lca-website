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
// came to be written in its short form before the name. The About entries were made again on Thursday, November 19, 2026, when the page's count of club regions went from 7 to 5 with the regions' list. The about, board, bylaws, minutes and meeting entries were made again for the member pages' target change: the governance links gained a 44 pixel box (min-h-11), the side link of the page shown aria-current, the tab of the page shown an underline, and the meeting page's small button min-h-11; the board entries again when each seat's Message link and the open seat's Contact link took min-h-11, and the bylaws entries when Read more took min-h-11; the note is on this line so no entry's line moves. The About entries were made again on Thursday, December 3, 2026, when their words came to say US Chess, never USCF.

export interface DrawnToday {
  length: number
  sha256: string
}

/** Keyed by page, visitor and the newLook switch. */
export const HERITAGE_PAGES_TODAY: Record<string, DrawnToday> = {
  'about visitor newLook off': { length: 4947, sha256: 'e6dc70bbe23930f61e4bd2de654316ebb3afbcbfd2219500795bddd59563687b' },
  'about admin newLook off': { length: 4947, sha256: 'e6dc70bbe23930f61e4bd2de654316ebb3afbcbfd2219500795bddd59563687b' },
  'board visitor newLook off': { length: 9600, sha256: '6cc76fccf07d2addab792cf2056357e2ca3a1d8ef6c04aba4a52b82e0a562daf' },
  'board admin newLook off': { length: 17647, sha256: '278a865b3107bd089fe443d58545145497bfeec4f4776bb21dff026a0bee12b9' },
  'bylaws visitor newLook off': { length: 5995, sha256: '84fe6af4c04b27b8fac39de257a81385e392ff8eeade927ae8973608c60dc2ef' },
  'bylaws admin newLook off': { length: 11107, sha256: 'dbcfeb8710939dd5dbe61cfb379e74631b5d173c64e8af89f884381c4234839b' },
  'minutes visitor newLook off': { length: 4834, sha256: 'cd07370891deff9006af04c4d88afe83a98c5200e122cc7fd0fee8a47d9d6cd0' },
  'minutes admin newLook off': { length: 9698, sha256: '885a9f3ab3edc15f4ba1ff0b3a6ef018387cbff56c1066222694bff43805eb5b' },
  'meeting visitor newLook off': { length: 6893, sha256: '26eb3b727d328b67875fc24a2037fe9324e03a9557ec652dc9678e49ae7a9471' },
  'meeting admin newLook off': { length: 6893, sha256: '26eb3b727d328b67875fc24a2037fe9324e03a9557ec652dc9678e49ae7a9471' },
  'champions visitor newLook off': { length: 10430, sha256: '8a8410b37bc482e79cc639dd818a4afdcb76e35af74be5063683c0361be337dc' },
  'champions admin newLook off': { length: 10430, sha256: '8a8410b37bc482e79cc639dd818a4afdcb76e35af74be5063683c0361be337dc' },
  'about visitor newLook on': { length: 5197, sha256: 'd6cd044b2104d3d28ecfe26304e4691cde54bcb8a998d27b55706f58e4993f51' },
  'about admin newLook on': { length: 5197, sha256: 'd6cd044b2104d3d28ecfe26304e4691cde54bcb8a998d27b55706f58e4993f51' },
  'board visitor newLook on': { length: 9600, sha256: '6cc76fccf07d2addab792cf2056357e2ca3a1d8ef6c04aba4a52b82e0a562daf' },
  'board admin newLook on': { length: 17647, sha256: '278a865b3107bd089fe443d58545145497bfeec4f4776bb21dff026a0bee12b9' },
  'bylaws visitor newLook on': { length: 5995, sha256: '84fe6af4c04b27b8fac39de257a81385e392ff8eeade927ae8973608c60dc2ef' },
  'bylaws admin newLook on': { length: 11107, sha256: 'dbcfeb8710939dd5dbe61cfb379e74631b5d173c64e8af89f884381c4234839b' },
  'minutes visitor newLook on': { length: 4834, sha256: 'cd07370891deff9006af04c4d88afe83a98c5200e122cc7fd0fee8a47d9d6cd0' },
  'minutes admin newLook on': { length: 9698, sha256: '885a9f3ab3edc15f4ba1ff0b3a6ef018387cbff56c1066222694bff43805eb5b' },
  'meeting visitor newLook on': { length: 6893, sha256: '26eb3b727d328b67875fc24a2037fe9324e03a9557ec652dc9678e49ae7a9471' },
  'meeting admin newLook on': { length: 6893, sha256: '26eb3b727d328b67875fc24a2037fe9324e03a9557ec652dc9678e49ae7a9471' },
  'champions visitor newLook on': { length: 10430, sha256: '8a8410b37bc482e79cc639dd818a4afdcb76e35af74be5063683c0361be337dc' },
  'champions admin newLook on': { length: 10430, sha256: '8a8410b37bc482e79cc639dd818a4afdcb76e35af74be5063683c0361be337dc' },
}
