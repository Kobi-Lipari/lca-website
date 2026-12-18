# Decision pictures, round 2: W29 and W30

Pictures only for two work list entries, so the owner can see the options before deciding. No product code, switch, test or setting is changed by this folder.

- **W29** is redrawn. The first round put a picture band under the page header. This round puts a photo the site already has inside the header band itself, showing through the navy the way the Home hero does, so the header does not get taller.
- **W30** (the About LCA history strip) gets more options: three layouts, two wordings for each, and a list of candidate facts with their sources.

## How to read these pictures

- **Every option picture is a mockup.** It is the real page of the current main branch, built with the repo's fixture data, with the change drawn on top in the browser only. Nothing shown as an option exists on the site and none of it is built.
- **"Today" pictures** are the same pages without the change. Names, dates and clubs in them are fixture data.
- The number in a file name is the page width in pixels: 390 is a phone, 640 is a small tablet, 1280 is a desktop.
- W29 option pictures come in light and dark. W30 pictures are light only, as in round 1.
- The label bar over each picture says what it is. The W29 sheets also print, for each page, the photo file used, the header height and the lowest text contrast measured.

## W29. Photos inside the page header band

### What the repo already holds

Only these were used. Nothing was added from outside the repo.

| What | Where | Use here |
|---|---|---|
| Five event hall photos, 2048 wide: Slide 1 (1237 tall), Slide 2, 3 and 5 (1536 tall), Slide 4 (882 tall) | `src/assets/LCA_Slide_1.jpg` to `LCA_Slide_5.jpg`, with 640, 1024 and 1600 wide copies in `src/assets/generated/` | The mockups use the 1600 wide copies, the size the Site photos manager stores |
| The Home hero photo | `LCA_Slide_3` (the hall photo; Home draws it with `ResponsiveImage` in `src/components/home/HomeHero.tsx`) | Used on About LCA in options a and c, and on every page in option b |
| The share picture | `public/og-default.jpg` (1200 by 630, Slide 1 under a dark tint with the logo on it) | Not used: the logo is part of the picture |
| Champion portraits | `public/champions/photos/` (27 state and 5 scholastic portraits; small copies 64 to 320 px wide, and the original JPEGs at most 900 px wide; each is of one named person) | Not used: too small for a wide band, and each one is a person the archive names |
| Club photos | None in the repo. A club's photo is an upload; the club page draws it under its header, not inside it | Not used |
| Logos | `public/lca-logo.jpg`, `public/email-logo.jpg`, `public/email-rook.png` | Not used |

All five hall photos show people, three of them children close to the camera. That matters for privacy, so see the note below.

### How Home draws its photo, and what the mockups copy

On Home the photo fills the section behind the words. A navy shade lies over it: from the left, 76 percent navy, 62 percent at 45 percent of the width, and 20 percent at the right edge (from 901 px wide); an even 78 percent from 601 to 900 px. The ground under it is the header navy (`#0D1322` in light, `#0B0E15` in dark). The Site photos manager adds two rules for a photo an admin chooses: every stop of the shade is raised to a cover measured on that photo's lightest 5 percent, so every color of words keeps 5 to 1 (the page needs 4.5 to 1), and a photo that shows people is softened (a blur baked into the stored file, at least Light).

The mockups follow that:

1. The photo fills the header section behind the existing content (drawn absolutely, so the section keeps its height).
2. The shade is Home's, with each stop raised to the measured cover for that photo and crop. The covers came out between 0.64 and 0.74 (for a: 0.68 to 0.71, for b: 0.71 to 0.74, for c: 0.64 to 0.71).
3. Below 901 px the shade is even, at 78 percent or the cover if higher, as on Home from 601 px. Phones have no clear photo band over the words: these headers are short and the words run edge to edge, so Home's phone fade (clear top, heavy middle) does not fit.
4. The line under the title takes Home's soft line color (`#CFD6E4`) in place of white at 60 percent, as Home does for its own line. Nothing else about the words changes.
5. Softening is **Medium** (a 4.2 px blur at 1280 px wide, scaled with the width), not the Light minimum. Crops were chosen to keep close faces out of the band (far tables, walls, ceilings and arches), and Medium is used because every one of these photos shows people. The pictures are therefore soft by design.

### The three options

