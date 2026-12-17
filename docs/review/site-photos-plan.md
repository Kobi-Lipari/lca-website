# Site photos in Admin: inventory and plan

Status: a plan only. No feature code is written. Read from `origin/main` (Dec 17, 2026) and, for the home hero, from the hero look branch (the `heroLook` and `heroPhoto` switches, still off on main).

Mock-up pictures (light, a made-up page, not built): `docs/review/site-photos/site-photos-admin-1280.png` and `site-photos-admin-390.png`.

## 1. Where a photo is chosen in code today

### Chosen in code, no Admin way to change it

| Place | File | What it is | Size and crop | Alt text from |
|---|---|---|---|---|
| Home page top (the live hero, `homeTopV2`) | `src/components/home/HomeHero.tsx` (`HomeTopV2`, about line 298) | The hall photo, `src/assets/LCA_Slide_3.jpg`, 2048 by 1536, in 640 and 1024 wide AVIF and WebP made by `scripts/images.mjs` | Fills the whole band (`object-cover`, centred). Dimmed to 60% brightness, then a side-to-side shade from 93% to 40% navy. With `heroPhoto`: no dimming, crop at 50% across and 78% down, a lighter shade, and on a phone a 220 or 330 pixel photo band that fades into navy | Fixed empty alt (decorative, the words sit on top) |
| Home page top, older path | `src/pages/HomePage.tsx` (`HomeHero`, line 79) | Slide 1, 2048 by 1237, 640, 1024 and 1600 wide, 420 pixels tall, darkened | `object-cover`, grey 35%, 55% brightness, navy veil | Fixed empty alt |
| Hero picture preload | `functions/index.ts`, `domain/events/heroPicture.ts`, `vite.config.ts` | The server writes a preload for the hero into the page head | Names `LCA_Slide_1` (`HERO_PICTURE_NAME`) | n/a |
| Page headers (`PageHero`) | `src/components/PageHero.tsx`, used by about 40 pages (Scholastic, Membership, News, Tournaments, Clubs directory and others) | **No photo.** A flat navy panel with a gold line, and under `pageHeaderSeal` a small seal | n/a | n/a |
| About, Board page header, Scholastic | `AboutPage.tsx`, `BoardPage.tsx`, `ScholasticPage.tsx` | No page photo. Scholastic and the others only use `PageHero` | n/a | n/a |
| State champions photos | `public/champions/photos/` (32 photos, 4 sized WebP copies each), `src/lib/championPhotos.ts`, `ChampionPhoto.tsx`, `ChampionsBand.tsx` | Old and new champions | 64 by 80, 160 by 208, 320 by 400, 56 round; cut from the middle or the top | The champion's name, or empty in the band and card |
| Share picture | `public/og-default.jpg` (1200 by 630), `index.html`, `functions/utils/events/linkPreview.ts` | The picture a link shows when shared | Fixed 1200 by 630 | n/a |
| Brand logo | `src/assets/lca-logo*.webp`, `public/lca-logo.jpg`, `public/email-logo.jpg`, `Navbar.tsx`, `Footer.tsx`, `LcaLogo.tsx` | The association logo, in the bars and in mail | 44 to 56 pixels, plus mail | "Louisiana Chess Association" |
| Unused slides | `LCA_Slide_2.jpg`, `_4`, `_5` (and generated files) | Built into the site's files but no page draws them | n/a | n/a |

Of these, the champions' photos are the only hard-coded ones with an Admin screen near them, and it only takes a typed address (`ChampionsPanel.tsx`, "Photo address"); there is no upload.

### Already uploaded through Admin (all kept in the one R2 bucket `CLUB_LOGOS`)

| Place | Admin side | Public side | Rules today |
|---|---|---|---|
| Sponsor logos | Site settings, Sponsors (`SponsorsSettings.tsx`, `functions/api/admin/site-settings/sponsors/logo.ts`) | `GET /api/sponsor-logos/<id>` (`functions/api/sponsor-logos/[file].ts`) | LCA admin plus second sign-in step, hourly limit, bytes sniffed (PNG, JPEG, WebP), up to 2 MB, 200 to 600 wide, random id, one year `immutable` cache, `nosniff`, written to Admin activity, 404 while the switch is off. **The best pattern to copy.** |
| Officer photos on the Board page | `OfficerPhoto.tsx` and `functions/api/admin/officer-photo.ts` | `GET /api/officer-photos/<key>` | Browser cuts a square (`cropToSquare`), up to 2 MB; the admin route checks only the content type header, not the bytes. Serving has `nosniff`. Alt is the person's name. |
| Club logo | Club editor, `functions/api/admin/clubs/[id]/logo.ts` | `/api/clubs/[id]/logo` | Shown at 48 to 112 pixels |
| Club photos (up to six) | `EditorPhotos.tsx`, `functions/api/admin/clubs/[id]/photos.ts` | `/api/clubs/[id]/photos/...` | JPEG, up to 2 MB, browser shrinks to 1600 wide, caption required (it is the alt text), photo 1 is the cover (1440 by 340) and the share picture (1200 by 630), the rest are cut to 4 by 3 |
| News post picture | `PostsPanel.tsx`, `functions/api/admin/posts/[id]/image.ts` | `GET /api/post-images/<id>` | JPEG, up to 3 MB, browser shrinks to 1600; content type header only; **serving has no `nosniff`**. Drawn at 16 by 9 or 1.91 by 1 with mostly empty alt |
| Newsletter pictures | `src/areas/admin/newsletter/letterPicture.ts` | `GET /api/letter-images/<name>` | For mail only |

