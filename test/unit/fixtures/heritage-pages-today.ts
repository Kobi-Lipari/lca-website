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
// and again after K's notes on the preview of Monday, November 16, 2026,
// when a champion's wins came to run in one row across and a chess title
// came to be written in its short form before the name. The About entries were made again on Thursday, November 19, 2026, when the page's count of club regions went from 7 to 5 with the regions' list. The About and Bylaws entries were made again on Thursday, December 3, 2026, when their words came to say US Chess, never USCF.

export interface DrawnToday {
  length: number
  sha256: string
}

/** Keyed by page, visitor and the newLook switch. */
export const HERITAGE_PAGES_TODAY: Record<string, DrawnToday> = {
  'about visitor newLook off': { length: 4665, sha256: 'c2848ecdb3e1554593ee79985f1a6ad519f67cdfa14bd0147332cb91ab5caab0' },
  'about admin newLook off': { length: 4665, sha256: 'c2848ecdb3e1554593ee79985f1a6ad519f67cdfa14bd0147332cb91ab5caab0' },
  'board visitor newLook off': { length: 9282, sha256: 'f66f461d2b710f20b4f9b56d19eca95832cccb3a6a14aa0b8decae989f898d81' },
  'board admin newLook off': { length: 17365, sha256: '1128d0415ce48e16c6b884819e7e85af1750a28e9de09e6259f1748199910dba' },
  'bylaws visitor newLook off': { length: 5687, sha256: '41fa99857c5c6cbc071ff3e284b6262a414355d77512c631ceeb844a31c0a1dc' },
  'bylaws admin newLook off': { length: 10799, sha256: 'ec6d537cab0e45fe97c26363a351df68ab084ec178e629ecd17811668a3fa155' },
  'minutes visitor newLook off': { length: 4552, sha256: '3bc674efc30634f06a5efe0bdf937e301d2ac91b6ab43f07e487d33b3b2c74ec' },
  'minutes admin newLook off': { length: 9416, sha256: 'd8e67ca7439f07261faf267b01d737b64ad0f804c3b08259f899c69d2506c0e5' },
  'meeting visitor newLook off': { length: 6884, sha256: '29379c82e4bd867195c69e71ede071126ea9e3f1c104967afc16eb880c39937e' },
  'meeting admin newLook off': { length: 6884, sha256: '29379c82e4bd867195c69e71ede071126ea9e3f1c104967afc16eb880c39937e' },
  'champions visitor newLook off': { length: 10430, sha256: '8a8410b37bc482e79cc639dd818a4afdcb76e35af74be5063683c0361be337dc' },
  'champions admin newLook off': { length: 10430, sha256: '8a8410b37bc482e79cc639dd818a4afdcb76e35af74be5063683c0361be337dc' },
  'about visitor newLook on': { length: 4915, sha256: 'a26228f9027b246278975743854d58c34caaba388a6bf919b12af2ca0a0ada2c' },
  'about admin newLook on': { length: 4915, sha256: 'a26228f9027b246278975743854d58c34caaba388a6bf919b12af2ca0a0ada2c' },
  'board visitor newLook on': { length: 9282, sha256: 'f66f461d2b710f20b4f9b56d19eca95832cccb3a6a14aa0b8decae989f898d81' },
  'board admin newLook on': { length: 17365, sha256: '1128d0415ce48e16c6b884819e7e85af1750a28e9de09e6259f1748199910dba' },
  'bylaws visitor newLook on': { length: 5687, sha256: '41fa99857c5c6cbc071ff3e284b6262a414355d77512c631ceeb844a31c0a1dc' },
  'bylaws admin newLook on': { length: 10799, sha256: 'ec6d537cab0e45fe97c26363a351df68ab084ec178e629ecd17811668a3fa155' },
  'minutes visitor newLook on': { length: 4552, sha256: '3bc674efc30634f06a5efe0bdf937e301d2ac91b6ab43f07e487d33b3b2c74ec' },
  'minutes admin newLook on': { length: 9416, sha256: 'd8e67ca7439f07261faf267b01d737b64ad0f804c3b08259f899c69d2506c0e5' },
  'meeting visitor newLook on': { length: 6884, sha256: '29379c82e4bd867195c69e71ede071126ea9e3f1c104967afc16eb880c39937e' },
  'meeting admin newLook on': { length: 6884, sha256: '29379c82e4bd867195c69e71ede071126ea9e3f1c104967afc16eb880c39937e' },
  'champions visitor newLook on': { length: 10430, sha256: '8a8410b37bc482e79cc639dd818a4afdcb76e35af74be5063683c0361be337dc' },
  'champions admin newLook on': { length: 10430, sha256: '8a8410b37bc482e79cc639dd818a4afdcb76e35af74be5063683c0361be337dc' },
}
