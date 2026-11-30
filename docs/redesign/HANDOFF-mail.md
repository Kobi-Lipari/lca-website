# Handoff: the mail stream (WS16, the mail move and the newsletter)

Written on Monday, November 30, 2026, at about 11:02 PM UTC, for whoever takes this stream over. The whole project's handoff is `HANDOFF.md`; the rules where the two streams meet are `STREAMS.md`; the clubs stream's own sheet is `HANDOFF-ws09.md`. This file holds only what is the mail stream's own and is kept short on purpose. Read it whole, then `ws16-k-decisions.md` from decision 82 to the end. The long paragraph "Where it stands" in `HANDOFF.md` is the history; nothing in it is needed to carry on.

## Where it stands

- `main` is `f5fb7a5` and live. This stream has no open pull request but number 106, the draft that holds this branch's documents.
- Live on the site: every email goes through Amazon SES (pull request 152); the Newsletter page with its own Send (155); a send can be widened to past members and typed addresses (163); "Who gets it" in its own window and the button "Review and send" (164). Two-factor sign-in on the mail tools is asked of LCA admins only (157).
- As of Saturday, November 28, 2026, K had not sent the first real newsletter. K's checks before it are under "Owed by K".
- The clubs stream's pull requests 158 to 162 wait on K's word in its own conversation. Its 158 carries migration 0071.

## In hand, in this order

1. **The count card on one row** (decision 87). Small. The brief is `briefs/ws16-count-row.md`. A start made on Saturday, November 28, 2026 was stopped part way and never committed: build from the brief, on a new branch from `main`.
2. **Sending later** (decision 88; the design is decisions 51 and 56). Not started, and the largest piece left. It needs a brief before any code. The points that need the most care:
   - one letter, sent once: the scheduled-jobs worker and a person pressing "Send now" must never both send it;
   - the time is Central time on the day chosen, right across the change to and from daylight time;
   - a letter nobody has changed since the last one sent is held, never sent, and the page says so in words;
   - the sending cap and the pause between sends are the same as for a send by hand;
   - whoever may send may schedule, change the time, send now or stop it, and sees the one scheduled letter;
   - the table `newsletter_issues` already holds `send_at`, `scheduled_by`, `scheduled_at`, `link_check` and `held_reason`.
   Pictures of the real page go to K before K's word.
3. **One small mail change**, four things: a longer wait for the page test that reads again every three seconds; a fixed clock for the two signing cases in `test/integration/ses-path-edges.test.ts`; answers that keep their words on the live domain where the site now answers 502, with a log line for Amazon's refusal (first learn whether a 503 is replaced too, and tell the clubs stream); and, beside `classify` in `functions/utils/mail/outcome.ts`, a function that says whether a failed send is a verdict on the address (tell the clubs stream its name and shape before building; a refusal in the 400s is not always about the address).
4. **Five places in mail files** owed to the clubs work "players are not tied to clubs": see "Owed in the mail stream's files, for players not tied to clubs" in `HANDOFF-ws09.md`. K's direction: no audience by club; a club brings its own list, pasted or from a spreadsheet.
5. **Older items, none started:**
   - Delete member on `main` removes some of a member's rows and then fails for almost any real member. K was told on Monday, November 16, 2026 not to use it. A brief for the fix was written and is not on this branch; write it afresh from the code.
   - Two loops that email when registration opens stop at the first refusal for sending too fast: they need a pause between sends and a count of what was left; a Group email needs a cap on tries.
   - Link previews for news and tournament pages escape only the quote mark in the title and description.
   - The event tools still say "USCF" in two places where the site's words are "US Chess".
   - Four faults in the new look, which is not live, were handed to the clubs stream on Thursday, November 26, 2026 and are stopped until last, by K's choice.

## How a change is made

The method is "How a slice is built" in `HANDOFF.md`. What this stream does today, where it differs or adds:

- **One change, one branch from `main`, one draft pull request.** K's decision is written into the brief in K's own words. Tests first, seen failing for the right reason. Two reads by readers who did not build it (decision 44), the mends, the record (a block in `REDESIGN_STATUS.md` and a record test), and a last read of the whole.
- **The full check, before every commit:** `docs/redesign/tools/full-check.sh <worktree> <folder for its logs>`. It runs lint, the build and the bundle check, the type check, the unit suite, the integration suite, the browser suite and a dry run of the scheduled-jobs worker, in parts that each leave a marker, so after a cut the same command goes on from the part that was cut. About 30 minutes. The log's last line says whether every part passed. Lint on `main` stands at 13 errors and 11 warnings and must not rise.
  - Run nothing else heavy while it runs: no other test run and no wide search.
  - Never run the integration suite between about 11:45 PM and 12:10 AM UTC: two signing cases fail around midnight UTC until item 3 above is done.
  - Test runs leave folders in the machine's temporary directory. Clear them, with no test running, when less than about 3 GB is free.
