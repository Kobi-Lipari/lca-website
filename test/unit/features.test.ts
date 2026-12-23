// The redesign ships behind the switches in src/lib/features.ts. Every
// Phase 0 switch must exist and start off, so nothing new reaches visitors
// until it is turned on by hand. The switches that were there before the
// redesign must still exist.
//
// Turning a Phase 0 switch on means taking its name out of PHASE_0 below.
// WS08's switch, standingDirectors, is held off the same way in WS08 below;
// it is turned on with CREATION_ROLES_ON in functions/utils/events/creation.ts,
// in the same change that takes its name out of WS08
// (test/unit/creation-switch.test.ts holds the two equal). WS16's switches,
// mailLists and mailPage, are each turned on with its constant in
// functions/utils/mail/switches.ts, MAIL_LISTS_ON and MAIL_PAGE_ON, in the
// same change that takes its name out of WS16 below
// (test/unit/mail-switches.test.ts holds each pair equal): mailLists is out
// since the switch-on change, and mailPage since the page's own switch-on
// change. mailPageSend, the real Send on the newsletter's own page, has been
// turned on the same way, with MAIL_PAGE_SEND_ON, and is out since the Send's
// own switch-on change.
// WS09's last switch, newClubs, has been turned on with its constant in
// functions/utils/clubs/pages.ts, in the same change that took its name out of
// WS09 and held it on in CLUBS_PAGES below, in the order
// test/unit/club-pages-switch.test.ts holds.
// clubKeepers has been turned on that way, with CLUB_KEEPERS_ON.
// regionEvents has been turned on that way too, with REGION_EVENTS_ON.
// clubPhotos, a club's photos (WS09 step 36), has been turned on with
// CLUB_PHOTOS_ON in functions/utils/clubs/photoSwitch.ts, in the same change
// that took its name out of WS09 and held it on in CLUB_PHOTOS below
// (test/unit/club-photos-switch.test.ts holds the two equal).
// familyView, a parent switching to a child's page (decision 104), and
// memberImport, Add past members (decision 103), are on: each is held on in
// its own list below, FAMILY_VIEW and MEMBER_IMPORT, and equal to its server
// constant, FAMILY_VIEW_ON in functions/utils/familyView.ts and
// MEMBER_IMPORT_ON in functions/utils/admin/switches.ts
// (test/unit/family-view-switch.test.ts and test/unit/admin-switches.test.ts).
import { describe, expect, it } from 'vitest'
import { DECLARED_SWITCHES, FEATURES, HOME_V2_PART_KEYS, homeV2Parts } from '@/lib/features'

const PHASE_0 = [
  'themeScholastic',
  'homeSearch',
  'eventStrip',
  'eventStripLive',
  'liveMarker',
  'homeResults',
  'homeChampions',
  'homeLive',
  'homeWeek',
  'homeRecap',
] as const

/**
 * Entrants under 18 on a public roster as first name and last initial: on, taken out of PHASE_0 in the same change
 * that sets ROSTER_SHORT_NAMES in functions/utils/events/publicAnswer.ts (test/unit/public-answer-switches.test.ts
 * holds the two equal).
 */
const ROSTER_SHORT_NAMES = ['rosterShortNames'] as const

/**
 * The new top of the homepage and the trust line on its photo (build spec 5.2 and 5.3): off until the whole homepage
 * is wired and checked. The trust line shows only with the top on, so turning it on alone changes nothing. Site only,
 * with no server constant.
 */
const HOME_TOP = ['homeTopV2', 'homeTrustLine'] as const

/**
 * The signed-in dashboard's left rail (decision 126): on, taken out of the off lists in the same change. The My LCA
 * menu's own rail switch is a separate switch and stays off. Site only, with no server constant.
 */
const DASHBOARD_RAIL = ['dashboardRail'] as const

/** WS13's event-day card and digital membership card at /dashboard/card: held off until turned on by hand. */
const EVENT_DAY_CARD = ['eventDayCard'] as const

