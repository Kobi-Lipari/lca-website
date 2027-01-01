# Handover guide for new volunteers

Start here if you are taking over the site this year. It says what you are
looking after, what to get from the person before you, and what comes up
through the year. No passwords or keys belong in this file.

## What the site is

[louisianachess.org](https://www.louisianachess.org) holds tournaments and
registration, memberships and payments, clubs, news, the board pages and the
association's email. Most of the work is done in the browser, under **Admin**.
Code changes are needed only to change how the site behaves.

## The first week

Get each of these from the person before you, or from the board. Each should
belong to the association, not to one person, and be kept in the
association's password manager, with two-factor sign-in turned on.

| Account | What it does | What to check |
|---|---|---|
| Shared inbox | Receives mail to the association and the site's notices | You can sign in, and its recovery phone and email are current |
| Domain registrar | Owns `louisianachess.org` | When it renews and which card pays |
| Cloudflare | Hosts the site, database, files, mail routing and Workers | You are a member of the account |
| GitHub | Holds the code and runs the checks and releases | You can open the repository and its Actions tab |
| Supabase | Signs people in | You are a member of the project |
| Stripe | Takes payments and pays the bank | You can see payments; the bank account is right |
| Amazon Web Services | Sends the email (Amazon SES) | You can see sending statistics |
| Google Cloud | The clubs map key | Billing and the key's website limits |
| Google (clearinghouse script) | The list the daily clearinghouse sync reads | The script's owner is still with you |
| Facebook page (and Instagram) | The posts shown on the site | You are a page admin |

Then:

1. Make your own account on the site and set up two-factor sign-in. Ask an
   LCA admin to give you your role. Admin screens need the second step.
2. Ask for the person leaving to be removed from each account above once you
   can do the job, and change shared passwords.
3. Make a backup ([`backup.md`](backup.md)).
4. Read Admin, **How do I…?** It explains every admin screen.

Keep at least two people with access to everything.

## Through the year

**Every week**

- Admin, **Needs attention**: work through it, oldest first. It includes
  support tickets and scheduled jobs that went wrong.
- Admin, **Card payments to check** (`/admin/payments`). Refunds are made by
  hand in Stripe, then marked on the site.
- Read the shared inbox.

**For each tournament**

- Create it in Admin, **Tournaments**, and name its directors. Open the public
  page and read it.
- After the event, check the US Chess rating report before it is sent in.

**Every month**

- Make a backup, and now and then check that it loads.
- Look at the bills: Cloudflare, Amazon, Google, Stripe.

**After elections**

- Admin, **Board seats**: change who holds each seat. Some tools open by seat.
- Admin, **Members and export**: change roles. Remove admin from people who
  have left.
- The association's addresses (`president@louisianachess.org` and the like),
  in this order, so no message goes to someone who has left:
  1. Cloudflare, **Email**, **Email Routing**, **Destination addresses**: add
     the new holder's own email address. They must open Cloudflare's email and
     choose the link in it before anything can be passed on to them.
  2. Admin, **Mail archive**, **Forwarding addresses**: choose **Change** on
     the address's row, put the new holder's address in place of the old one,
     and save.
  3. Send a test message to the address from an outside account and open it
     in the Mail archive. It should say "Passed on to everyone" (runbook,
     "Starting the mail archive", "Checking an address").
  The new holder does not need the old holder's inbox: every message the
  address ever received is in the Mail archive.

**Once a year**

- Annual meeting: Admin, **Annual meeting**, then send the invitation.
- After the state championship: Admin, **State champions**.
- Check the domain's renewal and every card on file.
- Update this guide.

## Things that stop quietly

- **GitHub turns off timed workflows** in a public repository after 60 days
  with no activity. One of them calls Supabase so the project is not paused.
  If the repository has been quiet, open **Actions** and turn it back on.
- **The Facebook and Instagram tokens** can expire. News then stops changing.
  Make a new token and update the secret (runbook, "Changing a secret").
- **The clearinghouse sync Worker** deploys by itself when
  `workers/clearinghouse-sync/` changes on `main`
  (`deploy-clearinghouse-sync.yml`). It refuses a sheet that is empty or lacks
  most of the listings, and Admin, **Scheduled jobs**, then shows the run as
  failed (runbook, "Where everything runs").
- **Nothing pages anyone.** Look at Admin, **Scheduled jobs**, and at the
  Actions tab after any change.

## When something is wrong

Go to the [runbook](runbook.md): rolling back the site, a failed database
change, restoring data and changing secrets. To put files or a lost database
back, see [`backup.md`](backup.md). Visitors' accounts, payments and mail are
private: look only at what you need, and copy none of it to a shared place.

## For a developer

[`README.md`](../README.md) sets up a local copy, and
[`REDESIGN_STATUS.md`](../REDESIGN_STATUS.md) says what is switched on and what
is waiting. Changes go through a pull request with passing checks.
