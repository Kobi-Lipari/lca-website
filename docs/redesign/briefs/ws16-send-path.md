# Send brief: the real send and Amazon SES

Scout run started Tue Nov 24 2026, 05:24 UTC. Read only. Code read at join-wt, main at c1df31b (Revert "Open tournament testing"). Notes read at docs-wt/docs/redesign. Paths below are relative to join-wt unless they start with docs/redesign, which means docs-wt/docs/redesign.

Summary in one line: today a newsletter can only be really sent from Group email's newsletter tab, through POST /api/admin/mail/newsletter, which refuses with 409 while `MAIL_SENDER` is 'resend'; the cutover for that path is one server constant, but the newsletter's own page needs more than that constant before its Send can send.

The keys the owner asked about ("where do i find these keys"): the notes put them in Amazon IAM, not in the code. docs/redesign/ws16-setup-checklist.md section 7 (line 89 on) makes the IAM user `lca-site-mail`, and line 119 says: "Security credentials, **Create access key**; choose **Application running outside AWS** ... The page shows the **access key ID** and the **secret access key** once". Section 8 (lines 121 to 135) says where each goes in Cloudflare (table lines 127 to 130; Pages steps line 133; worker steps line 134).

## 1. How a newsletter is really sent today, from Group email's newsletter tab

### The page: src/pages/AdminEmailPage.tsx

1. Tabs, line 66: `[['newsletter', 'The LCA newsletter list'], ['people', 'Specific people']]`; the media manager gets only the newsletter tab, line 68.
2. The Send button, lines 842 to 848: `disabled={sending || waitsForSes || newsletterSending || newsletter === null || !canPreview}`, words `'Send to the LCA newsletter list'`.
3. Why it is off today, line 611: `const waitsForSes = newsletter?.sendsThrough === 'resend'`, and line 851 shows `{WAITS_FOR_SES}` beside it.
4. The one confirm before sending, line 543: ``window.confirm(`Send to the LCA newsletter list (${newsletter?.summary.willGet ?? 0} addresses)?`)``. Then line 548 calls `sendNewsletter({ subject: subject.trim(), bodyHtml: body })`.
5. Stop, line 561: `window.confirm("Stop the newsletter? Addresses not yet reached won't get it.")`, then `stopNewsletter()`.
6. Test, line 582: `const service = sesTest && newsletter?.sendsThrough === 'resend' ? { service: 'ses' as const } : {}`; the box "Send the test through Amazon SES" is drawn for `role === 'lca_admin'` only (lines 303 to 312).
7. Polling while a newsletter is sending, lines 425 to 435.

### The calls: src/areas/admin/api.ts

`getNewsletter` line 289 (GET /api/admin/mail/newsletter), `sendNewsletter` line 297 (POST same), `sendNewsletterTest` line 311 (POST /api/admin/mail/newsletter/test), `stopNewsletter` line 321 (POST /api/admin/mail/newsletter/stop).

### The server, step by step: functions/api/admin/mail/newsletter.ts, onRequestPost (lines 65 to 99)

1. Line 66: `requireListMailer` (who may send, below).
2. Line 68: 404 unless `MAIL_LISTS_ON` (it is `true`, functions/utils/mail/switches.ts line 32).
3. Line 70: body through `newsletterRequestSchema`, which is only `{ subject, bodyHtml }` (domain/contracts/mail.ts lines 103 to 106).
4. Line 73: `if (senderNow() === 'resend') return errorResponse(WAITS_FOR_SES, 409)`. This is the line that stops every real send today.
5. Line 75: 503 `LINK_KEY_MISSING` without `MAIL_LINK_SECRET`.
6. Line 78: 400 `NOBODY_ON_THE_LIST` when `newsletterCounts(db).willGet === 0`.
7. Lines 80 to 87: `createListCampaign`; null means 409 `ALREADY_SENDING`.
8. Lines 89 to 93: audit row `'group_email_sent'` with campaign id, count and list.
9. Line 95: `context.waitUntil(drainCampaign(context.env, made.campaignId))`; answers 201 `{ campaignId, totalRecipients, status: 'sending' }`.

