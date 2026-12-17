# Page header photos: softening options for privacy

Status: options only, nothing built. Pictures are in `docs/review/site-photos/`.

## What the pictures show

The same two headers (Scholastic and About, the photo band in `PageHero` from the earlier mock-up) with six treatments side by side and labelled:

- `options-scholastic-1280.png`, `options-about-1280.png`: the six headers stacked at 1280 pixels, light.
- `options-scholastic-390.png`, `options-about-390.png`: the six headers at phone width, three across, light.

**What the picture is:** a drawn stand-in, not a photograph and not a real person (`options-standin-scene.jpg`, made for this note: flat drawn figures with eyes, brows, nose and mouth at tables with boards). The site's own photos show real children, so none is used. A drawing is cleaner than a camera photo, so a real photo loses detail a little more slowly under the same blur: read the blur sizes below as a floor, and check any chosen level on a real photo in the Admin preview.

The treatments (sizes are CSS pixels at the size the header is drawn; the same blur is scaled with the file's width if it is baked in, see below):

| | Treatment | What it does to a face |
|---|---|---|
| A | Today's mock-up | Nothing: faces are plain |
| B | Soft blur, 2.5 px | Eyes and mouth soften; hair, skin tone and who is who are still clear |
| C | Stronger blur, 6 px | Features gone; shapes, hair colour and clothes remain; still reads as a room of people |
| D | Darker navy cover plus a 2 px blur | Faces fade into shadow; looks moody; the photo carries little life |
| E | Navy duotone plus a 2 px blur | Strongest "design" look; the photo becomes texture and no one is recognisable; least like a photograph |
| F | Graduated blur, 2 px at the top to 12 px at the bottom, plus fine grain | Back rows stay a little crisp, the front rows, where the biggest faces are, are heavily softened |

## My view of the options

- At phone width the faces in a header are tiny (about 10 pixels), so even A is hard to identify and B already hides them; the wide header, where faces are 30 to 60 pixels, is where the level matters. The pictures at 1280 are the ones to judge by.
- B alone does not do the job: people are still identifiable. C removes the features and still looks like a photograph. F is the best balance: it keeps the scene alive where it is far away and takes the features off the large faces in front. D and E hide faces mostly by hiding the photo, which defeats the point of having a photo.
- So: offer three levels, **Light (B), Medium (C), Strong (F)**, and leave D and E out. A page that also wants a darker look already has the dark cover the contrast measure adds.

## How it could be a per-photo choice in Admin

A **Privacy softening** select on each photo, beside the people checkbox: None, Light, Medium, Strong. When "This photo shows people" is ticked, the page suggests Medium and says why; it never forces a level. The choice is kept on the photo (`softening`), in the same row as the description and the focus point, and written to the log as "softening changed" (never the photo).

Two ways to apply it:

1. **CSS at display time.** The page puts `filter: blur(...)` on the photo. The stored file is the sharp one. Quick to build (about a quarter of a day) and the level can change later without re-uploading.
2. **Baked into the stored sizes at upload.** The browser blurs the picture before it makes the three sizes, so the sharp picture never reaches the site.

**I recommend baking it in.** The goal is that children are not easily identified. With the CSS way, the sharp file is still public: anyone who opens the picture's address (it is in the page's source and in the image's own context menu), or any other place that later uses the same photo (a share picture, a future gallery) gets the sharp version. A filter on the page makes it look private without making it private. Baking in means no sharp copy exists on the site, and the original stays on the admin's own computer.

How baking would work:

- The browser applies the blur while it draws each size onto the canvas (`ctx.filter = 'blur(Npx)'`), with N scaled to the size (`level × width ÷ 1280`) so a face looks equally soft at 640, 1024 and 1600. Safari before version 18 has no canvas filter, so the fallback is to draw the picture at a tenth of the size and back up again, which blurs in every browser. The picture is drawn a little larger than its frame so the edges do not go pale.
- The sizes are held in memory until Save, so changing the level re-bakes locally in a fraction of a second, and the preview shows exactly what will be stored. (Today a photo is uploaded as soon as it is added; this moves the upload to Save, which also stops abandoned uploads leaving files behind.)
- A blurred picture compresses much better, so the 200 KB budget gets easier (the 1600 size gets noticeably smaller; I have not measured by how much).
- Cost: about a day, and changing a level later means re-adding the photo. The page says so.
- The "Graduated" level is two canvases (light and heavy) and a gradient mask in the same step.

**Honest limit:** softening the header does not make a child unidentifiable to someone who already knows them or who finds the sharp photo elsewhere (Facebook, the club's own page). It stops the site itself from being the place where a face is plainly shown, and it is a good default for photos of children, but the people checkbox and the permission note remain the real control.

## How it meets the contrast measure (the hero, and any header)

The reading check measures the lightest 5% of the photo behind the words and stores the dark cover that keeps every colour of words at 5 to 1. That measurement already runs on the stored 640 file.

- **Baked in (recommended):** the measurement sees the softened picture, which is exactly what the page draws, so it stays exact with no change to the code. Blur trims the brightest specks, so the measured cover usually comes out a little lower (a window or a white shirt stops being a hard bright patch), which means a bit less darkening needed, never more. Nothing in the hero's cover, shades or tests changes.
- **CSS filter:** the measurement would be of the sharp picture while the page draws a blurred one. Using the sharp measure only ever over-darkens, so it is safe but not exact. Getting it exact needs the same filter applied on the canvas the measurement reads, which is the Safari problem again.
- **D and E (darker, tinted):** these change brightness, so they would need their own factor in the measure. They are not recommended, and the cover floor (never below the measured value for the unfiltered picture) should stay whatever tone is used.
- The hero's phone fade and shades are unchanged by any of this: they depend only on the stored cover.

## Open choice for the owner

Is **None** allowed for a photo that shows people, or should the page always apply at least Light? Allowing None keeps the site's current photos (group shots at events with permission) as they are; a minimum of Light or Medium for any photo marked as showing people is a one-line rule in the same form.
