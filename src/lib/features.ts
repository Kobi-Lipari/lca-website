// src/lib/features.ts
//
// On/off switches for parts of the site that are built but not open yet.
// To turn one on, change its value to true and deploy. Nothing else needs
// to change: the code behind each switch stays in place.
//
// The values written below are the values the site runs with. The one
// exception is the accessibility test build (vite build --mode a11y, run by
// npm run test:a11y), which may turn switches on through VITE_FLAGS; see
// applyFlagOverrides at the end of this file.

const DECLARED = {
  /**
   * The "By organizer" column on the Tournaments page, which lets visitors
   * filter by LCA club. Off until clubs are given permission to run their
   * own tournaments here.
   */
  clubTournaments: false,

  /**
   * The "USCF rated" and "Register on this site" quick filters on the
   * Tournaments page. Off until the listings carry reliable rating and
   * registration details for every event.
   */
  tournamentQuickFilters: false,

  /**
   * The "Ext" / "External" tags that mark events not run through this site.
   * Off while every listed event is external, since the tag says nothing.
   */
  externalTags: false,

  // Redesign, Phase 0. Each switch below turns on one part of the new site.
  // Each stays off until that part has been checked on a preview.
  // test/unit/features.test.ts checks that they start off, so turning one
  // on also means taking its name out of PHASE_0 in that file.

  /**
   * The new base look: the new colours and type, dark mode (following the
   * device setting unless the visitor picks Light or Dark), the stronger
   * focus ring, and the new date, time and score formats. It also shows the
   * home page hero as one still picture, with no slideshow and no timer.
   */
  newLook: true,

  /**
   * The Heritage Club look on About, Board, Bylaws, Minutes, Annual meeting
   * and Champions. It puts those six pages in the heritage layout, with the
   * look's thin gold rules and a Since 1909 mark in the hero (softened by
   * decision 119 to the site's own type and grounds), and keeps forms and
   * editors on them in the base look. The look itself shows only when newLook
   * is on as well.
   */
  themeHeritage: true,

  /**
   * The Bright Scholastic look on the Scholastic pages. Off until the
   * Scholastic fonts are added and the look has been checked on a preview.
   * It shows only when newLook is on as well.
   */
  themeScholastic: false,

  /**
   * The new header with its six sections, the My LCA menu and the new
   * footer, plus the tablet header and, on phones, the top bar, bottom tab
   * bar and menu sheet. One switch, so a phone is never left without a menu.
   */
  newNav: true,

  /**
   * The Search button in the header, its search panel (also opened with
   * Ctrl K or ⌘K) and the /search page, and with them the homepage box's
   * "Search tournaments and clubs" and the magnifier at the left of the phone
   * masthead. On, and site only: GET /api/search needs no switch and answers
   * either way. It shows only when newNav and newLook are on as well.
   */
  siteSearch: true,

  /** The search box in the band under the homepage hero. */
  homeSearch: false,

  /**
   * The personal event strip for people taking part in an event: on desktop
   * and tablet from the week before until after the event, and on phones the
   * event bar and banner from check-in on the first day. Off until it has
   * been checked on a preview with a real registration. It shows only when
   * newNav and newLook are on as well.
   */
  eventStrip: false,

  /**
   * The event strip while rounds are being played (board, colour and
   * opponent), the "Playing today" line on pairings and standings, and the
   * admin reminder to mark a finished event completed. It shows only when
   * eventStrip, newNav and newLook are on as well.
   */
  eventStripLive: false,

  /**
   * The "Live" tag on the Tournaments page while an event is being played.
   * It shows only when newNav and newLook are on as well.
   */
  liveMarker: false,

  /**
   * The new homepage: the hero that changes with what is coming up (event
   * day, last call to register, open registration, newly announced, this
   * week in Louisiana, quiet weeks and clubs), the three doors in the quiet
   * and clubs heroes, and the new order of the blocks below.
   */
  newHome: true,

  /**
   * The tucked masthead on the homepage (build spec 5.1): no strip above it,
   * Search, Log in and Donate on the logo line, a ruled line of links with a
   * gold Join, and, on a phone, the two-line name with Join. It folds into the
   * condensed bar once it leaves the screen, and every other page keeps the
   * condensed bar. It also puts Donate, Contact and the affiliate line in the
   * phone's Menu sheet. It shows only when newNav and newLook are on as well.
   * Site only: the server needs no switch.
   */
  mastheadTucked: false,

  /**
   * The colophon footer (build spec 5.10): the logo and name centered over an
   * italic line, one row of links and the Appearance choice, on the page's own
   * ground. It shows only when newNav and newLook are on as well. Site only:
   * the server needs no switch.
   */
  footerColophon: false,

  /** The final standings hero on the homepage for 7 days after an LCA event. */
  homeResults: false,

  /** The band of current champions on the homepage. */
  homeChampions: false,

  /** The homepage Clubs band as the Louisiana map with the five region rows (spec 5.7). Off until the whole new homepage is switched on. */
  homeClubsV2: false,

  /** The homepage Champions band as the honour roll of four portraits and decade links (spec 5.8). Off until the whole new homepage is switched on. */
  homeChampionsV2: false,

  /** The homepage Membership band in its compact two column layout (spec 5.9). Off until the whole new homepage is switched on. */
  homeMembershipV2: false,

  /**
   * The whole new homepage (build spec 2): the tucked masthead, the top section
   * with its trust line, the event list with its side panel, Start here, News,
   * the Clubs map, the honour roll, the compact membership band and the colophon
   * footer, in that order. One switch for all of it: homeV2Parts() turns every
   * part switch below it on together. Each part switch still works on its own.
   * With this off, the page is as it was.
   */
  homeV2: true,

  /**
   * The lighter homepage: homeV2's page with less on it. Five bands (top, Start here, Coming up, honour roll, membership),
   * the next four events only, one row of three chips, one side card, a one line club finder in place of the map and a
   * smaller type scale. Its top has no trust line: a phone gets a strip of four items (PhoneStrip), a wider window the same four and the next LCA event (WideStrip). Not one of homeV2's parts: homeV2 does not turn it on, and it changes nothing unless homeV2 and the
   * new look are on as well. On since December 14, when the association chose it; turning it off draws the fuller homepage again.
   */
  homeLighter: true,

  /**
   * The lighter homepage says each thing once (design review item R4, work list entry W17). The hero's event card lists up to
   * two more events on the same dates and place as "Same weekend" rows under its button; "Coming up" becomes "After that" and
   * leaves out the hero's event and those rows (unchanged while the card takes turns with sponsors); the "This weekend" card
   * keeps the next tournament on an empty weekend and holds the club finder, so the separate "Find a club near you" bar goes; the chip
   * "Near me" reads "Clubs near me"; and the membership band is navy, its prices tiles and its one button a white "Choose a membership", so the strip under
   * the hero holds the page's one gold Join button. Changes nothing unless the lighter homepage is on as well. Off until checked
   * on a preview. Site only, with no server constant.
   */
  homeOnce: true,

  /** The homepage hero that follows a round while it is being played. */
  homeLive: false,

  /**
   * The homepage's week view hero and the this-week strip under the search
   * band. Off until clubs can list their weekly meetings.
   */
  homeWeek: false,

  /** The recap card on the homepage for the latest event. */
  homeRecap: false,

  /**
   * The new top of the homepage (build spec 5.2): the tournament photo with a
   * gradient, the status line, the headline, the search box, the chips that
   * open Tournaments already filtered, and the Glass panel for the next
   * event with its side events and the countdown. Off, the hero is as it was.
   */
  homeTopV2: false,

  /**
   * The trust line on the bottom of that photo (build spec 5.3): one line of
   * facts that drops its lowest priority item rather than wrap. It shows only
   * when homeTopV2 is on as well, since the photo is its ground.
   */
  homeTrustLine: false,

  /**
   * The homepage's event list as dated rows with filter chips, and the side
   * panel of cards beside it (this weekend, entries close soon, one rotating
   * card, the calendar feed and the organizer card), four at the widest
   * screens down to one on a phone. Off, the homepage keeps its list of the
   * next events as it is.
   */
  homeSidePanel: false,


  // Redesign, Phase 1 (brief 1.3). Off until each part is checked on a preview.

  /**
   * The Featured rung in the homepage hero: a festival an admin has pinned.
   */
  homeFeatured: false,

  /**
   * The new Tournaments page: the List, Calendar, Map and Table views, the
   * filter-and-sort line, the preview pane, the bell reminders and the
   * partner pages.
   */
  newTournaments: true,

  /**
   * The new event page: the sub-navigation, the registration card with the
   * membership line, entry limits by section, schedules, side events and
   * the Venue & travel block.
   */
  newEventPage: true,

  /**
   * One clear way to register on the event page (look and feel review change 12, option 1): the side card leads with the
   * registration status, the price and how full the event is, with the facts card under it; on a phone the sections come
   * before the card and a bar at the foot of the screen holds the price, the spots and one Register button that goes to
   * the card. The page also draws a placeholder while it loads. The form, the prices and the payment are untouched. It
   * shows only with newEventPage on as well. On since December 21, 2026. Site only: the server needs no switch.
   */
  eventRegister: true,

  /**
   * One "Who is playing?" list on the event page. For a signed-in person with children on their account, the register
   * card draws one list in place of the single Register form and the "Register your family" panel under it: the person
   * and each child, a box to tick for each, a section and byes for each one ticked, the total, and one gold button that
   * enters everyone ticked and goes to one payment. Someone already entered is listed with where their entry stands.
   * A person with no children, a full event (the waitlist) and a signed-out visitor keep the form as it is. On since
   * December 25, 2026. Site only: the entries go through POST /api/registrations/batch, as the family panel's do.
   */
  whoIsPlaying: true,

  /**
   * A Payments list in My LCA. A Payments item under Account lists what the person has paid on the site, and what was
   * paid for their children: what for, for whom, the day and the amount, newest first, each with a receipt that can be
   * printed or saved as a PDF. It only reads; it moves no money and asks nothing of Stripe. On since December 25,
   * 2026, with MEMBER_PAYMENTS_ON in functions/utils/payments/memberPayments.ts, which makes the two endpoints
   * answer; test/unit/member-payments-switch.test.ts holds the two equal.
   */
  memberPayments: true,

  /**
   * Straight to payment after entering yourself. On an event with a fee, the confirmation dialog's button reads
   * "Register and pay $30", and once the entry is in the page goes to the payment page in the same tab, as the family
   * panel does, instead of stopping at "Registration submitted" with a second button that opens the payment in a new
   * tab. A free section and the waitlist are as they were. If the browser does not leave, or comes back with the Back
   * button, the "Registration submitted" box offers the payment as before. On since December 25, 2026. Site only:
   * the server needs no switch, and no call, price or payment changes.
   */
  payAfterEntry: true,

  /**
   * Change section on an entry that is not paid yet. On the event page, the person's own unpaid entry and each unpaid
   * entry of a child get a "Change section" button: pick another section, tick the grade box if the section asks for
   * one, and save, without asking the director. The server checks the rating and the grade as an entry does and says
   * what the fee is now. A fee on a family payment page that is still open changes only after that page is closed, so
   * nothing can be paid at the old price. A paid entry, a closed registration and a player already paired are refused
   * as before. On since December 25, 2026, with SECTION_CHANGE_ON in
   * functions/utils/registration/sectionChange.ts; test/unit/section-change-switch.test.ts holds the two equal.
   */
  changeSection: true,

  /** The public festival page and the festivals admin. */
  festivals: false,

  /**
   * The household checkout: the "Who's playing?" picker, Register my family
   * and the family pages in My LCA.
   */
  householdCheckout: false,

  /**
   * The "LCA membership required" switch on a club-run event's Registration
   * tab, shown only to an LCA admin and the organizing club's rep. Club-run
   * events start with it off. Nothing checks the setting at registration
   * yet: that comes with the household checkout, which can add the
   * membership in the same payment, so turning it on today would only store
   * the choice, while the page's wording says players must hold a
   * membership. Leave it off until that checkout ships.
   */
  membershipRequirementSwitch: false,

  // Redesign, brief 1.4. Off until each part is checked on a preview.
  // clubEmailHidden and rosterShortNames have been checked and are on;
  // test/unit/features.test.ts holds rosterShortNames on in ROSTER_SHORT_NAMES.

  /** Today's club page offers "Contact this club through LCA" in place of the club's email. */
  clubEmailHidden: true,

  /** Today's event page lists entrants under 18 by first name and last initial to anyone not running it. */
  rosterShortNames: true,

  // newLive stays off until round publishing is on and in use. The live pages show an event under way only for
  // rounds that are published, so before turning newLive on, all of this must be true:
  //  - publishRounds is on (with PUBLISH_ROUNDS_ON in functions/utils/live/publishSwitch.ts, set in the same
  //    change), so the Publish round control (Manage's Rounds tab, and the console) works and POST/DELETE
  //    /api/admin/tournaments/:id/rounds/:round/publish write round_publications;
  //  - every event that is under way has the rounds it has already shown players published, since a round that
  //    was never published shows no pairings once newLive is on;
  //  - the round emails are wired into functions/utils/live/publishHooks.ts, if they are wanted at launch.
  // Its server side is NEW_LIVE_ON in functions/utils/live/published.ts, set in the same change
  // (test/unit/new-live-switch.test.ts).

  /** The new live pages: pairings, standings, My board, Find your board, the hall TV and the print kit. */
  newLive: false,

  /** Players report their own results from the pinned card, with the director's queue of reported results. */
  resultReports: false,

  /** Round emails to registered players and their guardians, sent when a director publishes a round and asks. */
  roundAlerts: false,

  /** The same round emails for the people who follow a player or the event. */
  followerAlerts: false,

  /** The first phase of tournament creation: standing directors, one-event directors and the entry-fee rule. */
  standingDirectors: false,

  /** The new director's console, one stage at a time, with the setup checklist and the rating report step. */
  tdConsole: false,

  /** The new admin home: the dashboard, the merged Needs attention queue and the grouped sidebar. */
  adminHome: true,

  /** The new clubs directory and club pages; the new menus and footer read it for their club rows too. */
  newClubs: true,

  /** The new News page, results index and /about/champions; the new menus read it for State champions too. */
  newNews: true,

  /** The new Scholastic page, one page for parents. */
  newScholastic: false,

  /** The scholastic season block, Season at a glance on Tournaments and the admin season screen. */
  seasonSchedule: false,

  /** The new Membership and Give pages and the digital card; the new menus read it for Donate and the card too. */
  newMembership: true,

  /** The new one-page My LCA (Today, You, Family, Receipts and Settings), for everyone until the rail is on. */
  newDashboard: false,

  /** My LCA's left rail for volunteers; until it is on, the new My LCA menu keeps today's role rows. */
  myLcaRail: false,

  /** The new tabbed About page and its redirects; the new menus read it for their governance rows too. */
  newAbout: true,

  /** The new scoresheet scanner for active LCA members, with private drafts, My games and the printed kit. */
  scanner2: false,

  /**
   * Pairings and standings as a scoreboard (look and feel review change 13, option 1): find your name and see your board
   * or your place first, then the full table with its header held in view, results as small chips and your own row in
   * pale gold. It changes today's pairings page at /tournaments/:id/pairings, and gives the live pages behind newLive the
   * site's normal light and dark looks. The hall screen and the print pages keep theirs. Player names are drawn as the
   * server sends them. On since December 21, 2026. Site only: the server needs no switch.
   */
  scoreboard: true,

  /**
   * The admin workspace frame (look and feel review change 15, option 1). Admin pages get a slim "LCA admin" bar with
   * View the site and Account in place of the public header, tab bar and footer; the left menu folds into eight items;
   * admin home draws its main actions as buttons; and the Needs attention queue is a table whose waiting time is marked
   * by age. A look change only: who may open what stays as it is. Site only: the server needs no switch.
   */
  adminFrame: true,

  /**
   * The control room: one Admin page for the health of the site's parts, the wellness of the association and, later,
   * its controls: the Site health page at /admin/site-health, read from GET /api/admin/control-room. The server reads
   * the same switch as CONTROL_ROOM_ON in functions/utils/admin/controlRoomSwitch.ts, and
   * test/unit/control-room-switch.test.ts holds the two equal. On.
   */
  controlRoom: true,

  /**
   * The control room's pauses: an LCA admin with the second sign-in step can pause online payments, scoresheet scanning
   * or the public forms, each with a reason and a line in the log, and a visitor is told the part is paused. The server
   * reads the same switch as PAUSES_ON in functions/utils/admin/controlRoomSwitch.ts, and
   * test/unit/control-room-switch.test.ts holds the two equal. While it is off no pause can be turned on and none
   * applies. Needs controlRoom. Off.
   */
  sitePauses: false,

  /**
   * Run a scheduled job by hand: on Site health's Controls tab an LCA admin with the second sign-in step can run one of
   * a short list of jobs that are safe to repeat, after a confirm step, and the run is recorded and logged. The server
   * reads the same switch as JOB_RUNS_ON in functions/utils/admin/controlRoomSwitch.ts, and
   * test/unit/control-room-switch.test.ts holds the two equal. Needs controlRoom. Off.
   */
  jobRuns: false,

  /**
   * Scheduled changes: on Site health's Controls tab an LCA admin with the second sign-in step can set a switch or a
   * pause to change at a day and time, Central, with a reason, after a confirm step, and cancel one that waits. The
   * change takes effect by itself at its time and is logged. The server reads the same switch as SCHEDULED_CHANGES_ON in
   * functions/utils/admin/controlRoomSwitch.ts, and test/unit/control-room-switch.test.ts holds the two equal. No change
   * to the database's shape. Needs controlRoom. Off.
   */
  scheduledChanges: false,

  /**
   * The fuller wellness view on Site health: joins and renewals counted apart, and failed payments beside the stuck
   * ones. Read only. The server reads the same switch as WELLNESS_VIEW_ON in
   * functions/utils/admin/controlRoomSwitch.ts, and test/unit/control-room-switch.test.ts holds the two equal. Needs
   * controlRoom. Off.
   */
  wellnessView: false,

  // Redesign, clubs. Two switches beside newClubs, so the pages for the people
  // who keep club listings can go on before the public ones. Each is turned on
  // with its constant in functions/utils/clubs/pages.ts, in the order
  // test/unit/club-pages-switch.test.ts holds: clubEmailHidden first, then
  // clubKeepers, then regionEvents, then newClubs with newLook on.
  // clubPhotos is turned on with its own constant in
  // functions/utils/clubs/photoSwitch.ts, which
  // test/unit/club-photos-switch.test.ts holds equal to it, and only while
  // clubKeepers is on.

  /** The one club editor, Your club's page, My region and the monthly check, for the people who keep club listings. On, together with CLUB_KEEPERS_ON. */
  clubKeepers: true,

  /** Regional representatives create and run their clubs' events, which wait for an LCA admin's approval before they list. On, together with REGION_EVENTS_ON. */
  regionEvents: true,

  /** Up to six photos with captions in the club editor (Cover and photos), with photo 1 as the club page's cover and share picture. Needs clubKeepers on. On, turned on with CLUB_PHOTOS_ON, in the same change. */
  clubPhotos: true,

  // Redesign, mail. mailLists is on since the switch-on change, mailPage
  // since the page's own switch-on change, and mailPageSend since the Send's
  // own switch-on change; mailPage is on only while mailLists is, and
  // mailPageSend only while mailPage is. mailSendWiden is on since it was
  // added, and only while mailPageSend is. mailLater is on since it was added
  // (decision 56, answer 7), and only while mailPageSend is.

  /** The LCA newsletter list in Group email, with the unsubscribe link, the email preferences page and the footer every optional email carries, and the media manager's way in to it: Admin with Group email alone and a Group email link in the account menu. */
  mailLists: true,

  /** The newsletter's own page, where the LCA admins, the president and the media manager write, save and start a letter and send themselves a test of it; it needs mailLists on. */
  mailPage: true,

  /** The real Send on the newsletter's own page: a writer sends the saved letter to the newsletter list in its look; it needs mailPage on. */
  mailPageSend: true,

  /** On since it was added (decision 85): the newsletter page shows a tick box that also sends to past members (every account here whose membership is not active now, decision 86), and, for an LCA admin or the president, a box for extra addresses, for that one send; it needs mailPageSend on. Set it back to false to hide the two controls; the server's rules for them stay either way. */
  mailSendWiden: true,

  /** On since it was added (decision 56, answer 7): a newsletter letter can be given a Central day and time to go by itself, the time changed, or "Do not send it"; it needs mailPageSend on. Turned off with MAIL_LATER_ON in functions/utils/mail/switches.ts, in the same change. */
  mailLater: true,

  /** Tournament announcements on the Newsletter page (decision 96): a second kind of email beside the newsletter, started from an event, from LCA Tournaments. It needs mailPage on and, to do anything, the server's MAIL_TOURNAMENTS_ON in functions/utils/mail/switches.ts; on only while that is. On, turned on with MAIL_TOURNAMENTS_ON, in the same change. */
  mailTournaments: true,

  /** Asking LCA to announce an event (change F of the mail work): the Requests list on the Newsletter page, and the button and draft on the event pages (change G). On, turned on with MAIL_ASK_ON in functions/utils/mail/switches.ts, in the same change. */
  mailAsk: true,

  /** The mail tools of checkpoint N (decision 107): the holder of the Media manager seat writes and publishes News posts and site banners in Admin, and every LCA admin's or seat holder's creation, publishing and deletion of a post or banner is in Admin activity; and, on Group email, the Not delivered list. On, turned on in a change of its own with MAIL_TOOLS_ON in functions/utils/mail/switches.ts, and turned off the same way, the two together. */
  mailTools: true,

  /**
   * The mail archive in Admin: a "Mail archive" page at /admin/mail-archive listing every message that reached an
   * @louisianachess.org address (kept by the lca-mail-archive Worker, workers/mail-archive), with filters, each message's
   * headers, plain text and attachments (one download each), and a download of the original .eml file; the forwarding
   * addresses in a tab of their own; a row for it in Your tools and in Admin's Email group; and its reads in Admin activity.
   * For an LCA admin, the President seat's holder and the Secretary-Treasurer seat's holder, the seats with the second sign-in step only while the authenticator switch is on. Read
   * only, except that an LCA admin alone may remove one message with a reason. The server reads the same switch as MAIL_ARCHIVE_ON in functions/utils/mail/switches.ts
   * and test/unit/mail-switches.test.ts holds the two equal. The Worker follows no switch: it is deployed by hand and keeps
   * mail whether or not the page is on. On: the Worker is deployed and its bucket is bound.
   */
  mailArchive: true,

  /** One mail page, part A (decisions 109 and 110): a "Your tools" section at the top of My LCA lists each tool a leader holds, one row each with a plain line and a count when something waits; and it turns the navigation bar's account links (Admin panel, Workspace, Board inbox, Group email, Newsletter, My region's clubs), and the role rows of the new header's My LCA menu and Menu sheet, into the one My LCA way in, and it turns on the one Email page at /admin/mail. On, together with mailRequestsTab: the Email row links to /admin/mail. */
  mailOnePage: true,

  /** Pictures in a newsletter letter: "A picture" in the letter's Add menu, to upload a JPEG, PNG or WebP file, shrunk to 600 pixels wide at most, with required words for people who cannot see it and an optional caption, and to replace or remove it. On since its own switch-on change, with MAIL_PICTURES_ON in functions/utils/mail/switches.ts; the two are turned off together as well. */
  letterPictures: true,
  /** The Email page's Requests tab (PR D of the one Email page): the club requests to announce an event, oldest first, each started as a tournament advertisement or declined with one of the fixed reasons. Shown only while mailAsk is on as well. On, together with mailOnePage. */
  mailRequestsTab: true,
  /** The director console's outbox: results and check-ins are saved on the device first and upload when the connection allows, with an offline copy of the event to open without one. Shown only while tdConsole is on as well. */
  consoleOutbox: false,
  /**
   * A walk-in is checked in as soon as they are added: the "Add walk-in player" form on an event's Registration tab
   * gets a "Check in now" box, ticked to start with, and the walk-in is marked present in the same step unless the
   * director clears it. On. Off, the form has no box and a walk-in is added not checked in, as before. Site only: the
   * server checks a walk-in in only when the form asks (checkIn in the request) and stores nothing new.
   */
  walkInCheckIn: true,

  /**
   * Check-in on a director's phone: a Check-in list at the top of an event's Registration tab, with a search box
   * (name or US Chess ID), Everyone / Not here / Here filters, a section filter when the event has several, and one
   * large Check in button for each player. It uses the tab's own check-in, so the table under it shows the same. On.
   * Site only: the server needs no switch and stores nothing new.
   */
  checkInList: true,

  /**
   * The Rounds tab in the order of event day: once round 1 is paired in any section, "Pairings & results" comes first
   * on an event's Rounds tab, then "Pair the next round", then publishing and the manual override, and "Rounds &
   * schedule" goes last. Before the first pairing the tab keeps its order. Every card stays; only the order changes.
   * On. Site only: the server needs no switch.
   */
  roundsResultsFirst: true,

  /**
   * Cancel an event in one step: a "Cancel event" card on an event's Details tab, for the people who manage it. The
   * director types the event's name and may add a note; the event is marked cancelled, its registration is closed,
   * every entrant with an address is emailed once, and the card lists the entries whose fee was paid, with what each
   * paid and how, for refunding by hand. Nothing is deleted and no money moves; the event can be restored. A cancelled
   * event says so on its public page and sends no reminders. Needs migration 0113 (tournaments.cancelled_at). The
   * server reads the same switch as CANCEL_EVENT_ON in functions/utils/events/cancelSwitch.ts, and
   * test/unit/cancel-event-rules.test.ts holds the two equal. On.
   */
  cancelEvent: true,

  /**
   * An emailed reply about a help request is filed with that request. The emails the site sends a person about their
   * request (the confirmation, and each answer) carry a reply address that names the request; when the person replies
   * by email, the mail archive Worker adds their words to the request as a message, marked "Sent by email" on the
   * Support tickets, Board inbox and Support pages, and reopens it. The reply still reaches the shared inbox
   * and the mail archive as before. Only a reply from the address the request was made with is filed; an automatic
   * reply, likely junk and a message with no words of its own are not. Nothing new is stored. The server and the
   * Worker read the same switch as HELP_REPLIES_ON in functions/utils/mail/helpRepliesSwitch.ts, and
   * test/unit/help-reply-rules.test.ts holds the two equal. On.
   */
  helpReplies: true,


  // Redesign, members (decision 103). On, turned on in a change of its own
  // that set MEMBER_IMPORT_ON in functions/utils/admin/switches.ts too; the
  // two are turned off together as well.

  /** Admin's "Add past members" tool, which makes an account with no password and a placeholder name for each address that has none; the sign-up and login words that send a person with such an account to Forgot password; and the "Finish your profile" step at that person's first sign-in. Turned on with MEMBER_IMPORT_ON in functions/utils/admin/switches.ts, in the same change; test/unit/admin-switches.test.ts holds the two equal. */
  memberImport: true,

  /**
   * A parent switches to a child's page (decision 104): the "Switch to"
   * control on the dashboard and on the child's page, the child's page at
   * /family/:childId, the banner that says whose page it is, the event
   * page's family panel opening with that child chosen, and "Add a child" on
   * the dashboard for any adult account. On, turned on with FAMILY_VIEW_ON
   * in functions/utils/familyView.ts, in the same change, and off the same way;
   * test/unit/family-view-switch.test.ts holds the two equal.
   */
  familyView: true,

  /**
   * A member's first and last name, asked for and shown in two parts: Admin's
   * "Names to check", with the step that splits the names stored before the
   * parts existed; First name and Last name on My Profile. On, turned on in
   * a change of its own, with NAME_PARTS_ON in
   * functions/utils/admin/switches.ts; test/unit/admin-switches.test.ts holds
   * the two equal. The parts are stored whatever it says.
   */
  nameParts: true,

  /**
   * LCA's Instagram account beside its Facebook page: an
   * Instagram link and icon wherever the header, the menus and the footer link
   * Facebook, and on the home page an Instagram section of the latest photos
   * under the Facebook feed. The section reads the posts through the Facebook
   * page's key, and hides itself when there are none to show; the links show
   * either way. Off until checked on a preview; turned on with INSTAGRAM_ON in
   * functions/utils/instagram.ts, in the same change;
   * test/unit/instagram-switch.test.ts holds the two equal.
   */
  instagram: false,

  /**
   * A small yellow dot at the top right of the home page's Facebook feed,
   * and of its Instagram section while instagram is on, whenever the feed
   * shows its saved posts because the live feed is not answering. The dot is
   * a button: hovering, focusing or tapping it shows which day the posts are
   * from and "Let the webmaster know", which sends the LCA admins one plain
   * note, at most once a day for the whole site, with nothing about the
   * visitor. No dot while the feed is live. On, turned on with
   * FEED_STALE_REPORT_ON in functions/utils/feedStale.ts, in
   * the same change; test/unit/feed-stale-switch.test.ts holds the two equal.
   */
  feedStaleNote: true,

  /**
   * My LCA in tabs, at most four since decision 112: Overview, with "Needs
   * your attention", the membership card and the upcoming registrations; one
   * tab for the roles held, with a part for each (Admin, Board, My region,
   * Tournaments, My club, Mail), named for the role when there is one and
   * "My roles" for more; Profile, with the family card; and Security &
   * support. The open tab is in the address (?tab=profile), and the old tabs
   * (?tab=membership, ?tab=region and the rest) and anchors (#profile,
   * #family and the rest) open the tab that now holds their part.
   * Nothing inside the blocks changes. Site only: the server needs no switch.
   * On; set it to false to bring back the one long page.
   */
  dashboardTabs: true,

  /**
   * My LCA's signed-in dashboard as a left rail (decision 126): the groups Me,
   * the person's roles and Account, a To do list with one main button, and
   * Coming up. Every address that works today keeps working: /dashboard, ?tab=
   * and every "#" part open the item that now holds what they held. Off until
   * the rail is built and checked on a preview; it is turned on together with
   * myLcaRail. Site only: the server needs no switch.
   */
  dashboardRail: true,

  /**
   * The "Seal Left" page header (decision 127): on every section page the
   * official logo on a plate to the left of the page title, in the same spot
   * on each page, with the hero staying navy in both themes under a gold
   * edge. The page's trail of links sits above the title, and on a phone it
   * becomes one back link. Covers the shared page hero (Tournaments, Clubs,
   * Membership, News and the rest), the About and governance pages, and both
   * event page heroes. Off, every hero draws exactly what it drew before.
   */
  pageHeaderSeal: true,

  /**
   * The compact page header on a phone: below 640 pixels the standard page header (PageHero) draws no logo plate (the
   * app bar above it already carries the association's mark) and keeps its back link, the title and the gold edge, with
   * the words under the title shown whole, and 12 pixels above and 14 below. From 640 pixels up nothing changes.
   * It only matters while pageHeaderSeal is on. Site only: the server needs no switch.
   */
  phoneHeaderCompact: true,

  /**
   * Serif page titles and section headings (work list entry W27): every heading that draws at 20 pixels or larger, the
   * page title in the page header included, takes the serif the homepage already loads (Fraunces) at weight 600. Body
   * text, labels, cards, buttons and any heading under 20 pixels stay in the sans, and the live pages, the Scholastic
   * look and the staff pages (Admin, the workspace and Manage) keep their own type. Site only: the server needs no
   * switch.
   */
  serifTitles: true,

  /**
   * Larger text on a phone (work list entry W28): below 640 pixels the page body's paragraph and list text is 16
   * pixels, supporting lines 14 and nothing is under 13. Headings, buttons, tabs, the header, the footer, tables and
   * the Tournaments phone list's rows are not changed. Site only: the server needs no switch.
   */
  largerText: true,

  /**
   * One mark and one quiet page header (look and feel review change 1, option 1): no logo plate beside a page title or in the
   * footer, so the white rook in the top bar is the one mark on a page and the footer closes with the same white mark and the
   * name. The page header keeps its trail, the title and the line under it over a thin gold rule, with less room above and
   * below, and with pageHeaderPhotos on it keeps its photo. The colour logo stays on About LCA and on printed sheets. It
   * reverses the plate of decision 127 (decision 128) and matters only while pageHeaderSeal is on; off, every header and the
   * footer are as they were. Site only: the server needs no switch.
   */
  quietHeader: true,

  /**
   * Gold means one thing (look and feel review change 8, option 1): gold is the main button. What is chosen (a filter, a menu
   * row, a tab, a picked event, a membership card, today on the calendar) is drawn in ink instead, white on the navy bands. The
   * header's own current page line, the tab bar and the gold rules are left alone. Every rule is in src/styles/sharedLook.css,
   * under an attribute on <html> that src/lib/sharedLook.ts writes only with this switch and newLook on. Site only: the server
   * needs no switch.
   */
  goldForAction: true,

  /**
   * One loading look and no jump (look and feel review change 6, option 1): while a page's code or its list arrives, the page's
   * header is drawn at once with its name, quiet rows stand where the list will be, and the browser tab says the page's name.
   * One pattern for lists (LoadingRows) and one for a page about one thing (LoadingDetail), both in
   * src/components/layout/LoadingRows.tsx. The scrollbar's room is always kept, so the header does not shift sideways. Off,
   * each page waits as it did. Site only: the server needs no switch.
   */
  loadingShapes: true,

  /**
   * Forms that fill a wide screen well (look and feel review change 14, option 1): Suggest a club and Contact set their form in
   * a card in the middle of the page with a quiet "What happens next" panel beside it (under it on a phone), and Log in drops the
   * page header for one centered card. How each form sends, and how signing in works, does not change. Site only: the server
   * needs no switch.
   */
  centeredForms: true,

  /**
   * Calmer surfaces (look and feel review change 3, option 1 "Tone, not outlines"): the page ground is a soft gray, panels
   * are plain with no outline, rows keep their hairlines, and a box inside a panel is a tone rather than a second outline.
   * In dark mode the panels are one step lighter than the ground, the lines that split rows are faint, a club logo sits on
   * the raised navy rather than white, and the Google map's buttons are dark. Fields, buttons, chips and tabs keep their
   * edges at today's strength. Every rule is in src/styles/calmSurfaces.css, under an attribute on <html> that
   * src/lib/calmSurfaces.ts writes only with this switch and newLook on. On since December 21, 2026. Site only: the
   * server needs no switch.
   */
  calmSurfaces: true,

  /**
   * Hall TV polish on the live pages: the drawing fits any screen from 1280 by 720 up, a round clock, the section
   * on screen named with dots, a screen that holds its shape between frames and no seconds hand with reduced
   * motion. It changes nothing unless newLive is on as well.
   */
  hallTvPolish: false,

  /**
   * The Grand Prix series standings page (/series/:id), read-only. The server's half is SERIES_ON in
   * functions/utils/series/switch.ts, set in the same change (test/unit/series-switch.test.ts).
   */
  gpSeries: false,

  /**
   * The Champions tab of the About page, at /about/champions: the honor roll
   * as a tabbed page of state and scholastic champions, by title and year,
   * with filters, a name search and a detail for each champion. It shows only
   * when newAbout is on as well. /champions stays as it is until the News
   * work moves it (newNews).
   */
  aboutChampions: true,

  /**
   * State champions as a page of its own at /champions: the site's page header, the reigning champion with their photograph, the
   * other champions in pictures, then an honor board of plaques with a State and Scholastic switch and a name search; no governance
   * side menu and no About tabs, and /about/champions leads to it. Off, the honor roll is where aboutChampions and newAbout put it.
   * Site only: the server needs no switch.
   */
  championsPage: true,

  /**
   * The member's event-day card and digital membership card, at
   * /dashboard/card: today's events for the person and their children in the
   * event-mode words, and a card with their name, membership and US Chess ID.
   * Off, the page is not routed. My LCA's "Show my card" opens it. Held equal to
   * EVENT_DAY_CARD_ON in functions/utils/siteSettingsSwitch.ts, so Admin's Site
   * settings can take it away, for every event or some.
   */
  eventDayCard: true,

  /**
   * The member card's signed QR: GET /api/me/card issues it, /dashboard/card
   * draws it with a "Show my card" full-screen view, and the console's check-in
   * stage takes a scanned card. Off, none of it shows and the server answers
   * 404. Needs eventDayCard for the page. Turned on with MEMBER_CARD_QR_ON in
   * functions/utils/memberCard.ts, in the same change;
   * test/unit/member-card-qr-switch.test.ts holds the two equal.
   */
  memberCardQr: false,

  /**
   * The sign-in library loads after the first paint on public pages: a
   * visitor with no stored session and no sign-in link in the address is
   * known to be signed out without it, so the page draws signed out at once
   * and the library (about 200 KB) is fetched once the page has settled, or
   * at once for a stored session, a link or an action that needs it. Off,
   * the library loads with the page and the first draw waits for it, as it
   * always has. Site only: the server needs no switch.
   */
  lazyAuth: false,

  /** The console's Publish round and Take back control, which writes round_publications. On before newLive (see the note above it). */
  publishRounds: false,

  /**
   * External tournaments added by hand, and one card per event: manually
   * added events show beside the feed's on Tournaments, the home page and the
   * calendar, labeled as partner events, and two external events with the
   * same normalized title within 90 days show once (domain/events/dedupe.ts).
   * The admin tools (the form, the merged-groups list, Add member, Add club)
   * are not behind this switch; nobody public sees them. The server reads the
   * same setting from MANUAL_EVENTS_ON in functions/utils/events/external.ts.
   */
  manualEvents: false,

  /**
   * The homepage's Start here band as three door cards (a gold top border each, links as rows), with the
   * Run a tournament page and the keeper-aware "List or update your club" link. Off, DoorsBand draws the
   * band it drew before. Site only: the server needs no switch.
   */
  homeDoorsV2: false,

  /**
   * The homepage's News section as a lead post with its photo and an In brief list, long posts cut to three
   * lines, the Instagram photo row while instagram is on, and nothing drawn at all when no post is from the
   * last 30 days. Off, NewsBand draws the band it drew before. Site only: the server needs no switch.
   */
  homeNewsV2: false,

  /**
   * The self-serve admin's entry points in Admin: the "External tournaments"
   * section in the list (the form for an event the feed does not carry, and
   * the merged groups) and the "Invite a member" button on Members. The
   * endpoints behind them are admin-only and always answer to an LCA admin;
   * this switch only keeps Admin's page as it is until the tools are shown.
   */
  selfServeAdmin: false,

  /**
   * Joining and renewing as one guided path, one question per screen (design
   * option 2A): /join, with a start page for the membership picked on the
   * button that was pressed, three short questions, a page to check the
   * answers and the payment; and /renew, which goes straight to Log in and
   * back to the renewal with the membership filled in. The membership picked
   * is kept in the address the whole way. The payment is the Membership
   * page's own checkout, unchanged. With it on, Join now on the Membership
   * page opens /join for its tier, and every Renew link opens /renew. Off,
   * neither address is routed and every link is as it was. Site only: the
   * server needs no switch.
   */
  joinPath: true,

  /**
   * The Donate dialog with amount buttons ($25, $50, $100 and Other, with a
   * box for any whole-dollar amount from $1 to $10,000), one line on what a
   * gift pays for and the amount on the final button. Every Donate button on
   * the site opens this one dialog. Off, the dialog is the single number box
   * it has been. Site only: the checkout's rules are unchanged, so the server
   * needs no switch.
   */
  donatePresets: true,

  /**
   * One navy header and one footer on every page (option 1B of the header
   * and footer options). The header is one navy bar with the cream rook, the
   * association's name in the serif and the same sections everywhere, in the
   * same order (Tournaments, Clubs, Scholastic, News, Champions, Membership,
   * About), then Search, Log in and Join. On the home page the same header is
   * taller and folds into the bar once it has left the screen. The footer is
   * a cream strip with the full-colour logo over the navy link columns and
   * one Appearance line (Light, Dark, Automatic), on every page. The phone's
   * Menu sheet wears the same lockup and lists the sections as rows. The logo
   * plate beside page titles (decision 127) is not touched. It shows only
   * when newNav and newLook are on as well. Site only: the server needs no
   * switch. Off, every page draws what it drew before.
   */
  navyFamily: true,

  /**
   * Questions parents ask on today's Scholastic page: seven short answers for a
   * child's first tournament, the first one open, and beside them the next
   * scholastic event. On since December 14. Site only, with no server
   * constant. With newScholastic
   * on, that page's own guide is drawn instead and this switch does nothing.
   */
  parentGuide: true,

  /**
   * Admin's Site settings page (/admin/settings): eight settings an LCA admin turns on and off while the site runs,
   * each change kept in the log with who, when, the value before and after, and the reason. A setting works only
   * where its own switch here allows it, and a setting nobody has changed runs as the switch says, so turning this on
   * changes nothing the site does. The server reads the same setting from SITE_SETTINGS_ON in
   * functions/utils/siteSettings.ts, and test/unit/site-settings-switch.test.ts holds the two equal.
   */
  siteSettings: true,

  /**
   * The governance pages' tidy-up (the independent design review's item 13): Bylaws opens with the current bylaws as
   * one document with a download, amendments below as history; Minutes shows its years in order and says which years
   * are not posted; the Annual meeting page shows the next meeting from a new "Next annual meeting" setting on Admin's
   * Site settings page (date, time, place or link, with a Clear button), and says the meeting is held each year in
   * early September when none is set; the Board page opens with a short paragraph on what the board does; and State
   * Champions leaves the Governance menu (the header, the footer and the Play group still link to it). The server
   * reads the same switch as GOVERNANCE_TIDY_ON in functions/utils/siteSettingsSwitch.ts, and
   * test/unit/site-settings-switch.test.ts holds the two equal. No migration: the setting is a row of site_settings.
   */
  governanceTidy: true,

  /**
   * One Records page at /about/records in place of Minutes: a search over every record, the bylaws and the rules in
   * force, then the minutes, treasurer's reports and amendments year by year, each opening on a page of its own set for
   * reading and printing (/about/records/:id). The Bylaws page is drawn the same way. /about/minutes leads to it. It shows
   * only with newAbout on. Off, Minutes and Bylaws are as governanceTidy draws them. Site only: the server needs no switch.
   */
  recordsPage: true,

  /**
   * Sponsors in the home page's "Next up" panel: the panel alternates between the next event (10 seconds) and each
   * active sponsor (6 seconds each), with a Pause button and a card picker, still while the pointer or the keyboard is
   * in it and never moving for a visitor who asks for less motion, who sees one sponsor, still, and can pick the
   * event card by hand. Sponsors are added on Admin's Site settings page, in the Sponsors group (up to six, each with name, https
   * link, logo address, an optional line, a label and dates). With none active the panel is the event card alone. The
   * server reads the same switch as SPONSORS_ON in functions/utils/siteSettingsSwitch.ts, and
   * test/unit/site-settings-switch.test.ts holds the two equal. No migration: the setting is a row of site_settings.
   */
  sponsors: true,

  /**
   * The Become a sponsor page at /sponsor: why chess, where a sponsor's support goes, the seven sponsorship levels with
   * their prices, and a button to the Contact page (and a download link for the sponsorship package PDF while Admin,
   * Site settings, Sponsors holds an address for it). Linked from the footer and the Website help page while on. Off
   * until the owner has read the page. Site only: the server needs no switch.
   */
  becomeSponsor: true,

  /**
   * The sponsor ladder on the Become a sponsor page: a band under the page header with Contact LCA and the package link,
   * the seven levels as one list from the lowest price to the highest (each row's price, name and that level's own
   * words, with "Adds:" in front of what a level adds to the one it names), a tag on the High School Chess Package, and,
   * on a phone, a bar above the tab bar with the lowest price and the Contact LCA button. Off, the page draws its grid
   * of level boxes as it does today. Off until the owner has read the shortened rows. Needs becomeSponsor. Site only:
   * the server needs no switch.
   */
  sponsorLadder: true,

  /**
   * Site photos: an Admin page at /admin/site-photos where an LCA admin, the holder of the President seat or the holder of
   * the Media manager seat (the seats asked for the second sign-in step only while the authenticator switch is on) chooses the photos the site shows in named places, the home
   * page's top first, without a code change. Each place holds up to five photos with a description, a focus point, answers
   * about the people in it and the right to use it, an order or a random pick for each page load, and a measured dark
   * cover that keeps words readable on any photo. Off, no page, no route and no row of Your tools: every page draws its
   * built-in picture. The server reads the same switch as SITE_PHOTOS_ON in functions/utils/siteSettingsSwitch.ts, and
   * test/unit/site-settings-switch.test.ts holds the two equal. Needs siteSettings. No migration: a place is a row of
   * site_settings.
   */
  sitePhotos: true,

  /**
   * The Clubs directory on a wide screen (1024 pixels and up) with the page held to the same centered width as
   * Tournaments, the map column sticky under the header and as tall as the window allows (at least 420 pixels), the list
   * column 380 to 420 pixels wide, a club row's hover or focus lighting its pin, and a pin chosen on the map scrolling its
   * row into view and moving the focus to it. Off, the page is as it was. Reads newClubs and newLook (clubPagesOn).
   */
  clubsStickyMap: true,

  /**
   * The Clubs directory on a phone (below 640 pixels) opening on the list: one row with the search field and Near me, one
   * row with List and Map and, at the right, one menu for the order (A to Z, Nearest) and the filters. Map shows the map
   * at full height with the same controls above it. The line "Press Near me, or type a place" shows only while Nearest is
   * chosen and no place is set. Off, the phone keeps the map with the sheet along its foot. Reads newClubs and newLook
   * (clubPagesOn). Site only, with no server constant.
   */
  clubsListFirst: true,

  /**
   * The phone's tab bar with five tabs: Home, Tournaments, Clubs, Scholastic and Menu for someone signed out, and
   * My LCA in the place of Scholastic for someone signed in. Log in is then only the top button of the Menu sheet.
   * Each tab is a fifth of the width and at least 44 pixels tall. Off, the bar keeps its four tabs: Tournaments,
   * Clubs, Log in (My LCA once signed in) and Menu. It shows only when newNav and newLook are on as well. Site only.
   */
  tabBarHome: true,

  /**
   * The navy header's bar without the State champions link: Tournaments, Clubs, Scholastic, News, Membership and About,
   * then Search. The page stays reachable from the footer, the About pages' side links and tabs, the Menu sheet and the
   * Home champions band. Off, the bar lists Champions after News. Site only, with no server constant.
   */
  headerNoChampions: true,

  /**
   * A photo from the site's own five hall photos behind each of five page headers: Scholastic, Membership, Become a sponsor,
   * About LCA and State champions (a different photo for each, in src/lib/pageHeaderPhotos.ts, which also holds the crop and
   * the strength of the navy shade). The photo is softened (a 1.4 pixel blur at 1280 pixels wide, scaled with the width) and
   * lies under a navy shade that keeps every line of words at 4.5 to 1 or better: even across the header below 901 pixels,
   * and from 901 pixels even to the end of the words and then falling to nothing at the right edge. The header does not get
   * taller. The strengths were measured with pageHeaderSeal on and phoneHeaderCompact off, as the site ships. Off, every
   * header is drawn exactly as it was. Site only, with no server constant.
   */
  pageHeaderPhotos: true,

  /**
   * The association's own news posts, the ones it writes on the site (Admin, News posts), shown to the public: on the News
   * page and the home page's news band, at /news/<post> (with it off the address answers as a missing page), in search, in
   * the RSS feed and in the link preview. Off, the public sees none of them and the News page is the association's social
   * posts alone; Admin, where the posts are written, is the same either way. Held equal to ORG_NEWS_ON in
   * functions/utils/news/orgNews.ts (test/unit/org-news-switch.test.ts). Site and server, with no other switch.
   */
  orgNews: false,

  /**
   * The tidier news feed on the News page and in the homepage's news band: posts LCA wrote itself come first; a post
   * that is only a link, only a bare web address ("facebook.com") or has no words is left out; each card's title is its
   * own first sentence (leading and trailing runs of "!" and all-capital shouting are softened); and the "Facebook"
   * label on every card becomes a small source tag beside a plain date. Off, the feed is as it was. Site only: the
   * server answers the same posts either way, so it needs no switch.
   */
  newsTidy: true,

  /**
   * The News page's posts as one wide lead card, the newest or the pinned one, over a short list of the older ones, a date and a
   * title each with its photo where the post has one, with titles shown without emoji. A post with no words is not in the list;
   * its photo is one of up to six under it, each a link to its post. On the older News page, where saved posts are being served, the note that they
   * may be out of date sits in the lead card's footer. It applies to whichever News page newNews draws. Off, both are as they
   * were. Site only: the server needs no switch.
   */
  newsLeadCard: true,

  /**
   * The standard page header on a club's own page: the logo on its plate, the trail Home, Clubs and the club's name above
   * the club's name, and the city line under it, as every other section page has them, in place of the club's coloured
   * cover. The club's logo or initials tile, its photo, Follow, Contact the club, Directions and Share stand under the
   * header, and every other part of the page, its title and its description are as they were. Off, the page is exactly
   * what it is today. Site only: the server writes the same title and description either way, so it needs no switch.
   */
  clubPageHeader: true,

  /**
   * A club's own page as a profile (look and feel review change 5, option 1): one navy header with the club's badge, its name
   * and its three actions, in place of the logo plate, the tile under it and the section links; a facts card first (when,
   * where, good to know, the month it was last checked), which stands at the right and stays in view on a wide page; About
   * only when it says something the schedule does not; the nearest clubs as rows with a badge; and no strip with the page's
   * address. Off, the page is exactly what it is today. Reads newClubs and newLook (clubPagesOn). On since December 21,
   * 2026. Site only: the server answers the same page either way, so it needs no switch.
   */
  clubProfile: true,

  /**
   * Club rows to scan in the Clubs directory (look and feel review change 10, option 1): each club's badge, name and town with
   * short day and time labels read from its own sentence ("Sat 10 AM", "Wed 6 PM"), its first sentence where the words do not
   * give a day and a time for certain, and "Ask for times" where it states none. The two lines of help over the list move
   * into the field's Help. Off, the list draws the cards it draws today. Reads newClubs and newLook (clubPagesOn). On since
   * December 21, 2026. Site only: the server needs no switch.
   */
  clubCards: true,

  /**
   * The site's own map of the state in the Clubs directory (look and feel review change 11, option 1): the drawing the
   * Tournaments map uses, with one numbered pin for each town that has a club and a card that lists them. The street map is
   * fetched only when a visitor asks for it, once a town is in view, and on a club's own page. Off, the directory draws the
   * street map from the start, as it does today. Reads newClubs and newLook (clubPagesOn). On since December 21, 2026.
   * Site only: the server needs no switch.
   */
  clubsOwnMap: true,

  /**
   * The Community and energetic look for the top of the homepage (the owner's pick, 12B): the headline and the line under it
   * in the words held in src/components/home/heroLook.ts, heavier sans type, a brighter photo and a rounder search box and
   * button. Off, the top is as it was. Site only. Works on its own and with heroPhoto; it changes the words, type and
   * buttons only, and the Next up panel is not touched.
   */
  heroLook: true,

  /**
   * The lighter photo treatment for the top of the homepage (the owner's pick, 13A): the hall photo is no longer dimmed, the
   * dark shading covers only the side with the words, the crop moves down to the boards, and on a phone the photo is a clear
   * band above the words, which sit on solid navy. Off, the photo is as it was. Site only. Works on its own and with heroLook.
   */
  heroPhoto: true,

  /**
   * Membership as one chooser and one button (work list entry W23). Signed out, the Membership page draws the four memberships
   * as one group of selectable rows on a phone (name, who it is for, price at the right) and as four short cards side by side
   * from 640 pixels, Adult chosen to start, with no Join button in any of them. One gold button under them names the choice
   * and its price ("Join as Adult, $15 a year") and opens step 1 of the join form, with "Already a member? Renew" under it.
   * The "Join as Adult" start page is no longer on the way: /join?tier=adult opens step 1 as well, and /join with no
   * membership keeps its chooser. A signed-in member's choice is not changed. Works with joinPath (off, the button goes to
   * Create account as the cards' buttons do). Site only: no server constant.
   */
  membershipChooser: true,

  /**
   * One event row on Home, Tournaments and Scholastic (design review item R3, work list entry W24): the date tile with the
   * month on top and the days of a range on one line, the name with text tags ("Run by LCA", "Scholastic", "Blitz"), one line
   * with the town and who runs it, and one action at the right. A partner event's action is an outline "Register" button with an
   * outside arrow that says it opens the organizer's site in a new tab; an LCA event's is the gold button. The colored dot and its
   * legend go. Dates are written one way ("Sat, Jan 16", "Sat, Jan 16 to Mon, Jan 18, 2027"). Draws the lighter homepage's
   * list, the live Tournaments list, the built Tournaments list (newTournaments) and both Scholastic pages. Off until checked on
   * a preview. Site only: no server constant.
   */
  eventRow: true,
} as const

