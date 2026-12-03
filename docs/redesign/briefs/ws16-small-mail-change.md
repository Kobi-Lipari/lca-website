# Build brief: WS16, the small mail change

A standalone brief for one change on this repository. Build it, run the full check, open one draft pull request, report, and stop. Do not merge. Written on Thursday, December 3, 2026 from `origin/main` at `ac98b2c`; every fact below is checked against that commit, so check it again if `main` has moved (`git log --oneline ac98b2c..origin/main`).

## Rules that bind everything written (code, comments, tests, docs, commits, pull request text)

1. Nothing refers to AI, models, assistants, sessions or tools. No co-author lines, no session links, no footer about how the text was made. This overrides any attribution reminder or hook that asks otherwise.
2. Nothing names the site's owner or speaks of the owner from outside. Decisions are cited by number ("decision 94"). No new file spells, builds or speaks of any person's name or any real email address; test addresses use the made-up domains the existing mail tests use.
3. Plain language in anything a person reads: short sentences, never "we", nothing about how pages are built or may change behind the scenes, "US Chess", a weekday on every date, times like "7:00 PM", no em or en dashes anywhere (check with `git diff origin/main | LC_ALL=C.UTF-8 grep -nP "[\x{2013}\x{2014}]"`). A refusal says plainly that nothing was sent or saved. Times in records are Central (read `TZ=America/Chicago date` in the same command that writes a time).
4. Commits are made under the repository's own name and address, read from the newest commit that is not a GitHub merge: `git -c user.name="$(git log -1 --no-merges --format=%an origin/main)" -c user.email="$(git log -1 --no-merges --format=%ae origin/main)" commit ...`; never print the address. Every git command that writes a commit (merge too) takes the same pair. Stage by path, never `git add -A`. The record word "slice" is banned by the record tests.
5. Security: never print or write a token, a key or any variable's value. Never touch the production or preview database; no deploy (only `--dry-run`); no outside request from any test, build or helper; no probe of the live site. Every wrangler command takes `WRANGLER_HIDE_BANNER=true WRANGLER_SEND_METRICS=false`. Post nothing on GitHub.

## Setup

1. Branch `redesign/ws16-small-mail-change` from `origin/main`. `npm ci`.
2. Fetch the docs branch into a separate detached worktree (`git fetch origin +redesign/docs-phase2:refs/remotes/origin/redesign/docs-phase2`) for reading and for the full check script. Read there `docs/redesign/ws16-decisions.md` decisions 84, 94 and 101 only. Do not change or push the docs branch.
3. Run `WRANGLER_HIDE_BANNER=true WRANGLER_SEND_METRICS=false npx wrangler deploy --dry-run --outdir <scratch>/w --config workers/daily-emails/wrangler.toml` now and keep only the "Total Upload" line. It was 153.56 KiB on `ac98b2c` according to the record. The guard is 256 KiB, gzip 72 KiB (decision 102), but the clubs stream's pull request for its two held lines moves the base; measure again after any merge of `origin/main`.

## Where this touches `workers/daily-emails/`

