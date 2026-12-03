# WS16 checkpoint N: the plan

Read against `main` at `c381aeb` on Thursday, December 3, 2026. Nothing is built yet. The choices at the end wait for an answer.

## Part 1: the Not delivered list and the cutover's record

- On `main`: the receiver fills `mail_do_not_send` and `mail_contacts.complained_at`; spam reports write 'out' choices with source 'complaint'; `maskAddress` exists in `domain/mail/address.ts`. The Newsletter page shows only a count of addresses that no longer receive mail. The cutover is written only in decision 84 (152, `4b47372`, Friday, November 27, 2026, 9:29 PM CST). `REDESIGN_STATUS.md` has no cutover entry and its status line is stale.
- Left: GET `functions/api/admin/mail/not-delivered.ts`, POST `functions/api/admin/mail/not-delivered/clear.ts`, a panel, an activity log action, contracts and tests; the cutover entry and a corrected status line. No migration. About 24 files. Medium.

## Part 2: the Media manager seat's News posts and site banners

- On `main`: the eleven post and banner methods use `requireAdmin` for writes; the seat holder is an LCA Observer (decision 80), so reads pass and writes do not. Decision 61's link fix is merged (129). Decision 82 asks no second factor of the seat. No post or banner change writes an activity log row.
- Left: a guard that lets in an LCA admin or `sendsAsMediaManager`, in the five handler files; eleven contracts (pending 104 to 93); `AdminPage.tsx` and `PostsPanel.tsx` open the editor for the seat holder; the tests that assert the refusal today move. No migration. About 18 files, about 22 with activity log rows. Medium.

## Part 3: "Groups of members"

- On `main`: changes A to F took the place of step 11 (decision 90).
- Left: a hidden door. A POST to `functions/api/admin/campaigns.ts` without `onlySelected` still lets an LCA admin or the president send account mail, with no unsubscribe, to every member a filter matches; the hand-picked list also fails past 100 members. About 8 files. Small. No page draws it, so no switch.

## Order

1. A: a switch pair `mailTools` and `MAIL_TOOLS_ON`, with part 2. About 25 files.
2. B: part 1 and the cutover record. About 24 files.
3. C: part 3. About 8 files. It can go first.
4. D: the switch on.

## What in `ws16-manifest.json` is now wrong or done

Every line number and its base are stale. "With a second factor" for the seat is wrong (decision 82). The pending count is 104 and the switch count 56. Slice 10's view-only note is wrong: the seat holder is an Observer. Decision 61's prerequisite is done. Slice 11 is mostly done or replaced; AC17's words must change. No migration is needed; 0062 to 0064 stay held unused.

## Choices

1. Switch: (a) one pair for parts 1 and 2, shipped off and turned on in its own night change (recommended); (b) none, live at merge.
2. Part 1, who sees the list: (a) LCA admins and the president in full, the Media manager seat with addresses masked (recommended); (b) LCA admins only.
3. Part 1, who may clear an address: (a) LCA admins only, since clearing a dead address raises the bounce rate Amazon watches (recommended); (b) LCA admins and the president.
4. Part 1, where: (a) a panel on Group email (recommended); (b) "More options" on the Newsletter page.
5. Part 1, the clean period starts: (a) when 152 went live (recommended); (b) at the first newsletter's send.
6. Part 2, scope: (a) News posts and site banners together, as decision 17 set (recommended); (b) News posts only.
7. Part 2, activity log: (a) log the creation, publishing and deletion of posts and banners, for everyone (recommended); (b) log nothing, as today.
8. Part 3: (a) close the door, with tests, and offer no member groups (recommended); (b) keep groups by role only, as mail about the role; (c) build step 11 as first planned (not recommended: it repeats change E).
