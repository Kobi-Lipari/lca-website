# Group email today: a brief for letting the clubs use the newsletter's page

Written Tue, Nov 24, 2026, starting 05:32 UTC. Read only. Code: scratchpad/join-wt (main, head c1df31b "Revert \"Open tournament testing\""). Notes: scratchpad/docs-wt/docs/redesign. Record: join-wt/REDESIGN_STATUS.md.
All paths below are relative to join-wt unless they start with docs/redesign (then they are under docs-wt).

In one line: Group email today sends only two things, the LCA newsletter (to active members) and a note to Specific people (account mail), and only LCA admins, the president and the media manager can reach it; no club, representative or keeper can send any member mail anywhere on the site.

## 1. Group email as it is

### The page and its tabs
* Route: src/App.tsx:258 `/admin` and :264 `/admin/:section`, both `RoleProtectedRoute roles={ADMIN_PANEL_ROLES} ... allowMediaManager`. The section is `email` (src/pages/AdminPage.tsx:90 `{ id: 'email', label: 'Group email', icon: Mail }`), drawn by `case 'email': return <AdminEmailPage embedded mediaManager={mediaManager} />` (AdminPage.tsx:246).
* The page: src/pages/AdminEmailPage.tsx (1047 lines). Three tab sets:
  * :65 `TODAY_TABS` = "Groups of members", "Specific people" (used only with mailLists off).
  * :66 `NEWSLETTER_TABS` = "The LCA newsletter list", "Specific people" (mailLists on, which it is today).
  * :68 `MEDIA_MANAGER_TABS` = "The LCA newsletter list" alone.
* With mailLists on the page opens on the newsletter tab (:352 `useState<Mode>(FEATURES.mailLists ? 'newsletter' : 'groups')`) and "Groups of members" is never drawn. The record says so at REDESIGN_STATUS.md:5759.
* Who sees the section in Admin: AdminPage.tsx:134 to :139: `canUseMailing(role)` (admin or observer) or an officer who holds the Media manager seat get it; others get Admin with `email` filtered out. The media manager with no admin role gets `MEDIA_MANAGER_GROUPS` (:111, "Communications" with Group email alone) and any other Admin address is sent to `/admin/email` (:145).
* Account menu: src/components/layout/Navbar.tsx:106 to :107 adds "Group email" for the media manager; :111 to :112 adds "Newsletter" (`/admin/newsletter`) with mailPage on for `lca_admin`, `lca_observer` or the media manager.

### Every kind of message a person can send from it
1. **The LCA newsletter** (tab "The LCA newsletter list"). Client: `sendNewsletter` (src/areas/admin/api.ts:297), after `window.confirm(\`Send to the LCA newsletter list (${...willGet} addresses)?\`)` (AdminEmailPage.tsx:543). Server: POST functions/api/admin/mail/newsletter.ts:65, guard `requireListMailer` (:66), 404 unless `MAIL_LISTS_ON` (:68), and `if (senderNow() === 'resend') return errorResponse(WAITS_FOR_SES, 409)` (:73). `MAIL_SENDER` is `'resend'` (functions/utils/mail/switches.ts:50), so **this Send is refused with 409 today**; the button is drawn off while `waitsForSes` (AdminEmailPage.tsx, the disabled list near :845). Stop: POST functions/api/admin/mail/newsletter/stop.ts:27, same guard.
2. **Specific people** (tab "Specific people"). Start from nobody, search members by name or type any address, people without an account included. Client: `createCampaign({... onlySelected: mode === 'people', extraEmails})` (AdminEmailPage.tsx:517 to :525). Server: POST functions/api/admin/campaigns.ts:52, guard `requireMailer` (:53). Help line (AdminEmailPage.tsx:84): "For a note about a person's own membership, entry or request. News goes to the LCA newsletter list, which honors each person's choices."
3. **Groups of members** (role, club, membership status). Code still present (AdminEmailPage.tsx:41 to :51 option lists, :752 to :759 the three menus) but not reachable in the page while mailLists is on. **The server does not refuse it**: functions/api/admin/campaigns.ts reads no switch; with `onlySelected` false it runs `resolveRecipients(context.env.DB, filter)` (:64), and an empty filter means every member (functions/utils/admin/campaigns.ts:131 to :133).
4. Not on this page but the same mailers: **emailing a tournament's entrants**, POST functions/api/admin/tournaments/[id]/announce.ts:23, called by `adminAnnounce` (src/areas/events/api.ts:420) from src/pages/TournamentManagePage.tsx.