The words: WAITS_FOR_SES is "The newsletter goes out through Amazon SES, which this site does not send through yet. You can write it and send yourself a test." (domain/mail/newsletterWords.ts line 20). ALREADY_SENDING is "The newsletter is already sending. Wait for it to finish." (line 23).

### The list: functions/utils/mail/lists.ts

1. Who is on it, line 91: `m.membership_status = 'active' AND m.role <> 'guest' AND m.email IS NOT NULL AND` a list address; line 97 takes each address once, trimmed and lowercased.
2. The campaign is made in one `db.batch` (lines 254 to 295): the campaign row only while no other newsletter is sending (line 266), filter_json carrying the list and the link key check (line 268); a contact for every audience address (lines 270 to 274); recipient rows (lines 276 to 288).
3. The gate that leaves people out, at creation, lines 283 to 285: no 'out' choice on the list, `c.optional_off_at IS NULL` (stopped all optional mail), and not in `mail_do_not_send`.
4. The same three are counted for the page in `newsletterCounts` (lines 149 to 175), `willGet` being what is left.

### Sending the rows: functions/utils/admin/campaigns.ts (under the engine's rules, which are on because `MAIL_LISTS_ON` is true, functions/utils/mail/rules.ts line 16)

1. `drainCampaign` line 923 goes to `drainUnderRules` line 943.
2. Batch sizes, functions/utils/mail/plan.ts line 92 (WORKERS_PLAN is 'paid', switches.ts line 57): request batch 40, request deadline 20,000 ms, sweep batch 300 across up to 20 campaigns. Pause between sends `SEND_INTERVAL_MS = 400` (campaigns.ts line 198).
3. `runUnderRules` (lines 811 to 909), in order: write off rows marked by a run that died (`WRITTEN_OFF_WORDS`); `listFault` checks the list's sender, footer words and that the link key matches the one the campaign was made with, and a fault writes its words on the next row and sends nothing (lines 830 to 836); claim; read the do not send gate once for the batch, and rows it refuses are taken out as skipped (lines 845 to 865); mark each row just before its send; send; record.
4. The footer and one click links: `sendRuled` (lines 728 to 758) builds each message with `listMessage` (line 526), which takes the list's From from `LIST_SENDERS`, and `listMailParts` (functions/utils/mail/footer.ts) for that person's footer and the two headers `List-Unsubscribe` (one HTTPS address) and `List-Unsubscribe-Post: List-Unsubscribe=One-Click`. The seam refuses list mail without them (functions/utils/mail/send.ts line 230). The look is `wrapBrandedEmail` → `renderEmail` (campaigns.ts lines 146 to 159), today's Group email look, not the navy newsletter look.
5. History rows: `email_campaigns` (status 'sending', 'completed' or 'failed', sent, failed and skipped counts) and `email_campaign_recipients` (status and error words per address). The tab's history is `newsletterSummary` (lists.ts lines 200 to 239): the last 10 sends and `waits`, the error words of the next untried row.
6. Failure part way: an answer of "later" puts this row and the untried rows back and ends the batch (lines 884 to 887), and the whole run for an answer every send would meet (throttle, account on hold, key fault, limit); an answer that does not prove the service refused is never tried again (`NO_CLEAR_ANSWER_WORDS`, line 470); a run past `CLAIM_HELD_MS` (10 minutes) or past its deadline puts back what is left (lines 875 to 880). What is left is sent by the five minute sweep in the daily-emails worker (`sweepUnderRules`, lines 1004 to 1033).
7. While Resend sends, list mail never leaves: send.ts line 244 answers `waitForSes` with "Not sent yet: list mail goes out through Amazon SES only." (line 146), and the row waits untried.
8. Stop: functions/api/admin/mail/newsletter/stop.ts calls `stopListCampaign` (lists.ts lines 312 to 340): untried rows failed with "Not sent: the send was stopped.", a row already marked sending is left to its run.

### Who may send: functions/utils/auth.ts requireListMailer (lines 245 to 264)