/** The member card's signed QR: held off, with MEMBER_CARD_QR_ON in functions/utils/memberCard.ts held equal (test/unit/member-card-qr-switch.test.ts). */
const MEMBER_CARD_QR = ['memberCardQr'] as const

/** Membership as one chooser and one button (work list entry W23): on, a site only switch with no server constant. */
const MEMBERSHIP_CHOOSER = ['membershipChooser'] as const
/** One event row on Home, Tournaments and Scholastic (work list entry W24): on, a site only switch with no server constant. */
const EVENT_ROW = ['eventRow'] as const
/** Calmer surfaces (look and feel review change 3): on since December 21, 2026, with the review's other nine. Site only, with no server constant. */
const CALM_SURFACES = ['calmSurfaces'] as const
/** The look and feel review's shared changes: one quiet page header (1), one loading look (6), gold for the main button (8) and forms that fill a wide screen (14). On since December 21, 2026. Site only, with no server constant. */
const SHARED_LOOK = ['quietHeader', 'loadingShapes', 'goldForAction', 'centeredForms'] as const
/** One clear way to register on the event page, and the pairings and standings as a scoreboard (look and feel review changes 12 and 13): on since December 21, 2026. Site only, with no server constant. */
const EVENT_SCOREBOARD = ['eventRegister', 'scoreboard'] as const
/** The association's own news posts shown to the public: held off, with ORG_NEWS_ON in functions/utils/news/orgNews.ts held equal (test/unit/org-news-switch.test.ts). */
const ORG_NEWS = ['orgNews'] as const
/** The phone's tab bar with Home and Scholastic (five tabs): on, the owner having seen it. Site only. */
const TAB_BAR_HOME = ['tabBarHome'] as const
/** The Clubs directory's sticky map, centered width and linked pins and rows on a wide screen: on, checked on a preview. Site only, with no server constant. */
const CLUBS_STICKY_MAP = ['clubsStickyMap'] as const

/** The Clubs directory opening on the list on a phone, and the header bar without Champions: each on, checked on a preview. Site only, with no server constant. */
const CLUBS_HEADER_PREVIEW = ['clubsListFirst', 'headerNoChampions'] as const

/** A hall photo behind five page headers: on, the owner having seen it on a preview. Site only, with no server constant. */
const PAGE_HEADER_PHOTOS = ['pageHeaderPhotos'] as const

/** The homepage's event list and side panel: held off until checked on a preview. Site only, with no server constant. */
const HOME_SIDE_PANEL = ['homeSidePanel'] as const

const EARLIER = ['clubTournaments', 'tournamentQuickFilters', 'externalTags'] as const

/** The first part of WS08, tournament creation: its switch, held off until that part is done. */
const WS08 = ['standingDirectors'] as const

/** WS16, the mail engine and the LCA newsletter, and the newsletter's own page: each switch held off until it is switched on; mailLists left the list at the switch-on change, mailPage at the page's own switch-on change, and mailPageSend at the Send's own switch-on change. */
const WS16 = [] as const

/**
 * WS16 part 3, change E: mailTournaments, the Newsletter page's tournament announcements, on, turned on with
 * MAIL_TOURNAMENTS_ON in the same change. A list of its own, since two record tests hold WS16's own list empty.
 */
const WS16_TOURNAMENTS = ['mailTournaments'] as const

/**
 * Switches that shipped on in the change that added them. mailSendWiden, the Send's question widening one send (decision
 * 85), shipped on at once on the word "do this now"; the record block "WS16 part two: the Send can reach members
 * whose membership has ended, and extra addresses" says so. mailLater, sending a letter later, shipped on at once on the
 * word "no need to restrict this feature" (decision 56, answer 7).
 */
const SHIPPED_ON = ['mailSendWiden', 'mailLater', 'sponsors', 'mailArchive', 'becomeSponsor'] as const

/** The sponsor ladder on the Become a sponsor page: on, the owner having read the shortened rows. */
const SPONSOR_LADDER = ['sponsorLadder'] as const

/** WS09, clubs as living listings: no switch of it is still off. */
const WS09 = [] as const