No item edits a file in `workers/daily-emails/`, so nothing in `workers/daily-emails/src/index.ts` clashes. Three items change files the worker bundles, so they change its size and nothing else:
- item 3 (`functions/utils/mail/ses.ts`, imported through `send.ts`),
- item 4 (`functions/utils/mail/outcome.ts`, imported by `functions/utils/admin/campaigns.ts`, which the worker's `sweepPendingCampaigns` uses),
- item 7 (`functions/utils/mail/schedule.ts`, imported by `later.ts`).

To avoid a clash: do not open, format or touch anything under `workers/daily-emails/`. Keep each of those three edits small and local, in the function named, with no reordering of imports or exports. Merge `origin/main` in (with the identity pair) before the final full check, and measure the size again after it. The clubs stream's record block and this one both append to the WS16 section of `REDESIGN_STATUS.md`: on a conflict keep both blocks, this one after the other. State the size before and after in the record and in the pull request; if the clubs pull request merges first, "before" is the size on the new `main`.

## The eight items

Each was checked on `ac98b2c`. Where an item is done already, the build only adds a test or says so in the record.

### 1. A longer wait for the page test that reads again every three seconds

Not done. The page reads the count again every `POLL_MS = 3000` (`src/areas/admin/newsletter/useSend.ts` 97). In `test/unit/admin-newsletter-send.test.tsx` the waits that depend on that read have 4 and 5 second limits: 912 and 934 (5_000 each, inside tests limited to 15_000) and 1061 and 1063 (4_000 each, inside a test limited to 20_000, ending at 1072). A wait shorter than two reads fails on a loaded machine. Raise those four to 10_000 and the two enclosing tests' own limits to 30_000 (the file's other slow cases already use 30_000). Do not shorten `POLL_MS`, and do not change the page. Check `test/unit/admin-newsletter-send-hook.test.tsx` (it waits 3_000 at its own pace through a helper at 163 to 253): leave it unless it fails in three runs of the file alone.

### 2. A fixed clock for the signing cases in `test/integration/ses-path-edges.test.ts`

Not done. The describe at line 359 ("the Amazon SES catch point holds a request to Amazon's form") signs with `Date.now()` in `post` (370) and the fake Amazon judges it against its own clock. The two cases at 392 and 403 (a request within five minutes, and one outside it) depend on the real clock; the two after them (409 and 421) take the date from `new Date()` and can disagree with the scope near midnight UTC. Freeze `Date` alone for the whole describe: a `beforeEach` with `vi.useFakeTimers({ toFake: ['Date'] })` and `vi.setSystemTime(new Date('2026-12-02T18:00:00.000Z'))` (a midday instant, far from any midnight), and nothing else faked so `fetch` and the pauses still run. The file's own `afterEach` (121 to 124) already calls `vi.useRealTimers()`; keep it. Use the same frozen instant for the date in the two later cases. The midnight crossing cases (438 onward) already set their own clock; leave them. Run the describe alone five times.

### 3. Words that survive on the live domain where the site answers 502

**Each 502 the mail code answers** (all in `functions/api/`):
- `admin/mail/newsletter/test.ts` 183, the older test form: `Failed to send test email: ${testWords(result)}`.
- `admin/mail/newsletter/test.ts` 287, the page's "Send a test to me": `TEST_SERVICE_REFUSED` or the same words.
- `admin/campaigns/test.ts` 38, Group email's test: `Failed to send test email: ${result.error}`.
The header comment of `newsletter/test.ts` (18 to 21 and 35) says 502 and is updated with the code. Other 502s in `functions` belong to payments, the scanner and Facebook, not mail; leave them. The 502 and 504 in the comments of `outcome.ts` and `ses.ts` and in tests are statuses Amazon answers to the site, a different thing; they stay.

**The code to answer instead: 424.** A refusal that carries words is not a server fault of the site's, and 424 is not a 5xx, so nothing replaces its body. Use 424 at all three places, with `errorResponse(words, 424)`. The page reads the words for any non-OK status (`src/lib/http.ts` 52 to 59), so the page needs no change; nothing in `src/areas/admin` or `src/pages/Admin*.tsx` branches on 502. Tests that pin 502 for these three answers move to 424: `test/integration/newsletter-page-test.test.ts` 308, 509, 517, 532 (and the comment at 27); `newsletter-edges.test.ts` 228, 261, 267, 277, 294; `contracts/newsletter.test.ts` 151; `ses-path.test.ts` 555 and 567; `ses-path-edges.test.ts` 183, 211, 233, 245, 272, 326 (not its line 219 or 298, which are Amazon's own status inside the words); and the campaign test's cases (find them with `grep -rn "campaigns/test" test`). Look at each before changing it: a 502 that Amazon sent stays. If a contract lists the statuses a handler may answer (`domain/contracts/registry.ts`), list 424 for these.