### Audiences
| Audience | Where | Rule in code |
|---|---|---|
| All members | Groups of members, hidden | `SELECT id, email, full_name, guardian_id FROM members` (campaigns.ts:68), one per address (`onePerAddress`, :89) |
| A club's members | Groups of members, hidden | `club_id IN (...)` on `members` (campaigns.ts:123 to :125). The brief says this goes: REDESIGN_SPEC.md:2129 "the group email's \"by club\" audience ... go once `newClubs` is on" (D17) |
| By role, by membership status | Groups of members, hidden | `role IN`, `membership_status IN` (campaigns.ts:119 to :129) |
| A region | none | No region audience exists in Group email or anywhere else. The only region mail is the monthly check to representatives (below) |
| A tournament's players | tournament page, not Group email | announce.ts:47 to :56: registrations not withdrawn, not waitlisted, `m.role != 'guest'`, not `@walkin.lca.invalid` |
| The newsletter list | newsletter tab | functions/utils/mail/lists.ts:91 `m.membership_status = 'active' AND m.role <> 'guest' AND m.email IS NOT NULL AND ${listAddressSql(...)}`; the only audience in `AUDIENCES` (:119) |
| Hand picked and typed addresses | Specific people | at most 200 typed addresses (campaigns.ts:31 `MAX_EXTRA_EMAILS = 200`) |