/** The new clubs directory and club pages: on, turned on with CLUB_PAGES_ON in functions/utils/clubs/pages.ts, in the same change. */
const CLUBS_PAGES = ['newClubs'] as const

/** A club's photos in the club editor (WS09 step 36): on, turned on with CLUB_PHOTOS_ON in the same change. */
const CLUB_PHOTOS = ['clubPhotos'] as const

/**
 * A seat holder's own photo on the Board page (decision 19): on, turned on with BOARD_PHOTOS_SELF_ON in
 * functions/utils/boardPhotos.ts, in the same change; test/unit/board-photos-switch.test.ts holds the two equal.
 */
const BOARD_PHOTOS = ['boardPhotosSelf'] as const

/**
 * The Board page's photos and short bios: on, turned on with BOARD_BIOS_ON in functions/utils/boardBios.ts in the
 * same change, with the owner's yes on Friday, December 4, 2026; test/unit/board-bios-switch.test.ts holds the two equal.
 */
const BOARD_BIOS = ['boardBios'] as const

/** Asking LCA to announce an event (WS16 part 3, change F): on, turned on with MAIL_ASK_ON in the same change. */
const ASK = ['mailAsk'] as const

/**
 * Site search (WS02 step 10): the Search button, the panel opened by it and by Ctrl K or ⌘K, the /search page, the
 * homepage box's "Search tournaments and clubs" and the phone masthead's magnifier. On, taken out of PHASE_0 in the same
 * change. Site only: GET /api/search has no switch and answers whether or not the site asks it.
 */
const SITE_SEARCH = ['siteSearch'] as const

/** The mail tools of checkpoint N (decision 107): on, turned on in a change of their own with MAIL_TOOLS_ON, and off the same way. */
const MAIL_TOOLS = ['mailTools'] as const

/** Group email's "Stop sending" in Send history: on. */
const GROUP_EMAIL_STOP = ['groupEmailStop'] as const
/** Pictures in a newsletter letter: on since their own switch-on change, with MAIL_PICTURES_ON. */
const LETTER_PICTURES = ['letterPictures'] as const

/** One mail page, part A (decisions 109 and 110): Your tools on My LCA, and the navigation bar's tool links giving way to My LCA; on, turned on together once the one Email page was built (the Requests tab shows only while mailAsk is on as well). */
const MAIL_ONE_PAGE = ['mailOnePage', 'mailRequestsTab'] as const

/**
 * Admin's "Add past members", the sign-in words for such an account and the "Finish your profile" step (decision 103):
 * on, turned on with MEMBER_IMPORT_ON in functions/utils/admin/switches.ts in the same change;
 * test/unit/admin-switches.test.ts holds the two equal.
 */
const MEMBER_IMPORT = ['memberImport'] as const

/** The newsletter's "Add people" taking 1,000 typed addresses where it took 200: on since it was added; the server takes 1,000 either way. */
const TYPED_LIMIT = ['mailExtrasThousand'] as const

/**
 * A parent switches to a child's page (decision 104): on, turned on with FAMILY_VIEW_ON in functions/utils/familyView.ts,
 * in the same change; test/unit/family-view-switch.test.ts holds the two equal.
 */
const FAMILY_VIEW = ['familyView'] as const

/**
 * A member's first and last name in two parts on the pages: Admin's "Names to check" and My Profile. On, turned on in
 * a change of its own, with NAME_PARTS_ON in functions/utils/admin/switches.ts; test/unit/admin-switches.test.ts holds
 * the two equal.
 */
const NAME_PARTS = ['nameParts'] as const

/**
 * The homepage's Clubs map, Champions honour roll and compact Membership bands (spec 5.7 to 5.9): off until the whole new
 * homepage is switched on. Site only, with no server constant.
 */
const HOME_BANDS_V2 = ['homeClubsV2', 'homeChampionsV2', 'homeMembershipV2'] as const

/** The new homepage (WS03 step 2): on, taken out of PHASE_0 in the same change; site only, with no server constant. */
const NEW_HOME = ['newHome'] as const

