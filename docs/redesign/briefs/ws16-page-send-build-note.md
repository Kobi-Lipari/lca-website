THE PAGE'S REAL SEND (page step 6, send half): CHALLENGE OF BOTH DESIGNS, THEN ONE BUILD NOTE

I worked read only. I ran no test, build, server, browser or network request and changed no file. I did not print any environment value.
- T = <scratchpad>/bar-wt (HEAD 18634b8, templates change unstaged, read as the latest).
- D = <scratchpad>/docs-wt/docs/redesign.
- Paths are T's unless D is named. "Server" means the server and data design, "Page" means the page design.

================================================================
PART A. THE CHALLENGE LIST
================================================================

A1. "NEVER SENT TWICE": CHECKED STATEMENT BY STATEMENT, IT HOLDS, WITH ONE CORRECTION
- The schema allows the mark-first batch. newsletter_issues.campaign_id has no foreign key (migrations/0061_newsletter_issues.sql:8-31), and email_campaigns.list_id has none either (0060_mail_lists.sql:62). So S1 (the mark) can run before S2 (the campaign insert) in one batch. A foreign key would have thrown.
- S1 is the only gate. It requires all of: the id, the list, the version, campaign_id IS NULL, set_aside_at IS NULL, pinned_name IS NULL, and no 'sending' campaign on the list.
- S2 selects `FROM newsletter_issues WHERE campaign_id = ?1`, so it inserts only after S1 marked the letter with this batch's id. S3 to S5 run only when the campaign row exists (lists.ts:260).
- Every other write already refuses a marked letter: saveIssue (issues.ts:331), startIssue (:423, :435), and the template writes (:691, :722).
- WRONG in Server 2.4, the same-millisecond case. With today's id form the second batch is not "made". Its S2 finds the letter the first batch marked with the same id, `i.campaign_id = ?1`, and its INSERT hits email_campaigns' primary key. The whole second batch throws and rolls back, which is a 500. Nothing is sent twice, but a press gets an error.
- Decided, not an owner choice: the page's campaign id takes an 8-hex random suffix, `campaign-<time36>-<8 hex>`. No code parses campaign ids (checked with grep).
- REQUEST_ID_MAX 64 (domain/contracts/newsletter.ts:38) still fits. Only its comment at :35-37 ("17 characters") must change.

A2. THE SWEEP CAN DRAW THE NAVY LETTER WITH NO PAGE OPEN: TRUE, ONCE THE LOOK RIDES THE CAMPAIGN ROW
- runCampaign reads `subject, body_html, list_id, filter_json` (campaigns.ts:368-371) and hands the row to runUnderRules (:376-377). The worker calls only sweepPendingCampaigns (:968, :1004).
- Correction: the read sits in runCampaign, not in runUnderRules (Server says runUnderRules :368-371). lookOf must be read inside runUnderRules, after listFault (:825-829), and passed to sendRuled (:742).
- campaigns.ts already imports resolveSiteUrl (:30). Adding domain/mail/newsletterLayout.ts keeps the worker closure tests green:
  - test/unit/mail-link-files-closure.test.ts allows domain/mail and forbids only packages, functions/api and domain/contracts;
  - lists.ts is in KEPT_OUT (:63), so createLetterCampaign must live in lists.ts, as Server says, and never in campaigns.ts.
- The worker's upload size is not measured today. The build must run the worker's dry run against the plan's 96 KiB.

A3. THE COUNT THE QUESTION SHOWS IS THE COUNT SENT: YES, BY THE SAME RULES, WITH ONE CAVEAT
- willGet (lists.ts:149-175) and the recipients insert (:276-288) apply the same audience and the same three marks. Contacts made in the batch have no marks.
- They differ only if the list changes between the read and the press, or if the gate skips rows during the send. A skip lowers total_recipients (campaigns.ts:603).
- So the start sentence must use the 201's totalRecipients, not the question's number. The page re-reads the total on every poll.

A4. THE TWO DESIGNS DISAGREE ON THE ENDPOINT
- Page posts `{issueId, version}` to POST /api/admin/mail/newsletter. Server adds a new file, issue/send.ts.
- Decided: the new file, POST /api/admin/mail/newsletter/issue/send.
- Why:
  - the tab's POST, its contract (registry.ts:122-125) and its tests stay byte for byte;
  - it keeps the page endpoints' switch-first order (issue/start.ts:48);
  - no body sniffing is needed, unlike test.ts:183-186.
- Page's call changes path accordingly.

A5. THE COUNT AND "STOPPED": SERVER WANTS A NEW GET WITH stoppedCount, PAGE USES THE TAB'S GET
- Decided: no new GET.
- The tab's GET (newsletter.ts:47-63, newsletterSummary lists.ts:200-239) already gives willGet, sendsThrough, the sending row's sentCount and totalRecipients, and waits. That saves one route, one contract and one test file.
- Cost: only the tab that pressed Stop says "Stopped. 40 of 155 were sent.". Everyone else hears "Sent to 40 of 155 people.", which is true.
- So this is removed from the owner's choices.

A6. THE REFUSAL WORDS FOR A CHANGED, REPLACED OR SENT LETTER
- Server wants three new sentences (N2 to N4). Page wants one.
- The page never shows the server's 409 words: it refuses through the keeper and its own words, as the test does (AdminNewsletterPage.tsx:167, :198).
- Decided: one new constant, SEND_CHANGED, in domain/mail/newsletterWords.ts.
  - The server's 409 `error` is "Nothing was sent: someone else has changed, replaced or sent this letter."
  - The page says that sentence, then " See who and when at the top of the page.", which is TEST_CHANGED's form.
- N2 to N4 are dropped.

A7. THE "NO SUBJECT, NO WORDS" WORDS DIFFER
- Server says "so it was not sent". Page says "so nothing was sent".
- Decided: "so nothing was sent", one copy in domain/mail/newsletterWords.ts beside TEST_NO_* (:26-28). The page imports it. newsletterAnswers.ts re-exports it, as at :17.

A8. NOBODY_ON_THE_LIST CANNOT BE READ BY THE PAGE TODAY, AND BOTH DESIGNS HAVE THE PAGE SAY IT
- It lives only in functions/utils/mail/newsletterAnswers.ts:19, and client code imports @domain only.
- Decided: move it into domain/mail/newsletterWords.ts and re-export it under the same name, with the same words.
- mail-step4-words.test.ts:109 and admin-email-newsletter.test.tsx:684-692 keep holding it.

A9. SERVER WANTS TEST.TS TO DRAW WITH listMessage; PAGE SAYS DO NOT TOUCH THE TEST'S PATH
- Decided: test.ts's code stays exactly as it is. Its bytes are held by test/integration/newsletter-page-test.test.ts (c).
- Only the sentence at :71-75 is rewritten, since it becomes false ("so the campaign sender and the daily-emails worker ... stay as they are").
- One new edges test proves that the test's html for a contact equals the send's html for the same contact, byte for byte.
- letterGap stays in test.ts.

A10. HELP'S TARGET FOR STEP 6 IS NOT FOUND BY A CARRY NAME
- Page says Stop "holds the carry name 'send', so findTarget('send') still finds it".
- In fact findTarget (HelpWalkthrough.tsx:169-170) finds `button[aria-labelledby$="-3-words"]` inside `[data-slot="foot-bar"]`.
- So "Stop sending" must take `aria-labelledby={`${id}-3-words`}`, with its own words span carrying that id.
- The carry name 'send' does not exist today: no control holds it (FootBar.tsx:442-468). It must be added to the bar's Send and to Stop.
- The sheet's Send takes a name of its own, 'sheet-send', so `carry.find('send')` never lands in a closed sheet.

