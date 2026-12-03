# WS16: keeping people who have no account (plan for decision)

Written Thursday, Dec 3, 2026, from a read of today's main. Read only: no code was changed.

## The need

LCA holds about 550 addresses of people with no account. They should keep getting the newsletter, and later the
tournament list, without being typed in at each send. If one of them ever signs up, that person should end up with one
account, not two.

## What mail already does for people who are not members

- `mail_contacts` (migration 0060) has one row per address, with a unique index on `address`. It holds the person's
  stop-all mark (`optional_off_at`) and a spam report's mark (`complained_at`). It has no link to `members`.
- `mail_list_choices` holds a contact's 'in' or 'out' on a list. `mail_do_not_send` holds dead addresses.
- A contact is matched to an account by address text only (`MEMBER_ADDRESS` in `functions/utils/mail/lists.ts`). So a
  contact whose address later appears on an account is already the same person to mail. Nothing needs linking.
- A send (`createLetterCampaign` and its helpers in `lists.ts`) makes a contact for every audience address that has none,
  then writes a recipient row for each contact with no 'out' on the list, no stop-all and no do-not-send row.
- Typed addresses (decision 85, limit 1,000 since decision 101) go through that same path. They are added to the
  audience as one JSON array (`audienceOf`), so every opt-out holds. They are not kept: each send needs them again.
- The email choices page (`functions/api/mail/preferences/[token].ts`) works from a contact, not an account. It shows
  the newsletter to an address that is in the audience, was sent one, or holds a choice. The unsubscribe link
  (`functions/api/mail/unsubscribe/[token].ts`) writes 'out' on one list for that contact, with no sign-in.
- Sign-in (`upsertMemberFromAuth`, `functions/utils/admin/members.ts`) finds a row by the sign-in's user id only. If
  none exists it inserts one. `members.email` has no unique index.

## Choice 1 (recommended): keep them as mail contacts, not accounts

An "LCA contacts" set. An admin imports the addresses once. The Review window gets a tick box beside "past members",
and the send includes the set.

What it touches:

1. Migration 0078 and `functions/db/schema.ts`: one new nullable column, `mail_contacts.lca_contact_at` (text). A
   contact with it set belongs to the set. No new table, no change to `members`. A person on the set who is already
   a member just has a contact row that the member audience also covers; the send keeps each address once.
2. `functions/utils/mail/lists.ts`: `SendChoice` gets `alsoContacts: boolean`. `audienceOf` adds one more `UNION` arm,
   `SELECT address FROM mail_contacts WHERE lca_contact_at IS NOT NULL`. Every later rule (opt-out, stop-all, do-not-send,
   once each) is already applied after the audience, so it holds with no change.
3. The stored choice of a letter sent later (`functions/utils/mail/schedule.ts`, decision 91) and the three issue
   handlers (`issue.ts`, `issue/send.ts`, `issue/schedule.ts`) carry the new flag, and the count answer includes it.
4. `domain/contracts/newsletter.ts` and `src/areas/admin/newsletter/` (`SendQuestion.tsx`, `countLine.ts`,
   `useIssue.ts`): the tick box and the count line. The same flag serves the tournament announcements (decision 86 point 6).
5. One new admin endpoint, `POST /api/admin/mail/contacts/import`, open to the same people as typed addresses (an LCA
   admin or the President seat's holder). It takes a pasted block or an uploaded .csv or .txt, trims, lowercases,
   drops text that is no address and any address on the do-not-send list, then writes in one batch with
   `INSERT ... ON CONFLICT (address) DO UPDATE SET lca_contact_at = coalesce(lca_contact_at, datetime('now'))`. It
   touches no choice, so an old opt-out is kept. It answers counts only (added, already there, refused), never addresses.
6. Tests for the audience, the import and the count. `forgetEmptyContact` must also keep a contact whose
   `lca_contact_at` is set.

Cost: small to medium. About one day of work for the column, audience arm, flag and import endpoint, and about one
more for the tick box, count line and tests. No change to sign-in, so no risk to anyone's login.

One account at sign-up: automatic. The first sign-in makes a member with that address. The contact and the member share
the address text, so the send reaches the address once, and the person's choices stay on the one contact row. The set
mark can stay or be cleared by the first sign-in; it does no harm either way.

How a person on the list leaves: every optional mail carries the signed unsubscribe link and the List-Unsubscribe
header. One click writes 'out' on that list for the contact. The email choices page, opened from the same link, lets
the person turn the tournament list on or off or stop all optional mail. The import never undoes an 'out'. A bounce or
spam report adds the address to the do-not-send list or marks the contact, and the send then skips it.

## Choice 2: sign-in claims an existing row by email (inactive accounts made ahead)

Make 550 `members` rows with `membership_status = 'none'`. At first sign-in, `upsertMemberFromAuth` looks for a row
with the same email and, if found, moves its id to the sign-in's user id (or stores the user id beside it).

What changes: sign-in gets an extra read and a write that rewrites a primary key. Every table that points at
`members.id` (registrations, tickets, notes, seats, `guardian_id`, audit logs) would need the same move, in one
batch, or the id has to become a separate column. A unique index on the lowercased email is needed first, and the
existing duplicates must be cleaned.

Risks:

- Two sign-ins with the same address (for example a password and a Google sign-in). The first would claim the row and
  the second would find it taken or make a second account. An unverified address could also claim another person's
  row. Claiming is safe only when the sign-in has confirmed the address.
- A family sharing one address. Each adult would have a pre-made row with the same email, so the claim cannot tell
  which row is whose.
- Children's rows share a guardian's address by design (migration 0036), so they must be excluded from any claim,
  and a unique index on email would break them as it stands.
- 550 rows appear in member lists, counts and reports as people with an account, which they are not.

Cost: large, and it touches the login path of every member. It also fixes only the account part, not mail, so the
send would still need a way to reach them.

## Choice 3: keep typing them in at each send (today)

No code. The limit is 1,000 per send, and the list must be pasted again for each newsletter and each tournament
announcement. It is not kept, so a later change to the list means another paste. A scheduled letter keeps its
addresses, but only for that letter. Opt-outs are kept (they sit on the contact the send makes), and sign-up gives one
account. The weak point is the repeated handling of the list by a person.

## How to import the list once a choice is made

The addresses must never be written in the repository, a commit, a test or a message.

- Choice 1: the admin opens the Newsletter page, the "LCA contacts" panel, and pastes the list or uploads the file
  from their own computer. The page sends it to the import endpoint over the signed-in connection. The answer shows
  counts only. The file stays on the admin's computer, outside the repository.
- Choices 2 and 3: the same page, using the typed-addresses box, in batches within the limit.
- Tests use made-up addresses on a reserved test domain, such as `person1@example.test`.
- The import endpoint writes a line to the admin audit log with the count and who ran it, not the addresses.

## Recommendation

Choice 1. It keeps the list once, keeps every opt-out, needs no change to sign-in, and gives one account at sign-up
because mail already matches by address. Choice 3 stays available meanwhile. Choice 2 is best left until the site
confirms sign-in addresses and gives accounts a separate id.