1. `lca_observer` (the president, per the comment on line 229) is let in at line 251 with no second factor check.
2. `lca_admin` needs a second factor, line 252: `return secondFactorMissing(request) ?? authed`.
3. The Media manager seat holder (any role but admin or observer, line 284, read at each request through `holdsMediaManagerSeat`) needs a second factor, lines 259 to 262, else 403 "Two-factor sign-in is required to send group email. Set it up in your account security settings." (line 270) with `mfaRequired: true`.
4. Anyone else: 403 "Group email is limited to LCA admins, the president and the media manager." (line 267).
5. The test through Amazon SES is for `lca_admin` only (newsletter/test.ts line 120, words "Only an LCA admin can send a test through Amazon SES."); a media manager's test goes to their own address only (line 122).

## 2. How the code chooses the mail service

1. functions/utils/mail/switches.ts line 50: `export const MAIL_SENDER: MailSender = 'resend'`. Its comment, lines 46 to 48: "It changes only in a pull request of its own (the cutover, whose fallback is the same line back), never by a setting ... 'ses' only with WORKERS_PLAN 'paid'".
2. functions/utils/mail/rules.ts lines 10 to 12: `senderNow()` returns `MAIL_SENDER`. Line 16: `engineRulesOn()` is `MAIL_LISTS_ON || MAIL_SENDER === 'ses'`.
3. Everything that reads `senderNow()` (searched functions, src, workers): only functions/utils/mail/send.ts (line 194, `senderFor`) and functions/api/admin/mail/newsletter.ts (line 59, GET answers `sendsThrough: senderNow()`; line 73, the 409). The Group email tab reads `sendsThrough` (AdminEmailPage.tsx lines 582, 611). The newsletter's own page calls `getNewsletter` but keeps only the counts (AdminNewsletterPage.tsx line 372) and never reads `sendsThrough`.
4. send.ts lines 184 to 187: `TRANSPORTS = { resend: sendThroughResend, ses: sendThroughSes }`. Line 194: `return mail.kind === 'test' && mail.through === 'ses' ? 'ses' : senderNow()`. So `through: 'ses'` makes that one test go through Amazon whatever `MAIL_SENDER` says, and puts it under the gate (line 237). Only the type of a test (line 83) carries `through`.
5. functions/utils/mail/ses.ts: region `SES_REGION = 'us-east-1'` (line 42); configuration set `SES_CONFIGURATION_SET = 'lca-mail'` (line 45); endpoint `https://email.${SES_REGION}.amazonaws.com/v2/email/outbound-emails` (line 56); tags `kind` and `list` (lines 52 and 53); with either key missing it makes no request and answers "No Amazon SES key on this deployment." (lines 59 and 181). The From line is the message's own: `${mail.fromName ?? SENDER_NAME} <${mail.from}>` (line 93).
6. The From address for the newsletter: domain/mail/addresses.ts line 46, `'lca-newsletter': { from: 'newsletter@news.louisianachess.org', name: 'Louisiana Chess Association' }`. Event and account mail: `DEFAULT_FROM = 'noreply@louisianachess.org'` (line 23). Reply to: `DEFAULT_REPLY_TO = '[LCA's inbox]'` (line 26), unless `REPLY_TO_EMAIL` is set.
7. Names of every secret the Amazon path needs (functions/types.ts lines 49, 50, 57; workers/daily-emails/wrangler.toml lines 41 to 45): `SES_ACCESS_KEY_ID`, `SES_SECRET_ACCESS_KEY` (Pages production and the worker), `SES_SNS_TOPIC_ARN` (Pages production only), and `MAIL_LINK_SECRET` (both, the same value; `MAIL_LINK_SECRET_PREVIOUS` only when the key is changed). None on Preview.
8. The cutover in code: for every list email from Group email's tab and the worker's sweep it is one server constant, switches.ts line 50 to `'ses'`. Nothing in src/lib/features.ts names the mail service (it holds `mailLists: true` line 244 and `mailPage: true` line 247 only). `WORKERS_PLAN` is already `'paid'` (line 57), and test/unit/mail-switches.test.ts line 139 refuses 'ses' without 'paid'. The record's planned cutover change (REDESIGN_STATUS.md line 5938) is exactly that file plus one record line "`- **Amazon SES sends (WS16 step 8).**`" with the day. The same constant also moves all event and account mail (receipts, reminders, sign up mail) to Amazon, since every email goes through `deliver()`. Outside the code, the IAM policy in checklist section 7 (from line 89) allows only `noreply@louisianachess.org` until section 11 adds the newsletter's address. For the newsletter's own page the constant is not enough (part 4).
9. The daily-emails worker (workers/daily-emails/src/index.ts): two crons (lines 5 and 6, wrangler.toml line 19). The five minute one calls `sweepPendingCampaigns` (line 116), which under the rules sends list campaigns' leftover rows through the same `deliver()`, so it does send list mail, through the service `MAIL_SENDER` names, with its own copies of the SES keys and link key. Its daily reminders go through `trySendEmail` (line 266), event mail, the same seam.

