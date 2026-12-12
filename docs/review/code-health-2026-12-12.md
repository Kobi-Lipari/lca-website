# Code health and risk review, December 12, 2026

Scope: the `main` branch at commit `d20e043f`. Read-only review; no source file was changed.

How it was done: every area below was read from the code, with the decisive lines opened. Each finding is marked
**verified** (the code path was read end to end) or **suspected** (it depends on something outside the repository,
such as a dashboard setting). The test suite was not run (no installed packages in the review environment), so
statements about tests come from reading them. The live site was touched with five read-only requests to look at
response headers. The production database was never queried.

Sizes: **S** is under an hour, **M** is about half a day, **L** is days.

Contents

1. [Summary for the board](#summary-for-the-board)
2. [Top 10 fixes, in order](#top-10-fixes-in-order)
3. [Questions only the association can answer](#questions-only-the-association-can-answer)
4. [Money](#1-money)
5. [Privacy and security](#2-privacy-and-security)
6. [Data](#3-data)
7. [Boot path and reliability](#4-boot-path-and-reliability)
8. [Switch readiness](#5-switch-readiness)
9. [Test health](#6-test-health)
10. [Dependencies](#7-dependencies)
11. [Public-repository hygiene](#8-public-repository-hygiene)
12. [Structure, dead code and stale documents](#9-structure-dead-code-and-stale-documents)
13. [Accessibility and performance](#10-accessibility-and-performance)
14. [What is solid](#what-is-solid)
15. [What this review did not cover](#what-this-review-did-not-cover)

---

## Summary for the board

**The site is safe to show on Saturday as it runs today.** Nothing found takes money wrongly, exposes a member's
password or payment card, or lets a stranger change data. No critical finding.

**What is solid**

- **Money.** Prices are always worked out on the server, never taken from the browser. A payment notice from the
  card processor is checked for authenticity and age, and a notice that arrives twice is recorded once.
- **Who can do what.** Every one of the 183 server endpoints was listed with its guard. No endpoint that changes
  data is missing one. A director of one event cannot act on another; a club representative cannot act on another
  club; a parent sees only their own children.
- **Server tests.** 176 of the 183 endpoints are exercised by tests that run the real code against a real
  database built from the real migrations.
- **Mass email.** The sending engine is well protected against sending the same letter twice by accident, and it
  honours unsubscribes on every path.
- **Packages.** Nothing the site ships to visitors carries a known vulnerability. The 9 remaining findings are in
  developer tools only.
- **The public repository.** No password, key or member list was found anywhere in the files or in their full
  history, on any branch.

**What worries me**

1. **The two public message forms can be used to send email to anyone** (Contact and Support). There is no limit
   on how often and no spam check, and each message sends a confirmation, in the association's name, to whatever
   address was typed. A fix is already in progress.
2. **Governing documents are stored and shown as raw web code.** An account with the observer role, which needs
   only a password, could plant a script that runs in an administrator's browser. A fix is already in progress.
3. **A short outage at the sign-in service logs members out.** The server treats "could not check" as "not signed
   in", and the page then signs the member out, possibly in the middle of a registration.
4. **Database changes go to production the moment a change is merged**, without waiting for the tests, without a
   restore point, and independently of the site deploy. If a database change fails, the new site still goes live.
5. **If the card processor's notices stop arriving, paid tournament entries stay "unpaid" and nobody is told.**
   Memberships have a second check; single and family tournament entries do not.
6. **The live tournament features are one day old on `main` and have never been run at a real event.** They are
   switched off, and should stay off on Saturday.
7. **Children's full names are public on event rosters.** The fix (first name and last initial for under-18s) is
   built, tested and switched off.
8. **Several roles that can see or email the whole membership sign in with a password alone.** This was a
   recorded decision; it is the most likely way a wrong mass email would ever go out.
9. **Nobody is alerted when the site breaks.** There is no error reporting and no uptime check, and there is no
   written runbook for deploying, rolling back, restoring data or rotating a key.
10. **The status document is out of date** (dated November 18) and contradicts the code in at least 12 places,
    and 170 test files check the wording of that document instead of the behaviour of the site.

**Before Saturday**

- Merge the two fixes in progress (message forms; governing documents).
- Send one real message through a club page's contact form on the live site, to confirm the spam check is
  configured (it is set by hand, outside the repository).
- Leave every live-tournament switch off. Run Saturday's event on the existing manage page.
- Do not add or update any package until after the weekend.
- Delete the two dangerous leftovers: the script at the repository root that empties every tournament, and the
  one-off workflow that restores the whole production database to an old date.

**After Saturday**: the rest of the top 10 below, then the switch plan in section 5.

---

## Top 10 fixes, in order

| # | Fix | Why | Size | When |
|---|---|---|---|---|
| 1 | Limit and spam-check the Contact and Support forms; cap field lengths; validate the address | Open mail relay in the association's name (2.1) | S–M | Before Saturday (in progress) |
| 2 | Clean governing-document HTML on save, as news posts already are; escape the PDF import | Stored script on the site's own origin (2.2) | S–M | Before Saturday (in progress) |
| 3 | Delete `cleanup-tournaments.sql` and the `recover-board-seats` workflow and script | One mistaken command empties or rolls back production, and the workflow publishes member rows (3.4, 7.2, 8.1) | S | Before Saturday |
| 4 | Answer 503, not 401, when the sign-in service cannot be reached; sign out only on a real refusal | A blip logs every active member out (4.1) | S–M | Week after |
| 5 | Migration workflow: take a restore point first, run the schema check after, make failure loud; batch the admin event delete | A failed migration ships anyway; an event delete can lose entries (3.1, 3.2) | M | Week after |
| 6 | Recover missed payment notices: ask the card processor about pending tournament payments on return and daily; accept every signature in the header; require "paid" for every payment type | Charged but shown unpaid, silently (1.1, 1.3, 1.6) | M | Week after |
| 7 | Turn `rosterShortNames` on | Children's full names are public today (2.6) | S | Board decision, then at once |
| 8 | Require a second factor for every role that can email or export the membership; make scoped guards ask an admin for it too | Password-only accounts reach everyone's address (2.4, 2.5, 5.3) | S | Board decision |
| 9 | Add error reporting, an uptime check, a real health check, and a one-page runbook | Today nobody knows the site is down, and recovery steps live in people's heads (4.5, 9.2) | M | Within a month |
| 10 | Replace `REDESIGN_STATUS.md` with a short current page and a decisions index; delete the 170 tests that pin its wording; add lint to CI and shard the accessibility job | Stale claims of readiness; slow and brittle tests (6.1, 6.4, 9.1) | L | Within a month |

---

## Questions only the association can answer

Payments

1. In the card processor's dashboard, which payment methods are enabled? If any delayed method (bank debit) is on,
   finding 1.3 becomes urgent.
2. Is the webhook endpoint subscribed to the expired, delayed-success and delayed-failure checkout events? The
   household checkout needs all three.
3. Do preview deployments hold test keys only? The README itself warns that previews "may already hold live keys".
4. Who reconciles the site against the card processor's records, and how often? Refunds are made by hand in the
   dashboard and the site is not told.
5. Is a membership that is paid on its last day meant to run to the same date next year, in Central time?

Sign-in and roles

6. In the sign-in project: is email confirmation required before a session is issued, and on a change of address?
   Ticket ownership rests on it (2.9).
7. Does the sign-in project have its own bot check on sign-up?
8. Was it a conscious choice that the president, the media manager, observers, auditors, club representatives and
   directors need no second factor? Is the board content with that now that they can reach every member's address?
9. Who holds each role today, and is the list reviewed when a volunteer steps down?

Privacy

10. Should under-18 entrants show as first name and last initial on public rosters (the built fix), or not at all?
11. Scholastic champions from 2009 to 2021 are named in the repository's permanent public history. Is the board
    content with that? Do the families of pictured champions know the photographs are published?
12. The meeting link, meeting number and passcode are public to anyone. Intended?
13. Should bulk email carry a postal address? US commercial email rules ask for one in promotional mail.
14. The payer's name is kept on payment records after an account is deleted. Is that stated in the privacy notice?

Operations

15. Is the Cloudflare plan free or paid? Several limits (calls per request, restore window of 7 or 30 days) depend
    on it.
16. Is HSTS set in the Cloudflare dashboard? The live site did not send the header on the requests made.
17. Is the browser maps key restricted to the site's own addresses in the provider's console?
18. Are these set in production: the spam-check keys, the mail link secret, the signing secret (on the site and on
    the worker), the bounce topic, and the reply-to address on the worker?
19. Is the `clearinghouse-sync` worker deployed, and from which copy of the code? No workflow deploys it.
20. Are the accessibility checks required before a merge? Merges on December 12 landed 4 to 56 minutes apart, which
    a two-hour required check would not allow.
21. Who is told when a workflow fails, and who can roll a deploy back at 9 PM on a Saturday?
22. Have the placeholder accounts from the first seed migration (one with the admin role) been removed from
    production?
23. Which licence does the association want on this public repository? There is none today. The chess piece set
    is GPL-licensed.

---

## 1. Money

No critical or high finding. Amounts, currency and quantity are fixed on the server; settling is idempotent.

| # | Severity | Finding | Where | Status |
|---|---|---|---|---|
| 1.1 | Medium | Single and family tournament payments are recorded by the webhook only | `functions/api/stripe/webhook.ts:91-113` | verified |
| 1.2 | Medium | A paid player can move to a dearer section and nobody is told | `functions/api/registrations/[id].ts:330-343` | verified |
| 1.3 | Medium | "Paid" is checked only for household orders | `functions/api/stripe/webhook.ts:72-78, 91-113, 131-143`; `functions/utils/stripe.ts:26-40` | suspected |
| 1.4 | Medium | No refund code, no refund or dispute handling, no payments report | `functions/api/stripe/webhook.ts:62, 149, 157`; `functions/api/registrations/[id].ts:201-204` | verified |
| 1.5 | Low–Medium | Household settle can stop between "paid" and membership activation, and retries skip it | `functions/utils/registration/householdOrders.ts:183-186, 264-322` | suspected |
| 1.6 | Low | Only the last `v1` signature in the header is compared | `functions/utils/stripe.ts:220-224` | verified |
| 1.7 | Low | The old entry routes do not enforce the membership requirement | `functions/api/registrations.ts`, `functions/api/registrations/batch.ts`; `domain/membership/requirement.ts:17-20` | verified |
| 1.8 | Low | Donation checkout has no limit and no bot check | `functions/api/donations/checkout.ts:33-87` | verified |
| 1.9 | Low | Unpaid entries hold a seat with no time limit | `functions/api/registrations.ts:266`; `functions/utils/registration/guardedEntries.ts:487-491` | verified |
| 1.10 | Low | Pay now works on a withdrawn entry | `functions/api/registrations/[id]/pay.ts:50-76` | verified |
| 1.11 | Low | A membership paid for a deleted member is acknowledged silently | `functions/utils/membership/membershipActivation.ts:77`; `functions/api/stripe/webhook.ts:139-143` | verified |
| 1.12 | Note | `livemode` is never checked; test and live are kept apart by dashboard settings alone | `functions/api/stripe/webhook.ts` | verified |

**1.1 Webhook-only recording.** Memberships have a second path that asks the card processor directly
(`functions/api/membership/confirm.ts:115-138`), and household orders have one. Single and family entries do not:
their success address is just the event page with `?payment=success`, which nothing reads.
*Scenario:* the webhook secret is rotated or mistyped, or the processor disables the endpoint after repeated
failures. Every delivery is refused with 400. Players are charged, their entries stay "pending", the page still
offers Pay now, and some pay twice. The emails that would warn the organizers are sent from the settle path that
never runs.
*Fix (M):* on return from checkout, and in the daily worker, call `retrieveCheckoutSession` for pending tournament
rows with a session id older than a few minutes and feed paid ones to the existing settle functions, which are
already idempotent.

**1.2 Section change after payment.** The owner of an entry may change section. When the payment is complete, a
price difference produces only a note in the reply to the caller: no email to organizers, no activity-log line.
*Scenario:* a player enters a $30 section, pays, then sends a request moving to the $50 open section. They are
marked paid and are $20 short. No page sends that request today, but the route accepts it.
*Fix (S–M):* refuse a non-manager's move on a paid entry when the amounts differ, or record a balance and email
the organizers; write an audit line for every section change that changes the amount.

**1.3 Payment status.** Tournament, family, membership and donation checkouts settle on "checkout completed"
alone, and the payment methods offered are whatever the dashboard has enabled.
*Scenario:* a bank-debit method is switched on in the dashboard. "Completed" then arrives while the money is still
on its way; the entry is confirmed or the membership year granted, and a later failure is ignored for these types.
*Fix (S):* require `payment_status === 'paid'` for every type and route the delayed-success event to the same
settle functions, or pin the method to cards.

**1.4 Refunds by hand.** "Refunded" is a flag an admin sets on an entry. It moves no money, and a refund or
chargeback made in the dashboard changes nothing on the site. Exceptional cases (paid after withdrawal, double
payment) are announced by an email to the contact address; if that mail fails, the only trace is a payment row,
and no admin screen lists such rows. This is a design choice and is safe against abuse, but the books and the
processor can drift apart.
*Fix (M–L):* an admin list of "payments needing attention"; optionally handle the refund event to mark the row.

**1.5 to 1.11** are small and each has a one-line fix: record the event id after activation completes (1.5);
accept any matching `v1` value (1.6, matters during a secret roll, when valid deliveries can be refused for up to a
day); have the old routes apply the requirement when `householdCheckout` goes on (1.7); limit and bot-check
donations (1.8); sweep or list long-pending entries (1.9); refuse Pay now when `withdrawn_at` is set (1.10); send
the organizers a note on "no such member" (1.11).

**What happens when the webhook is late or arrives twice.** Late: memberships and household orders are covered by
their confirm paths; single and family entries wait (1.1). Twice: every settle function claims its payment row
conditionally, so the second delivery finds it done and changes nothing. Out of order or mid-failure: a row that
moved while being settled answers 503 so the processor sends again (`webhook.ts:97, 110, 124`).

**Double charges.** Pay now can create several checkout pages for one payment, and the code expects it: the
second payment is recorded as an extra row and the organizers are emailed. That depends on the webhook arriving
(1.1) and on the email being read (1.4).

---

## 2. Privacy and security

No critical finding. No SQL injection, no server-side request forgery, no open redirect, no secret bundled into
the browser code, and no data-changing endpoint without a guard.

| # | Severity | Finding | Where | Status |
|---|---|---|---|---|
| 2.1 | High | Contact and Support forms send mail to any address, unlimited, with no spam check | `functions/api/contact.ts:36-61`; `functions/api/support.ts:29-46`; `functions/utils/admin/tickets.ts:198-243` | verified |
| 2.2 | High | Governing documents are stored and drawn as raw HTML; the observer role may save them | `functions/api/governance/documents.ts:55-66`; `src/areas/governance/components/GovernanceDocuments.tsx:136, 149`; `src/lib/parseDocumentFile.ts:33`; `functions/utils/auth.ts:434-442` | verified |
| 2.3 | Medium | The content security policy is report-only with nowhere to report; no framing protection; no HSTS seen | `public/_headers:50-52` | verified on the live site |
| 2.4 | Medium | An admin passes every scoped guard without a second factor | `functions/utils/admin/permissions.ts:59-64, 147-152`; `functions/utils/auth.ts:599` | verified |
| 2.5 | Medium | The member list and exports reach roles that need only a password | `functions/api/admin/members.ts:13-39`; `functions/utils/auth.ts:479-511` | verified, partly by decision |
| 2.6 | Medium | Public rosters show every entrant's full name, member id, US Chess id and rating, children included | `functions/api/tournaments/[id].ts:79-88`; `rosterShortNames` is off | verified |
| 2.7 | Medium | A member can set their US Chess id to one that belongs to someone else | `functions/api/me.ts:128-146`; `functions/utils/admin/members.ts:273-293`; no unique index (`functions/db/schema.ts:875`) | verified |
| 2.8 | Medium | The scoresheet scan spends a paid service for any signed-up account | `functions/api/scan/index.ts:15, 59` | verified |
| 2.9 | Low | Guest-ticket ownership rests on the sign-in service confirming addresses | `functions/api/support.ts:54-72`; `functions/api/support/[id].ts:20-21` | suspected |
| 2.10 | Low | US Chess lookups are an open, unlimited proxy | `functions/api/uscf/lookup.ts:6-20`; `functions/api/uscf/search.ts:6-18` | verified |
| 2.11 | Low | Social feeds call the outside service and write the database on every uncached request | `functions/api/facebook-posts.ts:99-183`; `functions/api/instagram-posts.ts:82-116` | verified; edge caching suspected |
| 2.12 | Low | Impersonation creates a full, renewable session that outlives "end" | `functions/api/admin/impersonate/[memberId].ts:48-80`; `functions/api/admin/impersonate/end.ts` | verified |
| 2.13 | Low | An observer can set any text as a ticket's status | `functions/api/admin/support/[id].ts:36-49` | verified |
| 2.14 | Low | Entry routes do not check that the event is listed | `functions/api/registrations.ts:65-93`; `functions/api/tournaments/[id]/remind.ts:18-22` | suspected |
| 2.15 | Low | Most admin answers carry no `Cache-Control: no-store`, though the headers file says they do | `functions/utils/response.ts:17-21`; `public/_headers:24-26` | verified |
| 2.16 | Low | Uploaded logos and post pictures are not checked by content; draft post pictures are public by id | `functions/api/post-images/[id].ts` | verified |
| 2.17 | Low | The `clearinghouse-sync` worker's `/sync` address takes no credential | `workers/clearinghouse-sync/index.ts` | verified |
| 2.18 | Note | The meeting link and passcode are public | `functions/api/meeting.ts` | verified, by design |

**2.1 Message forms.** Both forms accept anyone. Each call opens a ticket, mails the association inbox and the
holders of the named board seat, and sends a confirmation quoting the caller's subject and message to the address
the caller typed. The only limiter in `contact.ts` applies when the caller volunteers `source: 'missing-years'`.
*Scenario:* a script posts a thousand messages with a victim's address and a subject and body of the sender's
choosing. The victim receives a thousand emails from the association's own domain, correctly signed; the sending
reputation falls, real mail starts landing in spam, and the ticket list fills.
*Fix (S–M):* count per place and per target address with the existing limiter, add the existing spam check for
signed-out callers, cap field lengths, validate the address, and drop the quoted body from the confirmation sent
to an unverified address.

**2.2 Governing documents.** News posts are cleaned on the server on every save
(`functions/utils/posts.ts:101-226`). Governing documents are not: the content is stored as sent and drawn with
`dangerouslySetInnerHTML`. The PDF import builds HTML by wrapping raw extracted text in paragraph tags.
*Scenario:* an observer's password is reused from a breached site. The attacker saves a document containing a
script. An administrator opens the governance page; the script reads the administrator's session from the browser's
storage and acts as them.
*Fix (S–M):* run the same cleaner on save and on read; escape text in the PDF import; require an admin, with a
second factor, to save documents.

**2.3 Headers.** Verified on the live site: the policy header is the report-only one, with no reporting address,
so violations reach only a visitor's own console. There is no `X-Frame-Options` or `frame-ancestors` (the admin and
sign-in pages can be framed by another site), no `Permissions-Policy`, and no `Strict-Transport-Security` on the
answers seen (it may be set in the dashboard: question 16). `X-Content-Type-Options` and `Referrer-Policy` are
present on pages. The first inline script in `index.html` would be blocked by the policy as written, so the policy
cannot be enforced until that script carries a hash.
*Fix (S for framing and HSTS; M for an enforced policy):* add `frame-ancestors 'none'` and HSTS now; add a report
address; hash the inline script; enforce after two clean weeks.

**2.4 and 2.5 Roles without a second factor.** `requireAdmin` asks for a second factor, and says why. But the
scoped guards (tournament manager, club representative, board seat) admit the admin role on the role alone, so a
password-only admin session can manage every event and club, email entrants, and read and delete every support
ticket. Separately, the member list returns every member's name and address (children's rows carry the parent's
address) to auditors, club representatives and directors, and the full row to observers and officers.
*Scenario:* one volunteer's reused password exposes the whole membership list.
*Fix (S):* in the scoped guards, treat an admin without a second factor as a plain member; require a second
factor for the list and the export, or narrow what the non-admin roles receive.

**2.6 Children on public rosters.** The public event answer includes each entrant's full name, internal member id,
US Chess id and rating. The under-18 short-name rule exists (`ROSTER_SHORT_NAMES`) and is off.
*Fix (S):* turn `rosterShortNames` on; drop the member id from the public answer.

**2.7 Borrowed US Chess id.** The children routes refuse an id already held; the member's own profile does not.
*Scenario:* a member sets their id to another family's child and then follows that child's games and pairings
through `/api/me/follows`, which is live.
*Fix (S):* the same refusal, and a unique index once duplicates are cleaned.

**2.8 Scan.** The route's comment says "Members only" but the guard admits any account from the moment it exists,
at 20 paid calls a day each. The newer route requires an active membership. Neither has a server switch although
the scanner's switch is off.
*Fix (S):* `requireActiveMember`, and a server switch.

**Rate limiting, as a whole.** The limiter itself is well made: keyed on the connecting address only (a forged
forwarding header cannot move the count), stored as a keyed hash so no address is kept, atomic, and fail-closed
when its secret is missing. It is used on the three club forms, the membership status email, follows and result
reports. It is *not* used on Contact, Support, donations, US Chess lookups or site search. Search is cached per
query for a minute and reads no member data, so it is the least pressing.

**What public endpoints give out.** Site search reads tournaments, clubs, news and pages; no member, no address,
no hidden or draft item. Clubs: `clubEmailHidden` is enforced on the server. News: published posts only.
Champions: published honours. Health: a constant. Clearinghouse: partner events. The exceptions are 2.6 (rosters)
and 2.18 (meeting details).

**Sessions.** The browser keeps the session in local storage (the sign-in library's default), which is why 2.2
matters. The server checks every token with the sign-in service on every request and reads the role from the
database, never from the token. Session length and refresh are the sign-in project's settings and are not in the
repository.

**Secrets.** No live secret is in the tree. The values in `wrangler.toml` are public by design (a publishable
sign-in key, a browser maps key, database ids). The maps key should be restricted by site address in the
provider's console (question 17).

---

## 3. Data

| # | Severity | Finding | Where | Status |
|---|---|---|---|---|
| 3.1 | High | Production migrations run on merge with no gate, no check afterwards and no restore point | `.github/workflows/migrate-db.yml:17-26, 55-69` | verified |
| 3.2 | Medium now; High once `publishRounds` or the scanner is on | The admin event delete runs six statements one at a time, and its list is behind the schema | `functions/api/admin/tournaments/[id].ts:344-351, 452-457` | verified, reproduced on a database built from the migrations |
| 3.3 | Medium | Production applies migrations in merge order; tests apply them in file-name order | `migrations/README.md:74-146` | verified |
| 3.4 | Medium | `cleanup-tournaments.sql` at the repository root deletes every tournament, entry, game and tournament payment | `cleanup-tournaments.sql` | verified |
| 3.5 | Medium | The partner-calendar sync deletes every partner event when the source answers empty | `workers/clearinghouse-sync/index.ts:68-126` | verified in code; deployment unknown |
| 3.6 | Medium | Partner events leave "upcoming" at 6 PM Central (7 PM in summer) on their first day, and are never listed on day two | `functions/api/clearinghouse.ts:73-75` | verified |
| 3.7 | Low | Six more places use the UTC date as "today" | see below | verified |
| 3.8 | Low | Placeholder accounts from the first seed, one with the admin role, are never removed by a migration | `migrations/0002_seed.sql:25-42` | verified in repo; production unknown |
| 3.9 | Low | No export backup; the only restore is the platform's whole-database point-in-time restore | `migrations/README.md:179-184` | verified |
| 3.10 | Low | No database uniqueness for one entry per member per event, or for US Chess ids | `functions/db/schema.ts` | verified |
| 3.11 | Low | The entry routes check the closing time but not the opening time | `functions/api/registrations.ts:88-96`; `domain/events/eventPage.ts:43-44` | verified |
| 3.12 | Low | Members who used live mode or the scanner cannot be deleted | `functions/api/admin/members/[id].ts:689-722` | verified; applies once those are on |
| 3.13 | Note | The legacy member-list call returns every row; held household orders cost three reads each | `functions/api/admin/members.ts:29-38`; `functions/api/admin/household-orders.ts:39-48` | verified |

**3.1 Migrations.** A push to `main` that touches `migrations/` applies them to the production database at once.
The site deploy runs in parallel from the same push and neither waits for the other, nor for the tests.
*Scenario:* a change adds a column and code that reads it. The statement passes on the empty test database but
fails on real rows. The workflow goes red and nobody is paged; the new site deploys anyway; every request through
that query fails until someone notices. This repository has had the migration ledger say "applied" when the
schema said otherwise (`scripts/audit-schema.mjs:5-11`); the script written to catch that is run by no workflow.
*Fix (M):* in the workflow, record a restore point first, run `scripts/audit-schema.mjs` afterwards and fail on a
mismatch, and raise an issue or send mail on failure. Later, deploy the site from a job that depends on the
migration job, or adopt a schema-first, code-second rule checked in CI.

**Which migrations have run in production** cannot be known from the repository. There are 99 files, `0001` to
`0110` with gaps; all apply cleanly in order to an empty database with foreign keys on. The status document
records `0052` and `0053` as confirmed on production in October. Everything later is "merged, so the workflow
should have applied it", including `0105` to `0110`, merged December 11. Run the status command and the schema
check to know.

**Ordering and destructive steps.** The duplicate `0022` prefix and the gaps are harmless: the tool tracks full
file names. After the cascade incident repaired by `0046` and `0047`, no later migration repeats the hazard; only
`0075` drops a table, and it has no children. `0043` drops a column and was safe. The schema file, the snapshots
and the migrations agree, and a test holds them together.

**Rollback.** There are no down-migrations and no backup step. The platform's point-in-time restore is documented
and was used once; it restores the whole database, so everything written after the chosen moment is lost, and it
reaches back 7 or 30 days depending on plan.
*Fix (S–M):* a weekly export to private storage kept 90 days, and a two-line "how to roll back a bad migration"
note.

**3.2 Event delete.** The creator's own delete uses one batch. The admin path does not, and its list omits
`round_publications` and `scan_jobs`, which refer to the event without cascading.
*Scenario (once `publishRounds` is on):* an admin deletes a test event that published a round. The first five
statements succeed, the sixth fails, the request answers 500, and the event remains with all its entries and
games gone and no audit line.
*Fix (S):* run it as a batch, add the missing tables, and add a test that derives "every table that refers to
tournaments" from the schema.

**3.5 Sync.** One write per row in a loop, then a delete of everything not seen for two hours.
*Fix (S):* batch the writes; skip the delete when nothing was written or the count halves.

**3.6 and 3.7 Central time.** The site has a good Central-time module with daylight-saving handling, and most
code uses it. These places do not:

| Where | What goes wrong | When |
|---|---|---|
| `functions/api/clearinghouse.ts:73-75` | Partner event gone from upcoming lists; multi-day events gone on day two | from 6 PM (7 PM summer) Central |
| `functions/utils/events/external.ts:56`; `functions/api/admin/manual-events.ts:42` | A hand-entered event leaves "upcoming" on its last evening | same |
| `functions/api/admin/members/[id]/membership.ts:37-38` | An expiry of today, set in the evening, shows as expired | same |
| `functions/utils/membership/membershipActivation.ts:33` | An evening payment gets an expiry one day later (in the member's favour) | same |
| `functions/api/membership/status-email.ts:58` | A membership expiring today is reported as lapsed | same |
| `functions/utils/posts.ts:235-237, 354`; `functions/api/admin/clubs/[id]/news.ts:70` | A post published in the evening is dated tomorrow | same |
| `workers/daily-emails/src/index.ts:643-650` | An opening time written with a clock time opens about 21 hours late (text comparison) | latent; no form sets it today |

*Fix (S):* use the existing Central-day helper in each, and add a test that searches `functions/` and `workers/`
for the two patterns outside an allow-list.

**Indexes and query shape.** At this scale (hundreds to low thousands of rows) nothing hurts. The one worth
adding is for the rate-limit table's purge, which runs on every limited request.

**Member deletion** is a hard delete in a single guarded batch and is well built. The payer's name is kept on
payment rows by design (question 14).

---

## 4. Boot path and reliability

| # | Severity | Finding | Where | Status |
|---|---|---|---|---|
| 4.1 | High | A sign-in service blip becomes "Unauthorized", and the page signs the member out | `functions/utils/auth.ts:61-80`; `src/contexts/AuthContext.tsx:249-251` | verified |
| 4.2 | Medium | One error boundary wraps the whole app; its "Go home" link cannot clear the error | `src/App.tsx` (boundary) | verified |
| 4.3 | Medium | A missing file under `/assets/` is answered with the page, status 200, cached for a year as immutable | `public/_headers` (`/assets/*`) | verified on the live site |
| 4.4 | Medium | The generated function routing is at exactly the 100-rule limit | no `public/_routes.json` | suspected |
| 4.5 | Medium | No error reporting, no uptime check; the health endpoint checks nothing | `functions/api/health.ts` | verified |
| 4.6 | Medium | No browser request has a timeout | `src/lib/http.ts` | verified |
| 4.7 | Medium | The public event page's data waits for the sign-in library | `src/lib/http.ts:20` | verified |
| 4.8 | Low | An error answer from the partner calendar is read as "no events" | client `getClearinghouse` | verified |
| 4.9 | Low | The keep-alive workflow cannot fail and may not count as activity | `.github/workflows/supabase-ping.yml` | verified; effect suspected |
| 4.10 | Low | Signed-in start makes five profile calls, each a round trip to the sign-in service | `src/contexts/AuthContext.tsx` | verified |
| 4.11 | Low | Edge copies (club directory 5 minutes, search and home 60 seconds) are not cleared on edit | — | verified |

**First load, signed out.** The page shell is static. The home page's function fetches the shell first and adds
one preload tag; on any error it returns the shell unchanged, so a database outage cannot take the pages down.
The home page then makes four data calls. If the server is down, lists show an error or stay on "Loading" (4.6);
the header, footer and navigation still draw.

**First load, signed in.** The session is restored from the browser's storage by the sign-in library, then the
profile is loaded. A failed profile load clears the member's data, and on a 401 signs out.

**4.1 Sign-outs.** The server verifies each token by calling the sign-in service. Any failure of that call,
including a timeout or the project being paused, returns "no user", which every guard turns into 401.
*Scenario:* the sign-in service is slow for two minutes on a Saturday morning. Every signed-in member who loads a
page is signed out. A parent halfway through entering three children loses the form.
*Fix (S):* answer 503 when the check could not be made and sign out only on a real refusal. *Better (M):* verify
tokens locally, which also removes a network round trip from every signed-in request.

**4.3 Stale files after a deploy.** Confirmed with one request: a file name that does not exist under `/assets/`
returns the HTML page with `Cache-Control: public, max-age=31536000, immutable`.
*Scenario:* a visitor has the site open during a deploy. Their tab asks for a script that the new deploy removed,
receives HTML instead, and the page section fails to load. The app does reload once per tab on such a failure, so
most visitors recover; the wrong answer is nevertheless stored for a year at that address.
*Fix (S–M):* answer 404 with `no-store` for unknown files under `/assets/` (a small function, or a `404.html`
scoped to that path).

**4.4 Routing limit.** With no routes file, the platform builds one from the 189 handler files. Replaying its
documented rule over this tree gives exactly 100 rules, which is the limit. One more endpoint may tip it into
"every request, static files included, runs through a function", which costs speed and money.
*Fix (S):* commit a `public/_routes.json` with `/api/*` and the four page functions.

### The `lazyAuth` switch

**Verdict: keep it off for now.** It is built with care and no production race was found, but the gain is smaller
than its comment suggests and one fix should come first.

What it changes: for a visitor with no stored session and no sign-in markers in the address, the first draw is
the signed-out one, the sign-in library loads after the page settles, and data calls go out without waiting for
it (`src/lib/authClient.ts:50-52`; `src/contexts/AuthContext.tsx:164, 393-401`; `src/lib/http.ts:20`).

Benefit: the library (about 200 KB before compression) is already loaded separately from the first script with the
switch off. The switch stops it competing with the hero picture, removes the loading flash in the header, and lets
public pages fetch their data at once. The last is the real gain.

Why 88 tests fail with it on: 131 test files hand the app a session through a mocked sign-in client, and only 3
also place the stored-session key in the test page's storage. With the switch on, a session supplied only through
the mock counts as "signed out". These are assumptions of the test harness, not differences in behaviour.

Residual risk: the switch recognises a stored session by a storage-key prefix that is the library's convention,
not a promise. A library upgrade that changed the key would draw every signed-in member as signed out.

To turn it on (about 1 to 2 days): fix 4.1; set the storage key explicitly and read it from one constant; add a
shared test helper that places the stored session whenever a mock supplies one; one preview pass over the
confirmation link, the password reset link, sign-in and sign-out with a second tab open, and impersonation. If
that is not worth it yet, fixing 4.7 alone gives most of the benefit.

**Offline.** The only service worker belongs to the director console and is behind `consoleOutbox`, which is off.
As it stands the outbox loses no data that was found, but check-in and withdrawal changes made on two devices are
last-writer-wins. See section 5.

**Caching.** Announcements, tournaments and cancellations are not cached, so an admin's edit shows at once. The
longest public staleness is 5 minutes (club directory). No personal answer is publicly cacheable (but see 2.15).

**Third parties.** If the spam check is blocked, the club forms cannot send. If maps is blocked, the directory
list still works. If the social feeds fail, the saved copy is shown with a stale note.

---

## 5. Switch readiness

How switches work: they are constants compiled into the site. There is no way to change one without a deploy and
no separate value for previews. Each switch the server cares about has a twin constant in `functions/`, and a test
holds the two equal. Illegal combinations are caught only by individual tests, and only for some pairs.

**Read this first: ten switches written `false` are on.** `homeV2: true` turns on `mastheadTucked`,
`footerColophon`, `homeTopV2`, `homeTrustLine`, `homeSidePanel`, `homeDoorsV2`, `homeNewsV2`, `homeClubsV2`,
`homeChampionsV2` and `homeMembershipV2` (`src/lib/features.ts:565-587`). The file's header says the written
values are the values the site runs with; that is no longer true. The only way to turn any of them off in
production is `homeV2: false`, which reverts all ten. Fix (S): write them as `true`.

### 5.1 The switches asked about by name

| Switch | Value | Verdict | Why |
|---|---|---|---|
| `newLive` | off | **off and NOT ready** | Needs `publishRounds` and `tdConsole` first. The only Publish control is inside the console (`RoundStage.tsx:34`). Turned on alone, the public sees no pairings for an event under way (`functions/api/tournaments/[id].ts:117`). |
| `publishRounds` | off | **off and NOT ready** | One day old on `main`, never run at an event. A playoff round can be paired but not published (`functions/utils/live/publishRound.ts:65`). After a re-pair nobody gets a corrected email. Finding 3.2 must be fixed first. |
| `householdCheckout` | off | **off and NOT ready** | The server refuses it today (404 before sign-in), which is right. Before turning on: fix 1.5 and 1.7, subscribe the webhook to the expired and delayed events, add the pending sweep (1.1), confirm migrations `0105` to `0107` in production, and run it once on a preview with a real test payment. It has never run switched on in a browser build. |
| `newMembership` | off | **off and ready to turn on** | Low money risk: the payment path is the existing one; the server half only changes where a donation returns to. Turn both halves on in one change. |
| `newTournaments` | off | **off and NOT ready** | The new page ignores the `city`, `rated` and `state` filters that the live homepage already writes into its links, so the homepage's city buttons would land unfiltered. No test holds it off. |
| `siteSearch` | on | **on and fine** | Read end to end. Empty, long and odd queries are handled; it reads no member data; results are cached a minute. Gaps: "do not index" is set by script only, and there is no rate limit. |
| `dashboardTabs` | on | **on and fine** | Complete, with deep links and tests. |
| `lazyAuth` | off | **off; keep off for now** | See section 4. |

### 5.2 Every switch

Verdicts: **fine** = on and fine; **risky** = on but risky; **ready** = off and ready to turn on;
**not ready** = off and NOT ready.

Look, navigation and homepage

| Switch | Value | Verdict | Note |
|---|---|---|---|
| `newLook` | on | fine | |
| `themeHeritage` | on | fine | |
| `themeScholastic` | off | ready | Only together with `newScholastic`. |
| `newNav` | on | fine | |
| `siteSearch` | on | fine | See 5.1. |
| `homeSearch` | off | not ready | Changes nothing while `homeV2` is on. |
| `newHome` | on | fine | |
| `homeV2` | on | risky | The live homepage is days old; it is also the single off lever for ten parts. |
| `mastheadTucked` | written off, running on | risky | On through `homeV2`. |
| `footerColophon` | written off, running on | risky | On through `homeV2`. |
| `homeTopV2` | written off, running on | risky | On through `homeV2`. |
| `homeTrustLine` | written off, running on | risky | On through `homeV2`; restyled twice in the two days before this review. |
| `homeSidePanel` | written off, running on | risky | On through `homeV2`. |
| `homeDoorsV2` | written off, running on | risky | On through `homeV2`. |
| `homeNewsV2` | written off, running on | risky | On through `homeV2`. |
| `homeClubsV2` | written off, running on | risky | On through `homeV2`. |
| `homeChampionsV2` | written off, running on | risky | On through `homeV2`. |
| `homeMembershipV2` | written off, running on | risky | On through `homeV2`. |
| `homeChampions` | off | not ready | Changes nothing while `homeV2` is on. |
| `homeResults` | off | not ready | Nothing is built behind it. |
| `homeLive` | off | not ready | Read nowhere in the site code. |
| `homeWeek` | off | not ready | Nothing is built behind it. |
| `homeRecap` | off | not ready | Nothing is built behind it. |
| `homeFeatured` | off | not ready | Nothing is built behind it. |
| `eventStrip` | off | not ready | No component exists. |
| `eventStripLive` | off | not ready | No component exists. |
| `liveMarker` | off | not ready | No component reads it. |
| `pageHeaderSeal` | on | fine | |

Tournaments, entry and membership

| Switch | Value | Verdict | Note |
|---|---|---|---|
| `clubTournaments` | off | not ready | Never run switched on; lives only in the page `newTournaments` replaces. |
| `tournamentQuickFilters` | off | not ready | Its own comment says the data is not reliable. |
| `externalTags` | off | not ready | No test with it on. |
| `newTournaments` | off | not ready | See 5.1. |
| `newEventPage` | on | fine | Small flaw: "Standings" opens the pairings page. |
| `festivals` | off | not ready | Nothing is built behind it. |
| `householdCheckout` | off | not ready | See 5.1. |
| `membershipRequirementSwitch` | off | not ready | Waits on `householdCheckout`. |
| `rosterShortNames` | off | **ready** | Built and tested. Turning it on fixes 2.6. |
| `newMembership` | off | ready | See 5.1. |
| `manualEvents` | off | ready | Together with `selfServeAdmin`. |
| `selfServeAdmin` | off | ready | Together with `manualEvents`. Its comment is wrong: the endpoints behind it already admit club and regional representatives (`functions/utils/events/manualAuth.ts:16-22`). |
| `standingDirectors` | off | not ready | Built and tested, but it changes who may create events and charge fees and has never run switched on in a browser build. Ready after one preview pass. |
| `gpSeries` | off | not ready | One day old on `main`; no record of a check. |
| `seasonSchedule` | off | not ready | A no-op: the block is drawn by `newScholastic`. |

Live tournament cluster

| Switch | Value | Verdict | Note |
|---|---|---|---|
| `newLive` | off | not ready | See 5.1. |
| `publishRounds` | off | not ready | See 5.1. |
| `tdConsole` | off | not ready | Nothing links to it; never piloted. |
| `consoleOutbox` | off | not ready | Service worker and offline storage, never run on a venue device. |
| `resultReports` | off | not ready | Alone, every report is refused: it needs a published round. Mounted only in a test page. |
| `roundAlerts` | off | not ready | Its only control is inside the console. Needs the signing secret on the site and the worker. |
| `followerAlerts` | off | not ready | Waits on `roundAlerts` and a pilot. |
| `eventDayCard` | off | ready | After a preview check with a real entry. |
| `memberCardQr` | off | not ready | Needs `eventDayCard` and `tdConsole`: otherwise a card nobody can scan. The code is signed and both endpoints refuse while off. |
| `hallTvPolish` | off | not ready | Does nothing unless `newLive` is on. |
| `scanner2` | off | not ready | Its storage bucket is not created or bound (`wrangler.toml:44-46`). |

**Is a real tournament safe to run on the console this Saturday? No.** The whole cluster reached `main` on
December 11. The code quality is good and no data-loss bug was found in the outbox, but a service worker, offline
storage and an offline sign-in fallback fail on real venue devices in ways tests do not show. Run Saturday on the
existing manage page. Pilot the console at a small event with a second device on the old page as the fallback.

Note that **the pairing engine is not behind any switch**: the existing manage page already uses it. Two things
to know: games lost by forfeit count as "already met", so those two players are kept apart for the rest of the
event (`functions/utils/live/swiss/engine.ts:141-144`); and its tests do not cover withdrawals, late entries,
requested byes with an odd count, or very small sections in late rounds.

Suggested order when the time comes: `tdConsole` (pilot) → `publishRounds` → `newLive` → `resultReports` →
`roundAlerts` → `followerAlerts`, with `consoleOutbox`, `eventDayCard` and `memberCardQr` after the console has
run one event cleanly.

Clubs, news, about, dashboard

| Switch | Value | Verdict | Note |
|---|---|---|---|
| `newClubs` | on | risky | Until one live form has been sent: the spam-check keys it needs are set by hand outside the repository (question 18). |
| `clubEmailHidden` | on | fine | Enforced on the server. |
| `clubKeepers` | on | fine | |
| `regionEvents` | on | fine | |
| `clubPhotos` | on | fine | |
| `boardPhotosSelf` | on | fine | |
| `boardBios` | on | fine | |
| `newNews` | off | not ready | Alone, it sends "State Champions" to an address with no route. |
| `newScholastic` | off | not ready | Close; shares the broken link when combined with `newNews`. |
| `newAbout` | off | ready | The best-covered off switch: on in every accessibility build. |
| `aboutChampions` | off | not ready | Half a state without `newAbout`; ready with it. |
| `adminHome` | off | not ready | Never run switched on in a browser build; its server constant does nothing. |
| `newDashboard` | off | not ready | A dead name, superseded by the two below. |
| `dashboardTabs` | on | fine | |
| `dashboardRail` | on | fine | Its comment and the status document say it is off. |
| `myLcaRail` | off | not ready | Needs a route that does not exist. |
| `familyView` | on | fine | A parent reads only their own child; answers are not cached. |
| `nameParts` | on | fine | The split rewrites the full name with no copy of the original. |
| `memberImport` | on | risky | Admin with a second factor only, and it cannot overwrite or extend a member; but there is no undo and no record of which accounts a run created (`functions/utils/admin/pastMembers.ts:352-376`). |
| `instagram` | off | not ready | Two secrets to confirm; no token refresh job. |
| `feedStaleNote` | on | fine | Anyone can use up the one report allowed per day. |
| `lazyAuth` | off | keep off | See section 4. |

Email

| Switch | Value | Verdict | Note |
|---|---|---|---|
| `mailLists` | on | risky | See 5.3. |
| `mailPage` | on | fine | |
| `mailPageSend` | on | risky | See 5.3. |
| `mailSendWiden` | on | risky | Hides controls only; the server accepts "also past members" either way. |
| `mailExtrasThousand` | on | risky | Up to 1,000 typed addresses; a question of consent. The server limit is 1,000 either way. |
| `mailLater` | on | fine | Well guarded. |
| `mailTournaments` | on | fine | |
| `mailAsk` | on | fine | |
| `mailTools` | on | fine | |
| `groupEmailStop` | on | fine | |
| `letterPictures` | on | fine | |
| `mailOnePage` | off | ready | After a preview check. |
| `mailRequestsTab` | off | ready | Together with `mailOnePage`. |

### 5.3 How a wrong mass email could go out

The engine makes a machine duplicate very unlikely: recipients are claimed one by one, and a worker that runs
twice or stops halfway picks up where it left off. The realistic ways are human:

1. **A password-only sender account is taken over.** The president and the media manager send to the whole list
   without a second factor (`domain/mail/senders.ts:19, 27`; decision 82). The media manager may also tick "also
   past members", which no role check guards (`functions/api/admin/mail/newsletter/issue/send.ts:193`).
   *Fix (S):* set both constants to true.
2. **Send now has no "same letter again" check.** The scheduled path holds a letter that is unchanged or follows
   another within 12 hours (`functions/utils/mail/later.ts:247-267`); the hand Send has neither
   (`send.ts:206-227`). *Fix (S–M):* apply both, with an explicit override.
3. **Group email takes any number of hand-picked members and carries no unsubscribe**
   (`functions/api/admin/campaigns.ts:174`). *Fix (S):* cap it.
4. **Reply-to differs between the first batch and the rest.** The site sets a reply-to address; the worker that
   sends everything after the first batch has none configured and uses the default
   (`workers/daily-emails/wrangler.toml:55-56`). If one of the two mailboxes is unwatched, most replies are lost.
   *Fix (S):* set it on the worker.

Bounces and spam complaints are recorded only if the bounce topic secret is set (question 18); without it, the
next send goes to the same dead addresses.

---

## 6. Test health

**The server tests are the strongest part of the repository.** 176 of 183 endpoint files are run by an integration
test in the real runtime on a database built from the migrations. The payment webhook is tested with a real
signature. No test replaces the permission check with "always admin". Money, permissions, mail de-duplication and
pairings all have behaviour tests.

| # | Severity | Finding | Where | Status |
|---|---|---|---|---|
| 6.1 | High | 170 unit test files (about 64,000 lines) assert the wording of the status document, not code | `test/unit/redesign-status-*.test.ts` | verified |
| 6.2 | High | Nothing gates a deploy: migrations, the site and the worker all ship whether or not tests pass | `.github/workflows/*.yml` | verified |
| 6.3 | Medium | Both end-to-end tests are switched off, and a run reports "skipped", which reads as green | `test/e2e/publish-round.spec.ts:33`; `test/e2e/register-family.spec.ts:33` | verified |
| 6.4 | Medium | The accessibility job builds the site 14 times in series and runs 14 servers on one runner | `test/a11y/global-setup.ts:377, 690-698`; `playwright.config.ts:207-231` | verified |
| 6.5 | Medium | Self-disabling tests: cases gated on a file hash that no longer matches | `test/unit/event-page-phone.test.tsx:319-334, 366` | verified |
| 6.6 | Medium | Wall-clock budgets in unit tests | `test/unit/mail-same-addresses-sets.test.ts:83-88`; `test/unit/mail-address-refused.test.ts:121-124` | verified |
| 6.7 | Medium | Two heavy browser tests run close to their 60-second limit | `test/a11y/members-pages.spec.ts:64-120`; `test/a11y/scopes.spec.ts:207-237` | verified; cause suspected |
| 6.8 | Medium | Lint is never run in CI; no coverage is measured; no job has a timeout | `.github/workflows/ci.yml` | verified |
| 6.9 | Low | 34 fixed sleeps in browser tests | e.g. `test/a11y/heritage.spec.ts:205, 403`; `test/a11y/cls-guard.spec.ts:59` | verified |
| 6.10 | Low | A few integration tests compute "today" separately from the handler and can fail across midnight UTC | `test/integration/scan.test.ts:35, 173`; `test/integration/lifecycle.test.ts:133-161` | verified |
| 6.11 | Low | Seven endpoints and one worker have no test | `admin/impersonate/end.ts`, `governance/board/[id].ts`, `uscf/lookup.ts`, `uscf/search.ts`, `clubs/[id]/logo.ts`, `post-images/[id].ts`, `health.ts`; `workers/clearinghouse-sync` | verified |
| 6.12 | Low | A permission rule is marked "to do" | `test/integration/club-events.test.ts:490` | verified |

**Real assertions against pins.** Of about 1,014 unit test files: 561 (55%) test behaviour only; 233 mix
behaviour with reading source files as text; 40 are pure source-text pins; 170 pin the status document. A pin
passes when the code is wrong in any way that keeps the words, and fails on a harmless rename. Examples:
`test/unit/contact-relay-source.test.ts:38-45` asserts the order of guards by the position of seven substrings in
a file; some pins hold commit hashes and line counts as text.
*Fix (L, but mostly deletion):* delete the 170 status pins when the status document is replaced (section 9);
convert the source-order pins to behaviour tests where an integration test does not already cover the rule.

**The three tests named in the brief.** `members-pages.spec.ts` and `scopes.spec.ts` each do several full
accessibility passes inside one test while 14 servers share the machine; split them so each test does one pass.
`clubs-page-narrow-css` was fixed on `main` on December 12 by standing in for the lazily loaded map; the same
pattern (a lazy import settling inside a test) may exist elsewhere.

**The two-hour accessibility job can be sharded.** Each build variant already has its own output folder, port and
database, and almost every test only reads. The smallest change: let the setup build only the variants a shard
asks for, and run one matrix job per variant (or small group). An unmeasured estimate is under 25 minutes of
wall-clock time across about 10 jobs. Two more things to settle: the job runs on pull requests only, so no browser
test runs on `main` after a merge; and it appears not to be required (question 20).

**Tests that would hide a regression.** The grandfathered accessibility list holds one entry, which is tight.
Browser retries are zero, so flakiness is not hidden. The dependency audit step cannot fail, by design.

---

## 7. Dependencies

**Nothing the site ships carries a known advisory.** `npm audit` over all packages reports 9 findings (5 high,
4 moderate, 0 critical); with developer packages left out it reports 0. The team's statement holds.

| # | Severity | Finding | Where | Status |
|---|---|---|---|---|
| 7.1 | Note | The 9 findings have three causes, all in developer and CI tooling | image library bundled in `sharp` 0.34.5; an old `zod` copy nested in the test pool; an old `esbuild` inside `drizzle-kit` | verified |
| 7.2 | Medium | A leftover one-off workflow restores the whole production database to a typed-in date | `.github/workflows/recover-board-seats.yml` (free-text input used in a shell line, `:72`); `scripts/recover-board-seats.py` | verified |
| 7.3 | Low | Five of six workflows set no `permissions`; actions are pinned by tag, not by commit | `.github/workflows/` | verified |
| 7.4 | Low | A command-line tool sits in production dependencies for one stylesheet | `package.json` (`shadcn`); 225 of 421 "production" packages | verified |
| 7.5 | Low | The Node version is not pinned in the repository | no `.nvmrc`, no `engines` | verified |
| 7.6 | Low | Integration tests run with Node compatibility on; production has no such flag | `vitest.integration.config.ts`; `wrangler.toml` | verified |
| 7.7 | Low | The compatibility date is August 2024 | `wrangler.toml:2` | verified |
| 7.8 | Low | The package refresh landed on the audit day, with some releases only days old | commit `efef75ca` | verified |

**The 7.1 fixes npm suggests for two of the three are downgrades and should be ignored.** Wait for the upstream
tools to update.

**The vite hold.** The security branch first moved to the newest vite, a newer image library and newer platform
tools, and a later commit (`9a6d8a02`) walked those back, keeping only the patched 8.1 release. No reason is
written down; build-output stability before the launch is the likely one. Only the lock file enforces it, because
the range in `package.json` is `^8.1.7`: a plain `npm install` by a new maintainer could lift it. Either pin it
exactly or write the reason down, and lift it in one planned change with the bundle sizes re-recorded.

**Overrides.** `undici` and `ws` are overridden because the local platform emulator pins older versions; both
affect development and tests only. The `playwright-core` override is redundant and harmless.

**Supply chain.** Lock file version 3; 930 packages; all from the public registry with integrity hashes; in step
with `package.json`. Install scripts: `esbuild`, `workerd`, `sharp` and `fsevents` only, all developer tools. No
`.npmrc` and no lifecycle scripts. The spam check and maps scripts load from their providers without integrity
hashes, which is normal for both.

**Before Saturday:** freeze `package.json` and the lock file. **After:** move `shadcn` to developer dependencies;
pin Node; add weekly automated update pull requests with a few days' cool-off; let the audit step fail on a
finding in a shipped package.

---

## 8. Public-repository hygiene

The whole tree, all 1,426 commits on `main`, and all 842 further commits on the 134 remote branches were scanned
(not sampled) for key formats, identifiers, addresses, phone numbers and private notes.

**No live secret was found anywhere, in the tree or in history, on `main` or on any branch.** No payment, mail,
sign-in service or cloud key; no private key; no environment file other than the example file and a deliberately
fake test one. No member list or export was ever committed. Seeds and test data are invented. None of the 203
pictures carries location data.

| # | Severity | Finding | Where | Action | Size |
|---|---|---|---|---|---|
| 8.1 | High | A workflow that anyone with write access can start rolls the production database back to a typed-in date, and writes member names, internal ids and free-text notes into run summaries and downloadable files, which are public on a public repository | `.github/workflows/recover-board-seats.yml:18-24, 69-109`; `scripts/recover-board-seats.py` | Delete both. Check the Actions tab for past runs and delete their logs and files. | S |
| 8.2 | Medium | The annual meeting's join link, meeting number, passcode and dial-in number were written into a page between two commits and remain in history | `src/pages/AnnualMeetingPage.tsx`, commits `d65fae03` to `d5afa401` | Change the meeting details if that room is ever reused. | S |
| 8.3 | Medium | Working notes live on public branches: about 340 handover, brief and plan files, 75 screenshots, and one committed copy of a built site | 772 files that exist only off `main`, across the handover, redesign-notes, homepage-spec and pictures branches | Archive privately, then delete the branches. No secret or personal data was found in them by scan; they were not all read line by line. | S |
| 8.4 | Medium | The branch list and some branch commits show how the work was produced | 85 of 134 branch names share a tool-name prefix; 363 branch commits carry a tool identity as author; 8 branch commits carry attribution trailers (`e30fe659`, `472d443f`, `df24cc0c`, `765fc44a`, `54231547`, `3980576b`, `1f40a60b`, `53624b88`) | Delete merged and abandoned branches (check each against `main` first). | S |
| 8.5 | Low | The same on `main`: no trailers, but 5 commit messages and 1 committer field | `fd21143d`, `83ae0578`, `aaa001ba`, `4ec2b5e4`, `524b4f2d`; committer field of `475a5eeb` | Accept. Changing them means rewriting `main`. | — |
| 8.6 | Low | The tree holds a written rule about leaving no such traces, tests that ban the related words from files, and a tool settings folder | `docs/redesign/REDESIGN_SPEC.md:159-164`; the banned-word line near the top of 11 `test/unit/redesign-status-step*.test.ts` files and `test/unit/redesign-status-k3c.test.ts:28, 85`; `test/unit/drizzle-baseline.test.ts:238`; `test/unit/test-setup.test.ts:302, 309`; one settings file in a hidden folder at the root | Reword the rule as a plain commit-message style note or drop it; drop the word-ban tests; decide whether the settings file stays. A published instruction to hide something reads worse than the thing itself. | S |
| 8.7 | Low | The status document carries a public to-do list of soft spots "left for the project owner" | `REDESIGN_STATUS.md:10496-10501` | Remove with the rest of that document (9.1). | S |
| 8.8 | Low | Personal free-mail addresses appear in commit author fields | 538 commits on `main` | Accept, or use a role address from now on. | — |
| 8.9 | Low | History holds an early local development database and build leftovers | a local database folder, `0498f76b` to `e260240c` (18 versions, all opened: invented members and clubs only); build output; an editor folder | Accept. Nothing sensitive. | — |
| 8.10 | Low | Stray files | `CNAME`; `cleanup-tournaments.sql` (3.4); `.gitignore` does not cover `.dev.vars.*` | Remove the first two; add the pattern. | S |
| 8.11 | Note | Large documents in the tree | `REDESIGN_STATUS.md` (5.9 MB); design boards under `docs/redesign/` (5.6 MB) | Archive (9.1). | S |
| 8.12 | Note | Children in public content | 75 scholastic winners named with grade bands in `migrations/0056_champions_import.sql`; 5 photographs of children under `public/champions/` | A consent question for the board (question 11). | — |

**People and addresses in the tree.** Champions, board pages and club listings are intended public content. Club
listings hold meeting places and schedules, with no home address and no contact person's name, email or phone. No
personal-looking address of a real individual was found in the tree; the addresses present are the association's
role addresses, invented club mailboxes and example-domain test addresses. The three phone numbers in the tree are
invented. The launch scripts read members' details from files kept outside the repository and refuse one inside it.

**Identifiers in `wrangler.toml`** (a publishable sign-in key, a browser maps key, two database ids, a project
reference) are public by design and low in sensitivity. The maps key should be restricted by site address
(question 17).

**`docs/security-headers.md`** describes the report-only policy and the plan to enforce it. It advertises nothing
that the live response headers do not already show.

**Should `main`'s history be rewritten?** No. Nothing in it is sensitive enough to justify the disruption: every
clone, fork and open pull request would break, and old commits stay reachable by id on the host for some time
anyway. It is the association's decision; the recommendation is to accept the history, change the meeting details
(8.2), and clean up branches and the tree.

**This report's own branch** carries the same prefix as the others (8.4), as instructed for this review; delete it
with them once the report has been read or moved.

---

## 9. Structure, dead code and stale documents

| # | Severity | Finding | Where | Status |
|---|---|---|---|---|
| 9.1 | High | `REDESIGN_STATUS.md` is 5.9 MB and 10,509 lines, dated November 18, and contradicts the code in at least 12 places | e.g. `:3035` against `features.ts:111`; `:3065` against `:213`; `:10426` against `:456`; `:3087-3089` | verified |
| 9.2 | High | There is no operations runbook | — | verified |
| 9.3 | Medium | 89 switches plus 36 separate server constants; about 9,600 lines unreachable today; about 1,400 lines of old code dead behind switches that are on | `src/lib/features.ts` | verified (lower bounds) |
| 9.4 | Medium | Very large files | see below | verified |
| 9.5 | Medium | Eleven switches gate nothing | section 5.2 | verified |
| 9.6 | Low | One-off scripts and codemods, about 6,000 lines, still in the tree | `scripts/move-files.ts`, `scripts/split-api.ts`, `scripts/verify-move.ts`, `scripts/moves/`, `scripts/codemods/`, `scripts/before-after/` | verified |
| 9.7 | Low | Launch-time scripts left runnable, one of which mails every member | `scripts/send-launch-emails.mjs`, `scripts/provision-*.mjs`, `scripts/apply-memberships.mjs` | verified |
| 9.8 | Low | Duplicated helpers | an email pattern written 11 times; HTML escaping 8 times; 97 ad-hoc date formats beside `domain/format` | verified |
| 9.9 | Low | README is stale in places and its list of settings is incomplete | `README.md` | verified |
| 9.10 | Low | The old scanner page is routed and in the navigation while its storage is not bound | `src/areas/scanner/legacy/TodayScanner.tsx` | verified |
| 9.11 | Low | Test data sits inside `src/` | `src/lib/scanner/__fixtures__/games.ts` (4,300 lines) | verified |
| 9.12 | Low | A leftover from another hosting service | `CNAME` at the root | verified |

**9.1 The status document.** It says several workstreams are "not started" while their code is on `main` behind
switches, and says `newEventPage` and `dashboardRail` are off when they are on. It is also the only place the
roughly 109 numbered decisions are recorded, and code comments cite them by number ("decision 82") with no index.
A newcomer cannot find a decision without searching six megabytes.
*Fix (M):* a one-page current status generated from `features.ts`; a short decisions index (number, one line,
date); move the old document to an archive folder; delete the tests that pin it.

**9.2 Runbook.** Deploying, rolling back a deploy, what to do when a migration fails, rotating a secret, turning a
switch on, restoring data, and who is alerted are described only in workflow comments, if at all. For an
all-volunteer association this is the difference between a ten-minute fix and a lost weekend.
*Fix (M):* one page, `docs/runbook.md`.

**9.3 Switches as debt.** Switches are ordinary values at run time, not compile-time constants, so code behind an
off switch still ships to browsers, and old code behind an on switch stays in the first-load files (the old home
page, header and footer among them). Each switch that has been on for a release should be removed along with its
old path.

**9.4 Large files.**

| Lines | File | Comment |
|---|---|---|
| 2,558 | `src/pages/TournamentManagePage.tsx` | 68 state variables. The director's whole event day in one component; any state bug here hits a live tournament. Split by tab. |
| 1,794 | `src/pages/AdminNewsletterPage.tsx` | 47 state variables. |
| 1,568 | `src/areas/admin/newsletter/useIssue.ts` | A state machine written as one hook. |
| 1,426 | `functions/utils/admin/campaigns.ts` | Recipients, checks, sending and audit together. |
| 1,309 | `src/pages/DashboardPage.tsx` | 17 role comparisons inline. |
| 1,241 | `src/pages/TournamentDetailPage.tsx` | The public entry flow and its overlay (10.1). |
| 1,187 | `functions/utils/clubs/emails.ts` | Many templates in one file. |
| 1,099 | `src/pages/AdminEmailPage.tsx` | Overlaps the newsletter page it predates. |

The newsletter editor is about 9,000 lines across eight files: the largest feature by code and the hardest for a
volunteer to pick up. `functions/db/schema.ts` (1,464) and the contract files are long and fine.

**Health of the code itself** is good: strict TypeScript, no `@ts-ignore`, clear boundaries between `domain/`,
`functions/` and `src/areas/`, and pricing rules shared between browser and server through `domain/` instead of
being copied. Comments lean heavily on workstream and step numbers, which mean nothing without the index above.

---

## 10. Accessibility and performance

| # | Severity | Finding | Where | Status |
|---|---|---|---|---|
| 10.1 | High | The registration confirmation is a hand-built overlay, not a dialog | `src/pages/TournamentDetailPage.tsx:73-84, 128`; same pattern in `ConfirmDialog.tsx:13-23` and `DirectorsModal.tsx:93-100` | verified |
| 10.2 | Medium | Nothing happens on a page change: no scroll reset, no focus move, no announcement | router setup in `src/App.tsx` | absence verified; effect suspected |
| 10.3 | Medium | 18 of 33 inline error messages are not announced | including Register, Contact and the registration overlay | verified |
| 10.4 | Medium | New live pages: about 600 server calls a minute for 200 viewers, each with a database read before the cache check | `functions/api/tournaments/[id]/live.ts:37` | code verified; load suspected; feature is off |
| 10.5 | Medium | The sign-in library is fetched on every first visit | `src/contexts/AuthContext.tsx:390` | verified; see `lazyAuth` |
| 10.6 | Low | The first load is budgeted by file count, not by size | `scripts/check-chunks.ts:27-31`; `check:bundle` is not in CI | verified |
| 10.7 | Low | A 2.4 MB logo is drawn at 120 pixels on an admin page | `public/lca-logo.jpg`; `src/pages/AdminEmailPage.tsx:114, 134` | verified |
| 10.8 | Low | About 2.2 MB of source pictures and template leftovers in `src/assets` | `src/assets/LCA_Slide_*.jpg` | verified |
| 10.9 | Low | Feed pictures are linked from social networks with no fallback when a link expires | news and social sections | suspected |
| 10.10 | Low | The home page's function waits on a database read, with no time limit, to add one preload tag | `functions/index.ts:25-40` | suspected |
| 10.11 | Low | Two copies of the same dialog library are installed | `package.json` | verified |

**10.1 The entry overlay.** This is the live paid flow. The overlay has no dialog role, does not trap focus, does
not close on Escape, its close button has no name, and its error text is not announced.
*Scenario:* a keyboard or screen-reader user presses Register. Focus stays on the page behind; they tab through
the page under the overlay and cannot find, or cannot leave, the confirmation.
*Fix (S):* use the dialog component the project already has. Same for the other two.

**10.2** *Fix (S):* on each page change, scroll to the top, move focus to the main heading, and announce the new
title.

**10.4** *Fix (S–M), before `newLive` goes on:* check the cache before the database, add back-off and jitter to
the polling, and pause when the tab is hidden.

**Reduced motion** is honoured in the style sheets and in the scripted animations that were read. **Fonts** are
served from the site itself, in a modern format, with swap. **Pictures:** the hero is served in two modern
formats at three widths with a preload; champion lists use small copies (160 files, 2.0 MB in all) with lazy
loading. **Loading:** 71 pages load on demand; the heavy libraries (documents, editor, maps, scanner) load only
when used. Recent work on layout shift, caching and tap-target size is sound.

---

## What is solid

- Amounts are computed on the server; the payment signature check uses the raw body, a five-minute tolerance and a
  constant-time comparison; settling is idempotent.
- Complete guard coverage on write endpoints; consistent scoping for directors, club representatives, board seats
  and families; link tokens are random, hashed, expiring and single-use.
- A careful rate limiter and spam check where they are used.
- All queries are parameterised; no user text reaches SQL in site search.
- News posts and email bodies are cleaned and escaped; server-drawn pages escape every field.
- A single source of truth for the schema, with a test that catches drift in both directions, and a guard that
  refuses to run preview commands against production.
- A proper Central-time module with daylight-saving handling.
- A database outage cannot take the pages down.
- Member deletion is a single guarded transaction.
- The mail engine's de-duplication, pacing, unsubscribe and scheduled-send guards.
- 176 of 183 endpoints under real integration tests.
- A clean lock file and no shipped advisories.
- Strict TypeScript and clear module boundaries.

## What this review did not cover

- Anything held in a dashboard: card processor settings, sign-in project settings, Cloudflare secrets, bindings,
  branch protection, and plan limits.
- The production database's contents and which migrations it has applied.
- A run of the test suite, a build, or a browser session; bundle sizes and rendered behaviour are inferred.
- Read in part only: the bodies of the newsletter and group-mail handlers (guards and switches were confirmed),
  the AWS request-signing code, the letter cleaner, the blossom matching inside the pairing engine, the console's
  service worker file, and the scanner's offline queue.
- Whether the two fixes in progress (2.1 and 2.2) are complete; they are not on `main`.