The page headers drawn are Scholastic, Membership, Become a sponsor, About LCA and State champions, as they are today. Membership is the current page, with `newMembership` off.

| Option | Photo and crop on each page | Phones (below 640 px) |
|---|---|---|
| **a** A different photo per page | Scholastic: `LCA_Slide_2` (focus 50 percent across, 40 down). Membership: `LCA_Slide_1` (50, 38). Become a sponsor: `LCA_Slide_5` (50, 20). About LCA: `LCA_Slide_3` (50, 24). State champions: `LCA_Slide_4` (50, 8). | Photo shown, with the even shade |
| **b** One shared photo, a different crop per page | All five use `LCA_Slide_3`. Focus point and zoom: Scholastic (20, 28, 1.45 times), Membership (80, 30, 1.45 times), Become a sponsor (50, 2, 1.25 times), About LCA (50, 24, 1.05 times), State champions (85, 12, 1.85 times). | Photo shown, with the even shade |
| **c** Photo only from 640 px | The same photos as option a | Plain navy, exactly as today. The photo is not drawn at all below 640 px |

An extra picture, `W29-a-open-right-1280-*`, is option a with one change: at 1280 these headers have no words in the right third, so the picture lets the shade fall back to Home's 20 percent there while the left two thirds keep the full cover. That is a new rule, not Home's, and is shown only so the owner can see how much more of the photo comes through. The contrast numbers do not change (the words are all on the left).

### Pictures

Each "sheet" holds the five pages one under the other at 1280 (or side by side at 390), with the label bar over each.

| File | What it shows |
|---|---|
| `W29-today-390-light.webp`, `W29-today-390-dark.webp`, `W29-today-1280-light.webp`, `W29-today-1280-dark.webp` | The five headers today |
| `W29-a-390-light.webp`, `-dark`, `W29-a-1280-light.webp`, `-dark` | Option a, sheets |
| `W29-b-390-light.webp`, `-dark`, `W29-b-1280-light.webp`, `-dark` | Option b, sheets |
| `W29-c-390-light.webp`, `-dark`, `W29-c-1280-light.webp`, `-dark` | Option c, sheets (390 is plain navy, as today) |
| `W29-c-640-light.webp`, `W29-c-640-dark.webp` | Option c at 640, the first width where the photo shows (three pages per row) |
| `W29-a-open-right-1280-light.webp`, `-dark` | Option a with the right third left lighter (see above) |
| `W29-compare-<page>-1280.webp` and `W29-compare-<page>-390.webp`, for `scholastic`, `membership`, `sponsor`, `about`, `champions` | One page: today, a, b and c together (light) |
| `W29-home-reference-1280.webp`, `W29-home-reference-390.webp` | Home today, for reference. Home's own photo is brighter than the headers here because it is not raised to a measured cover |

### Header height, before and after

