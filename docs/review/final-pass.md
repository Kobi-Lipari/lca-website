# Final pass: design and trust review of the live site

Reviewed: https://www.louisianachess.org, 15 December 2026, as a signed-out visitor.
Every public page was viewed at 1280 px and 390 px wide, in the light and the dark look.
Admin, workspace and dashboard pages were not reviewed.

The bar: does each page look professional, enterprise level, trustworthy and official, and does the whole
site read as one organization?

Scores run from 1 to 5. A 5 means a large national organization would be proud to publish it. A 3 means it
works and looks tidy but would not pass a brand review. A 2 means a visitor would notice something missing or
unfinished.

Effort: **S** is under a day and mostly copy, data or one component. **M** is a few days or touches several
pages. **L** needs new pages, new content from the board, or a new data flow.

---

## 1. Scorecard

| Page | Score | Top reason it is not higher |
|---|---|---|
| Home `/` | 4.0 | The footer and every inner page use a different, older logo from the masthead, and the lead "Next up" card features an event LCA does not run. |
| Tournaments `/tournaments` | 3.5 | A legend for "LCA hosted" events when none are listed, and a public listing titled "Untitled Pelicans Chess Tournament". |
| Event page `/tournaments/:id` | 2.0 | There is no event page on the site. Every "Details" link leaves for an outside registration site, and a direct link shows a bare "Tournament not found". |
| Clubs `/clubs` | 3.0 | The page breaks the site's grid (full width), the map scrolls away and leaves two screens of blank right column, and 8 of 25 rows read "Schedule not listed · Know when they meet? Suggest an update". |
| Club page `/clubs/:slug` | 3.5 | It uses its own header system (white breadcrumb strip, checkerboard banner, left-bar headings), so it looks like a different site, and the meeting time is repeated three times. |
| State Champions `/champions` | 3.5 | The top nav calls it a main section, but the breadcrumb files it under About and the side menu next to it doesn't list it. The reigning-champion card is two-thirds empty. |
| Membership `/membership` | 3.5 | An unsupported "Most popular" badge, a different tier order from the home page, and no payment, refund or dues-use statement. |
| About `/about` | 3.0 | Text only: small grey body copy, no history for a body founded in 1915, no photo, no nonprofit status, no address. |
| Board `/governance/board` | 3.5 | Nine of thirteen people are shown as letter tiles beside four photos in mismatched styles, and every delegate card says "USCF DELEGATES" (plural). |
| Contact `/contact` | 3.0 | The only published address is a free webmail address. There is no mailing address, response time or phone, and the right column is mostly empty. |
| Support `/support` | 2.5 | The page is one login prompt. There are no common answers, and the half-width card leaves the rest of the page blank. |
| Scholastic `/scholastic` | 4.0 | The strongest page. It has no youth safety or safeguarding statement, which a school will look for. |
| News `/news` | 2.0 | The page is entirely a Facebook feed, including a post headlined "The fellas!!!!" and a card that is just a bare "facebook.com" link. |
| Bylaws & Rules `/governance/bylaws` | 3.0 | A long wall of text with no table of contents, no article anchors and no PDF. |
| Minutes `/governance/minutes` | 3.0 | The first thing shown is "Minutes for these years are not posted here: 2019 to 2022", and the previews show raw, unformatted text. |
| Annual Meeting `/meeting` | 2.0 | Almost empty: one card saying the meeting is "held each year in early September". There is no date, place, agenda or join link. |
| Run a tournament `/run-a-tournament` | 3.0 | A plain document in a narrow left column, and it sends organizers to the webmail address. |
| Scoresheet Scanner `/scanner` | 3.5 | A clean page, but the header highlights "Tournaments" while you are on it. |
| Search `/search` | 3.5 | Tidy and plain. The "Popular places" chips are uneven in width. |
| Log in `/login` | 3.5 | Clean, with no breadcrumb. The big green seal dominates a small form. |
| Create account `/register` | 3.5 | The browser tab title lacks the page name, and the US Chess lookup toggle is dense. |
| Suggest a club `/clubs/suggest` | 2.5 | The only page with no page header at all: a bare form under the nav. |
| Page not found (any unknown address) | 3.5 | Good copy and clear ways out. The old seal is again the largest thing on the page. |