A11. PAGE WANTS SheetTestNotice "RENAMED AND WIDENED": NOT NEEDED
- It already says any change of `barSaid` made after the sheet opened (AdminNewsletterPage.tsx:213-221).
- Keep its name and `data-slot="sheet-test-said"`, which tests read.

A12. PAGE WANTS A NEW TONE 'wait': NOT NEEDED
- BarSaid's 'note' (FootBar.tsx:109-112) is already drawn with words and no mark (:350-354). Use 'note' for "Checking the letter...".

A13. PAGE PUTS THE STATUS LINE IN A DESK-LEVEL HOOK, BUT THE LINE IS LETTER STATE
- `barSaid` lives in NewsletterLetter (:474), which is drawn afresh whenever letterKey moves (:421-438), and a 201 moves it.
- Decided: follow the existing startedFrom and sayStarted pattern (:514-520). The hook holds `said: { seq, words, fresh }`.
- On mount, a fresh one is said STARTED_PAUSE_MS later, then marked said. A later seq is said at once.
- Whichever of test and send set its words last is shown.

A14. MISSED BY BOTH DESIGNS: DECISION 56(3) (D/ws16-decisions.md:106)
- The decision reads: "while a letter is scheduled or sending no second one can be started or scheduled, so two copies cannot go out".
- Page's choice 1a puts a fresh letter on the page during the send, so a writer can start the next one.
- The purpose is held by the server: one sending send per list (S1 and lists.ts:266), and the mark. The literal words are not.
- This goes to the owner (choice 1).

A15. MISSED BY BOTH DESIGNS: TESTS AND PINS THAT MUST CHANGE
- test/unit/routes.test.ts:62-75: the count becomes 109, with a comment line for issue/send.ts.
- test/unit/api-split-modules.test.ts:342-346: the literal path list gains '/api/admin/mail/newsletter/issue/send'.
- test/unit/fixtures/api-added-since-split.json: the path, and the export `"sendNewsletterIssue": "admin"`.
- test/unit/contract-coverage.test.ts:168-180: a file in test/integration/contracts must contain `contracts['admin/mail/newsletter/issue/send'].POST`.
- test/unit/newsletter-issues-rules.test.ts:431-435 pins the exact list of UPPER_CASE string constants that issues.ts exports. So no new word constant may go in issues.ts; this note puts every new word in newsletterWords.ts or the contract.
- test/unit/features.test.ts: its header comment (:10-16) and the WS16 list (:50).
- test/a11y/builds.spec.ts:29 SHIPPED_ON changes, at the switch-on only.
- Every page unit test that mocks @/lib/features spreads the real FEATURES and overrides only mailLists and mailPage (for example admin-newsletter-bar.test.tsx:53-62). Each must pin `mailPageSend` false now, or the switch-on flips it.

A16. LOOK_UNKNOWN_WORDS (SERVER N9)
- Decided: keep it, not an owner choice.
- It stops a future second look from being sent in the wrong look by a deployment that knows only navy.
- It cannot protect a worker older than this change. That is the switch-on checklist item: the worker deploy must be green.

A17. COLLECT ONLY WHAT IS NEEDED
- Server's filter_json carries issueId, and its audit detail carries issue_id and look. Neither is needed, since newsletter_issues.campaign_id links the two.
- Decided:
  - filter_json = {list, linkCheck, look:'navy', month, preheader};
  - audit detail = the tab's own three fields, {campaign_id, recipients, list}.

A18. "START THE NEXT LETTER" (PAGE'S GAP ITEM 3): CONFIRMED, AND REQUIRED
- NewsletterHead.tsx:176 draws "Show their letter" only when `reason !== 'sent'`.
- saveFirst answers 'changed-before' or 'stopped' once saving is stopped (useIssue.ts:710), and start refuses while stopped (:771).
- It is latent today because nothing writes campaign_id; the real Send makes it real.
- The plan's proof requires it: "a save after the send is refused and offered as a new letter" (D/ws16-p2-plan.md:182).
- Decided: in this change, always asking first, as "Show their letter?" does. Not an owner choice.

A19. NOT OWNER CHOICES, BECAUSE THE PLAN ALREADY DECIDES THEM
- No arrow on Send while sending later is not built (D/ws16-p2-plan.md:199, step 8 "Switch off: Send has no arrow").
- The phone sheet's foot holds both "Send a test to me" and Send, each at least 48px (D:179).

A20. THE PLAN'S OWN STEP 6 TEXT IS SUPERSEDED IN TWO PLACES (D:179, :182); THE RECORD MUST SAY SO
- "createListCampaign takes an optional letter" becomes a separate createLetterCampaign. createListCampaign's four statements keep their SQL text.
- "With the switch on, a body sent without a saved letter is refused" does not apply. The tab's POST keeps taking typed words.

A21. WHAT A LETTER NEEDS BEFORE SEND
- Both designs keep the test's rule: a subject and words, headings counting as words.
- So an untouched starter (headings only, which holdsWords already reads as no words, issues.ts:158-186) could go to the whole list.
- This goes to the owner (choice 2). Recommended: refuse it, with the existing "no words yet" sentence.

A22. TEMPLATE IDS ON THE SEND
- letterToTest (issues.ts:249-264) does not check pinned_name, so a template's id is answered 409 'set_aside', not 404, since templates carry set_aside_at. S1 also requires pinned_name IS NULL.
- Acceptable and consistent with the test. Kept.

A23. THE CUTOVER DEPENDENCY
- The off-state words ("Sending to members from this page is not available yet.") and the FootBar comment edit belong to the cutover (cutover/build-brief.md:112-135).
- The cutover removes the WAITS_FOR_SES import at AdminNewsletterPage.tsx:63. This build brings it back for the 'waits' state.
- Build on top of the cutover branch, or on main after it merges. The templates change comes first too.

A24. WITH THE SWITCH OFF, THE PAGE'S COUNT READ MUST STAY EXACTLY TODAY'S
- Today the page reads once as it opens, with no polling (AdminNewsletterPage.tsx:367-381).

A25. THE PRESIDENT SENDS WITH NO SECOND FACTOR
- requireListMailer lets the president through with no second factor (auth.ts:251). This now covers the page's Send too.
- This goes to the owner (choice 3).

Checked and right in both designs:
- the tab's refusal order (newsletter.ts:65-99);
- lastIssues lists a sent letter once (issues.ts:479-489);
- startIssue's `open === null` path (:415-416) and the blank letter (useIssue.ts:313-318, :425);
- Stop (stop.ts) works with both switches;
- the integration harness's switch mocks through getters (newsletter-page-test.test.ts:55-75);
- the thirteen-person guard table (newsletter-templates.test.ts:264-278);
- the contact id is 32 hex and signs to a fixed length (links.ts:54, :97-103), so a stand-in contact '0' x 32 measures any real email's size;
- Help's literal rule (redesign-status-ws16-p2-step5c.test.ts:71-88);
- 'group_email_sent' already has its label (AuditLogPanel.tsx:76, :139).

================================================================
PART B. THE BUILD NOTE (a checklist, in order, tests first)
================================================================

Base: main with the templates change and the cutover merged, or the cutover's branch. One branch, for example redesign/ws16-page-send. Every test is written and seen failing before the code it waits for. No test may reach an outside service: the harness stands in for the sign-in and mail services and throws on any other host (harness.ts:627; Amazon's stand-in :526-557). Every sample name is plainly made up ("Player One", "Sample subject", "Morgan").

