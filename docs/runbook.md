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
| Mail archive | Worker `lca-mail-archive` (`workers/mail-archive`), run by Cloudflare Email Routing for each message sent to an `@louisianachess.org` address; R2 bucket `lca-mail-archive`; tables `mail_archive` and `mail_archive_routes` | `deploy-mail-archive.yml`, on a push to `main` that touches `workers/mail-archive/`, `functions/utils/` or `domain/`; it also makes the bucket. The Email Routing rules are changed by a person in the dashboard: "Starting the mail archive" below. |
| Clearinghouse sync | Worker `lca-clearinghouse-sync` (`workers/clearinghouse-sync`), daily at 06:00 UTC | `deploy-clearinghouse-sync.yml`, on a push to `main` that touches `workers/clearinghouse-sync/`; it can also be run by hand from the Actions tab. |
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

A copy of the database, the uploaded pictures and the mail files, and how to
put them back, is in [`backup.md`](backup.md).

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
(`.eml`) in a private bucket, passes the message on to the same people as before and always to the shared inbox as well (so no
message is ever only in one person's box), and files a row about it in the database. Nothing changes for the people who get mail.
The Worker passes a message on first, and if no one can be reached it hands the message back so Cloudflare bounces it to the
sender; mail is never silently dropped.

Nobody needs a terminal. The Worker deploys itself when this change merges, the people each address goes to are set on a page in
Admin, and the only Cloudflare steps are clicks in the dashboard. A Worker that no Email Routing rule points at does nothing, so
it is safe to have it deployed long before step 4.

1. **After the change merges, check the deploy.** On GitHub, open the repository's **Actions** tab. The workflow **Deploy mail
   archive worker** starts by itself, waits for the database migration (`0111_mail_archive.sql`) if the same merge carries it, makes
   the private bucket `lca-mail-archive` if it is missing, and deploys the Worker. It must finish with a green check. If it fails:
   - *"bucket could not be found or created"* in its log: the token the workflow uses cannot create buckets. In the Cloudflare
     dashboard open **R2**, choose **Create bucket**, name it `lca-mail-archive`, leave public access off and add no custom
     domain, then on GitHub open the failed run and choose **Re-run all jobs**. (Or give the token the permission "Workers R2
     Storage: Edit" and re-run.)
   - an authentication error: the same token and secrets as the daily emails' deploy are used (`CLOUDFLARE_API_TOKEN` and
     `CLOUDFLARE_ACCOUNT_ID`); see `.github/workflows/deploy-mail-archive.yml`.
2. **Check the destination addresses.** In the Cloudflare dashboard, open **Email**, then **Email Routing**, then **Destination
   addresses**. The shared inbox and every person an address goes to must show **Verified**; Cloudflare cannot pass a message on to
   anyone who is not. To add a person, choose **Add destination address** and type their own email address. Cloudflare sends them
   an email, and they show **Verified** only after they open it and choose the link in it, so ask them to look for it (the junk
   folder too). The shared inbox is the address in `SHARED_INBOX` in `workers/mail-archive/wrangler.toml`
   (`louisianachess@gmail.com` as the file is written); if it is a different address, change that line in a pull request first.
3. **Write down where each address goes today.** Under **Routing rules**, list every custom address and the person it forwards
   to, and the catch-all's destination. Take a screenshot as well. This is also the way back.
4. **Tell the archive who each address goes to.** Open Admin, **Mail archive**, and choose the **Forwarding addresses** tab. For
   each address that goes to a person, under **Add an address** type the part before the `@` (for example `president`), type the
   person's own email address on a line of its own (up to 5 people, one to a line), and choose **Save address**. To change who an
   address goes to later, choose **Change** on its row; **Remove** deletes the row. An address with no row goes to the shared
   inbox alone, and the shared inbox always gets a copy, so it is never listed. Only an LCA admin or the President can change this
   list; the Treasurer can read it. A change takes effect for the next message. If the page cannot be used, a developer can add a
   row to the `mail_archive_routes` table with the database console in the Cloudflare dashboard (**Workers and Pages**, **D1**,
   `lca-db`, **Console**): `INSERT INTO mail_archive_routes (address, destinations) VALUES ('president@louisianachess.org', '["person@example.org"]')`.
5. **Try it on one new address first.** In **Email Routing**, **Routing rules**, choose **Create address**. Use `archive-test` as
   the name, choose the action **Send to a Worker**, choose `lca-mail-archive`, and save. Send a message to
   `archive-test@louisianachess.org` from any outside account. Within a minute it should arrive in the shared inbox, and the
   bucket (dashboard, **R2**, `lca-mail-archive`) should hold a file under `mail/`. In Admin, **Mail archive**, the message is at
   the top of the list, and opened it says "Passed on to everyone".
6. **Point the real rules at the Worker.** For the catch-all, and for each custom address rule that forwards to a person, edit the
   rule: change the action to **Send to a Worker**, choose `lca-mail-archive`, and save. A rule for a specific address wins over
   the catch-all, so a custom address you leave alone is not archived. Do one rule, send a test message to it, check it, then do
   the rest. The catch-all matters most: the site prints `info@louisianachess.org` on its Contact page and uses it as the reply
   address of every email it sends, and no rule names it, so it works only through the catch-all. With the catch-all on the
   Worker, mail to `info@` and to any address with no row goes to the shared inbox.
7. **To stop the archive at any time, change the rule back.** Edit the same rule, set the action to **Send to an email**, choose
   the address you wrote down in step 3, and save. It takes effect in seconds, mail goes straight to that address as before, and
   nothing is lost: what the archive already kept stays kept.

**Checking an address.** After any change to a rule or to a forwarding address, send a message to the address from an account
outside the association, then open Admin, **Mail archive**. Within a minute the message is at the top of the list. Open it and read
the **Passed on** line:

- **Passed on to everyone**: it reached each person and the shared inbox. Ask the person to confirm.
- **Passed on to some, not all**: someone did not get it. One of the people on the address's row is not **Verified** in Cloudflare
  (step 2), or their address is misspelled on the row.
- **Could not be passed on; sent back to the sender**: no inbox took it. The shared inbox itself is not **Verified**.
- The message is not in the list at all: the Email Routing rule for that address, or the catch-all, does not say **Send to a
  Worker** (step 6).

If the Worker cannot pass a message to any address, it hands the message back and Cloudflare sends the sender a bounce notice. If
only the archive's storage fails, the message is still passed on and the problem is in the Worker's logs (dashboard, **Workers and
Pages**, `lca-mail-archive`, **Logs**; the logs name no address and no subject). A message sent to many people arrives once per
address, so it is archived once per address.

**The page.** The page is on. It is at `/admin/mail-archive`, in Admin and in Your tools, for LCA admins and the holders of the
President and Secretary-Treasurer seats. LCA admins need two-factor sign-in; the seat holders only while the authenticator switch in
Site settings is on. Every list, message and download someone opens, and every change to a
forwarding address, is written to the Admin activity log. A message cannot be changed from the page. To hide the page, in one pull
request change `mailArchive` in `src/lib/features.ts` and `MAIL_ARCHIVE_ON` in `functions/utils/mail/switches.ts` to `false` and set
the pins in `test/unit/features.test.ts` and `test/unit/mail-switches.test.ts` to match. The Worker follows no switch: it keeps and
passes on mail whether or not the page shows.

**Keeping and removing mail.** Messages are kept forever. To remove one for a legal or privacy reason, an LCA admin (not the President
or the Treasurer) opens the message in Admin, **Mail archive**, chooses **Remove with a reason**, writes the reason (at least 10
characters) and confirms. That deletes the message's file from the bucket and its row from the database for good. Admin activity
keeps one entry with the message's id, the reason and who removed it, and nothing the message said. If the page answers that the
message could not be fully removed, try again: the second try finishes it. To remove one without the page, delete its row from
`mail_archive` and its file from the bucket in the Cloudflare dashboard.

**Sign-in links.** An email about signing in ("Reset your password", a one-time sign-in link) reaches the person it was for as it
was sent. The archive keeps the message without its link: the text reads `[sign-in link removed]` where it was. For messages kept
before the archive did this, the page takes the link out of what it shows and of the files it downloads, and the words search reads
their text only up to the link. The rule is `domain/mail/signInLinks.ts`.

**Searching and junk.** The Messages tab's words search reads the subject and the first 2,000 characters of each message's text
(messages kept before migration `0112` are searched by their subject and their first 300 characters). The Worker flags a message as
likely junk when it files it: the receiving server's own check says the sender failed SPF or DKIM, or the message has no subject, no
words and no attachment. The rule is written in `isLikelyJunk` in `domain/mail/archive.ts`. **Hide likely junk** leaves those
messages out of the list; nothing is deleted or hidden unless that box is ticked, and messages kept before migration `0112` are never
flagged. Each attachment has its own button on the message; it is sent as a plain download, never opened by the page.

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

## The News page and the Facebook copy

The News page lists the Facebook page's posts from a copy the site keeps in its
own database. There is no scheduled job. Each time `/api/news` answers, it then
starts one refresh (at most once every 15 minutes in a place) that reads the
page's newest 20 posts and brings the copy up to date. It uses the same
`FACEBOOK_PAGE_TOKEN` and `FACEBOOK_PAGE_ID` secrets as the home page feed. With
no token, or if Facebook gives an error, nothing is written and the page shows
the posts it already has.

- A post that was never promoted in Admin (Content, News) has no page of its
  own; its row opens Facebook.
- The association's own posts show on the public site only while `orgNews` is
  on. With it off, `/news/<post>` for one of them answers as a missing page.
- The calls name a Graph API version (`GRAPH_VERSION` in
  `functions/api/facebook-posts.ts`, `functions/api/instagram-posts.ts` and
  `functions/utils/news/refresh.ts`). Meta retires each version about two years
  after the next one ships. Once a year, read
  [Meta's changelog](https://developers.facebook.com/docs/graph-api/changelog),
  move all three together, and look at the News page on a preview that holds a
  token.
- If the News page says there are no posts yet, check the two secrets and that
  the page's token has not expired.

## Who finds out when something breaks

The **Site watch** workflow (`.github/workflows/site-watch.yml`, script
`scripts/watch/watch.mjs`) runs four times a day. It only reads. When a check
fails the run fails, and GitHub emails the person who last changed the
workflow's schedule line. That person needs email for failed workflows turned on
(GitHub, Settings, Notifications, **Actions**). To run it now: Actions tab,
**Site watch**, **Run workflow**. The red lines in the run say what stopped.

| Line in the run | Fails when | What to do |
|---|---|---|
| Health, Home page, News page | The live site does not answer as it should | "Checking the live site" and "Rolling back the site" above |
| Facebook copy | The saved copy is a day old, or there are no posts | Replace `FACEBOOK_PAGE_TOKEN` ("Changing a secret") |
| News freshness | No Facebook post for 30 days | Post something, or check the page and its token |
| Daily emails | The daily run has recorded no rating check for 50 hours | Cloudflare, Workers and Pages, `lca-daily-emails`, **Logs** and the cron triggers |
| Emails not sent | 3 or more emails did not go in a day | Admin, Activity, then the mail service's own page |
| Job (name) | Its last run failed and no one has marked it seen, or it is overdue | Admin's Needs attention list; **Mark seen** once dealt with |
| Listing sync | No Gulf South listing has been synced for 36 hours | Logs of `lca-clearinghouse-sync`, and the sheet it reads. Its last run on Admin, **Scheduled jobs**, says why. If it refused a sheet that was made much smaller on purpose, set `ACCEPT_SMALLER_SHEET = "true"` under `[vars]` in `workers/clearinghouse-sync/wrangler.toml` on `main` for one day, then take it out |
| Mail archive, Mail forwarding | No message kept for 7 days, or 3 or more reached no one in a day | "Starting the mail archive" above; the Worker's logs |

The limits are at the top of the script. The daily run keeps no record of its
own, so the check reads the last time it checked a rating, its final step; a day
when US Chess does not answer is why the limit is two days.

The job checks read the live database with the `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID` Actions secrets the migration workflow already uses.
Without them those checks are skipped with a warning. The run's log is public,
so it shows job names, times and counts only.

GitHub turns a schedule off in a public repository after 60 days with no commits.
It sends an email first; turn it back on from the Actions tab. Nothing checks
the watch itself, and the five-minute run of the email Worker is not watched
unless one of its jobs records a failure.

Cloudflare also shows failed builds on the Pages project. After any merge, look
at the Actions tab and the latest Pages deployment, and run the checks above.
