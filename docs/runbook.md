# Runbook

What to do for the everyday jobs and the bad days. Every step here uses a page
in the GitHub repository, the Cloudflare dashboard or a command from this
repository. Secret values never go in this file, a commit, an issue or a chat.

## Where everything runs

| Part | Where | How it is updated |
|---|---|---|
| The site and its `/api` | Cloudflare Pages | Every push. `main` is the live site; every other branch gets a preview. |
| Database | Cloudflare D1: `lca-db` (live), `lca-db-preview` (all previews) | `migrate-db.yml` applies new files in `migrations/` to `lca-db` when they land on `main`. Previews are migrated by hand (README, "Safe previews"). |
| Daily emails and the newsletter sweep | Worker `lca-daily-emails` (`workers/daily-emails`), daily at 12:00 UTC and every 5 minutes | `deploy-worker.yml`, on a push to `main` that touches `workers/`, `functions/utils/` or `domain/`. |
| Clearinghouse sync | Worker `lca-clearinghouse-sync` (`workers/clearinghouse-sync`), daily at 06:00 UTC | No workflow. Deploy it by hand: `npx wrangler deploy --config workers/clearinghouse-sync/wrangler.toml`. |
| Sign-in | Supabase (shared by the live site and previews) | `supabase-ping.yml` calls it on Mondays and Thursdays so the project is not paused. |
| Pictures | R2: `lca-club-logos` (live), `lca-club-logos-preview` | Uploads from the site. |

The names of the settings and secrets are in `.env.example` (build time),
`functions/types.ts` (the site's server) and `workers/daily-emails/wrangler.toml`
(the email Worker). Their values live only in Cloudflare and in the
repository's Actions secrets.

## Releasing a change

1. Open a pull request. CI runs three checks: **Build and test**,
   **Accessibility (Playwright and axe)** and **Cloudflare Pages** (the preview).
2. Merge only when all three are green. A failed job gets one re-run; a second
   failure is a real problem to find, not a test to skip.
3. Merging to `main` starts three things at once: Pages builds and publishes
   the site (a few minutes), `migrate-db.yml` applies any new migration (seconds),
   and `deploy-worker.yml` redeploys the email Worker if its code changed.
4. Check the live site once Pages shows the deployment as successful (below).

## Checking the live site

These only read, so they are safe to run at any time:

```bash
curl -s https://www.louisianachess.org/api/health          # {"status":"ok","service":"lca-api"}
curl -s -o /dev/null -w '%{http_code}\n' https://www.louisianachess.org/   # 200
```

Then open the home page, Tournaments and one event page, on a phone and on a
computer. In GitHub, the Actions tab should show the `main` runs of CI and
"Apply database migrations" in green.

## Rolling back the site

1. Cloudflare dashboard, Workers & Pages, the site's project, **Deployments**.
2. Find the last production deployment that worked, open its menu and choose
   **Rollback to this deployment**. The live site switches in seconds.
3. On GitHub, open the merged pull request and press **Revert**. Merge that
   revert once its checks pass, so `main` matches what is live again. Until
   then, the next merge to `main` would publish the bad change again.

A rollback changes the code only. The database keeps any migration that ran.
That is why migrations only ever add tables and columns: the older code keeps
working beside them.

To roll back the email Worker, run the "Deploy scheduled-jobs worker" workflow
by hand (Actions tab, **Run workflow**) from the reverted `main`.

## When a migration fails

1. Open the failed "Apply database migrations" run and read the first error.
2. Wrangler records each migration that finished, so files before the failing
   one are applied and the failing one is not.
3. Fix it with a pull request. Do not edit a migration that already ran on
   `lca-db`; add a new numbered file instead (`migrations/README.md` explains
   numbering and the rules, above all never rebuilding a table others cascade
   from).
4. After the merge the workflow runs again on its own. It can also be started
   by hand from the Actions tab; already applied files are skipped.

Until the migration is applied, pages that read the new tables or columns show
errors. If that lasts, roll the site back as above.

## Restoring data

D1 keeps a point-in-time history (Time Travel): 30 days on the Workers Paid
plan, 7 on Free. A restore replaces the **whole** database, so everything
written after that moment is lost unless it is copied out first.

1. Note where the database is now, so the restore can be undone:
   `npx wrangler d1 time-travel info lca-db` (keep the bookmark it prints).
2. Find the moment to go back to:
   `npx wrangler d1 time-travel info lca-db --timestamp=<ISO time>`.
3. Restore: `npx wrangler d1 time-travel restore lca-db --timestamp=<ISO time>`.
4. To go forward again: `npx wrangler d1 time-travel restore lca-db --bookmark=<bookmark from step 1>`.

Read the live database one `SELECT` at a time, and never copy member details
out of it to a shared place.

## Changing a secret

Secrets are set in the Cloudflare dashboard, on the Pages project, under
Settings, **Variables and Secrets**, separately for Production and Preview.
A change takes effect with the next deployment: after saving, open
**Deployments** and choose **Retry deployment** on the latest production one.

- `SIGNING_SECRET` and `MAIL_LINK_SECRET` each have a `_PREVIOUS` partner.
  Put the old value in the `_PREVIOUS` one and the new value in the main one,
  so links already sent keep working. Newsletter links carry no date, so
  remove the `_PREVIOUS` value only when old links may stop working. The
  email Worker signs links too and holds the same `MAIL_LINK_SECRET` and
  `SIGNING_SECRET` values, so change them there as well
  (last point below).
- Stripe: create the new key in the Stripe dashboard, set
  `STRIPE_SECRET_KEY`, then retire the old key in Stripe. The webhook secret
  comes from the webhook endpoint's page in Stripe (`STRIPE_WEBHOOK_SECRET`).
- Variables whose names start with `VITE_` are read when the site is built, so
  they need a new deployment too.
- The workflows use the repository's Actions secrets (`CLOUDFLARE_API_TOKEN`,
  `CLOUDFLARE_ACCOUNT_ID`, `SUPABASE_URL`): GitHub, Settings, Secrets and
  variables, Actions. The email Worker has its own secrets, set with
  `npx wrangler secret put <NAME> --config workers/daily-emails/wrangler.toml`.

