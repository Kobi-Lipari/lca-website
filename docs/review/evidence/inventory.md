# Inventory of shared parts, with pictures

Code facts (file paths, variants, how many files import each part, places where two parts do the same job differently) are in [`inventory-code.md`](inventory-code.md). It was built from the code at commit `600da367` (main on 2026-12-17) and the switch values in `src/lib/features.ts`. The live site matched the code in every place checked, but the live build's switch values were not read; where code and live differ the live pages win.

This file links each part to a picture of it on the live site (or, where the live site does not show it, a fixture page from a local build). Light mode at 1280 wide is the default; a dark picture of the same part is the same name with `-dark`. Pictures are in `components/` (crops) and `states/` and `screens-admin-fixtures/`.

## Variant counts, from the code (see inventory-code.md for the full tables)

- Button (`ui/button.tsx`): 7 variants (default, outline, secondary, ghost, destructive, link, gold) and 8 sizes (default, xs, sm, lg, icon, icon-xs, icon-sm, icon-lg). Other button looks are written as raw class strings (gold, navy `PRIMARY_BUTTON`, round chips).
- Badge (`ui/badge.tsx`): 4 variants. Status badges and dots (`StatusBadge.tsx`): see the fixture picture.
- Filter chip: toggle, removable, plain label, large (44 px).
- Header: 2 sizes of the family header on live pages (tall on Home, bar elsewhere) in 3 forms by width (desktop, tablet, phone); older headers still in the code and not drawn at the current switch values.
- Footer: one footer drawn on every page at the current switch values (large logo form); an older footer and a home colophon footer remain in the code.
- Page header (`PageHero.tsx`): seal layout with breadcrumb; with or without the eyebrow; club page adds a title block. Counts and other header patterns: inventory-code.md, section Page headers.

## Pictures by part

