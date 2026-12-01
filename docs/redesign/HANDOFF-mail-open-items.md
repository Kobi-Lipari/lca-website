# The mail stream: everything else that is open

Written on Monday, November 30, 2026, and brought up to date on Tuesday, December 1, 2026 at about 3:45 PM CST, from a read that day of the outgoing lead's working notes from Friday, November 6, 2026 on, its own messages over the same weeks, the decisions and the code on `main` (`f5fb7a5`; `main` is `d1e5795` now). `HANDOFF-mail.md` holds the work in hand and what one owes; this file holds the rest, so that nothing asked for is lost. Check an item against `main` before acting on it: some may have been mended in passing.

Keep this list alive. The words on Saturday, November 28, 2026, when a thing asked for was found never built: "why hasnt the scheduling of it not been implemented?" Nothing asked for is put off without saying so, and each item put off is raised again by name.

## Waiting on a decision: Put up for decision and not answered

1. **Whether the count card stays one row with "Add people" on a scheduled letter.** The card shows the full sentence there. Raised on Tuesday, December 1, 2026, with pull request 165.
2. **The stiff passive sentences left by the docs sweep** (decision 92). The sweep removed the owner's name and pronouns and left some sentences stiff. Reword them in the next docs change.
3. **The temporary rule that the clubs stream reports when it waits on a decision** (decision 92, phone reminders). Say whether it stays once the clubs pull requests are merged.
4. **Where replies go, and a more official mailbox** (the address map's choice 6). One fact only one knows: whether LCA holds its own IRS 501(c)(3) letter. If yes, a nonprofit mailbox plan at the domain; if not, mail routing that only receives, or stay as now. The two cannot both be used: each needs the domain's root mail record. Until then replies go to LCA's inbox; the reply address is one line of `domain/mail/addresses.ts`. The research is in `ws16-address-map.md` 63 to 78.
5. **Short names on rosters** (`rosterShortNames`, off; decision 71). Two questions: do the standings before the first result list full names, and does a shortened name show the US Chess ID beside it. Then one needs a picture, from a tournament with entrants under 18; the preview holds no tournament.
6. **The preview's champions** are an older import (some years missing, four wrong scholastic rows; the live site is right). A preview data fix and a plainly made-up sample tournament were offered; each needs the yes by name, and the clubs stream is told first, since both streams share the one preview database.
7. **Delete member:** what a delete does for a member who created an event or is named in the activity log. Recommended: refuse, and say why.
8. **The capacity list's order** (`HANDOFF-mail.md`, "Older items").
9. **The scope of the "USCF" wording change:** only the event tools, or every label.
10. **The day of December 2026's board meeting.** About Friday, December 18, 2026, day not sure (decision 90). Settled enough to plan by; a day is still wanted.
11. **The domain's registration:** Asked on Friday, November 13, 2026 how to move it from the old registrar. Whether that was done or is still wanted is not known. The name servers are already Cloudflare's.
12. **Pull request 155's six choices** were built as recommended and are not written down as standing. Read them in that pull request's text; treat them as standing unless one objects, and record that when one confirms.
13. **Old branches.** About 22 `safety/` branches and three preview branches (`preview-switches`, `preview-newsletter-page`, `preview-new-look`) remain; none is ever merged. Only one can delete them, on GitHub's branches page.
14. **To say once:** a person who holds the Media manager seat and opens Group email while the seat is being read sees a loading line, where before the page sent that person back to Admin. And a check was asked for, on the live site as an LCA admin, that loading an Admin address directly opens that page.
15. **The test that pins the record's own wording:** The choice was never given (decisions 73 and 75). Every change now writes a record test, which in practice restored it. Raise it only if one asks.

## Answered, kept for the record

- The first job's six choices (`ws16-sending-next.md`, Part 3): all as recommended, on Tuesday, December 1, 2026 (decision 90). Decision 91 changed the media manager's part.
- The From box on the Newsletter page: settled by choice 1 of those six.

## Offered, neither taken nor refused: raise only if one asks

- A read-only screen listing which switches are on. Admin, "Site", is planned for two lasting settings; switches stay in code.
- Signed-in pages on a preview. It would need a secret in the preview environment and the account added to the preview database first, by the yes. Trap: a sign-in on a preview by an account with no row there makes a member row and writes that role into the sign-in record until production next loads. Until one says otherwise: pictures, not previews.
- A darker ring round "Saved." on the email choices page in today's look.
- A sweep of older test fixtures that use real-sounding Louisiana places and club names, so that sample content is plainly made up (decision 39). Its own small change, never folded into another.
- The canvas's boards that were not kept still carry earlier example words that read like facts about LCA; they matter only if the canvas is shared.
- the wish of Monday, October 19, 2026: flat chess pieces, like the big chess sites' default board, drawn so they hold on every device, for a bulletin look or a position diagram in the newsletter.
- Old pull requests 20 to 55, 88 and 90 to 98 still show their first commits on their own pages. Only GitHub Support can remove those; say so only if one asks again.

## Faults known and not mended

**The Newsletter page.** Read the "Follow-ups" lines of the page's blocks in `REDESIGN_STATUS.md` on `main` and the "left" list in pull request 137's text before touching the page; this is the short form.
- When the bar's status line shows words, or the line about a sign-in that ended, the bar or the head grows about 30 pixels and covers the foot of the letter (the letter's first height is the window less 428, `LetterEditor.tsx` 149). Chose to leave it until after the meeting of Thursday, November 19, 2026. Offered: keep one line's room above the bar. The count card and sending later both touch this foot.
- Two small mends agreed would each be a change of their own after that meeting (decision 76): edges in forced colours on the page's older buttons (Help, "See the email", "Add the link"), and the bar's two fixed label sizes.
- "See the email" runs past its button at 24 pixels of text on a 390 pixel phone.
- The Heading button looks pressed when the page first rests in a heading; the status line makes buttons jump; step 2 changes width while sending; step 3's words name the mail service.
- Undo: letters typed just before or after a pasted line join its Undo step. Back and Log out do not ask before words are lost.
- No limit on how many letters the store can hold. And the record lists "the start that carries the id and version the page read" as left: check it before sending later, since it is the same worry as one letter sent once.

