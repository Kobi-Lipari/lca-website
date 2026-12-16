# Member card QR: decisions

The member card's signed QR is behind the `memberCardQr` switch (`src/lib/features.ts`), with the held-equal server constant `MEMBER_CARD_QR_ON` (`functions/utils/memberCard.ts`). Both ship off. The card page also needs `eventDayCard`.

## What it is

- `GET /api/me/card` gives a signed-in member their own card and a signed token.
- The token is made with `signToken` (`functions/utils/tokens.ts`) under the purpose `member-card`. Its claim is the member's id and nothing else: no name, no email, no status.
- `/dashboard/card` draws the token as a QR in the browser, with a full-screen "Show my card".
- At the console's check-in stage, a keyboard-wedge scanner types the token into "Scan a member card". `POST /api/admin/tournaments/:id/checkin-card` reads it and checks the member in.

## Decisions

1. **The token is bound to the member only.** It carries no event and no one-time value. What limits it is the check-in: only a signed-in manager of an event can use a token, and only for a member with an active entry (not withdrawn, not waitlisted) in that event. A token held by someone else opens nothing alone, and the check-in answers a name and a membership status for a person already entered in that manager's event. A second scan of the same token changes nothing, so replaying it is harmless.
2. **A card lives 24 hours.** The page asks for a fresh one each time it opens and when the connection returns. The last good copy is kept on the device (local storage, keyed to the member) so the code still draws with no signal; once its own 24 hours are up the page says to connect and open it again. The copy is cleared on sign-out and whenever the signed-in member changes (a different sign-in, or viewing as another member starting or ending).
3. **Rotation.** The key is `SIGNING_SECRET`. While it is being changed, `SIGNING_SECRET_PREVIOUS` is read as well and nothing is signed under it, so cards made before the change keep working until they expire (at most 24 hours).
4. **No revocation.** A card cannot be taken back before it expires. The 24-hour life, the member-only claim and the entry check are the limit. A withdrawn entry, a finished event or a member with no entry in that event is refused whatever the card says; an ended membership is shown as a word and does not block the check-in, since entry rules are the director's.
5. **What a scan writes.** One entry is checked in, exactly one row, by its id. If a member has two active entries in one event, only the first (by id) is checked in. The check-in that happened is written to the audit log as `member_card_checkin` (who scanned, the event and the entry, and the member's id; never the token, a name or an address). A repeat scan writes nothing. A finished event answers 409 in plain words.
6. **Words.** The scan and the card say `active`, `expired`, `pending` or `none`, in words. `pending` is never worded as expired.

## Follow-up (not built)

- Juniors without logins get no card yet. A card for a child with no sign-in of their own, issued through their guardian, is a later piece.