/** The "Seal Left" page header (decision 127): on, taken out of the off lists in the same change. Site only, with no server constant. */
const PAGE_HEADER_SEAL = ['pageHeaderSeal'] as const

/**
 * The finished WS01 and WS02 looks (decision 117): the new base look, the heritage look on its six pages and the new
 * navigation. On, taken out of PHASE_0 in the same change; site only, with no server constant.
 */
const LOOK_AND_NAV = ['newLook', 'themeHeritage', 'newNav'] as const

/** The sign-in library loaded after the first paint: off until it has been checked on a preview. Site only. */
const LAZY_AUTH = ['lazyAuth'] as const

/** The guided join and renew path at /join and /renew: turned on by hand on December 14. Site only. */
const JOIN_PATH = ['joinPath'] as const

/** The Donate dialog with amount buttons: on since its switch-on change. Site only. */
const DONATE_PRESETS = ['donatePresets'] as const

/** Questions parents ask on today's Scholastic page: turned on by hand on December 14. Site only. */
const PARENT_GUIDE = ['parentGuide'] as const

/**
 * The governance pages' tidy-up (design review item 13) and the "Next annual meeting" setting: on, turned on in a
 * change of its own with GOVERNANCE_TIDY_ON in functions/utils/siteSettingsSwitch.ts; test/unit/site-settings-switch.test.ts holds the two equal.
 */
const GOVERNANCE_TIDY = ['governanceTidy'] as const

/** The compact page header on a phone (no logo plate, one line of words, tighter padding): on, the owner having seen it. Site only. */
const PHONE_HEADER_COMPACT = ['phoneHeaderCompact'] as const

/** Serif page titles and larger text on a phone (work list entries W27 and W28): on, the owner having seen them. Site only, with no server constant. */
const TYPE_SWITCHES = ['serifTitles', 'largerText'] as const

/** The page of chess words in plain English at /glossary, its footer link and the links to it: on, declared and shipped. Site only. */
const GLOSSARY = ['glossary'] as const

/** The tidier news feed: on, declared and shipped. Site only. */
const NEWS_TIDY = ['newsTidy'] as const

/** The standard page header on a club's own page: on, declared and shipped. */
const CLUB_PAGE_HEADER = ['clubPageHeader'] as const

/** The club profile, the directory's rows to scan and its own map of the state (look and feel review changes 5, 10 and 11): on since December 21, 2026. Site only, with no server constant. */
const CLUB_REVIEW = ['clubProfile', 'clubCards', 'clubsOwnMap'] as const

/** The homepage's new Start here band (with the Run a tournament page) and News section: off until switched on by hand. Site only. */
const HOME_V2_PARTS = ['homeDoorsV2', 'homeNewsV2'] as const

/** The lighter homepage: not one of homeV2's parts, so homeV2 does not bring it on; on since the association chose it (December 14). */
const HOME_LIGHTER = ['homeLighter'] as const

/** The lighter homepage saying each thing once: on, checked on a preview. Site only, with no server constant. */
const HOME_ONCE = ['homeOnce'] as const
/** State champions as a page of its own: on since its pictures were approved. Site only, with no server constant. */
const CHAMPIONS_PAGE = ['championsPage'] as const
/** The News page as a lead card and a short list: declared off until its pictures are approved. Site only, with no server constant. */
const NEWS_LEAD = ['newsLeadCard'] as const
/** The Privacy page and its footer link: declared off until the owner turns it on. Site only, with no server constant. */
const PRIVACY_PAGE = ['privacyPage'] as const

