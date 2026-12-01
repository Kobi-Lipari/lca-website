# Clubs on the newsletter's page: the second reader's check

Started Tue, Nov 24, 2026, 06:05 UTC (date -u). Read only; no test, no build. Code: scratchpad/join-wt (main, c1df31b). Notes: scratchpad/docs-wt/docs/redesign. Briefs: next/group-email-brief.md, next/send-brief.md, next/templates-brief.md.

## 0. The draft was not there

next/clubs-options/options-draft.md did not exist at 06:05 or at the last look before this file was written; the folder itself did not exist (I made it to write this file). So nothing below is a line by line challenge of the draft. It is the check any option must pass, built from the briefs and the code, so the drafter (or the next reader) can hold the draft against it. Every option in the draft should be read against sections 1 to 5.

## 1. Facts an option is likely to get wrong (checked in code)

1. No club, representative or keeper can send member mail anywhere today. Group email admits only `lca_admin`, `lca_observer` (the president) and the Media manager seat (functions/utils/auth.ts:208 canUseMailing, :213 requireMailer, :245 requireListMailer). A club rep reaches only its own events' entrants (permissions.ts:64 to 73, announce.ts); a regional rep only club events in its region (permissions.ts:88 to 89).
2. "Clubs' sending" as the other stream's lead describes it (regional rep to their region's clubs' lists, club rep to their own club's list, a daily cap with a refusal in plain words) is NOT built on main or on any ws09 branch I searched (git grep over origin/redesign/ws09-clubs-v, -w, -x, ws09-region-on, club-email-switch-on, ws09-keepers-on-build for "daily cap", "Email your clubs", club send code: nothing). The WS09 plan reserves it for later (docs/redesign/ws09-plan.md:248 to 258) and decision 13 puts it in part two "because who is on a club's list has to be decided first". So "keep what the clubs stream built" is, for most items, "build what the clubs stream planned". An option that says "move clubs' sending onto the page" moves nothing; it builds it.
3. What the lead's list does name that exists: the save notice with its hourly limit (functions/utils/clubs/emails.ts:187 sendClubSaveNotice, :16 and :177 "at most once an hour for one club and one person saving"). That is event mail to regional reps about a listing save; it belongs to no list (ws09-plan.md: "The monthly check, the relay and every other WS09 email stay event mail and belong to no list"). It has nothing to do with the newsletter page and must not be routed through it.
4. The only daily limit in code is the comment on functions/api/admin/tournaments/[id]/approval.ts:88 to 93: "everything the site sends shares a limit of 100 emails a day" (SUBMITS_A_DAY = 5). That is the mail service's account limit today (Resend), and the Amazon sandbox is 200 a day (ws16-plan-notes.md:13). There is no per sender or per list daily cap and no refusal words for one.
5. Lists: only `lca-newsletter` and `lca-tournaments` rows (migrations/0060_mail_lists.sql:65). `kind = 'club'` and `club_id` exist as columns, no rows. Only one audience SQL (functions/utils/mail/lists.ts:119 AUDIENCES), the newsletter's: active, not guest, has address (lists.ts:91). A list with no audience is refused.
6. Senders: LIST_SENDERS holds the newsletter only (domain/mail/addresses.ts:45 to 47); every list replies to REPLY_TO_EMAIL ?? '[LCA's inbox]' (campaigns.ts:536). Decision 6's per club address at clubs.louisianachess.org with replies to the club's mailbox needs DNS, Amazon identity and the IAM policy (checklist section 7 allows only noreply@ until section 11).
7. Footer words exist for the two LCA lists only (domain/mail/footer.ts:24 to 33, typed to those two ids). No club footer.
8. The page stores one open letter PER LIST (unique index newsletter_issues_one_open on list_id, 0061:34) and every person requireListMailer admits sees and edits it (decision 56 (3)). "Your last newsletters" is the list's last 20, not the person's (functions/utils/mail/issues.ts:456 to 497). Templates are code (domain/mail/letter.ts:161 STARTERS); the saved templates being built now, if they follow the templates brief's (b), are shared by everyone the guard admits.
9. One sending at a time is per list (lists.ts:266 `WHERE NOT EXISTS (... list_id = ?2 AND status = 'sending')`), so a club list and the newsletter could send together; nothing caps the two together.
10. The page's Send does not send yet (FootBar.tsx:60 to 61, AdminNewsletterPage.tsx:666 to 668), and list mail cannot leave while MAIL_SENDER is 'resend' (switches.ts:50; send.ts:244). Any "clubs send from the page" option waits on both the page's step 6 and the cutover.
11. Group email has never been used on production (0 campaigns, ws16-plan-notes.md:10, Nov 10).