**Site average: about 3.2.** The frame (header, nav, footer layout, colors, dark look, phone layout) is at a 4
level. Three things pull the average down: the logo, missing trust and legal signals, and thin or borrowed
content.

---

## 2. Page by page, section by section

### Home `/` — 4.0

| Section | Score | What lowers it | Fix | Effort |
|---|---|---|---|---|
| Masthead (centered wordmark, rook-in-Louisiana mark, nav) | 4.5 | On the phone, the wordmark wraps to two lines beside the gold button. | Use the short mark plus "LCA" under 400 px, or allow one line at a slightly smaller size. | S |
| Hero, left (headline, search, chips) | 4.5 | Little. The dark photo is the only real photo on the site. | Keep it. Commission two or three more photos of the same quality for the inner pages. | M |
| Hero, "Next up" card | 3.5 | The lower third of the card is empty. The featured event is a partner event, so LCA's own homepage leads with someone else's tournament. | Fill the card with venue and sections, or shrink it to its content. When LCA has its own event, feature that first. | S |
| Trust strip (US Chess affiliate · 300+ members · 25+ clubs · 1915) | 4.0 | The claims are not linked to anything you can check. | Link "US Chess state affiliate" to the affiliate listing or a short page that explains it. | S |
| "Where do you want to start?" cards | 4.0 | Good. The gold top borders and arrows are slightly decorative. | Keep it. Match the arrow style to the other "→" links. | S |
| "Coming up" list and "This weekend" panel | 3.5 | All four entries are outside events, and "Details →" leaves the site with no outside-link marker. | Add an outside-link icon and "on organizer's site" to the label, or link to an on-site event page (see Event page). | S |
| "Find a club near you" bar | 3.5 | It repeats the hero search two screens lower, and the empty field next to a full-width button looks unfinished. | Merge it with the hero search, or give it a placeholder and a short line of context. | S |
| Honor roll (four champions) | 4.0 | The row is narrow and centered, with wide empty margins. It mixes modern color photos turned grey with archival portraits. | Widen to the content width, or use a band with one featured champion and a timeline. | S |
| Membership (join plus prices) | 4.0 | The tiers are ordered Adult, Scholastic, Family, Senior. The Membership page orders them Adult, Scholastic, Senior, Family. | Use one order everywhere. | S |
| Footer band (seal, name, tagline) | 3.0 | The green and yellow clip-art seal on a cream band is the most amateur element on the site, and it appears on every page. | Replace it with the navy and gold mark from the header (see Sitewide). | S |
| Footer columns | 3.0 | A webmail contact address, no © line, no privacy or terms links, no address, no nonprofit status. | Add a legal row: © year, Privacy, Terms, mailing address, nonprofit status. Use an address on the LCA domain. | S–M |

### Tournaments `/tournaments` — 3.5

| Section | Score | What lowers it | Fix | Effort |
|---|---|---|---|---|
| Page header | 3.0 | A large clip-art seal. The summary line ends with an unrelated "State champions →" link. | New mark. Drop the champions link from the summary. | S |
| Filter bar | 3.5 | On the phone, the search placeholder is cut off ("Search tournam"), and "All types" wraps onto a line by itself. | Shorten the placeholder to "Search". Let the filters scroll sideways on one line. | S |
| Upcoming list | 3.5 | The "LCA hosted / External" legend shows when no LCA event is listed. One public title is "Untitled Pelicans Chess Tournament". On the phone, the list sits in its own scroll box and a row is clipped mid-line. | Hide the legend when only one kind is present. Hold untitled events back from the public list. Let the list grow with the page on the phone. | S |
| Calendar | 4.0 | It's useful on desktop. On the phone it takes a full screen. | Collapse it to a week strip on the phone. | M |
| "Selected tournament" panel | 3.0 | It's the only event detail anywhere. Venue reads "Sheraton on Canal, LA" (the city is lost), and the organizer's email sits behind a globe icon. | Show "venue, city", and use a mail icon for email. | S |

