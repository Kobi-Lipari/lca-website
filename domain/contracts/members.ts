// domain/contracts/members.ts
//
// The contract of Admin's "Add past members" (decision 103).
//
// POST /api/admin/members/import (importPastMembers) takes one run's id and
// at most 25 pieces of text as the person gave them; the server decides what
// is an address. The answer is six counts and nothing else: never an
// address, an id or a name.
//
// And of Admin's "Names to check" (behind nameParts). GET
// /api/admin/members/names (adminGetNameChecks) answers the counts and up to
// NAME_CHECK_PAGE members whose first and last name are a guess to check.
// POST /api/admin/members/names (adminSplitNames) is one request of the
// step that splits the names stored before the parts existed: it takes the
// run's id and where the last request stopped, and answers its counts and
// where the next starts. A name is confirmed or fixed through PATCH
// /api/admin/members/[id]/name with firstName and lastName.
import { z } from 'zod'
import { PAST_MEMBER_ADDRESS_MAX, PAST_MEMBERS_PER_REQUEST } from '../members/pastMember'

/** A run's id as the page makes one: 16 to 64 letters, digits and hyphens. */
const RUN_ID = /^[A-Za-z0-9-]{16,64}$/

const count = z.number().int().nonnegative()

/** POST /api/admin/members/import. */
export const memberImportRequestSchema = z.object({
  runId: z.string('Give the run an id.').regex(RUN_ID, 'The run id is not one the page makes.'),
  addresses: z
    .array(z.string('Each address is text.').max(PAST_MEMBER_ADDRESS_MAX, `Each piece is at most ${PAST_MEMBER_ADDRESS_MAX} characters.`), 'Send a list of addresses.')
    .min(1, 'Send at least one address.')
    .max(PAST_MEMBERS_PER_REQUEST, `Send at most ${PAST_MEMBERS_PER_REQUEST} addresses at a time.`),
})

/** The answer: the counts of this request alone. */
export const memberImportResponseSchema = z.strictObject({
  added: count,
  already: count,
  signInOnly: count,
  doNotSend: count,
  notAddress: count,
  failed: count,
})

export type MemberImportRequest = z.infer<typeof memberImportRequestSchema>
export type MemberImportResponse = z.infer<typeof memberImportResponseSchema>

/** GET /api/admin/members/names: one member whose name is a guess to check. */
export const nameCheckMemberSchema = z.strictObject({
  id: z.string(),
  /** The name as one line, as it is stored now. */
  fullName: z.string(),
  /** The guess. */
  firstName: z.string(),
  lastName: z.string(),
  email: z.string(),
  /** A walk-in player, entered at an event's door, with no account. */
  walkIn: z.boolean(),
  /** Why the rules could only guess (NameDoubt), recomputed from the stored line. */
  doubts: z.array(z.string()),
})

/** The answer: how many names are to check and how many are not split yet, and the first of those to check, by last name. */
export const nameChecksResponseSchema = z.strictObject({
  toCheck: count,
  notSplit: count,
  members: z.array(nameCheckMemberSchema),
})

/** POST /api/admin/members/names: one request of the split step. */
export const namesSplitRequestSchema = z.object({
  runId: z.string('Give the run an id.').regex(RUN_ID, 'The run id is not one the page makes.'),
  /** Where the last request of the run stopped: the id it answered as next. Left out for the first. */
  after: z.string('Where to go on from is text.').max(200, 'Where to go on from is too long.').optional(),
})

/** The answer: this request's counts, and where the next starts, or null when every stored name has been read. */
export const namesSplitResponseSchema = z.strictObject({
  sure: count,
  toCheck: count,
  next: z.string().nullable(),
})

export type NameCheckMember = z.infer<typeof nameCheckMemberSchema>
export type NameChecksResponse = z.infer<typeof nameChecksResponseSchema>
export type NamesSplitRequest = z.infer<typeof namesSplitRequestSchema>
export type NamesSplitResponse = z.infer<typeof namesSplitResponseSchema>
