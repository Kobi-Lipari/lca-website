# Decision pictures, round 5: combinations of R3 and I4

Pictures only for work list entry W29, option a (a different photo per page behind the page header). The owner likes round 3's option a (R3) and I4 (navy at the very left edge, falling to nothing by a third of the width), and asked for more options: R3 and I4 as they are, I4b and I4c, then combinations and variations. No product code, switch, test or setting is changed by this folder.

## How to read these pictures

- **Every picture is a mockup.** It is the real page of the current main branch, built with the repo's fixture data, with the photo and shade drawn on top in the browser only. Nothing shown exists on the site and none of it is built.
- Same five pages: Scholastic, Membership, Become a sponsor, About LCA, State champions, at 390 and 1280. Photos and crops are round 3's option a: Scholastic `LCA_Slide_2` (focus 50 across, 50 down), Membership `LCA_Slide_1` (50, 55), Become a sponsor `LCA_Slide_5` (50, 58), About LCA `LCA_Slide_3` (50, 50), State champions `LCA_Slide_4` (50, 45), all in `src/assets/`. **Light softening** throughout (1.4 px at 1280 wide, scaled with the width).
- The line under the title keeps Home's soft line color (`#CFD6E4`).
- **No header changed height by any amount** (0 px in all 238 measured headers).
- **Light only.** Dark was drawn and measured for Scholastic and About LCA at both widths for every variant: no variant looks different (at most 0.01 percent of the pixels differ, and the contrast numbers are identical). The photo is opaque, so the dark ground never shows, and every shade is the same navy in both. Dark pictures are therefore not included.

## What is measured, and how

**Contrast.** On the drawn header with every word hidden (shades, scrims and text shadows stay), each line's word color against the pixels behind it. **Worst 5%** is the contrast at the 5th percentile of those pixels (the repo's own method; the rule is 4.5 to 1). **Worst pixel** is the single weakest pixel in a word's box. Lines are the breadcrumb, the "Since 1915" mark (About LCA and State champions only), the title and the line under the title. "Holds" means every kind of line is at 4.5 or more at the worst 5%.

**How much of the photo's color shows.** The photo is swapped for plain white and each pixel's navy share is read back, so every layer is counted (shades, scrims, shadows). A pixel keeps "50 percent or more of its original color" where the navy over it is under 50 percent. The number on each label is the share of pixels in the **left third** of the header (the logo plate left out) that keep 50 percent or more. At 390 the left third is about 130 px. Round 3's R3 scores 0, because its shade is 62 to 69 percent navy there. I also give the average navy share over the left third (lower shows more photo).

**Strengths** of variants with a number to find were set per page and per width, by lowering one percent at a time until every kind of line just held 4.5 to 1 at the worst 5%.

## The rows on each picture

| Row | What it draws |
|---|---|
| **R3** | Round 3 option a: an even shade to the end of the words (about 66 percent of the width), then falling to 20 percent at the right edge. Even across the header below 901 px |
| **I4** | I4 as asked, with no change: 85 percent navy at the very left edge, falling to nothing by a third of the width |
| **I4b** | I4 held at full strength up to the title block, then the fall stretched as far as needed |
| **I4c** | Even to the end of the words, then falling to nothing at the right edge (R3 falls to 20 percent there) |
| **C1a, C1b, C1c** | R3's even shade through the words, then I4's faster fall to nothing at 60, 70 and 80 percent of the width. The even part always runs to the end of the words, and the fall takes at least 6 percent of the width after it, so on pages where the words end at 62 to 64 percent (Scholastic, State champions) C1a and C1b both fall to nothing at 71 |
| **C2** | I4's edge shade plus a 60 percent soft rounded scrim behind the title block only, and nothing elsewhere |
| **C3** | R3's shade on the left half, clear photo on the right half, with a sharp edge between 50 and 56 percent of the width |
| **C4** | A diagonal shade from the top left to the bottom right, so the lower right corner shows in full color |
| **C5** | I4's edge plus I1's soft scrim (round 4), with no other shade |
| **C5b** | I4's edge falling to 45 percent at a third of the width and then to 20 percent at the right, plus I1's scrim |
| **C6** | R3's shape (even, then falling to 20 percent) at the lowest strength that holds for each page and width, with a light text shadow |
| **C7** | The shade varies up and down: a soft band across the full width, heavier behind the title lines, with a light 20 percent shade above and below |
| **C8a** | A soft rounded scrim behind the title block (breadcrumb, title and line under it together), nothing elsewhere |
| **C8b** | C8a with a light text shadow, so the scrim can be lower |
| **C9** | My own: C8b with a tighter scrim, hugging the words (14 px wider and 9 px taller than the words, blurred 8 px, in place of 36 and 22 px), with the light text shadow |

