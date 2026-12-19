# About area: making the tab strip stand out

These pictures use the real About page with the `newAbout` switch on. Only the tab strip was changed (CSS and markup in a scratch copy). Light theme, 1280 and 390 wide. No product code changed.

## Pictures

| File | What it shows |
| --- | --- |
| `tab-options-1280.webp` | Today plus options 1 to 10 at 1280, each with a label, a weakness note, contrast numbers and pixels added |
| `tab-options-390.webp` | The same at 390 (phone), plus the opened "Sections" list for option 10 |
| `top2-full-1280.webp`, `top2-full-390.webp` | Full pages with options 3 and 5 |
| `top2-dark-1280.webp`, `top2-dark-390.webp` | Options 3 and 5 in the dark theme |

## The options

Height is the change in pixels before the first heading, at 1280 and at 390. Text is the lowest text contrast in the strip. Marker is the current tab marker against what is behind it. Needed: text 4.5 to 1, marker 3 to 1. Every option passes.

| # | Option | Added (1280 / 390) | Text | Marker | Weakness |
| --- | --- | --- | --- | --- | --- |
| 1 | Soft warm band with a rule, navy underline | 8 / 8 | 7.1 | 13.1 | Quiet; helps little on a phone |
| 2 | Big pills, current filled navy | 12 / 12 | 14.8 | 14.8 | Heaviest look; phone still scrolls |
| 3 | Thick gold underline plus "4 sections" cue | 8 / 33 | 8.0 | 4.1 | Cue is small gray text; extra line on a phone |
| 4 | Segmented card | 10 / 10 | 8.0 | 12.3 | Looks like a form control; cramped on a phone |
| 5 | "In this section" label and warm pills | 4 / 26 | 13.1 | 14.8 | Label takes its own line on a phone |
| 6 | Raised strip that sticks under the header | 8 / 8 | 8.0 | 14.8 | Uses 52 px of screen while reading |
| 7 | Title, "1 of 4" cue, edge fade and chevron | 33 / 33 | 14.8 | 14.8 | Tallest; chevron covers part of a tab |
| 8 | Breadcrumb line above underline tabs | 33 / 33 | 8.0 | 14.8 | Repeats the tab name |
| 9 | Tabs wrap to rows | 2 / 56 | 12.3 | 12.3 | Two rows of buttons on a phone |
| 10 | "Sections" button on a phone, label wide | 8 / 8 closed, 211 open | 8.0 | 14.8 | Hides the other pages until tapped |

Gold in option 3 is a deeper gold (#9A7A1C) so the marker holds 3 to 1. The site's lighter gold would fail.

## How many tabs

With `newAbout` alone there are 4 tabs: About, Board and regions, Bylaws and rules, Minutes. State champions is a fifth tab only when `aboutChampions` is also on. Annual meeting is its own page, not a tab. The pictures show 4, and the "4 sections" and "1 of 4" cues are computed from the real count. At 1280 every option fits all the tabs; the sideways scroll problem is only on a phone.

## Recommendation: option 3

Gold underline on the current tab with a small "4 sections" cue.

- It is the calmest change that answers both worries. The gold underline marks the current tab clearly in the site's own gold, and the cue says there is more than one section.
- It adds only 8 px at 1280, and 33 px on a phone where the cue sits on its own line above the tabs.
- On a phone the last tab is cut off at the edge, which itself hints that the strip scrolls.
- It holds up in the dark theme (text 9.5 to 1, marker 9.2 to 1).

Runner up: option 5, the "In this section" label. It is the most obvious to a first time visitor and adds the least at 1280 (4 px), but the pills are heavier and the label costs 26 px on a phone.

If the phone scrolling is still missed, add the edge fade and chevron from option 7 to the winner (no extra height). Option 9 is the fully safe phone choice (nothing hidden) at 56 px.

## Round 2: options 3, 8 and the combined 11, 11b, 12, 12b

Same real About page with `newAbout` on, only the strip changed. Light theme, plus dark for 11 and 11b. Pixels added are measured before the first heading, compared with today's strip.

| # | What it is | Added (1280 / 390) | Text | Marker |
| --- | --- | --- | --- | --- |
| 3 | Gold underline and "4 sections" cue, as before | 8 / 33 | 8.0 | 4.1 |
| 8 | Breadcrumb line above navy underline tabs, as before | 33 / 33 | 8.0 | 14.8 |
| 11 | Breadcrumb line, then gold underline tabs with the cue at the right of the tab row (own line on a phone) | 16 / 36 | 8.0 | 4.1 |
| 11b | Breadcrumb at the left and the "4 sections" cue at the right on one line, gold underline tabs below | 16 / 16 | 8.0 | 4.1 |
| 12 | Option 11 plus edge fade and round arrow, phone only | 16 / 36 | 8.0 | 4.1 |
| 12b | Option 11b plus edge fade and round arrow, phone only | 16 / 16 | 8.0 | 4.1 |

Dark theme: text 9.5 to 1, marker 9.2 to 1 for both 11 and 11b. All numbers meet the 4.5 to 1 (text) and 3 to 1 (marker) minimums. The fade and arrow add no height.

Files:

| File | What it shows |
| --- | --- |
| `cmp-strips-1280.webp`, `cmp-strips-390.webp` | Strip close ups with labels, pixels and contrast (390 also shows 12 and 12b) |
| `cmp-full-1280-a-option3-vs-option8.webp`, `cmp-full-1280-b-option11-vs-option11b.webp` | Full pages at 1280 |
| `cmp-full-390.webp` | Full pages of 3, 8, 11, 11b at 390 |
| `cmp-dark-1280.webp`, `cmp-dark-390.webp` | 11 and 11b in the dark theme |
| `cmp-board-page-1280.webp`, `cmp-board-page-390.webp` | 11 and 11b on the Board and regions page, where the breadcrumb names a different page |

On the About page itself the breadcrumb reads "About LCA / About", which repeats the name; on the other pages it names the page.

Recommendation: 11b. It keeps the gold underline and the section count of option 3 and adds the breadcrumb of option 8 for only 16 px at either width, because the breadcrumb and the cue share one line. Option 11 costs 20 px more on a phone for no extra information. If a cut off last tab on a phone is still missed, use 12b, which adds no height.
