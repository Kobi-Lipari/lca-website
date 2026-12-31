# Database migrations

Applied automatically to the live D1 database when a PR merges to `main`
(`.github/workflows/migrate-db.yml`), and in order to the test database
before the integration tests run.

## Never rebuild a table other tables cascade from (or restore them)

SQLite can't change a column or CHECK constraint in place, so the usual
fix is "copy, DROP TABLE, CREATE, copy back". **Don't do that to a table
that others reference with `ON DELETE CASCADE` or `ON DELETE SET NULL`**
(today: `members` and `tournaments`, among others).

`DROP TABLE` deletes every row first, and with foreign keys on (D1 always
has them on) that fires the cascade: the child rows are deleted, or their
link set to NULL. `PRAGMA defer_foreign_keys = true` only postpones the
*checks*; it does **not** stop cascades. Migrations 0019, 0033 and 0040 did
exactly this and silently emptied board seat assignments, tournament
director assignments and reminders.

Prefer, in order:

1. `ALTER TABLE ... ADD COLUMN` / `DROP COLUMN` / `RENAME COLUMN`. These
   never delete rows.
2. Enforce allowed values with triggers instead of CHECK constraints (see
   0046), so changing the list is `DROP TRIGGER` + `CREATE TRIGGER`.
3. If a rebuild is truly needed, do it like 0046: copy every child table
   (`CREATE TABLE keep_x AS SELECT * FROM x`) before the DROP, and put the
   rows back (`INSERT INTO x SELECT * FROM keep_x`, or an `UPDATE` for SET
   NULL links) in the same migration.

`test/unit/migration-safety.test.ts` fails CI for any migration that drops
a parent table without restoring its children. It reads hand-written SQL and
drizzle-kit's style alike (names in backticks or double quotes, `ON UPDATE`
before `ON DELETE`, `ADD` without `COLUMN`).

## Writing a migration with Drizzle

`functions/db/schema.ts` describes the database for Drizzle. The files in
this folder stay the source of truth: wrangler, `migrate-db.yml` and the
integration test setup read `migrations/*.sql` exactly as before, and
`test/unit/schema-drift.test.ts` fails when `schema.ts` and the migrations
disagree on a table, column, index or foreign key.

To change the schema:

1. Edit `functions/db/schema.ts`.
2. Run `npm run db:generate -- <name>` (for example
   `npm run db:generate -- club notes`). drizzle-kit writes its file into
   the staging folder `drizzle/`; the script numbers it after the highest
   prefix here (the sections tables were `0052`, `requires_lca_membership`
   was `0054`, the 2026 champion `0058`, the ticket kinds `0059`, the mail
   lists `0060`, the newsletter's letters `0061`, the club regions `0065`, the
   club pages `0066`, the club pages seed `0067`, the automation runs `0068`,
   the club check marks `0069`, the club event approval `0070`, the rate
   limits `0071`, the regions by seat `0072`, the seat listing `0073`, sending
   later `0074`, the member delete `0075`, an announcement's club and event
   `0076`, the club photos `0077`, a sent newsletter hidden from the page's
   list `0078`, the entrant sends `0079`, the kept mail `0081`, the
   newsletter's logo `0086`, a member's first and last name `0087`, the
   Instagram feed's copy `0089`, a letter to chosen people sent later
   `0090`, the rating's checked time `0091`, each player's US Chess state
   `0092`, the events' address parts `0093`, live mode's data model `0094`, the scanned games `0098`, the News rebuild `0097`, the site settings `0100`, the alert tables `0101`, manual events and the not-the-same answers `0102`, their approval `0103`, their pages' slug `0109`; the household orders `0105`, the household order review `0106` and the household order indexes `0107`; a news post's last day to show `0110`; the mail archive `0111`; the mail archive's searchable text and likely junk flag `0112`; an event's cancel time `0113`; the price tick on payments `0114`; the refunds Stripe reports `0115`; what each membership payment added `0116`; the US Chess names to look at `0117`; one champion's name `0118`; `0119` is next), adds a header and writes it here as
   `0119_club_notes.sql`. Commit it together with the new snapshot in
   `drizzle/meta`.
3. Read the file, run `npm run db:migrate:local` and `npm run test:all`.

To give the file a number of its own, add `--number` and four digits
(`npm run db:generate -- club regions --number 0065`, or `--number=0065`).
The script refuses a number that is not four digits, or that a file here
already has, says why, and writes nothing; without `--number` it numbers
the file as in step 2, the highest prefix here plus one, so with
`0118_champion_jim_rousselle.sql` in this folder it gives `0119` next. Two streams of
work share this folder: `0061` to `0064` are kept for the mail work and
`0065` to `0071` for the clubs work, and each stream makes its files with
`--number`, so that once a clubs file is on `main` nobody is handed a number
the other stream holds. `0072`, a data migration written by hand, was agreed
between the two streams; `0071_rate_limits.sql`, the last number the clubs
work holds, is beside it and `0073_seat_listing.sql` in this folder, from a
clubs branch that was not yet on `main` when `0072` and `0073` were, and
wrangler applies each file it has not run by its name, so a database that ran
`0072` first runs `0071` after it, and one that ran `0073` as well runs `0071`
after both, without the gap or the order mattering. `0073`, the seat listing,
is the mail work's, and so is `0074`, sending later. The number 0074 was
agreed with the clubs stream on Tuesday, December 1, 2026. `0075` is held
for Delete member (decision 95), and the mail work took `0076`, an
announcement's club and event, as agreed with the clubs stream the same day;
gaps in the numbers are allowed, as `0062` to `0064` are unused. The clubs
work took `0077`, the club photos, with `--number`, the number the mail
work's lead gave it on Wednesday, December 2, 2026. The mail work took
`0079`, the entrant sends, with `--number`, the number its lead gave on
Thursday, December 3, 2026, and `0081`, the kept mail, the same way; `0080`
is held for the clubs work. The clubs work's next
file, `0093`, is made with `--number` as well, like each of its files after
it, once the two streams have agreed it; the mail work's next files are
numbered from `0093` too, so the two streams agree a number before either
takes one. A number below it that one stream's open work already holds stays
that work's. Whichever of the two merges second renumbers its own
drizzle snapshot in `drizzle/meta`. The mail work took `0086`, the
newsletter's logo, with `--number`, the number its lead gave on Friday,
December 4, 2026. The members work took `0087`, a member's first and last
name, with `--number` and `--custom`, the number its lead gave the same day.
`0089`, the Instagram feed's copy for the home page's Instagram section, was
made with `--number`, the number the project owner gave the same day; `0088` is left
for other open work. The mail work took `0090`, a letter to chosen people
sent later, with `--number` on Monday, December 7, 2026; it was first made
as `0084`, which other work had taken by the time it merged. The mail work took
`0091`, the rating's checked time, with `--number`, the number its lead gave
the same day. `0092`, each player's US Chess state for the rating report's
upload file, was made with `--number`, the number the project owner gave the same day,
and its drizzle snapshot follows `0091`'s. The events work took `0093`, the
events' address parts, with `--number`, the number reserved for it on
Wednesday, December 9, 2026; it merged after the News rebuild, so its drizzle
snapshot is `0039`'s, after the alert tables' `0038`'s. `0094`, live mode's data model
(the round publications, the live state and TV settings, the result reports
and the fill of each game's section link), was made with `--number` and
`--custom`. `0098`, the scanned games of the scanner (WS15), was made with
`--number` and `--custom`, the number the redesign's lead gave it, and its
drizzle snapshot follows `0094`'s. `0095`, the event page, is held by other open work: whichever file reaches
`main` after it renumbers its own drizzle snapshot, and the number a file
made without `--number` gets is the highest prefix on `main` plus one. A file
made without `--number` gets `0119`, the highest prefix here plus one. `0118`, one champion's name joined under one spelling, was written by hand. `0117`, the US Chess names to look at (one new table, `uscf_name_checks`), was made without `--number`. `0116`, what each membership payment added (one new table, `membership_terms`), was made without `--number`. `0115`, the refunds Stripe reports (one new table, `stripe_refunds`), was made without `--number`. `0114`, the price tick on payments (one nullable column on `payments`, `price_confirmed`), was made without `--number`. `0113`, an event's cancel time (one nullable column on `tournaments`, `cancelled_at`), was made without `--number`. `0112`, the mail archive's searchable text and likely junk flag (two columns on `mail_archive`), was made without `--number`. `0111`, the mail archive (two tables: the messages kept from the association's own addresses, and where each address is passed on to), was made with `--number`. `0110`, the last day an on-site news post (an LCA post or a club's post) shows on the public lists, was made with `--number`. The self-serve admin work took `0109`, the slug of a hand-entered tournament's page, with `--number`, and earlier `0102`, the manual events (and the table of not-the-same answers in the same file), and `0103`, the approval of a club rep's entry, with `--number`. `0100`, the site settings (one table of named settings, the first of them the annual meeting's join details), was made with `--number`, the number the project owner gave.

The script refuses, writes nothing and puts `drizzle/` back when the file
would contain `DROP TABLE`, a `__new_` table or `PRAGMA foreign_keys`. That
is drizzle-kit rebuilding a table to add or change a constraint, which is
the cascade trap above, and `PRAGMA foreign_keys` cannot switch foreign keys
off in a D1 migration. It also refuses a column added with `REFERENCES` when
drizzle-kit leaves out the `ON DELETE` or `ON UPDATE` action the schema asks
for (drizzle-kit 0.31 does this for `ALTER TABLE ... ADD`).

When a column or table goes and another arrives, drizzle-kit asks whether
it was renamed. Run `db:generate` in a terminal so it can ask. Without one
(CI, a pipe) drizzle-kit cannot ask and prints an `Error:` line; the script
then stops and writes nothing rather than reporting "no schema changes".

For those changes, and for data migrations, run
`npm run db:generate -- <name> --custom`. It writes a numbered file with a
header for you to fill in; if the schema changed, drizzle-kit's own version is
included as comments to work from, and `drizzle/meta` records the new schema
so the next run does not offer the same change again. Write it the safe way
(the list above), then run the tests.

### A data statement after a generated change

When a new column needs existing rows set differently from its default,
generate the column as usual, then add the data statement at the end of the
generated file, after a `--> statement-breakpoint` line, and say in the
file's header comment that it was edited by hand. Keep the statement safe to
run twice in a row. `0054_requires_lca_membership.sql` is the example: the
generated `ALTER TABLE ... ADD requires_lca_membership` (default 1), then
`UPDATE tournaments SET requires_lca_membership = 0 WHERE club_id IS NOT
NULL ...`, because club-run events start with the requirement off. Running
`npx drizzle-kit generate` afterwards must still report no schema changes.

### What stays hand-written

- **Triggers.** Drizzle does not model triggers, so they live only in
  migrations (today `members_role_insert` and `members_role_update`, from
  0046, 0050 and 0057, `members_status_none_insert` and
  `members_status_none_update` from 0057, the four sections and schedules triggers from 0053,
  which keep `tournament_sections`, `tournament_schedules` and their rounds
  in step with the JSON columns, and `members_name_check_insert` and
  `members_name_check_update` from 0087, which hold a name's check state to
  its three values). Write them in a `--custom` migration.
- **CHECK constraints and inline `UNIQUE` constraints.** They are in the
  migrations but not in `schema.ts` (its header says why). Changing one means
  rebuilding a table; follow the rules above.
- **Anything `db:generate` refuses.**

### Rebuilding the introspection database

`npm run db:local-sqlite` applies every migration in filename order to
`.drizzle/introspect.sqlite` (gitignored), with foreign keys on as on D1. It
is what `drizzle-kit pull` read to write the first `schema.ts`; it never
touches a remote database. Do not run `drizzle-kit pull` again over
`drizzle/`: it would replace the reviewed schema and the baseline snapshot.

## Recovering data

D1 keeps a point-in-time history (Time Travel): 30 days on the Workers Paid plan, 7 on Free:
`wrangler d1 time-travel info lca-db --timestamp=<ISO time>` and
`wrangler d1 time-travel restore`. A restore replaces the whole database,
so everything written since is lost unless copied out first.