- **Commits and pull requests** are made as the repository owner and say nothing about how the work was made. When a pull request is opened through tooling that adds a footer, open it with a short text and then replace the text once.
- **GitHub from a cloud machine:** only the REST form `gh api` works. A pull request is made ready with `gh api -X POST repos/{owner}/{repo}/pulls/{n}/ccr/ready_for_review`; checks are read from `repos/{owner}/{repo}/commits/{sha}/check-runs`.
- **Before a merge:** `main` has not moved since the full check, and `git merge-tree --write-tree origin/main <head>` gives the tree the full check ran on. If `main` moved, take it in and run the full check again.
- **The merge** waits for K's own word, by number (decision 42). It is a merge commit, titled "<the pull request's title> (#N)", with a plain body that ends "Merged on K's word of <weekday, date>, at <time> UTC."
- **After every deployment, by anyone,** wait for the live site's main script to change its name, then three read-only requests from outside (decision 84):
  - `curl -s -o /dev/null -w '%{http_code}' -H 'Authorization: Bearer not-a-real-token' https://www.louisianachess.org/api/me/media-manager` answers 401. A 500 means the site's secrets came up empty.
  - `curl -s -o /dev/null -w '%{http_code}' https://www.louisianachess.org/api/clubs/confirm/not-a-real-link` answers 400. A 503 means the club link key is missing.
  - `curl -s -o /dev/null -w '%{http_code}' -X OPTIONS https://www.louisianachess.org/api/mail/ses-events` answers 204. A 404 means the topic's name is missing.
  Then see that "Deploy scheduled-jobs worker" ended green, and tell the clubs stream `main`'s new id.
- **Afterwards:** the decision and the merge go into `ws16-k-decisions.md`, and this sheet's "Where it stands" and "In hand" are brought up to date. If the clubs stream pushed to this branch first, merge its push in; never rebase this branch.
- **Times:** read the clock (`date -u`) in the same command that writes a time.
- **Record tests hold figures both streams move.** Six of the clubs stream's record tests and `test/unit/routes.test.ts` hold the count of API handler files (110 on `main` today). A new handler moves all of them.

## Security, as it stands

The list in `HANDOFF.md` under "Security" holds. Added since:

- The repository is public. No person's name and no real address in any file, commit or pull request. No working hostile address either.
- The site's secrets are set by K, on production only, and are never set, read or printed by anyone doing this work: the two link keys, the club link key, the Amazon sending key and the topic's name among them. They are checked by name and kind only. A key must be of kind Secret, never Text. The topic's real name holds an account number and is written nowhere; scrub any 12-digit number from kept output. The preview environment holds no secrets, so signed-in pages are not tried on previews.
- Never run a command that prints a worker's plain variables. Live logs can hold addresses: keep only status, scrubbed lines and counts, and delete the raw file.
- Looks at the live site from outside are GET and OPTIONS only.
- On production data: counts, never addresses.
- No test, build or helper makes a request to an outside service. Every dry run of the worker takes `WRANGLER_HIDE_BANNER=true WRANGLER_SEND_METRICS=false`.
- Nobody looks the association up by name on the web, and no research puts its name, K's name or any address into a web request. Public DNS lookups of the domain and the providers' own documents are the exceptions.
- K never pastes a secret, an account number or an access policy into the conversation. Anything of that kind that does appear there is never repeated or recorded.
- No postal address in any email.

## Owed by K

- Before the first real newsletter, on the Newsletter page: "Send a test to me"; read the count; "Add people" and look; "Review and send", then "Not now".
- Two short tests since pull request 152: a test to K's own address from Group email's newsletter tab, and a note to "Specific people".
- In Amazon: delete the old root access key and any spare key of the sending user; make the three alarms; look at Security Events; see that the custom MAIL FROM domain has gone from pending to success.
- In Cloudflare: enter the Facebook page token and the scanner's key again (empty since Friday, November 27, 2026; nothing is blocked by them).
- A newsletter test opened in the Gmail phone app, in light and in dark, with pictures back.
- Pause the weekday scheduled digest in the app if it is still running.

## Traps met, so they are not met twice

- **Empty secrets after a deployment** (Friday, November 27, 2026; cause unknown). The three probes find it within a minute. The cure is K entering the values again and pressing "Retry deployment"; no code change mends it. A rollback serves an old deployment with its old secrets but does not restore the project's settings.
- **Cloudflare replaces any 502 the site answers** with its own page on the live domain, so the page shows only "Request failed (502)".
- **Amazon's reports:** the topic's subscription to the site must have raw message delivery off, or the receiver answers 400 to every report. The site names the configuration set `lca-mail` on every message, so that set must exist in the sending region.
- **A slow case needs its own time limit.** Two long cases in `test/integration/newsletter-page-send-tester.test.ts` pass alone in about 5 seconds and timed out on GitHub's runner until given 30.
- **The record stage's helper will not write tests.** Give the record test to a builder.
- **A change shipped with its switch off by mistake** once (the wider Send). The brief must say in so many words whether the switch ships on, and the last read must check it.