### Event page — 2.0

Every event listed today is a partner event, and every "Details", "See the event" and "Register / Details"
link leaves for a third-party registration site. A direct event address (for example `/tournaments/<event-id>`)
shows a small trophy icon, "Tournament not found" and a back button. It has no page header, which differs from
the site's own not-found page.

| Section | Score | What lowers it | Fix | Effort |
|---|---|---|---|---|
| Event detail (absent) | 1.5 | No on-site page to share with a school or parent, and no place for LCA to vouch for an event it lists. | Give every listed event a short LCA page: date, venue, sections, organizer, "Listed by LCA" or "Run by LCA", and a clear "Register on the organizer's site" button. | L |
| Not-found state for events | 2.5 | A bare state, unlike the 404 page. | Reuse the standard page header and the 404 layout, with "See upcoming tournaments". | S |

### Clubs `/clubs` — 3.0

| Section | Score | What lowers it | Fix | Effort |
|---|---|---|---|---|
| Page header | 3.0 | The seal sits flush to a 24 px edge, while every other page uses the centered content width. | Put the page in the standard container. | S |
| Search and order controls | 3.0 | The search field has no placeholder. "Filters" floats alone on the right. The "Press Near me, or type a place" hint sits loose. | Add a placeholder ("Baton Rouge, 70808 or a club name"), and put Filters on the order row. | S |
| Club list | 3.0 | 8 of 25 rows show the full "Schedule not listed · Know when they meet? Suggest an update" line. In bulk it reads as an unfinished directory. | Show a muted "Schedule to be confirmed", and put "Suggest an update" on the club page only. | S |
| Map | 3.5 | The map is good, but it scrolls away and leaves about two screens of empty right column. In the dark look it stays light. | Make the map stick while the list scrolls. Apply a dark map style. | M |
| Phone layout | 3.0 | The list sheet covers the Order row. The pin legend shows while the map is hidden. | Start the sheet below the controls. Show the legend only with the map. | S |
| "Not here?" cards | 4.0 | Fine. | Keep. | — |

### Club page `/clubs/:slug` — 3.5

| Section | Score | What lowers it | Fix | Effort |
|---|---|---|---|---|
| Breadcrumb and banner | 3.0 | A white breadcrumb strip and a checkerboard banner. No other page does this, and banner colors differ between clubs (navy on one, indigo on another). | Use the standard navy page header with the club crest in the seal's place. Use one banner color. | M |
| Title block and actions | 4.0 | Strong. "Contact the club", "Directions" and "Share" are clear. | Keep. | — |
| About, When and where | 3.0 | The same meeting sentence appears three times (title block, About, "How the club meets"). Headings use a left bar no other page uses. | Show the schedule once, in "When and where". Use site heading styles. | S |
| Map and venue | 4.0 | Good. In the dark look the map stays light. | Dark map style. | M |
| Contact form | 4.0 | Clear privacy line. "Send message" is navy here but gold on Contact. | Use one primary button color. | S |
| Nearby clubs | 3.5 | Plain underlined links with quoted schedules. | Use the same row style as the clubs list. | S |

### State Champions `/champions` — 3.5

| Section | Score | What lowers it | Fix | Effort |
|---|---|---|---|---|
| Page header and placement | 3.0 | It's a top-nav item, but the breadcrumb reads Home › About › State Champions and the "Governance" side menu doesn't list it. | Pick one home. As a main section, drop the About breadcrumb and side menu. As an About page, add it to the side menu. | S |
| Reigning champion card | 3.0 | A small photo and name, with two-thirds of the card empty. | A wider photo, title line, year, event and a short citation. | S |
| Tabs, year picker, decade chips | 3.5 | Three ways to find a year stacked one above another. | Keep the search and the decade chips, and drop "Choose a year". | S |
| Champion list | 3.5 | Most rows use a trophy placeholder. Title formatting differs between pages: the title follows the name on the home page but comes first here. | One name format sitewide. Use a crest tile instead of the trophy icon. | S |

