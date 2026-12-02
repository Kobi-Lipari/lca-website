# WS16 part 3: club tournament announcements on the Newsletter page

Planned on Tuesday, December 1, 2026, from `main` at `a475a73`, for stage 2 of `ws16-sending-next.md` Part 2 as decided in decision 90. A plan read and a second design read were made; their findings are folded in below. The choices in section 5 wait for decision; nothing is built before them.

## 1. What it builds on

- One open letter per list already holds (`migrations/0061_newsletter_issues.sql`, the unique index on open letters by `list_id`). The engine helpers in `functions/utils/mail/issues.ts`, `schedule.ts`, `later.ts` and `lists.ts` (`createLetterCampaign`) take a list id. The worker calls the later phase for the newsletter only (`workers/daily-emails/src/index.ts` about 133 to 135).
- The list `lca-tournaments` ("LCA tournament email") exists (`migrations/0060_mail_lists.sql`; `TOURNAMENTS_LIST_ID`, `domain/mail/lists.ts` 13), with footer words (`domain/mail/footer.ts` 29 to 32). Who may send is one rule (`listMailerStanding`, `functions/utils/mail/listMailers.ts`), already the three senders of decision 36.
- Newsletter-only today: the sender (`LIST_SENDERS`, `domain/mail/addresses.ts` 45 to 47); the audience helpers (`lists.ts` about 122 to 294, `newsletterCounts`, `leaveSendingNewsletter`); the look (`renderNewsletter`; `lookOf` and `listFault` in `functions/utils/admin/campaigns.ts` about 577 and 609; the mark's INSERT writes `'look','navy'`); the starters (`domain/mail/letter.ts` 144); every handler under `functions/api/admin/mail/newsletter*`; the page's From row and side preview; the worker's job name and held email; the preferences page, which lists another list only once a person holds a choice on it.
- A precedent for asking LCA: `functions/api/me/payout-request.ts` opens a `support_tickets` row with a `kind` and an `about_id` (migration 0059).

## 2. The slices (all full lane)

Switches: the server's `MAIL_TOURNAMENTS_ON` and the page's `mailTournaments`, off until E is merged and seen in pictures; `MAIL_ASK_ON` for F.

- **A. Either kind on the same endpoints.** A kind map (`newsletter`, `tournament`) to list ids; each handler takes `?kind=`; no new handler file (the count stays 119). The audience helpers, `newsletterCounts`, `leaveSendingNewsletter`, the worker's job name (`five_minute:tournament_later`), its words to senders and the held email all take the list. An "out" on one list never stops the other. Templates are scoped by list. The preferences page shows the tournament list to everyone in its audience.
- **B. Store the club and the event (one migration, number agreed with the clubs stream; 0075 is Delete member's).** `newsletter_issues` gains `club_id` (SET NULL when the club goes), `event_json` (the event's facts copied at Start) and `request_id`. The mark writes the look, the club's name and the facts into the campaign in the same statement, so nothing is read live during a send. "A club is set" is checked in the mark's WHERE and in the lasting causes, not only at the endpoint. New lasting causes: the event is cancelled, already past, or its facts differ from `event_json`.
- **C. The look** (`domain/mail/tournamentLayout.ts`, pure). Board `Newsletter-Tournament-6` with From "LCA Tournaments" and the decision 79 4.2 a words on replies (the board predates both). The registration box: an LCA event registering here shows Register; an event with its own `registration_url` shows a button there; a partner event shows the organizer's link and no Register button. Outside links https only, their host shown in words. The sender `LIST_SENDERS['lca-tournaments']`. `letterEmailBytes` measures the new look. Ship the worker's knowledge of the look before the site can make one.
- **D. Starter and the worker.** The "Club tournament announcement" starter; Start from a tournament or a partner listing; the worker runs the later phase for both lists. A test send uses the new look and sender.
- **E. The page.** The kind is picked at Start; the From row shows "LCA Tournaments" and a club picker; a line says replies go to LCA's mailbox; each kind has its own history, starters, schedule and preview; a warning when the event's facts have changed since Start; pictures of the real page.
- **F. "Ask LCA to announce this", mail side.** One new handler, `functions/api/admin/mail/announce-requests.ts` (count 120): an event's manager opens a request (a `support_tickets` row of kind `announce_request`, with the event's kind and id, one open per event by a partial unique index); LCA's senders list open requests; starting a letter from one marks it "Being written"; the mark's batch closes it; a letter set aside or held returns it to "Asked". These rows stay out of the ordinary ticket views.
- **G. The button, clubs side.** Built by the clubs stream on the event pages it holds, against F's contract.

Order: A, B, C, D, E, then F beside E, then G. Every worker change writes its measured size against 160 KiB, gzip 48 KiB. No merge and no worker deploy within 30 minutes of either list's scheduled time.

## 3. With the clubs stream

To agree before starting: the migration number; the handler count moving to 120 and the order of merges; F's contract (fields, statuses, one open request per event); how an event waiting for LCA's approval (`needs_lca_approval`) meets a request; who holds `src/pages/TournamentManagePage.tsx`; and that Delete member (0075) calls the list-general `leaveSendingNewsletter` once A lands.

Agreed with the clubs stream on Tuesday, December 1, 2026, at 7:48 PM CST: 0076 is this part's migration (160 takes none); the handler count moves from 119 to 120 here, and whichever merges second moves the counts (160 is likely first); F's contract adds a read of one event's request state (none, Asked, Being written, Sent to N on date) for G, and writes the rule for who may open one (whoever may manage the event: `requireTournamentManager` for a tournament; for a region's club event, its representative and an LCA admin); a second request answers 409 in words; no request while `needs_lca_approval` is set, and G shows the button only once approved, with a plain line while it waits; `src/pages/TournamentManagePage.tsx` and the region event pages are the clubs stream's, and G lives there.

## 4. Traps

- No sender exists yet for the tournament list: check by a public DNS lookup that the news subdomain's DKIM covers the new address before the first send.
- With one open letter per list, a scheduled announcement for one club holds every other club's Start (section 5, choice 3).
- The sweep's 300 a run is shared by both lists, first come, first served (decision 79 4.4 b).
- Pinned counts: handler count, contract and pending lists, switch counts (49), `SHIPPED_ON`, migration figures, the 100 bound values a statement (bind lists as one JSON value).

## 5. Decided (decision 96)

No postal address; the list is on by default for active members, shown on the email choices page, announced first in a newsletter; one announcement in progress at a time; requests listed on the Newsletter page; the representative sees the request's progress and gets one email when it is sent; widening as on the newsletter; the rest as recommended.

**What decision 96 (5) changes in F and G.** A request now carries a whole draft: subject and words, written by the representative, starting from a draft made from the event's facts. So F keeps requests in their own table (`announce_requests`, in migration 0076: event kind and id, club, the representative, subject, the letter's words, status, times), not in `support_tickets`. The words pass through the same letter cleaner as the newsletter's on every save, and the representative's text is never sent without an LCA sender's Start, check and send. Starting a letter from a request copies its subject and words into the open announcement, where LCA's senders may change anything. G, on the clubs stream's event pages, gives the representative the editor for the draft (the plain parts of the Newsletter page's editor, by agreement with this stream) and the request's progress.