/** The name of one switch. */
export type FeatureName = keyof typeof DECLARED

/** Every switch, on or off. */
export type Features = { readonly [K in FeatureName]: boolean }

/** The part switches of the new homepage: the single switch homeV2 turns them all on, and each works alone as well. */
export const HOME_V2_PART_KEYS = [
  'mastheadTucked', 'footerColophon', 'homeTopV2', 'homeTrustLine', 'homeSidePanel',
  'homeDoorsV2', 'homeNewsV2', 'homeClubsV2', 'homeChampionsV2', 'homeMembershipV2',
] as const satisfies readonly FeatureName[]

/**
 * `features` with every part switch of the new homepage on when homeV2 is on and the new look is on (the page is drawn in
 * it), and `features` itself, unchanged, when either is off. A name in `except` stays as it was, so a test build can still hold one part off.
 */
export function homeV2Parts(features: Features, except: ReadonlySet<string> = new Set()): Features {
  if (!features.homeV2 || !features.newLook) return features
  const out: Record<string, boolean> = { ...features }
  for (const key of HOME_V2_PART_KEYS) if (!except.has(key)) out[key] = true
  return out as Features
}

/** Whether the page is the lighter homepage: homeLighter on, on top of the new homepage (homeV2 with the new look). */
export function lighterHomeOn(features: Features): boolean {
  return features.homeLighter && features.homeV2 && features.newLook
}

