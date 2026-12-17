# Page header photos: blur strengths between none and Light

Status: a mock-up only; nothing is changed in the product. The Light level in the Admin page is still 2.5 pixels at the 1280 display size, and Medium is still 6.

The owner found Light (2.5 px) too blurry and asked for something between Light and no blur. These pictures show six strengths on the same real photos and the same `PageHero` as the earlier set (`site-photos-real-headers.md`). Each photo is baked by the Admin page's own code (`preparePhotoFile`), with the strength set to the value shown, and the cover is measured the same way (`coverFor`, `coverGradient`). The blur is given at the 1280 display size and scaled to the file, as in the product.

## The pictures (`docs/review/site-photos/`)

1. `blur-strengths-scholastic-1280.png`: the Scholastic header at 1280, six strengths stacked and labelled: no blur, 0.8, 1.2, 1.6, 2.0 and 2.5 px (today's Light).
2. `blur-strengths-faces-with-cover.png`: the children at the right of that header, the same spot at each strength, enlarged twice, side by side, as the visitor sees it (with the dark cover).
3. `blur-strengths-faces-bare.png`: the same spot without the dark cover. This is the hardest case for telling someone apart, so it is the fairer test of identifiability.
4. `blur-strengths-about-tournaments-1280.png`: About and Tournaments headers at 1280, at 1.2 and 1.6 px.
5. `blur-strengths-scholastic-390.png`: Scholastic at 390 wide, at no blur, 1.2 and 1.6 px.

## What the cover measures at each strength

The cover barely moves with the blur. "Lowest text contrast" is the faintest line of words (the description), read the same way as before; the site needs 4.5 to 1.

| Strength | Scholastic 1280: contrast | Dark cover | Scholastic 390: contrast | Dark cover |
|---|---|---|---|---|
| no blur | 5.7 | 71% | 5.1 | 71% |
| 0.8 px | 5.7 | 71% | not shown | |
| 1.2 px | 5.7 | 71% | 5.1 | 71% |
| 1.6 px | 5.7 | 69% | 5.1 | 69% |
| 2.0 px | 5.7 | 69% | not shown | |
| 2.5 px | 5.7 | 69% | not shown | |

About (`LCA_Slide_3.jpg`): 6.2 to 1 and 71% cover at 1.2 px; 6.3 to 1 and 70% at 1.6 px. Tournaments (`LCA_Slide_5.jpg`): 6.2 to 1 and 70% at 1.2 px; 6.3 to 1 and 69% at 1.6 px. All are above 4.5, and the cover differs by at most two points between strengths, because a softer picture has slightly fewer bright specks and so needs a little less cover.

## Which strength

**1.6 px** is the in-between value to use.

- At 0.8 and 1.2 px the faces still carry their features. On the bare crop the boy at the left still shows his glasses, the line of his mouth and his eyes, and the two boys at the right keep their hair and ear detail. That is only a little softer than the original, and a parent would still recognise their child.
- At 1.6 px the features are gone: no eyes, glasses or mouths, only head shape, hair colour and clothing remain. That is the point at which a face stops being identifiable, yet the room still reads as children at a chess tournament, with the tables, boards and chairs clearly visible.
- At 2.0 and 2.5 px the gain in privacy is small (the features were already gone at 1.6), while the picture turns to mush: the boards and tables lose their shape too. So Light at 2.5 is blurrier than it needs to be, which matches the owner's reaction.
- The text contrast and the cover are the same at every strength, so this choice costs nothing in readability.

If the owner would rather keep a little more detail and accept that some faces stay faintly recognisable, 1.2 px is the next step, but I would not go below that for photos that show children.

## What changes once a value is picked

Only the Light value changes in the Admin page (`SOFTENING_BLUR.light`), and Medium moves to a matching step, three times Light (4.8 px for 1.6). That is a small change on a new branch from main. It is not made yet.
