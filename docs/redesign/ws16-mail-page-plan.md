# WS16: one mail page, the plan

Read against `main` at `c381aeb` and the open pull requests 196, 197, 198, 200, 201 and 202, on Thursday, December 3, 2026. Nothing is built. This is the plan decision 107 asks for: Group email and the Newsletter page become one mail page of one design, it sits in the admin panel's list, and its own entry in the navigation bar goes. The choices at the end wait for an answer.

## 1. What each page does today

### Group email (`src/pages/AdminEmailPage.tsx`, the Admin section `email`, `/admin/email`)

- Reached from the admin panel's list ("Group email", `src/pages/AdminPage.tsx`). A media manager, or a President seat holder whom Admin does not let in, also has a "Group email" link in the navigation bar (`src/components/layout/Navbar.tsx`) and is sent to `/admin/email`.
- Two tabs, with `mailLists` on:
  - "The LCA newsletter list": the count of who will get it, the From line, "Who gets it", a plain send of a letter typed in place, a test send, Stop sending while one is on its way, and the recent newsletters.
  - "Specific people": hand-picked members and typed addresses, a test send, and Send (`POST /api/admin/campaigns`).
- With `mailLists` off, "Groups of members" replaces the newsletter tab. Pull request 200 removes it and closes the old send to every member a filter matches.
- "Send history": every send, newest first, followed while one is sending.
- Pull request 201 adds the Not delivered list as a panel here, behind `mailTools` (decision 107).
- Pull request 197 takes the club picker out when the club pages are on. Pull request 202 stops the editor crashing on open.

### The Newsletter page (`src/pages/AdminNewsletterPage.tsx`, `/admin/newsletter`)

- Its own route, drawn with `mailPage` on, and its own "Newsletter" entry in the navigation bar.
- A letter written in the email's own look: From, Subject, the letter with its tools (Formatting, the Add menu, Bigger box), the email beside it with the count, and the bar at the foot.
- The bar's steps: 1 Pick a template (blank, starters, saved templates, the last newsletters), 2 Send a test to me, 3 Review and send. Send asks one plain question. "Schedule it" gives a day and time (`mailLater`). "Add people" widens one send (`mailSendWiden`). More options holds the inbox preview line, who gets it and where replies go.
- Two kinds, with `mailTournaments`: the newsletter and a club tournament announcement (`?kind=tournament`), each its own desk. Representatives' requests to announce an event (`mailAsk`) start an announcement.
- Pull request 196 lets a past letter be deleted or taken off the list, puts the formatting tools behind one button and lays out the count plainly.

### Who may use which part (server guards in `functions/utils/auth.ts`)

| Part | Guard | LCA admin | President seat | Media manager seat |
| --- | --- | --- | --- | --- |
| Newsletter page, both kinds, schedule, templates, past letters | `requireListMailer` | yes | yes | yes |
| Group email: newsletter tab, its test and Stop | `requireListMailer` | yes | yes | yes |
| Group email: Specific people, typed addresses, Send history | `requireMailer` | yes | yes | no |
| Not delivered list and Clear (pull request 201) | `requireListMailer` | yes | yes | yes |
| "Add people": past members / typed addresses | page rule | both | both | past members only |

An LCA admin needs the second factor. The seat holders follow decisions 52, 79 and 82. An LCA Observer without a seat reads why and sees nothing else.

## 2. One page, proposed

One page, "Email", at `/admin/email`, in the admin panel's list. `/admin/newsletter` sends there. The navigation bar loses "Group email" and "Newsletter". A seat holder whom Admin does not let in reaches it from the account menu's own link, which already lists their tools.

The page has three parts, chosen by tabs under the head:

1. **Newsletter.** Today's Newsletter page, whole: the letter, the email beside it, the bar's three steps, the schedule, the templates and past letters, Add people. The tournament kind is a choice in the head of this tab, as today.
2. **Specific people.** A letter to hand-picked members and typed addresses, written with the same letter tools and the same bar (Send a test to me, Review and send). No template chooser and no schedule. Hidden from the Media manager seat.
3. **Sent and not delivered.** Two sections, one under the other: Send history (every send of both kinds and of Specific people, newest first, with Stop sending on one that is on its way), then the Not delivered list with its Clear buttons and the bounce rate.

### At 1280 pixels