Two older routes trust the content type header and one serves without `nosniff`. The new routes should follow the sponsor logo route, not those.

### Findings worth knowing

1. **The page headers have no photo to change.** "Page header photos" means adding an optional photo to `PageHero`, a shared component, not swapping an existing one.
2. The hero preload names slide 1, but the live hero draws slide 3 (slide 1 is only drawn by the older path). With `homeTopV2` on, the browser fetches the wrong picture early. The new work should fix this by making the preload follow the chosen photo.
3. The live hero's widest file is 1024 pixels, drawn up to the full window width. On a wide monitor it is enlarged. An uploaded photo should have a 1600 wide size.
4. The sponsor upload keeps a file's own bytes when it is 600 pixels wide or less, so camera details (including location) in a small JPEG would stay in it. The new upload must always re-encode and strip.

## 2. Design

### Where it lives

A new Admin page, `/admin/site-photos`, called **Site photos**, in the System group of Admin beside Admin activity (Admin is a grouped list, not a grid of cards, so it is a row there, plus a line on the Admin activity page like the Site settings one). LCA admin only, with the second sign-in step (`requireAdmin`), same route guard as Site settings.

- Build switch `sitePhotos` in `src/lib/features.ts`, off by default.
- Server twin `SITE_PHOTOS_ON` in `functions/utils/siteSettingsSwitch.ts` (where `SPONSORS_ON` lives), held equal by `test/unit/site-settings-switch.test.ts`. Unset: the admin routes and the public photo route answer 404 first, nothing reads the setting, and every page draws its built-in picture.
- Written to Admin activity with the existing `site_setting_set` action (`setting: 'sitePhotos'`), with words such as "Home page top: photo 2 replaced, description changed". Never the picture's bytes.

### Slots

A slot is a named place with one fixed job, kept in a small list in `domain/settings/sitePhotos.ts`: its name, where it shows, its shape (crop ratios for wide screen and phone), its recommended size, how many photos it takes, and its built-in default.

| Slot | Photos | Notes |
|---|---|---|
| Home page top | 1 to 5, one a day | The hero. The built-in default is the hall photo |
| Scholastic page header, About page header, Membership page header | 1 | Needs `PageHero` to accept an optional photo (see changes). Built-in default: today's navy panel |
| Share picture | 1 | 1200 by 630. The `/` page function rewrites the share tags |

Not slots, because they already have an upload and a person who owns them (clubs, Board seats, news posts, sponsors). The page shows a "Pictures kept elsewhere" list that links to each. The champions' photos need an upload of their own, and are a separate piece of work.

### What each slot shows

- The current photo, or the built-in picture marked "Built-in".
- **Upload or Replace**, and **Remove** (goes back to the built-in picture). Removing the last photo needs a confirm step.
- **Description (alt text)**: required, plain words, 200 characters at most, with a hint on what to say. A slot that draws its photo behind words (the hero) writes it into the page as empty alt text so a screen reader does not read a scene before the headline; the description is still required because it is kept for any place the photo is shown as content, such as the share picture. See open questions.
- **Focus point**: click the picture to set a ring; the ring is stored as two percentages and becomes `object-position`. Two sliders do the same by keyboard and for screen readers. The same point is used for wide screen and phone.
- **People**: "This photo shows people" and, under it, "The people in it have agreed to its use (a child's parent or guardian)". The second is required to save any photo marked as showing people. An optional note says where the permission is kept; it is never shown on the site. The checks run on the server too: a photo without an answer is refused.
- **Rules and size**: shown as words on the page, for example "Wide, at least 1600 pixels across, JPEG, PNG or WebP, up to 12 MB". The file is read in the browser, checked against the same limits the server uses, and the page says what is wrong in words.
- **Preview**: the same crop, focus and darkening the site uses, drawn at wide screen and phone with the real words over it, and a reading check (below). The preview calls the same function the page calls, so the two cannot drift.
- **Order** (for a slot with several photos) and a choice of "always photo 1" or "one a day, in order". A day is Louisiana time (America/Chicago); the photo is chosen once when the page is built for a visitor and nothing moves or advances on the page, which keeps WCAG 2.2.2 true and the cache simple. Random per visit is not proposed: it defeats the preload and the cache.

