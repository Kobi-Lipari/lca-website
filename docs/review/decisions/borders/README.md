# Side panels and their edges: decision pictures

Question from the owner: "I think we should add a border to the side rail pop ups so it is easier to see where they begin and end in relation to the regular page in their background (show options)".

This folder holds pictures only. Nothing in the site's code was changed. The option pictures are mockups: they were made by changing styles in a browser preview of the site, so they show what each choice would look like, not finished work.

The pictures show main at commit 1953417, built with the switches of the Tournaments accessibility build (the new look, the new header and menus, site search, and `newTournaments`), with the sample data in `scripts/seed/fixtures.sql`. Light and dark are the site's own two looks. Single pictures are the full window at actual size. The compare picture for each panel puts Today, A, B and C side by side at actual size, cropped around the panel where the window is wide.

## The three options

| Option | What it adds |
|---|---|
| A | A 1 px solid line in the site's line color (`--hairline`) on the panel's open edges. Light looks use #e5e7ed. Dark looks use #7686aa. |
| B | A 2 px line in the brand navy #1a2744 in the light look, and in the site's light text color #e4e8f1 in the dark look, plus a stronger shadow on the page side of the panel. |
| C | The same 1 px line as A, plus a dimmed page behind the panel. Where a panel has no dimming today it is 40 percent black. Where it already has one, the dimming is made 15 points thicker (50 to 65 percent, 80 to 90 percent). |

## Panels found

Pictured (file names start with the stem shown; dark pictures add `-dark` after the width, for example `menu-drawer-820-dark-b.png`; each stem has `-today`, `-a`, `-b`, `-c` and `-compare`):

| Stem | Panel | Where it lives | Widths where it shows as a panel over the page | What is at its edge today |
|---|---|---|---|---|
| `menu-sheet-390` | Phone Menu sheet | `src/components/layout/MobileMenu.tsx` (shape full), opened from the phone app bar and the Menu tab | Below 768 px. It fills the window from the top to the tab bar, so no page is visible beside it. Only its bottom edge meets the tab bar. | 50 percent dimming that stops above the tab bar. No border. |
| `menu-drawer-820` | Menu drawer, 400 px from the right | `MobileMenu.tsx` (shape drawer), opened from `SiteHeader.tsx`, `Masthead.tsx`, `FamilyHeader.tsx` | 768 px and wider (the tablet header shows the Menu button from 768 to 1023) | 50 percent dimming, a 1 px line on the left edge in the light look (2 px in the dark look), and a shadow |
| `tournaments-preview-820`, `tournaments-preview-1024` | Tournaments preview pane, 26 rem from the right | `src/areas/events/components/discovery/EventsDiscovery.tsx` (the pane) and `PreviewPane.tsx`, with `newTournaments` on. The Calendar view's overlay at line 246 of the same file uses the same pane style. | 640 to 1279 px. At 1280 and up it is a column beside the list. Below 640 the preview opens inside the list, so it is not a panel. | A shadow only. No line and no dimming. |
| `my-lca-more-390` | My LCA "More" sheet, rises from the bottom | `src/components/dashboard/rail/RailTabBar.tsx`, drawn by `RailPage.tsx` on phones | Below 768 px | 80 percent dimming and a line in the site's line color |
| `donate-390`, `donate-1280` | Donate dialog | `src/components/DonateButton.tsx` using `src/components/ui/dialog.tsx` | All widths. Centered, up to 384 px wide. | 80 percent dimming, a line, a shadow |
| `search-1280` | Search dialog | `src/components/search/SearchPanel.tsx`, opened by `SearchTrigger.tsx` | 768 px and wider. Phones go to the Search page instead, so there is no panel at 390. | 50 percent dimming, a line, a shadow |

Found in the code, not pictured. These use the same dialog parts as the pictured ones, or need a build or a sign in the pictures did not use:

| Panel | File | Widths |
|---|---|---|
| Clubs Filters sheet, rises from the bottom | `src/areas/clubs/components/ClubFilters.tsx` | Below 1024 px, on the clubs pages |
| Suggest an update sheet and Request to represent a club sheet | `SuggestUpdateSheet.tsx`, `RepRequestSheet.tsx` in `src/areas/clubs/components/` | Bottom sheets below 768 px, centered dialogs above |
| Small confirm dialogs on the clubs pages | `ThisMonthBar.tsx`, `ClubRequestRows.tsx`, `OverdueSuggestionsButton.tsx`, `RepRequestRows.tsx`, `MonthlyCheckButton.tsx` | All widths, centered |
| Governance Contents sheet, rises from the bottom | `src/areas/governance/components/ContentsRail.tsx` | Below 1024 px |
| Registration dialog on an event page | `src/pages/TournamentDetailPage.tsx` | All widths, centered, 50 percent dimming |
| Admin and other dialogs (forwarding addresses, site settings, mail archive, member delete, and more) | built on `src/components/ui/dialog.tsx` | All widths, centered, 80 percent dimming |
| Members export panel | `src/areas/admin/components/MembersExportMenu.tsx` | Full width panel with 30 percent dimming below 640 px, a menu beside its button above |
| Member card QR | `src/areas/membership/components/MemberCardQr.tsx` | Fills the whole window, no page visible |
| Map pop up | `src/components/map/MapPopover.tsx` | Small pop up on the map |

Looked at and not panels over the page:

* Admin sidebar on phones: there is no drawer. Below 1024 px the Admin sections are a Section menu field (`AdminSidebar.tsx`), and from 1024 px the sections are a column in the page.
* My LCA side rail on larger windows: a 232 px column in the page, not a pop up. Below 768 px it becomes the bottom bar and the More sheet that is pictured.
* Tournaments Filters: a panel under the row, inside the page's navy band on phones (`FilterBar.tsx`), and drop down menus on larger windows. Nothing is drawn over the page.
* Sign in prompts: there are none. Log in goes to its own page.
* The older header (new navigation off): its menu opens as a block under the header and pushes the page down.

## What the pictures show

Today, light and dark:

* The Tournaments preview pane is the one panel with no line and no dimming. In the light look the pane (white) and the page next to it (white) differ by 1.17 to 1, so the edge is a faint shadow. In the dark look the difference is 1.07 to 1.
* The other panels get their edge from the dimming. Their own line is faint in the light look (1.05 to 1.24 to 1 against the panel) and clearer in the dark look (about 3 to 1 and up).
* The phone Menu sheet covers the page, so it has no page edge to improve. What shows is its bottom meeting the tab bar, which has no line today.
* In the dark look, today's lines on the drawer, Donate, Search and More sheet are already 2 px, because the dark look draws lines at 2 px. Option A and C draw 1 px, so on those four panels they are thinner than today's dark look. The dark look's own line color measures 3 to 1 or better on every panel.

## Measured contrast

The numbers are measured from the pixels of each picture. For each visible side of the panel, 30 points were taken along the edge: the line itself, 8 px inside the panel, and 4 px outside on the page behind. The middle value of those points was used, and the table gives the lowest result across the panel's sides. The ratio is the WCAG contrast ratio (3 to 1 is the target for a border that must be seen). "Page" means the page as it looks next to the panel in that picture, so it includes the dimming, and in option B it includes the shadow that darkens the page beside the line. The first column is how much the panel and the page differ today without any line.

### Light look

| Panel and width | Today: panel vs page | A: line vs panel | A: line vs page | B: line vs panel | B: line vs page | C: line vs panel | C: line vs page | C: panel vs page |
|---|---|---|---|---|---|---|---|---|
| Phone Menu sheet 390 | 1.00 | 1.24 | 1.24 | 14.81 | 7.39 | 1.24 | 1.24 | 1.00 |
| Menu drawer 820 | 3.98 | 1.16 | 3.42 | 13.94 | 2.15 | 1.16 | 6.03 | 7.02 |
| Tournaments preview pane 820 | 1.17 | 1.24 | 1.06 | 14.81 | 7.39 | 1.24 | 2.65 | 3.28 |
| Tournaments preview pane 1024 | 1.17 | 1.24 | 1.06 | 14.81 | 7.39 | 1.24 | 2.65 | 3.28 |
| My LCA More sheet 390 | 12.63 | 1.24 | 10.22 | 14.81 | 1.06 | 1.24 | 14.22 | 17.58 |
| Donate dialog 390 | 13.58 | 1.05 | 12.91 | 14.81 | 1.11 | 1.05 | 17.21 | 18.10 |
| Donate dialog 1280 | 20.14 | 1.05 | 14.92 | 14.81 | 1.37 | 1.05 | 15.17 | 20.62 |
| Search dialog 1280 | 18.68 | 1.24 | 15.11 | 14.81 | 1.28 | 1.24 | 15.81 | 19.54 |