**Elsewhere.**
- In forced colours the navy buttons draw no frame anywhere on the site, and today's look shows no focus ring there, because the ring is a shadow.
- Group email: more than 100 hand-picked members fails (one statement may bind 100 values at most); the server still takes the hidden group filters.
- Deleting a club that owns a mail list fails; whoever builds club lists owns the mend.
- A rating lookup that finds nothing still shows "Updated" on the dashboard.
- `test/a11y/scopes-edges.spec.ts` has words to bring up to date since the clubs stream's pull request 141; agree any change with that stream, and keep its check of today's club page in the new look while `newClubs` is off.

## How things are wanted said and done

The numbered rules are in `HANDOFF.md`, "Standing rules". Later ones, not written there:

- **Standing rule 11 has moved.** A send nobody widens goes to active members only; the person sending may widen one send to past members and typed addresses (decisions 85 and 86). The answer: "Include the account but never a member people too because they were past members on other systems."
- **Words in Help and in a tutorial** (decision 78). The answer: "change all this text in the tutorial things to be straight forward and helpful for practical first time use. there should be no "we" reffered to." A card does not say where a thing is when it already points at it. And: "never make references to how the pages are built or may change in the back end. only keep their practical experience in mind with no fluff or distracting info that is not pertinant to their use." Put this in every brief that adds words, and have the last read check it.
- **Words on a button** are short and plain and never make a person think something happens that does not. Asked that "Send to N people" be changed so as to "not scare people into thinking it just immediately sends".
- **The shape of Help differs by page.** The Newsletter page has small question marks by each part because its Help was large; simple forms have one Help button; some pages open Help once. Ask which shape a new page gets.
- **After a bad deployment, mend forward.** The answer: "i would rather just not roll back and continue development and allow the issue to be fixed with those iterations". Offer a rollback only with its reason, as a numbered choice.
- **For any key or setting that must change,** give the exact path in that dashboard, step by step. Never ask for a secret to be pasted.
- **Honest dates, not promises.** The answer: "i want something to show them this week big instead of always giving weak promises".
- **While blocked on something only one can do, stop work that leads nowhere.** The answer: "Pause unproductive work if you need it. I'll prompt you when I do it."
- **Build once.** What goes live now is also the final version, one codebase behind switches. The answer: "i hope we dont need to redo much work." Say, for any choice, what a later workstream keeps.
- **A fix for one mail app changes only what is broken there.** The answer: "as long as it only changes stuff that is broken, i love the links as where they work".
- **The newsletter's guardrails:** its subject names the newsletter and is no sales line; member news comes first; it never sells membership to people whose membership ended. A renewal pitch to past members is its own email.
- **If one merges by hand** while the lead is away, blocks of the record on `main` can be lost in a conflict (about 620 lines were on Thursday, November 19, 2026). Run the record tests on `main` afterwards and restore any lost block from the branch's tree. Before the lead may be away, leave the merges in order, with what to do on a conflict.

## Habits and traps

- **Empty secrets after a deployment** (Friday, November 27, 2026; cause unknown). The three probes find it within a minute. The cure is entering the values again and pressing "Retry deployment"; no code change mends it. A rollback serves an old deployment with its old secrets but does not restore the project's settings.
- **Cloudflare replaces any 502 the site answers** with its own page on the live domain, so the page shows only "Request failed (502)".
- **Amazon's reports:** the topic's subscription to the site must have raw message delivery off, or the receiver answers 400 to every report. The site names the configuration set `lca-mail` on every message, so that set must exist in the sending region.
- **A slow case needs its own time limit.** Two long cases in `test/integration/newsletter-page-send-tester.test.ts` pass alone in about 5 seconds and timed out on GitHub's runner until given 30.
- **The record and its test are written by the same hand.** A record written without its test has slipped through before.
- **A change shipped with its switch off by mistake** once (the wider Send). The brief says in so many words whether the switch ships on, and the last read checks it.
- **The database's limits:** a GLOB pattern holds 50 bytes at most; one statement binds 100 values at most.
- **`npx vitest list --json <file>`** takes the path as its output file and has overwritten a test file twice. No output flag may point into the repository.
- **Files that hold unicode escapes** (the letter cleaner): an edit has turned some into the raw characters. Check the bytes after every edit of such a file.
- **Safari:** never a math function such as `max()` inside a container query's condition; Safari may drop the whole rule. Only Chromium runs on the machine that builds, so such a fault is never seen there.
- **The cloud machine restarts,** some nights every half hour, and a restart cuts a long run. Keep at most four runs at once, in pairs. Write work in short passes that can go on from where they stopped. Save a patch of the working tree somewhere lasting at each pause. After a restart, check that every run is still writing.
- **One step to a command** where a later step depends on an earlier one, or join them with `&&`. A slip here once pushed the wrong commit over a safety branch.
- **A safety branch** (decision 65) may hold unfinished work under a plain name, never merged; point it at the real commit once that lands.
- **Fixtures in the old launch script:** `scripts/send-launch-emails.mjs` still sends through Resend if run. Nobody runs it.
