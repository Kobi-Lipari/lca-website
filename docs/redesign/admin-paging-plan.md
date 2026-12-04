# Paging for the admin members and tournaments lists: plan

Written Thursday, December 3, 2026. A plan only. No code changes with it.

This is item 4 of the site load list. Items 1 to 3 (the home feed, the dashboard's entries and the two payments indexes) are in pull request 204. Item 4 was left out of that pull request because it touches five screens and moves counts from the browser to the server.

## Where things stand

`GET /api/admin/members` (`functions/api/admin/members.ts`) reads every member who is not a guest, with their club, sorted by name, in one query with no limit. An LCA admin or an observer gets every column (`m.*`). Any other reader allowed by `requireMemberDirectory` gets six columns: id, name, email, US Chess ID, membership status and expiry.

The browser calls it through `adminGetMembers()` in `src/areas/membership/api.ts`. Every screen below gets the whole list and does its own search or filter.

`GET /api/tournaments` (`functions/api/tournaments.ts`) reads every event the reader may see (`t.*` with the club's name and colour), with no limit. Admin › Tournaments and the Workspace's events list both read it through `getTournaments()` and draw it with `TournamentList` (`src/areas/admin/components/TournamentList.tsx`).

## The five screens fed by `/api/admin/members`

| Screen | File | What it does with the list | What it truly needs |
| --- | --- | --- | --- |
| Admin › Members | `src/pages/AdminPage.tsx` (`MembersSection`) with `src/areas/admin/components/MembersTable.tsx` | Draws every row. Filters by Active, All or No name yet. Searches name, email and US Chess ID across every member. The heading counts: "12 active", "3 matches of 540", "540 total, of which 4 with no name yet". After a change to a role, club, membership or name, it updates the row in place. After a delete, it drops the row. | One page of rows for the current filter and search. The counts for the heading. The row a change returns, to put in place. |
| Admin › Board seats | `src/areas/admin/components/BoardSeatsPanel.tsx` | A search box offers up to 6 members by name or email, leaving out the seat's current holders. | Up to 6 matches for a typed search, without the holders. |
| Directors window | `src/areas/admin/components/DirectorsModal.tsx` | After 2 letters, matches name or email across every member. | The matches for a typed search of 2 letters or more. |
| Workspace › Member lookup | `src/pages/WorkspacePage.tsx` (`LookupPanel`) | Draws `MembersTable` read-only, for a director or club rep checking a membership. | The same as Admin › Members, with the six columns. |
| Email page's member pool | `src/pages/AdminEmailPage.tsx` | After 2 letters, offers up to 6 members by name or email, leaving out people already added. Also maps typed addresses to members by email, and fills in members for a list's rows. | Up to 6 matches for a typed search. A lookup of given email addresses. |

Three of the five (Board seats, Directors, Email) only ever show up to 6 or a short list of matches. They read the whole list to search it in the browser. A server search with a limit serves all three.

## How the Members tab's counts and filters would come from the server

A new query form on the same endpoint, so today's answer stays for any caller that does not ask for it:

`GET /api/admin/members?filter=active|all|unclaimed&q=<text>&limit=100&offset=0`

The answer adds, beside `members`:

- `total`: the rows matching the filter and search, for "N active", "N matches", "N total" and "N with no name yet".
- `all`: every member who is not a guest, for "3 matches of 540".
- `unclaimed`: members with no name yet, for "of which 4 with no name yet". Read only while `memberImport` is on, as today.
- `nextOffset`: the offset of the next page, or null on the last.

The rules move into SQL as they stand in the browser today:

- Active: `membership_status = 'active'`.
- No name yet: `full_name = ?` with `PAST_MEMBER_NAME` from `domain/members/pastMember.ts`, the same constant `needsProfile` reads.
- Search: name, email or US Chess ID containing the text, case blind (`LIKE ? ESCAPE '\'`, with `%` and `_` escaped). With a search, the filter is ignored, as today.
- Order: by name, then id, so pages never overlap.

The three counts come from one `SELECT` with `COUNT(*)` and two `SUM(CASE ...)` terms, sent in the same `db.batch` as the page. That is one round trip.

The page shows 100 rows and a "Show more" button under the list. The button is a real button, at least 44 by 44 pixels, and says how many are left: "Show 100 more (340 left)". After it loads, the focus stays on the button, or moves to the first new row if none are left. While loading, the button reads "Loading…" and is disabled. Nothing else on the tab changes.

A change to a row (role, club, membership, name) already returns the member. The tab keeps putting it in place, as today. A delete drops the row and lowers the counts by one, then reads the counts again in the background so they stay true.

## Search past 500 rows

Search runs on the server over every member, not over the rows loaded so far. So a member on row 900 is found from the first page.

- The search box waits 250 ms after the last key before asking, and drops an answer that comes back after a newer one.
- A search of 1 letter is allowed on the Members tab, as today. The pickers keep their 2 letter minimum.
- `LIKE '%text%'` reads the whole members table each time. That is fine at today's size (a few hundred rows). If the table grows past about 20,000 rows, a full text index (`fts5`) on name, email and US Chess ID is the next step. It would be a migration of its own, numbered when it is written.

For the pickers (Board seats, Directors, Email), a small endpoint, or the same endpoint with `limit=6`, answers the matches. Board seats sends the holders to leave out (`exclude=id1,id2`). The Email page sends the ids already added. The Email page's lookup by email becomes `?emails=a,b,c`, at most 90 a call, the size the mail gate already uses.

## The tournaments list the same way

`TournamentList` splits the list into current events and completed ones. The completed ones sit behind "Show completed". Completed events are the part that grows every year.

- `GET /api/tournaments?status=current` answers events not completed. That is today's first screen, unchanged.
- `GET /api/tournaments?status=completed&limit=50&offset=0` answers completed events, newest first, read only when "Show completed" is pressed, with "Show 50 more" under them.
- Without `status`, the answer is today's, for every other caller.
- Every rule on who sees which draft (`listedWhere`, the club rep's club, the events a director directs, the regional representative's clubs, the president's own drafts) stays in the server's `WHERE` as it is, so a page never shows an event the full list would hide.

The admin tournaments list has no search today, so none is added.

## How many pull requests, and in what order

Four, each well under 40 files.

1. **Server: the paged and searched members answer.** `functions/api/admin/members.ts`, its contract in `domain/contracts`, a contract test, and an integration test with made-up members: the counts against the old browser rules, search past row 500, the role safety of the six columns, and rows read before and after. Today's answer unchanged without the new query. About 6 files.
2. **The three pickers.** Board seats, Directors and the Email page ask the server for matches. Tests that each still offers the same members and leaves out the same ones. About 8 files.
3. **The Members tab and the Workspace lookup.** `MembersTable` reads a page, the counts and "Show more". Unit tests for the heading's words, the button's focus and its loading state, and the browser accessibility checks at phone and desktop width, light and dark. About 10 files.
4. **Tournaments: completed events on demand.** The `status` query on `/api/tournaments`, `TournamentList`'s "Show completed" reading its first page, "Show 50 more", and tests that each reader sees exactly the events the full list gives them. About 8 files.

Pull requests 1 and 4 can go in parallel. Pull requests 2 and 3 each need 1. Once 2 and 3 are in, and no screen reads the whole list any more, a short fifth change could drop the unpaged answer. That is only worth it if nothing outside the site reads it.

## Choices

1. **Four pull requests as above, "Show more" rather than numbered pages (recommended).** Smallest change on screen: the lists look the same, with one button at the foot. Keeps the browser's in-place updates working. Search covers every member from the first page.
2. **Numbered pages (Previous, 1, 2, 3, Next) instead of "Show more".** Easier to say where a member is, but a change on screen for every admin, and a row updated in place can move to another page.
3. **Server search only, no paging.** Pull requests 1 and 2, plus the Members tab sending its search to the server while still reading every row when there is no search. Cuts the pickers' reads, which are the most frequent, but the Members tab still reads every member on opening.
4. **Leave as is until the members table passes about 2,000 rows.** Today's lists are a few hundred rows. The reads are small next to the ones pull request 204 removes. Costs nothing now, and the plan above waits.