**The log line.** The newsletter test never writes Amazon's refusal to the log. When the result is from Amazon (`result.fromSes`), write one `console.warn` with the words already in `result.error` (they hold the status and code and have addresses, account numbers and the key taken out by `amazonWords`) before returning, at both places in `newsletter/test.ts`, and at `campaigns/test.ts` when `result.fromSes`. Never log the recipient, the subject or the body. Pin each with a `console.warn` spy, as `test/integration/ses-path.test.ts` 402 and 452 do.

**Is a 503 replaced too?** From the code and the docs alone this cannot be proven, and nothing may be probed. What they show: the docs record only that Cloudflare replaces a 502 (`ws16-decisions.md` decision 84, "Found on the way"; `HANDOFF-mail-open-items.md`, "Habits and traps"); no record shows a 503's body arriving or failing to arrive. The clubs pages already guard against a replaced body: `ContactRelayForm.tsx` 93 to 110 treats the fetch helper's bare "Request failed (503)" as no words and falls back to its own. Cloudflare's published rule is that its own error pages stand in for a 502 and a 504, not for other statuses, so a 503 with words most likely arrives, but that is unproven here. Decide as follows: the mail code answers 503 only for a missing link key, to an LCA sender, at `admin/mail/newsletter.ts` 110, `newsletter/test.ts` 163 and 250, `issue/schedule.ts` 131 and `issue/send.ts` 204; keep 503 there (a missing key is a real "service unavailable"), and write in the record that a 503's body is not proven to survive and that the first live use of a missing key would show it. Tell the clubs stream in the pull request text: nothing here proves a 503, and the mail stream chose 424 for refusals with words.

**The brackets round an address.** `amazonWords` in `functions/utils/mail/ses.ts` (155 to 166) replaces `[^\s<>"',;:]+@[^\s<>"',;:]+`, whose character class includes `(`, `)`, `[` and `]`, so "(player.two@example.org)" and "[parent.one@example.net]" lose their brackets with the address. Mend it so the address goes and the brackets stay: keep any run of `([{` before it and `)]}` and full stops after it. The test at `test/unit/ses-sender.test.ts` 445 pins the loss (`Rejected an address and an address.`); it becomes `Rejected (an address) and [an address].`. Add cases for a bracket on one side only, nested brackets, and an address in angle brackets (unchanged: `<` and `>` are already kept). Check the unicode escapes and bytes of the file after the edit.

### 4. A verdict on the address, beside `classify` (for the clubs stream to agree before building)

Not built. Today a club form that must tell a refused address from a busy service has only `classify` (sent, later, never), and 'never' covers a bad address, a rejected message and a fault in the account alike. A 400 from Amazon is not always about the address: `MessageRejected` covers an unverified sender, a message Amazon dislikes and an account still in its test mode, and a real bad address usually shows only later as a bounce report, which the site already writes onto the do-not-send list.

**Proposed name and shape, in `functions/utils/mail/outcome.ts`, after `classify`:**

```ts
/** True only when the failure is a verdict on this address: nothing was sent, and trying again cannot help. False for everything else, including every answer Amazon gives at send time. */
export function addressRefused(result: SendResult): boolean
```

Pure, takes the same `SendResult`, reads no switch, returns a boolean. True only for the seam's own refusals `do_not_send` and `not_sendable` (`result.refused`). False for: a sent message, `opted_out` (the person's choice, not the address), `not_list_mail`, no answer, a missing key, a gate that could not be read, a message held for Amazon, a limit, a configuration fault (`configFault`), and every answer from Amazon or Resend, 4xx included. A caller that gets false and `classify` 'never' says plainly that the message was not sent and does not tell anyone the address is bad.