## 3. The bounce and complaint receiver: functions/api/mail/ses-events.ts

Before it accepts anything (lines 13 to 16, and `liveTopic` lines 98 to 100): every answer is 404 unless `engineRulesOn()` is true (it is, by MAIL_LISTS_ON) and `SES_SNS_TOPIC_ARN` is set. Then in order (lines 18 to 34): body over the size limit 400; not JSON 400; TopicArn not equal to `SES_SNS_TOPIC_ARN` 400; wrong message type header 400; unreadable Timestamp 400; a SubscribeURL not on SNS's own host for the region over https 400; signature checked (`verifySnsMessage`), certificate fetched once with no redirect. Then: SubscriptionConfirmation is confirmed by one GET of its SubscribeURL (line 37); a Notification older than `SNS_MAX_AGE_MS` is taken with nothing written (line 42); a Notification goes to `applySesEvent` (line 45). Every refusal says "This notification was not accepted." (line 66).

The plan's own steps, in their order: docs/redesign/ws16-setup-checklist.md, "## Switch-on day, after checkpoint M merges, in this order" (line 242).

Part A, the switch-on (lines 244 to 252): steps 1 to 7 (runs green; secrets present; Bot fight mode; the two counts; the Media manager seat; merge the switch-on change; the first test). The record says the switch-on merged as pull request 133.

Part B, "Amazon SES's checks, which work in the sandbox (before the cutover)":
8. (line 256) "Amazon SNS, Topics, `lca-mail-events`, **Create subscription**: protocol **HTTPS**, endpoint `https://www.louisianachess.org/api/mail/ses-events`, **Enable raw message delivery** off. Within a minute it shows **Confirmed**. If it stays "Pending confirmation", stop and tell the lead: the cutover waits."
9. (line 257) Email feedback forwarding Disabled on `louisianachess.org` and `news.louisianachess.org`.
10. (line 258) The site's own test through Amazon SES by an LCA admin, box ticked, to the owner's verified address, then to `bounce@simulator.amazonses.com` and `complaint@simulator.amazonses.com`, then two read only SELECTs to see both rows.
11. (line 262) Three alarms (bounce rate 0.02, complaint rate 0.0005, NumberOfNotificationsFailed).
12. (line 266) Cloudflare Security Events check on `/api/mail/ses-events`.

Part C, "The cutover, once Amazon has approved real sending":
13. (line 270) Amazon has approved; no sandbox warning.
14. (line 271) Copy Resend's bounced addresses into Amazon's suppression list, reason Bounce; not the spam report ones.
15. (line 272) Workers Paid done.
16. (line 273) "Merge the cutover change the lead prepares: `MAIL_SENDER` `'ses'` ... Then check that its "Deploy scheduled-jobs worker" run is green."
17. (line 274) The second test through the live path, and a Specific people note from `noreply@`; if it does not arrive, `MAIL_SENDER` goes back to 'resend'.

Part D, "The first newsletter", step 18 (line 278). Part E, over the next days, steps 19 and 20.

Earlier set up the subscription depends on: section 4 (lines 46 to 75: set `lca-mail`, topic `lca-mail-events`, its access policy, event destination for Hard bounces and Complaints, retry policy) and section 5 (suppression list, bounces only).

## 4. What the page's step 3 would need to really send