The light text shadow is `0 1px 3px` at 65 percent navy plus `0 0 8px` at 45 percent navy. It does not change the header's height.

## Results

### Which hold 4.5 to 1

Lowest worst 5% found on any page, by kind of line: breadcrumb / "Since 1915" mark / title / line under the title.

| Row | Holds at 390 | Lowest at 390 | Holds at 1280 | Lowest at 1280 | Worst pixel, 390 / 1280 |
|---|---|---|---|---|---|
| R3 | 5 of 5 pages | 4.8 / 4.5 / 6.6 / 4.6 | 5 of 5 | 5.5 / 4.5 / 6.5 / 4.7 | 3.7 / 4.0 |
| **I4 as is** | **0 of 5** | 1.0 / 1.2 / 1.4 / 1.1 | **0 of 5** | 1.5 / 1.4 / 1.4 / 1.0 | 1.0 / 1.0 |
| I4b | 0 of 5 | 3.3 / 2.5 / 2.8 / 2.2 | 3 of 5 | 7.2 / 4.6 / 6.2 / 3.0 | 1.0 / 2.1 |
| I4c | 5 of 5 | 4.8 / 4.5 / 6.5 / 4.5 | 5 of 5 | 4.6 / 4.5 / 4.6 / 4.5 | 1.3 / 2.8 |
| C1a, C1b, C1c | 5 of 5 | 4.8 / 4.6 / 6.6 / 4.6 | 5 of 5 | 5.5 / 4.5 / 6.5 / 4.7 | 3.7 / 4.0 |
| C2 | 0 of 5 | 3.8 / 3.8 / 6.0 / 3.9 | 3 of 5 | 6.1 / 4.3 / 6.1 / 4.2 | 3.1 / 3.1 |
| C3 | 0 of 5 | 4.8 / 1.4 / 1.7 / 1.3 | 3 of 5 | 5.5 / 4.5 / 6.5 / 1.2 | 1.0 / 1.0 |
| C4 | 1 of 5 | 10.6 / 8.4 / 8.4 / 3.6 | 5 of 5 | 5.6 / 5.8 / 5.9 / 4.5 | 1.9 / 2.2 |
| C5 | 5 of 5 | 4.6 / 4.5 / 6.5 / 4.5 | 5 of 5 | 5.7 / 4.6 / 4.6 / 4.5 | 3.2 / 2.4 |
| C5b | 5 of 5 | 5.1 / 4.5 / 6.3 / 4.6 | 5 of 5 | 5.8 / 4.5 / 4.6 / 4.5 | 3.1 / 2.3 |
| C6 | 5 of 5 | 4.8 / 4.5 / 6.5 / 4.5 | 5 of 5 | 4.9 / 4.6 / 4.6 / 4.6 | 3.1 / 2.8 |
| C7 | 5 of 5 | 4.7 / 4.5 / 6.8 / 4.5 | 5 of 5 | 4.5 / 4.5 / 4.6 / 4.6 | 3.1 / 2.5 |
| C8a | 5 of 5 | 4.8 / 4.5 / 6.9 / 4.6 | 5 of 5 | 4.6 / 4.5 / 4.8 / 4.5 | 3.3 / 2.6 |
| C8b | 5 of 5 | 4.8 / 4.5 / 6.7 / 4.5 | 5 of 5 | 4.7 / 4.6 / 4.5 / 4.5 | 2.9 / 2.6 |
| C9 | 5 of 5 | 4.8 / 4.5 / 6.7 / 4.5 | 5 of 5 | 4.7 / 4.6 / 4.5 / 4.5 | 2.5 / 2.5 |

