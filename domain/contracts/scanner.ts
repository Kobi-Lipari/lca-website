// domain/contracts/scanner.ts
// The contracts of the scanner's endpoints (WS15, Scanner 2.0):
// - POST /api/scan/jobs, an upload of 1 to 3 photos as a form, answered 202
//   at once while the pages are read in the background;
// - GET /api/scan/jobs/:id, where that reading is, for the person who
//   started it;
// - GET /api/me/games, the caller's games and those of the children they
//   look after, grouped by tournament, then the games outside tournaments;
// - GET /api/me/tournament-games, every tournament game the caller or a
//   child they look after has played or is playing, for the picker;
// - GET, PATCH and DELETE /api/games/:id, one game, for its owner and the
//   owner's guardians alone;
// - GET /api/games/shared/:slug, a game its owner shares by link, read only;
// - PUT /api/me/children/:id/game-sharing, a guardian's OK to share a
//   junior's games;
// - GET /api/tournaments/:id/scanned-games, the games linked from an event's
//   crosstable;
// - POST /api/admin/tournaments/:id/scanned-games/:scannedGameId/unlink, a
//   director or an LCA admin taking a game off their event's crosstable.
//
// GET /api/games/:id/photos/:page answers with the photo itself and is on the
// coverage test's excluded list. Responses are strict; requests are loose,
// as every request schema is.
import { z } from 'zod'
import { idSchema, isoDateSchema, storedTimestampSchema } from './common'

/** The fields of the upload form beside its photos ("photos", 1 to 3 files). Only a player's own sheet is taken yet. */
export const scanJobFormSchema = z.looseObject({
  gameId: idSchema.optional(),
  kind: z.literal('player').optional(),
})

/** POST /api/scan/jobs (202): the job, its draft games and what is left of the day's 20. */
export const scanJobCreatedResponseSchema = z.strictObject({
  jobId: idSchema,
  gameIds: z.array(idSchema),
  scansLeftToday: z.number().int().min(0),
})

/** The 429 at the day's limit, with what is left (0, or fewer than the sheet's pages). */
export const scanLimitBodySchema = z.strictObject({
  error: z.string(),
  scansLeftToday: z.number().int().min(0),
})

/** The 403 for a signed-in account with no membership active today. */
export const membershipRequiredBodySchema = z.strictObject({
  error: z.string(),
  code: z.literal('membership_required'),
})

export const scanJobStatusSchema = z.enum(['reading', 'read', 'unreadable', 'failed'])
export const scanStageSchema = z.enum(['reading', 'matching', 'ready', 'unreadable', 'failed'])

/** GET /api/scan/jobs/:id: the job's state, its stage (STAGE_WORDS in domain/scanner/words.ts), its notes and games. */
export const scanJobStateResponseSchema = z.strictObject({
  status: scanJobStatusSchema,
  stage: scanStageSchema,
  notes: z.array(z.string()),
  gameIds: z.array(idSchema),
})

export const gameStateSchema = z.enum(['reading', 'failed', 'unreadable', 'to_check', 'checked'])
export const scannedResultSchema = z.enum(['1-0', '0-1', '1/2-1/2', '*'])

/** One game as My games lists it and every answer about a game starts from. */
export const scannedGameSummarySchema = z.strictObject({
  id: idSchema,
  /** The profile whose game it is: the caller's own or a child's they look after. */
  memberId: idSchema,
  state: gameStateSchema,
  flagsOpen: z.number().int().min(0).nullable(),
  whiteName: z.string().nullable(),
  blackName: z.string().nullable(),
  whiteRating: z.number().int().nullable(),
  blackRating: z.number().int().nullable(),
  eventName: z.string().nullable(),
  section: z.string().nullable(),
  round: z.number().int().nullable(),
  board: z.number().int().nullable(),
  playedOn: isoDateSchema.nullable(),
  result: scannedResultSchema.nullable(),
  finalFen: z.string().nullable(),
  moveCount: z.number().int().nullable(),
  /** The tournament game it is tied to (private until linked). */
  tournamentGameId: idSchema.nullable(),
  /** On its event's crosstable. */
  linked: z.boolean(),
  /** Anyone with the link. */
  shared: z.boolean(),
  /** The owner keeps the photo with the game. */
  photoKept: z.boolean(),
  /** A photo can still be opened. */
  photoAvailable: z.boolean(),
  /** The Louisiana day the photo is deleted unless kept; null once kept or gone. */
  photoDeletesOn: isoDateSchema.nullable(),
  createdAt: storedTimestampSchema,
})

