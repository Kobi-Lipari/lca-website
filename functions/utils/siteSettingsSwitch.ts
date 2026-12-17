// functions/utils/siteSettingsSwitch.ts
//
// The server halves of three switches in src/lib/features.ts that the functions cannot read: siteSettings (Admin's
// Site settings page), and eventDayCard and tdConsole, which the settings need to know before the event-day card or
// the live pages can be turned on. Constants and their comments, and nothing else; this file imports nothing.
// test/unit/site-settings-switch.test.ts holds each equal to its switch.
//
// Each caller (functions/utils/siteSettings.ts and the settings' routes) reads them inside a function, at each call,
// never copied into a variable of its own module, so a test can turn one on through a getter on the mocked module.

/**
 * Set: Admin's Site settings page and its routes (GET and PATCH /api/admin/site-settings, GET /api/site-settings),
 * and the server reading the settings at runtime. Unset, the routes answer 404 before anything else and every setting
 * runs as its build switch says. Turned on with siteSettings in src/lib/features.ts, in the same change;
 * test/unit/site-settings-switch.test.ts holds the two equal.
 */
export const SITE_SETTINGS_ON = true

/**
 * The build switch of the Results button setting on the new Tournaments page: set, so Admin's Site settings can turn
 * the button on once there are results to show. The setting itself starts off. The page that draws the button is
 * behind newTournaments in src/lib/features.ts.
 */
export const TOURNAMENT_RESULTS_ON = true

/**
 * The server's copy of eventDayCard in src/lib/features.ts, which has no other: the event-day card's build switch.
 * test/unit/site-settings-switch.test.ts holds the two equal.
 */
export const EVENT_DAY_CARD_ON = false

/**
 * The server's copy of tdConsole in src/lib/features.ts, which has no other: the director console's build switch,
 * which the live pages need first. test/unit/site-settings-switch.test.ts holds the two equal.
 */
export const TD_CONSOLE_ON = false

/**
 * The server's copy of governanceTidy in src/lib/features.ts: the "Next annual meeting" setting on Admin's Site
 * settings page and the answer GET /api/site-settings gives for it. Unset, the admin route answers 404, the public
 * answer leaves the setting out and nothing reads its row. test/unit/site-settings-switch.test.ts holds the two equal.
 */
export const GOVERNANCE_TIDY_ON = true

/**
 * The server's copy of sponsors in src/lib/features.ts: the "Sponsors" group on Admin's Site settings page (GET and PUT
 * /api/admin/site-settings/sponsors) and the sponsors part of the answer GET /api/site-settings gives. Unset, the admin
 * route answers 404, the public answer carries no sponsors and nothing reads the row. test/unit/site-settings-switch.test.ts
 * holds the two equal.
 */
export const SPONSORS_ON = true

/**
 * The server's copy of sitePhotos in src/lib/features.ts: Admin's Site photos page and its routes (GET and PUT
 * /api/admin/site-photos, POST and DELETE /api/admin/site-photos/files), the public answer GET /api/site-photos and the
 * pictures GET /api/site-photos/<file>, and the home page's preload of the chosen photo. Unset, every one of them answers
 * 404 before anything else, nothing reads a row and every page draws its built-in picture. test/unit/site-settings-switch.test.ts
 * holds the two equal.
 */
export const SITE_PHOTOS_ON = false
