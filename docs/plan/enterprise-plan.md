# The website plan: from good to official

**Date:** Tuesday, December 15, 2026
**For:** the owner of the website, the president and the board of the Louisiana Chess Association
**Covers:** the rest of December 2026, then a backlog for the new year

This plan reads every finding in the two reviews of December 15 (the scored page review and the
mechanical checklist), the photography options, the Tournaments page options, the house style, the
switches in `src/lib/features.ts`, the four pieces of work already under way, the owner's 28 answers,
the association's own bylaws, amendments, minutes and treasurer's reports as the live site publishes
them, and the official pages of US Chess, the IRS, the State of Louisiana and Cloudflare. Nothing on the
live site was changed to write it.

Pictures for every design question are in [`options/`](options/), explained in
[`options/options.md`](options/options.md).

**Not legal or tax advice.** Sections 4.4 to 4.8 explain rules in plain words and say where they
come from. Where something could not be confirmed, the text says so.

## Contents

1. [The plan on one page](#1-the-plan-on-one-page)
2. [What "enterprise level" means for the association](#2-what-enterprise-level-means-for-the-association)
3. [The roadmap for this month, and the backlog](#3-the-roadmap-for-this-month-and-the-backlog)
4. [The owner's questions, answered](#4-the-owners-questions-answered)
5. [Design options, with pictures](#5-design-options-with-pictures)
6. [Risks, and what must not change](#6-risks-and-what-must-not-change)
7. [Approvals needed](#7-approvals-needed)
- [Appendix A. Every review finding, and where it goes](#appendix-a-every-review-finding-and-where-it-goes)
- [Appendix B. What the association's own records say](#appendix-b-what-the-associations-own-records-say)
- [Appendix C. Sources](#appendix-c-sources)

---

## 1. The plan on one page

**Where the site stands.** The reviewers scored the site at about 3.2 out of 5. The frame is strong (header,
colors, dark look, phones). What holds it back is not design polish. It is **trust**: no legal pages,
a free webmail address as the only contact, claims nobody can check, a news page that is a raw Facebook
feed, and an annual meeting page with one sentence. Four pieces of work already under way fix most of the
wording and data problems (tracks A to D below). This plan finishes the job.

**Three things are urgent this week, and none needs money:**

1. **The club forms are broken on the live site.** "Suggest a club", "Suggest an update" and "Contact the
   club" all show *"The spam check didn't load."* They need the free spam check (Turnstile) set up. That
   takes the owner about 15 minutes, with the steps in section 4.11.
2. **The first official sponsor.** Thank them on the site **today** with the banner the site already has
   (no code), then add a small "With thanks to our sponsor" strip and a Sponsors page within days. Section
   4.13 has the steps; pictures 19-0 to 19E show the choices.
3. **Approve the wording that is waiting** (pull request 419: Membership, Contact, Support, Board), so it
   can go live.

**This month, in order:**

| Week | What happens | Owner time |
|---|---|---|
| This week (Dec 15 to 18) | Spam check set up. Sponsor thanked. Waiting wording approved. Tracks A to D merged. Owner answers the decision list (section 7). | about 2 hours |
| Next week (Dec 21 to 23) | Free email addresses on the association's own domain (for example `info@louisianachess.org`), forwarding to existing inboxes. Free visitor counts and an uptime alarm. Sponsor strip and Sponsors page. The logo rule applied. | about 1 hour |
| Last week (Dec 28 to 31) | Board vote on the policy pages (privacy, terms, accessibility, refunds, safe play), then they go live. Annual meeting page, About and history, the chosen look (titles, tone, photos). New Tournaments page switched on. | about 1 hour, plus one short board call |

**What the board must do:** one short vote (a video call is fine) to adopt the policy pages and the safe
play statement as board directives, as the bylaws allow (Article IV). Section 4.8 explains why a vote,
and section 7 lists every question as a yes or no.

**What the treasurer must answer:** one question about tax status (section 4.6). Until the answer comes
back with a document, the site says nothing about tax deductions.

**What changes for visitors by the end of the month:** an official contact address on the association's
own domain, a reply promise of 3 business days, legal pages, a safe play statement for parents and
schools, a thank-you to the sponsor, working club forms, one logo rule, accurate claims ("state champions
since 1915" in place of an unproven founding year), a real annual meeting page, and a history page that
says only what the records show.

**What does not happen this month:** paid photography, LCA-run tournaments (planned for February, to be
tested quietly first), an on-site page for every partner event, and any tax claim. Section 3.6 lists the
backlog and why each item waits.

---

## 2. What "enterprise level" means for the association

A national body would publish the site without embarrassment, and a school district, a sponsor or a
payment company would find what it checks for. For a volunteer association with no budget, that comes down
to ten tests. Each one can be checked by anyone, in minutes.

| # | Test | Measured by | Today | Target by Dec 31 |
|---|---|---|---|---|
| 1 | **Identifiable.** The legal name, the status and a way to write appear on every page. | Footer legal row on every page | No | Yes |
| 2 | **Reachable.** An address on the association's own domain, and a published reply time that is met. | Mail to `info@` arrives; Support replies within 3 business days for 4 weeks running | No domain mail; no promise | Yes |
| 3 | **Lawful and adopted.** Privacy, terms, accessibility, refunds and safe play pages exist, carry a date, and were adopted by a board vote recorded in the minutes. | Pages live; minutes line | Drafts, off | Live, adopted |
| 4 | **True.** Every claim on the site can be checked: affiliation, founding, numbers, status. No unprovable claim (founding year, tax status, "official ratings"). | Claims list in Appendix B | 4 unprovable claims | 0 |
| 5 | **Working.** Every public form works, and someone hears within an hour when the site is down or erroring. | Forms tested; uptime alarm; error inbox | 3 forms broken; nobody alerted | All work; alarm on |
| 6 | **Consistent.** One logo rule, one page header, one title style, house style wording, no accessibility errors. | Review checklist re-run; automated accessibility check with zero errors | 3 logos, 4 header patterns | 1 rule, 1 pattern |
| 7 | **Current.** No untitled or stale events; news no older than 30 days on the News page; meeting page right for this year. | Weekly look by the owner (5 minutes) | Stale items | Clean |
| 8 | **Safe for children.** A safe play statement on Scholastic and in the footer, with a way to report, and no child named beside a photo. | Statement live; photo rule in force | None | Live |
| 9 | **Not dependent on one person.** At least two people can sign in to each account that runs the site (Cloudflare, Stripe, GitHub, the shared Gmail, the mail service), with recovery codes stored. | Access list held by the president and the owner | Unknown | Two per account |
| 10 | **Recoverable.** A copy of the database is kept outside the host at least weekly, and a restore has been tried once. | Dated export; one test restore | Host history only | Weekly copy (backlog if not done) |

Scores in the next review should reach 4 or more on every page that a school, a sponsor or a parent opens
first: Home, Scholastic, Membership, About, Board, Contact, Support, Sponsors.

---

## 3. The roadmap for this month, and the backlog

### 3.1 Who does what

- **Owner:** decisions, approvals, settings in Cloudflare, Stripe and the site's Admin screens.
- **Board:** one vote on the policies; each member fills in their own portrait and bio.
- **Treasurer:** the tax status question; the refund rules for money.
- **President:** signs off sponsor wording; asks the board for portraits; chairs the vote.
- **Developer:** code changes, tests, pictures, previews. Every change ships behind a switch or as a
  small, reviewable pull request, as today.

**Effort:** S is under a day, M is a few days, L is a week or more. **Risk:** low, medium or high that it
breaks something or embarrasses the association.

### 3.2 Work already under way (not planned again here)

| Track | What it does | State | What this plan needs from it |
|---|---|---|---|
| **A** Trust basics (PR 418) | Footer legal row; Organization details in Admin, Site settings; Privacy, Terms and Accessibility drafts behind `legalPages` (off); real 404 status; `/donate` redirect | Built, previewed | Merge first. The policy pages in 4.7 and 4.8 are written into its drafts. |
| **B** Consistency | One tab title pattern; meta descriptions; "US Chess" not "USCF"; one champions name; one date format; sentence case; one tier order; one breadcrumb rule; link names | Built | Merge after A. The logo rule (5.1) builds on its breadcrumb rule. |
| **C** Page content (PR 419) | Membership, Contact, Support, Board copy; owner-editable page notes | Waiting for owner approval of wording | **Approve this week** (decision D1). The refund note (4.7) goes into its Membership page note. |
| **D** Events and news data; dark mode glitches | Untitled events held back; empty legend hidden; venue with city; feed cleanup; dark map and search box | Built | Merge after B. |
| New Tournaments page | Built, switch `newTournaments` off | Waiting for the owner's pick of the clutter options | Decision D9. |
| Glossary page | On `main`, switch `glossary` off | Ready | Switch on with the Tournaments page (it links chess words to it). |
| PR 394 | One-page status record and a decisions index | Open | Merge **after** A to D, then refresh its switch lists (it checks them against the code). |
| PR 348 | Older page header work: breadcrumbs beside the logo, Clubs header back | Open, older than track B | Do not merge as is. Its trail-beside-the-logo layout overlaps track B's breadcrumb rule and the logo rule in 5.1. Fold what is still wanted into item P1-5, then close it. |

**Merge order:** A, then B, then C, then D, then PR 394. Each one is rebased on the one before, because
they touch the same footer, page header and pinned test counts. One merge a day is a safe pace; check
the live pages after each one (the runbook's "Checking the live site").

### 3.3 Phase 0: this week, Tuesday Dec 15 to Friday Dec 18

| ID | What | Who | Owner decision first | Depends on | Effort | Risk | Done when |
|---|---|---|---|---|---|---|---|
| P0-1 | **Set up the spam check** so the three club forms work (section 4.11) | Owner (15 min), Developer (adds the public key) | none | nothing | S | low | "Suggest a club" shows the check box and a test message arrives |
| P0-2 | **Thank the sponsor today** with a site banner and a news post (section 4.13, step 1) | Owner, President | D5 (wording, sponsor's OK) | sponsor's logo and OK | S | low | Banner live with a date window; post published; sponsor has seen it |
| P0-3 | **Approve track C wording** (PR 419) and merge tracks A to D in order | Owner, Developer | D1 | nothing | S | medium (four merges) | All four merged; live pages checked |
| P0-4 | **Fill in Organization details** in Admin, Site settings: legal name, status line (4.2), contact email, no street address until one exists | Owner (10 min) | D2, D3 | track A | S | low | Footer legal row shows name, status and contact |
| P0-5 | **Fix unprovable claims**: "1915 founded" becomes "1915 first state champion"; About's "Maintain official ratings", "All LCA-sanctioned tournaments count toward US Chess ratings" and "LCA members … eligible for national US Chess events" reworded (Appendix B) | Developer | D4 | track B | S | low | No claim on the site that the records cannot back |
| P0-6 | **Send the treasurer the one tax question** (4.6) | Owner | none | nothing | S | none | Question sent; answer due before any tax wording |
| P0-7 | **Prepare the board pack**: privacy, terms, accessibility, refunds and cancellations, safe play statement, photo rule, sponsor rules; one page each, plain words | Developer drafts, Owner reads | none | track A drafts | M | low | Pack sent to the president for the vote |
| P0-8 | **Answer the decision list** in section 7 | Owner | — | — | — | — | Answers recorded |

### 3.4 Phase 1: next week, Monday Dec 21 to Wednesday Dec 23

| ID | What | Who | Owner decision first | Depends on | Effort | Risk | Done when |
|---|---|---|---|---|---|---|---|
| P1-1 | **Email on the association's domain** with Cloudflare Email Routing: `info@` (and optional role addresses) forwarding to existing inboxes (section 4.3) | Owner (30 min) | D6 | none | S | medium (mail records change) | A test to `info@louisianachess.org` arrives; the site's own emails still arrive |
| P1-2 | Put `info@` in Organization details and in the site's sender settings (reply-to), in place of the webmail address | Owner, Developer | D6 | P1-1 | S | low | No page shows the webmail address except Support's "only if needed" line |
| P1-3 | **Visitor counts and alarms**: Cloudflare Web Analytics on; UptimeRobot watching the home page and `/api/health`; error reporting (section 4.12) | Owner (20 min), Developer | D7 | none | S | low | First day of counts; a test alarm reaches two people |
| P1-4 | **Sponsor strip and Sponsors page** behind a new switch `sponsors`; sponsor added in Admin, Site settings (name, logo, link, one sentence, level, start and end dates) | Developer | D5, D10 | P0-2 | M | low | Strip on home, page at `/sponsors`, footer line; owner adds a sponsor without help |
| P1-5 | **Apply the logo rule** (5.1): small mark on everyday pages, official logo on official pages and the footer; fold PR 348's remaining layout into it and close PR 348 | Developer | D11 | track B | S | low | One rule, checked page by page; PR 348 closed |
| P1-6 | **Club forms and Contact reply promise**: "We reply within 3 business days" on Contact, Support and the club contact form (track C has the place) | Owner (types it in page notes) | D3 | track C | S | low | Promise visible; Support inbox checked twice a week |
| P1-7 | **Board portraits request**: the president asks each member to add a photo and a short bio themselves (4.15) | President | none | `boardPhotosSelf`, `boardBios` on (they are) | S | none | Request sent with a one-line photo guide |

### 3.5 Phase 2: last week, Monday Dec 28 to Thursday Dec 31

| ID | What | Who | Owner decision first | Depends on | Effort | Risk | Done when |
|---|---|---|---|---|---|---|---|
| P2-1 | **Board vote** on the pack (P0-7), recorded for the minutes | Board, President | — | P0-7 | S | medium (timing over holidays) | Vote recorded; date known for "Updated" lines |
| P2-2 | **Switch on `legalPages`**; refund note in Membership page notes; safe play statement on Scholastic and in the footer | Developer, Owner | — | P2-1 | S | low | Pages live with the vote date; footer links work |
| P2-3 | **Annual meeting page** text with no fixed date (4.14) | Developer | D12 | track A meeting fields | S | low | Page reads right whether or not a date is set |
| P2-4 | **About and History**: short history from the records only (4.10), legal name, status line, affiliation explained | Developer, Owner reads | D4, D13 | P0-5 | M | low | History page under About; every sentence backed by Appendix B |
| P2-5 | **The chosen look**: titles (D14), tone (D15), photos (D16). Each behind its own switch, switched on one at a time | Developer | D14 to D16 | track B | M | medium (look changes on every page) | Before-and-after checked at 390 and 1280, light and dark |
| P2-6 | **New Tournaments page on**, with the picked clutter options, and the glossary on | Developer, Owner | D9 | tracks B and D | S | medium | `newTournaments` and `glossary` on; review checklist items 10 and 11 re-checked |
| P2-7 | **News page relabel** "From our Facebook and Instagram", lead with the newest association announcements; hide link-only and title-only posts (4.16) | Developer | D17 | track D | S | low | No bare "facebook.com" cards; heading honest about the source |
| P2-8 | **Re-run both reviews** (scorecard and checklist) and record the scores | Developer | none | all above | S | none | Scores recorded; anything left goes to the backlog |

### 3.6 What to switch on, in which order

| Order | Switch | When | Why this order |
|---|---|---|---|
| 1 | (no switch) Spam check key and secret | P0-1 | Unbreaks three live forms; nothing else depends on it |
| 2 | `legalPages` | P2-2, after the vote | The footer links appear with it; the pages must be adopted first |
| 3 | `sponsors` (new) | P1-4 | Can go on before the vote: the sponsor wording is the president's to approve (4.8) |
| 4 | `glossary` | P2-6 | Before the Tournaments page, so its links land |
| 5 | `newTournaments` | P2-6 | After tracks B and D, which clean the data it shows |
| 6 | Title style, tone and photo switches (new, one each) | P2-5 | Last, one at a time, so a problem has one cause |
| later | `instagram` | When the Instagram connection is set up (4.16) | Needs the account owner's permission |
| later | `manualEvents`, `publishRounds`, `tdConsole` | Before the first LCA-run event (4.17) | Test privately first |

### 3.7 The backlog, for January and later

| ID | What | Why it waits | Effort |
|---|---|---|---|
| B-1 | **On-site page for every listed event** ("Run by LCA" or "Run by another group", with a clear button to the organizer's registration) | Large, and the most valuable once LCA runs its own events (review fix 18) | L |
| B-2 | Weekly database copy outside the host, and one test restore (test 10) | Needs a small scheduled job and a storage choice | S |
| B-3 | Second admin on every account (test 9) | Needs the board to name a second person | S |
| B-4 | Membership year: follow the September 1 to August 31 dues year, or ask the members to change the rule (4.7, D8) | Needs the annual meeting if the rule changes | M |
| B-5 | $5 single-event membership, adopted by the members in 2023, not offered on the site | Needs the treasurer's view and Stripe setup | M |
| B-6 | Refunds made in Stripe noticed by the site (the design note in `docs/refunds.md`, option 1) | Needs the refund policy adopted first | S to M |
| B-7 | Clubs index: sticky map, dark map, standard width, "Schedule to be confirmed" (review fixes 13, 20) | Medium work; not a trust issue | M |
| B-8 | Club pages on the standard page header (review fix 11) | Medium; track C did the schedule repeat | M |
| B-9 | Champions page: one home in the navigation, richer reigning card, crest tile in place of the trophy, one way to pick a year | Low impact | S |
| B-10 | Bylaws contents and anchors done; **PDF** and minutes PDFs: needs someone to host the files | Owner task, no code | S |
| B-11 | Photography step 2: consented community library (4.13 option C) and parish line-work covers for every club | After the photo rule is adopted | M |
| B-12 | Champion portraits on the Champions page | Owner said they are too small to matter now | S |
| B-13 | Mailing address and phone | None exists today; add when the board has one (a post office box is enough) | S |
| B-14 | Tax wording beside Donate | Only after the treasurer's answer comes with a document (4.6) | S |
| B-15 | LCA-written news: three posts a year made from site data (results, meeting notice, sponsor thanks) | After the look settles | M |
| B-16 | Phone polish: one-line tournament filters, list not boxed, clubs sheet below controls, week strip calendar (review fix 21) | Partly done by the new Tournaments page | S |
| B-17 | Periodic security review, with findings kept off the public repository | Ongoing | S |
| B-18 | Financial summary link on About (the treasurer's latest report) | Needs the treasurer's OK to publish | S |

---

## 4. The owner's questions, answered

### 4.1 Legal name (question 1)

**Louisiana Chess Association.** Use it in the footer's copyright line, the Organization details, the
privacy and terms pages, receipts and sponsor letters. "The Louisiana Chess Association" is fine in running
text and headings. "LCA" is fine after the full name appears once on a page (bylaws, Article I.1, allow it).

### 4.2 Non-profit wording (question 2)

**The safe wording, for the Organization details status line and the About page:**

> A not-for-profit association of Louisiana chess players, governed by its members and an elected board.

Why this wording:

- It says only what the **bylaws already say**: "The LCA shall not be operated for profit. No part of its
  dues, contributions or net income shall benefit any individual" (Article I.3), and the members elect the
  officers and regional representatives every year (Article III).
- Louisiana law has a name for this: an *unincorporated association*, "two or more members joined by
  mutual consent for a common, nonprofit purpose" (R.S. 12:501). Such an association can own property and
  receive donations in its own name (R.S. 12:504). So "not-for-profit association" is accurate without
  any filing.
- It avoids the phrase the owner dislikes ("run by volunteers") and still tells a parent that nobody
  profits.

**Words to keep off the site until a document is in hand:** "501(c)(3)", "charity", "charitable
organization", "tax-exempt", "tax-deductible", "registered nonprofit", "nonprofit corporation",
"incorporated". Each one is a legal claim that someone can ask the association to prove. Section 4.6 says
what would allow them.

**If an application really is pending:** say nothing about it on the site. "Application pending" invites
questions nobody can answer and becomes untrue if the application lapses.

### 4.3 Contact policy and email on the association's own domain (questions 3 and 4)

**The rule on the site (question 3), worded for every page:**

> For questions, use the [Support page](/support). We reply within 3 business days. If you cannot use the
> form, write to info@louisianachess.org.

The shared Gmail address stays out of sight. Once `info@` forwards to it, the Gmail address can still
receive everything, but visitors see the official address.

**What Cloudflare's "Email Service" area is.** It holds two things:

- **Email Routing** receives mail sent to an address on your domain (for example `info@louisianachess.org`)
  and forwards it to an inbox you already have. It is free, with no limit on the number of messages, up to
  200 addresses. **This is what the association needs.**
- **Email Sending** lets the website's own code send mail. It is new (in beta), and the free version can
  only send to addresses you have verified. **The association does not need it.** The website already
  sends its emails (receipts, notices, newsletter) through its existing mail service, from
  `noreply@louisianachess.org`, and Email Routing does not change that.

**Can the association use it?** Yes. The domain's DNS (its address book on the internet) is already run by
Cloudflare, which Email Routing requires. Today, the domain's mail record points at the website host,
which does not accept mail, so **mail sent to any @louisianachess.org address today appears to go nowhere**. Setting
up routing fixes that.

**The recommended minimal setup, free:**

| Address | Forwards to | Shown on the site? |
|---|---|---|
| `info@louisianachess.org` | the shared Gmail inbox | Yes, as the official contact |
| `president@`, `treasurer@`, `scholastic@` (optional) | each officer's own private inbox | No. For sponsor letters, school paperwork and US Chess. Change the forwarding when officers change, so the address stays with the office, not the person. |
| Catch-all | off | Turning it on invites spam to every made-up address |

**Exact steps for the owner** (about 30 minutes; do it on a weekday so a problem can be fixed the same day):

1. Sign in to the Cloudflare account that runs the website.
2. Open **Compute**, then **Email Service**, then **Email Routing**. (Older help pages call this "Email" under
   the domain; Cloudflare moved it in 2026.) Choose **Onboard domain** and pick `louisianachess.org`.
3. Cloudflare shows the records it will add (mail records and a sender record) and may ask to **remove the
   old mail record** and the old sender record. Agree to both. They point at an old host and do nothing
   useful today. Do not touch any record whose name starts with `send.` or `resend.`: those carry the
   website's own outgoing mail.
4. Open **Destination addresses**, add the shared Gmail address, and click the link in the email Cloudflare
   sends to it. Do the same for any officer's private inbox (each officer clicks their own link).
5. Open **Routing rules**, choose **Create address**, type `info`, choose **Send to an email**, pick the
   Gmail address, and save. Repeat for any role addresses.
6. Test: from a phone, send a message to `info@louisianachess.org`. It should arrive in Gmail within a
   minute. Then sign up for a test membership notice or ask the developer to send a test from the site, to
   confirm the site's own emails still arrive.
7. In Gmail, make a filter for mail sent to `info@louisianachess.org` that adds a label "LCA info", so
   these stand out.

**Replying "as" `info@`.** Email Routing only receives. Replies go out from the Gmail address. Gmail's
"Send mail as" feature used to fix this, but Google says it stops for addresses Google does not host from
January 2027, and new setups may already be refused. So, for now:

- Reply from the shared Gmail, with a signature: *"Louisiana Chess Association · info@louisianachess.org ·
  louisianachess.org/support"*. People will reply to whichever address you write from; that is fine.
- If the association later wants to send from `info@` properly, the clean options cost money (Google
  Workspace, or Cloudflare Email Sending on the paid Workers plan, about $5 a month as of this writing,
  not confirmed). Revisit when there is a budget line. Google offers a nonprofit program, but whether the
  association qualifies without a 501(c)(3) letter could not be confirmed.

**The DMARC record** (a public note that tells other mail services how to treat fake mail from your
domain) is already in place and set to "report only", with reports going to Cloudflare's free DMARC
Management. Leave it as it is this month.

### 4.4 Youth safeguarding: what US Chess requires (question 7)

Everything below was read on US Chess's own pages on December 15, 2026 (links in Appendix C).

**The policy.** US Chess's **Safe Play Policy**, in effect since January 1, 2024, covers "all US Chess
rated tournaments and sanctioned activities and events", including events "run by a US Chess Affiliate like
chess camps, chess club meetings". It covers players, tournament directors, coaches, event staff and
volunteers, contractors (including photographers), spectators and officials.

**What it requires of the association.**

- "US Chess requires its Affiliates and State Chapters to comply with this Policy for any US Chess rated
  tournament, sanctioned activity, and chess-related event they organize." It also "encourages" them to
  adopt it for their own events.
- **Training:** every US Chess certified tournament director must complete the U.S. Center for SafeSport
  core training, with yearly refreshers. Since June 1, 2024, an event whose director lacks it cannot be
  rated. Certified coaches must take it too. Organizers, team parents and volunteers are "encouraged", not
  required. The person pays (about $18 for the core course).
- **Background checks:** required only for US Chess **national** event staff and volunteers, run by US
  Chess. There is **no background check requirement** for affiliates, state chapters or local directors.
- **Registered sex offenders** "cannot be present or participate in events where minors will be present".
- **When something happens at an event:** the chief tournament director or principal organizer protects the
  person harmed, separates the person accused, **calls local law enforcement**, then tells US Chess.
- **Reporting:** to US Chess, by email to `abuse@uschess.org` or by the Safe Play report form on US Chess's
  reporting page. (US Chess lists two different hotline numbers on two pages, so the site should link to
  the reporting page rather than print a number.)

**What US Chess does not provide.** There is no "Safe Play certified" badge or approved wording for an
organization. The current policy has no rule on photographing children, one-on-one contact or travel.
(Its older 2019 guidelines did; they have been replaced.) US Chess's national scholastic rules say photos
of players are taken "before the start of the round", which is a good example.

**What the site can honestly say** (proposed for the Scholastic page and a short footer link):

> **Safe play.** Every US Chess rated event, including any the Louisiana Chess Association runs, follows the
> [US Chess Safe Play Policy](https://new.uschess.org/us-chess-safe-play-hub). Every US Chess certified
> tournament director has completed SafeSport training, and you can check a director on US Chess's
> [public list](https://new.uschess.org/safesport-certified-tds).
>
> **If a child is in danger, call 911.** To report misconduct at a chess event, use
> [US Chess's reporting page](https://new.uschess.org/safe-play-reporting-0) or write to abuse@uschess.org.
> You can also tell us through the [Support page](/support), and we will pass it to US Chess.
>
> **Photos.** At events the association runs, photos are taken between rounds, never during play, and a
> child is never named beside a photo. Ask the director if you do not want your child photographed.

**Words to avoid:** "SafePlay certified organization", "background-checked staff", "SafeSport
affiliated". None is true or available.

**What the board should adopt** (a board directive, in the P2-1 vote):

1. The Safe Play Policy applies to every event and activity the association runs, rated or not.
2. Anyone the association puts in charge of children at its own events (for example the scholastic
   coordinator at a scholastic championship) completes the SafeSport core training.
3. The photo rule above.
4. Concerns reported to the association go to US Chess within one business day, and to law enforcement
   at once if a child may be in danger.

**Not verified:** whether Louisiana law makes every adult a mandatory reporter of child abuse. Ask a lawyer
or the state's child welfare office before the site says anything about Louisiana reporting duties. US
Chess links a state-by-state guide from its resources page.

### 4.5 Response promise (question 9)

**"We reply within 3 business days."** It is honest for elected part-time volunteers, and it is the
promise schools and sponsors look for. To keep it: the owner or one named board member looks at the
Support inbox on Mondays and Thursdays, and a reply that needs another officer gets "We have passed this to
the treasurer; you will hear by [date]" within the 3 days. Track C already has the place for the line on
Contact; add it on Support and under the club contact form.

### 4.6 Are donations tax-deductible? (question 5)

**Yes, ask the treasurer, with this one question:**

> "Does the association have a letter from the IRS (a 'determination letter') recognizing it as exempt under
> section 501(c)(3)? If so, can you send me a copy; if not, can you tell me our EIN and whether our total
> yearly income has stayed at or under $5,000?"

**Why that question, in plain words.**

- A donation is deductible only if it goes to a "qualified organization", usually one exempt under
  section 501(c)(3) (IRS Publication 526).
- Most organizations prove this with an IRS letter, and they then appear in the IRS's public search
  (Tax Exempt Organization Search). Applying costs $275 (Form 1023-EZ, for groups with under $50,000 a year
  in income) or $600 (Form 1023).
- **The treasurer may be thinking of a real rule:** a group whose income is "normally" $5,000 a year or less
  does not have to apply, and is exempt automatically **if it meets the 501(c)(3) requirements**
  (IRS Publication 557). But three catches apply:
  1. Those requirements include founding papers ("articles of organization") that limit the purposes to
     charitable or educational ones and say where the money goes if the group closes. **Bylaws alone do not
     count**, says the IRS, and the current bylaws have no dissolution clause.
  2. Such a group cannot get an IRS letter and does not appear in the IRS search, so a donor or sponsor
     cannot check it.
  3. "Normally $5,000" is an average over three years (no more than $15,000 over the last two years plus
     the current one). Card payments for memberships, entries and donations through the site all count as
     income, so the association may already be over it.
- If the association does have an IRS letter, it must also file the free yearly **Form 990-N** postcard.
  Three missed years in a row cancel the exemption automatically.

**What the site says until there is a document:** nothing about taxes. The Donate dialog already says
nothing about taxes; keep it that way. The receipt says "Thank you for your gift to the Louisiana Chess
Association" and the amount.

**If a letter turns up:** add one line beside Donate, "The Louisiana Chess Association is a 501(c)(3)
organization; gifts are tax-deductible as the law allows", and make receipts for gifts of $250 or more
include the association's name, the amount, and "No goods or services were provided in exchange"
(IRS Publication 1771).

### 4.7 Refunds, cancellations and similar policies, from the governance records (question 6)

The bylaws, the amendments and the minutes on the site were read in full. **They contain no refund
policy.** What they do say, and what follows from it:

| What the records say | Where | What it means for a policy |
|---|---|---|
| Dues can be changed only by a vote of the members, never by the board alone | Bylaws, Art. II.5 | A refund policy is not a dues change, so the board can adopt it as a directive |
| The dues year runs **September 1 to August 31**; Adult $15, Scholastic $5, Family $25, Senior (over 65) $10; a **$5 single-event membership** for LCA-sanctioned events other than the State Championship | 2023 minutes | The site's prices match. **The site gives a full year from the day of payment, which differs from the dues year**, and does not offer the single-event membership (decision D8, backlog B-4, B-5) |
| Membership is required for LCA sanctioned or sponsored events, except for non-residents; organizers may waive it for scholastic-only events | Bylaws, Art. II.4; 2012 amendments | Explain on Membership who needs it |
| Membership can be revoked by a unanimous board vote | Bylaws, Art. II.7 | Terms page: "the board may end a membership by unanimous vote" |
| The State Championship is held on Labor Day weekend, with Thanksgiving weekend as the back-up "in case of tropical weather"; the board may suspend it after a natural disaster | 2012 amendments; Bylaws, Art. I.4 | A cancellation and postponement rule for LCA-run events |
| In 2011, when dues rose, the members kept the right to vote them back and "refund any excess dues paid" | 2011 minutes | The only refund ever recorded; a one-off |
| "Unsportsmanlike conduct may result in removal from the tournament without refund" | The site's own Rules text on the Bylaws page | Already published. **Its origin is not in any governance document**; the board should adopt it with the rest |
| Each event's page and its director set the event's own rules and deadlines | Track A's draft Terms | Entry refunds for partner events are the organizer's, not the association's |

**Proposed wording** (for the board pack; parts marked *proposal* fill gaps and need the treasurer's view):

> **Membership dues.** Membership runs from September 1 to August 31, as the members decided in 2023. Dues are
> not refunded once a membership starts, except when you were charged twice or by mistake; then we refund
> the full amount. *(proposal)*
>
> **Tournament entries.** Each tournament's page gives its own withdrawal and refund rules, set by its
> organizer. For tournaments the Louisiana Chess Association runs: if you withdraw before registration
> closes, we refund your entry fee *(proposal: less the card processing fee, which the card company does not
> return)*; after registration closes, there is no refund. A player removed for unsportsmanlike conduct is not
> refunded.
>
> **If we cancel or move an event.** If the association cancels a tournament it runs, everyone gets a full
> refund. If bad weather moves it to the back-up date (for the State Championship, Thanksgiving weekend), you
> may keep your entry for the new date or ask for a full refund within 14 days. *(proposal for the 14 days)*
>
> **Donations.** Gifts are not refunded, except when made by mistake and reported within 30 days.
> *(proposal)*
>
> **How to ask.** Use the Support page. Refunds go back to the card that paid, within 10 business days of
> approval. *(proposal)* Refunds are approved by the treasurer or the president. *(proposal; see
> `docs/refunds.md` for the open question of who may refund)*

**Gaps the board must fill:** whether to keep the card fee; the 14-day and 30-day windows; who approves a
refund; whether to follow the September to August dues year on the site (D8).

### 4.8 Who approves legal text (question 8)

**How small associations usually do it:** the board adopts the policies by a recorded vote; an officer
(usually the president) keeps them up to date between votes for small wording changes; a lawyer reads them
once if one is available for free (a member who is a lawyer, or a volunteer lawyer program). Nothing in the
association's case calls for a paid lawyer this month.

**What the association's own bylaws say** (Article IV): there are three kinds of rules. **By-laws** change
only by the long amendment process. **Rules** are passed by the members at the annual meeting. **Directives**
are passed by a majority of the board, and rank below the other two. Site policies (privacy, terms,
accessibility, refunds, safe play, photos, sponsorship) fit as **board directives**. One exception: anything
that changes **dues** (amounts, or the dues year) needs the members (Article II.5), and a directive cannot
overrule a rule the members passed (Article IV.2).

**The recommendation:**

1. **The board adopts** the policy pack (P0-7) by majority vote at a short video call before
   December 31, recorded for the minutes. The bylaws do not mention voting by email; if the board wants
   to vote by email, it should agree on that first and record it.
2. **The same vote delegates** small wording changes to the president and the owner together, with every
   change dated on the page and reported at the next board meeting.
3. **Sponsor wording and sponsor listings** are approved by the president (no vote needed for each
   sponsor), inside the sponsor rules the board adopts (4.13).
4. **Keep the policies short.** Say what the site actually does. Leave out anything nobody will enforce
   (for example, no age limits the site does not check, no promises about data the site does not keep).

### 4.9 Logos (question 10)

The rule the owner set, applied place by place (picture options in 5.1):

| Place | Which mark | Size and treatment |
|---|---|---|
| Site header, every page | Small mark (the rook in the Louisiana outline) beside the name | As today |
| Browser tab icon | Small mark | As today |
| Page headers of everyday pages (Tournaments, Clubs, News, Scholastic, Membership, Support, Contact, Search, Scanner, Log in, Register) | Small mark, in gold, no tile | 84 px on a computer, 52 on a phone |
| Page headers of official pages (About, Board, Bylaws and rules, Minutes, Annual meeting, State champions, History, Sponsors, Privacy, Terms, Accessibility) | **Official logo** on its white tile | As today (124 px, 68 on a phone) |
| Footer band, every page | **Official logo** | 96 px (larger than today's 56) |
| Page not found | Small mark | It is not an official page |
| Documents (PDF bylaws, minutes, certificates, sponsor letters, receipts) | **Official logo**, full color, top left | Never recolored or stretched |
| Email newsletter | Small mark in the navy header band (works when pictures are blocked); official logo at the foot | As today |
| Social share picture (the preview when a link is posted) | **Official logo** large on navy, with the name | A new 1200 by 630 picture |
| Sponsor materials and the Sponsors page | **Official logo** | Beside, never smaller than, the sponsor's logo |
| Club pages | The club's own crest; the small mark in the site header only | As today |

**Never:** recolor the official logo, put it on a busy photo, or use it smaller than 48 px (its words become
unreadable; use the small mark there instead).

### 4.10 History (question 14)

A draft for a short History page under About. **Every sentence below is backed by a document on the site
(Appendix B); gaps are marked.** No person is named; the page can add names from the champions list, which
is already public.

> **Our history**
>
> The association keeps a list of Louisiana state chess champions that begins in **1915**. The list records
> champions for 1915, 1916, 1917, 1923, 1930, 1935 and 1937, and for **every year from 1946 to today**. The
> years 1918 to 1922, 1924 to 1929, 1931 to 1934, 1936 and 1938 to 1945 are missing. If you have a record of
> a state championship in one of those years, please tell us.
>
> Who organized those early championships, and when the association itself was formed, is not recorded in
> the documents we hold. *[Gap: no founding record.]*
>
> The association's current bylaws were adopted in **2016**. They set its purpose, "to promote chess within
> Louisiana", as US Chess's state affiliate, say that it "shall not be operated for profit", and create a
> board of four officers and five regional representatives elected each year by the members at the annual
> meeting, held during the State Championship. *[Gap: whether earlier bylaws existed.]*
>
> The minutes and treasurer's reports we publish begin in **2010** (minutes for 2019 to 2022 are not held).
> They record the State Championship's long tradition on Labor Day weekend, dues set by the members, grants
> for Louisiana's representatives at national scholastic events, help for clubs that lost equipment in
> hurricanes (2017), and the association's first girls' championship (2017).
>
> Scholastic section champions are listed from **2009 to 2021**. *[Gap: 2022 onward not yet added.]*

**Wording change that follows:** "Since 1915" on page headers is fine as a reference to the champions list,
but "1915 founded" on the home page trust line is not supported. Use "1915 first state champion" (or
"State champions since 1915"). Decision D4.

**To fill the gaps cheaply:** a one-line request in the newsletter and on the History page ("Do you have
old programs, crosstables or photos?"), and a note to the state library's Louisiana collection. No research
budget is needed.

### 4.11 Turnstile, the free spam check (question 21)

**Why now:** three public forms show "The spam check didn't load" today. The site's code is ready; only the
keys are missing.

**Steps for the owner** (15 minutes, in the Cloudflare account that runs the website):

1. In the left menu, open **Turnstile** (it may sit under "Application security"). Choose **Add widget**.
2. **Widget name:** `LCA website forms`.
3. **Region:** choose **Rest of the World** (this cannot be changed later).
4. **Hostnames:** add `louisianachess.org`, `www.louisianachess.org` and `lca-website.pages.dev` (so
   previews work too).
5. **Widget mode:** **Managed** (Cloudflare's recommendation; most people see nothing or a single tick box).
   Leave "pre-clearance" off. Choose **Create**.
6. Cloudflare shows two values:
   - **Site Key**: public by design; it is sent to every visitor's browser. **Send it to the developer**
     (it is safe to share). It goes into the site's settings file as `VITE_TURNSTILE_SITE_KEY`, next to the
     other public keys there, because this project's public settings are kept in that file and the
     dashboard's matching fields may be locked for that reason.
   - **Secret Key**: private. **Never paste it into chat, email, GitHub or a document.** It goes only into
     Cloudflare, in the next step.
7. Open **Workers & Pages**, pick the project **lca-website**, then **Settings**, then **Variables and
   Secrets**, then **Add**. Name: `TURNSTILE_SECRET_KEY`. Value: paste the Secret Key. Choose **Encrypt**
   (it becomes a secret). Save it for **Production**. Repeat for **Preview** if previews should work.
8. The developer merges the site key change; the next deployment picks up both. (A secret alone takes
   effect at the next deployment too.)
9. **Test:** open louisianachess.org/clubs/suggest. A small check box should appear in place of the warning.
   Send a test suggestion and confirm it arrives in Admin.

**If the secret is ever exposed:** in Turnstile, open the widget and choose **Rotate secret key**, then repeat
step 7 with the new one.

**Privacy page note:** Managed mode needs no extra wording; the privacy draft already says the forms use a
spam check. Do not choose "Invisible" mode: it requires an extra notice in the privacy policy.

### 4.12 Free analytics, error reporting and uptime (question 22)

| Need | Recommendation | Why | Cost | Owner steps |
|---|---|---|---|---|
| **Visitor counts** | **Cloudflare Web Analytics** | Already in the same account; no cookies, no tracking of people, so no cookie banner; counts pages, referrers, countries and page speed; follows page changes in this kind of site | Free | Workers & Pages, lca-website, **Metrics**, **Enable** under Web Analytics. Counts start after the next deployment. |
| **Uptime alarm** | **UptimeRobot** free plan | 50 checks every 5 minutes, alerts by email; its free plan now allows any use | Free | Make an account with the shared Gmail; add two checks: `https://www.louisianachess.org/` and `https://www.louisianachess.org/api/health` (it answers `"status":"ok"`, so use a keyword check for `ok`); add a second alert email (a board member). |
| **Error reporting** | **Sentry** free Developer plan, set to collect no personal details | Tells the developer when a page breaks for a visitor or the server fails; 5,000 errors a month is far more than the site needs; one user | Free | Make the account with the shared Gmail and invite the developer; the developer adds it to the site behind a switch and mentions it in the privacy page. |

Alternatives considered: GoatCounter (free, cookieless, but another account), Umami's free plan (one site,
100,000 events a month), Plausible (no free plan). Cloudflare's own health checks are not on the free plan.
The host's live logs exist but are not stored, so they do not replace error reporting.

**Privacy page lines to add when these go on:** "We count visits with Cloudflare Web Analytics, which uses
no cookies and does not identify you. When a page fails, an error report (the page address and the error,
not your name or what you typed) is sent to our error service so we can fix it."

### 4.13 Sponsors: options and the fast first step (question 19)

**Step 1, today, no code (picture 19-0):**

1. Ask the sponsor, in writing, for: its exact name as it wants it shown, a logo file (PNG or SVG, at
   least 600 px wide, on a transparent or white background), the web address to link, one plain sentence
   about what it does, and its OK to be thanked publicly.
2. In Admin, open the site **announcements** and add a banner: *"Welcome to [Sponsor name], the first official
   sponsor of the Louisiana Chess Association. Read the announcement →"*, linking to a news post, with an
   end date four weeks out.
3. Post the same thanks on Facebook and Instagram, tagging the sponsor; the News page shows it.

**Step 2, within days (developer, behind a new switch `sponsors`):** a Sponsors area in Admin, Site settings
with name, logo, link, one sentence, level, start date and end date. The owner adds or ends a sponsor there
without help. It feeds four places, which the board can turn on one by one:

| Option | Picture | What it is | Recommended |
|---|---|---|---|
| **19A Home strip** | `19A-home-thank-you-strip-1280.png`, `-390.png` | A slim "With thanks to our sponsor" line under the home page's top section: logo, name, and a link to the Sponsors page | **Yes**, for the top level |
| **19B Sponsors page** | `19B-sponsors-page-1280.png` | `/sponsors`, under About: a card per sponsor, what sponsorship pays for, the levels, how to ask, and the disclosure line | **Yes** |
| **19C Event sponsor** | `19C-event-level-sponsor-1280.png` | "Prizes supported by [Sponsor]" on one event's row and page | Later, when LCA runs events |
| **19D Footer line** | `19D-footer-line-1280.png` | "With thanks to our sponsor" in the footer band on every page | Yes, while there are three or fewer sponsors |
| **19E Newsletter** | `19E-newsletter-thank-you-1280.png` | A thank-you block in the monthly letter | Yes, once a quarter |

**Levels** (names and amounts are the board's; these describe what each level gets, nothing more):
Supporter: name and link on the Sponsors page. Partner: logo on the Sponsors page and in the newsletter.
Presenting sponsor: logo on the home page strip, the footer, and one LCA event. One sponsor per level at
first; logos shown the same size within a level.

**Disclosure line** (on the Sponsors page, and in any sponsor agreement):

> Sponsors support the association's programs. Listing a sponsor is a thank-you, not an endorsement of its
> products or services, and sponsors have no say in tournament rulings, pairings, titles or selections.

**What not to promise or say:**

- No sales language beside a sponsor: no "best", "great prices", discounts, "visit them for…", or "we
  recommend". The IRS calls that advertising, not acknowledgment; the plain name, logo, a neutral sentence
  and a link are fine (Treasury regulation 1.513-4). This matters most if the association ever holds tax
  exemption, and it is good practice either way.
- No numbers you cannot back up ("seen by 10,000 players"). Once Web Analytics runs, quote real figures.
- No exclusivity, naming rights to titles ("the [Sponsor] State Champion"), or say in events, unless the
  board approves it in writing.
- No tax claim to the sponsor (section 4.6).
- No sponsor beside children's photos or names without the parents' agreement.

**How a sponsor ends:** the end date takes it off the strip and footer automatically; the Sponsors page
can keep a "Past sponsors" list with the years.

### 4.14 Annual meeting (question 15)

The page cannot carry a fixed date. Proposed text, which reads right whether or not a date has been set
in Admin, Site settings (track A's next-meeting fields):

> **The annual membership meeting** is held during the State Championship. Members elect the officers and
> the regional representatives for the coming year, hear the treasurer's report, and vote on rules and dues.
>
> *(When a date is set:)* **Next meeting:** [weekday, date] at [time], at [place], during the State
> Championship. **Join online:** [link] *(shown from one week before)*.
>
> *(When no date is set:)* The date, place and online link are posted here once the State Championship is
> scheduled, usually a few months ahead. Members get an email when it is.
>
> **Who can vote:** every member in good standing. Regional representatives are elected by the members who
> live in that region.
>
> **Last year's minutes** → *(link to the newest minutes)*

**One question for the board (D12):** the bylaws say elections happen "at an LCA membership meeting" and do
not say whether members joining online may vote. Recent minutes show people taking part by video. The
board should decide, and the page should say, whether online members vote.

### 4.15 Board portraits and bios (question 16)

Already self-serve (switches `boardPhotosSelf` and `boardBios` are on). The president sends one message:
"Please add a head-and-shoulders photo with a plain background, and two or three sentences about yourself,
on your Board page, by [date]." Until then, everyone without a photo gets the same crest tile, so the page
looks deliberate rather than unfinished. The page should also show the term ("Elected September 2025 for
one year") and "Next election: at the annual meeting", which the bylaws fix.

### 4.16 News (question 17)

The owner has no time to write posts, so the News page should be honest about where its posts come from:

- Rename the feed block **"From our Facebook and Instagram"** and keep only posts with a picture or real text
  (link-only and title-only posts hidden; track D's feed cleanup).
- Put the association's own items first: the sponsor thanks, the annual meeting notice (made from the meeting
  settings), and State Championship results (from the champions data). Each of these can be produced from
  data the site already has, without anyone writing (backlog B-15).
- Turn on the Instagram feed (`instagram` switch) once the account owner connects it.

### 4.17 LCA-run tournaments (question 18)

No promises on the site. Specifically: hide the "LCA hosted" legend when there are none (track D), take
"LCA tournament entry" out of the membership benefits (track C), and do not switch on `manualEvents` or
`publishRounds` publicly. Before February, run one private test event end to end (create, register with
test cards, pair a round, withdraw and refund) with the switches on only for admins.

### 4.18 Other answers

- **Champion portraits (question 20):** the home page ones are done (merged December 15). The Champions page
  ones wait (backlog B-12).
- **Official social accounts (question 23):** link both Facebook and Instagram in the footer and on Contact,
  and list both in the page's hidden "organization" description for search engines.
- **Audience priority (question 24):** players, sponsors, parents, school administrators, board. The home page
  keeps players first (search and "Where do you want to start?"), the sponsor strip sits right under the top
  section, Scholastic carries the safe play statement for parents and schools, and About carries the
  history, status and policies for administrators and the board.
- **Dates to avoid (question 26):** none, so the plan uses the whole month, with the holidays left free.

---

## 5. Design options, with pictures

All pictures are the live pages, with the proposed change drawn in, at 1280 pixels wide (and 390 where the
phone layout changes). Each carries a small gold "Mock" tag. The full list, with what each option costs,
is in [`options/options.md`](options/options.md).

### 5.1 The logo rule (question 10)

| Option | Picture | In short |
|---|---|---|
| **A. Two marks, one rule** (recommended) | [`10A-two-marks-one-rule-1280.png`](options/10A-two-marks-one-rule-1280.png), [`-390`](options/10A-two-marks-one-rule-390.png) | Small gold mark on everyday pages; official logo on official pages and a larger one in the footer. Exactly the owner's rule. |
| B. Official logo on every page header | [`10B-official-logo-on-every-header-1280.png`](options/10B-official-logo-on-every-header-1280.png) | Today's look. The reviewers' biggest complaint: the official logo repeated large on 20 pages. |
| C. Official logo in the footer only | [`10C-official-logo-in-footer-only-1280.png`](options/10C-official-logo-in-footer-only-1280.png) | Cleanest headers, but official pages lose their seal. |

### 5.2 Serif titles and cream ground (question 11)

| Option | Picture | In short |
|---|---|---|
| **A. Serif titles, white ground** (recommended) | [`11A-serif-titles-white-ground-1280.png`](options/11A-serif-titles-white-ground-1280.png) | The home page's serif headings on every page title and section heading. One system, more "established", nothing else changes. |
| B. Serif titles, cream ground | [`11B-serif-titles-cream-ground-1280.png`](options/11B-serif-titles-cream-ground-1280.png) | Warmer and more "heritage"; cream must be retuned for dark mode and form fields. |
| C. Plain sans everywhere | [`11C-sans-everywhere-1280.png`](options/11C-sans-everywhere-1280.png) | Takes the serif off the home page instead. Consistent, but plainer. |

### 5.3 Brand tone and style (question 12)

| Option | Picture | In short |
|---|---|---|
| **A. Official and welcoming** (recommended) | [`12A-official-and-welcoming-1280.png`](options/12A-official-and-welcoming-1280.png) | Today's layout, serif titles, and words that say who the association is ("The US Chess state affiliate for Louisiana") while still inviting players in. |
| B. Community and energetic | [`12B-community-and-energetic-1280.png`](options/12B-community-and-energetic-1280.png) | Brighter photo, heavier type, rounder buttons, friendlier lines. Good for players, weaker for sponsors and schools. |
| C. Heritage and formal | [`12C-heritage-and-formal-1280.png`](options/12C-heritage-and-formal-1280.png) | No photo, the full name as the headline, cream band. Reads like an institution; least inviting to a new player. |

### 5.4 Photography without a budget (question 13)

| Option | Picture | In short |
|---|---|---|
| **A. Lighter overlay, same photo** (now) | [`13A-lighter-overlay-1280.png`](options/13A-lighter-overlay-1280.png), [`-390`](options/13A-lighter-overlay-390.png) | The existing hall photo, no longer dimmed; on phones a clear photo band above the words. A day's work, no cost. **Confirm first that the families in that photo agreed.** |
| **B. Parish line-work** (club covers now, home if no photo) | [`13B-parish-line-work-1280.png`](options/13B-parish-line-work-1280.png) | Louisiana's 64 parishes drawn in gold from public map data. Every club cover becomes its own map with its meeting place marked. No consent questions. |
| **C. Community photos, with consent** (as photos arrive) | [`13C-community-photos-with-consent-1280.png`](options/13C-community-photos-with-consent-1280.png) | Photos people already post on Facebook and Instagram, used only with the poster's and the family's OK, credited, and no child named. |

**Recommended:** all three, in that order (A this month, B next, C as consent forms come back). The consent
step: before using a photo from a post, message the poster: "May the Louisiana Chess Association use this
photo on its website, credited to you? Everyone in it, or their parents, agrees?" Keep the yes in a shared
folder with the photo. No reply means no.

### 5.5 Sponsors (question 19)

See section 4.13 and pictures `19-0` to `19E`.

---

## 6. Risks, and what must not change

### 6.1 Risks this month

| Risk | Likelihood | Effect | What to do |
|---|---|---|---|
| Holiday timing: the board cannot meet before December 31 | Medium | Legal pages stay off into January | Prepare the pack this week; everything else does not wait for the vote |
| Four tracks merging in a week collide | Medium | A broken build or a wrong page for a day | One merge a day, in order; check live pages after each; roll back by the runbook |
| Mail records changed wrongly | Low | Site emails stop | Do not touch `send.` or `resend.` records; test site email the same day |
| A claim the association cannot prove (tax, founding, "official") goes live | Medium | Loss of trust; complaints | The words lists in 4.2, 4.4 and 4.6; review before any switch goes on |
| Sponsor expects more than the site gives | Medium | A disappointed first sponsor | Put what each level gets in writing before payment; the president approves |
| The existing hero photo shows children without recorded consent | Unknown | A parent complaint | Confirm consent this month or switch the home page to the line-work version |
| One person holds every password | High | The site stops if that person is unavailable | Second admin on each account (backlog B-3, test 9) |
| The free plans change their terms | Low | A service stops being free | Every choice here has a free alternative listed |

### 6.2 What must not change

- **The association's rules on the site match its governance documents.** Dues amounts, who can vote, and
  officer titles come from the bylaws and the members' rules; the site never invents them.
- **The official logo is never redrawn, recolored or replaced.** The small mark is the everyday logo; the
  official logo stays as it is.
- **"US Chess", never "USCF", in anything a visitor reads** (house style). Code names may keep the old letters.
- **The house style:** sentence case, dates with the weekday, spelled-out time controls, plain words.
- **No private person is named on a page** without agreeing to it; no child is named beside a photo.
- **The board's private email addresses stay private.** Support and the club contact relay remain the way in.
- **Every new feature ships behind a switch that starts off**, as the code does today.
- **Prices, amounts and currency stay fixed on the server**, and a payment is never recorded twice.
- **Test and live Stripe accounts stay separate.**
- **The dark look and the phone layout stay as good as they are**; every change is checked at 390 and 1280,
  light and dark.
- **The existing tests stay meaningful.** When a sentence changes, its test changes in the same commit.

---

## 7. Approvals needed

**From the owner** (answer before Friday, December 18, where possible):

| # | Question | Answer as |
|---|---|---|
| D1 | Approve the wording in PR 419 (Membership, Contact, Support, Board) as it stands? | Yes / No (with changes) |
| D2 | Status line: "A not-for-profit association of Louisiana chess players, governed by its members and an elected board"? | Yes / No |
| D3 | Response promise "We reply within 3 business days" on Contact, Support and the club contact form? | Yes / No |
| D4 | Replace "1915 founded" with "1915 first state champion", and reword About's three over-claims (Appendix B)? | Yes / No |
| D5 | Thank the sponsor today with a banner and a post (4.13, step 1), once the sponsor agrees? | Yes / No |
| D6 | Set up Cloudflare Email Routing with `info@` forwarding to the shared Gmail? Add role addresses: A) none, B) president, treasurer, scholastic, C) others (list) | Yes / No; A / B / C |
| D7 | Turn on Cloudflare Web Analytics, UptimeRobot and Sentry (free)? | Yes / No for each |
| D8 | Membership year on the site: A) follow the members' rule, September 1 to August 31 (developer changes the site), B) keep a year from payment and ask the members to change the rule at the next meeting, C) leave it for now | A / B / C |
| D9 | Tournaments page clutter: which options from the Tournaments options document? (Recommended there: 1, 3, and the calendar feed in A on computers and B on phones) | List the numbers |
| D10 | Sponsor places: A) home strip, Sponsors page and footer line now (recommended), B) Sponsors page only, C) banner and post only for now | A / B / C |
| D11 | Logo rule: A) two marks, one rule (recommended), B) as today, C) official logo in the footer only | A / B / C |
| D13 | Publish the History page draft (4.10) with its gaps marked? | Yes / No |
| D14 | Titles and ground: A) serif titles, white (recommended), B) serif titles, cream, C) sans everywhere | A / B / C |
| D15 | Tone: A) official and welcoming (recommended), B) community and energetic, C) heritage and formal | A / B / C |
| D16 | Photos: lighter overlay now, line-work club covers next, community photos with consent as they come? And can you confirm consent for the current home page photo? | Yes / No; Yes / No / Don't know |
| D17 | News: rename the feed "From our Facebook and Instagram" and hide link-only posts? | Yes / No |

**From the board** (one short vote, before December 31 if possible):

| # | Question | Answer as |
|---|---|---|
| D12 | May members who join the annual meeting online vote? | Yes / No |
| D18 | Adopt the Privacy, Terms and Accessibility pages as board directives? | Yes / No |
| D19 | Adopt the refund and cancellation policy (4.7), including: keep the card fee on entry refunds? 14 days to choose after a weather postponement? 30 days for a mistaken gift? Who approves a refund: A) treasurer, B) treasurer or president, C) any officer | Yes / No; Yes / No; Yes / No; Yes / No; A / B / C |
| D20 | Adopt the US Chess Safe Play Policy for all association events, SafeSport training for anyone the association puts in charge of children, and the photo rule (4.4)? | Yes / No |
| D21 | Adopt the "removal for unsportsmanlike conduct without refund" rule already on the site? | Yes / No |
| D22 | Adopt the sponsor rules (levels, the disclosure line, what not to promise) and let the president approve each sponsor within them? | Yes / No |
| D23 | Delegate small wording changes to the president and the owner, dated on the page and reported at the next meeting? | Yes / No |
| D24 | Name a second person with access to every account that runs the site? | Yes / No (and who) |
| D25 | Name the sponsor levels and amounts (Supporter, Partner, Presenting sponsor) | Names and amounts |

**From the treasurer:**

| # | Question | Answer as |
|---|---|---|
| D26 | The tax status question in 4.6 (an IRS letter, or the EIN and yearly income) | A copy of the letter, or the facts |
| D27 | May the latest treasurer's report be linked from About? | Yes / No |

---

## Appendix A. Every review finding, and where it goes

**Key to the plan column:** A, B, C, D are the tracks already under way (3.2). P0-x, P1-x, P2-x are this
month's items. B-x are backlog items. "Done" means already merged on `main`.

### A.1 The scored review, section 5 (all fixes, ranked)

| Fix | Finding | Plan | Note |
|---|---|---|---|
| 1 | Replace the clip-art seal with the navy and gold mark | P1-5 (logo rule) | The owner's rule keeps the official logo in official places; the small mark replaces it elsewhere |
| 2 | Domain email in place of webmail | P1-1, P1-2 | Contact policy 4.3 |
| 3 | Footer legal row | A, P0-4 | Address deferred: B-13 |
| 4 | Fill the Annual Meeting page | A (date fields), P2-3 | No fixed date (4.14) |
| 5 | Event data cleanup (untitled, empty legend, venue city) | D | |
| 6 | News: LCA first, hide link-only posts, relabel | D, P2-7, B-15 | |
| 7 | Membership: badge, tier order, buttons, payment, refund, dues use | C, P2-2 (refund note) | |
| 8 | Contact: response time, address, link to Board | C, P1-6 | Address deferred: B-13 |
| 9 | Support: common answers | C | |
| 10 | Board: role labels, dash, one name; portraits | C, B (naming), P1-7 | |
| 11 | One page-header pattern (club pages, Suggest a club) | C (Suggest a club), B-8 (club pages) | |
| 12 | One heading typeface | P2-5 (D14) | |
| 13 | Clubs index: width, sticky map, schedule line, placeholder | B-7 | Not a trust issue |
| 14 | One primary button color and link style | B (house style: navy), P2-5 | |
| 15 | Safeguarding statement | P2-2 (D20) | 4.4 |
| 16 | About: history, photo, legal name, affiliate link | P2-4, P0-5 | Archival photo when one is found |
| 17 | Champions placement, reigning card, name format | B (name format, breadcrumb), B-9 | |
| 18 | On-site page for every listed event | B-1 | Large; after LCA runs events |
| 19 | Bylaws TOC and anchors and PDF; minutes summaries, PDFs, gap notice | Done in part (governance tidy: contents rail, current bylaws first, gap notice); B-10 (PDFs) | |
| 20 | Dark map style | D (dark mode glitches), B-7 | |
| 21 | Phone fixes (placeholder, filters, list box, clubs sheet) | New Tournaments page (P2-6), B-16 | |
| 22 | Scanner nav highlight | B | |
| 23 | Breadcrumbs on Log in and Register; register tab title | B | |

### A.2 The scored review, page by page (items not already in A.1)

| Page | Finding | Plan |
|---|---|---|
| Home | Wordmark wraps to two lines on phones | P2-5 (checked with the title style) |
| Home | Hero photo dim; more photos wanted | P2-5 (13A), B-11 |
| Home | "Next up" card empty lower third; leads with a partner event | P2-6 (follows the Tournaments data); LCA's own event leads once one exists (4.17) |
| Home | Trust strip claims not linked | P0-5 (1915 wording), P2-4 (affiliation explained on About, linked from the strip) |
| Home | Start cards' arrow style | P2-5 |
| Home | "Details" leaves the site with no outside-link marker | D (outside-link marker), B-1 |
| Home | "Find a club" bar repeats the hero search | P2-5 (decided with the tone option) |
| Home | Honor roll narrow; mixed photo treatments | Done (sharper portraits); B-12 |
| Tournaments | Seal in header; unrelated champions link in summary | P1-5; P2-6 |
| Tournaments | Calendar takes a full phone screen | P2-6, B-16 |
| Tournaments | Selected panel: venue loses city; email behind a globe icon | D, P2-6 |
| Event page | Not-found state differs from the 404 page | P2-6 (new event page uses the standard header), A (real 404) |
| Clubs | Search placeholder; Filters floats; hint loose; sheet overlap; legend shown with map hidden | B-7 |
| Club page | Banner colors differ between clubs | B-11 (line-work covers in navy and gold) |
| Club page | Schedule repeated three times; heading bars | C (schedule once), B-8 |
| Club page | Nearby clubs as plain links | B-8 |
| Champions | Two-thirds empty reigning card; three ways to pick a year; trophy placeholder | B-9 |
| Membership | "LCA tournament entry" promised with no LCA events | C, 4.17 |
| Board | Term dates and next election | 4.15 |
| Board | Parishes each region covers | B-9 (data is in bylaws Art. III.2; small addition) |
| Contact | Technical support line points back to the form | C |
| Scholastic | Event rows use a different button style | P2-6 |
| Run a tournament | Narrow off-center column; webmail address | C (page notes), P1-2; layout in P2-5 |
| Search | Uneven chip widths | P2-5 |
| Log in | Large seal on a small form | P1-5 (small mark on Log in) |
| Register | US Chess lookup toggle dense | B-16 |
| Page not found | Old seal is the largest thing | P1-5 (small mark) |

### A.3 The scored review, sitewide judgments and trust signals

| Finding | Plan |
|---|---|
| Logo and marks: three marks compete | P1-5 |
| Page headers: four patterns | B, C, P1-5, B-8 |
| Typography: two systems | P2-5 (D14) |
| Color: green seal, indigo club banner | P1-5, B-11 |
| Buttons and link styles | B, P2-5 |
| Layout width (Clubs full width) | B-7 |
| Footer lacks a legal row | A |
| Imagery | P2-5, B-11 |
| Phone weak spots | P2-6, B-7, B-16 |
| Missing trust 1: domain email | P1-1 |
| Missing trust 2: privacy and terms | A, P2-1, P2-2 |
| Missing trust 3: © line with legal name | A, P0-4 |
| Missing trust 4: mailing address | B-13 (none exists yet) |
| Missing trust 5: nonprofit status; tax line | P0-4 (4.2); tax line B-14 (4.6) |
| Missing trust 6: safeguarding | P2-2 (4.4) |
| Missing trust 7: affiliate proof | P2-4 (About explains the affiliation; the owner checks US Chess's affiliate lookup and links it if it shows the association) |
| Missing trust 8: annual meeting; treasurer's report | P2-3; B-18 |
| Missing trust 9: LCA-run events and LCA news | 4.17; B-15 |

### A.4 The checklist

| # | Finding | Plan |
|---|---|---|
| 1 | /privacy, /terms, /accessibility, /donate show Page not found; no footer links | A, P2-2 |
| 2 | Footer: no ©, address, status, who runs the site, dates; one webmail contact | A, P0-4, P1-2, B-13 |
| 3 | Unknown addresses return a normal status | A |
| 4 | Three meta descriptions for 38 pages | B |
| 5 | Tab titles differ | B |
| 6 | "USCF" on Contact and Board | B, C |
| 7 | Champions named three ways; breadcrumb | B |
| 8 | Annual meeting: no date, no link | A, P2-3 |
| 9 | News: console errors, odd Facebook text, every card labelled Facebook | D, P2-7 |
| 10 | Untitled tournament public | D |
| 11 | Date formats differ | B |
| 12 | Capitalization and names | B, C |
| 13 | Breadcrumbs follow no rule | B |
| 14 | Stray "Near me" fragment on Home | B |
| 15 | Two links with no accessible name | B |
| 16 | Dark mode: club map, club logo square, home search box | D |
| 17 | Off-switch routes show Page not found | Accepted: nothing links to them, and with A they return a real 404. Revisit when each switch goes on. |
| 18 | /donate dead end | A |
| 19 | "300+ members", "25+ clubs" unverified | P0-5: the owner confirms both from Admin before December 31; reworded if not current |
| 20 | Scholastic FAQ collapsed; Search a bare box | Accepted as expected behavior (the checklist says so) |

### A.5 Gaps this plan adds (not in either review)

| Gap | Plan |
|---|---|
| Three public club forms broken (spam check keys missing) | P0-1 |
| Mail to any address on the domain is not delivered | P1-1 |
| About says the association maintains official ratings and that its members may enter national events; both are US Chess's | P0-5 |
| "1915 founded" is not backed by a founding record | P0-5, 4.10 |
| Membership length differs from the members' September to August dues year; single-event membership missing | D8, B-4, B-5 |
| The conduct rule on the Bylaws page has no governance source | D21 |
| No visitor counts, no uptime alarm, no error reports | P1-3 |
| One person may hold every account | B-3, D24 |
| Database copies only inside the host | B-2 |
| Consent for the existing home photo not recorded | D16 |

---

## Appendix B. What the association's own records say

Read from the governance documents the live site publishes (bylaws, amendments 2010 to 2018, minutes 2010 to
2018 and 2023 to 2025, treasurer's reports) and the champions list, on December 15, 2026.

| Claim on the site | What the records show | Verdict |
|---|---|---|
| "US Chess state affiliate" | Bylaws Art. I.2 make it the aim; treasurer's reports list the yearly US Chess affiliate fee ($40), which matches US Chess's own fee | Supported. Link to US Chess's affiliate lookup if it lists the association. |
| "Since 1915", "1915 founded" | The champions list begins in 1915; no record of the association's founding | "Since 1915" fine as the champions record; **"founded" not supported** |
| Champions since 1915 | 88 state champions, 1915 to 2026; 24 years missing between 1918 and 1945; scholastic champions 2009 to 2021 | Supported, with gaps stated |
| "Bylaws established 2016" | The current bylaws are titled "(est. 2016)"; minutes go back to 2010, so the association existed before | Supported as the date of the current bylaws |
| "Maintain official ratings and membership records" | Ratings are US Chess's; the association keeps its own membership records | **Reword:** "Keep the association's membership records" |
| "All LCA-sanctioned tournaments count toward US Chess ratings" | Only events a director submits to US Chess for rating are rated | **Reword:** "Tournaments listed here say whether they are US Chess rated" |
| "LCA members in good standing are eligible for national US Chess events" | Entry to US Chess events requires US Chess membership, not the association's | **Reword or remove** |
| Dues $15, $5, $25, $10 | Set by the members in 2023 | Supported |
| "Not operated for profit" (proposed status line) | Bylaws Art. I.3 | Supported |
| Annual meeting during the State Championship | Bylaws Art. III.1 | Supported |
| "300+ members", "25+ clubs" | Not in the governance records; site data | Owner to confirm from Admin |

---

## Appendix C. Sources

**The association's own records:** the bylaws, amendments, minutes and treasurer's reports published on the
Bylaws and Minutes pages; the State Champions list; the two reviews and their pictures; the photography and
Tournaments options documents; `docs/style/house-style.md`; `docs/refunds.md`; `docs/runbook.md`;
`src/lib/features.ts`.

**US Chess** (read December 15, 2026):
- Safe Play Policy, effective January 1, 2024: https://new.uschess.org/sites/default/files/media/documents/final-us-chess-safe-play-policy-approved-12-28-23.pdf
- Safe Play hub: https://new.uschess.org/us-chess-safe-play-hub
- Safe Play reporting: https://new.uschess.org/safe-play-reporting-0
- Safe Play training questions (updated October 16, 2025): https://new.uschess.org/safe-play-training-faqs
- SafeSport certified tournament directors: https://new.uschess.org/safesport-certified-tds
- Tournament director training deadline, June 1, 2024: https://new.uschess.org/news/saturday-june-1-deadline-td-safesport-training
- US Chess bylaws (2025), Article VIII: https://new.uschess.org/sites/default/files/media/documents/2025-us-chess-bylaws.pdf
- State chapter requirements (DACI 1991-27): https://new.uschess.org/sites/default/files/media/documents/state-chapter-requirements-and-recommendations-daci-1991-27.pdf
- National scholastic regulations 2026-27: https://new.uschess.org/sites/default/files/media/documents/us-chess-scholastic-regulations-2026-2027-v1.0_8-9-2026.pdf
- Not found on US Chess's pages: an affiliate website badge or wording; a photo policy for affiliates.

**IRS:**
- Publication 526 (qualified organizations): https://www.irs.gov/publications/p526
- Publication 557 ($5,000 exception, organizational test): https://www.irs.gov/publications/p557
- Form 1023 and 1023-EZ fees: https://www.irs.gov/charities-non-profits/form-1023-and-1023-ez-amount-of-user-fee
- Form 990-N: https://www.irs.gov/charities-non-profits/annual-electronic-filing-requirement-for-small-exempt-organizations-form-990-n-e-postcard
- Automatic revocation: https://www.irs.gov/charities-non-profits/automatic-revocation-of-exemption
- Publication 1771 (acknowledgments): https://www.irs.gov/pub/irs-pdf/p1771.pdf
- Publication 598 (sponsorship payments): https://www.irs.gov/publications/p598
- Treasury regulation 1.513-4 (acknowledgment versus advertising): https://www.ecfr.gov/current/title-26/section-1.513-4
- Not run for this plan: a search of the IRS exempt organization list.

**Louisiana:**
- Unincorporated Association Act, R.S. 12:501 and following: https://www.legis.la.gov/Legis/Law.aspx?d=630425
- Charities using paid solicitors register with the Attorney General: https://ag.louisiana.gov/Charities ; R.S. 51:1901: https://www.legis.la.gov/Legis/Law.aspx?d=104159 (the association uses no paid solicitor, so no registration appears to be needed; not confirmed with the Attorney General's office)
- Secretary of State business search: https://www.sos.la.gov/business-services/search-business-filings
- Not verified: Louisiana mandatory reporting duties for adults; Louisiana sales tax on memberships.

**Cloudflare and services** (read December 15, 2026):
- Email Routing: https://developers.cloudflare.com/email-routing/get-started/enable-email-routing/ ; limits: https://developers.cloudflare.com/email-routing/limits/
- Email Service and pricing: https://developers.cloudflare.com/email-service/ ; https://developers.cloudflare.com/email-service/platform/pricing/
- DMARC Management: https://developers.cloudflare.com/dmarc-management/enable/
- Turnstile: https://developers.cloudflare.com/turnstile/get-started/ ; plans: https://developers.cloudflare.com/turnstile/plans/
- Pages variables and secrets: https://developers.cloudflare.com/pages/functions/bindings/ ; configuration file as source of truth: https://developers.cloudflare.com/pages/functions/wrangler-configuration/
- Web Analytics: https://developers.cloudflare.com/web-analytics/get-started/
- Gmail "Send mail as" changes: https://support.google.com/mail/answer/22370
- UptimeRobot free plan: https://uptimerobot.com/pricing/ ; https://help.uptimerobot.com/en/articles/11604710-who-is-uptimerobot-s-free-plan-for
- Sentry pricing: https://sentry.io/pricing/
- Not verified: the exact wording of the Pages production and preview toggles; the price of the paid Workers plan.