/** GET, and PATCH, of /api/games/:id: the game with its reading, fixes and details. */
export const scannedGameDetailSchema = scannedGameSummarySchema.extend({
  jobId: idSchema,
  pages: z.number().int().min(1).max(3),
  stage: scanStageSchema,
  /** Each page's reading exactly as written (a RawScan per page), or null while reading. */
  reading: z.array(z.unknown()).nullable(),
  notes: z.array(z.string()),
  /** The owner's fixes in order, as the browser sent them. */
  fixes: z.array(z.unknown()).nullable(),
  pgn: z.string().nullable(),
  shareSlug: z.string().nullable(),
  linkedAt: storedTimestampSchema.nullable(),
  hiddenByOpponent: z.boolean(),
  /** The profile has a guardian (D15's test), so sharing it needs a guardian's OK. */
  junior: z.boolean(),
  sharingAllowed: z.boolean(),
  sheetResult: z.enum(['1-0', '0-1', '1/2-1/2']).nullable(),
  /** "This looks like Priya's game": the profile the names on the sheet point to. */
  suggestedMemberId: idSchema.nullable(),
  /** The tournament game the reading matched the sheet to, for the owner to confirm. */
  suggestedGameId: idSchema.nullable(),
})

export const scannedGameResponseSchema = z.strictObject({ game: scannedGameDetailSchema })

/** The details Edit game details changes. */
export const scannedGameDetailsSchema = z.looseObject({
  whiteName: z.string().trim().max(100).nullable().optional(),
  blackName: z.string().trim().max(100).nullable().optional(),
  whiteRating: z.number().int().min(0).max(3500).nullable().optional(),
  blackRating: z.number().int().min(0).max(3500).nullable().optional(),
  eventName: z.string().trim().max(150).nullable().optional(),
  section: z.string().trim().max(100).nullable().optional(),
  round: z.number().int().min(1).max(999).nullable().optional(),
  board: z.number().int().min(1).max(9999).nullable().optional(),
  playedOn: isoDateSchema.nullable().optional(),
  result: scannedResultSchema.nullable().optional(),
})

/** PATCH /api/games/:id: any of these, each changed only when sent. */
export const scannedGamePatchRequestSchema = z.looseObject({
  fixes: z.array(z.unknown()).max(1000).nullable().optional(),
  flagsOpen: z.number().int().min(0).max(1000).optional(),
  details: scannedGameDetailsSchema.optional(),
  /** Whose game: the caller's own profile or a child they look after. */
  memberId: idSchema.optional(),
  keepPhoto: z.boolean().optional(),
  /** false removes the game and its photo, after any export. */
  keepInMyGames: z.boolean().optional(),
  /** Anyone with the link: on makes a new link, off stops it. */
  shared: z.boolean().optional(),
  /** The tournament game it is; null unties it. */
  tournamentGameId: idSchema.nullable().optional(),
  /** On its event's crosstable. */
  linked: z.boolean().optional(),
  /** Written once no move is left to check, and only when it replays as legal moves. */
  pgn: z.string().max(20_000).optional(),
})

/** PATCH with keepInMyGames false, and DELETE: the game is gone. */
export const scannedGameRemovedResponseSchema = z.strictObject({ removed: z.literal(true), id: idSchema })

export const scannedGamePatchResponseSchema = z.union([scannedGameResponseSchema, scannedGameRemovedResponseSchema])

/** One slot of a tournament card: a round of the player's section, with its pairing and the game scanned for it. */
export const myGamesSlotSchema = z.strictObject({
  round: z.number().int().min(1),
  tournamentGameId: idSchema.nullable(),
  board: z.number().int().nullable(),
  colour: z.enum(['white', 'black']).nullable(),
  opponentName: z.string().nullable(),
  /** The crosstable's result for the game, as stored ('1-0', 'pending', 'bye' ...), or null with no pairing. */
  result: z.string().nullable(),
  /** The scanned game tied to this round, if any. */
  gameId: idSchema.nullable(),
})

export const myGamesTournamentSchema = z.strictObject({
  tournamentId: idSchema,
  name: z.string(),
  startDate: isoDateSchema,
  endDate: isoDateSchema.nullable(),
  /** The profile whose card it is. */
  memberId: idSchema,
  section: z.string().nullable(),
  rounds: z.number().int().min(0),
  roundsScanned: z.number().int().min(0),
  slots: z.array(myGamesSlotSchema),
  games: z.array(scannedGameSummarySchema),
})

export const myGamesProfileSchema = z.strictObject({
  memberId: idSchema,
  /** The first name, as the chips show it. */
  name: z.string(),
  self: z.boolean(),
  junior: z.boolean(),
  sharingAllowed: z.boolean(),
})

