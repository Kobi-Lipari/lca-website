# Photography and imagery on the website: options

**Date:** Tuesday, December 15, 2026

**For:** the board and the website volunteers of the Louisiana Chess Association.

**Starting point:** item 22 of the UI/UX and branding review of December 12, 2026 ("Real Louisiana photography and fewer generic patterns"), its branding notes and its per-page scorecard (`docs/review/uiux-2026-12-12.md`, on the review's own branch).

**What was looked at:** the site's code on `main` (commit `d46d0f7`), which is what www.louisianachess.org serves, and the live site, read only. Every page picture here comes from a local production build fed with live data; nothing on the live site was changed or sent.

**Pictures:** 93 small JPEGs in [`photography-options/`](photography-options/) (3.8 MB in all). Every new picture in them is a labeled placeholder tile or line-work drawn from public-domain map data. No photograph was downloaded or added.

**Not legal advice.** Sections 5, 9 and 10 describe common practice and point to the law. A lawyer, and for anything on a school campus the school district, should check the release wording and the policy before they are used.

## Contents

1. Summary
2. What the review found, and what "good" looks like
3. Audit: every place a picture appears, or should
4. How the site serves pictures, and how to drop a new one in correctly
5. The options, with mockups
   - Today (before)
   - A. A consented community photo library
   - B. Licensed stock and public-domain Louisiana places
   - C. One commissioned photographer day
   - D. A Louisiana graphic system, no photos
   - E. This week, with no new photos
   - F. Hybrid and phased (recommended)
   - The default share card
6. Side by side
7. How well-run organizations handle photography
8. Recommendation and ranked plan
9. One-page photo brief for clubs and volunteers
10. Consent and release checklist
11. Accessibility notes
12. Decisions the association must make
- Appendix A. How the mockups were made, and their limits
- Appendix B. Sources
- Appendix C. Picture index

---

## 1. Summary

**The problem.** Apart from the state outline, nothing on the site looks like Louisiana, and almost nothing shows people playing chess. The homepage hero is one hall photo dimmed to 60 percent brightness under a navy gradient, so it reads as gloom. All 25 club pages show the same checkerboard pattern over 25 unrelated colours (no club has a cover photo yet). The Scholastic page, the page a parent reads first, has no picture at all. Champion portraits arrive in every size and shape, from 103 by 200 pixels to 900 by 675, and are shown in colour on one page and in grey on another.

**Recommendation (option F, section 8).** Do it in four small steps rather than one big shoot:

1. **This week, no new photos (option E).** Lighten the hero overlay to a measured gradient that keeps every line of text at 5.7:1 or better even over a pure-white photo; lower the crop; add the sharper 1600 pixel file the site already has; on phones, show the photo as a band above the words instead of under them. Replace the checkerboard with the club's location on a Louisiana outline. About a day of work. Before going further, confirm that the people in the existing hero photo agreed to be shown: it includes children.
2. **Within a month, a Louisiana graphic system (option D).** Louisiana has 64 parishes and a chessboard has 64 squares. The site already holds the parish lines (public-domain Census data, used by the Tournaments map) and every club's coordinates. Every club without a photo gets a cover of the parishes around it with its meeting place in gold; the default share card and the Scholastic page get the same line-work and drawn icons. No consent questions, no cost beyond the work, and it works for clubs that will never send a photo.
3. **Before the spring scholastic season, the consent groundwork and one commissioned day (options A and C).** Adopt release forms and a photo policy, add a photo question to registration, name a photo coordinator, and hire one photographer for one large LCA-run event (national marketplace averages put a half day at roughly $450 to $800 and a full day at $900 to $1,600, section 5C), with a broad written license.
4. **From then on, a consented community library (option A).** Clubs and regional volunteers send photos against a one-page brief (section 9); club covers become the club's own photo beside its parish map; the homepage photo changes by hand each season.

Stock (option B) stays a last resort, under one rule: stock only for details and public-domain Louisiana places, never as a stand-in for LCA players.

**What it costs.** Year one: about $600 to $2,500 in cash (mostly the photographer day; more if a designer draws option D's icons; legal review of the forms extra) plus volunteer time. Section 6 compares the options; section 12 lists the ten decisions the board needs to make.

<img src="photography-options/overview-home-1280.jpg" width="720" alt="The homepage hero today and under options A to F, on a computer, light mode">

---

## 2. What the review found, and what "good" looks like

**Item 22 of the review, in its words:** "apart from the state outline, nothing looks like Louisiana. The hero is one dim hall photo under a heavy navy overlay; club pages use a generic checkerboard banner; Scholastic has no pictures of children playing." Its branding notes add that "the black and white champion portraits are the strongest images on the site", that "the hero photo is dimmed until it is gloomy" and that the brand is Louisiana "in name and outline only". The scorecard gives Brand 2 of 5 to the club page and 3 of 5 to the homepage, Scholastic, News, Champions and Board, and notes "mixed photo fallbacks; layout jump" on the Board page and broken pictures on News.

**What good looks like, for this association:**

- **Real Louisiana chess.** Real players at real boards in real Louisiana rooms, with the things that make a tournament a tournament: clocks, scoresheets, board numbers, a pairings sheet on the wall. People who play notice a wrong board at once (section 5B).
- **Place.** The parishes, the rivers, the towns where clubs meet. A visitor from Ruston and a visitor from Houma should both see their part of the state.
- **People engaged in play, not posing.** The organizations in section 7 that do this well ban posed line-ups as the main imagery and ask for unstaged moments.
- **Consent first, especially for children.** No picture is worth a parent's complaint. A minor is never named beside a photo.
- **One treatment.** One overlay rule, one crop rule, one fallback for "no photo yet", the same in light and dark mode.
- **Restraint.** A few strong pictures in the places that matter (the homepage, the Scholastic page, the club covers, the share card), not a picture on every card. The review already warns against repeating one image on every event row.

---

## 3. Audit: every place a picture appears, or should

Sizes are CSS pixels unless "file" is said. "Today" is what `main` draws with the live switches.

| Page and slot | What shows today | Size and shape | How it is served | Problem | What it should show |
|---|---|---|---|---|---|
| **Home, top section (hero)** | Hall photo, slide 3 of five (`src/assets/LCA_Slide_3.jpg`, file 2048 by 1536, 4:3), under `filter: brightness(0.6) saturate(0.85)` and a navy gradient from 93 to 40 percent | Full width; about 555 tall at 1280 wide (trust line included), more than 800 tall on a 390 phone; `object-cover`, centred | `ResponsiveImage`: AVIF then WebP, 640 and 1024 wide only, `sizes="100vw"`, eager with `fetchpriority="high"`, `alt=""` | Gloomy; the 1024 file is stretched on any screen wider than 1024 pixels and on 3x phones (a phone shows a narrow, enlarged slice); the photo shows identifiable children and its consent status is not recorded | A strong Louisiana photo with a calm left two-thirds for the words (options A, C, F), or the parish line-work (D) |
| Home, the four other slides | Slides 1, 2, 4 and 5 are in the repository, sized by `scripts/images.mjs`; slide 1 is still bundled for the old hero behind a switch | 2048 wide, 4:3 to 2.3:1 | Not shown | Several show identifiable children, two of them at scholastic events | Review each for consent; keep or retire |
| Home, event list, "Start here", membership band | No pictures (date blocks, icons) | | | None | Keep it that way (the review advises no images in event rows) |
| Home, News band | Lead post's picture | 16:9 (`aspect-video`) | Post's `image_url`; a picture that fails is removed | Facebook picture links expire (review item 2) | A picture stored on the site, alt text written by the poster |
| Home, Clubs band | A drawn rook-state map with eight town dots | Up to 440 wide | Inline SVG | Two labels collide (review item 3) | Parish line-work with every club dot, or the one-line finder the review proposes |
| Home, honour roll | Four state champion portraits in grey | 4:5 box, `width=320 height=400` | The **full-size** JPEG, not the sized copies; `grayscale`, `object-top` | Several originals are under 160 pixels wide and are blown up here; mixed shapes | Sized copies; one portrait standard (section 4.3) |
| Home, newest champion card | 56 round with a gold ring, or initials | 56 by 56 | Full-size JPEG | Same | Sized copy |
| **Club page cover** | Club's own colour (25 different colours) with a faint checkerboard of 32 px squares fading in across the right two-thirds | 260 tall at full width, 200 on a phone | CSS only; with a photo: the club's photo 1, cut at its centre to 1440 by 340 (180 tall on a phone), `fetchpriority="high"`, alt is the caption | Generic; the 25 colours do not belong to the brand; **0 of 25 clubs have a photo** (checked live) | The club's own photo when it sends one; otherwise the parishes around it with its meeting place in gold (D) |
| Club page, Photos | Up to six photos | 4:3 frame, 480 by 360, three columns at most | One uploaded JPEG each (browser makes it at most 1600 wide, 2 MB cap, caption required, used as alt); lazy | Not resized per screen (a phone downloads the 1600 file) | Club life: club night, lessons, the venue |
| Clubs directory cards | Club colour band, logo or initials | 48 by 48 logo | Logo file | Fine | Keep |
| **Scholastic page** | No pictures: navy title band with the full-colour logo plate, then "Questions parents ask" | | | Nothing shows a parent what a first tournament looks like | Pictures that answer the parent's questions: the hall, check-in, where parents wait, the awards (A, C, F), or drawn icons (D) |
| Membership, Join, Log in | No pictures | | | None needed | Keep forms calm; at most one small photo on the membership start page |
| About | No pictures | | | | One historic or community photo would help (optional) |
| Board | Officer portraits or initials | Round 192 for the featured officer; 80 to 96 square tiles | Uploaded in the browser, cropped square, at most 720 pixels, JPEG; vacant seats show a dashed rook | Mixed fallbacks; the page jumps while photos load (review item 23) | One portrait standard, reserved sizes |
| **Champions** | 32 portraits (`public/champions/photos/`) | 64 by 80 thumbnails in lists, 160 by 208 for the reigning champion | Four sized WebP copies per photo, cut from the centre (`node scripts/images.mjs champions`); full file for the detail view | Originals from 103 by 200 to 900 by 675 (median 8.7 KB), mixed shapes, some cut from group photos; colour here, grey on the homepage | One portrait standard; one treatment everywhere; a policy for scholastic champions who are minors |
| News page and posts | Post pictures and Facebook pictures | 1.91:1 for posts, 4:3 for the Facebook cards | Post pictures uploaded and made at most 1600 wide; Facebook pictures linked from Facebook | Facebook links expire; post pictures use `alt=""` even when they carry the story | Pictures stored on the site; alt written for each |
| **Email newsletter header** | A navy band drawn in HTML with the 52 px rook (`public/email-rook.png`, file 104 by 104) and "LCA Newsletter" and the month as live text; the full-colour logo at the end (`email-logo.jpg`, 280 by 279, drawn at 140) | 600 wide letter | Letter pictures: JPEG at most 600 wide, drawn at most 528, 1 MB cap, alt required | The header is right (it works with pictures turned off). Letter pictures are soft on phones: 528 drawn from 600 stored is barely more than 1x | Keep the HTML band; store letter pictures at 1200 wide and draw them at 528 (section 4.6) |
| **Default share card** (`og:image`) | `public/og-default.jpg`, 1200 by 630: the dimmed hall with the full-colour logo on a white tile | 1200 by 630 | Every page except club pages (photo 1, then logo) and news posts (their picture); tournament pages use the default too | Dim, small logo, identifiable people in the background, shown on every shared link | A card built for small sizes: the rook-state mark, the name, line-work or one photo, no small text (section 5, share card) |

**Facts checked in passing.** None of the photos the site serves carries camera data or a location (checked on all slides, the share card and the 32 champion files). Uploads from the club editor, the post editor, the newsletter editor and the Board page are redrawn in the browser before they are sent, which leaves the camera's data, including any location, behind. That is good practice for photos of children; keep it.

---

## 4. How the site serves pictures, and how to drop a new one in correctly

### 4.1 The homepage photo

- **The component.** `src/components/ResponsiveImage.tsx` draws a `<picture>` with an AVIF source and a WebP source, each listing its files by width, so the browser takes the smallest file that covers the space at the screen's density. The `img` carries the source photo's own width and height, so nothing moves when the file arrives. The page's first picture is marked `priority` (eager, `fetchpriority="high"`); every other picture waits until it nears the screen.
- **The files.** `scripts/images.mjs` (run by hand with `npm run images`) writes each slide as AVIF (quality 60) and WebP (quality 75) at 640, 1024 and 1600 pixels wide into `src/assets/generated/`, named `LCA_Slide_<n>-<width>.<avif|webp>`. Every file must be 200,000 bytes or less; the script stops with an error and names the file when one is over, and its `QUALITY` table lowers a single file's quality. The files are committed, so a build never needs the image library.
- **What the hero uses.** Only the 640 and 1024 files of slide 3 (`src/components/home/HomeHero.tsx`). The 1600 files already exist and are under budget. On a 1280 wide screen the browser must stretch the 1024 file; on a 2x laptop it needs 2560 pixels and gets 1024. Today's dark filter hides the blur; a lighter overlay will show it, so add the 1600 file with the lighter overlay (option E).

**To replace the homepage photo:**

1. Choose a horizontal photo with a calm left two-thirds (the words sit there) and the interest in the right third. Export it 2048 pixels wide as an sRGB JPEG, and save it as `src/assets/LCA_Slide_6.jpg` (or the next number); add the name to `SOURCES` in `scripts/images.mjs`.
2. Run `npm run images`. If a file is over 200,000 bytes, add a line for it in `QUALITY` (as slide 3 and slide 5 have today) and run it again.
3. In `HomeHero.tsx`, import the new 640, 1024 and 1600 files (AVIF and WebP), list all three widths, and set `width` and `height` to the source photo's own size.
4. Set `object-position` for the crop (for example `50% 70%` to keep the boards rather than the ceiling), and check it at 1280, 820 and 390 wide.
5. Run the contrast check in section 11 at both widths, light and dark. Keep `alt=""` unless the photo carries information the page does not say in words.
6. Commit the source photo, the six sized files and the change, and record the photo's release in the library log (section 9).

### 4.2 Club photos

- The club rep adds up to six photos in the club editor ("Cover and photos"). Each must be a JPEG; the browser makes it at most 1600 pixels wide before sending; the server takes 2 MB at most; a description of up to 200 characters is required and becomes the photo's alt text. The editor's help already says "People need to OK their photo; no children's names."
- **Photo 1 is the cover and the share picture,** cut at its centre: to 1440 by 340 (about 4.2:1) on a computer and to about 2.2:1 on a phone (180 tall). Those are very different shapes from one file, so the subject must sit in the middle third, both ways. A 3:2 photo loses about two-thirds of its height on a computer.
- Each photo is served as one JPEG from `/api/clubs/<club>/photos/<id>`, not in sized copies, so a phone downloads the 1600 pixel file. When covers become common, add sized copies (640, 1024, 1600, WebP) at upload or through the host's image resizing.

### 4.3 Champion portraits

- Save the photo as `public/champions/photos/state-<year>-<short-name>.jpg` or `scholastic-<year>-<short-name>.jpg`, run `node scripts/images.mjs champions`, and commit the photo and its four sized copies (64 by 80, 128 by 160, 160 by 208, 320 by 416, cut from the middle). The data row's `photo_url` is the full-size address.
- **Proposed standard:** 4:5, head and shoulders, the face in the upper middle, at least 640 by 800 pixels, plain background, colour kept on file. Show them one way everywhere (the honour roll's grey treatment, or colour everywhere), and point the homepage honour roll and the newest-champion card at the sized copies, not the full file.

### 4.4 Board portraits

Uploaded on the Board page or "Your photo on the Board page", cropped square in the browser (the top of a tall photo is kept), at most 720 pixels. Shown round at 192 and square at 80 to 96. Reserve those sizes in the layout so the page stops jumping, and use the initials tile for everyone without a photo (review item 23).

### 4.5 News post pictures

Uploaded in the post editor and made at most 1600 pixels wide. Shown at 1.91:1 on the list and the post, the same shape as a share card, which is also what the post's link preview uses. Crop with 1200 by 630 in mind, and add an alt text field to the post editor: a news photo usually carries part of the story.

### 4.6 Newsletter pictures

Stored as JPEG at most 600 pixels wide and drawn at most 528 wide in the 600 pixel letter. Raise the stored width to 1200 and keep the drawn width at 528 (by the `width` attribute, as the letter does now), so pictures are sharp on phones. Keep the HTML header band: many mail apps block pictures until asked, and the band still reads with them off. Keep JPEG and PNG only; not every mail app shows WebP or AVIF.

### 4.7 Share cards

`public/og-default.jpg` (1200 by 630) is named in `index.html` with its width and height. Club pages and news posts swap in their own picture server-side (`functions/clubs/[id].ts`, `functions/news/[slug].ts`). After a change, ask each network to read the page again (Facebook's Sharing Debugger), because previews are cached.

---

## 5. The options, with mockups

Every option below is shown on the same three pages, from the live layout: the homepage top, a club page cover (Baton Rouge Chess Club, chosen because its cover colour is the brand navy) and the Scholastic page, at 1280 and 390 wide, light and dark. Placeholder tiles name the slot, its shape and where its picture would come from. Dark mode pictures are in the fold-out under each option. Names of people inside event titles are hidden.

**Cost and time** are estimates for a volunteer-run association; prices are national marketplace figures from section 5C's sources, not Louisiana quotes. **Effort:** S is a day or two, M a week or two, L more.

### Today (before)

| | Computer, 1280 wide | Phone, 390 wide |
|---|---|---|
| Home hero | <img src="photography-options/home-before-1280-light.jpg" width="520" alt="Homepage hero today on a computer: the hall photo dimmed under a heavy navy gradient"> | <img src="photography-options/home-before-390-light.jpg" width="190" alt="Homepage hero today on a phone: the photo is almost invisible behind the words"> |
| Club cover | <img src="photography-options/club-before-1280-light.jpg" width="520" alt="A club page today: a navy cover with a checkerboard pattern"> | <img src="photography-options/club-before-390-light.jpg" width="190" alt="A club page today on a phone"> |
| Scholastic | <img src="photography-options/scholastic-before-1280-light.jpg" width="520" alt="The Scholastic page today: a navy title band and the parents' questions, no pictures"> | <img src="photography-options/scholastic-before-390-light.jpg" width="190" alt="The Scholastic page today on a phone"> |

<details><summary>Today, dark mode</summary>

| | Computer, 1280 wide | Phone, 390 wide |
|---|---|---|
| Home hero | <img src="photography-options/home-before-1280-dark.jpg" width="520" alt="Homepage hero today, dark mode"> | <img src="photography-options/home-before-390-dark.jpg" width="190" alt="Homepage hero today on a phone, dark mode"> |
| Club cover | <img src="photography-options/club-before-1280-dark.jpg" width="520" alt="A club page today, dark mode"> | <img src="photography-options/club-before-390-dark.jpg" width="190" alt="A club page today on a phone, dark mode"> |
| Scholastic | <img src="photography-options/scholastic-before-1280-dark.jpg" width="520" alt="The Scholastic page today, dark mode"> | <img src="photography-options/scholastic-before-390-dark.jpg" width="190" alt="The Scholastic page today on a phone, dark mode"> |

</details>

### A. A consented community photo library

**What it is.** The association builds its own library of photos taken at club nights, partner tournaments (with the organizer's agreement) and its own events, by a few named volunteers and by clubs, all under one release process. Every picture on the site eventually comes from it.

| | Computer, 1280 wide | Phone, 390 wide |
|---|---|---|
| Home hero | <img src="photography-options/home-a-1280-light.jpg" width="520" alt="Option A hero: a community photo under a lighter overlay that covers only the words' side"> | <img src="photography-options/home-a-390-light.jpg" width="190" alt="Option A hero on a phone: the photo as a band above the words"> |
| Club cover | <img src="photography-options/club-a-1280-light.jpg" width="520" alt="Option A club cover: the club's own photo, credited to the club"> | <img src="photography-options/club-a-390-light.jpg" width="190" alt="Option A club cover on a phone"> |
| Scholastic | <img src="photography-options/scholastic-a-1280-light.jpg" width="520" alt="Option A Scholastic page: a photo in the title band and three photos of a tournament day"> | <img src="photography-options/scholastic-a-390-light.jpg" width="190" alt="Option A Scholastic page on a phone"> |

<details><summary>Option A, dark mode</summary>

| | Computer, 1280 wide | Phone, 390 wide |
|---|---|---|
| Home hero | <img src="photography-options/home-a-1280-dark.jpg" width="520" alt="Option A hero, dark mode"> | <img src="photography-options/home-a-390-dark.jpg" width="190" alt="Option A hero on a phone, dark mode"> |
| Club cover | <img src="photography-options/club-a-1280-dark.jpg" width="520" alt="Option A club cover, dark mode"> | <img src="photography-options/club-a-390-dark.jpg" width="190" alt="Option A club cover on a phone, dark mode"> |
| Scholastic | <img src="photography-options/scholastic-a-1280-dark.jpg" width="520" alt="Option A Scholastic page, dark mode"> | <img src="photography-options/scholastic-a-390-dark.jpg" width="190" alt="Option A Scholastic page on a phone, dark mode"> |

</details>

**How it works.**

- **Shot list.** Section 9 is the one-page brief. In short, per event: the room from the back in round 1, hands and clocks, a handshake before a game, the TD at work, check-in, the analysis room, where parents wait, the awards table, the venue outside (this is what makes it Louisiana), and, for clubs, a club night and a lesson.
- **Who photographs.** One volunteer per region (five people), the club reps for their own clubs, TDs only with their own event's permission, and parents only before a round starts. A student or camera-club photographer is a cheap upgrade (C, variant).
- **Releases.** Adults: a signed release or a clear consent question at registration. Minors: a parent or guardian signs (Louisiana's age of majority is 18), and the child is asked too. Schools: on a campus, a visitor needs a school official's authority (R.S. 17:416.10), and the district's own media consent covers the district only, not the association; get the school's or district's written permission for any photo of students taken on campus or at a school-run event. Louisiana schools may not release personally identifiable student information without a parent's written authorization (R.S. 17:3914), so a school cannot hand over its photos either. Section 10 is the checklist.
- **No names or captions of minors.** Never a child's name, school or town beside a photo, in a caption, in alt text or in a file name. Describe the scene ("Players at boards in round 1"), not the child.
- **Storage and retention.** One shared folder owned by the association's account (not a volunteer's personal account), with a simple log: file name, date, event, region, photographer code, release type, restrictions, review date. Volunteers delete their own copies after uploading. Review photos of people every three years (Habitat for Humanity retires its people photos after three years), and take a photo down within seven days of a request, from the site and the folder.

- **Pros.** Authentic and specific to Louisiana; every region can be seen; clubs feel represented; costs almost nothing; grows with time; the pictures belong to the association.
- **Cons.** Quality is uneven (phone cameras, hall lighting); slow, because it waits for events; the consent paperwork is real work; depends on a handful of volunteers; mistakes with children's photos are the main risk.
- **Effort:** M to set up, then ongoing (about an hour a month for a coordinator, two hours per event for a photographer). **Cost:** $0 to $300 a year (printing, lanyards for opt-outs, a thank-you for volunteers); legal review of the forms extra. **Time to ready:** first usable photos in 4 to 8 weeks; a library that covers every region in 6 to 12 months. **Risk:** medium (consent errors, volunteer drop-off).
- **The association must:** approve the release forms after legal review; name a photo coordinator; set up the shared folder and log; publish a short photo policy page; brief TDs and club reps; add a photo consent question to registration (a small code change).

### B. Licensed stock and public-domain Louisiana places

**What it is.** Buy or borrow pictures instead of making them: stock photos for chess details (pieces, clocks, hands), and public-domain or licensed photos of Louisiana places for club covers, shown in one navy duotone so they read as one family and never pass for LCA events.

| | Computer, 1280 wide | Phone, 390 wide |
|---|---|---|
| Home hero | <img src="photography-options/home-b-1280-light.jpg" width="520" alt="Option B hero: a stock detail photo in navy duotone"> | <img src="photography-options/home-b-390-light.jpg" width="190" alt="Option B hero on a phone"> |
| Club cover | <img src="photography-options/club-b-1280-light.jpg" width="520" alt="Option B club cover: a public-domain place photo in navy duotone"> | <img src="photography-options/club-b-390-light.jpg" width="190" alt="Option B club cover on a phone"> |
| Scholastic | <img src="photography-options/scholastic-b-1280-light.jpg" width="520" alt="Option B Scholastic page: one stock detail photo, captioned as stock"> | <img src="photography-options/scholastic-b-390-light.jpg" width="190" alt="Option B Scholastic page on a phone"> |

<details><summary>Option B, dark mode</summary>

| | Computer, 1280 wide | Phone, 390 wide |
|---|---|---|
| Home hero | <img src="photography-options/home-b-1280-dark.jpg" width="520" alt="Option B hero, dark mode"> | <img src="photography-options/home-b-390-dark.jpg" width="190" alt="Option B hero on a phone, dark mode"> |
| Club cover | <img src="photography-options/club-b-1280-dark.jpg" width="520" alt="Option B club cover, dark mode"> | <img src="photography-options/club-b-390-dark.jpg" width="190" alt="Option B club cover on a phone, dark mode"> |
| Scholastic | <img src="photography-options/scholastic-b-1280-dark.jpg" width="520" alt="Option B Scholastic page, dark mode"> | <img src="photography-options/scholastic-b-390-dark.jpg" width="190" alt="Option B Scholastic page on a phone, dark mode"> |

</details>

**What the licenses allow** (as the sites' own terms read in December 2026; check again before use):

| Source | Cost | Commercial and nonprofit use | The catch |
|---|---|---|---|
| Unsplash (free) | $0 | Allowed; credit appreciated, not required | No warranty that recognizable people agreed; people, logos and artworks "may need permission"; no selling unaltered copies |
| Unsplash+ | About $7 to $20 a month | Allowed | Paid tier says all its pictures are released by the people and property owners, with a warranty up to $10,000 per photo |
| Pexels, Pixabay (free) | $0 | Allowed, no credit needed | Both say they do not warrant that any consents were obtained; no implying that a person or brand endorses you |
| Adobe Stock | About $3 a picture on a 10-a-month plan, about $9 on credits | Standard license covers web and social | "Editorial use only" pictures may not be used for promotion, even with an extended license |
| iStock | About $2.90 a picture on a 10-a-month plan; a single credit about $12 | Standard license covers web | Releases are warranted for creative pictures, not editorial ones; sensitive uses need a line saying the person shown is posing |
| Shutterstock | Small packs from about $29 for 2 | Standard license | Editorial pictures cannot be used to promote |
| Creative Commons (Wikimedia Commons, Flickr) | $0 | CC0 and public domain: free; BY: credit as title, author, source, license, and say if you cropped; BY-SA: any adaptation keeps the same license; NC: debated for nonprofits ("does not turn on the type of user"); ND: no adaptations | Commons warns that people shown may have rights the license does not cover; avoid putting words on SA or ND pictures |
| Federal public domain (USGS, NOAA, NPS, NASA, US Fish and Wildlife, Army Corps) | $0 | Works of federal employees have no copyright (17 U.S.C. 105) | Contractor and third-party pictures are excluded; insignia and logos are not free; recognizable people keep publicity rights |
| Library of Congress | $0 | A large archive of American places donated to the public domain by its photographer, marked "no known restrictions", with a required credit line; the HABS/HAER/HALS Louisiana surveys | The Library does not clear people's rights; check each item |
| 1944 Army Corps meander-belt maps of the lower Mississippi | $0 | A federal work, public domain | Beautiful as line-work and texture for D |
| Louisiana Office of Tourism | $0 | Image requests through its communications team, credit "Explore Louisiana" | Its published terms speak to media; ask in writing for website use |
| State Library, State Archives | Fees possible ($100 per image for commercial use at the Archives) | Written permission per use, credit line | The Archives decides what counts as commercial |

**Why it matters which kind.** Louisiana's 2022 right of publicity law (R.S. 51:470.1 and following) protects a person's name, photograph, image and likeness against use "for a commercial purpose", which it defines to include advertising, soliciting, promoting and fundraising. It has exemptions for news, sports accounts and educational or newsworthy works, but none for nonprofits. A membership or donation page is promotion. So a recognizable person in a free stock photo, or in an "editorial use only" picture, is a real risk on those pages; details, hands and places are not.

**Why stock chess photos look wrong.** Chess players spot these at once, and a chess association loses credibility with every one:

- The board is turned: a dark square in the player's near right corner (it must be light: "light on the right").
- King and queen swapped (the queen starts on her own colour).
- Positions that cannot happen, a game of one colour, or pieces held like props.
- Glass, mirrored or novelty sets, a lone king, a toppled king: the "business strategy" picture.
- A "tournament" with no clocks, no scoresheets and no board numbers.
- Dramatic spotlighting nobody plays under.

ChessBase put boards set up wrong in films at "well over 50%" (source in Appendix B). Real tournament pictures show Staunton plastic pieces on roll-up boards, digital clocks and scoresheets, usually in the opening of a game (at rated events photographers usually work only at the start of a round), in ordinary hall light.

**How to pick stock that does not look generic.** Search for details and places, not people: "chess clock", "chess hands close up", "chess scoresheet", "chess tournament hall", "Staunton pieces"; and for places: "Atchafalaya Basin", "cypress swamp", "live oak", "Mississippi River Baton Rouge", "Red River Shreveport", "Lake Pontchartrain", "Bayou Teche", "Ruston", "Lake Charles", "Houma". Reject anything that fails the board check above. Show every stock picture in the same navy duotone, crop it the same way, and caption it "Stock photo" wherever a reader could take it for an LCA event. Keep a license log (source, license, date, link, credit wording).

- **Pros.** Fast and cheap; technically good pictures; public-domain place photos can be truly Louisiana; no consent work for details and places.
- **Cons.** Generic; the people are not LCA's people; chess errors are common; the same picture may sit on other sites; license bookkeeping; duotone can feel cold.
- **Effort:** S. **Cost:** $0 to $300 a year. **Time to ready:** 1 to 2 weeks. **Risk:** low to medium (license mistakes, credibility).
- **The association must:** approve the "details and places only" rule and the duotone; choose sources; keep the license log; decide how credits are shown.

### C. One commissioned photographer day

**What it is.** Hire one photographer for one day, or half a day, at the largest LCA-run event of the season (the state scholastic championship is the strongest choice: it shows what parents want to see), with consent collected at registration. One day yields a strong, consistent set: the hero, the Scholastic page, the share card, a season of social posts, grant reports.

| | Computer, 1280 wide | Phone, 390 wide |
|---|---|---|
| Home hero | <img src="photography-options/home-c-1280-light.jpg" width="520" alt="Option C hero: an untouched commissioned photo as a band above the words"> | <img src="photography-options/home-c-390-light.jpg" width="190" alt="Option C hero on a phone"> |
| Club cover | <img src="photography-options/club-c-1280-light.jpg" width="520" alt="Option C club cover: a commissioned photo of a club night"> | <img src="photography-options/club-c-390-light.jpg" width="190" alt="Option C club cover on a phone"> |
| Scholastic | <img src="photography-options/scholastic-c-1280-light.jpg" width="520" alt="Option C Scholastic page: a full-width commissioned photo under the title band"> | <img src="photography-options/scholastic-c-390-light.jpg" width="190" alt="Option C Scholastic page on a phone"> |

<details><summary>Option C, dark mode</summary>

| | Computer, 1280 wide | Phone, 390 wide |
|---|---|---|
| Home hero | <img src="photography-options/home-c-1280-dark.jpg" width="520" alt="Option C hero, dark mode"> | <img src="photography-options/home-c-390-dark.jpg" width="190" alt="Option C hero on a phone, dark mode"> |
| Club cover | <img src="photography-options/club-c-1280-dark.jpg" width="520" alt="Option C club cover, dark mode"> | <img src="photography-options/club-c-390-dark.jpg" width="190" alt="Option C club cover on a phone, dark mode"> |
| Scholastic | <img src="photography-options/scholastic-c-1280-dark.jpg" width="520" alt="Option C Scholastic page, dark mode"> | <img src="photography-options/scholastic-c-390-dark.jpg" width="190" alt="Option C Scholastic page on a phone, dark mode"> |

</details>

The mockup shows the layout a good photo deserves: the photo untouched, as a band above the words, so no overlay is needed and the text sits on solid navy. It makes the top of the homepage taller (about 280 pixels on a computer), which the cuts in review item 3 (about 430 pixels on a computer, by the review's count) more than make up for.

**Typical rates and deliverables.** Marketplace averages for US event photography in late 2026: about $150 an hour; $569 to $1,005 for a typical event job (average $756). One national booking service charges $169 for one hour, $279 for two and about $499 for four, plus a 15 percent fee, in Baton Rouge, New Orleans, Lafayette and Shreveport alike, with delivery in 72 hours. Louisiana listings start at about $100 to $175 an hour. So: a half day about $450 to $800, a full day about $900 to $1,600, more for an experienced sports or editorial photographer with a broad license. Deliverables vary from 30 to 150 edited pictures an hour and from 48 hours to several weeks, so write both into the agreement. A cheaper variant: a university photojournalism student (student event work is paid about $40 to $50 an hour) or a member of a Louisiana camera club, with the same agreement.

**What to ask for, in writing:**

- The shot list (section 9) and a minimum number of edited pictures (for example 80 for a half day, 150 for a full day), delivered within two weeks as full-size JPEGs and a web set at 2400 pixels.
- A perpetual, irrevocable, non-exclusive license for the association's website, social media, newsletters, print, press and grant reports, including fundraising, with the right to crop. The photographer keeps the copyright unless a signed writing transfers it; a license is the usual and cheaper route.
- The credit line the photographer wants (or none).
- No resale or stock listing of any picture showing a minor, and no use in the photographer's own advertising without the association's consent.
- The association's release process, not the photographer's: they shoot only players whose consent is on the registration list, respect opt-out lanyards, and leave camera data out of the delivered files.
- The house rules of section 10: in the playing room only at the start of a round and with the TD's permission, no flash during play, a silent shutter, never leaning over a board.

- **Pros.** The best quality per dollar; one consistent look; fast once booked; a set that serves for years.
- **Cons.** Cash cost; one venue on one day can make the whole site look like one room; needs consent set up before the day; children's photos need the same care as in A.
- **Effort:** M (booking, consent at registration, a briefing). **Cost:** $450 to $1,600, up to about $2,500 for a premium license; a student or camera club $150 to $400. **Time to ready:** 3 to 8 weeks (book, wait for the event, two weeks to deliver). **Risk:** low to medium.
- **The association must:** set the budget; choose the event (and, for a partner event, get the organizer's agreement); sign the agreement; put the consent question in that event's registration; brief the TDs; put up signs and have opt-out lanyards at check-in.

### D. A Louisiana graphic system, no photos

**What it is.** A small set of drawn motifs in the brand's navy, gold and cream that make every page say "Louisiana" without a single photo. The core idea: **Louisiana has 64 parishes; a chessboard has 64 squares.** The site already has both ingredients: the parish lines, drawn from the Census Bureau's public-domain boundary files for the Tournaments map (`src/components/map/gulfMapData.ts`), and every club's coordinates, placed with the map's own projection. The mockups use exactly that data.

| | Computer, 1280 wide | Phone, 390 wide |
|---|---|---|
| Home hero | <img src="photography-options/home-d-1280-light.jpg" width="520" alt="Option D hero: Louisiana's parishes as faint gold line-work behind the words"> | <img src="photography-options/home-d-390-light.jpg" width="190" alt="Option D hero on a phone: the state in parish lines with a gold dot for every club"> |
| Club cover | <img src="photography-options/club-d-1280-light.jpg" width="520" alt="Option D club cover: the parishes around Baton Rouge with the club's meeting place in gold"> | <img src="photography-options/club-d-390-light.jpg" width="190" alt="Option D club cover on a phone"> |
| Scholastic | <img src="photography-options/scholastic-d-1280-light.jpg" width="520" alt="Option D Scholastic page: line-work in the title band and four drawn steps of a first tournament"> | <img src="photography-options/scholastic-d-390-light.jpg" width="190" alt="Option D Scholastic page on a phone"> |

<details><summary>Option D, dark mode</summary>

| | Computer, 1280 wide | Phone, 390 wide |
|---|---|---|
| Home hero | <img src="photography-options/home-d-1280-dark.jpg" width="520" alt="Option D hero, dark mode"> | <img src="photography-options/home-d-390-dark.jpg" width="190" alt="Option D hero on a phone, dark mode"> |
| Club cover | <img src="photography-options/club-d-1280-dark.jpg" width="520" alt="Option D club cover, dark mode"> | <img src="photography-options/club-d-390-dark.jpg" width="190" alt="Option D club cover on a phone, dark mode"> |
| Scholastic | <img src="photography-options/scholastic-d-1280-dark.jpg" width="520" alt="Option D Scholastic page, dark mode"> | <img src="photography-options/scholastic-d-390-dark.jpg" width="190" alt="Option D Scholastic page on a phone, dark mode"> |

</details>

**How it would look.**

- **Homepage.** On a computer, the parish lines run faintly across the whole top section in gold, like a topographic pattern; on a phone, the whole state sits in a band above the words with a gold dot for every club. The line-work is kept out from behind the words (measured: 8.9:1 at worst, section 11).
- **Club covers.** Each club gets the parishes around its meeting place, its own dot in gold with a soft halo, its neighbours' dots smaller. Every cover is different, accurate and drawn automatically from the club's listed coordinates; a club that moves gets a new cover by itself.
- **Scholastic.** Line-work in the title band, and "Your first tournament, in four steps" drawn as four simple icons (check in, play each round, wait between rounds, awards) that answer the parents' questions before they open them.
- **Elsewhere.** The default share card (below), the newsletter's section dividers, certificates, the 404 page.

**Motifs that are tasteful, and ones to avoid.**

| Use | Avoid |
|---|---|
| Parish lines, the coast and the big lakes, from public-domain data | The fleur-de-lis: worn out, and tied to a football team |
| River meanders (the 1944 meander-belt maps are public domain), as fine contour lines | Mardi Gras masks and beads, jazz trumpets |
| Live oak and cypress silhouettes, used sparingly as corner ornaments | Crawfish, alligators and pelicans as cartoons (the pelican also reads as a basketball team) |
| Regional textures, quietly: pine rows for the north, marsh grass for the coast, prairie lines for Acadiana | The state seal and flag: official insignia, and they read as a government office |
| The rook-state mark, always the same drawing | Spanish moss and "laissez les bons temps rouler" clichés |
| The 8 by 8 grid as a quiet frame for the 64 parishes (for a poster or a certificate) | A different motif on every page: one family, used the same way everywhere |

- **Pros.** No consent questions at all; consistent; works for every club, including the ones that will never send a photo; tiny files (a few KB of SVG), so it costs nothing in speed; reads well in dark mode; uses data and code the site already has.
- **Cons.** No people, so less warmth; maps can feel like a government website if overdone; does not show a parent what a first tournament looks like; icons need a careful hand.
- **Effort:** S to M (a developer: two to four days for covers, hero and share card). **Cost:** $0 in-house; $500 to $1,500 if a designer draws the icon set and a one-page pattern guide. **Time to ready:** 1 to 3 weeks. **Risk:** low.
- **The association must:** approve the parish motif; decide whether club covers keep 25 club colours or move to the brand navy with gold; approve the dot and halo; decide whether the drawn icons are done in-house or by a designer.

### E. This week, with no new photos

**What it is.** The smallest set of changes that fixes what the review saw, using only what the site already has.

| | Computer, 1280 wide | Phone, 390 wide |
|---|---|---|
| Home hero | <img src="photography-options/home-e-1280-light.jpg" width="520" alt="Option E hero: today's hall photo under a lighter overlay with a lower crop"> | <img src="photography-options/home-e-390-light.jpg" width="190" alt="Option E hero on a phone: the hall photo as a band above the words"> |
| Club cover | <img src="photography-options/club-e-1280-light.jpg" width="520" alt="Option E club cover: the club's colour with Louisiana's outline and a gold dot, no checkerboard"> | <img src="photography-options/club-e-390-light.jpg" width="190" alt="Option E club cover on a phone"> |
| Scholastic | <img src="photography-options/scholastic-e-1280-light.jpg" width="520" alt="Option E Scholastic page: a dashed slot for the existing scholastic photo, only if releases are on file"> | <img src="photography-options/scholastic-e-390-light.jpg" width="190" alt="Option E Scholastic page on a phone"> |

<details><summary>Option E, dark mode</summary>

| | Computer, 1280 wide | Phone, 390 wide |
|---|---|---|
| Home hero | <img src="photography-options/home-e-1280-dark.jpg" width="520" alt="Option E hero, dark mode"> | <img src="photography-options/home-e-390-dark.jpg" width="190" alt="Option E hero on a phone, dark mode"> |
| Club cover | <img src="photography-options/club-e-1280-dark.jpg" width="520" alt="Option E club cover, dark mode"> | <img src="photography-options/club-e-390-dark.jpg" width="190" alt="Option E club cover on a phone, dark mode"> |
| Scholastic | <img src="photography-options/scholastic-e-1280-dark.jpg" width="520" alt="Option E Scholastic page, dark mode"> | <img src="photography-options/scholastic-e-390-dark.jpg" width="190" alt="Option E Scholastic page on a phone, dark mode"> |

</details>

**The changes, precisely** (all in `src/components/home/HomeHero.tsx` and `src/areas/clubs/components/ClubCover.tsx`):

1. **Lighter overlay.** Remove the photo's `filter: brightness(0.6) saturate(0.85)`. Replace the gradient with one that stays dark only where the words are and opens up beyond them, plus a short dark band under the trust line:
   `linear-gradient(0deg, rgba(13,19,34,.85) 0, rgba(13,19,34,0) 120px), linear-gradient(90deg, rgba(13,19,34,.92) 0%, rgba(13,19,34,.86) 34%, rgba(13,19,34,.78) 47%, rgba(13,19,34,.45) 60%, rgba(13,19,34,.18) 78%, rgba(13,19,34,.08) 100%)`.
   Measured over a pure-white photo, every line of text keeps at least 5.7:1 (today 6.6:1); over the real hall photo 6.4:1. A first, lighter attempt failed on the subtitle (3.9:1), which is why the stops are where they are.
2. **The Next up panel gets more opaque** (from 55 to 78 percent navy). With a brighter photo behind it, its small text would otherwise fail over light patches.
3. **Lower crop.** `object-position: 50% 72%` on a computer keeps boards and players instead of the ceiling; on a phone, `38% 80%`.
4. **Sharper file.** Add the existing 1600 pixel AVIF and WebP files to the list (each under the 200 KB budget). A lighter overlay shows the blur that the dark filter hid.
5. **On phones, the photo as a band.** Show the photo 220 pixels tall above the words, untouched, and put the words on solid navy (measured 8.9:1, today 4.9:1). It is also sharper: a phone now shows the whole width of the photo instead of an enlarged slice. The top section grows by about 210 pixels on a phone; review item 3's cuts (about 500 pixels on a phone, by the review's count) more than make up for it.
6. **Club cover without the checkerboard.** Keep the club's colour as the ground and draw Louisiana's outline with a gold dot where the club meets, from the Tournaments map's outline and projection and the club's coordinates. No words on the cover, as today.
7. **Scholastic.** Nothing new this week, unless releases are on file for the existing scholastic photo (slide 2); if they are, use it as a band under the title. If not, wait for D and C.
8. **Consent check of what is already published.** The current hero photo shows identifiable children. If nobody can confirm that their families agreed, switch the homepage to D's no-photo version until new photos arrive.

- **Pros.** Visible improvement in days; no new consent questions beyond the existing photos; tiny code change; nothing to buy.
- **Cons.** Still the same hall photo, which could be anywhere; nothing new for Scholastic; the phone hero gets taller.
- **Effort:** S (about a day, with checks). **Cost:** $0. **Time to ready:** this week. **Risk:** low.
- **The association must:** approve; confirm the consent status of the existing photos.

### F. Hybrid and phased (recommended)

**What it is.** E now, D within a month, the consent groundwork and one C day before the spring scholastic season, then A for good. The pictures below show the end of the first season: the homepage photo comes from the library or the commissioned day and changes each season, with the parish line-work as the constant frame on the words' side; club covers carry the club's photo beside its parish map when the club sends one (and D's map alone until then); the Scholastic page shows a tournament day in photos that need no faces, laid out as the four steps.

| | Computer, 1280 wide | Phone, 390 wide |
|---|---|---|
| Home hero | <img src="photography-options/home-f-1280-light.jpg" width="520" alt="Option F hero: a library photo under the lighter overlay, with faint parish lines on the words' side"> | <img src="photography-options/home-f-390-light.jpg" width="190" alt="Option F hero on a phone"> |
| Club cover | <img src="photography-options/club-f-1280-light.jpg" width="520" alt="Option F club cover: the club's photo beside its parish map"> | <img src="photography-options/club-f-390-light.jpg" width="190" alt="Option F club cover on a phone: the photo with a small parish map inset"> |
| Scholastic | <img src="photography-options/scholastic-f-1280-light.jpg" width="520" alt="Option F Scholastic page: a hands-and-boards photo in the title band and four steps illustrated with photos that need no faces"> | <img src="photography-options/scholastic-f-390-light.jpg" width="190" alt="Option F Scholastic page on a phone"> |

<details><summary>Option F, dark mode</summary>

| | Computer, 1280 wide | Phone, 390 wide |
|---|---|---|
| Home hero | <img src="photography-options/home-f-1280-dark.jpg" width="520" alt="Option F hero, dark mode"> | <img src="photography-options/home-f-390-dark.jpg" width="190" alt="Option F hero on a phone, dark mode"> |
| Club cover | <img src="photography-options/club-f-1280-dark.jpg" width="520" alt="Option F club cover, dark mode"> | <img src="photography-options/club-f-390-dark.jpg" width="190" alt="Option F club cover on a phone, dark mode"> |
| Scholastic | <img src="photography-options/scholastic-f-1280-dark.jpg" width="520" alt="Option F Scholastic page, dark mode"> | <img src="photography-options/scholastic-f-390-dark.jpg" width="190" alt="Option F Scholastic page on a phone, dark mode"> |

</details>

**Why "no faces needed" on Scholastic.** Hands on pieces, a clock being pressed, the check-in table, the trophy table, players from behind in a full hall: these show a parent exactly what the day is like, and they need no release from any child. Faces of consented players can come later, from the commissioned day, where consent is collected at registration. It is the safest way to fill the most sensitive page first.

- **Pros.** Something visible this week; every step is small and reversible; the graphic system covers the gaps while photos accumulate, so the site never waits on volunteers; cash cost limited to one photographer day.
- **Cons.** Needs one owner to keep it moving for a season; two visual languages (photo and line-work) need the discipline of section 11's rules to stay one family.
- **Effort:** S, then M, then ongoing. **Cost:** year one about $600 to $2,500 (mostly the photographer; more if a designer draws D's icons; legal review of the forms extra). **Time to ready:** first results this week; the end state above by the end of the spring scholastic season. **Risk:** low.
- **The association must:** the decisions in section 12, most of all the owner, the release forms and the budget for one day.

### The default share card

Every link to the homepage, a tournament or most pages shows `og-default.jpg`. Today it is the dimmed hall with the full-colour logo on a white tile: small, dark and full of identifiable people. Two proposals, at half size:

<img src="photography-options/share-before.jpg" width="420" alt="Today's share card: a dim hall photo with the full-colour logo on a white tile"> <img src="photography-options/share-d.jpg" width="420" alt="Proposed share card without a photo: the rook-state mark, the name, Since 1915, and the state in parish lines with a dot for every club"> <img src="photography-options/share-f.jpg" width="420" alt="Proposed share card with a photo: the mark and the name on navy at the left, one photo on the right">

Rules for the card: 1200 by 630; everything that matters inside the dashed safe area, so the 1.91:1 crop (Facebook, LinkedIn) and the 2:1 crop (X) both keep it; no small text (Apple's guidance is to avoid text in preview images; the page's title travels beside the card anyway); the name in the serif, the rook-state mark in cream. The D card can ship with option D; the F card once a library photo exists.

---

## 6. Side by side

**At a glance.** Each page today and under every option, light mode, on a computer (the homepage board is in section 1).

<img src="photography-options/overview-club-1280.jpg" width="720" alt="A club page cover today and under options A to F, on a computer">

<img src="photography-options/overview-scholastic-1280.jpg" width="720" alt="The Scholastic page today and under options A to F, on a computer">

<details><summary>The same boards on a phone</summary>

<img src="photography-options/overview-home-390.jpg" width="720" alt="The homepage hero today and under options A to F, on a phone">

<img src="photography-options/overview-club-390.jpg" width="720" alt="A club page cover today and under options A to F, on a phone">

<img src="photography-options/overview-scholastic-390.jpg" width="720" alt="The Scholastic page today and under options A to F, on a phone">

</details>

| | A. Community library | B. Stock and public domain | C. Commissioned day | D. Graphic system | E. This week | F. Hybrid (recommended) |
|---|---|---|---|---|---|---|
| Looks like Louisiana | Yes, every region in time | Places yes; chess no | One venue | Yes, everywhere | A little | Yes |
| Shows LCA's own people | Yes | No | Yes | No | Today's photo | Yes |
| Shows a parent a first tournament | Yes | No | Yes, best | Drawn steps | No | Yes |
| Consent work | High, ongoing | Low (details, places) | Medium, one day | None | Check existing photos | Medium |
| Cash cost, year one | $0 to $300 | $0 to $300 | $450 to $2,500 | $0 to $1,500 | $0 | $600 to $2,500 (more with a designer) |
| Time to first result | 4 to 8 weeks | 1 to 2 weeks | 3 to 8 weeks | 1 to 3 weeks | This week | This week |
| Effort | M, ongoing | S | M | S to M | S | S, M, ongoing |
| Keeps working without volunteers | No | Yes | Yes, until photos age | Yes | Yes | Yes |
| Main risk | A child's photo without consent | License or credibility | Single-room look | Cold if overdone | Taller phone hero | Needs an owner |

---

## 7. How well-run organizations handle photography

Patterns worth borrowing, with where each one lands here. Sources are in Appendix B, which marks the few pages that could only be read through a search index.

| Organization (field) | What they do | What the association can borrow |
|---|---|---|
| FIDE (chess federation) | Photographers work in the playing area only at the start of a round (its media rules: the first 10 minutes of standard games, 3 of rapid and blitz; flash only in the first 5), silent shutters; official photos credited "FIDE / photographer" | The house rule for LCA events (section 10) and a fixed credit format |
| US Chess (scholastic regulations, 2026 to 2027) | No spectators in the playing hall during play; parents take photos before the round starts; outside media need approval; a photo area at awards | The same at LCA scholastic events: parents' photos before the round, a photo spot at awards |
| A junior chess club in England (scholastic chess) | Written parental consent at enrolment; first name only on its website and social media; children shown taking part | Consent at registration; the association goes one step further: no names with photos of minors |
| Little League (youth sport) | Written parental permission before any child's photo is posted; children's contact details never online; parents can opt out; published rules for how players must look in media (correct equipment) | Opt-outs; and the chess version of "correct equipment": the board check in section 5B |
| Boys & Girls Clubs of America (youth) | "Sincere moments that do not seem staged"; five named kinds of shot; minors by first name or first name and initial | A short named shot list (section 9) |
| 4-H (youth, two state programs) | One to three young people absorbed in an activity, shot at their eye level, no flash, uncluttered background; consent at registration, signs at the entrance, no name tags in shots, children without consent photographed from behind and never left out | Eye-level, no-flash, from-behind rules in the brief; signs and lanyards at check-in |
| Rotary International (federated clubs) | Unposed "people of action"; no posed line-ups, handshake-and-grin or big-cheque photos; written consent from everyone visible | Award line-ups are not the main imagery; candid play is |
| Habitat for Humanity (federated nonprofit) | Four photo types with "is / is not" lists; the best pictures large, the rest small; photos of people retired after three years; local branches share one central library | One library the clubs share; a three-year review |
| East Bay Community Foundation (nonprofit) | No abstract, metaphorical or staged pictures; words only over calm areas, with a gradient or a box; "avoid over-dramatizing with deep shadows and dark overlays"; signed releases | Exactly the hero problem of item 22, and its fix |
| Girls Who Code (youth education) | Words beside a photo by default, over it only on a large calm area; a line-drawn motif where there is no photo | Option C's photo band; option D's line-work |
| Save the Children, UNICEF (child-focused charities) | Every picture credited; never a constructed scenario; a child at risk is renamed and not recognizable | Honest captions, credits, and the strict line on minors |
| University of Wisconsin-Madison, University of Notre Dame (universities) | Natural, unscripted moments in natural light; leave open space in the frame for words; one central photo library; crop but never flip a picture or add or remove people | The brief's framing rule and the integrity rule |
| VisitBritain (national tourism) | Hero pictures show people or signs of life; no posed, catalogue-style people; shoot wide so one frame can be cut from a tall phone story to a wide web header; credit "organization / photographer" | Shoot wide; the club cover crops differ by device |
| Gulf Shores and Orange Beach Tourism (Gulf South destination) | A shared partner library behind a password; photographers keep copyright; a set credit line | Club reps get read access to the library |
| Rijksmuseum (museum) | Image first; the right crop and size for each screen | Different crops for phone and computer (the phone band) |
| US National Park Service (heritage) | The Unigrid system: a black title band, one bold picture and a map, the same everywhere; the arrowhead never altered | Navy band, one photo, the parish map: option F |
| Arizona State University, National Wildlife Federation (graphic patterns) | A topographic pattern in one flat colour at 15 to 30 percent behind small text, never mixed with other patterns; words in a solid container | Option D's rules: one motif, faint, out from behind words |
| GOV.UK (government) | A text-led homepage with few pictures; no words inside pictures | The share card with no small text |
| US Chess news, Toastmasters, the English Chess Federation (club directories) | Uniform cards with a logo when there is no photo; club finders built on a map and a list, with no club photos at all | A club page does not need a photo to be good; it needs a good fallback |
| Meetup (community) | A 16:9 cover; without one, the group's photo, then a generic placeholder | The fallback chain: club photo, then the parish map, never a generic pattern |
| A Premier League documentary project (sports league, agency case study) | "Real moments" photographed at every ground so every club appears | A library organized by region so every region appears |

---

## 8. Recommendation and ranked plan

**Recommendation: option F.** It improves the site this week, never leaves a page waiting on volunteers, protects children by design, and ends with the association's own people on its own pages. No other option does all four. D is the backbone that makes it work: no club, page or share card is ever without a good picture again.

| Rank | What | When | Who | Cost | Notes |
|---|---|---|---|---|---|
| 1 | Option E: lighter overlay, lower crop, 1600 file, opaque panel, phone photo band; club cover without the checkerboard | This week | Web volunteer | $0 | About a day; run the contrast check (section 11) |
| 2 | Confirm consent for every published photo (hero, share card, the other slides, champion portraits of minors) | This week | Board | $0 | Swap in D's no-photo version where consent cannot be confirmed |
| 3 | Option D: parish covers for all 25 clubs, homepage line-work, the D share card, the Scholastic four steps | Weeks 2 to 4 | Web volunteer, optional designer | $0 to $1,500 | Decide club colours first (section 12) |
| 4 | Photo policy, release forms (adult, parent), registration consent question, opt-out lanyards and signs, a shared library and log, a photo coordinator | Weeks 1 to 6 | Board, a lawyer, web volunteer | Legal review | The groundwork for everything with people in it |
| 5 | Option C: one photographer day at the state scholastic championship or the largest LCA-run event | Spring scholastic season | Board, TD, photographer | $450 to $2,500 | Consent collected at that event's registration |
| 6 | Option A: regional volunteers and clubs send photos against the brief; club covers become photo plus parish map | From the spring, ongoing | Photo coordinator, club reps | $0 to $300 a year | Review people photos every three years |
| 7 | Seasonal homepage photo, changed by hand (never a carousel) | Each season | Photo coordinator | $0 | Re-run the contrast check each time |
| 8 | Fix the pipelines: sized copies for club photos, sized copies on the homepage honour roll, 1200 pixel newsletter pictures, reserved sizes on Board, alt text on news posts | Alongside | Web volunteer | $0 | Section 4 |
| 9 | Stock only for details and public-domain places, logged and in duotone | As needed | Web volunteer | $0 to $300 | Never as a stand-in for LCA players |

---

## 9. One-page photo brief for clubs and volunteers

*Print this page or send it as it is.*

**Why.** The association's website should show real Louisiana chess: our players, our rooms, our towns. Your photos make that possible. Thank you.

**Before you shoot**
- Shoot only where the association or the club has consent in place (check-in will tell you). Anyone wearing a no-photo lanyard or sticker is never photographed, not even in the background.
- In the playing room only with the TD's permission, at the start of a round, and never in the last minutes of a game. No flash during play; silent shutter; never lean over a board.
- Never photograph in restrooms or changing areas.

**What to shoot** (a good event gives 8 to 12 of these)
1. The room, wide, from the back, in round 1 (shows the size of the event).
2. Hands on pieces and a clock being pressed (close; no faces needed).
3. Two players shaking hands before a game (adults, or consented players).
4. The TD at work, the pairings sheet on the wall.
5. Check-in and the volunteers.
6. The analysis or skittles room, players going over a game.
7. Where parents wait (no faces needed).
8. The awards table and trophies; the awards moment only with consent.
9. **The venue from outside**, with its sign or its street: this is what makes it Louisiana.
10. For clubs: a club night, a lesson, the room set up before players arrive.

**How to frame it**
- Horizontal (landscape) for almost everything. Shoot a little wider than you think: the site crops.
- For a club cover, keep the subject in the middle third of the frame, top to bottom and side to side.
- For a homepage photo, leave the left two-thirds calm (plain wall, out-of-focus room) and put the interest on the right.
- At eye level; no extreme angles; tidy background (bags, bottles, phones out of the way where you can).
- Check the board: light square in each player's near right corner, queen on her own colour, clocks and scoresheets in view. No staged shots, no toppled kings.

**Quality**
- Phone or camera at its highest quality; at least 2400 pixels on the long side. No digital zoom; walk closer instead.
- Window light is best; no beauty or portrait filters; hold still or brace on a table.
- Send the original file, not a copy from a messaging app (they shrink pictures).

**Never**
- A child's name, school, team shirt or town with a photo, in a caption or in a file name.
- Name badges, legible scoresheets with names, phone or laptop screens.
- An upset or crying child, or anyone in an unflattering moment.

**How many and how to send**
- Take 30 to 60 frames; send your best 10 to 15 within a week.
- Upload to the association's shared photo folder for that event, add a line to the log (date, event, region, your photographer code, what consent covers it), then delete the copies from your phone.
- File names: `YYYY-MM-DD_event_region_subject_number.jpg`, for example `2027-03-20_state-scholastic_baton-rouge_hands-on-board_014.jpg`. No people's names.

**Credit.** You may ask to be credited by name or not at all; tell the photo coordinator once.

---

## 10. Consent and release checklist

*Not legal advice. It reflects common practice and the sources in Appendix B. Have a lawyer check the release wording and this checklist before use, and the school district for anything on a campus.*

**For every photo of a recognizable person used on the website, in newsletters, on social media, in print or in fundraising**
- [ ] A signed release, or a consent question answered "yes" at registration, covering: website, social media, newsletters, print, press, grant reports and fundraising appeals (Louisiana's 2022 law treats promoting and fundraising as commercial purposes and has no nonprofit exemption).
- [ ] It says how to withdraw consent and what happens then: the association stops new use and removes the photo from the site and the library within seven days; printed copies already handed out cannot be recalled.
- [ ] The release reference is recorded next to the photo in the library log.

**For minors (under 18 in Louisiana)**
- [ ] A parent or guardian signs; the child is asked too, and a child's "no" is respected.
- [ ] A minor is never named, captioned by name, school or town, or identifiable by a name tag or team shirt, in any photo the association publishes.
- [ ] A visible opt-out at events: a lanyard or sticker from check-in; photographers never photograph a child wearing one, even in the background; the child is not left out of the activity.
- [ ] No photography in restrooms or changing areas (the US Center for SafeSport requires this of the sports bodies it oversees).
- [ ] Photos taken in public view only, by the association's named photographers or with the TD's permission.
- [ ] The US Chess Safe Play policy applies to affiliates and state chapters: check the association's own practice against it.
- [ ] Scholastic champions who are minors: publish a portrait only with a parent's written consent; otherwise use the initials tile.

**For schools**
- [ ] On a campus during school hours, the school's permission to be there and to photograph (R.S. 17:416.10).
- [ ] The school's or district's written permission for photos of its students at a school-run event; a district's own media form covers the district, not the association.
- [ ] Never ask a school for photos of students: Louisiana schools may not release personally identifiable student information without a parent's written authorization (R.S. 17:3914).

**At LCA events**
- [ ] A sign at check-in: "Photos are being taken for the association's website and newsletter. Ask here for a no-photo lanyard."
- [ ] The consent question in that event's registration, and the list available to the photographer.
- [ ] House rules for photographers: the playing room only at the start of a round with the TD's permission; no flash during play; parents' photos before the round; a photo spot at awards.

**For pictures the association did not take**
- [ ] Stock: the license allows promotional use; not "editorial use only"; recognizable people only with a release the agency warrants.
- [ ] Creative Commons: credit as required (title, author, source, license, "cropped"); no words over share-alike or no-derivatives pictures; avoid non-commercial pictures on promotional pages.
- [ ] Public domain: check that the item really is (contractor and third-party photos are not); no government insignia.
- [ ] A commissioned photographer: a written license (perpetual, non-exclusive, all the uses above, cropping allowed), no resale of minors' pictures, the association's release process.

**Storage and retention**
- [ ] One shared folder on an association-owned account; access for the photo coordinator and web volunteers only.
- [ ] Volunteers delete their own copies after uploading.
- [ ] Photos of people reviewed every three years; any no longer needed are deleted.
- [ ] Releases kept for as long as the photo is used, and for a period afterward that the lawyer sets (claims under the 2022 law prescribe after two years).

**Ask a lawyer or the school district before:** using the release or registration wording; using any photo in a paid advertisement or a fundraising appeal; any photo taken on a campus or of a school team; signing a photographer's agreement; using a share-alike picture with words over it; answering a removal request you are unsure about.

---

## 11. Accessibility notes

**Contrast over photos (WCAG 2.2, 1.4.3: 4.5:1 for normal text, 3:1 for large).** The test used here is the strict version of the W3C's quick check: swap the photo for pure white, make the text transparent, and compare each line's colour with the lightest pixel behind it. A treatment that passes this passes over any photo.

| Hero treatment | 1280, worst case (white photo) | 1280, real hall photo | 390, worst case | 390, real hall photo |
|---|---|---|---|---|
| Today | 6.6:1 | 7.6:1 | 4.9:1 | 6.2:1 |
| Lighter overlay on computers, photo band on phones (A, E, F) | 5.7:1 | 6.4:1 | 8.9:1 | 8.9:1 |
| Duotone (B) | 7.9:1 | | 8.9:1 | |
| Parish line-work (D) | 8.9:1 | | 8.9:1 | |
| Photo band above the words (C) | Words on solid navy | | Words on solid navy | |

Rules that follow:
- Keep the overlay at 78 percent navy or more wherever small text sits; open it up only beyond the words.
- The Next up panel at 78 percent navy or more once the photo is brighter.
- No line-work, dot or bright detail directly behind words (option D's first version failed at 2.4:1 until the line-work was kept out).
- Re-run the check for every new homepage photo and at every width, in light and dark: a crop that works at 1280 can put a bright window behind the headline at 820.
- Never put words over a face.

**Alt text.**
- Decorative pictures get `alt=""`: the homepage photo and the line-work carry no information the page does not say in words (the code does this today). A club's photos, the cover included, read the description the club writes as their alt text; the rules below apply to it.
- Pictures that carry information get a short description that leads with the action, about 15 words: "Players at boards in round 1 of a club's Saturday tournament". Say "player" or "person", not a guess at gender.
- **Never a minor's name, school or town** in alt text, captions or file names. The club editor's own help already says "no children's names"; keep that rule everywhere.
- Officer portraits: the officer's name, as now. Champion portraits: the name is beside the picture in text, so `alt=""` avoids reading it twice.
- No words inside pictures (share cards included), except the name as a wordmark.

**Other.**
- Nothing moves: no carousels or slideshows (WCAG 2.2.2). Change the homepage photo by hand each season.
- Reserve every picture's width and height so the page does not jump while pictures load (club pages and Board jump today).
- Dark mode: photos untouched, the same overlays; line-work in gold reads on both navies; inserted panels follow the page's own colour tokens.
- Speed: the homepage file stays at 200 KB or less for a phone; the first picture eager, all others lazy; line-work as SVG (a few KB).

---

## 12. Decisions the association must make

1. **The plan.** Option F as ranked in section 8, or another option.
2. **An owner.** Who is the photo coordinator, and which board member answers for photography?
3. **Release forms and registration.** Approve the adult and parent forms and the registration consent question, after a lawyer's review; and the budget for that review.
4. **Minors on the website.** Faces of consented children, or "hands, backs and whole rooms" only until the commissioned day? (Recommended: the second until consent at registration is in place.)
5. **Scholastic champions.** Portraits of champions who are minors: with a parent's written consent only, or never? Names stay on the honour roll either way, as results.
6. **The photographer day.** Budget ($450 to $2,500) and which event.
7. **Club covers.** Keep the 25 club colours, or move every cover to the brand navy with the parish map? (Recommended: navy and gold; the club's colour can live on its initials tile.)
8. **Stock.** Allowed for details and public-domain places only, in duotone, with a credit? Or not at all?
9. **Existing photos.** Confirm consent for the hero photo, the other slides and the share card, or retire them.
10. **Retention and access.** Where the library lives, who can open it, how long people photos are kept (recommended: reviewed every three years) and how fast a removal request is honoured (recommended: seven days).

---

## Appendix A. How the mockups were made, and their limits

- **Build and data.** `main` at `d46d0f7`, built with the project's own build command and served locally. The pages' data came from the live site's public API by GET only: seven reads in all (`/api/announcement`, `/api/clearinghouse?upcoming=true`, `/api/posts?limit=12`, `/api/champions`, `/api/clubs`, one club's page answer and its logo). Every other request to another host was refused, every write was refused, and signed-in endpoints were answered with 401, as the review's before-and-after pictures were made. To count club cover photos, the 25 club page answers were also read once, by GET.
- **Pictures.** A headless browser at 1280 by 900 and 390 by 844, light and dark (the device setting and the saved Appearance choice), one device pixel per CSS pixel. Each option is the live page with its own picture elements swapped for placeholder tiles and its styles changed in the page, as described under each option; the club page is Baton Rouge Chess Club. Then cropped to the part of the page that matters, scaled to 50 percent (computer) and 80 percent (phone) and saved as JPEG with a one-line label. The phone's bottom tab bar, which is fixed to the window, is hidden in the full-length phone pictures.
- **What is real and what is not.** The layout, the fonts, the data and the site's own colours are real. The only photographs shown are the site's own: its hero photo (in "Today" and option E) and today's share card. Every other picture is a drawn placeholder tile with a caption naming its slot, or line-work drawn from the site's own public-domain map data (Census Bureau county boundaries, 2017, already in the repository), with club dots placed by the site's own projection from each club's listed coordinates. Names of people inside event titles and organizer fields are hidden.
- **Share cards.** Drawn on their own at 1200 by 630 from the brand colours, the site's serif, the rook-state mark (the path of `public/favicon.svg`) and the same parish line-work, then shown at half size; today's card is `public/og-default.jpg` itself, at half size.
- **Contrast.** Measured on the live layout with each option applied: the photo replaced by pure white (and, separately, kept as the real photo), all text in the top section made transparent, then for every line of text the lightest pixel behind it compared with the line's colour. Lines with their own opaque background (the search box, the gold button) and text hidden for screen readers were left out.
- **Limits.** Mockups are page edits, not code: a real change also needs the switches, tests and checks the project uses. Placeholder captions use the browser's default sans-serif. Real photos will crop and read differently from tiles. The Scholastic page shown is the live one (the parent guide on, the new Scholastic page off). Prices are national marketplace figures, not Louisiana quotes. Legal points are pointers, not advice.

## Appendix B. Sources

Read in December 2026. "Index only" means the page could not be opened directly and the fact comes from a search index summary.

**Licensing**
- Unsplash license and terms: https://unsplash.com/license, https://unsplash.com/terms; Unsplash+ license and prices: https://unsplash.com/plus/license, https://unsplash.com/plus
- Pexels license and terms: https://www.pexels.com/license/, https://www.pexels.com/terms-of-service/
- Pixabay terms: https://pixabay.com/service/terms/
- Adobe Stock license and plans: https://stock.adobe.com/license-terms, https://stock.adobe.com/plans
- iStock license, FAQ and plans: https://www.istockphoto.com/legal/license-agreement, https://www.istockphoto.com/faq/basics, https://www.istockphoto.com/plans-and-pricing
- Shutterstock, commercial versus editorial: https://submit.shutterstock.com/help/en/articles/10594752-what-is-the-difference-between-commercial-and-editorial-content
- Creative Commons FAQ, attribution, non-commercial: https://creativecommons.org/faq/, https://wiki.creativecommons.org/wiki/Recommended_practices_for_attribution, https://wiki.creativecommons.org/wiki/NonCommercial_interpretation; Flickr licenses: https://www.flickr.com/creativecommons/
- Wikimedia Commons on identifiable people: https://commons.wikimedia.org/wiki/Commons:Photographs_of_identifiable_people, https://commons.wikimedia.org/wiki/Template:Personality_rights
- 17 U.S.C. 105: https://www.law.cornell.edu/uscode/text/17/105; USGS: https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits; NASA: https://www.nasa.gov/nasa-brand-center/images-and-media/; NPS: https://www.nps.gov/aboutus/disclaimer.htm; NOAA: https://www.noaa.gov/noaa-collections/photo-library; DVIDS: https://www.dvidshub.net/about/copyright
- Library of Congress, HABS/HAER/HALS: https://www.loc.gov/pictures/collection/hh/ (index only); Free to Use and Reuse: https://www.loc.gov/free-to-use/
- 1944 meander-belt maps: https://pdimagearchive.org/images/03c7ce69-c0c7-4131-b0f7-85924627a30a, https://sites.law.lsu.edu/coast/?p=550
- Louisiana Office of Tourism media services: https://press.explorelouisiana.com/press/media-services; State Library policies: https://library.la.gov/about-us/publications/policies; Louisiana Digital Library guide: https://libguides.tulane.edu/digital_collections/LDL

**Law and consent** (pointers, not advice)
- Louisiana right of publicity, R.S. 51:470.1 and following (2022): https://www.legis.la.gov/legis/Law.aspx?d=1295748, https://www.legis.la.gov/legis/Law.aspx?d=1295750, https://www.legis.la.gov/legis/Law.aspx?d=1295751
- Louisiana Civil Code art. 29 (majority at 18): https://www.legis.la.gov/legis/Law.aspx?d=109928
- R.S. 17:3914 (student information): https://www.legis.la.gov/Legis/LawPrint.aspx?d=920124; R.S. 17:416.10 (visitors on campus): https://www.legis.la.gov/legis/Law.aspx?d=81026
- FERPA directory information and photos: https://www.law.cornell.edu/cfr/text/34/99.3, https://studentprivacy.ed.gov/faq/faqs-photos-and-videos-under-ferpa
- Name and likeness basics: https://www.dmlp.org/legal-guide/using-name-or-likeness-another
- Copyright ownership and transfers: https://www.copyright.gov/engage/photographers, https://www.law.cornell.edu/uscode/text/17/204
- US Center for SafeSport, 2025 MAAPP: https://uscenterforsafesport.org/2025-maapp
- Little League social media policy: https://www.littleleague.org/playing-rules/position-policy-statements/creation-maintenance-social-networking-sites-local-leagues/
- Girl Scouts online safety checkpoints: https://www.girlscouts.org/content/dam/girlscouts-gsusa/forms-and-documents/cookie/digitalcookie/GSUSA_Computer-and-Internet-Use_Safety-Activity-Checkpoints.pdf
- Texas A&M AgriLife, photographing minors at events: https://txmn.tamu.edu/wp-content/uploads/2025/12/Best-Practices-for-Photographing-Minors-at-Events-AgriLife.pdf
- NSPCC, photography and sharing images: https://learning.nspcc.org.uk/safeguarding-child-protection/photography-and-sharing-images
- UK schools guidance on photos and consent: https://www.gov.uk/guidance/data-protection-in-schools/taking-and-using-photos-and-videos-and-using-cctv-in-schools
- US Chess Safe Play policy: https://new.uschess.org/sites/default/files/media/documents/us-chess-safe-play-guidelines.pdf; rulebook: https://new.uschess.org/sites/default/files/media/documents/us-chess-rule-book-online-2026.pdf; scholastic regulations 2026 to 2027: https://new.uschess.org/sites/default/files/media/documents/us-chess-scholastic-regulations-2026-2027-v1.0_8-9-2026.pdf
- FIDE Laws of Chess and media regulations: https://handbook.fide.com/chapter/E012023, https://handbook.fide.com/chapter/C09; a championship's photography guidelines: https://www.fide.com/docs/candidates2022/Photography%20and%20Videography%20Guidelines.pdf

**Rates**
- https://www.thumbtack.com/p/photographer-prices; https://snappr.com/how-much-does-a-photographer-cost/event/baton-rouge-la; https://www.gigsalad.com/Event-Services/Event-Photographer/LA/Baton+Rouge (index only)
- Student rates: https://nationalsecurity.gmu.edu/?p=10310, https://www.gvsu.edu/promotions/photo; a nonprofit and student partnership: https://www.csus.edu/news/newsroom/stories/2023/10/yolo-food-bank.html
- Louisiana camera clubs: https://www.225batonrouge.com/our-city/louisiana-photographic-society-welcomes-anyone-passion-pictures (index only), https://neworleansphotoalliance.org/?p=1266

**Reference patterns (section 7)**
- https://shropshirechess.org/shropshire-junior-chess-club/child-protection-policies/photography-and-filming-policy-statement/
- https://new.uschess.org/news
- https://littleleague.org/downloads/appearance-little-leaguers-media
- https://www.bgca.org/wp-content/uploads/2025/04/20-MKTG-0429-OurBranding-StyleGuide2021.pdf
- https://youth.extension.wisc.edu/files/2021/06/4-H-Council-Photo-Guidelines.pdf
- https://brandcenter.rotary.org/en-us/our-brand/brand-elements/images-and-videos
- https://habitatocala.org/wp-content/uploads/2023/09/HFHMC-US-Brand-Guide-1.pdf
- https://www.ebcf.org/wp-content/uploads/2023/01/EBCF_BrandGuidelines_v2.0.pdf
- https://girlswhocode.com/assets/downloads/GWC_DesignGuide_Short_z3-2.pdf
- https://www.savethechildren.org.uk/content/dam/global/reports/save_the_children_image_statement_principles.pdf, https://www.unicef.org/media/reporting-guidelines
- https://brand.wisc.edu/visual-identity/photography/, https://onmessage.nd.edu/photo-and-video/
- https://www.visitbritain.org/sites/ind/files/2026-02/06_P1104508_BRAND_GUIDELINES_PHOTOGRAPHY.pdf
- https://www.gulfshores.com/sites/default/files/gsobt_photo_policy_1.pdf
- https://q42.nl/en/work/rijks-website1
- https://www.nps.gov/subjects/hfc/a-brief-history-of-the-unigrid.htm
- https://brandguide.asu.edu/brand-elements/design/patterns, https://brandguide.nwf.org/illustration/
- https://guidance.publishing.service.gov.uk/formatting-content/images/
- https://www.toastmasters.org/Find-a-Club/, https://ecf.justgo.com/clubfinder.htm (index only)
- https://help.meetup.com/hc/en-us/articles/39287743789325-How-to-set-and-change-a-group-s-cover-photo (index only)
- https://www.further.group/work/premier-league

**Accessibility and formats**
- WCAG 2.2 contrast and failure F83: https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html, https://www.w3.org/WAI/WCAG22/Techniques/failures/F83
- Alt text decision tree: https://www.w3.org/WAI/tutorials/images/decision-tree/; describing people: https://www.cooperhewitt.org/cooper-hewitt-guidelines-for-image-description/
- Hero images and loading: https://web.dev/articles/optimize-lcp, https://caniuse.com/avif
- Share images: https://developers.facebook.com/docs/sharing/webmasters/images, https://www.linkedin.com/help/linkedin/answer/46687, https://developer.apple.com/documentation/technotes/tn3156-create-rich-previews-for-messages
- Email pictures: https://www.litmus.com/blog/understanding-retina-images-in-html-email/, https://www.caniemail.com/features/image-webp/

**Chess authenticity**
- Boards set up wrong in film: https://en.chessbase.com/post/movie-che-scenes-where-the-board-is-set-up-wrong; stock and staged board errors: https://www.chess.com/article/view/the-11-worst-chessboard-photos (index only)
- FIDE equipment standards: https://handbook.fide.com/chapter/StandardsOfChessEquipment2022

## Appendix C. Picture index

All in [`photography-options/`](photography-options/). Names are `<page>-<option>-<width>-<light|dark>.jpg`, where page is `home`, `club` or `scholastic`, option is `before` or `a` to `f`, and width is `1280` (shown at 640) or `390` (shown at 312). That is 84 pictures.

| File | Shows |
|---|---|
| `overview-home-1280.jpg`, `overview-home-390.jpg` | The homepage top today and under A to F, light, computer and phone |
| `overview-club-1280.jpg`, `overview-club-390.jpg` | The club cover today and under A to F |
| `overview-scholastic-1280.jpg`, `overview-scholastic-390.jpg` | The Scholastic page today and under A to F |
| `share-before.jpg` | Today's default share card, at half size |
| `share-d.jpg` | Proposed share card without a photo |
| `share-f.jpg` | Proposed share card with one photo |