/** Whether the lighter homepage says each thing once: homeOnce on, on top of the lighter homepage. */
export function homeOnceOn(features: Features): boolean {
  return features.homeOnce && lighterHomeOn(features)
}

/** The switches exactly as declared above, before homeV2 brings its parts with it. */
export const DECLARED_SWITCHES: Features = DECLARED

/** The switches as written above, with every part of the new homepage on when homeV2 is. */
// The accessibility test build reads the old home page unless it names homeV2 (VITE_FLAGS), so the specs of the site's chrome keep
// reading it; the app, and every other mode, ships homeV2 as declared. The same holds for the four switches turned on together on
// December 14 (the lighter homepage, the navy header and footer family, the guided join and renew path, the parent guide and Admin's Site settings page):
// off in every accessibility build unless the build names one, so the specs keep reading the pages they were written for, and the
// builds that name one (the a11y-membership build names joinPath) read it on. newMembership, turned on after them, is held the same way, and the
// a11y-membership build names it: every other build keeps today's Membership page and Donate dialog for the specs written on them.
// So do the look and feel review's ten switches, turned on together on December 21 (calmer surfaces, the event page's register card and scoreboard, the quiet header, gold for the main button, one loading look, centered forms, and the club profile, rows and map): test/a11y/all-switches-on.spec.ts reads them all on at once.
const A11Y_UNLESS_NAMED = { homeV2: false, homeLighter: false, navyFamily: false, joinPath: false, parentGuide: false, siteSettings: false, governanceTidy: false, newMembership: false, calmSurfaces: false, eventRegister: false, scoreboard: false, quietHeader: false, goldForAction: false, loadingShapes: false, centeredForms: false, clubProfile: false, clubCards: false, clubsOwnMap: false, adminFrame: false, championsPage: false, eventDayCard: false, recordsPage: false } as const satisfies Partial<Features>
const SWITCHES: Features = homeV2Parts(import.meta.env.MODE === 'a11y' ? { ...DECLARED, ...A11Y_UNLESS_NAMED } : DECLARED)

