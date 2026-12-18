# Site photos

An Admin page, `/admin/site-photos`, where the photos the site shows in named places are chosen without a code change. Built behind the `sitePhotos` switch, which ships off.

## Turning it on

Two lines, in the same change, held equal by `test/unit/site-settings-switch.test.ts`:

- `sitePhotos: true` in `src/lib/features.ts`
- `SITE_PHOTOS_ON = true` in `functions/utils/siteSettingsSwitch.ts`

It also needs `siteSettings` on (it is). There is no migration: a place is one row of `site_settings`, key `photos.<place>`. There is no new bucket: files go in the club logos' bucket under `site-photos/`.

With the switch off every route answers 404, nothing reads a row, and every page draws its built-in picture.

## Who

An LCA admin, the holder of the President seat and the holder of the Media manager seat, each with the second sign-in step (`requireSitePhotosManager`, the seats read again at each request). The two seat holders reach the page from a row in My LCA's Your tools; an LCA admin also has a row in the Admin sidebar's Site group.

## The places

A place is one entry of `SITE_PHOTO_SLOTS` in `domain/settings/sitePhotos.ts`: its name, where it shows, whether it sits behind words (then the picture is drawn with empty alt text and hidden from a screen reader), how many photos it takes, and the two crops the preview draws. Today there is one, `homeTop`, the top of the home page.

For each photo an admin gives a description (required, kept for every photo), a focus point, a privacy softening (below), both boxes ("the people in it have agreed to its use", asked only when the photo shows people, and "we have the right to use it"), and an optional note on where the permission is kept. A place with several photos has a "Show in random order" switch: on, each page load shows a random photo; off, the first in the list shows and the order says which.

## How a photo is stored and served

- The browser makes three sizes (640, 1024 and 1600 wide, WebP where it can write it, JPEG where it cannot, each aimed at 200 KB), with the privacy softening baked in, which drops camera and location details, and measures the photo from those sizes. The sizes are held in memory, the preview and the picture to click on are those held sizes, and **nothing is sent until Save**: then the three sizes go up and the place is saved. The file the admin chose is never sent, and a failed save takes back what it sent.
- `POST /api/admin/site-photos/files` takes one size. The server reads the bytes (a JPEG or a WebP of the width asked for, at most 400 KB), takes out the EXIF, XMP, IPTC and comment segments by walking the file, and stores it as `site-photos/<random id>-<width>.<webp or jpg>`.
- `PUT /api/admin/site-photos` saves a place whole (or `null` to put the built-in picture back) with its log row in one batch, and deletes the files it stops using. The log carries the change in words, never a description or a permission note.
- `GET /api/site-photos/<id>-<width>.<ext>` serves a file with its own type, `nosniff` and a year's cache (the id is random, so a file never changes).
- `GET /api/site-photos` answers what a page may read: ids, sizes, descriptions, focus points and cover strengths. Not who added a photo, the note or the boxes.
- For `/`, `functions/index.ts` picks the photo once for the request and writes its preload and a JSON note (`site-photos-note`) into the head, so the first draw already has it and the browser has fetched the same files. The page is then `private, no-cache`, so no visitor is given a page picked for another.

## Privacy softening

Each photo has a **Privacy softening** of None, Light or Medium. It is a blur baked into the stored sizes (not a CSS filter), so the sharp picture never reaches the site and is not served at any address; the original stays on the admin's computer.

- Light is a blur of 1.4 pixels and Medium of 4.2 (three times Light), at the width the picture is shown at (1280), scaled with each stored size (`blurFor`: 0.7 and 2.1 at 640, 1.4 and 4.2 at 1280, 1.75 and 5.25 at 1600) so a face is equally soft at every size. The browser draws each size through the canvas filter, a little larger than the frame so the edges do not go pale (the filter draws nothing under about a pixel, so a blur that small, such as Light on the 640 size at 0.7, is drawn on a canvas made larger and drawn back down); a browser with no canvas filter (Safari before 18) draws the picture at a fraction of the size and back up, which blurs too (`drawSoftened`).
- A photo with no people starts at None. Ticking "This photo shows people" sets Light and the select can no longer be None (the option is disabled and the words say nobody can turn it off); unticking returns to None unless a level was chosen by hand. Changing the level makes the three sizes again from the held file, and the preview and measurement follow.
- The rule is `softeningAllowed` in `domain/settings/sitePhotos.ts`, which `cleanPhoto` applies on the server as well: a photo that shows people and says None is refused in plain words for an LCA admin and for the two seat holders alike. **The server cannot see whether the pixels were really blurred**; it holds the claim, and the form makes the file match it.
- A photo already on the site cannot change its level (its sizes are baked): the select is disabled and the words say to use Replace photo. Ticking "shows people" on one saved without softening is refused with those words.
- The level is kept on the photo, is not in the public answer, and a change of it is logged as "softening changed" with no content.
- Blur takes away the brightest specks and the fine detail, so the measured cover usually comes out a little lower, never higher, and files are smaller. The measurement reads the held 640 file (and the stored one for a photo already on the site), so it is exact.

