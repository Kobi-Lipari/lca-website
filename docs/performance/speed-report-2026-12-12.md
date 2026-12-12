# Speed report, 12 Dec 2026 (after the new homepage went live)

Measured against https://www.louisianachess.org with headless Chromium, GET only, cache disabled, 3 loads per page per profile (medians below).
Phone: 390 px wide, 4x CPU slowdown, Slow 4G (1.6 Mbit/s down, 150 ms). Desktop: 1350 px wide, no throttling.
Sizes are bytes transferred (compressed). CLS is the sum of shifts not caused by input over the load plus 3 s.

## Results

| Page | Profile | LCP | CLS | Requests | JS KB | CSS KB | Image KB | Total KB |
|---|---|---|---|---|---|---|---|---|
| / | phone | 3756 ms | 0.151 | 43 | 276 | 36 | 154 | 549 |
| /clubs | phone | 7684 ms | 0.729 | 119 | 635 | 42 | 96 | 861 |
| /tournaments | phone | 2860 ms | 0.013 | 62 | 337 | 36 | 17 | 428 |
| /membership | phone | 2504 ms | 0.001 | 46 | 295 | 36 | 17 | 383 |
| /news | phone | 2772 ms | 0.467 | 51 | 292 | 36 | 17 | 384 |
| /champions | phone | 2116 ms | 0.557 | 60 | 311 | 38 | 414 | 801 |
| /run-a-tournament | phone | 2436 ms | 0.000 | 43 | 288 | 36 | 17 | 376 |
| / | desktop | 628 ms | 0.017 | 47 | 276 | 36 | 426 | 821 |
| /clubs | desktop | 2144 ms | 0.407 | 139 | 645 | 42 | 187 | 967 |
| /tournaments | desktop | 920 ms | 0.003 | 62 | 338 | 36 | 17 | 429 |
| /membership | desktop | 928 ms | 0.000 | 46 | 295 | 36 | 17 | 383 |
| /news | desktop | 964 ms | 0.171 | 51 | 292 | 36 | 17 | 384 |
| /champions | desktop | 1264 ms | 0.275 | 73 | 311 | 38 | 526 | 914 |
| /run-a-tournament | desktop | 976 ms | 0.000 | 43 | 288 | 36 | 17 | 376 |

Budget (REDESIGN_SPEC 2.4): mobile LCP at most 2.5 s, CLS under 0.1. Over budget on phone: `/` (LCP and CLS), `/clubs` (both), `/tournaments` (LCP), `/news` (CLS), `/champions` (CLS), `/membership` is at the line.

Home on phone: first contentful paint 3.6 s (first byte 0.7 s), LCP is the h1 text, not the picture.

## Per-page details

- **Fonts.** Every page loads Geist Variable (30 KB woff2). `/` also loads Fraunces Variable (37 KB). `/clubs` loads Roboto from Google (37 KB) with the map.
- **Render-blocking.** One stylesheet, `/assets/index-*.css` (36 KB compressed, 230 KB raw), on every page. No blocking scripts; the app script is a module. The page body is empty until the script runs, so the first paint waits on CSS, the entry chunks and the route chunk.
- **Preloads.** The HTML carries 29 (`/`) to 52 (`/clubs`) `modulepreload` links, none for the hero picture.
- **Caching.** `/assets/*` (hashed names), the fonts and the photos are served `public, max-age=14400, must-revalidate` (4 h). `public/_headers` sets no long-lived rule for them.
- **Largest images.**
  - `/`: `home-hall.webp` 137 KB, 1024x768 file; drawn 390x881 on phone (upscaled) and 1350x554 on desktop (upscaled). Not lazy, `fetchpriority="high"`, no width or height. Correct priority, but the browser only learns of it after the script runs. Four champion photos on `/` are lazy and below the fold (top about 4400 px on phone); correct. Logo 400x399 webp drawn at 38 to 44 px.
  - `/champions`: `state-2026-dr-robert-forney.jpg` 147 KB (697x929, drawn 160x208, not lazy, correct as the first picture), then 64x80 thumbnails that fetch the full files: `state-2021-dex-webster.jpg` 112 KB (900x675), `state-2025-nicholas-matta.jpg` 103 KB (675x900). All lazy.
  - `/news`: Facebook pictures, lazy, 340x255 box held by `aspect-[4/3]`.
  - `/clubs`: Google map tiles (512x512 drawn 360x360).
