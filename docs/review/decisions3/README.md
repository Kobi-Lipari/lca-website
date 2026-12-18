# Decision pictures, round 3: W29 redone

Pictures only for work list entry W29, redone after the owner's feedback on round 2 (`docs/review/decisions2/`). No product code, switch, test or setting is changed by this folder. W30 is not redrawn here; its pictures and facts stay in `docs/review/decisions2/`.

## What changed from round 2

1. **Less softening.** Round 2 used the Medium level (4.2 px at 1280), which made the photos too soft. Round 3 uses **Light: 1.4 px at 1280 wide, scaled with the width** (0.43 px at 390, 0.7 px at 640). Light is the least the repo allows when a photo shows people.
2. **A lighter shade, lowered only as far as 4.5 to 1 holds.** For each photo and crop, the shade was lowered step by step (one percent at a time) until the worst 5 percent of pixels behind every line of words just held 4.5 to 1, measured on the drawn header. The shade now lies between 61 and 71 percent navy (round 2 was at least 64 to 74 percent everywhere, and 76 percent at the left edge).
3. **Busier crops.** Each photo is cropped to the busiest part of the hall that fits the band, with the most people in it, not the far walls and ceilings.

## How to read these pictures

- **Every option picture is a mockup.** It is the real page of the current main branch, built with the repo's fixture data, with the photo drawn on top in the browser only. Nothing shown as an option exists on the site and none of it is built.
- The number in a file name is the page width in pixels: 390 is a phone, 640 a small tablet, 1280 a desktop. Pictures come in light and dark.
- The label over each picture says which photo file is used, the header height, the shade, and the measured contrast: **worst 5%** (the repo's own method) and **worst pixel**.

## The photos and crops

Only photos already in the repo are used: the five hall photos `src/assets/LCA_Slide_1.jpg` to `LCA_Slide_5.jpg` (the mockups use their 1600 wide copies in `src/assets/generated/`, the size the Site photos manager stores). `LCA_Slide_3` is the Home hero photo. Nothing else in the repo works for a wide band: the champion portraits are small and each is one named person, club photos are uploads not held in the repo, and the share picture has the logo on it.

The focus is the point of the photo kept in view, as percent across and percent down (the manager's own "focus point"). The header band is wide and short (about 1280 by 190 to 225), so it shows a slice of the photo.

| Option | Page | Photo | Focus (across, down) and zoom | What the band shows |
|---|---|---|---|---|
| a | Scholastic | `LCA_Slide_2` | 50, 50, none | Children at the white tables, the trophy table at the right |
| a | Membership | `LCA_Slide_1` | 50, 55, none | Rows of adult players at the long tables |
| a | Become a sponsor | `LCA_Slide_5` | 50, 58, none | The crowded middle of the hall between the columns |
| a | About LCA | `LCA_Slide_3` | 50, 50, none | Players across the hall, the front tables near |
| a | State champions | `LCA_Slide_4` | 50, 45, none | Children at tables and chairs in the middle of the room |
| b | Scholastic | `LCA_Slide_3` | 12, 56, 1.3 times | The left tables, close |
| b | Membership | `LCA_Slide_3` | 88, 52, 1.3 times | The right tables, close |
| b | Become a sponsor | `LCA_Slide_3` | 50, 42, 1.3 times | The busy middle distance in front of the windows |
| b | About LCA | `LCA_Slide_3` | 50, 50, none | The whole hall width, as on Home |
| b | State champions | `LCA_Slide_3` | 30, 40, 1.5 times | The left of the middle distance, close |
| c | Same photos and crops as a | | | Photo only from 640 px up, plain navy below |

Option b needs a zoom as well as a focus point to make the crops differ: at 1280 the full width of the photo is always shown otherwise, and on a phone a focus point barely moves it. The manager has neither a per-page focus nor a zoom today.

### Where the busiest part sits, and how the shade handles it

At 1280 the people run the full width of every band, including behind the title and the line under it on all five pages: the busiest part of each hall sits where the words are. So the shade is a left to right fade, as on Home: **one even strength from the left edge to 66 percent of the width** (past the end of the line under the title, which ends at about 64 percent on State champions, the longest), **then falling to 20 percent at the right edge**, Home's own value there. The strength of the even part is the one measured to hold 4.5 to 1 behind the words. The right third is therefore clearer than the left. From 601 to 900 px, and on a phone in options a and b, the words run edge to edge, so the shade is even across the band at the same strength (no fade; these headers are short, and a fade would put words on the clear part).

The line under the title uses Home's soft line color (`#CFD6E4`) in place of white at 60 percent, as Home does. Nothing else about the words changes.

One shade is kept per photo place (the strongest that any width needs), as the manager does, so a width that needed less is slightly over its minimum. The contrast table shows both.

## Pictures

| File | What it shows |
|---|---|
| `W29-today-390-light.webp`, `W29-today-390-dark.webp`, `W29-today-1280-light.webp`, `W29-today-1280-dark.webp` | The five headers today |
| `W29-a-390-light.webp`, `-dark`, `W29-a-1280-light.webp`, `-dark` | Option a, sheets |
| `W29-b-390-light.webp`, `-dark`, `W29-b-1280-light.webp`, `-dark` | Option b, sheets |
| `W29-c-390-light.webp`, `-dark`, `W29-c-1280-light.webp`, `-dark` | Option c, sheets (390 is plain navy, as today) |
| `W29-c-640-light.webp`, `W29-c-640-dark.webp` | Option c at 640, the first width where the photo shows |
| `W29-compare-<page>-1280.webp` and `W29-compare-<page>-390.webp`, for `scholastic`, `membership`, `sponsor`, `about`, `champions` | One page: today, a, b and c together (light) |
| `W29-softening-light-1to1-600.webp` | The Light softening at 1:1 pixels: a 600 px wide crop of the Scholastic header at 1280 px wide, first as the photo alone, then as drawn with the shade and the words. View it at 100 percent |
| `W29-home-reference-1280.webp`, `W29-home-reference-390.webp` | Home today, for reference |

## Header height, before and after

The photo and shade are drawn behind the existing content, so the header does not grow. It was measured in every picture: **no header changed height by any amount (0 px in all 100 measured header pictures).**

| Page | at 390 | at 640 | at 1280 |
|---|---|---|---|
| Scholastic | 223 px | 223 px | 200.5 px |
| Membership | 200.5 px | 200.5 px | 191 px |
| Become a sponsor | 214 px | 191 px | 191 px |
| About LCA | 202 px | 202 px | 202 px |
| State champions | 247 px | 224.5 px | 224.5 px |

Before and after are the same in every cell (read to the nearest quarter pixel and rounded here).

## Text contrast over the photo

Measured on the drawn header with every word hidden: for each line of words (trail, "Since 1915" mark, title, line under the title), the contrast of the word color against the pixels behind that line. **Worst 5%** is the contrast at the 5th percentile of those pixels (the repo's own method for Home photos, the one the 4.5 to 1 rule is held to). **Worst pixel** is the single weakest pixel behind any word. Words on a transparent color are blended over each pixel. Light and dark mode give the same numbers for the photo options, because the photo and the shade cover the ground. All numbers are "to 1".

"Shade to hold every pixel" is the shade that would make even the worst single pixel reach 4.5, found the same way, for the owner's information.

**Option a**

| Page | Shade used | Shade to hold every pixel | 390: worst 5% / worst pixel | 1280: worst 5% / worst pixel |
|---|---|---|---|---|
| Scholastic | 65% | 69% | 4.6 / 4.0 | 4.7 / 4.1 |
| Membership | 64% | 68% | 4.6 / 3.9 | 5.9 / 4.0 |
| Become a sponsor | 62% | 68% | 4.6 / 3.7 | 5.5 / 4.6 |
| About LCA | 69% | 71% | 4.7 / 4.3 | 4.5 / 4.3 |
| State champions | 67% | 69% | 4.5 / 4.3 | 5.0 / 4.5 |

**Option b**

| Page | Shade used | Shade to hold every pixel | 390: worst 5% / worst pixel | 1280: worst 5% / worst pixel |
|---|---|---|---|---|
| Scholastic | 65% | 69% | 4.5 / 4.1 | 5.3 / 4.5 |
| Membership | 65% | 68% | 4.6 / 4.2 | 5.2 / 4.3 |
| Become a sponsor | 65% | 68% | 4.6 / 4.2 | 4.5 / 4.4 |
| About LCA | 69% | 71% | 4.7 / 4.3 | 4.5 / 4.3 |
| State champions | 71% | 71% | 4.6 / 4.5 | 4.7 / 4.6 |

**Option c** (390 is plain navy, as today: 6.3 / 6.3 in light mode)

| Page | Shade used | Shade to hold every pixel | 640: worst 5% / worst pixel | 1280: worst 5% / worst pixel |
|---|---|---|---|---|
| Scholastic | 64% | 69% | 4.7 / 3.8 | 4.6 / 3.9 |
| Membership | 64% | 69% | 4.5 / 3.9 | 5.9 / 4.0 |
| Become a sponsor | 61% | 68% | 4.5 / 3.6 | 5.4 / 4.5 |
| About LCA | 69% | 71% | 5.1 / 4.5 | 4.5 / 4.3 |
| State champions | 64% | 68% | 4.6 / 4.0 | 4.5 / 4.1 |

**Reading the numbers honestly.** Every line holds 4.5 to 1 at the worst 5 percent of pixels (the lowest in any option is 4.50, with option a at 4.54 and option b at 4.53), which is the rule as the repo measures it. The worst single pixel is lower, 3.6 to 4.6, in most headers: a few pixels at the edge of a letter fall under 4.5 where a bright patch of the photo sits right behind it. To hold every pixel at 4.5, the shade would be 68 to 71 percent instead of 61 to 71, up to seven points more, which changes little to the eye. Today's plain headers measure 6.3 at the worst (light mode), the line under the title in white at 60 percent.

## Privacy note

Every one of these photos shows people, and some show children, now close up. The repo's rule for a photo that shows people is **Light softening at minimum**, and the Site photos manager asks, for each such photo, whether the people in it (or a parent or guardian) have agreed to its use. Light is what these pictures use, and the 1:1 picture shows how little it hides: at this level a face can still be recognized. Option b zooms in (1.3 to 1.5 times), so its faces are larger than in a and c. The owner decides on consent, for every photo used. Option b means one photo and one such decision, option a five, and option c leaves the phone headers without any photo.

## What the Site photos manager would need

As it stands today (`docs/site-photos.md`, `domain/settings/sitePhotos.ts`):

- **Today there is one place, "Home top" (`homeTop`).** It takes up to five photos, draws them behind words, and measures its cover from the crops the Home hero shows (1280 by 560 and 390 by 330). The page headers are listed in the doc as "not done yet".
- **It cannot reuse the Home place as it is.** Its cover is measured for Home's crops. A header band is far wider and shorter (about 1280 by 200), so a photo needs its own cover measured for the header crop and the header's lower shade. A photo already chosen for Home could be offered in the header place's list so it is stored once, but that is a new feature.
- **Option a** needs five new named places (Scholastic, Membership, Become a sponsor, About LCA, State champions), each one decorative photo with its own people question, softening level and permission note, and previews of a 1280 by 200 band and a 390 by 220 band.
- **Option b** needs one new place, "Page headers", holding one photo, with a focus point for each page (five, not one) and a zoom for each page. The manager has no zoom today.
- **Option c** needs the same places as a (or the shared one of b) plus a rule in the header that draws the photo from 640 px up only and does not ask for the file on phones.
- **In all three:** `PageHero` (`src/components/PageHero.tsx`) reads its page's place, draws `SitePhotoImage` behind its content, and builds its shade with the manager's cover rule using a header list of stops (even to 66 percent, then falling to 20 percent); a switch that ships off (something like `headerPhotos`, on top of `sitePhotos`); tests for the 4.5 to 1 rule on each page at 390, 640 and 1280 in light and dark, the unchanged header height, and the manager page; and an upload of each chosen photo into the manager, since the repo's photos are build files, not uploads.
- **One decision for the manager's measurement:** the manager keeps one cover per photo and measures the lightest 5 percent of the crop. These mockups found the lowest shade by measuring the drawn words instead, which is stricter about the words and looser about the rest of the photo. If the owner wants every pixel to hold 4.5, the cover target in the manager would be raised (its own target is 5.0 for the words' lightest 5 percent).

## Recommendation for W29: option b

Choose **b**, one shared photo with a different crop on each page.

- With the busy part of the hall in the band and Light softening, the five crops of one photo now read as five different pictures of the same room, and the headers feel related.
- It is one upload, one people question to answer, one softening decision and one cover to maintain, where a is five of each. That matters most because every photo shows people close up.
- All three options keep every header at the same height and hold 4.5 to 1 at the worst 5 percent of pixels, so safety does not separate them.
- The price: the manager needs a per-page focus point and a zoom, and the zoomed crops show faces larger than a and c. If the owner would rather not add zoom, **option c** is the fallback: phones stay plain navy (no photo to download, no faces on phone headers), and wide screens get the photos.

## Not done

- No picture shows a real admin upload: the Site photos manager has no header place, so the photos are drawn straight from the repo's files.
- Widths between those named (for example 900 px, where Home's shade changes) were not drawn or measured. Option b at 640 was not drawn.
- Nothing was checked with the owner's real choice of photos, and none of the five hall photos was checked against the people in it agreeing.
