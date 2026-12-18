# Decision pictures, round 4: more of the photo's own color behind the title

Pictures only for work list entry W29. The owner chose **option a** (a different photo per page behind the page header), with Light softening and the busiest crops of round 3 (`docs/review/decisions3/`). This round asks one thing: let more of the photo's original color show on the left, where the title words sit, instead of a navy shade that is heaviest there. No product code, switch, test or setting is changed by this folder.

## How to read these pictures

- **Every picture is a mockup.** It is the real page of the current main branch, built with the repo's fixture data, with the photo and shade drawn on top in the browser only. Nothing shown exists on the site and none of it is built.
- Same five pages: Scholastic, Membership, Become a sponsor, About LCA, State champions, at 390 and 1280, in light and dark.
- The photo and crop of each page are exactly round 3's option a: Scholastic `LCA_Slide_2` (focus 50 across, 50 down), Membership `LCA_Slide_1` (50, 55), Become a sponsor `LCA_Slide_5` (50, 58), About LCA `LCA_Slide_3` (50, 50), State champions `LCA_Slide_4` (50, 45), all in `src/assets/`. **Light softening** throughout: a 1.4 px blur at 1280 wide, scaled with the width (0.43 px at 390).
- The line under the title keeps Home's soft line color (`#CFD6E4`), as in rounds 2 and 3.
- **No header changed height by any amount** (0 px in all 180 measured headers).

## What the numbers say first

To keep a word at 4.5 to 1, the pixels directly behind the letters have to be about as dark as before, whatever way they are darkened. Round 3's shade was already lowered to the least that holds (62 to 69 percent navy behind the words). So the gain in these iterations is not weaker navy behind the words. It is that the navy now **stays close to the words** and lets go of the rest of the header: the left edge, the strip above and below the title block, and the space between and to the right of the lines. The one place where the navy directly behind the words also comes down is Membership and Become a sponsor at 1280 (about 52 percent instead of 63), because their photos are darker behind the title.

## Measuring