/** The mode of the accessibility test build, the only mode that reads VITE_FLAGS. */
export const FLAG_OVERRIDE_MODE = 'a11y'

/**
 * The switches as written above, with the names listed in `flags` turned on
 * when `mode` is the accessibility test build's mode. `flags` is a
 * comma-separated list of switch names, such as "newLook,themeHeritage". A
 * name written with a minus in front, such as "-newNav", turns that switch
 * off instead, so the test build can still draw the site with a switch off
 * once it is written on (decision 117). In any other mode, or with no names,
 * the answer is `base` itself, unchanged. An unknown name is an error, so a
 * typo in a test run fails loudly instead of testing the wrong page.
 */
export function applyFlagOverrides(base: Features, mode: string | undefined, flags: string | undefined): Features {
  if (mode !== FLAG_OVERRIDE_MODE) return base
  const names = (flags ?? '').split(',').map((n) => n.trim()).filter(Boolean)
  if (names.length === 0) return base
  const out: Record<string, boolean> = { ...base }
  for (const flag of names) {
    const off = flag.startsWith('-')
    const name = off ? flag.substring(1) : flag
    if (!Object.prototype.hasOwnProperty.call(base, name)) throw new Error(`VITE_FLAGS names "${name}", which is not a switch in src/lib/features.ts.`)
    out[name] = !off
  }
  // homeV2 and newLook decide the parts together (homeV2Parts), so naming either takes the parts back to how they are
  // declared first, and then brings them on again when both are on, except a part the list names itself.
  const bare = names.map((n) => (n.startsWith('-') ? n.substring(1) : n))
  if (bare.includes('homeV2') || bare.includes('newLook')) {
    for (const key of HOME_V2_PART_KEYS) if (!bare.includes(key)) out[key] = DECLARED[key]
    return homeV2Parts(out as Features, new Set(names.filter((n) => n.startsWith('-')).map((n) => n.substring(1))))
  }
  return out as Features
}

// The mode check is written out here as a literal, not only inside
// applyFlagOverrides: the build replaces import.meta.env.MODE with the mode's
// name, so in every build except the accessibility test build this line
// becomes plain `FEATURES = SWITCHES` and VITE_FLAGS never reaches the site.
export const FEATURES: Features =
  import.meta.env.MODE === 'a11y'
    ? applyFlagOverrides(SWITCHES, import.meta.env.MODE, import.meta.env.VITE_FLAGS)
    : SWITCHES
