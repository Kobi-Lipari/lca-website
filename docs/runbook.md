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
| Mail archive | Worker `lca-mail-archive` (`workers/mail-archive`), run by Cloudflare Email Routing for each message sent to an `@louisianachess.org` address; R2 bucket `lca-mail-archive`; tables `mail_archive` and `mail_archive_routes` | No workflow. The owner deploys it by hand: "Starting the mail archive" below. |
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

## Starting the mail archive

The mail archive keeps a copy of every message sent to an `@louisianachess.org` address, so the volunteers who take over each
year can read the history. Today Cloudflare Email Routing forwards each address to a person's inbox and keeps nothing. The
archive is a Worker, `lca-mail-archive`, that Email Routing hands each message to. For each one it stores the original file
(`.eml`) in a private bucket, files a row about it in the database, and then forwards the message to the same people as before.
It also always sends a copy to the shared inbox, so no message is ever only in one person's box. Nothing changes for the people
who get mail.

The Worker is safe to deploy before anything points at it: until an Email Routing rule sends mail to it, it does nothing. Do the
steps in this order.

**What you need:** the Cloudflare account that holds the site, and a copy of this repository on your computer with `npm ci` run
once. Sign in with `npx wrangler login`.

1. **Check the database is ready.** The change that adds the archive includes a migration (`0111_mail_archive.sql`). It is applied
   when the change merges to `main`. Check with `npm run db:migrate:status:remote`: `0111_mail_archive.sql` must not be listed as
   waiting. If it is, run `npm run db:migrate:remote`.
2. **Create the bucket.** Run `npx wrangler r2 bucket create lca-mail-archive`. Leave it private: do not turn on public access and
   do not add a custom domain to it. Everything in it is private mail.
3. **Check the shared inbox.** In the Cloudflare dashboard, open **Email**, then **Email Routing**, then **Destination addresses**.
   The shared inbox must show as **Verified**. It is the address in `SHARED_INBOX` in `workers/mail-archive/wrangler.toml`
   (`louisianachess@gmail.com` as the file is written); change it there if the shared inbox is a different address. Every person
   an address goes to today must show as Verified too.
4. **Write down where each address goes today.** Under **Routing rules**, list every custom address and what it forwards to, and
   the catch-all's destination. Take a screenshot as well. This is also the way back.
5. **Tell the Worker where each address goes.** For each custom address that forwards to a person, add a line to the database so
   the Worker passes the message to the same person. Replace the two example values and run it once for each address:
   `npx wrangler d1 execute lca-db --remote --command "INSERT INTO mail_archive_routes (address, destinations) VALUES ('president@louisianachess.org', '[\"person@example.org\"]') ON CONFLICT(address) DO UPDATE SET destinations = excluded.destinations, updated_at = datetime('now')"`.
   Put several people in the brackets, separated by commas, each in double quotes. An address with no line goes to the shared inbox
   alone. The shared inbox is always added, so leave it out of the lists. The Mail archive page shows this list under "Where each
   address is passed on to".
6. **Deploy the Worker.** First a trial: `npx wrangler deploy --dry-run --outdir /tmp/lca-mail-archive-dry --config workers/mail-archive/wrangler.toml`.
   It should end with a "Total Upload" under 400 KiB. Then deploy: `npx wrangler deploy --config workers/mail-archive/wrangler.toml`.
7. **Try it on one new address first.** In **Email Routing**, **Routing rules**, choose **Create address**. Use `archive-test` as
   the name, choose the action **Send to a Worker**, choose `lca-mail-archive`, and save. Send a message to
   `archive-test@louisianachess.org` from any outside account. Within a minute: the shared inbox should have it, a new row should be
   in the database
   (`npx wrangler d1 execute lca-db --remote --command "SELECT id, received_at, envelope_to, subject, forward_status FROM mail_archive ORDER BY received_at DESC LIMIT 5"`,
   with `forward_status` of `forwarded`), and the bucket should hold a file under `mail/` (dashboard, **R2**, `lca-mail-archive`).
8. **Point the real rules at the Worker.** For the catch-all, and for each custom address rule that forwards to a person, edit the
   rule: change the action to **Send to a Worker**, choose `lca-mail-archive`, and save. A rule for a specific address wins over the
   catch-all, so a custom address you leave alone is not archived. Do one rule, send a test message to it, check it as in step 7,
   then do the rest.
9. **To stop the archive at any time, change the rule back.** Edit the same rule, set the action to **Send to an email**, choose
   the address you wrote down in step 4, and save. It takes effect in seconds, mail goes straight to that address as before, and
   nothing is lost: what the archive already kept stays kept.

If the Worker cannot pass a message to any address, it hands the message back and Cloudflare sends the sender a bounce notice, so
mail is never silently dropped. If only the archive's storage fails, the message is still passed on and the problem is in the
Worker's logs (dashboard, **Workers and Pages**, `lca-mail-archive`, **Logs**; the logs name no address and no subject). A message
sent to many people arrives once per address, so it is archived once per address.

**Showing the page.** Do this only after step 8 has worked for a day or two. In one pull request: create the binding again in
`wrangler.toml` (remove the `#` marks from the `MAIL_ARCHIVE` lines), change `mailArchive` in `src/lib/features.ts` and
`MAIL_ARCHIVE_ON` in `functions/utils/mail/switches.ts` to `true`, take `mailArchive` out of the list of switches that start off
in `test/unit/features.test.ts`, and set the two pins in `test/unit/wrangler-config.test.ts` and `test/unit/mail-switches.test.ts`
back to the new values. Merge when the checks are green. The page is at `/admin/mail-archive`, in Admin and in Your tools, for LCA
admins and the holders of the President and Treasurer seats, each with two-factor sign-in. Every list, message and download
someone opens is written to the Admin activity log. Nothing can be changed or deleted from the page.

**Keeping and removing mail.** Messages are kept forever. To remove one for a legal or privacy reason, delete its row from
`mail_archive` and its file from the bucket in the Cloudflare dashboard; the site has no delete.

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
