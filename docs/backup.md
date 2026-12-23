# Backup and restore

How to keep a copy of everything the site holds, and how to put it back. Run
the commands in this repository, on a computer signed in to the
association's Cloudflare account.

**A backup holds private information**: members, children, payments and mail.
Keep it on an encrypted drive that only the people who need it can open. Never
put it in this repository, which is public, in a shared folder or in an email.

## What to copy, and when

| What | Where it lives | How it is copied |
|---|---|---|
| The database | Cloudflare D1, `lca-db` | `wrangler d1 export` |
| Club logos, officer and club photos, news, sponsor, site and letter pictures | R2, `lca-club-logos` | `scripts/backup/r2-copy.ts` |
| Mail files | R2, `lca-mail-archive` | `scripts/backup/r2-copy.ts` |
| Sign-in accounts | Supabase | Supabase's own tools, below |
| The code, and the champion photographs in `public/` | GitHub | A clone of the repository |

Make a full copy once a month, and before a handover. Make the database and
sign-in copies on the same day, since each member's row is tied to a sign-in
account. Keep the last few copies, and delete older ones.

Scoresheet photos have no bucket yet. When `lca-scans` exists, add it here.

## Once, on a new computer

1. Install the Node version in `.nvmrc`, then run `npm ci` in the repository.
2. `npx wrangler login`. With more than one Cloudflare account, set
   `CLOUDFLARE_ACCOUNT_ID` to the association's (README, "Database").
3. For the two buckets, make a key: Cloudflare dashboard, **R2**, **Manage** API
   tokens, create a token with **Object Read** only, limited to the two
   buckets. Keep its Access Key ID and Secret Access Key in the association's
   password manager. The secret is shown once.

## Making a copy

Choose a new folder outside the repository, named for the day:

```bash
BACKUP=~/lca-backup/$(date +%F)
mkdir -p "$BACKUP"
```

**Database.** The site waits while this runs, so pick a quiet hour, never
during an event.

```bash
npx wrangler d1 export lca-db --remote --output="$BACKUP/lca-db.sql"
```

**Pictures and mail files.** Set the three values in the terminal (not in a
file in the repository):

```bash
export CLOUDFLARE_ACCOUNT_ID=... R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=...
node --no-warnings --experimental-strip-types scripts/backup/r2-copy.ts download lca-club-logos "$BACKUP/pictures"
node --no-warnings --experimental-strip-types scripts/backup/r2-copy.ts download lca-mail-archive "$BACKUP/mail"
```

Each folder holds the files under `files/` and a `manifest.json` with their
types. The script stops at the first file it cannot read; run it again.

**Sign-in accounts.** Supabase makes daily backups of paid projects only. See
its [backups page](https://supabase.com/docs/guides/platform/backups), which
advises free projects to export with the Supabase CLI's `db dump` command (a
separate tool, not part of this repository). Before relying on a dump, open it
and check that the sign-in accounts are in it.

## Checking a copy

A copy nobody has opened may not work. Load the database into a throwaway
database on your own computer:

```bash
npx wrangler d1 execute lca-db --local --persist-to="$BACKUP/check" --file="$BACKUP/lca-db.sql"
npx wrangler d1 execute lca-db --local --persist-to="$BACKUP/check" --command="SELECT COUNT(*) FROM members"
rm -r "$BACKUP/check"
```

Then open a few pictures and one mail file.

## Putting it back

Ask a second person to read the command before you run it.

### The database, within the last few days

Use Time Travel first (runbook, "Restoring data"). It needs no copy of yours.

### The database, from a copy

A copy is loaded into a **new, empty** database, never over the live one.

1. `npx wrangler d1 create lca-db-restored`
2. `npx wrangler d1 execute lca-db-restored --remote --file="$BACKUP/lca-db.sql"`
3. Check row counts against what you expect.
4. In a pull request, put the new database's name and id everywhere `lca-db`
   is bound: `wrangler.toml` (the top level, not the preview), the three
   `workers/*/wrangler.toml`, the database workflow and scripts, and the
   tests that pin them (the checks name each one).
5. Merge when the checks pass. Anything written after the copy was made is not
   in it; Stripe still has the payments made since.

### Pictures and mail files

The first command only lists what would be copied. The second copies. It
replaces files of the same name and deletes nothing. It needs a key with
**Object Read & Write**; delete that key afterwards.

```bash
node --no-warnings --experimental-strip-types scripts/backup/r2-copy.ts upload "$BACKUP/pictures" lca-club-logos
node --no-warnings --experimental-strip-types scripts/backup/r2-copy.ts upload "$BACKUP/pictures" lca-club-logos --write
```

The mail files go back the same way, from `"$BACKUP/mail"` to
`lca-mail-archive`. If a bucket is gone, create it first in the dashboard,
with the same name and public access off.

### If a whole account is lost

The code is on GitHub. Recreate the Pages project, the database, the buckets,
the three Workers, the secrets (names in `.env.example` and
`functions/types.ts`), the DNS records and the Email Routing rules, then
restore as above. Keep a written list of the DNS records and routing rules
with the backups, since neither is in this repository.