- **Lazy where it should not be:** nothing found; the hero is not lazy. **Eager where it should be lazy:** the `/champions` lead photo at 147 KB for a 160x208 box, and the whole-file thumbnails.

## Layout shift sources (phone)

- `/` (0.106 of 0.151, at 3.1 s): the hero's right-hand card grows 288 to 377 px when the calendar arrives, pushing the form and heading about 20 px; further small shifts (0.01 each) as the lists and the trust line fill in.
- `/clubs` 0.729 and `/news` 0.466: the footer moves. While the route chunk and data load, `main` holds a full-window loading line, then the page replaces it with something shorter (or the reverse on `/champions`, where the footer is reported moving 0 to 324 px and back).
- `/champions` 0.557: same footer movement, in two steps (0.17 and 0.38).

## Findings and causes

1. **Home first paint waits on JavaScript** (phone LCP 3.76 s). `index.html:26-27` is an empty `<div id="root">` plus the module script, so the h1 and the hero picture appear only after the entry chunks (`core` 93 KB, `index` 67 KB, `supabase` 52 KB, brotli) run on a 4x slower CPU. The note in `REDESIGN_STATUS.md` (step 29) named this ("Request is discoverable in initial document: no") and it is still true.
2. **Supabase client in the entry path for public pages** (52 KB brotli on every page). Pulled in through the auth context (`src/contexts/AuthContext.tsx`, `src/lib/supabase.ts`) that wraps the app (`src/App.tsx`).
3. **Footer shifts on lazy routes** (`src/App.tsx:181-205`, `LoadingLine` has `min-h-[calc(100vh-var(--header-h,64px))]`; `src/App.tsx:246` Suspense, `src/App.tsx:400` Footer after it). The fallback is a full viewport and the loaded page is shorter, so the footer jumps. Source of the 0.47 to 0.73 scores.
4. **Home hero card grows when data arrives** (`src/components/home/HomeHero.tsx:250-275` and the calendar state at `:126-135`): the `calendar === 'loading'` state is shorter than the ready state.
5. **Hero picture is one 1024 px file for every screen, and upscaled** (`src/components/home/HomeHero.tsx:24,260`, `src/assets/home-hall.webp`). Previous work built a 640/1024/1600 AVIF and WebP set (`src/assets/generated`, `ResponsiveImage`) that this hero no longer uses; `src/pages/HomePage.tsx` still imports six of those files and slide 1's JPEG.
6. **Google Maps loads at page load on `/clubs`** (`src/areas/clubs/clubMap.ts:154`): about 340 KB of Maps scripts plus tiles plus Roboto, 119 to 139 requests, and the map tile is the LCP element (7.7 s).
7. **No long cache on hashed files** (`public/_headers`, no `/assets/*` rule): repeat visits revalidate every chunk after 4 h.
8. **Champion photos are served at full size for thumbnails** (`src/pages/ChampionsPage.tsx:367-368`, photos in `public/champions/photos/`).
9. **Stylesheet grew**: 36 KB compressed (22 KB in the step 29 notes), one file for every page.

## Ranked fixes with expected gain

