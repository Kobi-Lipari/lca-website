// src/areas/scanner/captureWords.ts
//
// The words of the new scanner's page (WS15 parts 1 and 2), written once so
// the page, its states and the tests read the same text. The server's own
// refusals are WORDS in domain/scanner/words.ts. Shown only with scanner2 on,
// from when a photo is kept for 30 days beside its game, and they say so.

import { MAX_PAGES, PHOTO_DAYS, SCANS_PER_DAY, WORDS } from '@domain/scanner/words'
import { PAGES } from '@/lib/pageNames'

/** The photo line, on the page and in the How it works rail (WS15, "The words, with scanner2 on"). */
export const PHOTO_LINE = `Nothing leaves your phone until you tap Scan this sheet. Your game is saved where only you can see it, and the photo is kept for ${PHOTO_DAYS} days beside it, then deleted.`

/** Its first sentence alone, beside the Scan this sheet button. */
export const NOTHING_LEAVES = 'Nothing leaves your phone until you tap Scan this sheet.'

export const CAPTURE_WORDS = {
  title: PAGES.scanner.name,
  subtitle: 'Photograph a handwritten scoresheet. We read it in the background and save the game in My games, where only you can see it, ready to check.',

  // Signed out: today's explainer, with the rules before login.
  signedOutHeading: 'Log in to scan a scoresheet',
  signedOutBody: 'The scanner is for LCA members. Log in, take a photo of your scoresheet, and the game waits in My games for you to check.',
  membersOnly: 'Members only · log in with your LCA account',
  dailyRule: `Up to ${SCANS_PER_DAY} scans a day · each page of a sheet is one scan`,
  logIn: 'Log in to scan',
  createAccount: 'Create an account',

  // Signed in without an active membership.
  notAMemberHeading: 'The scanner is for LCA members',
  notAMemberJoin: 'Join LCA to scan your scoresheets and keep the games in My games.',
  notAMemberRenew: 'Your LCA membership has ended. Renew it to scan your scoresheets again.',
  notAMemberGames: 'Games you have already scanned stay in My games.',
  join: 'Join LCA',
  renew: 'Renew',

  loading: 'Loading…',
  emptyHeading: 'Add a photo of your scoresheet',
  emptyBody: 'One sheet per photo, taken from straight above, with every row visible. If the game runs onto the back or another sheet, you can add those pages next.',
  takePhoto: 'Take a photo',
  choosePhoto: 'Choose a photo',
  dropHere: 'Drop a photo of your scoresheet here',
  pageLimit: WORDS.tooManyPages,
  cameraUnavailable: 'Camera not available here, choose a photo instead.',
  // Today's words for a file that is not a photo.
  notAPhoto: "That file couldn't be opened as a photo. Try a JPEG or PNG.",
  dailyLimit: `You've used all ${SCANS_PER_DAY} scans for today. Reviewing and saving games already read still works.`,
  dailyLimitResets: 'The count starts again at midnight.',
  offline: 'Reading needs a connection. The photo stays on this phone until you are back online.',

  // The corner check and the photo check.
  cornerHeading: 'Is the whole grid in the frame?',
  cornerHelp: 'Move the four corners to the corners of the move grid: drag a corner, use the arrow keys, or tap a corner and then tap the spot.',
  retake: 'Retake',
  useThisPhoto: 'Use this photo',
  straightening: 'Straightening the photo…',
  checkingPhoto: 'Checking the photo…',
  blurry: 'Looks blurry. Retake?',
  dark: 'Looks dark. Retake?',
  qualityHelp: 'A sharp photo in good light reads best. Hold the phone still, straight above the sheet.',
  useAnyway: 'Use it anyway',

  // The pages, and sending them.
  nextPageHeading: 'Does the game continue on the back or another sheet?',
  nextPageBody: 'Add the next page, in order. Pages are joined into one game before the moves are checked.',
  takeNextPage: 'Photograph next page',
  chooseNextPage: 'Choose next page',
  scanThisSheet: 'Scan this sheet',
  startOver: 'Start over',
  eachPageOneScan: 'Each page counts as one of your daily scans.',
  sending: 'Sending the sheet…',
  tryAgain: 'Try again',
  nothingCounted: 'Nothing was counted.',
  sessionExpired: 'Your session has expired. Log in again to scan.',
  logInAgain: 'Log in again',
  cannotReach: "Couldn't reach the scanner. Check your connection and try again.",
  tiedGame: 'This sheet is filed under the tournament game you opened the scanner from.',
  notThisGame: 'Not this game?',

  // The reading job.
  sheetSent: 'Sheet sent',
  readingInBackground: "Reading in the background. We'll email you when it is ready to check, and it will be in My games.",
  scanNext: 'Scan the next sheet',
  openMyGames: 'Open My games',
  usualTime: 'This usually takes 10 to 30 seconds.',
  canLeave: 'You can leave this screen. The draft waits in My games.',
  stageReading: 'Reading the handwriting',
  stageMatching: 'Matching the names to the pairings',
  stageLegal: 'Checking every move is legal',
  stageLegalWhen: 'as you open the draft',
  stageDone: 'Done',
  stageNow: 'Now',
  stageNext: 'Next',
  ready: 'Ready to check',
  checkTheMoves: 'Check the moves',
  unreadable: "We couldn't read this sheet",
  nothingCountedShort: 'Nothing counted',
  tryAnotherPhoto: 'Try another photo',
  connectionLost: 'Connection lost. The reading continues and the draft waits in My games.',
  jobSessionExpired: 'Your session has expired. Log in again to see the draft in My games.',
  jobNotFound: 'This reading could not be found here. Look for the draft in My games.',
} as const

/** "17 of 20 scans left today · resets at midnight". */
export function scansLeftLine(left: number): string {
  return `${left} of ${SCANS_PER_DAY} scans left today · resets at midnight`
}

/** "2 of 3 pages · each page is one scan". */
export function pagesLine(count: number): string {
  return `${count} of ${MAX_PAGES} pages · each page is one scan`
}

/** The How it works rail with scanner2 on. */
export const HOW_IT_WORKS: ReadonlyArray<readonly [string, string]> = [
  ['Photograph the sheet', 'Flat, well lit, with the whole move grid in the frame. Check the four corners before you send it.'],
  ['We read the handwriting', "Exactly as written, mistakes included, in the background. We'll email you when it is ready."],
  ['Chess rules check every move', 'When you open the draft, unclear moves are worked out from the position and flagged for you.'],
  ['Check it in My games', 'Fix any flagged moves, then share it, save the PGN (the standard chess game file) or open it on lichess.'],
]