### How a photo is made ready

- **In the browser** (the same canvas route the sponsor form and the club editor already use): decode, honour phone rotation, shrink to 1600 at most, write three widths (640, 1024, 1600) as WebP where the browser can write it and JPEG where it cannot, lower the quality in steps until each file is within 200 KB (the budget `scripts/images.mjs` already holds the hero to), and measure the photo for the reading check. Writing through a canvas drops camera and location details.
- **On the server**, as a second line: read the bytes (not the header), accept JPEG and WebP only, refuse anything over 400 KB per size or 1.2 MB for all three, and **strip** metadata by walking the file, not decoding it: for JPEG drop the APP1 (camera and location), APP13 and comment segments; for WebP drop the EXIF and XMP chunks. A file that cannot be walked is refused. No image library is needed in the Pages Function, and no new service.
- HEIC from a phone is only read by Safari. The page says so and suggests a JPEG.

### Storage

- **Bucket: the existing `CLUB_LOGOS`.** No new bucket. Keys: `site-photos/<32 hex id>-<width>.<webp or jpg>`, under the same lifecycle as `sponsors/`.
- **Settings: `site_settings`, one JSON row per slot (key `photos.<slot>`)**, as the sponsors do. No migration: the table exists (`0100_site_settings.sql`). A slot holds at most five photos and is always read and saved whole, so one row written in one batch with its log row is both simpler and safer than a new table with ordering columns and joins. A new table is only worth it if photos start to be queried across slots (a gallery), which is not planned. Each photo in the row: `id`, widths and types, original width and height, `alt`, `focusX`, `focusY`, `showsPeople`, `peopleAgreed`, `permissionNote`, `scrim` (see below), who added it and when.
- A removed or replaced photo's files are deleted after the row is saved, never before, and only when no saved row names them (the sponsor logo route's rule).

### Public delivery

- `GET /api/site-photos/<id>-<width>.<ext>`: random id, so the picture never changes at an address: `Cache-Control: public, max-age=31536000, immutable`, `Content-Type` from the stored name, `X-Content-Type-Options: nosniff`, 404 when the switch is off or the object is missing. No cookies and nothing about who uploaded it.
- The page needs to know *which* photo before it draws, without a flash of the built-in one. Two parts:
  1. For `/`, `functions/index.ts` already rewrites the page head to add the preload. It also reads the slot and writes the preload for the chosen photo's files plus a small JSON note with its address, focus, scrim and description. The home page's first draw reads that note. If the note is missing, the built-in picture draws, as today.
  2. For other pages, a small cached `GET /api/site-photos` (5 minutes at the edge) returns the chosen photo of each slot; a hook reads it once, like `useSponsors`. The header box has a fixed shape and the navy ground, so a late photo fades in without moving anything.
- **Fallback, always:** an empty answer, a failed request, a missing object, or an `onError` on the image all leave (or put back) the built-in picture. A missing photo never leaves an empty box or breaks the page.

### Words stay readable on any photo

The hero's words sit directly on the photo, so this is the real risk. I measured it: a pure white photo behind a navy cover of strength *a* gives these lowest contrasts for the site's text colours.

| Cover strength | White words | Soft white words (`#DFE4EF`) | Gold label (`#E2C873`) |
|---|---|---|---|
| 62% | 5.2 to 1 | 4.1 to 1 | 3.2 to 1 |
| 76% | 8.6 to 1 | 6.8 to 1 | 5.2 to 1 |
| 94% | 16.0 to 1 | 12.6 to 1 | 9.7 to 1 |

The weakest word colour needs about 72% cover over a pure white photo to reach 4.5 to 1 (soft white needs 65%, white 58%). The shades `heroLook` and `heroPhoto` use today fall to 62% at 45% of the width and about 53% where the words column ends, and the "Next up" panel's own glass is 55%. The bright hall photo itself, undimmed as `heroPhoto` shows it, comes out near 4.5 to 1 for the soft words on its brightest 5% (my estimate from the photo's own pixels). So the existing shade is **not** safe for an arbitrary bright photo, and keeping it as is would be a mistake.

Proposed approach, in two layers:

1. **Measure at upload and add a dark cover only as strong as needed.** The browser takes the photo as the page will crop it (using the focus point), looks at the area behind the words at each width, finds the brightness of its lightest 5%, and works out the weakest cover that reaches 5.0 to 1 (a margin over 4.5) for the faintest text colour. That number is stored with the photo as `scrim`. The page draws that cover under the existing shade, so the result is the stronger of the two at each point. The built-in photo is unchanged, because its shade was already tuned for it.
2. **Fail safe.** If a photo has no stored `scrim`, or the value is not a number between 0.5 and 0.95, the page assumes the brightest photo possible and uses 0.75. The "Next up" panel's glass takes the same number when it is higher than its own 55%.

The preview's "reading check" shows the measured result in words ("Words stay readable: the gold label measures 4.9 to 1; the site needs 4.5 to 1") and, for a very bright photo, says it will be shown dark and suggests a darker one. It never blocks the save.

A test renders a pure white photo, a pure black one and a fine black-and-white check through the hero at 390, 900 and 1280 pixels, in light and dark ground, and samples the colour under each line of words; it fails below 4.5 to 1. That test is part of the work.

## 3. What changes in existing code

- `src/components/home/HomeHero.tsx`: the `ResponsiveImage` call takes its files, focus and cover from a `useSitePhoto('homeTop')` hook, falling back to today's imports. The shade constants in `heroLook.ts` stay and gain the extra cover layer.
- `src/components/ResponsiveImage.tsx`: a small sibling for an uploaded photo (a `srcset` of the three sizes, with `width`, `height`, `priority`), because the build's files carry AVIF and WebP by hash and uploaded ones do not.
- `functions/index.ts` and `domain/events/heroPicture.ts`: the preload follows the chosen photo (and stops naming slide 1 for the slide 3 hero).
- `src/components/PageHero.tsx` (only for the later page-header slots): an optional `photo` prop, off when not given, so the other pages draw exactly what they draw now. The first release does not touch it.
- `src/lib/features.ts`, `functions/utils/siteSettingsSwitch.ts`, `src/App.tsx` (one route), `src/pages/AdminPage.tsx` (one System row and a line on Admin activity), and the shipped-switch tests that count switches.
- New: `domain/settings/sitePhotos.ts` (slots, rules, sniff and strip, cover maths, day pick), about three admin and public routes under `functions/api`, `src/areas/admin/SitePhotos*.tsx` and a small image-prep file, and tests.

## 4. Effort

Rough, in working days for one developer, including tests and a review pass:

| Piece | Days |
|---|---|
| Rules, sniff and strip, cover maths, tests | 1 |
| Server: admin routes, public routes, serving, switch twin, activity rows | 2 |
| Admin page: upload and prepare in the browser, focus, previews, reading check, accessibility | 3 |
| Hero wiring, preload fix, no-flash first draw, contrast test | 2 |
| Cleanup, docs, a11y pass | 1 |

**First release (Home page top only, one photo, no rotation): about 6 days. Rotation adds about 1. Each page-header slot after that is about half a day once `PageHero` takes a photo (about 1 day for that change). The share picture is about 1 day.** About 14 new files and 7 changed ones, roughly 2,000 lines with tests.

## 5. Risks

- **Reading contrast** (above). Mitigated by measuring plus a safe default plus a test on worst-case photos. The remaining risk is a photo with a very bright patch only behind the "Next up" panel; the panel takes the same cover.
- **Speed.** The hero is the page's largest picture. Three sizes within 200 KB each, a correct `srcset` and a preload for the chosen photo keep it where it is today. Without the injected note the first draw would flash; that is why the note is built.
- **Caching.** Pictures are immutable at a random address, so a replaced photo is a new address and old ones cannot show. The slot answer is short-lived (5 minutes). A removal is seen within 5 minutes. The `/` page function must not cache the note longer than the page.
- **Privacy.** Camera and location details stripped twice (browser and server). Photos of people need the answer and the permission note; the note is admin-only.
- **Safari and WebP.** Safari cannot write WebP from a canvas; the prep falls back to JPEG, which is larger and uses more of the budget.
- **Switch counts.** The repo's tests pin the list of switches; adding one changes those tests in the same change.
- **The hero is changing elsewhere.** The hero's code is being changed in a separate pull request. This plan touches the same lines of `HomeHero.tsx`, so the work should start after that pull request lands.

## 6. Open questions

1. Should a photo behind words write empty alt text to the page (recommended, and the description is kept for other uses), or the description?
2. Is one "people agreed" checkbox enough, or does the association also want a second one, "we have the right to use this photo"?
3. Is "one photo a day in order" the right rotation, or is a fixed single photo enough for now?
4. Are the page-header slots wanted at all? Today their headers are flat navy by design, and a photo changes the look of about 40 pages if it ever goes on the shared component.
5. May the share picture (`og-default.jpg`) be a slot in the first release?
6. Who may use it besides an LCA admin (the media manager seat can already write news posts)? The plan says admin only.
7. Should the champions' photos get an upload next, as their own piece of work?
