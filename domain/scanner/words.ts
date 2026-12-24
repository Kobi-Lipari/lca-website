// domain/scanner/words.ts
//
// The scanner's limits and the plain words its endpoints answer with (WS15),
// written once so the server's refusals and the pages that show them never
// drift apart. The pages show them only behind scanner2.

/** Scans a member may make in one Louisiana day; each page of a sheet is one scan. */
export const SCANS_PER_DAY = 20

/**
 * Paid readings one member may start in one Louisiana day. It is never handed back, so a sheet that fails or cannot be
 * read cannot be sent again and again; it leaves room over SCANS_PER_DAY for honest retries.
 */
export const READS_PER_MEMBER_PER_DAY = SCANS_PER_DAY * 2

/** Paid readings the whole site may start in one Louisiana day, never handed back. */
export const READS_PER_SITE_PER_DAY = 300

/** Pages in one upload: the front, the back and a continuation sheet. */
export const MAX_PAGES = 3

/** Days a scan's photos are kept after the scan, unless the owner keeps them with the game. */
export const PHOTO_DAYS = 30

/** Days a sheet that could not be read, and a day's count, are kept. */
export const UNREAD_SHEET_DAYS = 30

/** Minutes after which a job still reading is marked failed and its scans handed back. */
export const STUCK_MINUTES = 10

/** The 403 code of a signed-in account with no membership active today. */
export const MEMBERSHIP_REQUIRED_CODE = 'membership_required'

export const WORDS = {
  membershipRequired: 'The scanner is for LCA members. Join LCA, or renew your membership, to scan a scoresheet.',
  dailyLimit: `You've used all ${SCANS_PER_DAY} scans for today. The limit resets at midnight.`,
  tooManyTries: 'You have tried too many scans today. Please try again tomorrow.',
  siteLimit: 'The scanner has reached its limit for today. Please try again tomorrow.',
  tooManyPages: `${MAX_PAGES} of ${MAX_PAGES} pages. Scan the rest as a second game.`,
  noPhoto: 'Add a photo of your scoresheet.',
  notAPhoto: 'Expected a JPEG, PNG or WebP photo of the scoresheet.',
  photoTooLarge: 'Photo too large',
  emptyPhoto: 'Empty upload',
  scannerUnavailable: 'Scoresheet scanning is not available right now.',
  busy: 'The scanner is busy. Please try again in a minute.',
  down: 'The scanner is unavailable right now. Please try again later.',
  unreadableReply: "The scan didn't come back readable. Please try again.",
  unreadable: "We couldn't read this sheet.",
  stuck: 'The reading took too long and was stopped. Nothing was counted; please try again.',
  notYourTournamentGame: 'You can only pick a game you, or a child you look after, played.',
  notYourProfile: 'A game can only be filed under your own profile or a child you look after.',
  alreadyLinked: 'This game is already on the crosstable',
  tieFirst: 'Tie this game to its tournament game first.',
  checkFirst: 'Resolve every move marked Check this first.',
  photoNotKept: 'Photo not kept',
  notFound: 'Not found',
  directorSheetsWait: "Scanning a board's sheet for an event opens with the director's results grid.",
} as const

/**
 * Where a reading job is, as GET /api/scan/jobs/:id answers it: reading the handwriting, matching the names to the
 * pairings, ready to check, or ended without a game. Checking that every move is legal happens in the browser that
 * opens the draft, so the server has no stage for it.
 */
export type ScanStage = 'reading' | 'matching' | 'ready' | 'unreadable' | 'failed'

export const STAGE_WORDS: Record<ScanStage, string> = {
  reading: 'Reading the handwriting',
  matching: 'Matching the names to the pairings',
  ready: 'Ready to check',
  unreadable: "We couldn't read this sheet",
  failed: 'The reading stopped. Nothing was counted.',
}

/** A game's state in My games and the review, in words beside its colour. */
export type GameState = 'reading' | 'failed' | 'unreadable' | 'to_check' | 'checked'

export const GAME_STATE_WORDS: Record<GameState, string> = {
  reading: 'Reading',
  failed: 'Reading stopped',
  unreadable: "Couldn't read",
  to_check: 'Ready to check',
  checked: 'Checked',
}