**Open choices to put to the clubs stream before building** (their reply decides; build the recommended one if no reply by the time the rest is ready, and say so in the pull request):
- (a) Recommended: gate refusals only, as above. Alternative: a three-way answer `'address' | 'other' | 'unclear'`, for a form that wants to say "try again later" for unclear.
- (b) Whether `opted_out` counts. Recommended: no.
- (c) Whether a 400 `MessageRejected` whose words say the address is malformed counts. Recommended: no, since `isSendableAddress` already refuses those before a send as `not_sendable`.
Unit tests in the style of `test/unit/ses-edges.test.ts` (it has a table of results against outcomes): one row for each kind of result above, in both states of the engine's rules, plus a test that `addressRefused` and `classify` agree that a gate refusal is 'never'.

**Could a 503 after Amazon accepted a message send a reminder twice?** Read from `outcome.ts`, `ses.ts` and the worker's header (`workers/daily-emails/src/index.ts` 20 to 56): no, not by any path in the code. `sendThroughSes` reads a 2xx first and calls it sent, whatever the body (`ses.ts` after the `response.ok` check); a 503 is an answer Amazon gives instead of taking the message, which is why `classifyOnce` reads it as later. A reminder row is claimed before its send and a run cut after a send but before its mark never sends it again. The residual case is Amazon taking a message and then answering 503 anyway, which nothing in the code or in Amazon's documents promises cannot happen; the cost is bounded, since a reminder answered 'later' is sent at most three times in a run. Recommended: keep 503 as later, and add a test that pins it (a 503 is 'later' for list mail and for a reminder, and the third try ends the phase). Say this in the record as read from the code, not observed.

### 5. `test/a11y/global-setup.ts`