## Turning on the spam check

The Contact form, the Website help form, the honor roll's Missing years card and
the Scholastic page's Ask a person form can ask visitors to pass a Cloudflare
Turnstile check before a message is sent. It is off until both keys are set, and
nothing changes for visitors while it is off. (The club forms have their own check
and are not covered here.)

1. In the Cloudflare dashboard, open **Turnstile**, choose **Add widget**, and name
   it. For hostnames add `www.louisianachess.org` and `louisianachess.org`.
   Choose the **Managed** mode. Save, then copy the site key and the secret key.
2. On the Pages project, under Settings, **Variables and Secrets**, add a plain
   variable `VITE_TURNSTILE_SITE_KEY` with the site key. Add `TURNSTILE_SECRET_KEY`
   with the secret key, set as a **Secret**. Do both for Production, and for
   Preview too if you want to try it there (add `localhost` or the preview
   hostname to the widget's hostnames).
3. Open **Deployments** and choose **Retry deployment** on the latest one. The site
   key is read when the site is built, so the new deployment is needed.
4. To test, open the Contact page: a short check shows above the send button.
   Send a message and confirm a ticket arrives. Then, in the widget's settings,
   remove the hostname and confirm the form refuses to send, and add it back.
5. To turn it off, delete `VITE_TURNSTILE_SITE_KEY` (leave the secret) and retry
   the deployment. The check disappears and the server stops asking for a token.
   Never set the site key without the secret: with the key alone every message is
   refused, and the server log says why (search the Pages logs for "Spam check is
   switched on").

## Turning a switch on

Switches are in `src/lib/features.ts`, each with a note on what it does.

1. In a pull request, change the switch's value to `true`.
2. Some switches have a matching constant on the server, kept equal by a
   test. The failing test names the file; change that constant as well.
3. If the switch is listed as one that starts off in
   `test/unit/features.test.ts`, take its name out of that list.
4. Merge when the checks are green, then check the pages it touches on the
   live site. To turn it off again, set it back to `false` the same way, or
   roll the site back.

## Who finds out when something breaks

Nothing pages anyone today. GitHub emails whoever started a workflow when it
fails, and Cloudflare shows failed builds on the Pages project. After any
merge, look at the Actions tab and the latest Pages deployment, and run the
checks above.