1. Where Send is drawn: src/areas/admin/newsletter/FootBar.tsx lines 441 to 467, a button with `aria-disabled="true"` and `onClick={onSendNotYet}`, words from `SendWords` (lines 213 to 220, "Send to N people", or "Send"). The header says why, lines 60 and 61: "Step 3, Send, is drawn and not yet available: the real Send comes with the move to Amazon SES."
2. What a press does: src/pages/AdminNewsletterPage.tsx lines 666 to 668, `setBarSaid({ tone: 'note', words: WAITS_FOR_SES })`, always, whatever the service; it does not read `sendsThrough`. So setting `MAIL_SENDER` to 'ses' alone leaves the page's Send saying it waits.
3. Help is held the same way: AdminNewsletterPage.tsx line 811 passes `sendReady={false}` as a literal.
4. The phone has no Send: SidePreview.tsx line 371, "The sheet's foot, kept for page step 6's Send and Send later, which go in a row above "Back to writing"."
5. What the notes say page step 6 is: docs/redesign/ws16-p2-plan.md line 178, "**Step 6, test and send from the page, and the ways in**", and line 179: "`listMessage` takes an optional look and calls the navy layout. `createListCampaign` takes an optional letter: the look, the month and the preview line ride in `filter_json`, the insert also requires the letter open, unsent and at the version the page read, and one more statement in the same batch marks it sent. ... On the page: the test's result, one confirm, Sending with Stop sending, Sent, Stopped. On a phone: "Send a test to me" and "Send to 155 people" at the foot of the "See the email" sheet, each at least 48px." Its proof list is line 182 ("a letter is never sent twice (two presses, two tabs, a plain send under way) ... Send is never held for lack of a test (The answer 4) ... the confirm takes focus and gives it back").
6. What of step 6 exists today: only the test half. newsletter/test.ts lines 52 to 75 and 114 (a body with `issueId` tests the stored letter in the navy look, through the default service, "and no Amazon SES option"). The send half does not exist: `createListCampaign` takes no letter (lists.ts line 256), `listMessage` takes no look (campaigns.ts line 526), the send path draws with `wrapBrandedEmail` (today's look), `renderNewsletter` is used only by test.ts line 224 and SidePreview.tsx, and nothing in functions writes `newsletter_issues.campaign_id` (migration 0061 line 20; issues.ts only reads it).
7. The confirm the design asks for: ws16-p2-plan.md line 132, ""Send to 155 people?", with "Send" and "Not now"", then ""Sending, 40 of 155", with "Stop sending". "Sent to 155 people". "Stopped. 40 of 155 were sent."" and "Each refusal keeps today's words: Resend still sends, no link key, nobody to send to, one already sending." Line 126: "Board note E8, the confirm has no picture: one plain question". ws16-p2-plan.md line 90 says checkpoint P holds "Send with one confirm".
8. Sending later and schedule (for scale): ws16-p2-plan.md lines 187 to 209 (checkpoint Q, steps 7 and 8, switch `mailLater` with `MAIL_LATER_ON`), section 6 lines 258 to 275, decision 56 at line 279 ("4, do not force a test everytime"; "7 B").
9. What can be reused today: POST /api/admin/mail/newsletter as it stands (all refusals in order, the campaign, the drain, the audit row), POST .../newsletter/stop, GET .../newsletter for the count and `sendsThrough` and `waits`, and the test endpoint's letter form. What it cannot do as it stands: take a letter id and version, send the navy look, or mark the letter sent.
10. Not found: the record on main holds no WS16 part two section at all (grep for "WS16 part two" in REDESIGN_STATUS.md finds 0 lines), so "page step 6" and "Send to members" are not in the record on main; they are in docs/redesign/ws16-p2-plan.md and in the code's comments. The owner's decisions file ends at decision 77 (Thu Nov 19); none of its decisions names the real Send beyond decisions 73, 74 and 75 ("the real Send waits").

## 5. The tutorial's words: src/areas/admin/newsletter/HelpWalkthrough.tsx

How the words are made: `helpSteps(width, sendReady)` lines 47 to 84. `offFront` (lines 37 to 41) takes the title off the front of the board's sentence. Below are the words as a person reads them. Card chrome: "N of 6" (line 320), titles in h2, buttons "Skip" (468), "Back" (472), "Next" or "Done" (476); dialog name "Help, step N of 6" (415). Each card lights its target with a gold ring and, when it stands beside the target, draws a pointer (line 441; no pointer when it stands in the middle, line 263).

Card 1, all widths. Title (lines 48, 64): "Pick a template to start from".
Line 66 reads: "In the bar at the foot: a blank letter, a template or a past newsletter. It saves time: pick one, then change the words." MARK (a): "In the bar at the foot" says where the thing is.
Line 67: "If you have already written something, we ask before replacing it, and keep your words under Your last newsletters." MARK (b): "we ask".

Card 2, all widths. Title (line 70): "From". Words: "Who members see as the sender." No mark.

Card 3, all widths. Title (line 71): "Subject". Words: "The line people see in their inbox. Click it to change it." No mark.

Card 4, all widths. Title (line 74): "The letter". Words (line 75): "Click anywhere on the letter and type. It saves by itself." and "The "In this issue" list is made from your headings. It updates by itself." No clear mark. Could be read as (b) (how the list is made): "is made from your headings".

Card 5, computer (desk). Title (line 49): "What members will get". Words (line 80): "The side shows what members will get. It changes as you type." MARK (a): "The side shows" names where it is.
Card 5, tablet and phone. Title: "See the email". Words: "Shows what members will get. It changes as you type." No mark.

Card 6, phone (line 53). Title: "Send a test". Words: "Send yourself a test from a computer or a tablet." No mark.
Card 6, computer and tablet, as drawn today (sendReady false, line 59): title "Send a test to me"; words "Send a test to yourself first." and "Sending to members from this page is not available yet." Could be read as (b): the second sentence speaks about the page itself. The file's own comment line 15 says "Help never says what the page cannot do today." and lines 16 and 17 say step 6 "says sending to members from this page is not available yet."
Card 6, computer and tablet, once Send is wired (sendReady true, line 58, not drawn today): "Send a test to yourself first. Then send."

Tests that pin these words:
1. test/unit/admin-newsletter-help.test.tsx lines 192 to 201 (STEP1 and MIDDLE, every card 1 to 4 word for word), 203 to 210 (computer cards 5 and 6), 212 to 217 (tablet card 5, card 6 title), 219 to 227 (phone cards 5 and 6), 229 to 234 ("Then send." only when wired), 236 to 240 (no "pin", no "History"), 771 and 776 (spoken "Step 2 of 6. From. Who members see as the sender."), 1225 to 1227 (card 6 words on the real page), 1295 to 1305 (no dash, no USCF, no "tap", "Click it to change it.", "Click anywhere on the letter", six cards).
2. test/unit/redesign-status-ws16-p2-step5c.test.ts lines 70 to 88 (`cardWords()` reads helpSteps from the source) and 125 to 131 (every card line must appear in quotes in the REDESIGN_STATUS.md block "#### WS16 part two, page step 5, third part: Help and "Add an event"", line 57). That block heading is not in REDESIGN_STATUS.md on main today.
3. Other files name the titles too (found by a search for "Pick a template to start from", "What members will get", "Send a test to me"): test/unit/admin-newsletter-bar.test.tsx, admin-newsletter-bar-edges.test.tsx, admin-newsletter-bar-forms.test.tsx, admin-newsletter-page.test.tsx, admin-newsletter-sheet.test.tsx, admin-newsletter-chooser.test.tsx, admin-newsletter-chooser-edges.test.tsx, admin-newsletter-event.test.tsx, admin-newsletter-test.test.tsx, admin-newsletter-focus.test.tsx, redesign-status-ws16-p2-step4.test.ts, step4b, step5, step5b, and test/integration/newsletter-page-test.test.ts. Most of these name the bar's buttons, not the cards; not read line by line.

## Could not find, or open

1. No "cutover day" heading; the plan's ordered list is "Switch-on day, after checkpoint M merges, in this order" with part C for the cutover.
2. No record on main of WS16 part two (the page), so no record line for "page step 6".
3. Whether the owner has done checklist section 11 (the newsletter address in the IAM policy and its DNS) or part B (the subscription, the simulator checks) is not in any file read.
4. Nothing in the code or notes says whether Amazon's approval has been recorded; the owner's word in this request is the only source.