### Membership `/membership` — 3.5

| Section | Score | What lowers it | Fix | Effort |
|---|---|---|---|---|
| Tier cards | 3.5 | "Most popular" is a sales cue with no basis. Four identical gold "Join now" buttons. Tier order differs from the home page. | Drop the badge, use one tier order, and make one primary and three secondary buttons. | S |
| Member benefits | 3.0 | It promises "LCA tournament entry" while the calendar lists no LCA events. | Reword it to what members get today, or show the next LCA event. | S |
| How membership works | 4.0 | Clear steps. | Add the payment processor, the refund policy, and what dues pay for. | S |

### About `/about` — 3.0

| Section | Score | What lowers it | Fix | Effort |
|---|---|---|---|---|
| Who we are, mission, what we do | 3.0 | Small grey body text with no picture and no history, on a page whose eyebrow says "Since 1915". | Add a short history paragraph, one archival photo, and the legal name and nonprofit status. | S–M |
| US Chess affiliation | 3.0 | A claim with no link. | Link to the affiliate listing. | S |
| Get involved | 4.0 | Good. | Keep. | — |

### Board `/governance/board` — 3.5

| Section | Score | What lowers it | Fix | Effort |
|---|---|---|---|---|
| Intro | 4.0 | Good plain copy. | Add the term dates and the next election. | S |
| Officers | 3.5 | The president card looks very different from the rest (round photo, gold button vs. small underlined "Message" links). Photos mix a studio headshot, selfies and letter tiles. "SECRETARY - TREASURER" uses a hyphen. "USCF DELEGATES" is plural on a single person's card. | Request matching head-and-shoulders photos or use one crest tile for all. Use singular role labels and an en dash. | S (copy) / M (photos) |
| Regional representatives | 3.0 | Five letter tiles in a row. | Same photo fix. Add the parishes each region covers. | M |
| "Not sure who to ask?" | 4.0 | Good. | Keep. | — |
| Naming | 3.0 | The nav says "Board & Regions" and the breadcrumb says "Board & regional leadership". | Use one label. | S |

### Contact `/contact` — 3.0

| Section | Score | What lowers it | Fix | Effort |
|---|---|---|---|---|
| Form | 4.0 | Clear, with routing to roles. | Keep. Add "We reply within N days". | S |
| Contact information | 2.0 | A webmail address is the only contact detail. No mailing address. The technical-support line points back to the form above. | Use an address on the LCA domain, add a mailing address and nonprofit status, and link to Board & Regions. | S |

### Support `/support` — 2.5

| Section | Score | What lowers it | Fix | Effort |
|---|---|---|---|---|
| Login gate | 2.5 | One card. A visitor with a question gets nothing before being asked to log in. | Add five or six common answers above the card (renewal, family members, US Chess ID, refunds, password), then "Still stuck? Write to us". | S |

### Other public pages

