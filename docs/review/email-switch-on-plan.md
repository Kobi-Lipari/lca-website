# Turning on the one Email page: plan and risks

Status: prepared, not turned on in production. This note sits beside the change that sets `mailOnePage` and `mailRequestsTab` to true in `src/lib/features.ts`. The change lives on a preview branch only.

## What goes on

- `mailOnePage` and `mailRequestsTab` go on together. The Requests tab shows only while `mailAsk` is on, and `mailAsk`, `mailTournaments` and the server switches are already on. The count of switches is unchanged.
- Nothing on the server changes. No migration, no function, no server constant is touched.
- The Resend fallback is held until about Sunday, December 27, 2026. This change does not touch it.
- Retiring Group email's own page, the old ask panel editor and the old addresses is a later step (part E) and is not in this change.

## What changes for each kind of person

**Everyone signed in**
- The header's account link reads "My LCA" instead of "Profile". Its address is still /dashboard.
- The account links that only some people had in the bar's More menu (Admin panel, Workspace, Board inbox, Group email, Newsletter, My region's clubs) are gone from the header. The new header's My LCA menu and the phone's Menu sheet drop the same role rows and keep My LCA, Family when it applies, Membership card, and Log out.
- My LCA gains a "Your tools" section at the top, in place of the tools card, with one row for each tool the person holds. A member with no tool sees no Your tools section.

**LCA admin**
- Your tools has Admin panel, Email (with a count when club requests wait), Board inbox when they hold a seat, and any event rows they hold.
- /admin/mail is the Email page with three tabs: Write (the newsletter, a tournament advertisement and a letter to chosen people), Requests (clubs' requests to announce an event, oldest first, with the count on the tab) and Sent (the sends, with the Not delivered list under them).
- The letter to chosen people is written on the Write tab. Members are found by name through the names only search, and typed addresses are still allowed for an admin.
- Admin's own Email section sends them to /admin/mail.

**President seat holder**
- Same Email page as an LCA admin, as before the same rules for who may send. Their Group email and Newsletter header links become one Email row in Your tools. A President who is not an admin no longer has a Group email link in the bar; the row in Your tools replaces it.

**Media manager (a member who holds the seat)**
- Your tools has an Email row. The Email page shows the newsletter and the tournament advertisement cards and the letter to chosen people, to members picked by name only (no typed addresses). Sent shows the newsletter and advertisement sends and the seat's own letters.
- The Group email link in the bar is gone. /admin/email sends them to /admin/mail.

**LCA Observer**
- No change to what they may do. An Observer who holds neither seat that sends mail is shown a short line on the Email page that it is for admins and the two seat holders. Their Admin (view only) row moves from the menu into Your tools. An Observer who holds the Media manager seat gets the Email row like any seat holder.

**Club rep**
- Your tools has Your club's page, and for each event of theirs that may be announced a row in the words of its state ("Write the email you would like LCA to send about it.", then "Asked on ..."). No Email row.
- They write the request on the asker's view, /admin/tournaments/:id/announce. The event page's old editor panel shows only the state and a link there. The Email page's own address sends them back to Admin's home.

**Tournament director**
- Same as a club rep for their own events: a "Manage" row for each event and the asker's rows. No Email row.

## Old addresses and what happens to them

| Old address | With the switch on |
|---|---|
| /admin/email (Group email) | Sent on to /admin/mail. A query on the address is not kept. |
| /admin/newsletter | Sent on to /admin/mail/newsletter, keeping the query (for example ?kind=tournament). |
| /admin/mail/people | Sent on to /admin/mail?tab=write&kind=people. |
| /admin/:section for the email section | Sent on to /admin/mail. |
| The asker's page /admin/tournaments/:id/announce | New, drawn only with both switches on. |

## Risks found

1. **Links in sent emails and the to-do list.** Held-letter notices link to /admin/newsletter and /admin/email, and a Not delivered item on My LCA links to /admin/email. All of them still work, since both addresses are sent on. A Group email notice's link loses nothing, because it has no query. Cheap follow-up, not needed to turn on: point those links straight at /admin/mail in part E.
2. **Bookmarks.** Bookmarks of /admin/email, /admin/newsletter and the old header links keep working through the redirects above. A bookmark of /admin/email with a query would lose the query.
3. **Header habit.** Every signed-in person sees "My LCA" in place of "Profile", and leaders lose their bar links. A short note to the board and admins before the change goes live would help them find Admin and Email in Your tools.
4. **The old header (newNav off).** The old header draws no account links at all with the switch on. The site ships with the new header on, so this only matters if the new header is turned off.
5. **People search.** With the switch on, the letter pickers find members through the names only search (GET /api/admin/mail/people-search) instead of Group email's own picker. The picker has its own tests and the a11y email project reads it.
6. **No server change and no data change.** Turning it off again is the same one line each in `src/lib/features.ts`, with the tests that pin it moved back. The server accepts calls either way.
7. **Tests that pinned today's behavior.** About twenty unit files read today's header, Group email's page or the old ask panel with the real switches. They now hold the two switches off in their own mocks, as they do for other shipped switches, so the old code keeps its coverage until part E retires it. The My LCA menu rows in the persona fixture, the switch pins and the a11y build pins moved to the new behavior, and new cases read the Menu sheet and My LCA menu with the switch on and off.
8. **Browser builds.** The a11y-on build takes its switches from the app, so it now runs with both on, and its specs read My LCA in the header. The a11y-off build, which stands for the site with the redesign switches off and today's header, now names both switches off, so its specs for Profile and the account links still read what they were written for. The a11y-email build names both switches on itself, so it stays correct even if the app turns one off.

## Check before turning on in production

- Run the unit suite, the mail integration contracts and the a11y email project on the final tree.
- Look at the pictures in `docs/review/email-switch-on/` on the shots branch.
- Confirm the Resend fallback hold is still in place (it is a separate decision, about December 27).