## 2. How each kind of option hurts a person (check the draft for each)

A. Club rep or regional rep let onto /admin/newsletter or its endpoints with the guard widened.
   * They would see and edit the LCA newsletter's one open letter and its last 20 sends (one letter per list, no created_by filter, issues.ts). Fix: a club's letters live on the club's own list id, and every newsletter endpoint takes the list from the server's rule for the signed in person, never from the request body; the LCA list stays behind requireListMailer unchanged.
   * They would see LCA's saved templates and other clubs' (templates (b) share by "everyone the guard admits"). Fix: a template row carries list_id (or club_id) and is read only for lists the person may send on; LCA's pinned starters may be read by all, written by LCA only.
   * Route: App.tsx:262 to 263 keeps the page under ADMIN_PANEL_ROLES; letting reps in through that route also opens other admin sections unless the fallback is checked. Fix: a separate route (a club's Email tab, as ws09-plan.md:248 drew) that renders the same editor component.
B. A club's advertisement sent on the newsletter list. That breaks "the newsletter is for active members only" in spirit (D38, Q40) and decision 4 (a person who leaves one club's mail still gets the newsletter; the reverse must hold too) and puts a club's mail behind "Unsubscribe from the LCA newsletter". Fix: a club's mail goes only on that club's list or, for a tournament send-out, on LCA tournament email on the club's behalf (decision 36 (1)), never on lca-newsletter.
C. A shared daily limit that a club send uses up. With 100 a day shared by all site mail today (approval.ts:90) and 200 in the Amazon sandbox, one club send to its list on the newsletter's day would leave the newsletter, and receipts and reminders (same seam, deliver()), unsent; the rows wait as "later" and the sweep retries, so the newsletter goes out late, not in the plain words the lead asks for. Fix: a per day budget in code that keeps a reserve for main mailers (mail_lists.main_mailer = 1) and event mail; club sends refuse past their share with plain words ("Your club has sent N of its M emails today. Try again tomorrow, Wednesday, November 25, 2026."), with weekday.
D. Mail to people not on the club's list. "Who is on a club's list" is undecided (decision 13, Q49; D17 says players are not tied to clubs; REDESIGN_SPEC.md:2129 retires "by club"). Using members.club_id would mail people who never chose the club. Fix: no club audience until it is decided it; the smallest honest audience is Follow becoming sign up (ws09-plan.md), so the list starts empty.
E. A regional rep sending "to their region" built as one campaign over many clubs' members: a person on two clubs' lists gets two copies, or one copy with the wrong club's footer. Fix: one campaign per club list (the plan's "on each chosen club's list from that club's address"), one per address within a list, and the count shown per club and in total before Send.
F. Typed addresses. Specific people takes up to 200 typed addresses of people with no account (campaigns.ts:31). Giving clubs a typed box would mail people with no consent (decision 10: non member addresses "are not added without their own request"). Fix: no typed addresses on club lists.

## 3. What an option tends to forget (each must be answered)