describe('feature switches', () => {
  it.each(PRIVACY_PAGE)('%s exists, is a boolean, is declared off and is off', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(DECLARED_SWITCHES[key]).toBe(false)
    expect(FEATURES[key]).toBe(false)
  })

  it.each(NEWS_LEAD)('%s exists, is a boolean, is declared off and is off', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(DECLARED_SWITCHES[key]).toBe(false)
    expect(FEATURES[key]).toBe(false)
  })

  it.each(CHAMPIONS_PAGE)('%s exists, is a boolean, is declared on and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(DECLARED_SWITCHES[key]).toBe(true)
    expect(FEATURES[key]).toBe(true)
  })

  it.each(HOME_ONCE)('%s exists, is a boolean, is declared on, is on and is not one of homeV2\'s parts', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(DECLARED_SWITCHES[key]).toBe(true)
    expect(FEATURES[key]).toBe(true)
    expect(HOME_V2_PART_KEYS as readonly string[]).not.toContain(key)
  })

  it.each(HOME_LIGHTER)('%s exists, is a boolean and is on, declared and shipped, and homeV2 does not bring it on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(DECLARED_SWITCHES[key]).toBe(true)
    expect(FEATURES[key]).toBe(true)
    expect(FEATURES.homeV2).toBe(true)
    expect(HOME_V2_PART_KEYS as readonly string[]).not.toContain(key)
    // homeV2 neither brings it on nor takes it off: it stays as declared.
    expect(homeV2Parts({ ...DECLARED_SWITCHES, homeLighter: false, homeV2: true, newLook: true })[key]).toBe(false)
  })

  it.each(HOME_V2_PARTS)('%s exists, is a boolean, is declared off and comes on with homeV2', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    // Declared off; homeV2, which ships on, brings each part on with it (homeV2Parts).
    expect(DECLARED_SWITCHES[key]).toBe(false)
    expect(FEATURES[key]).toBe(FEATURES.homeV2)
  })

  it.each(DONATE_PRESETS)('%s exists, is a boolean, is declared on and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(DECLARED_SWITCHES[key]).toBe(true)
    expect(FEATURES[key]).toBe(true)
  })

  it.each(JOIN_PATH)('%s exists, is a boolean and is on', (key) => {
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(true)
  })

  it.each(GOVERNANCE_TIDY)('%s exists, is a boolean, is declared on and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(DECLARED_SWITCHES[key]).toBe(true)
    expect(FEATURES[key]).toBe(true)
  })

  it.each(PARENT_GUIDE)('%s exists, is a boolean, is declared on and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(DECLARED_SWITCHES[key]).toBe(true)
    expect(FEATURES[key]).toBe(true)
  })

  it.each(PHONE_HEADER_COMPACT)('%s exists, is a boolean and is declared on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(DECLARED_SWITCHES[key]).toBe(true)
    expect(FEATURES[key]).toBe(true)
  })

  it.each(TYPE_SWITCHES)('%s exists, is a boolean and is declared on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(DECLARED_SWITCHES[key]).toBe(true)
    expect(FEATURES[key]).toBe(true)
  })

  it.each(CLUB_PAGE_HEADER)('%s exists, is a boolean, is declared on and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(DECLARED_SWITCHES[key]).toBe(true)
    expect(FEATURES[key]).toBe(true)
  })

  it.each(CLUB_REVIEW)('%s exists, is a boolean, is declared on and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(DECLARED_SWITCHES[key]).toBe(true)
    expect(FEATURES[key]).toBe(true)
  })

  it.each(NEWS_TIDY)('%s exists, is a boolean, is declared on and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(DECLARED_SWITCHES[key]).toBe(true)
    expect(FEATURES[key]).toBe(true)
  })

  it.each(TAB_BAR_HOME)('%s exists, is a boolean and is declared on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(true)
  })

  it.each(TAB_BAR_HOME)('%s exists, is a boolean and is declared on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(true)
  })


  it.each(ORG_NEWS)('%s exists, is a boolean, is declared off and is off', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(DECLARED_SWITCHES[key]).toBe(false)
    expect(FEATURES[key]).toBe(false)
  })


  it.each(EVENT_ROW)('%s exists, is a boolean, is declared on and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(DECLARED_SWITCHES[key]).toBe(true)
    expect(FEATURES[key]).toBe(true)
  })


  it.each(GLOSSARY)('%s exists, is a boolean, is declared on and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(DECLARED_SWITCHES[key]).toBe(true)
    expect(FEATURES[key]).toBe(true)
  })

  it.each(LAZY_AUTH)('%s exists, is a boolean and is off', (key) => {
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(false)
  })

  it.each(HOME_TOP)('%s exists, is a boolean, is declared off and comes on with homeV2', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    // Declared off; homeV2, which ships on, brings each part on with it (homeV2Parts).
    expect(DECLARED_SWITCHES[key]).toBe(false)
    expect(FEATURES[key]).toBe(FEATURES.homeV2)
  })

  it.each(HOME_BANDS_V2)('%s exists, is a boolean, is declared off and comes on with homeV2', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    // Declared off; homeV2, which ships on, brings each part on with it (homeV2Parts).
    expect(DECLARED_SWITCHES[key]).toBe(false)
    expect(FEATURES[key]).toBe(FEATURES.homeV2)
  })

  it.each(PHASE_0)('%s exists, is a boolean and is off', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(false)
  })

  it.each(SPONSOR_LADDER)('%s exists, is a boolean and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(true)
  })

  it.each(EVENT_DAY_CARD)('%s exists, is a boolean and is off', (key) => {
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(false)
  })

  it.each(MEMBER_CARD_QR)('%s exists, is a boolean and is off', (key) => {
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(false)
  })

  it.each(MEMBERSHIP_CHOOSER)('%s exists, is a boolean and is on', (key) => {
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(true)
  })

  it.each(CLUBS_HEADER_PREVIEW)('%s exists, is a boolean, is declared on and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(DECLARED_SWITCHES[key]).toBe(true)
    expect(FEATURES[key]).toBe(true)
  })

  it.each(PAGE_HEADER_PHOTOS)('%s exists, is a boolean, is declared on and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(DECLARED_SWITCHES[key]).toBe(true)
    expect(FEATURES[key]).toBe(true)
  })

  it.each(CLUBS_STICKY_MAP)('%s exists, is a boolean, is declared on and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(DECLARED_SWITCHES[key]).toBe(true)
    expect(FEATURES[key]).toBe(true)
  })

  it.each(HOME_SIDE_PANEL)('%s exists, is a boolean, is declared off and comes on with homeV2', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    // Declared off; homeV2, which ships on, brings each part on with it (homeV2Parts).
    expect(DECLARED_SWITCHES[key]).toBe(false)
    expect(FEATURES[key]).toBe(FEATURES.homeV2)
  })

  it.each(SITE_SEARCH)('%s exists, is a boolean and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(DECLARED_SWITCHES[key]).toBe(true)
    expect(FEATURES[key]).toBe(true)
  })

  it.each(DASHBOARD_RAIL)('%s exists, is a boolean and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(true)
  })

  it.each(LOOK_AND_NAV)('%s exists, is a boolean and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(true)
  })

  it.each(WS08)('%s exists, is a boolean and is off', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(false)
  })

  it.each(WS16_TOURNAMENTS)('%s exists, is a boolean and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(true)
  })

  it.each(WS16)('%s exists, is a boolean and is off', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(false)
  })

  it.each(CLUBS_PAGES)('%s exists, is a boolean and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(true)
  })

  it.each(CLUB_PHOTOS)('%s exists, is a boolean and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(true)
  })

  it.each(BOARD_BIOS)('%s exists, is a boolean and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(true)
  })

  it.each(BOARD_PHOTOS)('%s exists, is a boolean and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(true)
  })

  it.each(ASK)('%s exists, is a boolean and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(true)
  })

  it.each(MAIL_TOOLS)('%s exists, is a boolean and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(true)
  })

  it.each(MAIL_ONE_PAGE)('%s exists, is a boolean and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(true)
  })

  it.each(GROUP_EMAIL_STOP)('%s exists, is a boolean and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(true)
  })

  it.each(LETTER_PICTURES)('%s exists, is a boolean and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(true)
  })

  it.each(NAME_PARTS)('%s exists, is a boolean and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(true)
  })

  it.each(NEW_HOME)('%s exists, is a boolean and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(true)
  })

  it.each(PAGE_HEADER_SEAL)('%s exists, is a boolean and is on', (key) => {
    expect(key in FEATURES).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(true)
  })

  it.each(MEMBER_IMPORT)('%s exists, is a boolean and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(true)
  })

  it.each(FAMILY_VIEW)('%s exists, is a boolean and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(true)
  })

  it.each(TYPED_LIMIT)('%s exists, is a boolean and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(true)
  })

  it.each(ROSTER_SHORT_NAMES)('%s exists, is a boolean and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(true)
  })

  it.each(SHIPPED_ON)('%s exists, is a boolean and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(true)
  })

  it.each(SHARED_LOOK)('%s exists, is a boolean, is declared on and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(DECLARED_SWITCHES[key]).toBe(true)
    expect(FEATURES[key]).toBe(true)
  })

  it.each(CALM_SURFACES)('%s exists, is a boolean, is declared on and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(DECLARED_SWITCHES[key]).toBe(true)
    expect(FEATURES[key]).toBe(true)
  })

  it.each(EVENT_SCOREBOARD)('%s exists, is a boolean, is declared on and is on', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(DECLARED_SWITCHES[key]).toBe(true)
    expect(FEATURES[key]).toBe(true)
  })

  // Only that they exist: these switches are turned on outside the redesign.
  it.each(EARLIER)('%s is still there and is a boolean', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
  })

  // A subset check, not an exact one: later work adds its own switches here.
  it('holds every earlier switch, every Phase 0 switch, WS08\'s, WS16\'s and WS09\'s, the Board page photo and bios switches, Add past members\', the mail tools\', the one mail page\'s, Group email\'s stop, the letter\'s pictures\' and the family view\'s', () => {
    expect(Object.keys(FEATURES)).toEqual(expect.arrayContaining([...EARLIER, ...PHASE_0, ...ROSTER_SHORT_NAMES, ...HOME_TOP, ...WS08, ...WS16, ...WS16_TOURNAMENTS, ...WS09, ...CLUBS_PAGES, ...CLUB_PHOTOS, ...BOARD_PHOTOS, ...BOARD_BIOS, ...GOVERNANCE_TIDY, ...SHIPPED_ON, ...SPONSOR_LADDER, ...TYPED_LIMIT, ...ASK, ...MAIL_TOOLS, ...MAIL_ONE_PAGE, ...GROUP_EMAIL_STOP, ...LETTER_PICTURES, ...MEMBER_IMPORT, ...FAMILY_VIEW, ...NAME_PARTS, ...LOOK_AND_NAV, ...SITE_SEARCH, ...DASHBOARD_RAIL, ...EVENT_DAY_CARD, ...MEMBER_CARD_QR, ...GLOSSARY, ...NEWS_TIDY, ...CLUB_PAGE_HEADER, ...CLUB_REVIEW, ...HOME_SIDE_PANEL, ...NEW_HOME, ...PAGE_HEADER_SEAL, ...JOIN_PATH, ...HOME_LIGHTER, ...PHONE_HEADER_COMPACT, ...CLUBS_STICKY_MAP, ...CLUBS_HEADER_PREVIEW, ...PAGE_HEADER_PHOTOS, ...CHAMPIONS_PAGE, ...TAB_BAR_HOME, ...ORG_NEWS, ...TYPE_SWITCHES, ...NEWS_LEAD, ...PRIVACY_PAGE]))
  })

  it('runs in node, the default test environment', () => {
    // Only files that ask for jsdom get a DOM; this one does not.
    expect(typeof window).toBe('undefined')
    expect(typeof document).toBe('undefined')
  })
})

// WS07: the live pages' switches start off. roundAlerts is held by WS05's case.
describe('the live pages\' switches', () => {
  it.each(['newLive', 'publishRounds', 'resultReports', 'followerAlerts', 'hallTvPolish', 'gpSeries'] as const)('%s exists, is a boolean and is off', (key) => {
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(FEATURES[key]).toBe(false)
  })
})