- The head: "Email", the saved line, Help, and the three tabs as one row of links that keep the tab in the address (`?tab=`).
- Newsletter and Specific people: the letter on the left, the email and the count on the right, the bar at the foot, as the Newsletter page is today.
- Sent and not delivered: one column, 806 pixels wide, the history table first, the list below it.

### At 390 pixels

- The head stacks: "Email", the saved line, then the tabs as three buttons in a row, each 44 pixels tall, the words short ("Newsletter", "People", "Sent").
- Newsletter and People: the letter the whole width, "See the email" in the bar beside step 1, More options at the page's end, as the Newsletter page is today at 390.
- Sent: each send a card (subject, day, count, state), Stop inside the card; the Not delivered list below, each address a card with its Clear button.

### What stays where

- The bounce list sits under Sent, never beside a letter, so writing stays calm.
- Past letters stay in the template chooser of the Newsletter tab ("Your last newsletters"), and every send also shows in Sent.
- Help gets one card per tab.

## 3. Choices waiting for an answer

1. Where the tabs go.
   1. Three tabs: Newsletter, People, Sent (recommended: each tab does one job).
   2. Two tabs, with Sent under each letter tab (less to choose, but the bounce list repeats).
   3. One long page with sections (no tabs, but a long scroll at 390).
2. Specific people's letter.
   1. The Newsletter page's letter and bar, without schedule and templates (recommended: one way to write mail).
   2. Today's simple editor, kept as it is (less work, two designs stay).
3. The page's name in the admin list.
   1. "Email" (recommended: short, and covers both).
   2. "Mail and newsletter".
   3. "Group email", kept.
4. The tournament kind.
   1. A choice inside the Newsletter tab, as today (recommended: the same desk, fewer tabs).
   2. A fourth tab, "Announcements".
5. The navigation bar entry for seat holders whom Admin does not let in.
   1. Gone, with a link in the account menu (recommended: decision 107 says the bar's entry goes).
   2. One entry, "Email", kept in the bar for them alone.
6. Send history for the Media manager seat.
   1. Newsletter and announcement sends only (recommended: today's rule, the seat never sees typed addresses).
   2. Every send, with the addresses hidden.
7. The plain newsletter send on Group email.
   1. Retired in D (recommended: the Newsletter tab does it better, with test, schedule and preview).
   2. Kept as a fourth way, under People.

## 4. How to build it

Behind one site switch, `mailOnePage`, with no server switch since no server rule changes, shipped off, turned on in its own night change. Each part keeps every guard as it is. Every pull request is under about 40 files and merges in the night window after the full check.

- **A. The shell (about 15 files).** The page `src/pages/AdminMailPage.tsx` with the three tabs and `?tab=`, the admin list entry, `/admin/newsletter` sending to `/admin/email?tab=newsletter` while the switch is on, the navigation bar and account menu change, Help's tab cards. The Newsletter tab draws today's Newsletter page inside it, unchanged. People and Sent draw today's Group email parts inside them, unchanged. Tests for the route, the guards per tab and the switch off.
- **B. Sent and not delivered (about 20 files).** Send history moved out of `AdminEmailPage.tsx` into `src/areas/admin/mail/SentList.tsx`, with Stop. Pull request 201's `NotDeliveredPanel.tsx` moved under it. The cards at 390. Needs 201 merged first.
- **C. People with the letter tools (about 30 files).** A letter for Specific people built from `LetterEditor.tsx` and the foot bar without the chooser and the schedule; the people picker and typed addresses moved into `src/areas/admin/mail/PeoplePicker.tsx`. `POST /api/admin/campaigns` keeps its body, so no server change. Needs 200 merged first.
- **D. Switch on and retire (about 20 files).** The switch on. Retired: `src/pages/AdminEmailPage.tsx` (its newsletter tab is the Newsletter tab now), the Group email "Groups of members" leftovers, `POST /api/admin/campaigns/preview` if nothing calls it after 200, the "Newsletter" and "Group email" bar entries, the switch itself in a later change.

What moves: the newsletter tab's Stop and recent sends go to Sent. The plain newsletter send on Group email (a letter typed in place to the list) is retired once the Newsletter tab is the only way to send the newsletter (choice 7).


Order: after 196 to 202 merge. A, then B and C in either order, then D.