## Words stay readable on any photo

The words sit directly on the photo, so the shade over it is measured per photo. At upload, and again when the focus point moves, the browser takes the part of a small copy of the photo that the wide screen and the phone show, finds the luminance of its lightest 5%, and stores the weakest dark cover that gives every colour of words (white, the soft white, the line colour and the gold label) at least 5.0 to 1 (`coverFor`, never under 0.5 and never over 0.95). The page raises each stop of its own shade to that cover (`coverGradient`), so the result is the stronger of the two at every point. A photo with no usable measurement is drawn with 0.75, which keeps the gold label over 4.5 to 1 on a pure white photo.

## Fallback

A place with no photo, a failed request, a missing file and an image that will not load all draw the built-in picture. A removed photo leaves the answer within a minute; a page that still names it draws the built-in picture when the file is not found.

## Tests

- `test/unit/site-photos-domain.test.ts` (including the softening rules), `site-photo-measure.test.ts`, `site-photos-hook.test.tsx`, `site-photos-tools.test.ts`
- `test/integration/contracts/site-photos.test.ts` (routes, guards, files, saves, log) and `test/integration/home-site-photo.test.ts` (the head of `/`)
- `test/a11y/admin-site-photos.spec.ts` (axe at 1280 and 390, light and dark, 44 pixel targets, keyboard focus sliders, the people question, refusals, nothing sent until Save, the softening defaults and rules, the sent sizes softer for Light and Medium and never the chosen file, the fallback with no canvas filter), on the fixture at `/__fixtures/admin-site-photos`

## The home hero

`HomeTopV2` (`src/components/home/HomeHero.tsx`) reads `useSitePhoto('homeTop')`. With a photo chosen it draws `SitePhotoImage` (empty alt, hidden from a screen reader, the focus point as its crop, no filter) in place of the hall photo, and builds each shade through `coverGradient` from the stops in `heroLook.ts` (`HERO_*_STOPS`, held equal to the gradients they restate by `test/unit/home-hero-site-photo.test.tsx`): the side shade, the tablet shade, the phone's fade (its clear top, which has no words, keeps its own strength, and it still ends on the ground's own colour), the Next up panel's glass and the trust strip. Each is the stronger of the page's own and the photo's cover, so a photo can only make the shade stronger. With no photo chosen, or the switch off, the page draws the built-in photo exactly as before.

`test/a11y/home-site-photo.spec.ts` renders a pure white, a pure black and a check photo through the hero at 390, 900 and 1280 pixels, light and dark, and measures every line of words against a screenshot taken with the words hidden; it needs 4.5 to 1 (and a control shows the same measurement fails a white photo given the weakest cover).

## The built-in photo's preload

`functions/index.ts` preloads the hero picture the build draws, in every rung, without reading the calendar. The build writes `hero-preload.json` with the files and the `sizes` of that hero (`heroPictureInBuild` in `vite.config.ts`, which reads the switches the way the site does, and is held equal to the real ones for a list of builds by `test/unit/hero-preload.test.ts`): the site as shipped draws the new top (`HomeTopV2`), whose picture is the hall photo, slide 3, from its 640 and 1024 pixel AVIF files at `sizes="100vw"`; a build with the new top off, such as the accessibility build that holds `homeV2` off, draws the older still hero and is preloaded for slide 1 at all three widths with that hero's `sizes`. The preload used to name slide 1 with other sizes whatever the page drew.

## Not done yet

- The share picture and the page headers (a photo band in `PageHero`) are not places yet.
