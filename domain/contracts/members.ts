// domain/contracts/members.ts
//
// The contract of Admin's "Add past members" (decision 103).
//
// POST /api/admin/members/import (importPastMembers) takes one run's id and
// at most 25 pieces of text as the person gave them; the server decides what
// is an address. The answer is six counts and nothing else: never an
// address, an id or a name.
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
