# Before and after pictures

One command, from the repository root:

    node scripts/before-after/run.mjs

It builds the live snapshot (`origin/snapshot-live-2026-12-07`) and the current
`origin/main` in their own worktrees under `/tmp/lca-before-after`, serves them
on ports 4171 and 4172, and takes a full-page picture of every public page and
every sign-in-gated page, at 1280 and 390 wide, light and dark.

Open `.wrangler/before-after/index.html`. It lists every page; each page has its own
side by side view, before on the left and after on the right. The folder (under `.wrangler/`, already ignored by git) is
not tracked.

Options: `--before REF`, `--after REF`, `--out DIR`, `--only TEXT` (routes
whose path contains TEXT), `--clean` (remove the worktrees afterwards).
A second run reuses a build when the commit has not changed.

Needs: Node 22, `npm`, Playwright with Chromium (already installed here), and
network access to the live site for read-only data.

How the pages are fed:

- `GET /api/**` is answered from https://www.louisianachess.org, read only.
  Any other method is refused.
- `/api/me`, `auth`, `account`, `admin`, `workspace`, `board` and `family` are
  answered with 401, so the sign-in-gated pages show what a signed-out visitor
  is sent to. Their index rows show where each side ended up.
- Every email address, in the data and on the page, is shown as
  `masked@example.org`.
- Dark is the device setting plus the saved Appearance choice.

Pages that are switched off in `src/lib/features.ts` (for example /results, /search, /give, /about/board) are left out, since they only show the not-found page.

Checks: each picture is also checked for sideways scroll, pictures that did not
load, script or console errors, and a nearly blank page. Problems are listed at
the top of the index, in `flags.txt`, and in `metrics.json`, which also holds a
"words changed" share per page (before against after, 1280 light).
