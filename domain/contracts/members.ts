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

/**
 * GET /api/admin/members, read a page at a time (the paging plan's first and second parts): asked with any of
 * `filter`, `q`, `limit`, `offset`, `match` or `emails`. Without them the answer is today's, every member who is not a
 * guest in one list.
 * With a search, the filter is not used: a search looks across every member, as the Members tab does.
 */
export const MEMBERS_PAGE_DEFAULT = 100
export const MEMBERS_PAGE_MAX = 200
export const MEMBERS_SEARCH_MAX = 100

export const membersFilterSchema = z.enum(['active', 'all', 'unclaimed'])

/** The most addresses `emails` asks for at once (the mail gate's size). */
export const MEMBERS_EMAILS_MAX = 90

/** A comma list as the query carries it: its pieces trimmed, empty ones left out, at most `max` of them. */
const commaList = (max: number) => z.string().transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean)).pipe(z.array(z.string().max(320)).max(max))

export const adminMembersQuerySchema = z.looseObject({
  filter: membersFilterSchema.optional(),
  // Trimmed first, as the Members tab trims what is typed, so spaces around the words never count against the cap.
  q: z.string().trim().max(MEMBERS_SEARCH_MAX).optional(),
  limit: z.coerce.number().int().min(1).max(MEMBERS_PAGE_MAX).optional(),
  offset: z.coerce.number().int().min(0).optional(),
  // Where a search looks: the name, email and US Chess ID (the Members tab), or the name and email alone (the pickers).
  match: z.enum(['all', 'name-email']).optional(),
  // Members by their address, the case set aside: the Email page's typed addresses.
  emails: commaList(MEMBERS_EMAILS_MAX).optional(),
})

/**
 * One member as the list answers. An LCA admin or an observer is sent the member's whole row with the club's name;
 * any other reader the directory allows is sent these six columns alone, which the role safety cases hold.
 */
const adminMemberRowSchema = z.looseObject({
  id: z.string(),
  full_name: z.string(),
  email: z.string(),
  uscf_id: z.string().nullable(),
  membership_status: z.string(),
  membership_expiry: z.string().nullable(),
})

/** Today's answer: every member who is not a guest, by name. */
export const adminMembersListResponseSchema = z.strictObject({
  members: z.array(adminMemberRowSchema),
})

/**
 * A page: its members by name, then id; `total` the members the filter or search matches; `all` every member who
 * is not a guest; `unclaimed` those with no name yet; `nextOffset` where the next page starts, null on the last.
 */
export const adminMembersPageResponseSchema = z.strictObject({
  members: z.array(adminMemberRowSchema),
  total: count,
  all: count,
  unclaimed: count,
  nextOffset: count.nullable(),
})

/**
 * GET /api/admin/members?find=: one person looked up by name, by the people who may not read the list. The fewest
 * letters, and the most people answered.
 */
export const MEMBERS_FIND_MIN = 3
export const MEMBERS_FIND_CAP = 8

export const memberFoundSchema = z.strictObject({
  id: z.string(),
  full_name: z.string(),
  uscf_id: z.string().nullable(),
  membership_status: z.string(),
  membership_expiry: z.string().nullable(),
})

/** `more` is true when more people match than were answered. */
export const adminMembersFindResponseSchema = z.strictObject({
  members: z.array(memberFoundSchema),
  more: z.boolean(),
})

export const adminMembersResponseSchema = adminMembersPageResponseSchema.or(adminMembersListResponseSchema).or(adminMembersFindResponseSchema)

export type MembersFilter = z.infer<typeof membersFilterSchema>
export type AdminMembersQuery = z.infer<typeof adminMembersQuerySchema>
export type AdminMembersPageResponse = z.infer<typeof adminMembersPageResponseSchema>
export type MemberFound = z.infer<typeof memberFoundSchema>
export type AdminMembersFindResponse = z.infer<typeof adminMembersFindResponseSchema>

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

/** GET /api/admin/members/uscf-names: a member whose name and US Chess's name for their ID do not go together. */
export const uscfNameMemberSchema = z.strictObject({
  id: z.string(),
  fullName: z.string(),
  email: z.string(),
  uscfId: z.string(),
  /** The name US Chess has for the ID, or null when it knows no such ID. */
  uscfName: z.string().nullable(),
  /** When the ID was saved, UTC. */
  savedAt: z.string(),
  /** The parent whose account the member is a child of, or null. */
  guardian: z.string().nullable(),
})
export const uscfNamesResponseSchema = z.strictObject({ total: count, members: z.array(uscfNameMemberSchema) })

/** POST /api/admin/members/uscf-names: an admin found this member and this ID to go together. */
export const uscfNameFineRequestSchema = z.object({
  memberId: z.string('Name the member.').min(1, 'Name the member.').max(200, 'Name the member.'),
  uscfId: z.string('Give the US Chess ID.').min(1, 'Give the US Chess ID.').max(20, 'Give the US Chess ID.'),
})
export const uscfNameFineResponseSchema = z.strictObject({ ok: z.literal(true) })

export type UscfNameMember = z.infer<typeof uscfNameMemberSchema>
export type UscfNamesResponse = z.infer<typeof uscfNamesResponseSchema>
export type NameCheckMember = z.infer<typeof nameCheckMemberSchema>
export type NameChecksResponse = z.infer<typeof nameChecksResponseSchema>
export type NamesSplitRequest = z.infer<typeof namesSplitRequestSchema>
export type NamesSplitResponse = z.infer<typeof namesSplitResponseSchema>

/** PATCH /api/admin/members/[id]: an LCA admin changes a member's sign-in email. */
export const changeMemberEmailRequestSchema = z.object({
  email: z.string('Enter a whole email address.'),
  currentEmail: z.string('Send the address the page showed.'),
})

/** The answer: the new address, whether each notice went, and whether the activity log line was written. */
export const changeMemberEmailResponseSchema = z.strictObject({
  email: z.string(),
  notified: z.strictObject({ old: z.boolean(), new: z.boolean() }),
  recorded: z.boolean(),
})
