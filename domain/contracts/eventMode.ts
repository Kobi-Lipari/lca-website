// domain/contracts/eventMode.ts
// The contract of GET /api/me/event-mode (WS02 step 13): where the events the
// signed-in person is involved in stand, one item for each event that is
// inside its window, for the strip, the phone's event bar and its banner.
// The answer is brief 1.4's EventModeResponse, with the facts the words need
// that the brief's shape leaves out (recorded in REDESIGN_STATUS.md): the
// event's days and place, its status, whether every section's last round has
// a result, and the round the next start belongs to. The words themselves are
// written by domain/events/eventModeCopy.ts from these fields, on the server
// for `playersSee` and in the site for the strip, so the two never drift.
//
// Response schemas are strict, like the other contracts: a field the endpoint
// starts or stops sending fails its contract test until the schema says so.
import { z } from 'zod'
import { EVENT_PHASES } from '../events/eventMode'

/** The nine phases of domain/events/eventMode.ts, as the endpoint answers them. */
export const eventPhaseSchema = z.enum(EVENT_PHASES)

/** An instant with Louisiana's offset: "2027-06-12T10:00:00-05:00". */
export const centralInstantSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/)

/** A Louisiana calendar day, "YYYY-MM-DD". */
const dayField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

/** One person the item speaks of: the viewer's own entry, or one of their children's. */
export const eventModePlayerSchema = z.strictObject({
  memberId: z.string().min(1),
  firstName: z.string(),
  section: z.string(),
  paid: z.boolean(),
  waitlistPosition: z.number().int().min(1).optional(),
  bye: z.strictObject({ round: z.number().int().min(1), points: z.enum(['½', '1', '0']) }).optional(),
  checkedInAt: centralInstantSchema.optional(),
  // Round states (WS07): where the player sits and how the game went.
  board: z.number().int().min(1).optional(),
  color: z.enum(['white', 'black']).optional(),
  opponent: z.string().optional(),
  opponentRating: z.number().int().optional(),
  result: z.enum(['won', 'lost', 'draw']).optional(),
  /** "2½": a string so the half survives. */
  score: z.string().optional(),
})

/** What only the event's directors see: counts, never the names behind them. */
export const eventModeTdSchema = z.strictObject({
  registered: z.number().int().min(0),
  unpaid: z.number().int().min(0),
  waitlisted: z.number().int().min(0),
  checkedIn: z.number().int().min(0),
  resultsIn: z.number().int().min(0).optional(),
  resultsTotal: z.number().int().min(0).optional(),
  missingBoards: z.array(z.number().int().min(1)).optional(),
  fixits: z.array(z.strictObject({
    code: z.enum(['round_times_missing']),
    text: z.string().min(1),
    href: z.string().min(1),
  })),
})

export const eventModeItemSchema = z.strictObject({
  tournamentId: z.string().min(1),
  name: z.string().min(1),
  href: z.string().min(1),
  /** Never 'admin' on a member-created event the admin does not direct. */
  viewer: z.enum(['player', 'guardian', 'td', 'admin']),
  phase: eventPhaseSchema,
  round: z.number().int().min(1).optional(),
  roundsTotal: z.number().int().min(0),
  nextRoundStart: centralInstantSchema.optional(),
  updatedAt: centralInstantSchema,
  // The facts the words read (beyond brief 1.4's shape).
  startDate: dayField,
  endDate: dayField.nullable(),
  venue: z.string().nullable(),
  status: z.enum(['upcoming', 'active', 'completed']),
  resultsComplete: z.boolean(),
  nextRound: z.number().int().min(1).optional(),
  /** The own entry first, or one row for each child the viewer guards; none for a director or an admin. */
  players: z.array(eventModePlayerSchema),
  td: eventModeTdSchema.optional(),
  playersSee: z.string().min(1),
  /** `${tournamentId}:${phase}:${round ?? 0}`, from phaseKey. */
  key: z.string().min(1),
})

/** GET /api/me/event-mode: the events, the one whose next moment is sooner first, and how often to ask again. */
export const eventModeResponseSchema = z.strictObject({
  items: z.array(eventModeItemSchema).min(1),
  pollSeconds: z.union([z.literal(20), z.literal(300)]),
})

export type EventModePlayer = z.infer<typeof eventModePlayerSchema>
export type EventModeTd = z.infer<typeof eventModeTdSchema>
export type EventModeItem = z.infer<typeof eventModeItemSchema>
export type EventModeResponse = z.infer<typeof eventModeResponseSchema>