### Dark look

| Panel and width | Today: panel vs page | A: line vs panel | A: line vs page | B: line vs panel | B: line vs page | C: line vs panel | C: line vs page | C: panel vs page |
|---|---|---|---|---|---|---|---|---|
| Phone Menu sheet 390 | 1.00 | 4.17 | 4.17 | 12.38 | 14.11 | 4.17 | 4.17 | 1.00 |
| Menu drawer 820 | 1.35 | 3.83 | 5.16 | 11.37 | 15.89 | 3.83 | 5.37 | 1.40 |
| Tournaments preview pane 820 | 1.07 | 4.65 | 4.33 | 13.82 | 14.11 | 4.65 | 5.05 | 1.08 |
| Tournaments preview pane 1024 | 1.07 | 4.65 | 4.33 | 13.82 | 14.11 | 4.65 | 5.05 | 1.08 |
| My LCA More sheet 390 | 1.33 | 4.17 | 5.56 | 12.38 | 16.70 | 4.17 | 5.69 | 1.37 |
| Donate dialog 390 | 1.19 | 3.12 | 3.71 | 8.07 | 9.64 | 3.12 | 3.80 | 1.22 |
| Donate dialog 1280 | 1.19 | 2.95 | 3.51 | 7.98 | 9.53 | 2.92 | 3.55 | 1.22 |
| Search dialog 1280 | 1.47 | 3.48 | 5.12 | 10.33 | 15.47 | 3.48 | 5.36 | 1.54 |

How to read it:

* Light look, option A: the site's line color #e5e7ed is 1.24 to 1 against a white panel. It is below 3 to 1 against the panel on every panel, and against the white page next to the Tournaments pane it is 1.06 to 1. The 1 px line in this color will not make an edge on its own. The dimming is what does it on the other panels.
* Light look, option B: navy against the white panel is 14.81 to 1 on every panel. Against the page beside the Tournaments pane it is 7.39 to 1. Against a page already dimmed to 80 percent black (Donate, More sheet) the navy line is nearly the same darkness as the page (1.06 to 1 to 1.37 to 1), but there the panel itself already stands out from the page by 12 to 1 or more, so the line adds little.
* Light look, option C: the line is the same faint 1.24 to 1. The Tournaments pane gets its edge from the dimming: panel against page goes from 1.17 to 1 today to 3.28 to 1.
* Dark look, option A: #7686aa measures 3.1 to 4.7 to 1 against the panel on all panels but one. The exception is Donate at 1280, where the lowest side measures 2.95 to 1 (a 1 px line renders a little softer than today's 2 px). Against the page beside the Tournaments pane it measures 4.33 to 1.
* Dark look, option B: the light line measures 7.98 to 1 or better against both sides.
* Dark look, option C: about the same as A. The page behind is already dark, so extra dimming moves panel against page only a little (1.07 to 1 to 1.08 to 1 on the Tournaments pane).

## Recommendation

Option B for the Tournaments preview pane, and leave the other panels as they are.

Reason: the Tournaments preview pane is the only panel that has no real edge today, and it is the one the owner is describing. Option B is the only choice that clears 3 to 1 against both the pane and the page in both looks (14.81 to 1 and 7.39 to 1 in light, 13.82 to 1 and 14.11 to 1 in dark), and it needs no change in how the page works. Option A does not reach 3 to 1 in the light look, because the site's line color there is very pale. Option C reaches 3.28 to 1 in light but only by dimming the list, which would also have to keep the list rows clickable beside the pane, and it changes how the page feels. The Menu drawer, Donate, Search and the More sheet already pair a line with dimming and measure well enough, so a new line there would be change without a gain. On the 390 px Menu sheet nothing needs adding, because no page is visible beside it.

If the owner wants a lighter look than B, a 1 px navy line with the same shadow is a quiet middle step. It was not drawn here and can be added if wanted.

## Files

For each stem above and each look: `<stem>-today.png`, `<stem>-a.png`, `<stem>-b.png`, `<stem>-c.png` and `<stem>-compare.png`. Dark pictures are `<panel>-<width>-dark-<name>.png`. 80 pictures in all (8 panel and width pairs, 2 looks, 5 pictures each).