The photo and the shade are drawn behind the existing content, so the header does not grow. It was measured in every picture: **no header changed height by any amount (0 px in all 110 measured header pictures, today's included).**

| Page | at 390 | at 640 | at 1280 |
|---|---|---|---|
| Scholastic | 223 px | 223 px | 200.5 px |
| Membership | 200.5 px | 200.5 px | 191 px |
| Become a sponsor | 214 px | 191 px | 191 px |
| About LCA | 202 px | 202 px | 202 px |
| State champions | 247 px | 224.5 px | 224.5 px |

Before and after are the same number in every cell (heights read to the nearest quarter pixel and rounded here).

### Text contrast over the photo

Measured the way the Home photo test does it: a picture of the header with every word hidden, then for every line of words (trail, "Since 1915" mark, title, line under the title, in light and dark) the contrast of the word color against the pixels behind that line, taking the worst 5 percent of them. Words on a transparent color (the 60 percent white) are blended over each pixel. All numbers are "to 1". The rule is 4.5.

Lowest line on each page (the worst of light and dark; for a and b they are equal, because the photo and the shade cover the ground):

| Page | Today (390 and 1280) | a, 390 | a, 1280 | b, 390 | b, 1280 | c, 390 | c, 640 | c, 1280 |
|---|---|---|---|---|---|---|---|---|
| Scholastic | 6.3 | 7.5 | 6.6 | 7.6 | 5.8 | 6.3 (plain) | 7.7 | 6.4 |
| Membership | 6.3 | 7.6 | 7.2 | 7.7 | 5.9 | 6.3 (plain) | 7.6 | 6.7 |
| Become a sponsor | 6.3 | 7.9 | 8.5 | 7.6 | 6.9 | 6.3 (plain) | 8.3 | 8.5 |
| About LCA | 6.3 | 6.0 | 5.8 | 6.0 | 5.8 | 6.3 (plain) | 6.5 | 5.8 |
| State champions | 6.3 | 6.1 | 5.8 | 6.6 | 5.5 | 6.3 (plain) | 6.3 | 5.8 |

The lowest line today is the line under the title (white at 60 percent), in light mode; dark mode is 7.9 to 9.2. The single worst pixel behind any word in any option picture is 5.3 to 1, so every option clears 4.5 with room. On most pages the lowest line is the line under the title; in option b on State champions it is the "Since 1915" mark (5.5). Option b at 640 and the other widths between the two measured widths use the same shade as 640 in option c (even, 78 percent or the cover) and were not measured separately.

### Privacy note

Every one of these photos shows people, and some show children. The Site photos manager already asks, for a photo that shows people, whether they (or a parent or guardian) have agreed to its use, and it refuses to store such a photo unsoftened. These mockups assume that is done for each photo used, and they were cropped away from close faces. Choosing the photos remains the owner's call, and option b (one photo) means one such question instead of five.

### What the Site photos manager would need

In plain words, as it stands today (`docs/site-photos.md`, `domain/settings/sitePhotos.ts`):

- **Today there is one place, "Home top" (`homeTop`).** It takes up to five photos, draws them behind words, and measures its cover from the crops the Home hero shows (1280 by 560 and 390 by 330). The page headers are listed in the doc as "not done yet".
- **It cannot reuse the Home place as it is.** The Home place's cover is measured for Home's crops. A header band is far wider and shorter (about 1280 by 200), and a different part of the photo sits behind the words, so a photo needs its own cover measured for the header crop. The cover has to be computed again for the header, even for the same file. A photo already chosen for Home could be offered in the header place's list ("use a Home photo") so it is stored once, but that is a new feature.
- **Option a** needs five new named places, one for each header (Scholastic, Membership, Become a sponsor, About LCA, State champions), each holding one decorative photo, each with a preview of a 1280 by 200 band and a 390 by 220 band. Each photo has its own people question, softening level and permission note. A page with no photo chosen draws today's plain navy header.
- **Option b** needs one new place, "Page headers", holding one photo, plus a focus point for each page (five instead of one) and, because a focus point alone barely changes the crop on a phone, a zoom setting for each page. The manager has no zoom and no per-page focus today. The alternative is five places that each hold the same photo, which brings back five people questions.
- **Option c** needs the same places as a (or the shared one as b) and a rule in the page header that draws the photo from 640 px up only and, on phones, does not ask for the file, so phones pay nothing for it.
- **In all three:** `PageHero` (`src/components/PageHero.tsx`) reads the place for its page, draws `SitePhotoImage` behind its content and builds its shade with the same `coverGradient` rule as Home (with a header list of stops); a switch that ships off (something like `headerPhotos`, on top of `sitePhotos`); tests for the 4.5 to 1 rule on each page at 390, 640 and 1280 in light and dark, for the unchanged header height, and for the manager page; and the files in this repo are build files, not uploads, so an admin has to upload each chosen photo into the manager (or a built-in photo per page has to ship as the fallback, which adds a preload decision for each).

### Recommendation for W29: option c

Choose **c**, a photo from 640 px up and plain navy on phones, using a different photo on each page as in a.

- All three options keep every header the same height and keep every line of words well over 4.5 to 1 (5.3 at the worst pixel), so safety does not separate them.
- On a phone the header is 190 to 250 px tall with words edge to edge, so the shade has to stay at 70 percent or more everywhere and the photo only reads as a dark texture. Option c spends nothing there: no picture to download, and the phone headers stay as crisp as they are today.
- On wider screens the photo has room to be seen, and a (a different photo per page) gives each page its own look. Option b's crops of one photo come out as soft architecture with nothing recognizable at Medium softening, so it adds the least and needs a zoom setting the manager lacks.
- It needs the same manager work as option a, plus one rule in the header to skip the photo on phones.

## W30. About LCA history strip

Under "Who we are". All three mockups also carry the two page changes from round 1 (body text at the size and color of the Board page's opening paragraph, and "Get involved" above "US Chess affiliation"); those are not the subject here. The strip's own text is 15 px in the ink color on phones and 14 to 15 px on desktop.

### Candidate facts

Nothing here comes from outside the repo. Anything counted was counted from the rows in the repo and says so. "How sure" means: **Sure** is a count or a date read straight from rows or files; **As the site says** is text typed into the site that no document in the repo backs; **Check** needs the owner's eyes.

| # | Fact, in plain words | Source | How sure |
|---|---|---|---|
| 1 | The LCA dates itself to 1915 | Typed in `FOUNDED_YEAR` in `src/components/home/trustFigures.ts`, the footer ("Serving Louisiana players since 1915"), and the "Since 1915" mark in `src/components/PageHero.tsx` | As the site says. No charter or founding document is in the repo |
| 2 | The first state champion on file is from 1915 | `state_champions` row for 1915 in `migrations/0056_champions_import.sql` | Sure |
| 3 | 88 years have a state champion on file, 1915 to 2026, one row each (no ties on file) | Counted from the 87 state rows in `0056_champions_import.sql` plus the 2026 row in `migrations/0058_state_champion_2026.sql` | Sure |
| 4 | 24 of the 28 years from 1918 to 1945 have no champion on file (the four that do are 1923, 1930, 1935 and 1937) | Same rows, years counted | Sure that the rows are not there. Whether a title was awarded in those years is not recorded, so the wording says "on file", never "no champion" |
| 5 | Every year from 1946 to 2026 has a state champion on file, 81 years in a row | Same rows, counted | Sure |
| 6 | 27 state champions have a portrait on file, from 1923 to 2026. The oldest is 1923 | `photo_url` on those rows, and the files in `public/champions/photos/` (all 27 files exist) | Sure. Some portraits are not head shots (the 2009 and 2026 ones among them) |
| 7 | Scholastic section champions are on file from 2009 (75 rows, 2009 to 2021) | `0056_champions_import.sql`; "since 2009" is also the site's own words on the champions page header | Sure that the rows start in 2009. The rows end at 2021, so the wording says "kept from 2009", not "every year since" |
| 8 | The latest state champion on file is for 2026 | `0058_state_champion_2026.sql` | Sure |
| 9 | 48 different names appear among the state champions; 17 of them won more than once and 31 once | Counted from the `champion` column | Check. The import keeps two spellings of one surname apart on purpose (the migration notes say so), so the true number of people may be 47 |
| 10 | The longest run of titles under one name is six in a row, 1998 to 2003 | Counted from the same rows | Check, for the same spelling reason. Also true of the data only, with no claim about records or firsts |

More that the repo holds but this list leaves out: the most titles under one name is 9 (1955 to 1972); every decade from 1950 to 2019 has ten champions on file; 2022 to 2025 is four in a row under one name.

**Not recorded, so not used:** who founded the LCA or why; when it joined US Chess; the first woman champion or the first youth champion (the champion rows hold a name, a year, a title and an optional note, with no sex, age or grade, and the scholastic rows give grade sections and two national representative titles); any growth in members or clubs; anything between 1923 and 2009 beyond the champions list. "110+ years" is typed on Home and the Clubs page (2026 minus 1915 is 111).

### Layouts and wordings

Every wording uses only the facts above. No person is named.

**Layout 1: a timeline of dated dots.** Facts 1, 4, 5, 7 and 8, five dots. At 1280 it runs across in five columns; on a phone it stands upright, with the same dots down the left. **The 24 year gap is marked in this layout**: a hollow dashed dot and a dashed line, with grey italic words, between the solid 1915 dot and the solid 1946 dot. It reads as a visible stretch of the record that is thin, in plain words, with no apology and no explanation the repo cannot give.

| Dot | Plain | Warmer |
|---|---|---|
| Heading | The champions record in brief | Our history, in dates |
| 1915 | The LCA dates itself to 1915. The first state champion on file is from that year. | Our story starts in 1915, the year of the first state champion on file. |
| 1918 to 1945 | No champion on file for 24 of these 28 years. | Not every early year is on file: 24 of these 28 years have no champion on file. |
| 1946 | A state champion is on file for every year from here to today. | From here on every year has a champion on file, 81 years in a row. |
| 2009 | Scholastic section champions are kept from this year. | Young players join the honor roll: scholastic champions are kept from this year. |
| 2026 | The newest state champion on file. | And the honor roll is still growing: the 2026 state champion is the newest. |

**Layout 2: a row of figure tiles.** Facts 1, 3, 6 and 7. Four tiles, two by two on a phone. The figures do not show the gap (88 years against 1915 to 2026 is the only hint), so the plain tile prints the span.

| Tile | Plain | Warmer |
|---|---|---|
| Heading | The LCA in figures | A long list of champions |
| 1 | 110+ years of history | 110+ years serving Louisiana players |
| 2 | 88 years with a state champion on file, 1915 to 2026 | 88 years with a champion on our honor roll |
| 3 | 27 state champion portraits on file | 27 champions with a portrait on the honor roll |
| 4 | 2009 first year of scholastic section champions | 2009 the year scholastic champions joined the honor roll |

**Layout 3: a short "From the record" list, with a portrait for each year.** Facts 1, 2, 6, 7 and 8, four rows. Each year after 1915 carries the small portrait of the champion on file for that year (1923, 2009 and 2026). 1915 has no portrait on file, so it carries a navy "Since 1915" tile in the page's own gold and navy. No name is printed beside any portrait.

| Row | Plain | Warmer |
|---|---|---|
| Heading | From the record | From the champions archive |
| 1915 | The LCA dates itself to 1915. The first state champion on file is from the same year. | Where our story starts: the year the LCA dates itself from, and the year of the first state champion on file. |
| 1923 | The oldest champion portrait on file. | Our oldest portrait: a state champion from 1923. |
| 2009 | The first scholastic section champions on file. | The first young champions on the honor roll: scholastic sections begin this year. |
| 2026 | The newest state champion on file. | Still adding to it: the 2026 state champion is the newest on file. |

Which archive portraits may be used on the About page is the owner's call. The 2009 portrait is of a scholastic champion, so the people shown should agree to it, as for any photo.

### Pictures

| File | What it shows |
|---|---|
| `W30-today-390.webp`, `W30-today-1280.webp` | The top of About LCA with the "Who we are" text and no strip |
| `W30-timeline-plain-390.webp`, `-warm-390`, `W30-timeline-plain-1280.webp`, `-warm-1280` | Layout 1, both wordings, both widths |
| `W30-tiles-plain-390.webp`, `-warm-390`, `W30-tiles-plain-1280.webp`, `-warm-1280` | Layout 2 |
| `W30-record-plain-390.webp`, `-warm-390`, `W30-record-plain-1280.webp`, `-warm-1280` | Layout 3 |
| `W30-compare-plain-390.webp`, `W30-compare-warm-390` | Today and the three layouts side by side at 390 |
| `W30-compare-plain-1280.webp`, `W30-compare-warm-1280` | The three layouts one under the other at 1280 |

Height the strip adds to the page:

| Layout | at 390 (plain, warmer) | at 1280 |
|---|---|---|
| 1 Timeline | 484 px, 527 px | 217 px |
| 2 Tiles | 343 px | 215 px |
| 3 From the record | 426 px, 435 px | 430 px |

### Recommendation for W30: layout 1, the timeline, in the plain wording

- It is the only layout that shows the 24 year gap, and the strip is meant to be honest about the record. Tiles hide it inside a total, and the list never mentions it.
- It needs no portraits, so no consent questions, and none of the old group photos that are not head shots.
- It reads as dates, which is what the entry asked for, and its five facts are all counts or dates read from rows (only the 1915 dot rests on the site's own say so).
- The plain wording matches the rest of the site, where the champions page says "since 1915" and "since 2009" without color. The warmer 2026 line ("the honor roll is still growing") is a good one to borrow if the owner wants one warm touch.
- Cost: it is the tallest layout on a phone after layout 3 (484 px); if that matters, drop the 1946 dot and it falls by about 90 px.

## Not done

- No picture shows W29 with a real admin upload: the Site photos manager has no header place, so the photos were drawn straight from the repo's own files.
- Light and dark were drawn for W29 only. W30 is light only.
- Widths between those named (for example 900 px, where the Home shade changes) were not drawn or measured.
- Nothing was checked with the owner's real choice of photos, and none of the five hall photos was checked against the people in it agreeing.