### Who may send each
* `canUseMailing` (functions/utils/auth.ts:208): `member.role === 'lca_admin' || member.role === 'lca_observer'`. Comment :186 to :198: the observer is "meant for the president"; the officer is "the same minus the mailing tools".
* `requireMailer` (auth.ts:213): `requireAdminView` then `canUseMailing`, else 403 "Group email is limited to admins and the LCA Observer". `requireAdminView` (:304) lets observers in without a second factor and sends an admin through `requireAdmin` (second factor required, :143 to :151). Guards all five campaign methods: campaigns.ts GET and POST, campaigns/preview.ts:10, campaigns/test.ts:18, campaigns/[id].ts:9.
* `requireListMailer` (auth.ts:245): president always; admin with second factor; while `MAIL_LISTS_ON`, the holder of the Media manager seat (`sendsAsMediaManager`, :283, via `holdsMediaManagerSeat`) with a second factor; anyone else gets `LIST_MAILERS_ONLY` (:267) "Group email is limited to LCA admins, the president and the media manager." Guards the newsletter's methods and the page's four (issue.ts:51 and :63, issue/start.ts:48, issues.ts:28, test.ts:110).
* Per sender:
  * LCA admin: newsletter, Specific people, entrants (any event).
  * President (`lca_observer`): the same.
  * Media manager: newsletter only. Comment auth.ts:241 to :244: "the media manager ... reaches only WS16's own endpoints and never today's typed-in addresses or hand-picked members; the newsletter's test goes to their own account's address alone."
  * LCA officer: none, unless they hold the Media manager seat (K's decision 52).
  * Club representative (`club_rep`): only the entrants of their club's events (`canManageTournament`, functions/utils/admin/permissions.ts:64 to :73). Refused by both Group email guards.
  * Regional representative: only entrants of club events in their region, while `REGION_EVENTS_ON` (permissions.ts:88 to :89); refused by both Group email guards.
  * A club keeper (any of the above who keeps a listing): no member mail of their own.
  * An event's assigned director: its entrants (permissions.ts:79).

### The rules that leave people out
* Newsletter: the audience above, then the gate for list mail (functions/utils/mail/gate.ts:9 to :21): `not_sendable` (walk in placeholders, reserved names, the site's own domain and documentation names), `do_not_send`, and `opted_out` ("the person turned that list off, or stopped all optional mail, or a spam report's mark stops it"). The tab's own words (AdminEmailPage.tsx:740): "Every address on an account with an active membership, once. Left out: {turnedOff + stoppedAll} who turned the newsletter off and {doNotSend} that no longer receive mail."
* Specific people and any plain campaign: under the engine's rules (on, since `engineRulesOn()` is `MAIL_LISTS_ON || MAIL_SENDER === 'ses'`, functions/utils/mail/rules.ts:16) the batch reads `openLoopGate` (campaigns.ts:860) and sends with no `kind: 'optional'` (campaigns.ts:737 to :738), so only `not_sendable` and `do_not_send` apply; no choice stops it (domain/mail/lists.ts:35 to :36: "'event' is event and account mail, Group email's Specific people among it ... no choice ever stops it").
* Entrants: `openLoopGate` under the rules (announce.ts:76), the same two refusals.

### The footers
* Newsletter: per person footer from `listMailParts` (campaigns.ts:532), words in domain/mail/footer.ts:26 to :27: "You're getting the LCA newsletter because this address is on an LCA member's account." and "Unsubscribe from the LCA newsletter", plus "Email preferences" (:36), and the two one click headers. No postal address (decision 23, D41).
* Group email plain campaign: `wrapBrandedEmail(env, subject, body_html)` with no list footer (campaigns.ts:865); comment "Group email's page is the same for everyone; a list's carries each person's own footer." Preview footer line: "Questions? Just reply to this email and it will reach us." (AdminEmailPage.tsx, BrandedEmailPreview).
* A footer is written for LCA tournament email too (footer.ts:30 to :31) but no list sends on it yet.

### Senders and reply address
* Plain campaign: `from: env.FROM_EMAIL ?? DEFAULT_FROM`, `replyTo: env.REPLY_TO_EMAIL ?? DEFAULT_REPLY_TO` (campaigns.ts:223 to :225). domain/mail/addresses.ts:23 `DEFAULT_FROM = 'noreply@louisianachess.org'`, :26 `DEFAULT_REPLY_TO = '[LCA's inbox]'`.
* Newsletter: `LIST_SENDERS` (addresses.ts:45 to :47) holds one entry only: `'lca-newsletter': { from: 'newsletter@news.louisianachess.org', name: 'Louisiana Chess Association' }`. A list with no entry is refused: `NO_LIST_SENDER_WORDS` "Not sent yet: this deployment has no sender for this list." (campaigns.ts:479, :563).

### Test sends
* Plain: POST functions/api/admin/campaigns/test.ts (requireMailer), subject `[TEST] ...` (:34), any valid address, no footer.
* Newsletter: POST functions/api/admin/mail/newsletter/test.ts (requireListMailer), real footer and links, kind `'test'`; the media manager's goes to their own address alone (TEST_TO_OWN_ADDRESS, comment :39 to :46). An LCA admin may tick "Send the test through Amazon SES" (AdminEmailPage.tsx:302 `SesTestChoice`, drawn only for `role === 'lca_admin'`).
* Page note (:77): "Test emails are marked [TEST] in the subject. They do not count toward send history and do not appear in it."

### History
* "Send history" column (AdminEmailPage.tsx:1026). Plain: GET /api/admin/campaigns, `ORDER BY created_at DESC LIMIT 50` over all of `email_campaigns` (campaigns.ts:42 to :47). On the newsletter tab the column shows the newsletter's last 10 instead (lists.ts:206 `LIMIT 10`, `list_id` bound to the newsletter). The media manager's page has no history column, only "Recent newsletters" under the tab.
* Audit: `group_email_sent` (campaigns.ts:150) and `announcement_sent` (announce.ts:89). No audit row for tests.
* Use on production: "Group email has never been used (0 campaigns)" (docs/redesign/ws16-plan-notes.md:10, measured Tue, Nov 10, 2026). I did not read production.

## 2. What the clubs work added for sending, and what is switched on

### Clubs work (WS09) and mail
* No member mail for clubs, representatives or keepers was built. Searches of src/areas/clubs and of the record's WS09 section (REDESIGN_STATUS.md:3674 to :5492) for "Email your clubs", "fourth tab", "club's own sending" find nothing built; `grep "Email your clubs" src` finds nothing.
* What WS09 sends is event mail to the volunteers, not to members:
  * The save notice to the region's representatives when someone else saves a listing: functions/utils/clubs/emails.ts:187 `sendClubSaveNotice`, at most once an hour (record "WS09 checkpoint U: the save notice at most once an hour", REDESIGN_STATUS.md:4533).
  * The monthly check to every holder of an active regional seat whose seats keep a club: functions/utils/clubs/monthlyCheck.ts; the LCA admin's "Send this month's check now", POST functions/api/admin/clubs/monthly-check.ts, `requireAdmin` (:52); `TIMED_SENDS = 10`, `PRESS_SENDS = 45` (monthlyCheck.ts:74, :83). Words: `MONTHLY_CHECK_WHY` "You get this because you are a regional representative." (emails.ts:225).
  * Event review mails: `reviewAskedEmail`, `approvedEmail`, `changesAskedEmail` (emails.ts:381, :416, :453).
* The contact relay (D29) has no endpoint yet: functions/api/clubs holds only [id].ts, [id]/logo.ts and confirm/[token].ts.
* What the WS09 plan reserves for later (docs/redesign/ws09-plan.md:248 to :258, "Where the mail work's later part meets WS09", "built by neither stream until the mail stream gives its word"):
  * "A club's own sending. A fourth tab, Email, beside Listing, News and Events, on Your club's page and on the club's page in My region. It opens the mail page with the club already chosen. The club's list, its footer words, its sender and its audience are the mail stream's."
  * "A representative's sending. One button in My region's header, \"Email your clubs\", beside Post club news. It goes out on each chosen club's list from that club's address, naming the representative inside; a representative has no sending address of their own."
  * "A club's tournament send-out. ... addressed to the LCA tournament email list on the club's behalf. For now LCA admins, the president and the media manager send it."
  * "Follow becomes the sign-up to a club's list when clubs' lists exist."
  * "The monthly check, the relay and every other WS09 email stay event mail and belong to no list."

### Switched on today
* src/lib/features.ts: `clubEmailHidden: true` (:174), `newClubs: false` (:201), `clubKeepers: true` (:234), `regionEvents: true` (:237), `mailLists: true` (:244), `mailPage: true` (:247), `newLook: false` (:44).
* `SHIPPED_ON` is not in src/lib/features.ts; it is in test/a11y/builds.spec.ts:29: `const SHIPPED_ON = ['clubEmailHidden', 'mailLists', 'clubKeepers', 'mailPage', 'regionEvents']`.
* Server constants: functions/utils/mail/switches.ts:32 `MAIL_LISTS_ON = true`, :43 `MAIL_PAGE_ON = true`, :50 `MAIL_SENDER: MailSender = 'resend'`, :57 `WORKERS_PLAN: WorkersPlan = 'paid'`, :64 `COMPLAINT_STOPS_OTHER_SENDERS = true`; functions/utils/clubs/pages.ts:24 `CLUB_PAGES_ON = false`, :34 `CLUB_KEEPERS_ON = true`, :44 `REGION_EVENTS_ON = true`; functions/utils/clubs/publicAnswer.ts:22 `CLUB_EMAIL_HIDDEN = true`.
* No switch named `mailTools` or `mailLater` exists in features.ts or switches.ts, though the record and plans name both (AC15, AC17; docs/redesign/ws16-p2-plan.md:244).

## 3. The newsletter's own page against Group email

| The newsletter's page (src/pages/AdminNewsletterPage.tsx, /admin/newsletter) has, Group email does not | Group email (src/pages/AdminEmailPage.tsx, /admin/email) has, the page does not |
|---|---|
| A stored letter in `newsletter_issues` (migrations/0061_newsletter_issues.sql), saved with a version and "changed by" check (409 with `changedBy, changedAt`, issue.ts:28, :85) | Send. The page's Send is "drawn and not yet available: the real Send comes with the move to Amazon SES" (src/areas/admin/newsletter/FootBar.tsx:60 to :61); Help says "Sending to members from this page is not available yet." (HelpWalkthrough.tsx:59) |
| Templates: "Blank letter", "Monthly newsletter", "Results and thanks", "Short notice" (domain/mail/letter.ts:144, :161 to :169), in TemplateChooser.tsx | Stop sending a newsletter that is going out |
| "Your last newsletters": up to 20 letters sent or set aside and plain sends (functions/utils/mail/issues.ts:480 `LIMIT 20`), "Use this" to start from one | Specific people: hand picked members and up to 200 typed addresses, as account mail |
| The navy email layout (domain/mail/newsletterLayout.ts), subject and preview line (`preheader` column), From line shown | Send history of every campaign (last 50) |
| "Add an event" line (AddEventForm.tsx, eventLine.ts), Make bigger, side preview and phone sheet, six step Help walkthrough | The count with "Who gets it" and the From line on the tab |
| Test of the stored letter to one's own address (test.ts:114 `testOfLetter`) | Test to any address (plain) and, for an LCA admin, the test through Amazon SES |
| One open letter for the whole list, shared by every sender: unique index `newsletter_issues_one_open ON newsletter_issues (list_id) WHERE campaign_id IS NULL AND set_aside_at IS NULL` (0061) | Groups of members code (hidden, server still accepts it) |
| Columns for later: `send_at`, `scheduled_by`, `pinned_at`, `pinned_name` (0061); no code outside functions/db/schema.ts reads `pinned_at` | Tournament entrants mailing sits on the tournament page, not here |

Both: the same audience count (CountCard reads `getNewsletter`), the same list footer, the same guard (`requireListMailer`) for the newsletter parts.
The plan said the plain tab's writing box would become a link with mailPage on (docs/redesign/ws16-p2-plan.md:242: "its writing box becomes one link"). **The code does not do this**: AdminEmailPage.tsx never reads `mailPage` and has no link to `/admin/newsletter`; the only links to it are in Navbar.tsx:112.

## 4. What the notes and K's decisions say

Decisions are numbered in docs/redesign/ws16-k-decisions.md; D and Q items are in the record's WS16 section.

### Who may email whom
* Decision 13: "representatives' and clubs' own sending comes in part two, because who is on a club's list has to be decided first (the brief's D17 has players not associated with clubs)."
* Decision 14 and 17: the media manager may do "the newsletter and Group email, the site's News posts and the announcement banner, and nothing else" (17).
* Decision 36 (2): "for now LCA admins, the president and the media manager may send on behalf of a club"; (1) "a club's tournament send-out goes to LCA's tournament email list, sent on behalf of the club, so a club reaches every member who gets tournament email"; (4) "step 11's list is named \"LCA tournament email\"".
* Decision 52 (1): "an LCA officer who holds the Media manager seat may send the newsletter: the seat is what counts, whatever the person's role".
* Decision 56 (3): "one writer at a time, and one letter: everyone who may send the newsletter sees and edits the same open letter, a scheduled one included, and while a letter is scheduled or sending no second one can be started or scheduled, so two copies cannot go out". K's words: "make sure that everyone with access to the newsletter can see and edit the actively shceduled one so we dont have multiple copiies going out".
* Q43 (REDESIGN_STATUS.md, WS16): Specific people is "not theirs [the media manager's], since it reads members' records beyond what sending needs ... (assumed, K to confirm)".
* AC11: "officers, plain members, club reps, an admin or media manager without a second factor and a former seat holder are refused".
* docs/redesign/ws16-p2-plan.md:107 "D3, clubs' and representatives' own sending: with WS09." and :100 "The club group and the senders page come with clubs' sending in WS09."

### Consent and email choices
* Decision 4: "Opt-outs live in our own database, per list ... The LCA newsletter is one list. Each club is its own list. An unsubscribe link removes the person from that one list only: someone who leaves one club's mail still gets the newsletter and every other club's mail."
* Decision 10: "every member's address on the site may be on the LCA newsletter list from the start: members are on it unless they opt out. Addresses that are not members' are not covered by this and are not added without their own request."
* Decision 18: "A spam report stops all of the person's optional mail from other senders (every club's list, representatives' mail) but not LCA's main mailers: the official LCA tournament email, the LCA newsletter and reminders to renew." Built as `COMPLAINT_STOPS_OTHER_SENDERS = true` and `mail_lists.main_mailer`.
* Decision 36 (3), K: "all recommended, except 3 which is b (because there is no audit for a, if they gave us their email they bought a lca membership at some point anyway)": people added by hand need no tick; "The engine's rules still apply to added people ... anyone who unsubscribed, bounced or reported the mail as spam is left out, and every email carries the one-click unsubscribe".
* D34 (record): "One preferences page shows every list a person is on, with a choice that stops all optional mail".
* Q45 (record): Groups of members held back "until it has a list of its own, and Specific people as account mail for a note about a person's own membership, entry or request", settled by K Nov 10.
* Q46 (record, open, "assumed, K to confirm"): the member groups' list reaches "(a) accounts with an active membership, as for the newsletter".

### "The newsletter is for active members only"
* D38 (record): "Settled by K: you need to be active to get the newsletter, a rule; the list is not widened to lapsed members or to every address unless K says so (Q40)."
* Q40: "Settled by K on Tuesday, November 10, 2026: \"you need to be active to get the newsletter\", a rule, not widened unless K says so." The code comment functions/utils/mail/lists.ts:12 to :15 quotes it.
* Decision 28 is cited for it in docs/redesign/ws16-plan-notes.md:229 ("it goes to accounts with an active membership (decision 28)").

### Partner events
* I found no decision, note or code that uses the words "partner event" or "partner events" in the files I searched (ws16-k-decisions.md, ws16-plan-notes.md, ws16-p2-plan.md, ws16-brief-section.md, ws09-plan.md, REDESIGN_STATUS.md WS09 and WS16 sections, src, functions). See "open".
* The nearest: decision 34, K: "we should also create template trouanment registration send outs that my president can see to solve the problem of helping clubs advertise their tournamnets." Decision 35, K: "we should also look at how we can select which email handle to use for the send (like selecting which club it is being sent on behalf of) making sure this is selected when using a club oriented template etc." Decision 24: "we wont have tournaments hosted in site yet so will be mannually linking kingregistration tournaments".

### Senders
* Decision 6: "club mail from an address per club at clubs.louisianachess.org, shown under the club's own name, with replies going to the club's own mailbox. One shared clubs subdomain, not a subdomain per club".
* D36 (record): "LCA tournament email's sender is written with WS16 step 11, and a club's in part two."
* ws09-plan.md:253: "the editor's \"Email for messages\" is the mailbox replies go to".

### Replacing or keeping Group email
* No decision replaces Group email with the newsletter page. What is written:
  * docs/redesign/ws16-p2-plan.md:243: "When the plain box goes for good: with WS08's admin home, which already rebuilds that page."
  * ws16-plan-notes.md:156 (later homes table): "WS08's admin home part: Group email moves into the grouped sidebar's Email group, \"Group email & history\" (brief line 1863) ... part two's newsletter page ... takes the writing".
  * REDESIGN_SPEC.md:1883: "The existing tools stay but move under the groups: group email, site banner, members table and export, ...".
  * ws16-brief-section.md:85: "`requireMailer` and today's five campaign endpoints keep their guard, their files and their place on the pending list until WS08's admin home part rebuilds Group email."
  * Record REDESIGN_STATUS.md:5764: WS08's admin home part "keeps the rule that Specific people is account mail for a note about a person's own membership, entry or request; Groups of members comes back on LCA tournament email with WS16 step 11."
  * ws16-plan-notes.md:223 (launch scripts): "any later bulk mail goes through Group email, because Group email carries the do-not-send list, the opt-outs and the unsubscribe the scripts skip."

## 5. The hard parts a clubs version would meet (facts)

### Audiences other than the newsletter list
* Only one audience is written: `AUDIENCES = { [NEWSLETTER_LIST_ID]: NEWSLETTER_AUDIENCE_SQL }` (functions/utils/mail/lists.ts:119); "a list with none written is refused" (record, WS16 step 4 note).
* `mail_lists` has `kind` and `club_id` columns ready (migrations/0060_mail_lists.sql:50 to :57) and `LIST_KINDS = ['newsletter', 'tournaments', 'club']` (domain/mail/lists.ts:16), but only two rows are written, `lca-newsletter` and `lca-tournaments` (0060:65). No club rows, no club choices.
* Who is on a club's list is undecided (decision 13; Q49 "who is on a club's list and who sends for clubs and regions"). Players are not tied to clubs (D17; REDESIGN_SPEC.md:2129 retires the "by club" audience). Today's only club link for a player is `members.club_id`, which that line says is "read only for a `club_rep`'s own club" once `newClubs` is on.
* A region audience would need clubs to regions (`clubs.region`, `seat_regions`, permissions.ts:98 to :109) and then a list per club; no such query for members exists.
* LCA tournament email (`lca-tournaments`) has footer words but no audience SQL and no `LIST_SENDERS` entry, so a send on it is refused today.

### One sender address or many
* `LIST_SENDERS` has one entry (addresses.ts:45 to :47). `listMessage` takes `from` from `LIST_SENDERS[listId]` (campaigns.ts:530 to :534) and `replyTo` from `REPLY_TO_EMAIL ?? DEFAULT_REPLY_TO` (:536), so every list today replies to one mailbox. Decision 6 asks for a per club address at clubs.louisianachess.org with replies to the club's mailbox; that is not built and needs DNS and Amazon setup.
* The page shows one fixed From line: ws16-p2-plan.md:100 "Today there is one sender ... The page shows the one sender, with no list to open."

### Who may see whose drafts and templates
* One open letter per list (unique index in 0061) and one guard for all senders: every person `requireListMailer` admits sees and edits the same letter (decision 56 (3)). Nothing in issue.ts or issues.ts limits a letter by `created_by`; the issues list (issues.ts, utils/mail/issues.ts:469 to :480) shows everyone's last 20.
* Templates are code (`STARTERS`, domain/mail/letter.ts:161); there is no template table. `pinned_at` and `pinned_name` exist on letters only (0061). No migration 0073 in migrations/ (the last is 0072_regions_by_seat.sql).
* Every newsletter route is under `/api/admin/mail/newsletter` and the page's route under `/admin` with `ADMIN_PANEL_ROLES` plus the media manager (App.tsx:262 to :263); a club rep or representative is not let in.

### Sending limits
* Batch sizes on Workers Paid: `{ requestBatch: 40, requestDeadlineMs: 20_000, sweepBatch: 300, sweepCampaigns: 20 }` (functions/utils/mail/plan.ts:92); 400 ms between sends (`SEND_INTERVAL_MS`, campaigns.ts:198); comment plan.ts: "At 400 ms between sends, 300 take two minutes, inside the five between runs."
* One newsletter sending at a time: POST answers 409 `ALREADY_SENDING` (newsletter.ts:87). A second list sending beside it is not handled by any code I read.
* Amazon SES: `MAIL_SENDER = 'resend'` today, so list mail cannot go (newsletter.ts:73). The plan notes (ws16-plan-notes.md:13) record the sandbox as "verified recipients and the mailbox simulator only, 200 a day, one a second" until Amazon approves real sending; I found no line saying approval has come.
* Typed addresses capped at 200 a Group email (campaigns.ts:31). Entrants mailing loops one by one in the request with no batch cap (announce.ts:79 to :86).

### Tests that would move
Files that name AdminEmailPage, the campaign endpoints, `requireMailer`, `createListCampaign`, AdminNewsletterPage or `/api/admin/mail/newsletter` (grep over test/):
* Group email page: test/unit/admin-email-newsletter.test.tsx, test/unit/admin-media-manager.test.tsx, test/unit/fixtures/admin-email-today.tsx, test/unit/fixtures/admin-page-today.tsx.
* Campaigns and guards: test/integration/campaigns.test.ts, campaigns-once.test.ts, observer.test.ts, officer-regions.test.ts, media-manager.test.ts, media-manager-officer.test.ts, media-manager-seat.test.ts.
* Newsletter server: test/integration/newsletter.test.ts, newsletter-edges.test.ts, newsletter-issues.test.ts, newsletter-issues-edges.test.ts, newsletter-chooser-roundtrip.test.ts, newsletter-event-line.test.ts, newsletter-page-test.test.ts, newsletter-test-own.test.ts, contracts/newsletter.test.ts, contracts/newsletter-issues.test.ts, ses-path.test.ts, ses-path-edges.test.ts, ses-events.test.ts.
* Newsletter page: test/unit/admin-newsletter-*.test.tsx (bar, bar-edges, chooser, chooser-edges, edges, event, focus, help, page, refused, save, sheet, test).
* Wiring and words: test/unit/routes.test.ts, api-split-modules.test.ts, fixtures/api-fetch-paths.json, fixtures/api-added-since-split.json, mail-plan.test.ts, mail-step3-words.test.ts, mail-step4-words.test.ts, mail-newsletter-layout.test.ts, mail-link-files-closure.test.ts, scopes-edges.test.ts, test/a11y/seeded-data.spec.ts, and the record tests test/unit/redesign-status-ws16-*.test.ts and several redesign-status-ws09-*.test.ts.
* Switch tests: test/unit/mail-switches.test.ts ("holds the two equal"), test/a11y/builds.spec.ts:29 (`SHIPPED_ON`).