Measured on the drawn header with every word hidden (the shade, panel and text shadow stay): for each line of words, the contrast of the word color against the pixels behind that line. **Worst 5%** is the contrast at the 5th percentile of those pixels (the repo's own method, which the 4.5 to 1 rule is held to). **Worst pixel** is the single weakest pixel in any word's box. For the lines, the four kinds are the breadcrumb, the "Since 1915" mark (on About LCA and State champions), the title and the small line under the title. Each iteration's one strength was lowered, one percent at a time, until the worst 5% just held 4.5 to 1 on every kind of line, for each page at each width separately (a phone and a desktop each get their own number, as a header style sheet could give them).

## The iterations

| # | What it draws |
|---|---|
| **R3** | Round 3 option a, for comparison: an even shade to 66 percent of the width, then falling to 20 percent at the right edge (even across the header below 901 px) |
| **I1** | A gentler fade, 45 percent navy at the left edge falling to 20 percent at the right, plus a soft rounded dark scrim only behind the title block (the breadcrumb, title and line under it taken together, blurred at the edge), its strength lowered to the least that holds |
| **I2** | The photo at full color, with a thin rounded navy panel behind the words and a light text shadow |
| **I3** | The photo at full color across the whole header, a navy strip along the bottom edge (the lower 42 percent fading from nothing to 82 percent), and a strong text shadow: fixed, as asked |
| **I3b** | I3 with the text shadow built up layer by layer until it holds, or as far as 14 layers |
| **I4** | Navy only at the very left edge, 85 percent falling to nothing by a third of the width: fixed, as asked |
| **I4b** | I4 held at full strength up to the title block, then the fall stretched as far as needed (up to the full width) |
| **I4c** | Closest to I4 that holds on every page: an even shade to the end of the words (66 percent of the width), then falling to nothing at the right edge (R3 falls to 20 percent there) |
| **I5** | My own idea: the photo at full color with a soft rounded pill of navy behind each line of words, one pill per line, and a light text shadow |

I4 asks for the title block placed over the shade at the left. The block cannot be moved without changing the header's height (a narrower line under the title wraps to more lines), so I4 keeps the words where they are.

### Which hold 4.5 to 1 on every line

Lowest worst 5% found on any page, by kind of line (light mode; dark is the same, see below):

| | at 390: breadcrumb / mark / title / line under title | at 1280: breadcrumb / mark / title / line under title | Holds on every line of every page? |
|---|---|---|---|
| R3 | 4.8 / 4.5 / 6.6 / 4.6 | 5.5 / 4.5 / 6.5 / 4.7 | Yes, 390 and 1280 |
| **I1** | 4.8 / 4.6 / 6.1 / 4.5 | 4.7 / 4.5 / 4.6 / 4.5 | **Yes, 390 and 1280** |
| **I2** | 4.9 / 4.5 / 6.7 / 4.5 | 4.7 / 4.5 / 4.5 / 4.5 | **Yes, 390 and 1280** |
| I3 | 1.4 / 1.5 / 1.8 / 1.6 | 1.7 / 1.5 / 1.6 / 1.7 | **No, nowhere.** Every line is far under (1.4 to 1.8): a bottom strip is nowhere near the words and a text shadow alone cannot carry white words over a bright photo |
| I3b | 4.6 / 4.5 / 4.5 / 4.9 | 5.4 / 5.5 / 3.0 / 5.1 | 390: yes. 1280: **no on 3 of 5 pages** (Membership, Become a sponsor, State champions: the title stays at 3.0 even with 14 layers). The nearest that holds is Scholastic and About LCA at 7 and 12 layers |
| I4 | 1.0 / 1.2 / 1.4 / 1.1 | 1.5 / 1.4 / 1.4 / 1.0 | **No, nowhere.** The words lie mostly where the shade is already gone |
| I4b | 3.3 / 2.5 / 2.8 / 2.2 | 7.2 / 4.6 / 6.2 / 3.0 | 390: **no on any page.** 1280: holds on 3 of 5 (Membership with the fall ending at 70 percent of the width, Become a sponsor 71, About LCA 65); Scholastic and State champions still fall short (the line under the title at about 3.0) even at the full width |
| **I4c** | 4.8 / 4.5 / 6.5 / 4.5 | 4.6 / 4.5 / 4.6 / 4.5 | **Yes**, but on a phone State champions needs 91 percent, because the words run edge to edge and a fall to nothing leaves the right end bare |
| **I5** | 4.6 / 4.5 / 7.0 / 4.5 | 4.5 / 4.5 / 5.6 / 4.5 | **Yes, 390 and 1280** |

So **I1, I2, I4c and I5 hold 4.5 to 1 for every line of words on every page at both widths**. I3 and I4, as specified, cannot hold. The closest that does hold are I3b (390 only, plus two pages at 1280), I4b (three pages at 1280 only), and I4c.

### Worst single pixel

The worst single pixel is lower than the worst 5%: I1 2.5 to 3.4 (R3 3.7 to 4.0), I2 2.7 to 3.4, I4c 1.3 to 2.8, I5 2.4 to 2.5. The shade is lower beside the letters, so a few light specks of the photo sit right next to a letter edge. The shadow iterations (I3b) read 1.2 at the worst pixel because shadow lies around the letters, not across the box. To hold every pixel at 4.5, the strength would be higher (the right-hand columns below): I1's scrim would need 39 to 58 percent, I2's panel 61 to 71 percent and I5's pills 86 to 93 percent, which for I2 and I5 is as dark as round 3's shade, so little is gained.

### Strength found, per page (390 / 1280)

`*` means the target could not be reached at the limit shown.

| Page | R3 shade | I1 scrim | I1 scrim to hold every pixel | I2 panel | I2 panel to hold every pixel | I4c strength | I5 pill | I5 pill to hold every pixel |
|---|---|---|---|---|---|---|---|---|
| Scholastic | 65% | 47% / 44% | 58% / 52% | 61% / 62% | 69% / 68% | 68% / 64% | 63% / 70% | 87% / 89% |
| Membership | 64% | 46% / 25% | 57% / 54% | 61% / 52% | 68% / 68% | 66% / 53% | 65% / 60% | 90% / 90% |
| Become a sponsor | 62% | 40% / 26% | 54% / 39% | 59% / 52% | 68% / 61% | 63% / 54% | 69% / 55% | 93% / 86% |
| About LCA | 69% | 52% / 49% | 56% / 52% | 65% / 67% | 70% / 71% | 67% / 69% | 78% / 70% | 93% / 90% |
| State champions | 67% | 52% / 44% | 57% / 49% | 65% / 62% | 69% / 67% | 91% / 64% | 76% / 68% | 91% / 88% |

I3b: 8 / 7 layers (Scholastic), 6 / 14* (Membership), 9 / 14* (Become a sponsor), 9 / 12 (About LCA), 13 / 14* (State champions). I4b, the end of the fall as a share of the width: 100* / 100* (Scholastic), 100* / 70 (Membership), 100* / 71 (Become a sponsor), 100* / 65 (About LCA), 100* / 100* (State champions).

Navy over the photo behind the words themselves, about (middle of the title block, 1280): R3 62 to 69 percent; I1 51 to 67 (Membership 51, Become a sponsor 52, the other three 63 to 67); I2 52 to 67; I4c 53 to 69; I5 55 to 70. At 390 they range 59 to 78 (I4c State champions 91).

## Phones

I kept the same ideas on the phone, with a number of its own. On a 390 wide header the title block (the breadcrumb, title and line under it) covers most of the band and the words run nearly edge to edge, so the scrim, panel or pills there cover most of the header anyway and the gain is smaller than at 1280. R3's phone shade is even across the band. I1, I2 and I5 hold on every phone header. **I4b fails on every phone page, and I4c needs 91 percent on State champions at 390**, because a fall to nothing leaves the right end of the line under the title bare. If the owner would rather not have any of that on phones, option c's plain navy below 640 px (round 3) remains available; I did not redraw it here.

## Dark mode

None of these looks different in dark. The photo is opaque and sits over the header's ground, so the dark ground never shows through, and the shade, scrim, panel and shadow are the same navy in both. The words are white in both. I compared the light and dark pictures pixel by pixel across the header: the largest difference in any picture is 0.01 percent of its pixels (the site's own antialiasing). The dark pictures are included, so the owner can see for themselves.