----------------------------------------------------------------
(1) STORAGE AND SERVER FUNCTIONS
----------------------------------------------------------------

1.1 Words: domain/mail/newsletterWords.ts
- Add, beside TEST_NO_* (:26-28):
  - `export const NOBODY_ON_THE_LIST = 'Nobody is on the newsletter list right now.'` (moved, same words)
  - `export const SEND_NO_SUBJECT = 'This letter has no subject yet, so nothing was sent. Add a subject first.'`
  - `export const SEND_NO_WORDS = 'This letter has no words yet, so nothing was sent. Write the letter first.'`
  - `export const SEND_NO_SUBJECT_OR_WORDS = 'This letter has no subject and no words yet, so nothing was sent. Add a subject and write the letter first.'`
  - `export const SEND_CHANGED = 'Nothing was sent: someone else has changed, replaced or sent this letter.'`
  - `export function sendTooLong(overBytes: number): string`, which returns `This email is too long: it is about ${figure} characters over what Gmail shows whole. Make the letter shorter, then send it.`
- The figure: take testTooLong's rounding (:36-37) into one private `aboutFigure(overBytes)` that both functions call. testTooLong's output must not change by a byte.
- Header comment (:13-17): add one sentence saying the page's real Send reads these too.
- In functions/utils/mail/newsletterAnswers.ts: delete `export const NOBODY_ON_THE_LIST` (:19). Re-export from '../../../domain/mail/newsletterWords' `NOBODY_ON_THE_LIST, SEND_NO_SUBJECT, SEND_NO_WORDS, SEND_NO_SUBJECT_OR_WORDS, SEND_CHANGED, sendTooLong`, as :17 does.
- Tests first:
  - test/unit/mail-step4-words.test.ts stays green unedited;
  - a new describe in test/unit/newsletter-issues-rules.test.ts holds each new sentence word for word, and holds testTooLong(1), testTooLong(1201) and testTooLong(123456) byte for byte as today;
  - add the new sentences to that file's plain-language checks (:440-457): no dash, two sentences at most, a full stop, 160 characters at most.

1.2 The letter's rule before Send: functions/utils/mail/issues.ts
- Add an exported function (not a string constant, so the pin at newsletter-issues-rules.test.ts:431-435 holds):
  `export function sendGap(letter: Pick<Letter, 'subject' | 'bodyHtml'>): 'subject' | 'words' | 'both' | null`
  - subject missing = `letter.subject.trim() === ''`;
  - words present = `bodyHasWords(letter.bodyHtml) && !untouchedStarter(letter.bodyHtml)`, with owner choice 2 as recommended;
  - with choice 2b, words present is `bodyHasWords` alone.
