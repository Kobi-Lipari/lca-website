# Page header photos with real photos: Light blur, as it would be baked

Status: a mock-up only; nothing is built into the product. The pictures are in `docs/review/site-photos/`:

- `real-headers-1280.png`: four headers at 1280 pixels, light, in this order: Scholastic (Light blur), Scholastic (**no blur**, for comparison only), About, Tournaments, Clubs.
- `real-headers-390.png`: the same five at a phone's width, light.
- `real-headers-390-dark.png`: Scholastic with Light blur at 390, dark.

## How they were made

- The headers are the site's real `PageHero` (the seal plate, the trail, the title and the description, in the type and spacing the site uses), laid over a photo, with the page's own words: Scholastic, "About LCA" with "The Louisiana Chess Association", Tournaments and Clubs (the Clubs header is its compact, wide form, as the directory draws it). The Tournaments filter bar and the Clubs statistics are left out. The only change to `PageHero` is a transparent ground so the photo shows through, which is what a photo option would do.
- Each photo is **baked by the same code the Admin page uses** (`preparePhotoFile` at Light: a blur of 2.5 pixels at the 1280 display size, scaled to the 1600 pixel file, and 1024 for the phone), with the cover measured the same way (`coverFor`) and applied through `coverGradient`. Nothing here is a CSS filter.
- The label above each header is written from what was measured on that very header.

## Photos used

All five are real LCA photographs already in the repository (`src/assets/`), the site's own hero slides. Only `LCA_Slide_3.jpg` is drawn on a live page today (the home hero); `LCA_Slide_1.jpg` is the older still hero's picture, and `LCA_Slide_2.jpg`, `_4` and `_5` are in the repository with their sized copies but no page draws them now. So "public" holds for the hero photo and, as files, for the rest. The photos of individual champions under `public/champions/` are single portraits and were not used.

| Header | Photo | Why |
|---|---|---|
| Scholastic | `LCA_Slide_2.jpg`, a children's tournament | The right subject, and the hardest photo here (below) |
| About | `LCA_Slide_3.jpg`, the hall (the live hero photo) | Wide, many small faces, reads as "the association" |
| Tournaments | `LCA_Slide_5.jpg`, an adult event hall | Big room, small faces, bright ceiling kept out of the crop |
| Clubs | `LCA_Slide_1.jpg`, a wood-panelled room, adults | Club-night feel; two large faces at lower left stay softened |

`LCA_Slide_4.jpg` (a wide strip with two children's faces very large in the front) was left out: it is the poorest fit, faces far too large for a header, and Light blur would not be enough for it.

## What was measured

"Lowest text contrast" is the faintest line of words in the header, with each line's true colour: the description is white at 60% over the navy, so it is the weakest, and it is what each label reports. It is read from a screenshot taken with the words hidden, on the lightest 5% of the pixels behind each line (the words' own shadow is not counted). The site needs 4.5 to 1.

| Header | Photo's lightest 5% (in the header crop) | Dark cover stored | Band height at 1280 | Lowest contrast at 1280 | Band height at 390 | Lowest contrast at 390 |
|---|---|---|---|---|---|---|
| Scholastic, Light | 65% light | 69% | 201 px | 5.7 to 1 | 223 px | 5.1 to 1 (dark: 6.8) |
| Scholastic, no blur | 70% | 71% | 201 px | 5.7 to 1 | 223 px | 5.1 to 1 |
| About | 68% | 70% | 191 px | 6.4 to 1 | 178 px | 5.5 to 1 |
| Tournaments | 62% | 69% | 191 px | 6.3 to 1 | 201 px | 5.5 to 1 |
| Clubs | 68% | 70% | 175 px | 6.6 to 1 | 142 px | 5.4 to 1 |

Every line of every header is above 4.5 to 1, the weakest at 5.1. The title and the trail are well above that: at 1280 the trail, the faintest of the two, is over 10 to 1, and at 390 it is at least 6.4 to 1. The heights are what `PageHero` makes of its own padding, title and description (a long description makes Scholastic the tallest); the photo does not change them. The cover is measured over the photo as each header crops it at several band heights, not just the one shown, so the figure is conservative.

Two things I fixed in my own measuring on the way, so the numbers above can be trusted: the phone's fixed tab bar sat over the headers in the screenshots, and the words fade out over a fraction of a second when hidden, which left a ghost of them in an early reading. Both are handled.

## What to look at

- **The comparison (rows 1 and 2 at 1280).** In the no-blur row the children at the right are plainly identifiable. In the Light row the same faces are soft: you can tell people are there, how many, and the colour of their shirts, but not who they are. Light is enough here for a face about 45 pixels across in the header; the large faces in a close photo (as in `LCA_Slide_4.jpg`, or the front child of `LCA_Slide_2.jpg`) would want Medium.
- **At 390** the same blur is scaled down with the picture (about 0.8 pixel at the size shown), because the faces are scaled down too, about 15 pixels across: they are soft by the same proportion, and at that size they are hard to tell even with no blur. The band is darker on a phone because the words fill the whole header, so the photo is mostly texture there.
- **Which photo for which page:** the topic match is best for Scholastic (`_2`) and it is also the photo with the biggest faces, so for Scholastic I would pick a crop with the children farther back, or Medium. About, Tournaments and Clubs are comfortable with Light.
- **Brightness:** none is too bright. The hall photo's windows and the ceiling lights of `_5` and `_3` are the lightest parts (62 to 68% light), which the cover handles; a snowy or sunlit photo would push the cover toward its 75% ceiling and the header toward a dark navy.