## Pictures

| File | What it shows |
|---|---|
| `W29-iterations-<page>-1280-light.webp` and `-dark`, for `scholastic`, `membership`, `sponsor`, `about`, `champions` | One page at 1280, the nine rows one under the other (R3, I1, I2, I3, I3b, I4, I4b, I4c, I5). The label over each row gives the strength, header height, worst 5%, worst pixel and whether every line holds 4.5 to 1 |
| `W29-iterations-<page>-390-light.webp` and `-dark` | The same page at 390, the nine in a grid of three by three |
| `W29-recommended-I1-1280-light.webp`, `W29-recommended-I1-390-light.webp` | The recommended iteration, I1, on all five pages |

## Privacy note

Every one of these photos shows people, now close up and at the Light level of softening, which is the repo's least when a photo shows people. At Light a face can still be recognized (see `docs/review/decisions3/W29-softening-light-1to1-600.webp`). More of the photo's own color showing makes faces slightly easier to see, not harder. The Site photos manager asks, for each photo that shows people, whether they (or a parent or guardian) have agreed to its use. The owner decides on consent for each of the five photos.

## What the Site photos manager and the header would need

- Nothing new in the manager's places from this round: they are as round 3 described for option a (five header places, one photo each, with the people question and softening). What differs is the shade rule in the page header (`src/components/PageHero.tsx`). The manager's measured cover (the lightest 5 percent of the crop) fits R3's even shade; I1 needs its own measurement, because it darkens only near the words.
- **I1** in the header would be: a left to right fade (45 percent to 20 percent) behind the content, and a blurred rounded dark box on the title block drawn by the page header itself (a box the size of the column of breadcrumb, title and line, blurred about 16 px, 36 px wider and 22 px taller than the words). The scrim strength would be one number for each photo, which the manager could keep with the photo (25 to 52 percent in these pictures), set by the same step-by-step measuring on the drawn header, or by a fixed value that is safe for any photo (the highest found: 49 percent at 1280 and 52 at 390).
- The tests would hold 4.5 to 1 on each page at 390, 640 and 1280 as for round 3, and the unchanged header height.

## Recommendation for W29: I1, the gentler fade with a soft scrim behind the title block

- It holds 4.5 to 1 on every line of every page at both widths (lowest worst 5% is 4.50).
- It gives the most of the photo's own color for what it costs: the left edge is 45 percent navy where R3 is 62 to 69, the strip above, below and beside the title block lets the photo show, and behind the words themselves the navy comes down to about 51 percent on Membership and Become a sponsor. The scrim has no hard edge, so it does not read as a box, which is what I2 does.
- It keeps every word on the page's own text color and size, and the header does not change height.
- Its weak spot is the same as the others': the worst single pixel is lower (2.5 at 1280), because of a few light specks beside letters. If the owner wants even that to hold 4.5 to 1, I1 still needs only 39 to 58 percent scrim, so it stays the lightest of the options that hold.
- Runners up: **I5** (a soft pill behind each line) holds too and shows the photo between the lines, but needs about the same navy as R3 behind the words and reads as dark bands. **I2** (thin panel) holds but looks like a box. I3 and I4 cannot hold as drawn.

## Not done

- No picture shows a real admin upload: the Site photos manager has no header place yet, so the photos are drawn straight from the repo's files.
- Widths between those named were not drawn or measured.
- Option b and option c were not redrawn this round.
- Nothing was checked against the people in these photos agreeing to their use.