| # | Fix | Where | Expected gain |
|---|---|---|---|
| 1 | Give the loading fallback and each page a stable height: drop the `min-h` full-window fallback or hold the footer with a min-height equal to the content, and reserve the hero card's final height while the calendar loads | `src/App.tsx:181-205`, `src/components/home/HomeHero.tsx:126-135` | CLS: `/news`, `/champions`, `/clubs` from 0.47 to 0.73 down to under 0.05; `/` from 0.15 to under 0.05. Cheapest, biggest win. |
| 2 | Load Google Maps only when the map scrolls into view or the visitor asks for it; show a static placeholder of the final size | `src/areas/clubs/clubMap.ts:154` and its caller | `/clubs` phone: about 340 KB less JS, about 60 fewer requests, LCP from 7.7 s to about 2.5 s. |
| 3 | Put the hero text and background into the HTML and preload the hero picture (or prerender `/`) | `index.html`, `vite.config.ts` | `/` phone LCP from 3.8 s to about 2.5 s or less. Largest effort. |
| 4 | Make the hero a responsive picture from `ResponsiveImage` (640 and 1024 AVIF/WebP), with width and height | `src/components/home/HomeHero.tsx:260` | 137 KB to about 40 to 60 KB on phone; helps LCP on slow links by about 0.3 to 0.5 s. |
| 5 | Take Supabase out of the first load of public pages (load the auth client when a visitor signs in or opens an account page) | `src/contexts/AuthContext.tsx`, `src/lib/supabase.ts`, `src/lib/authClient.ts` | About 52 KB brotli less JS on every page; roughly 0.2 to 0.4 s phone LCP everywhere. |
| 6 | Add `/assets/*` with `Cache-Control: public, max-age=31536000, immutable` | `public/_headers` | Repeat-visit transfer near zero for chunks, fonts and images. |
| 7 | Resize champion photos: 160x208 and 64x80 variants (2x), keep full size for the detail view | `public/champions/photos/`, `src/pages/ChampionsPage.tsx:367` | `/champions` phone images from 414 KB to about 60 KB. |
| 8 | Preload only the Fraunces face the home heading uses, with `font-display: swap` and a size-adjusted fallback, so the heading does not move | `src/index.css`, `src/components/home/homeType.ts` | Removes the heading's small shift (about 0.02). |
| 9 | Trim the modulepreload list (29 to 52 links) to the chunks the route needs | `vite.config.ts` | Small; less contention on Slow 4G. |

## Compared with the earlier notes (`REDESIGN_STATUS.md`, step 29, `docs/redesign/REDESIGN_SPEC.md` section 2.4)

Those were measured locally on the test build with Lighthouse (median 79 on `/`, runs 71 to 82), so the comparison is indicative, not like for like.

- **Improved.** The page no longer carries a 509 KB main script: entry is 67 KB plus shared chunks (`core` 93 KB, `supabase` 52 KB) and `/` transfers 276 KB JS. The hero picture is 137 KB, under the 200 KB budget, with `fetchpriority="high"` and not lazy. The slideshow (2.17 MB of photos) is gone. Logo is 400 px drawn at 38 to 44 px (as before, about 15 KB wasted).
- **Regressed or unchanged.** Hero picture is still not in the first HTML (same finding). Stylesheet 36 KB, up from about 22 KB. Home CLS 0.151 against the earlier 0 to 0.36 range and the 0.1 limit (the earlier causes, the calendar growing and a font swap, are the same). The new Fraunces font is an extra 37 KB. The earlier notes did not measure `/clubs`, `/news` or `/champions`, so those have no baseline; they are the worst pages by CLS.
- **Spec check.** AC7 asked for a home LCP image of 200 KB or less (met) and Lighthouse mobile 90 or more (not met in the earlier lab runs; not re-run here).

## Method notes

Playwright with CDP network and CPU throttling, `cache disabled`, layout shift and LCP read from `PerformanceObserver`. Production traffic is served through the same network path as any visitor; no POST, no sign-in. Variance between the three loads was visible on the slowest pages, so treat differences under about 15 percent as noise. This is a lab measure from a datacenter, not field data.