- **I4 as is fails everywhere**, on every kind of line and every page, with the contrast between 1.0 and 1.5 to 1 (the label on each picture gives the page's own numbers). It shows the most photo of any row (65 percent of the left third), but the words sit mostly where its shade has already gone.
- **C2 and C3 fail as asked.** C2's 60 percent scrim is too weak to carry the line under the title with the edge alone (the title and breadcrumb hold at 1280; the line under the title falls to 3.5 to 4.4 on the pages that fail, and on a phone the "Since 1915" mark falls short too). C3's sharp edge at 50 percent falls inside the line under the title on the two pages whose words run past it, and on a phone the words run edge to edge.
- **C4 holds at 1280** but needs 62 to 86 percent, and on a phone it holds on one page only, where even 95 percent cannot cover the line under the title.
- **C1 equals R3 for contrast.** Its even part is R3's strength and covers all the words, so the numbers are the same. What changes is the right of the picture, which clears sooner. It does not show more photo on the left.
- **The worst single pixel is below 4.5 in every row** (R3 included: 3.7 and 4.0). It is lowest in the combinations that darken only near the words (2.3 to 2.8), because a few light specks sit right beside a letter. The rule as the repo measures it is the worst 5%.

### How much of the photo's color shows on the left

Share of pixels in the left third that keep 50 percent or more of their original color, by page at 1280 (Scholastic / Membership / Become a sponsor / About LCA / State champions), the mean, the mean at 390, and the average navy share over the left third at 1280.

| Row | By page at 1280 | Mean at 1280 | Mean at 390 | Navy over the left third, 1280 | Holds on every page at both widths? |
|---|---|---|---|---|---|
| R3 | 0 / 0 / 0 / 0 / 0 | 0% | 0% | 66% | Yes |
| I4 as is | 65 / 66 / 66 / 65 / 64 | 65% | 59% | 39% | **No** |
| I4b | 0 / 0 / 0 / 0 / 0 | 0% | 0% | 79% | No |
| I4c | 0 / 0 / 0 / 0 / 0 | 0% | 0% | 61% | Yes |
| C1a, b, c | 0 / 0 / 0 / 0 / 0 | 0% | 0% | 66% | Yes |
| C2 | 14 / 20 / 20 / 14 / 13 | 16% | 10% | 63% | No |
| C3 | 0 / 0 / 0 / 0 / 0 | 0% | 0% | 66% | No |
| C4 | 0 / 9 / 6 / 0 / 0 | 3% | 0% | 72% | No (phone) |
| C5 | 14 / 24 / 23 / 13 / 13 | 17% | 9% | 62% | Yes |
| C5b | 0 / 3 / 1 / 0 / 0 | 1% | 0% | 70% | Yes |
| C6 | 0 / 0 / 0 / 0 / 0 | 0% | 0% | 59% | Yes |
| C7 | 39 / 55 / 53 / 36 / 33 | 43% | 35% | 47% | Yes |
| C8a | 56 / 68 / 67 / 54 / 54 | 60% | 32% | 31% | Yes |
| C8b | 59 / 71 / 71 / 56 / 59 | 63% | 40% | 31% | Yes |
| **C9** | 64 / 71 / 71 / 63 / 63 | **66%** | **52%** | **26%** | **Yes** |

**The combination that shows the most photo while holding is C9**, then C8b, C8a and C7. Behind the words themselves the navy still has to be about as dark as before (a word needs it to stay at 4.5 to 1), so these gain by **not darkening what is not behind a word**: the strip left of the title block, above and below it, between the logo plate and the words, and everything to the right. R3 and every row built on its shade (C1, C3, C6, I4b, I4c) darken the whole left third.

### Strengths found (390 / 1280)

`*` marks a limit reached without holding. Scholastic, Membership, Become a sponsor, About LCA, State champions, in that order:

- R3 shade (round 3, one number per page): 65, 64, 62, 69, 67 percent.
- C6, shade strength: 58 / 59, 57 / 50, 54 / 50, 62 / 63, 62 / 58 percent. The light text shadow takes 3 to 8 points off R3's shade.
- C8a, scrim: 65 / 64, 64 / 54, 63 / 55, 68 / 69, 67 / 65 percent.
- C8b and C9, scrim with the light shadow: 58 / 59, 57 / 50, 56 / 50 or 51, 62 / 63, 62 / 58 percent (C8b and C9 differ only in the scrim's size).
- C7, band behind the title lines: 56 / 55, 54 / 41, 53 / 43, 59 / 61, 59 / 56 percent.
- C5, scrim with I4's edge: 65 / 62, 63 / 51, 61 / 53, 68 / 63, 67 / 60 percent.
- C5b, scrim with I4's edge falling to 45 then 20 percent: 41 / 36, 41 / 10, 36 / 16, 46 / 33, 47 / 34 percent.
- C4, diagonal: 95* / 86, 87 / 62, 95* / 65, 95* / 78, 95* / 83 percent.
- I4c: 68 / 64, 66 / 53, 63 / 54, 67 / 69, 91 / 64 percent.
- I4b, where the fall ends as a share of the width: 100* / 100*, 100* / 70, 100* / 71, 100* / 65, 100* / 100*.

## Phones

On a 390 wide header the words run nearly edge to edge and the title block fills most of the band, so every row that depends on the right-hand part of the header being clear (I4, I4b, C2, C3, C4) fails or gets close to nothing there. Scrim rows still hold on phones, but a scrim around nearly the whole header leaves less photo: C9 keeps 52 percent of the left third at 390 (66 at 1280), C8b 40, C8a 32, C7 35. R3, I4c, C1, C5, C5b and C6 hold on every phone page but clear nothing on the left. C1 on a phone is R3, because the words end where the header ends. If the owner would rather keep phone headers as they are, plain navy below 640 px (round 3's option c) remains available; it was not redrawn.

## Pictures

| File | What it shows |
|---|---|
| `W29-combinations-<page>-1280.webp`, for `scholastic`, `membership`, `sponsor`, `about`, `champions` | One page at 1280: the 17 rows one under the other (R3, I4, I4b, I4c, C1a, C1b, C1c, C2, C3, C4, C5, C5b, C6, C7, C8a, C8b, C9). Over each row: the name, the strength, the header height, the worst 5% of every line, the worst pixel, whether it holds 4.5 to 1, and the share of the left third that keeps 50 percent or more of the photo's color |
| `W29-combinations-<page>-390.webp` | The same page at 390, the 17 rows in a grid of four, with the same numbers |

## Privacy note

Every one of these photos shows people, now close up and at the Light level, which is the repo's least when a photo shows people. At Light a face can still be recognized (see `docs/review/decisions3/W29-softening-light-1to1-600.webp`). The rows that show more of the photo's own color make faces slightly easier to see. The Site photos manager asks, for each photo that shows people, whether they (or a parent or guardian) have agreed to its use. The owner decides on consent for each of the five photos.

## What it would need

- The manager's places, previews and people questions are as round 3 described for option a. What differs is the page header (`src/components/PageHero.tsx`), which would draw the photo behind its content and, for C9, a blurred rounded dark box the size of the title block (breadcrumb, title and line under it, 14 px wider and 9 px taller, blurred 8 px) and the light text shadow on those words.
- The scrim strength would be one number per photo and width, set by the same step-by-step measuring on the drawn header, or a fixed value that holds on any photo (the highest found for C9: 62 at 390 and 63 at 1280). The manager's own measured cover fits R3's even shade, not a scrim near the words.
- Tests would hold 4.5 to 1 on each page at 390, 640 and 1280 and the unchanged header height.

## Recommendation for W29: C9, a tight soft scrim behind the title block with a light text shadow

- It holds 4.5 to 1 on every line of every page at 390 and 1280 (lowest worst 5% is 4.5).
- It shows the most photo of any row that holds: 66 percent of the left third keeps at least half of its own color at 1280 (R3: none), and 52 percent on phones. The navy over the left third averages 26 percent, against R3's 66.
- It keeps R3's even look to the eye as one soft dark patch behind the words, not a box (C8a and C8b are the same idea with a looser scrim).
- Its weak spot is the worst single pixel (2.5 at both widths), lower than R3's 3.7 to 4.0, because a few light specks sit right beside the letters. The text shadow does part of the work, so it is the row most sensitive to the shadow being drawn. **C8a is the same without any text shadow** (60 percent shown, worst pixel 2.6 to 3.3) and is the choice if the owner would rather not rely on one.
- Not recommended: I4 as it is (fails everywhere), C2 and C3 (fail as asked), C1 (no gain on the left).
- If the owner wants I4's look, **C5** (I4's edge with the scrim) holds on every page and shows the clear left edge, at 17 percent of the left third.

## Not done

- No picture shows a real admin upload: the Site photos manager has no header place yet, so the photos are drawn straight from the repo's files.
- Widths between those named were not drawn or measured.
- Option b and option c were not redrawn this round.
- Nothing was checked against the people in these photos agreeing to their use.
