# Buttons and links: three roles, before and after

Pictures of every screen the button work changes, at 390 and 1280 pixels wide, in light and dark.
`before/` is the site as it is on the main branch. `after/` is the site with the change.
File names read `screen-width-scheme`, for example `board-390-dark.webp`.
The rule itself is written in `docs/style/buttons.md` on the code branch.

## What changed, in plain words

Gold now means "this step commits you" (Join, Renew, Register, Give, Pay). Navy is for main actions that do
something else (Search, Send, Log in, Save). Outline is for the rest (Back, Details, Contact us). A page shows at
most one gold button below the header, except a list of events. Links inside a sentence are underlined.

| Screen | Before | After |
| --- | --- | --- |
| Tournaments (`tournaments`) | The selected view (Calendar or Map) was filled gold | The selected view is a light pill with a gold line under it |
| Board and regions (`board`) | Each "Message the ..." button and "Contact us" were gold | "Message" is navy; "Contact us" is outline |
| Scholastic (`scholastic`) | "Contact LCA about scholastic chess" was gold | Outline (a closed event's "View" is outline too; none shows in these pictures) |
| Website help (`support`) | "Log in" was gold | Navy. "New ticket", "Create ticket" and "Send reply" are navy too |
| Log in, Register, Forgot password (`login`, `register`, `forgot-password`) | "Create one" and "Log in" links in a sentence had no underline; "Send reset link" was gold | Links underlined; "Send reset link" is navy |
| Membership (`membership`) | "Log in to renew" in a sentence had no underline | Underlined |
| Become a sponsor (`sponsor`) | "Contact LCA" and "Talk with us about sponsoring" were gold | Navy |
| Notation scanner, signed out (`scanner`) | "Log in to scan" was gold | Navy |
| Event page, signed out (`event-notify`) | "Log in to get notified" was gold | Navy |
| Run a tournament (`run-a-tournament`) | "Open My LCA" was gold | Navy |
| Page not found (`not-found`) | "Home" was gold | Navy |
| Home, event list (`home-events`) | Each row's "Details" was a gold arrow link | Underlined ink link; "See all tournaments" stays gold |

Not in the pictures: Home's membership band keeps its navy Join (it waits on the `homeOnce` switch, which is
off), its "Renew" link gained an underline; the household checkout's Pay button was already gold and named the
amount before this change; "Update Password" on the reset page (it needs an emailed link) is navy.

## What I could not verify

- The Home pictures come from the lighter Home build (the page visitors see). The rest come from the test build
  with the new look on; both use made-up data, so names and dates are not real.
- Signed-in screens are not pictured. The roles were checked only on the public pages.
- The reset password page and the Tournaments banner's "View details" (shown only when registration is closed)
  need data the made-up calendar does not have today.
- The lighter Home spec (`test/home-lighter/home-lighter.spec.ts`) cannot reach its own first check today: its
  heading wording changes when an event falls on the current weekend. Its new button check was run by hand on
  the same page and passed.