1. Email choices page and unsubscribing: each club list needs its row on the preferences page (D34) and its one click unsubscribe that leaves that list only (decision 4); a spam report on a club's mail stops all other senders' optional mail but not LCA's main mailers (decision 18, COMPLAINT_STOPS_OTHER_SENDERS).
2. Footer words per list: LIST_FOOTER_WORDS is typed to the two LCA ids; a club needs "You're getting email from <club> because you chose to follow it." (or the words) and "Unsubscribe from <club>'s email". The seam refuses list mail with no footer (send.ts:230), so a missing entry fails safe but silently.
3. History: Group email's 50, the tab's 10, the page's 20 are all per list or global; a club rep must see only its own list's history and LCA admins all. The audit row group_email_sent must name the list, the club and the sender (it names the list today, newsletter.ts:89 to 93).
4. Test send's recipient: the page's test goes to the signed in person's own address only (test.ts:114, TEST_TO_OWN_ADDRESS). Keep that for club senders; never a typed address.
5. Bounce list: mail_do_not_send is global; a club send must read it (it does if it uses the list path). A club rep must not see who is on it.
6. The daily cap (section 2 C) and the shared service limit.
7. The hourly notice limit: keep sendClubSaveNotice out of the page; it is event mail.
8. From and Reply-To: per club From needs decision 6's address and setup; until then a club's mail would go "From Louisiana Chess Association" and replies would reach LCA's Gmail, not the club. Say so on the page, or wait.
9. The count before Send: CountCard reads getNewsletter, the newsletter's count; a club list needs its own count from the same audience SQL the send uses.
10. No postal address in any email; navy layout carries none today, keep it so for club looks.
11. A switch: every user visible change ships off and needs the yes; previews never touch production data (club lists must be seeded on preview only).
12. Partner events: a club advertising a tournament hosted elsewhere links to the organiser's site; the "Add an event" line (eventLine.ts) must not draw a Register button or a count for a partner event.
13. Migration number: 0073 must be agreed with the clubs lead (migrations/README.md:66 to 76); the saved templates build is likely taking it now.

## 4. What "entirely replace Group email" loses today

Each thing a person can do at /admin/email that the newsletter page does not:
1. Stop a newsletter that is sending (stop.ts; page has no Stop until step 6).
2. Specific people: a note to hand picked members and up to 200 typed addresses, as account mail that no choice stops (campaigns.ts:52; Q45 keeps it for "a note about a person's own membership, entry or request"). This is not list mail and cannot move onto a list page without changing its kind.
3. Test to any address (LCA admin and president), and the LCA admin's "Send the test through Amazon SES" (AdminEmailPage.tsx:302). The checklist's part B step 10 (simulator bounce and complaint addresses) depends on this test; removing it blocks the SES checks.
4. Send history across every campaign (last 50), not only one list's.
5. The real newsletter Send itself, until the page's step 6 is built (today it is the only send path, though refused while Resend sends).
6. The count with "Who gets it" and the left out numbers on the tab (the page has a count too; check the words match).
7. Groups of members (hidden, but the server still accepts it, campaigns.ts:64; empty filter means every member). Replacing the page without retiring this endpoint leaves an unreachable "mail everyone" door open; retiring it is a server change with tests (campaigns.test.ts and others).
8. The president and LCA admin reach Group email without the Newsletter menu item's conditions; the media manager's own Admin landing is /admin/email (AdminPage.tsx:145). Replacing it moves the media manager's landing.
Not lost: tournament entrants mail lives on the tournament page (announce.ts), not Group email.
Also: the notes already place Group email's future with WS08's admin home ("Group email & history", ws16-plan-notes.md:156; ws16-brief-section.md:85 keeps requireMailer and its five endpoints until then). Replacing it from WS16 crosses WS08's line; one should be told.

## 5. A smaller first step

Ship nothing that lets a club or representative in. First step, LCA side only, switched off, needs the yes:
* On the page, a template "Club tournament announcement" (decision 34, the board already draws it) whose From is chosen first (decision 35: "a template made for a club requires the club to be chosen before the email can be sent"), sent by the people who may send today (decision 36 (2): LCA admins, the president, the media manager) on LCA tournament email on the club's behalf (decision 36 (1)), naming the club inside.
* That needs: lca-tournaments' audience SQL and LIST_SENDERS entry (WS16 step 11, already planned), its footer words (already written, footer.ts:30 to 31), the page's Send (step 6), and the cutover. No club list, no new role, no new guard, no club audience decision.
* It answers the "offer the other clubs its use for their advertisements" in the way K already decided, and keeps every rule the clubs lead named, because the server's rule (requireListMailer) does not change.
Then, second: Decides who is on a club's list (Q49) and the per club sender (decision 6); only then a club's own list and a club Email tab that opens the same editor on that club's list.
Group email stays until WS08's admin home rebuilds it; its Specific people and SES test stay where they are.