/** GET /api/me/games. */
export const myGamesResponseSchema = z.strictObject({
  scansPerDay: z.number().int(),
  scansLeftToday: z.number().int().min(0),
  profiles: z.array(myGamesProfileSchema),
  tournaments: z.array(myGamesTournamentSchema),
  otherGames: z.array(scannedGameSummarySchema),
})

/** One tournament game in the picker. */
export const tournamentGameChoiceSchema = z.strictObject({
  tournamentGameId: idSchema,
  tournamentId: idSchema,
  eventName: z.string(),
  date: isoDateSchema,
  /** The date with its weekday: "Sat, Oct 24". */
  dateLabel: z.string(),
  section: z.string(),
  round: z.number().int(),
  board: z.number().int(),
  colour: z.enum(['white', 'black']),
  /** The profile that played it: the caller's own or a child's. */
  memberId: idSchema,
  opponentName: z.string().nullable(),
  result: z.string(),
  /** A scanned game is already linked from the crosstable for it. */
  linked: z.boolean(),
  /** The game being played now: the pending game of the event's latest round. */
  current: z.boolean(),
})

/** GET /api/me/tournament-games. */
export const myTournamentGamesResponseSchema = z.strictObject({
  games: z.array(tournamentGameChoiceSchema),
})

/** GET /api/games/shared/:slug: read only, never the photo. */
export const sharedGameResponseSchema = z.strictObject({
  game: z.strictObject({
    whiteName: z.string().nullable(),
    blackName: z.string().nullable(),
    eventName: z.string().nullable(),
    section: z.string().nullable(),
    round: z.number().int().nullable(),
    board: z.number().int().nullable(),
    playedOn: isoDateSchema.nullable(),
    result: scannedResultSchema.nullable(),
    pgn: z.string(),
    finalFen: z.string().nullable(),
    moveCount: z.number().int().nullable(),
  }),
})

/** PUT /api/me/children/:id/game-sharing. */
export const gameSharingRequestSchema = z.looseObject({ allowed: z.boolean() })

export const gameSharingResponseSchema = z.strictObject({
  memberId: idSchema,
  allowed: z.boolean(),
  allowedAt: storedTimestampSchema.nullable(),
  /** Share links stopped by turning it off. */
  sharesStopped: z.number().int().min(0),
  /** Games taken off a crosstable by turning it off. */
  linksRemoved: z.number().int().min(0),
})

/** One game linked from an event's crosstable. */
export const eventScannedGameSchema = z.strictObject({
  id: idSchema,
  tournamentGameId: idSchema,
  section: z.string(),
  round: z.number().int(),
  board: z.number().int(),
  whiteName: z.string().nullable(),
  blackName: z.string().nullable(),
  result: scannedResultSchema.nullable(),
  moveCount: z.number().int().nullable(),
  pgn: z.string(),
  finalFen: z.string().nullable(),
  /** Which players' rows on the results page show it: the opponent may hide it from their own row. */
  shownOn: z.strictObject({ white: z.boolean(), black: z.boolean() }),
})

/** GET /api/tournaments/:id/scanned-games. */
export const eventScannedGamesResponseSchema = z.strictObject({
  games: z.array(eventScannedGameSchema),
  keyGameId: idSchema.nullable(),
})

/** POST /api/admin/tournaments/:id/scanned-games/:scannedGameId/unlink. */
export const scannedGameUnlinkedResponseSchema = z.strictObject({ unlinked: z.literal(true), id: idSchema })

export type ScanJobCreatedResponse = z.infer<typeof scanJobCreatedResponseSchema>
export type ScanJobStateResponse = z.infer<typeof scanJobStateResponseSchema>
export type ScannedGameSummary = z.infer<typeof scannedGameSummarySchema>
export type ScannedGameDetail = z.infer<typeof scannedGameDetailSchema>
export type ScannedGamePatchRequest = z.infer<typeof scannedGamePatchRequestSchema>
export type MyGamesResponse = z.infer<typeof myGamesResponseSchema>
export type MyGamesTournament = z.infer<typeof myGamesTournamentSchema>
export type MyGamesSlot = z.infer<typeof myGamesSlotSchema>
export type TournamentGameChoice = z.infer<typeof tournamentGameChoiceSchema>
export type MyTournamentGamesResponse = z.infer<typeof myTournamentGamesResponseSchema>
export type SharedGameResponse = z.infer<typeof sharedGameResponseSchema>
export type GameSharingResponse = z.infer<typeof gameSharingResponseSchema>
export type EventScannedGame = z.infer<typeof eventScannedGameSchema>
export type EventScannedGamesResponse = z.infer<typeof eventScannedGamesResponseSchema>
