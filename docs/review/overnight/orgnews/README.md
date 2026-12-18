# News: the association's own posts, behind the `orgNews` switch

Code is on branch `claude/ov-orgnews`, which starts from `claude/ov-newsclubs` (the W08 work, kept as it is) and adds only this. The switch is `orgNews`, off. Its server half is `ORG_NEWS_ON` in `functions/utils/news/orgNews.ts`, also off; a unit test holds the two equal.

## What the switch does

The association's own news posts are the ones it writes on the site (Admin, News posts). With the switch off the public sees none of them. What News shows is the association's social posts, Facebook now and Instagram when its switch is on. With the switch on, every place behaves exactly as it does today.

## Pictures

All are the News page unless the name starts with `post-`. "before" is the build of `claude/ov-newsclubs` with the switches that are on in production. "off" is the new code with the switch at its default. "on" is the new code with `orgNews` and `ORG_NEWS_ON` turned on in that build only.

- `news-before-*`, `news-off-*`, `news-on-*` at 390 and 1280 wide, light and dark.
- `post-before-390-light.png`, `post-off-390-light.png`, `post-on-390-light.png`: the address of one association post (`/news/fixture-pinned-notice`). Off, it reads as a missing page.

How they were made:

- The site's own rows are the repo's fixture rows (`scripts/seed/fixtures.sql` and `scripts/seed/news-fixtures.sql`) in a local database, so the association posts read "Fixture ...".
- The Facebook posts are made up and were answered in the browser, the way the repo's browser tests do it. Their pictures are plain blocks. Nothing reached Facebook.
- The phone tab bar is hidden and each picture ends above the footer.
- No sideways scroll at 390 or 1280 in any of them.

## What I could not verify

- The repo's browser specs that read the association's posts (`news-pages`, `news-matrix`, `seeded-data` and `seal-header`) fail with the switch off, since their servers run the code as written. They need a server copy with `ORG_NEWS_ON` set, as the clubs build has. They were not changed.
- Live Facebook posts and Instagram were not seen.
- A hand walk with a screen reader was not done.