| Part and variant | File and code path | Where it appears | Picture (light) | Picture (dark) |
|---|---|---|---|---|
| Header: Home masthead (tall, serif wordmark, search left, Log in and Join right, second nav row) | src/components/layout/FamilyHeader.tsx (size "tall"), Navbar.tsx | Home only | components/header-home-masthead-1280-light.webp | components/header-home-masthead-1280-dark.webp |
| Header: inner navy bar (rook mark, two line wordmark, nav, search icon, Log in, Join LCA) | src/components/layout/FamilyHeader.tsx (size "bar") | Every other page | components/header-inner-bar-1280-light.webp | components/header-inner-bar-1280-dark.webp |
| Header: About menu open (home and inner) | src/components/layout/AboutMenu.tsx | Header | states/menu-about-home-1280-light.webp | states/menu-about-home-1280-dark.webp |
| Header and tab bar at 390 | MobileAppBar form inside FamilyHeader.tsx, BottomTabs.tsx, BottomDock.tsx | Phone | states/mobile-home-top-390-light.webp | states/mobile-home-top-390-dark.webp |
| Menu sheet at 390 | src/components/layout/MobileMenu.tsx | Phone, Menu tab | states/mobile-menu-sheet-390-light.webp | states/mobile-menu-sheet-390-dark.webp |
| Footer (4 columns, seal, Join LCA and Donate, Appearance control) | src/components/layout/SiteFooter.tsx (family) | Every page | components/footer-1280-light.webp | components/footer-1280-dark.webp |
| Appearance control (Light, Dark, Automatic) | src/components/AppearanceControl.tsx | Footer; the phone sheet draws "System, Light, Dark" | components/appearance-control-1280-light.webp | components/appearance-control-1280-dark.webp |
| Page header with seal, breadcrumb, title, one line | src/components/PageHero.tsx, PageSeal.tsx | Most inner pages | components/header-inner-bar-1280-light.webp | components/header-inner-bar-1280-dark.webp |
| Page header with "Since 1915" label | PageHero.tsx (eyebrow) | About area, Champions | components/page-hero-eyebrow-1280-light.webp | components/page-hero-eyebrow-1280-dark.webp |
| Page header, club page (adds a club logo title block, action buttons, section tabs) | PageHero.tsx plus club page components | Club pages | components/club-page-header-1280-light.webp | components/club-page-header-1280-dark.webp |
| Governance side menu | src/pages (heritage layout) | About area and Champions | components/side-menu-governance-1280-light.webp | components/side-menu-governance-1280-dark.webp |
| Button: gold | src/components/ui/button.tsx variant gold; GOLD_BUTTON in src/lib/brand.ts | Header Join LCA, hero, Membership Adult | components/button-gold-1280-light.webp | components/button-gold-1280-dark.webp |
| Button: gold with outside-link icon | same | Home hero card | components/button-gold-large-1280-light.webp | components/button-gold-large-1280-dark.webp |
| Button: navy filled (raw classes, not a Button variant) | PRIMARY_BUTTON in src/components/forms/formErrorRules.ts and others | Find clubs, Send message, Log in | components/button-navy-find-clubs-1280-light.webp | components/button-navy-find-clubs-1280-dark.webp |
| Button: outline with icon | Button variant outline | Near me, Directions, Details | components/button-outline-near-me-1280-light.webp | components/button-outline-near-me-1280-dark.webp |
| Button states: hover (gold, link, nav) and focus (Tab) |  | Home | states/hover-button-gold-1280-light.webp | states/hover-button-gold-1280-dark.webp |
| Pill chips on a photo | Home hero chips | Home hero | components/chips-hero-1280-light.webp | components/chips-hero-1280-dark.webp |
| Filter chips, dropdowns, view toggle, search field (Tournaments filter bar) | src/components/ui/filter-chip.tsx, FilterDropdown.tsx, MultiSelectDropdown.tsx | Tournaments | components/filter-bar-tournaments-1280-light.webp | components/filter-bar-tournaments-1280-dark.webp |
| Filter menu open | FilterDropdown.tsx | Tournaments | states/tournaments-filter-open-1280-light.webp | states/tournaments-filter-open-1280-dark.webp |
| Search field with button (hero) | src/components/search/HomeSearchBand.tsx | Home | components/search-field-hero-1280-light.webp | components/search-field-hero-1280-dark.webp |
| Home "Find a club near you" bar | src/components/home/ClubFinderLine.tsx | Home | components/club-finder-line-1280-light.webp | components/club-finder-line-1280-dark.webp |
| Clubs controls (field, Near me, order toggle, Filters) | Clubs index page | Clubs | components/controls-clubs-1280-light.webp | components/controls-clubs-1280-dark.webp |
| Card: door card with gold top rule | src/components/home/DoorsBand.tsx | Home | components/card-door-1280-light.webp | components/card-door-1280-dark.webp |
| Card: membership tier (primary, with gold button) | Membership page | Membership | components/card-tier-primary-1280-light.webp | components/card-tier-primary-1280-dark.webp |
| Card: membership tier with Household badge | Membership page, ui/badge.tsx or custom | Membership | components/card-tier-family-1280-light.webp | components/card-tier-family-1280-dark.webp |
| Card: benefit tile | Membership page | Membership | components/card-benefit-1280-light.webp | components/card-benefit-1280-dark.webp |
| Card: navy call to action with gold and outline buttons | About page | About | components/card-cta-navy-1280-light.webp | components/card-cta-navy-1280-dark.webp |
| Card: reigning champion | Champions page | Champions | components/card-reigning-champion-1280-light.webp | components/card-reigning-champion-1280-dark.webp |
| Card: news (Facebook item) | src/components/FacebookFeed.tsx, SocialFeed.tsx | News | components/card-news-1280-light.webp | components/card-news-1280-dark.webp |
| Card: sponsor level | src/pages/BecomeSponsorPage.tsx | Sponsor | components/card-sponsor-level-1280-light.webp | components/card-sponsor-level-1280-dark.webp |
| Rows: Home "Coming up" event rows with date block and weekend panel | src/components/home/LighterEvents.tsx, HomeDateBlock.tsx | Home | components/event-row-home-1280-light.webp | components/event-row-home-1280-dark.webp |
| Rows: Tournaments list with legend | Tournaments page components | Tournaments | components/list-tournaments-1280-light.webp | components/list-tournaments-1280-dark.webp |
| Rows: Scholastic event rows with outline Details buttons | Scholastic page | Scholastic | components/card-event-row-scholastic-1280-light.webp | components/card-event-row-scholastic-1280-dark.webp |
| Rows: club list, normal and "Schedule not listed" | Clubs index page | Clubs | components/club-row-1280-light.webp | components/club-row-1280-dark.webp |
| Row: club with no schedule | same | Clubs | components/club-row-nosched-1280-light.webp | components/club-row-nosched-1280-dark.webp |
| Calendar | Tournaments page | Tournaments | components/calendar-1280-light.webp | components/calendar-1280-dark.webp |
| Map (Google map with pins and a cluster) | src/components/map, Clubs page | Clubs, club pages, Tournaments map view | components/map-clubs-1280-light.webp | components/map-clubs-1280-dark.webp |
| Map view of Tournaments |  | Tournaments | states/tournaments-map-view-1280-light.webp | states/tournaments-map-view-1280-dark.webp |
| Tabs, name search, year select, decade chips | src/components/ui/tabs.tsx, FilterChip | Champions | components/tabs-champions-1280-light.webp | components/tabs-champions-1280-dark.webp |
| Accordion (FAQ) | Scholastic page and Website help | Scholastic | components/accordion-faq-1280-light.webp | components/accordion-faq-1280-dark.webp |
| Left bar section heading | Club page | Club pages | components/heading-leftbar-1280-light.webp | components/heading-leftbar-1280-dark.webp |
| Club title block, actions and section tabs | Club page | Club pages | components/club-actions-1280-light.webp | components/club-actions-1280-dark.webp |
| Form: contact | src/components/ui/input.tsx, textarea.tsx, select.tsx, forms/ | Contact | components/form-contact-1280-light.webp | components/form-contact-1280-dark.webp |
| Form: create account | same | Register | components/form-register-1280-light.webp | components/form-register-1280-dark.webp |
| Form: suggest a club | same | Suggest a club | components/form-suggest-club-1280-light.webp | components/form-suggest-club-1280-dark.webp |
| Form: log in page body | same | Log in | components/form-login-1280-light.webp | components/form-login-1280-dark.webp |
| Form error states (contact, log in, create account) | src/components/forms/formErrors.tsx | Forms | states/contact-form-errors-1280-light.webp | states/contact-form-errors-1280-dark.webp |
| Join: pick a membership | JoinPage | Join | components/join-picker-1280-light.webp | components/join-picker-1280-dark.webp |
| Join: step start page | JoinPage | Join | components/join-adult-1280-light.webp | components/join-adult-1280-dark.webp |
| Search popular place chips | Search page | Search | components/chips-search-popular-1280-light.webp | components/chips-search-popular-1280-dark.webp |
| Trust strip | src/components/home/TrustLine.tsx | Home | components/trust-strip-1280-light.webp | components/trust-strip-1280-dark.webp |
| Honor roll band | src/components/home/ChampionsBand.tsx | Home | components/champions-band-1280-light.webp | components/champions-band-1280-dark.webp |
| Membership price list band | src/components/home/MembershipBand.tsx | Home | components/membership-band-1280-light.webp | components/membership-band-1280-dark.webp |
| Dialog: Donate | src/components/DonateButton.tsx | Header menu, footer, sheet | states/donate-dialog-1280-light.webp | states/donate-dialog-1280-dark.webp |
| Dialog: Donate at 390 | same | Phone | states/donate-dialog-390-light.webp | states/donate-dialog-390-dark.webp |
| Empty state: no tournaments match | Tournaments | Tournaments | states/tournaments-empty-1280-light.webp | states/tournaments-empty-1280-dark.webp |
| Empty state: search with no result | Search page | Search | states/search-no-results-1280-light.webp | states/search-no-results-1280-dark.webp |
| Empty state: clubs, place not found | Clubs | Clubs | states/clubs-empty-1280-light.webp | states/clubs-empty-1280-dark.webp |
| Error page: missing page | src/pages NotFoundPage | Any missing address | screens/notfound-1280-light.webp | screens/notfound-1280-dark.webp |
| Error state: missing tournament | TournamentDetailPage | Event addresses | states/error-tournament-not-found-1280-light.webp | states/error-tournament-not-found-1280-dark.webp |
| Error state: missing club | Club page | Club addresses | states/error-club-not-found-1280-light.webp | states/error-club-not-found-1280-dark.webp |
| Minutes page main area (list, previews) | Minutes page | Minutes | components/list-minutes-1280-light.webp | components/list-minutes-1280-dark.webp |
| Bylaws main area (table of contents, long text) | Bylaws page | Bylaws | components/bylaws-top-1280-light.webp | components/bylaws-top-1280-dark.webp |
| Glossary main area | Glossary page | Glossary | components/glossary-top-1280-light.webp | components/glossary-top-1280-dark.webp |
| Base controls fixture: buttons, text field, status badges, gold button, filter chips, date blocks, scroll panel, cross table (result cells), standings table | src/components/ui/*, StatusBadge.tsx, DateBlock.tsx, ScrollPanel.tsx, ResultCell.tsx, ui/table.tsx | Tournament admin and live pages; not on a public page | screens-admin-fixtures/base-1280-light.webp | screens-admin-fixtures/base-1280-dark.webp |

## Where two parts do the same job differently

See inventory-code.md, section "Places where two components do the same job differently". The visible side of it, in pictures:

- Two headers on live pages: `components/header-home-masthead-1280-light.webp` and `components/header-inner-bar-1280-light.webp`.
- Three primary button fills: `components/button-gold-1280-light.webp`, `components/button-navy-find-clubs-1280-light.webp`, `components/button-outline-near-me-1280-light.webp`.
- Two event row designs: `components/event-row-home-1280-light.webp` and `components/list-tournaments-1280-light.webp`.
- Two event button styles on outside links: gold "Register / Details" (`states/tournaments-selected-1280-light.webp`) and outline "Details" (`components/card-event-row-scholastic-1280-light.webp`).
- Section headings: the left bar on club pages (`components/heading-leftbar-1280-light.webp`) and plain bold headings on other pages.
- Loading, empty and error states: see `states/`.
- The fixture pages (`screens-admin-fixtures/`) draw a different header and footer (the rook form with a "More" menu and a footer rook) because the local build uses another set of switches; see limits.md.