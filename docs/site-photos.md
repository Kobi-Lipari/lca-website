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

For each photo an admin gives a description (required, kept for every photo), a focus point, both boxes ("the people in it have agreed to its use", asked only when the photo shows people, and "we have the right to use it"), and an optional note on where the permission is kept. A place with several photos has a "Show in random order" switch: on, each page load shows a random photo; off, the first in the list shows and the order says which.

## How a photo is stored and served

- The browser makes three sizes (640, 1024 and 1600 wide, WebP where it can write it, JPEG where it cannot, each aimed at 200 KB), which drops camera and location details, and measures the photo.
- `POST /api/admin/site-photos/files` takes one size. The server reads the bytes (a JPEG or a WebP of the width asked for, at most 400 KB), takes out the EXIF, XMP, IPTC and comment segments by walking the file, and stores it as `site-photos/<random id>-<width>.<webp or jpg>`.
- `PUT /api/admin/site-photos` saves a place whole (or `null` to put the built-in picture back) with its log row in one batch, and deletes the files it stops using. The log carries the change in words, never a description or a permission note.
- `GET /api/site-photos/<id>-<width>.<ext>` serves a file with its own type, `nosniff` and a year's cache (the id is random, so a file never changes).
- `GET /api/site-photos` answers what a page may read: ids, sizes, descriptions, focus points and cover strengths. Not who added a photo, the note or the boxes.
- For `/`, `functions/index.ts` picks the photo once for the request and writes its preload and a JSON note (`site-photos-note`) into the head, so the first draw already has it and the browser has fetched the same files. The page is then `private, no-cache`, so no visitor is given a page picked for another.

## Words stay readable on any photo

The words sit directly on the photo, so the shade over it is measured per photo. At upload, and again when the focus point moves, the browser takes the part of a small copy of the photo that the wide screen and the phone show, finds the luminance of its lightest 5%, and stores the weakest dark cover that gives every colour of words (white, the soft white, the line colour and the gold label) at least 5.0 to 1 (`coverFor`, never under 0.5 and never over 0.95). The page raises each stop of its own shade to that cover (`coverGradient`), so the result is the stronger of the two at every point. A photo with no usable measurement is drawn with 0.75, which keeps the gold label over 4.5 to 1 on a pure white photo.

## Fallback

A place with no photo, a failed request, a missing file and an image that will not load all draw the built-in picture. A removed photo leaves the answer within a minute; a page that still names it draws the built-in picture when the file is not found.

## Tests

- `test/unit/site-photos-domain.test.ts`, `site-photo-measure.test.ts`, `site-photos-hook.test.tsx`, `site-photos-tools.test.ts`
- `test/integration/contracts/site-photos.test.ts` (routes, guards, files, saves, log) and `test/integration/home-site-photo.test.ts` (the head of `/`)
- `test/a11y/admin-site-photos.spec.ts` (axe at 1280 and 390, light and dark, 44 pixel targets, keyboard focus sliders, the people question, refusals, three sizes sent), on the fixture at `/__fixtures/admin-site-photos`

## The home hero

`HomeTopV2` (`src/components/home/HomeHero.tsx`) reads `useSitePhoto('homeTop')`. With a photo chosen it draws `SitePhotoImage` (empty alt, hidden from a screen reader, the focus point as its crop, no filter) in place of the hall photo, and builds each shade through `coverGradient` from the stops in `heroLook.ts` (`HERO_*_STOPS`, held equal to the gradients they restate by `test/unit/home-hero-site-photo.test.tsx`): the side shade, the tablet shade, the phone's fade (its clear top, which has no words, keeps its own strength, and it still ends on the ground's own colour), the Next up panel's glass and the trust strip. Each is the stronger of the page's own and the photo's cover, so a photo can only make the shade stronger. With no photo chosen, or the switch off, the page draws the built-in photo exactly as before.

`test/a11y/home-site-photo.spec.ts` renders a pure white, a pure black and a check photo through the hero at 390, 900 and 1280 pixels, light and dark, and measures every line of words against a screenshot taken with the words hidden; it needs 4.5 to 1 (and a control shows the same measurement fails a white photo given the weakest cover).

## The built-in photo's preload

`functions/index.ts` preloads the hall photo the live hero draws (slide 3, the 640 and 1024 pixel AVIF files, `sizes="100vw"`, `domain/events/heroPicture.ts`) in every rung, without reading the calendar. It used to name slide 1 with other sizes, which fetched a picture the hero did not draw.

## Not done yet

- The share picture and the page headers (a photo band in `PageHero`) are not places yet.