- Export, as functions, `letterStateStatement` (today's private `stateStatement`, :232-242, renamed; update its two callers at :334 and :442) and `refusalOf` (:272).
- letterToTest stays as it is. Its doc comment (:244-248) says "a test or a send".
- Header (:6-8): add that the page's send reads a letter with letterToTest. The sentence "Nothing here sends anything, and no table but newsletter_issues is written" (:27-29) stays true.
- Tests first, in test/unit/newsletter-issues-rules.test.ts: sendGap for an empty subject, spaces only, an empty body, `<p></p>`, `&nbsp;`, a heading alone, and each STARTER_IDS starter untouched. A starter untouched gives 'words', or null under 2b.

1.3 The batch: functions/utils/mail/lists.ts
- Move the three audience statements of createListCampaign (:269-291) verbatim into a private `audienceStatements(db, campaignId, listId)` that returns `[contacts, recipients, total]`, the `made` text (:260) included.
- createListCampaign becomes `db.batch([insert, ...audienceStatements(db, campaignId, args.listId)])`. Its indexes (:293-294) are unchanged.
- Test first: test/unit/mail-list-campaign-sql.test.ts, with a fake D1 whose prepare records each text. It holds createListCampaign's four SQL texts and bind values byte for byte against literals copied from HEAD before the move.
- New:
  ```
  export async function createLetterCampaign(db, args: { listId: string; issueId: string; version: number; createdBy: string; linkCheck: string })
    : Promise<{ made: { campaignId: string; totalRecipients: number } } | { refused: Refusal } | { sending: true } | { notFound: true }>
  ```
  - id: `campaign-${Date.now().toString(36)}-${hex}`, where hex = 4 bytes of crypto.getRandomValues as 8 hex.
  - One db.batch, in this order:
    - S1: `UPDATE newsletter_issues SET campaign_id = ?1, version = version + 1 WHERE id = ?3 AND list_id = ?2 AND version = ?4 AND campaign_id IS NULL AND set_aside_at IS NULL AND pinned_name IS NULL AND NOT EXISTS (SELECT 1 FROM email_campaigns WHERE list_id = ?2 AND status = 'sending') AND NOT EXISTS (SELECT 1 FROM email_campaigns WHERE id = ?1)`, bound (id, listId, issueId, version). updated_by and updated_at are untouched, and so are send_at, scheduled_*, link_check and held_reason.
    - S2: `INSERT INTO email_campaigns (id, subject, body_html, filter_json, total_recipients, created_by, status, list_id) SELECT ?1, i.subject, i.body_html, json_object('list', ?2, 'linkCheck', ?3, 'look', 'navy', 'month', i.month_label, 'preheader', i.preheader), 0, ?4, 'sending', ?2 FROM newsletter_issues i WHERE i.id = ?5 AND i.list_id = ?2 AND i.campaign_id = ?1`, bound (id, listId, linkCheck, createdBy, issueId).
    - S3 to S5: `...audienceStatements(db, id, listId)`.
    - R1: `letterStateStatement(db, issueId, listId)`.
    - R2: `db.prepare("SELECT id FROM email_campaigns WHERE list_id = ?1 AND status = 'sending' AND id <> ?2 LIMIT 1").bind(listId, id)`.
  - Answers:
    - `results[0].meta.changes === 1`: `{ made: { campaignId: id, totalRecipients: results[3].meta.changes ?? 0 } }`;
    - else no R1 row: `{ notFound: true }`;
    - else R1 has campaign_id, or set_aside_at, or a version other than args.version: `{ refused: refusalOf(row) }`;
    - else (the letter unchanged and open): `{ sending: true }`.
  - Comment it as createListCampaign's is (:241-253): one transaction, the mark first, the campaign copied from the stored letter, so what goes out is exactly the letter at that version.
- Tests first: storage cases in the new test/integration/newsletter-page-send.test.ts (listed in 2.5).

----------------------------------------------------------------
(2) THE CONTRACT, THE ENDPOINT, THE REGISTRY, THE ROUTE AUDIT FIXTURE
----------------------------------------------------------------
Write item 4.1's constant first, since the endpoint imports it.

2.1 domain/contracts/newsletter.ts
- After newsletterTestLetterResponseSchema (:292-296):
  - `const SEND_LETTER_WORDS = 'Name the letter to send.'`
  - `export const newsletterSendRequestSchema = z.looseObject({ issueId: z.string({ error: SEND_LETTER_WORDS }).min(1, SEND_LETTER_WORDS).max(REQUEST_ID_MAX, SEND_LETTER_WORDS), version: z.number({ error: VERSION_WORDS }).int(VERSION_WORDS).min(1, VERSION_WORDS) })`, with its type.
  - Its comment: the stored letter by id and version, nothing typed; `subject`, `bodyHtml` or `to` beside them pass through and are never read.
- Rewrite the comment at :35-37: a send made from the newsletter's page has "campaign-", the time in base 36, "-" and 8 hex characters, 26 in all.

2.2 domain/contracts/registry.ts
- After 'admin/mail/newsletter/issue/start' (:130-132): `'admin/mail/newsletter/issue/send': { POST: { request: newsletterSendRequestSchema, response: newsletterResponseSchema } },`.
- newsletterResponseSchema comes from mail.ts (:109-113). The 409 parses newsletterIssueRefusedSchema (newsletter.ts:138-143).

2.3 New file functions/api/admin/mail/newsletter/issue/send.ts (header comment in issue/start.ts's form)
- `onRequestOptions = handleOptions`.
- onRequestPost, in this exact order. Nothing is written and nothing is sent before any refusal.
  1. `if (!MAIL_PAGE_ON || !MAIL_PAGE_SEND_ON) return pageNotFound()`, before the session, body or database is read.
  2. `requireListMailer`, returning its own answer when it refuses.
  3. `parseBody(request, newsletterSendRequestSchema)`.
  4. `if (senderNow() === 'resend') return errorResponse(WAITS_FOR_SES, 409)`.
  5. `if (!env.MAIL_LINK_SECRET) return errorResponse(LINK_KEY_MISSING, 503)`.
  6. `letterToTest(db, NEWSLETTER_LIST_ID, issueId, version)`:
     - notFound gives pageNotFound();
     - refused gives `jsonResponse({ error: SEND_CHANGED, ...refused }, 409)`.
  7. `sendGap(letter)`: 'both' gives SEND_NO_SUBJECT_OR_WORDS, 'subject' gives SEND_NO_SUBJECT, 'words' gives SEND_NO_WORDS, each with status 400.
  8. The size: `listMailParts(env, { contactId: '0'.repeat(32), listId })`, then `renderNewsletter({ siteUrl: resolveSiteUrl(env), month: letter.monthLabel, subject: letter.subject, preheader: letter.preheader, bodyHtml: letter.bodyHtml, footerHtml })`. Over EMAIL_MAX_BYTES, answer 413 with `sendTooLong(size - EMAIL_MAX_BYTES)`. No contact is written.
  9. `if ((await newsletterCounts(db)).willGet === 0) return errorResponse(NOBODY_ON_THE_LIST, 400)`.
  10. `createLetterCampaign(db, { listId, issueId, version, createdBy: authed.member.id, linkCheck: await linkKeyCheck(secret) })`:
      - refused gives 409 `{ error: SEND_CHANGED, ...refused }`;
      - sending or notFound gives `errorResponse(ALREADY_SENDING, 409)`;
      - made gives `recordAdminAction(db, authed.member, { action: 'group_email_sent', targetLabel: letter.subject, detail: { campaign_id, recipients, list: NEWSLETTER_LIST_ID } })`, then `context.waitUntil(drainCampaign(env, campaignId))`, then 201 `{ campaignId, totalRecipients, status: 'sending' }`.
- There is no GET.

2.4 Route pins
- test/unit/routes.test.ts: 108 becomes 109, with a comment line naming issue/send.ts.
- test/unit/api-split-modules.test.ts:342-346: add the path in sorted order.
- test/unit/fixtures/api-added-since-split.json: the path "/api/admin/mail/newsletter/issue/send" and `"sendNewsletterIssue": "admin"`.

2.5 Tests (new test/integration/newsletter-page-send.test.ts, switches mocked through getters as newsletter-page-test.test.ts:55-75 does, adding MAIL_PAGE_SEND_ON)
- (a) Who may: the thirteen people of newsletter-templates.test.ts:264-278. Refusals are byte for byte the tab GET's answers. No row is written for anyone refused.
- (b) Switch off, with MAIL_PAGE_SEND_ON off and then MAIL_PAGE_ON off:
  - 404 `{"error":"Not found"}` to everyone;
  - `countingDb` ran nothing, and no sign-in call was made;
  - a raw body of 'not json {' also gets 404;
  - OPTIONS answers 204 either way.
- (c) MAIL_SENDER 'resend': 409 WAITS_FOR_SES, with every table byte for byte as before.
- (d) No link key: 503 LINK_KEY_MISSING.
- (e) The letter:
  - another list's letter, or a made-up id: 404;
  - a lost version: 409 with reason 'changed', the saver's name and time, and error SEND_CHANGED;
  - set aside: 'set_aside';
  - sent: 'sent', with the sender and the campaign's time;
  - bad bodies: "Name the letter to send." and "Give the version of the letter you read.".
- (f) No subject, no words, neither, an untouched starter: SEND_NO_*. Too long as drawn: 413 sendTooLong, and mail_contacts unchanged.
- (g) Nobody on the list: 400 NOBODY_ON_THE_LIST.
- (h) A tab send already sending: 409 ALREADY_SENDING, and the letter row byte for byte as before.
- (i) Races, each ending with exactly one campaign, one marked letter and a clear 409 for the loser:
  - Promise.all of two presses at the same version;
  - two tabs;
  - a save racing the send, both orders;
  - a start racing the send;
  - the tab's POST racing the send.
  - A forced same millisecond (Date.now spied) with differing suffixes makes one campaign. With the suffix also held equal, the second call throws and writes nothing, and the letter is marked once.
- (j) The mark and the copy:
  - campaign_id is set and the version moved by one;
  - updated_by and updated_at are unchanged;
  - the campaign's subject and body_html equal the stored letter;
  - `JSON.parse(filter_json)` has exactly the keys list, linkCheck, look, month and preheader;
  - totalRecipients equals what createListCampaign makes for the same data;
  - a later PUT .../issue gets the existing 'sent' 409 (SENT_SINCE_READ);
  - GET .../issue answers `{issue:null, state:'none'}`;
  - GET .../issues lists the letter once, as 'sending'.
- (k) The audit row's detail is exactly {campaign_id, recipients, list}, with no address.
- (l) The refusals in 2.3's order, each after the previous one is satisfied.
- The contract test goes in test/integration/contracts/newsletter-issues.test.ts: `contracts['admin/mail/newsletter/issue/send'].POST`, where the 201 parses the response, a 409 parses newsletterIssueRefusedSchema, and the request schema refuses the bad bodies.

----------------------------------------------------------------
(3) THE DRAIN'S AND THE SWEEP'S DRAWING OF THE LETTER: functions/utils/admin/campaigns.ts
----------------------------------------------------------------
3.1 Additions
- `import { renderNewsletter } from '../../../domain/mail/newsletterLayout'`.
- `export interface ListLook { month: string; preheader: string }`.
- `function lookOf(filterJson: string | null): ListLook | null | 'unknown'`:
  - null when the JSON has no `look` key (every campaign made today);
  - `{month, preheader}` when look === 'navy' and both are strings;
  - otherwise 'unknown', a JSON that does not parse included only when it has a look key.
- `export const LOOK_UNKNOWN_WORDS = "Not sent yet: this deployment cannot draw this email's look."`, beside the other history words (:467-490).

3.2 listFault (:562-575)
- After the link key checks pass (before `return null` at :572 and :573), return LOOK_UNKNOWN_WORDS when `lookOf(filterJson) === 'unknown'`. Restructure as: compute the key verdict, then the look.

3.3 listMessage (:526-540)
- Takes `args.look?: ListLook`. With no look the html is `wrapBrandedEmail(env, args.subject, args.bodyHtml, parts.footerHtml)`, byte for byte as now.
- With a look: `renderNewsletter({ siteUrl: resolveSiteUrl(env), month: look.month, subject: args.subject, preheader: look.preheader, bodyHtml: args.bodyHtml, footerHtml: parts.footerHtml })`.
- From, fromName, replyTo and headers are unchanged.

3.4 sendRuled and runUnderRules
- sendRuled (:728) takes `look: ListLook | null` and passes `look ?? undefined` at :742. The mail's subject stays campaign.subject (:743), and the kind stays 'optional'.
- runUnderRules: after the listFault block (:824-830), `const look = listId != null ? lookOf(campaign.filter_json) : null`, with 'unknown' already stopped by listFault. Pass it at :881.

3.5 Comment in test.ts (:71-75)
- Becomes: "The email is drawn here with renderNewsletter, as listMessage draws a list send made from the page in its look; test/integration/newsletter-page-send-edges.test.ts holds the two equal byte for byte."
- No code in test.ts changes.

3.6 Tests first
- New test/unit/mail-list-message-look.test.ts (the plan's file that outlives mail-seam-bytes):
  - listMessage with no look equals wrapBrandedEmail plus the footer, byte for byte;
  - with a look it equals renderNewsletter's bytes;
  - lookOf for null, for `{"list":..}`, for navy, for `{"look":"x"}`, and for navy without month.
- New test/integration/newsletter-page-send-edges.test.ts, with MAIL_SENDER mocked as 'ses' and Amazon's stand-in:
  - each drained email is byte for byte renderNewsletter with that person's listMailParts footer;
  - it carries List-Unsubscribe then List-Unsubscribe-Post;
  - it comes from the newsletter's From line, has no "[TEST]" and no postal address, and its two links open (the unsubscribe and preferences GETs).
  - The same contact's test html (POST .../test second form) equals the drained html byte for byte.
  - `sweepPendingCampaigns(bindings)` sends the leftover rows in the same look with no request open.
  - Stop mid-send: untried rows get STOPPED_WORDS.
  - Back to 'resend' mid-send: rows wait untried with WAIT_FOR_SES_WORDS, and the tab GET's `waits` says so.
  - A letter row changed by hand after the send changes no email.
  - `{"look":"x"}`: LOOK_UNKNOWN_WORDS on the next row, nothing sent, nothing claimed.
  - A member deleted mid-send drops out as today.
  - The tab's plain send is still wrapBrandedEmail with the footer, and its batch is four statements naming no newsletter_issues.
- Left unedited and green: newsletter-page-test.test.ts, newsletter.test.ts, newsletter-edges.test.ts, mail-seam-bytes.test.ts, campaigns-*.test.ts, mail-link-files-closure.test.ts, mail-worker-closure.test.ts.
- The build runs the worker's dry run and writes down its size against 96 KiB.

----------------------------------------------------------------
(4) THE SWITCH PAIR AND ITS TEST
----------------------------------------------------------------
4.1 functions/utils/mail/switches.ts, after MAIL_PAGE_ON (:43)
```
/**
 * Set: the real Send on the newsletter's own page on the server, POST
 * /api/admin/mail/newsletter/issue/send, which answers 404 while it is unset, before
 * reading anything. Turned on with mailPageSend in src/lib/features.ts, in the same
 * change, and only while MAIL_PAGE_ON is set; test/unit/mail-switches.test.ts holds
 * the two equal and holds it to MAIL_PAGE_ON. Whatever it says, the send is refused
 * while MAIL_SENDER is 'resend'.
 */
export const MAIL_PAGE_SEND_ON = false
```
- The file's header (:3-7) names the third pair.

4.2 src/lib/features.ts, after mailPage (:247)
- `/** The real Send on the newsletter's own page: a writer sends the saved letter to the newsletter list in its look; it needs mailPage on. */ mailPageSend: false,`
- Section comment (:239-241): mailPageSend is on only while mailPage is.

4.3 test/unit/mail-switches.test.ts
- PAIRS (:73-76) gains `{ feature: 'mailPageSend', constant: 'MAIL_PAGE_SEND_ON', file: FILE, value: MAIL_PAGE_SEND_ON }`.
- A new describe "MAIL_PAGE_SEND_ON rests on MAIL_PAGE_ON", in the form of :103-121, with the four file cases.

4.4 test/unit/features.test.ts
- WS16 (:50) becomes `['mailPageSend']`. The header (:10-16) names it.

----------------------------------------------------------------
(5) THE PAGE
----------------------------------------------------------------
Every behaviour below exists only while `FEATURES.mailPageSend` is true, unless the item says otherwise.

5.1 Client call: src/areas/admin/api.ts, after sendNewsletterIssueTest (:553-564), in its form
- `export async function sendNewsletterIssue(payload: { issueId: string; version: number }): Promise<{ sent: ApiNewsletterSent } | { refused: ApiNewsletterIssueRefused }>`.
- It POSTs to '/api/admin/mail/newsletter/issue/send'.
- A 409 with a string `reason` is `{refused}`. A 201 with a string campaignId is `{sent}`. Anything else throws `ApiError(error words or '', status)`.

5.2 The keeper: src/areas/admin/newsletter/useIssue.ts
- `export function sendGap(draft: LetterDraft)`: the page's copy of the server's rule, built from the words regex and untouchedStarter beside holdsWords (:290-305). Held equal to issues.ts's sendGap over the same cases by a unit test, as admin-newsletter-chooser.test.tsx holds holdsWords.
- `prepareSend(onSaving, onPage): Promise<{ named: { issueId: string; version: number }; subject: string } | { notSaved: Exclude<SavedFirst,'saved'> } | { empty: true } | { gap: 'subject'|'words'|'both' }>`:
  - saveFirst (:704);
  - then id null gives `empty`;
  - then sendGap of the stored words gives `gap`;
  - else `named`.
- `sendLetter(named, onPage): Promise<SendOutcome>`, in sendTest's form (:806-826):
  - on `{sent}`, read GET .../issue and `accept` it (:423). If that read fails, accept `{ issue: null, state: 'none', lastSavedBy: null, lastSavedAt: null }`;
  - on `{refused}`: 'moved' when inFlight, or id or version moved; else `refuse(...)` then 'conflict';
  - on ApiError: `{ kind: 'refused', words, status }`;
  - when the letter has left the page: 'gone'.
- `SendOutcome = { kind: 'sent'; campaignId: string; total: number } | { kind: 'conflict' } | { kind: 'moved' } | { kind: 'refused'; words: string; status: number | undefined } | { kind: 'gone' }`.
- `afterNoAnswer()`: read GET .../issue. When the open letter is not the one held, accept it and answer true; else false.

5.3 The send hook: new src/areas/admin/newsletter/useSend.ts (`useNewsletterSend(mayCall)`), called in NewsletterDesk (:356)
- It replaces the count effect (:367-381). It still sets ReachRead from `summary` for the count card and More options.
- Off:
  - one getNewsletter read at open, exactly as today;
  - no polling;
  - `state` 'off'.
- On:
  - keeps `sendsThrough`, `sending` (`summary.recent.find(r => r.status === 'sending') ?? null`), `waits` and `willGet`;
  - polls getNewsletter every 3000 ms only while `sending` is non-null, stopping on unmount;
  - the state is derived: 'waits' when sendsThrough === 'resend'; 'unknown' while the read is pending or failed; 'sending' when sending is non-null; else 'ready'.
- Local states: 'preparing', 'asking', 'posting', 'stopping'.
- `said: { seq: number; words: string; tone: BarSaid['tone']; fresh: boolean } | null` is set only on these events: started, waits began or changed, ended, stopped, refused. A poll never sets it.
- "Ended" means a send this hook saw sending is no longer in `recent` as sending. Then the hook reads that row:
  - sentCount === totalRecipients gives tone 'sent', "Sent to N people." ("Sent to 1 person.");
  - otherwise, when sentCount > 0, tone 'sent', "Sent to S of N people.";
  - when sentCount is 0, tone 'not-sent', the same words with 0.
- Stopped by this page: "Stopped. S of N were sent.", read from the summary re-read after Stop answers. No ended line follows it.

5.4 Step 3 in the wide bar: src/areas/admin/newsletter/FootBar.tsx WideBar (:440-469)
- New props: `send: SendView` and `onSend`, `onStop`, `onSendNotYet`.
- off: exactly today's quiet Send, aria-disabled, NOT_YET, GOLD_NOT_YET, with the arrow. The press calls onSendNotYet.
- waits: quiet Send, aria-disabled, no arrow. The press says WAITS_FOR_SES as a 'note' and sends nothing.
- unknown or ready:
  - a ready gold Send: `bg-lca-gold text-brand-navy`, no grayscale-60, a transparent border, min-h-[46px], no arrow;
  - `aria-haspopup="dialog"`, `aria-expanded` while asking;
  - `ref={carry.hold('send')}`, aria-labelledby `${id}-3-words`;
  - words from SendWords: "Send" while unknown.
- preparing or posting: Send aria-disabled with its words unchanged, focus kept.
- sending or stopping:
  - beside mark 3, a `<span data-slot="send-progress" id={`${id}-3-progress`}>`: "Sending, 40 of 155". It is outside every live region and holds no role.
  - Then a "Stop sending" button: TEST_READY class, `inline-flex min-h-[46px] rounded-lg border px-[15px] text-[15px] font-semibold`, `ref={carry.hold('send')}`, `aria-labelledby={`${id}-3-words`}` on its own words span with that id, and `aria-describedby={`${id}-3-progress`}`.
  - aria-disabled while stopping.
  - The progress follows Send's forms: it may break after the comma in the narrow form, "40 of 155" goes under "Sending," at `@max-[45.5rem]:block @max-[728px]:block`, and there is no animation or transition class.
- Comment at :60-68 and :463 says the arrow is drawn only while the page's Send is off.

5.5 The bar's status line (BarLine, :343-358)
- Unchanged: one polite region with aria-atomic. 'note' carries "Checking the letter..." and "Saving your words first...".

5.6 The question: new src/areas/admin/newsletter/SendQuestion.tsx, in ReplaceQuestion's form (TemplateChooser.tsx:1080-1143)
- role alertdialog with aria-modal. The overlay is `fixed inset-0 z-[90] ... overflow-y-auto` in rem, as at :1092.
- onOpenAutoFocus puts the focus on "Not now". Escape means "Not now". onPointerDownOutside and onInteractOutside prevent default. The site root is inert while open.
- onCloseAutoFocus returns the focus to the opener when it is still drawn, else to `carry.find('send')`.
- Title: "Send to 155 people?" ("Send to 1 person?"), from the fresh willGet.
- Description, `[overflow-wrap:anywhere]`: "“Sample subject” goes to the LCA newsletter list." then "A sent newsletter cannot be taken back."
- Buttons, min-h-11:
  - "Not now", outlined like Keep writing;
  - "Send", navy like Replace it, which reads "Sending..." and is aria-disabled while posting.
- While posting, Not now is aria-disabled and Escape does nothing.

5.7 The press, in AdminNewsletterPage.tsx NewsletterLetter (replacing sendNotYet's role while on)
1. Ignore the press unless the state is ready or unknown and nothing is preparing.
2. Say "Checking the letter...", or "Saving your words first..." from onSaving, as 'note'. Call `issue.prepareSend(...)`.
3. Answers:
   - notSaved gives SEND_NOT_SAVED[first] (words below);
   - empty gives SEND_NO_WORDS;
   - gap gives SEND_NO_* by kind.
   - Each is tone 'not-sent', the focus stays on Send, and nothing is posted.
4. Read getNewsletter again:
   - if it fails: "The number of people who will get it could not be read, so nothing was sent. Try again in a moment.";
   - resend: WAITS_FOR_SES;
   - a send is sending: ALREADY_SENDING, and the bar turns to sending;
   - willGet 0: NOBODY_ON_THE_LIST.
   - If the fresh count differs from the bar's, the bar and the count card take it.
5. Open SendQuestion with `named`.
6. On "Send", call `issue.sendLetter(named, live)`:
   - sent: the hook sets `said` fresh, tone 'note', "“<subject>” is sending to N people. It goes on if you close this page." ("to 1 person"), N being the 201's totalRecipients. It begins polling. The keeper has accepted the fresh letter.
   - conflict: SEND_CHANGED + " See who and when at the top of the page."
   - moved: "Nothing was sent, since your words changed as it went. Press Send again."
   - refused:
     - read getNewsletter again;
     - status 409, 503, 400, 413, 401 or 403 with words: say the server's words;
     - status undefined or no words: when a send is now sending and `issue.afterNoAnswer()` is true, treat it as sent (the start sentence from the sending row's subject and total);
     - otherwise: "The newsletter could not be sent. Try again in a moment."
   - Focus: back on Send for every refusal.
7. After a sent, NewsletterLetter is drawn afresh with the blank letter, and More options, the sheet, Help and the bigger letter close.
   - An effect on mount, keyed to the hook's fresh `said`, calls `carry.find('send')?.focus()` at once, then sets barSaid STARTED_PAUSE_MS later and marks it said.
   - Later `said` seq changes set barSaid at once. A test sets barSaid as today.
   - On first draw for a second person nothing is said.
- No test is forced (decision 56, item 4).

5.8 Stop
- "Stop sending" opens a question in SendQuestion's form:
  - title "Stop the newsletter?";
  - description "Addresses not yet reached won't get it.";
  - buttons "Keep sending" (outlined, with the focus on open; Escape means it) and "Stop sending" (navy).
- Then `stopNewsletter()` (api.ts:321):
  - on 200, re-read and say "Stopped. S of N were sent.";
  - on 409 NOTHING_SENDING, say "No newsletter is sending.", then re-read, which ends in the "Sent to" line.
- Focus goes to the Send drawn in Stop's place, through carry 'send'. Everyone the page lets in may stop.

5.9 Phone (FootBar.tsx PhoneBar :490-524)
- When on, PhoneBar draws `<BarLine said={said} />` above its row. Empty, it takes no room.
- While sending, a row above the two buttons holds the progress and "Stop sending", min-h-[50px], `@max-[18rem]:basis-full`.
- When off, exactly today: no status line (admin-newsletter-test.test.tsx:503-509).

5.10 The sheet's foot (src/areas/admin/newsletter/SidePreview.tsx :371-372, :496-501), on a phone only (`phone` passed in) and only when on
- A row above "Back to writing" holds:
  - "Send a test to me" (white with a navy edge, Mail icon), which calls the same sendTest and reads "Sending a test" with aria-disabled while it is on its way;
  - "Send to 155 people" (gold, Send icon, no arrow, `ref={carry.hold('sheet-send')}`), which is "Stop sending" while a send is sending, with the progress above the row.
- Each is min-h-[50px]. The row stacks under 18rem.
- The question opens over the sheet at z-90, and its focus returns to the sheet's control.
- The tablet sheet keeps "Back to writing" alone. When off, the foot is exactly today's (admin-newsletter-sheet.test.tsx:243-251).

5.11 The saved line: src/areas/admin/newsletter/NewsletterHead.tsx (:176). This ships unswitched; it is reachable only through a real send.
- When the conflict's reason is 'sent', offer "Start the next letter" (LINE_BUTTON). It opens a dialog in "Show their letter?"'s form (:177-205):
  - title "Start the next letter?";
  - description "The next letter takes the place of your words on this page. Copy anything of yours you want to keep first.";
  - buttons "Keep my words" and "Start the next letter".
- The last button calls the same onShowTheirs (showTheirs, useIssue.ts:661), which reads and accepts the open letter.

5.12 Tests first: new test/unit/admin-newsletter-send.test.tsx, standing the page up through App as admin-newsletter-test.test.tsx:28-222 does
- The flags add mailPageSend. The fetch stand-in answers the newsletter GET, the issue GET and PUT, POST .../issue/send and POST .../stop, and 404 for everything else.
- Cases:
  - off: quiet, the cutover's words, no call;
  - on with resend: quiet, no arrow, WAITS_FOR_SES, no call;
  - on with ses: ready, no `.grayscale-60`, no arrow;
  - the call order: PUT when words changed, then GET newsletter, then the question with the focus on Not now, and Escape returns the focus to Send with nothing posted;
  - a fresh 154 against the bar's 155 gives the title and the bar 154;
  - the POST body is exactly `{issueId, version}`. A double click, a held Enter and two presses make one POST;
  - after the 201: GET issue again, the head reads "Not saved yet", the focus is on "Stop sending", and the start sentence is said once after 250 ms;
  - with fake timers, polls every 3000 ms change the progress text and never the `[role=status]` text; the progress sits outside every `[role=status]`, `[role=alert]` and `[aria-live]`; the end line is said once;
  - waits is said once;
  - each refusal and each SavedFirst outcome gives its words, the focus back on Send, and no POST;
  - id null, no subject, no words and an untouched starter open no question;
  - no answer: re-read, and no second Send offered while sending;
  - Stop: Keep sending takes the focus, then the stopped words; NOTHING_SENDING;
  - a second person mid-send: the progress shows on open with an empty line;
  - Send never waits for a test;
  - the phone row and the sheet foot (three controls, each `min-h-[50px]`);
  - "Start the next letter" after a 'sent' conflict;
  - no `transition` or `animate` class in the sending state;
  - each tick or alert mark has words in the same span;
  - the page's sendGap equals the server's over the shared cases.
- Pin `mailPageSend` false explicitly in every existing page test that mocks @/lib/features:
  - admin-newsletter-bar, -bar-edges, -bar-forms, -chooser, -chooser-edges, -chooser-templates-edges, -event, -focus, -help, -sheet, -test, and any other admin-newsletter-*.test.tsx.
  - Their pins (bar :244-276, test :445-509, sheet :243-251, chooser :330) stay as the cutover leaves them.
- admin-newsletter-bar-forms.test.tsx: the sending state's classes in the narrow and raised-text forms.

----------------------------------------------------------------
(6) HELP'S CARD 6: src/areas/admin/newsletter/HelpWalkthrough.tsx
----------------------------------------------------------------
- Props: add `phoneSends: boolean` (= FEATURES.mailPageSend).
- The page passes `sendReady={FEATURES.mailPageSend && send.sendsThrough === 'ses'}`, replacing the literal at AdminNewsletterPage.tsx:813, and updates the comment at :812.
- helpSteps (:47-60): the phone branch, when phoneSends is true, keeps target 'see' and the title 'Send a test', and takes the desk's two word sets by sendReady.
- Every sentence stays a quoted literal already present. Add no new literal and no shared constant (step5c.test.ts:71-88; templates record test :93).
- Header (:15-18) reworded to the condition.
- Tests in admin-newsletter-help.test.tsx:
  - card 6 for off, waits and ready, at desk, tablet and phone, with phoneSends both ways;
  - the literal check at :232-235 covers the phone.

----------------------------------------------------------------
(7) ACCESSIBILITY CHECKS
----------------------------------------------------------------
- Unit tests:
  - every focus step in 5.7 and 5.8;
  - the names "3 Send to 155 people" (with aria-haspopup and aria-expanded) and "Stop sending" (described by "Sending, 40 of 155");
  - both questions as alertdialog with title and description;
  - live regions said once;
  - the class pins for sizes: bar 46 px, phone and sheet 50 px, questions min-h-11.
- Browser walk, on a throwaway branch whose a11y build sets VITE_FLAGS to include mailPageSend, with the stand-in page, made-up words and the made-up media manager:
  - keyboard alone at 390, 820 and 1440;
  - `getBoundingClientRect` of every new control: at least 44 by 44, and 48 on a phone;
  - the sending state measured at 768, 794, 810, 998, 1038, 1146 and 1440. Where a gap falls under 20 px, the progress goes to its own row above the status line in that form;
  - 20 and 24 px text and raised text spacing at 390, 820 and 1440: no sideways scroll, nothing cut, the question whole;
  - forced colours at 1440 and 390: the gold Send framed, Stop framed, quiet Send in GrayText.
- Gold appears only as a background behind navy words.
- Pictures for K at 1440, 820 and 390: ready, the question, posting, sending with Stop, Stop's question, sent, stopped, one refusal, the second person mid-send, "Start the next letter", the phone sheet's foot plain and at 24 px.

----------------------------------------------------------------
(8) WHAT THE RECORD WILL NEED (not written here)
----------------------------------------------------------------
- A REDESIGN_STATUS.md block after the templates block, and its record test, for example test/unit/redesign-status-ws16-p2-send.test.ts, in the templates test's form (QUOTED words each found in the file that draws them, files that exist, no dash, no tool, no old initials).
- It should state:
  - the pair and that it ships off;
  - the endpoint and its order;
  - createLetterCampaign's mark first and copy, and the id form;
  - the look in filter_json;
  - listMessage's look and LOOK_UNKNOWN_WORDS;
  - the tab unchanged;
  - A20's two departures from the plan;
  - the worker's measured size;
  - every new sentence word for word;
  - the choices;
  - the switch-on's checks.

================================================================
THE WORDS (every sentence a person reads that is new or changed)
================================================================
REUSED, word for word:
- "Send to 155 people", "Send to 1 person", "Send" (FootBar.tsx:213-220)
- "Send a test to me", "Sending a test" (FootBar.tsx:430-435), now also on the phone sheet's foot
- "Back to writing" (SidePreview.tsx)
- "Sending to members from this page is not available yet." (the cutover's press words, and Help card 6)
- "The newsletter goes out through Amazon SES, which this site does not send through yet. You can write it and send yourself a test." (WAITS_FOR_SES)
- "The newsletter is already sending. Wait for it to finish." (ALREADY_SENDING)
- "Nobody is on the newsletter list right now." (moved to domain, same words)
- "Not sent: the mail link key is missing on this deployment." (server's, shown from its answer)
- "No newsletter is sending." (NOTHING_SENDING)
- "Checking the letter...", "Saving your words first..." (TemplateChooser.tsx:704)
- "Send to 155 people?", "Send", "Not now", "Sending, 40 of 155", "Stop sending", "Sent to 155 people.", "Stopped. 40 of 155 were sent." (the plan, D:132)
- "Stop the newsletter?" and "Addresses not yet reached won't get it." (the tab, AdminEmailPage.tsx:561, split into title and description)
- "“<subject>” is waiting. <server words>" (the tab, AdminEmailPage.tsx:618)
- "Send a test to yourself first. Then send.", "Send a test to yourself first.", "Send a test" (Help)
- "Keep my words" (NewsletterHead.tsx)
- Every name required by the guard, from auth.ts, unchanged

NEW:
1. "“<subject>” goes to the LCA newsletter list."
2. "A sent newsletter cannot be taken back."
3. "Sending..." (the question's Send while on its way)
4. "Send to 1 person?"
5. "“<subject>” is sending to 155 people. It goes on if you close this page." (singular "to 1 person")
6. "Sent to 150 of 155 people." and "Sent to 1 person."
7. "Keep sending"
8. SEND_NOT_SAVED, made like TEST_NOT_SAVED (AdminNewsletterPage.tsx:176-185):
   - failed: "Your words could not be saved, so nothing was sent. Try again in a moment."
   - refused and conflict: "Your words could not be saved, so nothing was sent."
   - stopped: "Your words here are not saved, so nothing was sent. Copy anything you want to keep first."
   - waiting: "Your words are still being saved, so nothing was sent. Try again in a moment."
   - changed-before and changed: item 9
   - unchecked: item 11
9. "Nothing was sent: someone else has changed, replaced or sent this letter. See who and when at the top of the page." (the first sentence is SEND_CHANGED, the server's 409 words)
10. "Nothing was sent, since your words changed as it went. Press Send again."
11. "The newsletter could not be sent. Try again in a moment."
12. "The number of people who will get it could not be read, so nothing was sent. Try again in a moment."
13. "This letter has no subject yet, so nothing was sent. Add a subject first."
14. "This letter has no words yet, so nothing was sent. Write the letter first."
15. "This letter has no subject and no words yet, so nothing was sent. Add a subject and write the letter first."
16. "This email is too long: it is about 1,200 characters over what Gmail shows whole. Make the letter shorter, then send it."
17. "Name the letter to send." (only a request made outside the page meets it)
18. "Not sent yet: this deployment cannot draw this email's look." (history only)
19. "Start the next letter" (button and dialog button), "Start the next letter?" (title), "The next letter takes the place of your words on this page. Copy anything of yours you want to keep first."

Checked against the rules:
- no "we", no dash, no initials for US Chess, no new date or time;
- "on this deployment" and "this deployment" follow the existing history and server words.

================================================================
WHAT MUST NOT BE TOUCHED
================================================================
- functions/api/admin/mail/newsletter.ts (the tab's GET and POST), newsletter/stop.ts, and test.ts's code (only its comment at :71-75).
- createListCampaign's four SQL texts and binds, held by the new byte test.
- wrapBrandedEmail and renderEmail (campaigns.ts:146-159, functions/utils/emailLayout.ts).
- domain/mail/newsletterLayout.ts, footer.ts and addresses.ts.
- send.ts, gate.ts and links.ts.
- MAIL_SENDER (the cutover's line), WORKERS_PLAN, and the values of MAIL_LISTS_ON and MAIL_PAGE_ON.
- Every migration (none needed).
- workers/daily-emails/src/index.ts and wrangler.toml.
- saveIssue, startIssue and the template writes in issues.ts (only stateStatement's rename and two exports).
- The tab's contracts in mail.ts.
- AdminEmailPage.tsx and AuditLogPanel.tsx.
- sendTest, sendNewsletterIssueTest and testSaid.
- TemplateChooser.tsx's template parts, templates.ts and Help card 1.
- Help's literal rule.
- The words of WAITS_FOR_SES and ALREADY_SENDING.
- Sending later: send_at, scheduled_by, scheduled_at, link_check and held_reason.

================================================================
THE CHOICES FOR THE OWNER (recommended first)
================================================================
Everything else is decided above, each with its reason (A1 to A25).

1. The letter after a send, and decision 56(3) (D/ws16-decisions.md:106).
   - (a) Recommended: the page moves on at once to a fresh letter, and the sent one is listed under "Your last newsletters". This is what a reload and a second person see.
     - The purpose of 56(3), that two copies cannot go out, is held by the server: one send at a time on the list, and the mark.
     - A writer may start writing next month's letter while this one is sending, but cannot send it until this one ends.
   - (b) The literal reading: the sent letter stays on show, locked, reading Sending then Sent, and nothing new can be started until the send ends. This needs a locked state in the keeper and the head, and the chooser held.
   - Look at: AdminNewsletterPage.tsx:421-438, useIssue.ts:423-449, NewsletterHead.tsx:242-252.
2. What a letter needs before Send.
   - (a) Recommended: a subject and words a person wrote, so a starter's headings left untouched are refused with "This letter has no words yet, so nothing was sent. Write the letter first." It adds no new words and only the existing starter rule (issues.ts:158-167; the page's copy in useIssue.ts).
   - (b) The test's rule: a subject and any words, headings counting, so an untouched starter can go to the whole list.
3. The president sends with no second factor (functions/utils/auth.ts:251), now from the page too.
   - (a) Recommended for this change: keep it, as the tab does today.
   - (b) Require a second factor first, in a small change of its own.
4. Group email's newsletter tab writing box giving way to one link, "Write the newsletter" (D/ws16-p2-plan.md:179).
   - (a) Recommended: not in this change. The tab's plain send keeps working as the way back.
   - (b) In this change.

K also reads THE WORDS list above, every NEW sentence.

================================================================
WHAT THE MERGE DOES TO PRODUCTION (built switched off), AND THE SWITCH-ON
================================================================
With MAIL_PAGE_SEND_ON and mailPageSend both false, nothing a person can meet changes:
- POST /api/admin/mail/newsletter/issue/send answers 404 `{"error":"Not found"}` to everyone before reading anything.
- The page:
  - the same quiet Send with its arrow, and the cutover's words;
  - one count read at open and no polling;
  - Help card 6 unchanged;
  - the phone bar and the sheet foot unchanged.
- "Start the next letter" ships unswitched, but needs a 'sent' conflict, which only the switched-off send can make.
- The worker and the site redeploy (deploy-worker.yml:14-20 on functions/utils/** and domain/**):
  - every existing campaign's filter_json has no look key, so lookOf answers null;
  - listMessage draws today's bytes;
  - listFault answers as today;
  - the tab's send batch is byte for byte today's.
- NOBODY_ON_THE_LIST has moved file with the same words.
- No migration, no new table and no new row.

The later switch-on change, of its own, on the go-ahead, after the cutover is proven (Amazon sends, part B of the checklist done), the worker deploy of this build is green, and no newsletter is sending (D/ws16-p2-plan.md:239):
- functions/utils/mail/switches.ts: `MAIL_PAGE_SEND_ON = true`, its comment saying it is set since this change.
- src/lib/features.ts: `mailPageSend: true`, and its section comment.
- test/unit/features.test.ts: 'mailPageSend' out of WS16, and its header comment.
- test/a11y/builds.spec.ts:29: SHIPPED_ON gains 'mailPageSend'.
- REDESIGN_STATUS.md: one line for the switch-on, and its record test.
- Live check after: the page shows a ready gold Send with no arrow; a send by K to the real list goes in the navy look with working links; Sending, then Sent, on the page; the tab's "Recent newsletters" lists it.

### Critical Files for Implementation
- <scratchpad>/bar-wt/functions/utils/mail/lists.ts
- <scratchpad>/bar-wt/functions/utils/admin/campaigns.ts
- <scratchpad>/bar-wt/functions/utils/mail/issues.ts (with the new functions/api/admin/mail/newsletter/issue/send.ts, domain/mail/newsletterWords.ts and domain/contracts/newsletter.ts)
- <scratchpad>/bar-wt/src/pages/AdminNewsletterPage.tsx (with src/areas/admin/newsletter/FootBar.tsx and useIssue.ts)
- <scratchpad>/bar-wt/functions/utils/mail/switches.ts (with src/lib/features.ts and test/unit/mail-switches.test.ts)