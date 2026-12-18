# W22: News, the association's posts lead

Work list entry W22, built behind a new switch, `newsLead`, which is off. Code is on branch `claude/ov-newslead`, which starts from `claude/ov-newsclubs` (the W08 work) and adds only this.

## What changed, in plain words

With `newsLead` on, the News page reads from the top like this:

1. **From the association.** The first post written on this site (pinned posts first, then newest) is a card: date, title, summary, its picture when it has one, and a "Read the post" link. Older posts follow as rows with a date and a title. With no posts showing, this block is left out.
2. **From our Facebook page.** A short list under it. Each row is a date and the post's first sentence, and opens Facebook in a new tab, with an outside arrow. A post with no words reads "Photo post" (a video reads "Video post"). Posts with only a few words are rows like any other, so the "2 photo posts are on Facebook" line is not needed here. The list ends with a "See all posts on Facebook" button.
3. The page waits for the association's posts before drawing anything under the heading, so the Facebook list never moves down when the first block arrives.

With the switch off nothing changes (the page is as W08 leaves it). The Home news band is not changed.

## Pictures

`W22-before-*` is the build of `claude/ov-newsclubs` as it will be on main once W08 lands, with the switches that are on in production. `W22-after-*` is the same build plus `newsLead`. Each is at 390, 820 and 1280 wide, light and dark. `W22-after-390-light-lead-picture.png` shows the card when the post has a picture.

- The site's own rows are the repo's fixture rows (`scripts/seed/fixtures.sql` and `scripts/seed/news-fixtures.sql`) in a local database, so the association posts read "Fixture ...".
- The Facebook posts are made up and were answered in the browser, the way the repo's browser tests do it. Their pictures are plain blocks. Nothing reached Facebook.
- The phone tab bar is hidden and each picture ends above the footer.

## Checked

- Axe (WCAG 2.2 AA) on the main area is clean in light and dark at 320, 390, 820 and 1280.
- No sideways scroll at 320, 390, 820 and 1280.
- Every link and button added is at least 44 px tall. The only target under 44 px wide on the page is the existing "Home" crumb in the header, which this change does not touch.

## Could not verify

- The repo's browser specs (`news-pages.spec.ts`, `news-matrix.spec.ts`, `home-bands.spec.ts`) were not run here. They read the page with the switch off, and the off path is unchanged. No spec reads `newsLead` on yet.
- The Facebook list was seen only with made-up posts. Live Facebook text, long titles and expired pictures were not seen.
- With Instagram on, the list heading reads "From our Facebook and Instagram pages". That was covered by a unit test and not photographed.
- Phone screen reader and keyboard walk of the page were not done by hand.
