# Live site checklist (louisianachess.org), 15 December 2026

Read-only checks of 38 public pages at 1280 and 390 wide, light and dark, and 92 unique links. Not tested: event pages and news post pages (none are linked from the index pages). Two club pages were tested.

## What passed
- Every page has exactly one h1.
- No horizontal scroll at 390 on any page, in either look.
- No broken images. No unreadable text in dark mode.
- All internal links return 200. Facebook links could not be checked without a browser.

## Blockers
1. /privacy, /terms, /accessibility and /donate all show "Page not found". The footer has no link to privacy, terms or accessibility. Register, Contact, Support and the club forms collect names and emails. Fix: publish the three pages and link them in the footer.
2. The footer has no copyright line, no mailing address, no non-profit status, no "who runs this site" and no last-updated dates. The only contact detail is one webmail address.
3. Every unknown address returns a normal status with a "Page not found" body. Fix: return a real 404 status, or mark the page noindex.

## Should fix
4. Only 3 distinct meta descriptions across 38 pages. Write one per page.
5. Browser tab titles differ: /register has no page name; /forgot-password is Title Case; Board, Minutes, Annual meeting and Join differ from their headings and menu labels; club pages use "·" where others use "|".
6. "USCF" on Contact and Board ("USCF Delegates", shown twice on Board) and in the Bylaws text (3 times). Everywhere else says "US Chess". (Batch C fixed the Bylaws copy.)
7. "Champions" is named three ways: header "Champions", footer and page "State Champions", home "Honor roll / Louisiana State Champions". The breadcrumb on /champions says Home > About.
8. Annual meeting: the Next meeting section has no date. The intro says "Join online from anywhere in the state" with no link. (The governance change added the editable date.)
9. News: three 403 console errors on load. Facebook items show odd text ("facebook.com", "The fellas!!!!"). Every card is labelled "Facebook".
10. Tournaments: "Untitled Pelicans Chess Tournament" is public.
11. Date formats differ between pages (home, tournaments, scholastic, news, clubs). Pick one pattern and show the year when it is not the current year.
12. Capitalization and names: "Scoresheet Scanner" is Title Case; footer "Membership Help" and "Website Help" are Title Case; Website help is called Support, Website Help and Technical support in different places; home and /membership list the four tiers in different orders with different names; "K-12", "Kindergarten to grade 12" and "kindergarten through grade 12" all appear; "Secretary - Treasurer" vs "Secretary/Treasurer".
13. Breadcrumbs follow no single rule: /champions, /meeting and /about show Home > About; /run-a-tournament shows Home > Tournaments; /login, /register and /forgot-password have none.
14. Home has a stray fragment: "Near me" then ", clubs near you" on its own line. Check what renders when location is off.
15. Two links, to /membership and /contact, have no accessible name. They appear on home, tournaments and clubs.

## Nice to have
16. Dark mode: the club map keeps light tiles, the club logo sits on a white square, and the home search box is white.
17. Some routes behind off switches (/about/board, /about/bylaws, /about/minutes, /about/champions, /results, /give, /give/thanks) show "Page not found". Nothing links to them today.
18. The footer Donate is a dialog button; typing /donate gives a dead end. Redirect it.
19. Home stats "300+ members" and "25+ clubs" are fine but unverified; confirm they are current. /clubs says "25 clubs".
20. Scholastic FAQ items are collapsed with "+" and no hint text, which is expected. Search is a bare box with popular links.