Not done. `WRANGLER_ENV` (138) is `{ WRANGLER_SEND_METRICS: 'false', CI: ... }`; `A11Y_SERVER_ENV` (220) adds `CLOUDFLARE_INCLUDE_PROCESS_ENV: 'false'`. Add `WRANGLER_HIDE_BANNER: 'true'` to `WRANGLER_ENV`, so both inherit it. Also add `CLOUDFLARE_CF_FETCH_ENABLED: 'false'` to `A11Y_SERVER_ENV` (the servers' environment, not the build and database commands): wrangler's local server otherwise fetches a cached file of request details from Cloudflare and refetches when it goes stale, about Thursday, December 10, 2026. Before relying on it, read the installed wrangler's own text for that name (`grep -rl CLOUDFLARE_CF_FETCH_ENABLED node_modules/wrangler/wrangler-dist`); if the installed version does not know the name, say so in the record and do not add it. Readers: `scripts/perf-home.ts` and `playwright.config.ts` take `A11Y_SERVER_ENV` whole, so they follow. Move the pins: `test/unit/browser-test-wiring.test.ts` 291 to 295 (add the two new keys), `test/unit/a11y-clubs-projects.test.ts` 117 to 119 (already `toEqual(A11Y_SERVER_ENV)`), `test/unit/e2e-preview-guard.test.ts` 199 (`toMatchObject`, add the banner). Also set `WRANGLER_HIDE_BANNER: 'true'` beside `WRANGLER_SEND_METRICS` in the a11y step of `.github/workflows/ci.yml` (88). No test may make an outside request: this is checked by the existing "no request to any other host" cases, and the changed setup must still pass `test/a11y/builds.spec.ts` offline.

### 6. The count card on a scheduled letter

Not done. `mayAdd` (`src/pages/AdminNewsletterPage.tsx` 1250) is false while the letter holds a time (`timed !== null`), so `addCard` is undefined and `CountCard` (`src/areas/admin/newsletter/CountCard.tsx` 96 to 118) draws the full sentence ("155 people will get it") where a draft draws the one row. Decision 94 (2): the one row there too. Build: give `CountCard` a prop `row?: true` (the one row with no button) and set `short` when `add !== undefined || row` and the count is a number; draw the row's people sign and number as now, with the full sentence kept for a screen reader and in the number's title (`CountNumber`), and no "Add people" button, since who a scheduled letter goes to is the time's (rule 21) and the window is reached through the scheduled button. Pass `row` from the page when `timed !== null`. Open choice: whether the row shows the line of what the stored choice adds (`lineFor`, "155 on the list, plus 2 typed addresses"). Recommended: yes, below the row, through the same `AddedLine`, since the test at `test/unit/admin-newsletter-later.test.tsx` 614 already expects that text on the card for a kept choice; otherwise it would vanish. Tests: a scheduled letter's card holds `[data-slot="count-row"]`, shows the number alone, has the full sentence for a screen reader, and has no "Add people"; a draft is unchanged; the card without `row` and without `add` is unchanged (`admin-newsletter-bar.test.tsx` 285 pins `155 people will get it` with the switch off). Check the phone's sheet (`FootBar.tsx` uses `CountRow`) for the scheduled state.

### 7. `sameAddresses` with a set

Not done. `functions/utils/mail/schedule.ts` 87: `a.length === b.length && a.every((x) => b.includes(x))`, which compares lists pair by pair (a list of a thousand addresses, decision 101, makes about a million comparisons, and a list that repeats one address passes against a different one of the same length). Replace with a set: build one set from each list and answer true when the two sets have the same size and every member of one is in the other. A list that repeats an address then no longer passes against a different list of the same length. Its two callers (`issue/schedule.ts` 150 and `issue/send.ts` 179) pass lists with each address once, as the doc comment says; keep that comment. Tests: same addresses in another order (true), one different (false), same length with a repeat (false when the sets differ), empty lists (true), and a list of 1,000 addresses runs in well under a second.

### 8. `test/a11y/builds.spec.ts`: `boardPhotosSelf`

Check first. `boardPhotosSelf` ships off on `ac98b2c` (`src/lib/features.ts` 243 `false`; `BOARD_PHOTOS_SELF_ON = false`), so the file's loop (every switch equals "on in this build or in `SHIPPED_ON`") already passes for it, and nothing fails today. What is missing is a plain statement that it stays off. Add `expect(switches!.boardPhotosSelf).toBe(false)` beside the `themeScholastic` line (about 70), with a comment that it is added to `SHIPPED_ON` in the change that turns it on. Separately, `SHIPPED_ON` (31) lacks `mailExtrasThousand`, which ships on (`features.ts` 268), so the browser part fails on `main` today. Pull request 181 (tests only) adds exactly that; check whether it has merged (`git log --oneline origin/main -- test/a11y/builds.spec.ts`). If it has, add only the `boardPhotosSelf` line. If it has not, add `'mailExtrasThousand'` to `SHIPPED_ON` here and say in the pull request that 181 is covered. Either way, merge `origin/main` in before the full check so the two do not conflict.

## The lane

- Tests first for items 1 to 8 where they can fail first (the card, the brackets, the 424s, `sameAddresses`, the verdict, the log lines); items 1, 2 and 5 are test and setup changes whose proof is that the suites pass, alone and in the full check. Run each new test and see it fail for the right reason before the code.
- Do not run the integration suite between 5:45 PM and 6:10 PM CST (a scheduled send may be near; none is known, but the rule stands).
- Size: run the dry-run command from Setup before and after, keep only the "Total Upload" line, and record both in the pull request and the record. Items 3, 4 and 7 may each add a few hundred bytes; if the total grows by more than 1 KiB, stop and report.
- The record: a new dated block in `REDESIGN_STATUS.md`, inside the WS16 section only, after the newest block there: what changes (the eight items, with item 8's finding and item 5's finding about the installed wrangler), the 424 and the proof offered for a 503, the verdict's name and shape and which choices were taken, the worker's size before and after, no migration, no switch, and how to undo it (`git revert -m 1` with this pull request's merge commit). Then a record test in the style of `test/unit/redesign-status-ws16-p3-d.test.ts` that pins the block's key facts from the code (the 424 in the three handlers, `addressRefused` exported beside `classify`, `sameAddresses` using a set, the two environment keys, the exact worker size) and the voice checks that file uses. The date line is the commit day in UTC: read `date -u` before committing. A test that reads the whole tree gets its own 30-second limit.
- Lint on `main` stands at 13 errors and 11 warnings and must not rise.

## The full check (before every commit)

From the docs worktree: `<docs worktree>/docs/redesign/tools/full-check.sh <your checkout> <a log folder outside the repository>`. About 30 minutes; run it in the background with nothing else heavy beside it; read its log with `tail`, never whole. The last line says whether every part passed.
- Known to fail only under a full run's load: `test/unit/admin-newsletter-chooser.test.tsx`, `test/unit/region-events-pages.test.tsx`, `test/a11y/nav.spec.ts` near 3779, `test/a11y/chess-data-edges.spec.ts` near 368. Run such a file alone three times before calling it a fault.
- The browser part can die whole with "Network connection lost": run it once more on the unchanged tree and say so. Item 5 touches its setup, so a failure to start the servers is yours until proven otherwise.
- If `main` moves before the pull request opens, merge `origin/main` in (with the identity pair), measure the worker again and run the full check again.

## The pull request

Push and open a **draft** pull request against `main` with `gh api` (REST only), titled "WS16: the small mail change". The body, plain, written once: the eight items and what each found (which were already done: none whole; item 8 partly), the 424 and why, what is proven and not about a 503, the log lines, the verdict's name, shape and the choices open for the clubs stream, whether a 503 can send a reminder twice, the card, the tests, the full check's result, the worker's size before and after, and how to undo it. Post no comment or review on GitHub.

## Left out on purpose (still open in `HANDOFF-mail.md`, item 3)

The page's message for a changed test that ends "See who and when at the top of the page." (`src/pages/AdminNewsletterPage.tsx` 195); the "More options" words "Active LCA members: N" (`MoreOptions.tsx` 66); and the comments that still speak of Resend's limits (`functions/api/admin/campaigns.ts` 136 to 140, `functions/utils/admin/campaigns.ts` 175 to 182 and 198) and the worker header that says the engine's rules are off. They are words and comments, each its own small change; say so in the report and do not fold them in.

## Report and stop

When the draft pull request is open and the full check passed on its head, report: the number and head commit, the full check's last line, the worker's size before and after, what the clubs stream answered about the verdict (or that the recommended shape was built), anything chosen that this brief left open (the card's added line, the 424, the wrangler name), and anything found that the brief got wrong. Then stop and wait for mends.

## Design read, folded in (binding; where it differs from the items above, this wins)

1. **Item 3, the campaign test send's log line.** `sendTestEmail` (`functions/utils/admin/campaigns.ts` about 259 to 268) returns only `{ ok, error }`. Pass Amazon's refusal through it in one line so `functions/api/admin/campaigns/test.ts` can log it, and list `functions/utils/admin/campaigns.ts` among the files the worker bundles (measure the size).
2. **Item 4, `addressRefused`.** Its doc comment says "the site will not send to this address" (not that the mailbox is dead): `not_sendable` also covers real addresses on the site's own domain for list and test mail (`gate.ts` about 97 to 101). Callers may not store anything from a true answer, and may not tell anyone the mailbox is bad. Amazon's invalid-address error stays false (agreed with the clubs stream: it is a general bad-parameter error).
3. **Item 7, `sameAddresses`.** Keep `a.length === b.length &&` in front of the set compare, so a typed list with a repeat never matches a stored list without it. Test `[a, a]` against `[a]`.
4. **Item 3, the brackets.** Keep the pattern that hides an address; then give back only the leading and trailing brackets of each match. Add a case with an address whose domain is in brackets.
5. **424** stays as the brief says.