| Page | Score | What lowers it | Fix | Effort |
|---|---|---|---|---|
| Scholastic | 4.0 | The "Questions parents ask" panel is excellent. There's no youth safety or safeguarding statement, and the event rows use small outline "Details" buttons that differ from Tournaments. | Add a short safeguarding statement or policy link. Use the Tournaments row style. | S–M |
| News | 2.0 | It's all Facebook posts: a post headlined "The fellas!!!!", a card that is only a "facebook.com" link chip, and a stray carousel dot. Some post images fail to load. | Lead with LCA-written news (results, announcements). Hide link-only and title-only posts. Rename the feed block "From our Facebook" and put it lower. | M |
| Bylaws & Rules | 3.0 | Long running text, and "adopted 2016 … amended through 2018" with no download. | Add an article table of contents, anchor links and a PDF. | M |
| Minutes | 3.0 | Opens on a gap notice, and the previews are raw text. | Move the gap notice to the bottom. Give each year a one-line summary and a PDF. | S–M |
| Annual Meeting | 2.0 | One card and a screen of white space. | Add the next date, place and online link, the agenda, how to vote, and links to last year's minutes. | S |
| Run a tournament | 3.0 | Plain text in a narrow off-center column, and it points to the webmail address. | Center it in the standard width, use numbered step cards like "How membership works", and give the domain address. | S |
| Scoresheet Scanner | 3.5 | The nav highlights "Tournaments" on this page. | Highlight nothing, or the right section. | S |
| Search | 3.5 | Uneven chip widths. | Use an even grid. | S |
| Log in / Create account | 3.5 | No breadcrumb. The register page's tab title has no page name. | Add both. | S |
| Suggest a club | 2.5 | No page header. | Use the standard header. | S |
| Page not found | 3.5 | Good. | New mark. | S |

---

## 3. First 10 seconds: board member, school administrator, parent

**Home**
- *Board member:* "This finally looks like a real state association. But why is our own homepage leading with someone else's tournament, and why is the old logo in the footer?"
- *School administrator:* "Looks established and current, with a US Chess affiliate claim and 'since 1915'. I'd still look for who runs it and a policy page."
- *Parent:* "I can see 'My child plays' and the next events right away. Easy."

**Tournaments**
- *Board member:* "Clean, but there isn't one LCA event on it, and 'Untitled Pelicans Chess Tournament' is public."
- *School administrator:* "A clear calendar. I can't tell which events LCA stands behind."
- *Parent:* "I can find a date near us quickly, but every button sends me to another website."

**Event page**
- *Board member:* "We have no page of our own for any event. We can't share an LCA link for the State Championship."
- *School administrator:* "There's nothing on the LCA site to forward to staff. I'd be sent to a registration company."
- *Parent:* "I clicked Details and I'm somewhere else. Is this the same people?"

**Clubs**
- *Board member:* "A real statewide directory with a map. That's a strength, but a third of the clubs say 'Schedule not listed'."
- *School administrator:* "Useful for referring families. The repeated 'suggest an update' makes it feel crowd-sourced."
- *Parent:* "I can find a club near us. Some meet in a buffet or a pub, which is good to know."

**Club page**
- *Board member:* "It looks good, but it doesn't look like the rest of our site."
- *School administrator:* "Clear time, place and a private contact form. Fine to share."
- *Parent:* "I know when and where, and I can message them without my email being posted. Good."

**State Champions**
- *Board member:* "A century of history in one place. Proud of this."
- *School administrator:* "It shows a serious, long-running organization."
- *Parent:* "Nice history. The scholastic champions tab is what I'd look for."

**Membership**
- *Board member:* "Clear prices. 'Most popular' feels like a store, not an association."
- *School administrator:* "Inexpensive and clear. I'd want to know what dues fund and the refund policy."
- *Parent:* "Five dollars for my child, twenty-five for the family. Easy decision."

**About**
- *Board member:* "Correct, but thin for a body founded in 1915."
- *School administrator:* "Says it is the official state organization. I'd want a nonprofit status and an address."
- *Parent:* "OK, it's the official one. I'd skim and leave."

**Board**
- *Board member:* "Everyone's listed and reachable. Most of us are initials in a box, though."
- *School administrator:* "Named officers I can message. Reassuring."
- *Parent:* "Real people run this. I'd message the scholastic director."

**Contact**
- *Board member:* "A free webmail address on our official contact page undercuts everything else."
- *School administrator:* "There's no address or phone, only a webmail address. That makes me hesitate before signing anything."
- *Parent:* "The form is easy. I'm not sure when I'll hear back."

**Support**
- *Board member:* "It's an empty page with a login button."
- *School administrator:* "There's nothing here to answer my question."
- *Parent:* "Why do I need to log in just to ask for help?"

