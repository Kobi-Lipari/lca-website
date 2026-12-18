# Tournaments preview pane: border before and after

Pictures of the Tournaments preview pane (the side pane from 640 to 1279 px) at 820 and 1024 px, light and dark, before and after the border. The page is the new Tournaments page with `newTournaments` on, sample data from `scripts/seed/fixtures.sql`. The "before" pictures show the pane as it is on main (a shadow only). The "after" pictures show the same page with the border and the stronger shadow.

Files: `pane-<width>-<light|dark>-<before|after>.png`.

## The CSS

On the pane's wrapper in `EventsDiscovery.tsx` (and the Calendar view's overlay, which is the same pane), from 640 px up:

* Border: `border-left: 2px solid var(--ink)` (Tailwind `sm:border-l-2 sm:border-ink`). The `--ink` color is navy #1a2744 in the light look and #e4e8f1 in the dark look. From 1280 px the pane is a column and the border is off.
* Shadow: `box-shadow: -12px 0 32px -6px rgb(0 0 0 / 0.28)`. It falls toward the page, on the open edge only. Before it was `0 25px 50px -12px rgb(0 0 0 / 0.25)`.

The option B mockup did not record its shadow numbers, so the new shadow is set about 40 percent stronger than a standard side shadow for this pane (a 24 px blur at 0.20 opacity grown to a 32 px blur at 0.28), with a tighter spread so the edge stays clean.

## Measured contrast

Taken from the pixels of the pictures: the middle of 30 points along the edge, for the line, 12 px inside the pane, and 4 px outside on the page (which includes the shadow). WCAG contrast ratios. The target is 3 to 1.

| Look | Line vs pane | Line vs page | Pane vs page |
|---|---|---|---|
| Light | 14.81 | 10.39 | 1.43 |
| Dark | 13.82 | 13.33 | 1.04 |

Same at 640, 820, 1024 and 1279 px.

## Layout

At 640, 820, 1024 and 1279 px the pane keeps the same left edge and width as before (the border sits inside its 26 rem), it stays inside the window, and the page does not scroll sideways. Inside the pane the text moves 2 px right and the text column is 2 px narrower.