---

## 4. Sitewide judgments

### Consistency

| Element | Score | Finding |
|---|---|---|
| Header | 4.5 | The same compact navy bar on every inner page, with the home masthead as a deliberate variant. One error: the Scanner page highlights "Tournaments". |
| Logo and marks | 2.0 | Three marks compete. The header has a white rook-in-Louisiana mark. Every page header, the footer band, the login and the 404 page carry an older green and yellow clip-art "LCA" seal on a white tile. Club pages use their own crests. The clip-art seal is off-palette, soft at small sizes, and glares in the dark look. |
| Page headers | 3.0 | Four patterns: the home masthead; the navy header with seal (most pages); the club page's white breadcrumb strip and checkerboard banner; and no header at all (Suggest a club, the event not-found state). The "Since 1915" eyebrow appears on About-area pages and Champions but not elsewhere. |
| Typography | 3.0 | A serif display face is used for the home headings, the wordmarks and the footer name. Every inner-page H1 and section heading is a bold sans. Both are good faces, but together the site reads as two systems. Body copy on About and Bylaws is small and light grey. |
| Color | 4.0 | Navy and gold hold everywhere except the green seal and an indigo club banner. Dark mode is complete and careful. Only the maps and the seal stay light. |
| Buttons | 3.5 | Primary actions alternate between gold ("Join now", "Send message" on Contact) and navy ("Join LCA" in the home membership band, "Send message" on club pages). There are three link styles: gold "→" links, underlined navy links, and plain "Details". |
| Layout width | 3.5 | A centered content width everywhere except the Clubs index, which runs full width. |
| Footer | 3.5 | Well organized, with good phone accordions, but it lacks a legal row. |
| Imagery | 3.0 | One strong hero photo. Champion photos are good. Board photos are mixed. Inner pages have no photography. |
| Phone | 4.0 | A good bottom tab bar, tap targets and stacking. Weak spots: the clubs sheet overlap, the tournaments list scroll box, and the two-line wordmark. |

### Trust signals

**Present:** the US Chess state affiliate claim (repeated); "since 1915"; member and club counts; named officers
and regional representatives with a private message route; bylaws; minutes back to 2016; a full champions
list since 1915; plain prices; a contact form with routing; a club contact form that keeps addresses private;
the scholastic parent FAQ.

**Missing:**
1. An email address on the LCA domain. A free webmail address appears in the footer, on Contact and on
   Run a tournament.
2. A privacy policy and terms of use. The site takes accounts, children's details and card payments.
3. A © line with the legal name.
4. A mailing address.
5. Nonprofit status. If the association has 501(c)(3) status, a line saying donations are tax-deductible
   belongs beside Donate.
6. A youth safeguarding statement for scholastic events.
7. A link from "US Chess state affiliate" to proof.
8. A real Annual Meeting announcement and a basic financial summary or treasurer's report link.
9. LCA-run events, and LCA-written news.

### What feels amateur

- The green and yellow clip-art seal, at large size, at the top of nearly every page.
- A free webmail address as the official contact.
- A News page that is a Facebook feed, with "The fellas!!!!" as a headline.
- "Untitled Pelicans Chess Tournament" on the public calendar.
- An Annual Meeting page with one sentence.
- "Schedule not listed · Know when they meet? Suggest an update" eight times in the club directory.
- A board shown mostly as letter tiles.
- The "Most popular" badge on dues.
- A "LCA hosted" legend with no hosted events.

### Three highest-impact changes for the whole site

1. **One brand mark everywhere.** Replace the clip-art seal in page headers, footer, login and 404 with the
   navy and gold rook-in-Louisiana mark (or a redrawn vector seal in those colors). This single swap changes
   the first impression of more than 20 pages. Effort S, if the mark exists as a vector.
2. **An official trust layer in the footer and on Contact.** Add a domain email address, © line, Privacy and
   Terms pages, a mailing address and the nonprofit status. These are the things a school administrator, a
   sponsor or a payment provider checks first. Effort S for the footer, M for the policy text.
3. **LCA's own voice in place of borrowed content.** Write News as LCA posts (results, announcements,
   meeting notices) with Facebook as a secondary block. Fill the Annual Meeting page. Give every listed
   event an LCA page that says whether LCA runs it or only lists it. Effort M to L.

---

## 5. All fixes, ranked by impact over effort

| # | Fix | Where | Impact | Effort |
|---|---|---|---|---|
| 1 | Replace the clip-art seal with the navy and gold mark | All page headers, footer, login, 404 | High | S |
| 2 | Publish an LCA-domain email address in place of the webmail address | Footer, Contact, Run a tournament | High | S |
| 3 | Add a legal row: © year and legal name, Privacy, Terms, mailing address, nonprofit status | Footer | High | S |
| 4 | Fill the Annual Meeting page: date, place, online link, agenda, voting, last minutes | `/meeting` | Med-high | S |
| 5 | Clean up public event data: hold back untitled events, hide the "LCA hosted" legend when empty, show "venue, city" | Tournaments, home | Medium | S |
| 6 | Make News LCA-written first. Hide link-only and title-only Facebook posts. Relabel the feed | `/news` | High | M |
| 7 | Membership: drop "Most popular", use one tier order, one primary button, add payment, refund and dues-use lines | `/membership`, home | Medium | S |
| 8 | Contact: response time, mailing address, link to Board & Regions | `/contact` | Medium | S |
| 9 | Support: common answers above the login card | `/support` | Medium | S |
| 10 | Board: singular role labels, en dash, one naming ("Board & Regions"), then matching portraits | `/governance/board` | Medium | S / M |
| 11 | One page-header pattern: club pages and Suggest a club use the standard header | Club pages, `/clubs/suggest` | Medium | M |
| 12 | One heading typeface for H1 and H2 sitewide | All | Medium | M |
| 13 | Clubs index: standard width, sticky map, muted "Schedule to be confirmed", placeholder in search | `/clubs` | Medium | M |
| 14 | One primary button color and one text-link style | All | Medium | M |
| 15 | Youth safeguarding statement or policy page | Scholastic, footer | High for schools | M (needs board policy) |
| 16 | About: history paragraph, archival photo, legal name and status, affiliate link | `/about` | Medium | S–M |
| 17 | Champions: settle nav and breadcrumb placement, richer reigning-champion card, one name format | `/champions`, home | Low-med | S |
| 18 | On-site page for every listed event, with "Run by LCA" or "Listed by LCA" | Tournaments | High | L |
| 19 | Bylaws table of contents, anchors and PDF. Minutes: summaries and PDFs, gap notice at the bottom | Governance | Low-med | M |
| 20 | Dark map style for club maps | Clubs, club pages | Low | M |
| 21 | Phone: shorter tournament search placeholder, one-line filter scroller, list not boxed, clubs sheet below controls | Tournaments, Clubs | Low-med | S |
| 22 | Scanner page nav highlight | `/scanner` | Low | S |
| 23 | Breadcrumbs on Log in and Create account, and a page name in the register tab title | Auth pages | Low | S |

---

## 6. Pages that look best: match these

- **Scholastic.** The best fit between audience and content: a parent FAQ, the next event, programs and a
  clear call to action. Other audience pages (Run a tournament, Support, Membership) should follow its
  two-column "questions plus next step" pattern.
- **Home: masthead, hero and "Where do you want to start?"** The most polished part of the site, and the
  standard for type, spacing and photography.
- **Board.** The right structure: intro, officers, regions, and a "Not sure who to ask?" panel. With matching
  portraits it would be a 4.5.
- **Membership: "How membership works".** The numbered steps are the pattern for any process page.
- **Page not found.** Plain copy, clear ways out, standard header. This is how every empty or error state
  (including the event not-found state) should look.
- **Dark look overall.** Consistent and careful. Use it as the reference when fixing maps and the seal.
