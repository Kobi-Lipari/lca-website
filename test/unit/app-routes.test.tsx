// @vitest-environment jsdom
//
// Every page in src/App.tsx past the home page is loaded with
// lazy(() => import('@/pages/X').then(m => ({ default: m.X }))). A module
// that moved, or an export that was renamed, only fails when someone opens
// that page. This loads each lazy target the way the route does and checks
// the named export is a component, so a missed rename fails here instead.
// One lazy target is not a page: the heritage pages' layout route,
// src/layouts/HeritageLayout.tsx, loaded the same way.
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))

const ROOT = resolve(__dirname, '../..')
const APP = readFileSync(join(ROOT, 'src/App.tsx'), 'utf8')

const LAZY = /lazy\(\s*\(\)\s*=>\s*import\(\s*'([^']+)'\s*\)\.then\(\s*\(?m\)?\s*=>\s*\(\{\s*default:\s*m\.(\w+)\s*\}\)\s*\)\s*\)/g
const routes = [...APP.matchAll(LAZY)].map((m) => ({ specifier: m[1], name: m[2] }))

/** The file a '@/...' specifier names, as the build resolves it. */
const fileFor = (specifier: string) => join(ROOT, specifier.replace(/^@\//, 'src/')) + '.tsx'

/** The accessibility test build's fixture page, the one lazy page outside src/pages itself. */
const FIXTURE = '@/pages/fixtures/ScopeFixturePage'
/** The heritage pages' layout route, the one lazy target that is not a page. */
const LAYOUT = '@/layouts/HeritageLayout'

describe('every lazy route in src/App.tsx resolves', () => {
  it('reads each lazy() call in App.tsx', () => {
    // A lazy() call in another shape would be missed, so the counts must agree.
    expect(routes.length).toBe((APP.match(/\blazy\(/g) ?? []).length)
    const pages = routes.filter((r) => r.specifier !== FIXTURE && r.specifier !== LAYOUT)
    // 42 since WS09 step 27: src/pages/ClubReplyPage.tsx, the Reply through LCA page, is the 42nd.
    // 43 since WS09 step 30: src/pages/SuggestClubPage.tsx, Suggest a club and Start a club, is the 43rd.
    // 44 since WS09 step 33: src/pages/ClubsIndexPage.tsx, the page that chooses the Clubs directory or today's Clubs page, is the 44th.
    // 45 with Add past members (decision 103): src/pages/FinishProfilePage.tsx, "Finish your profile", is the 45th.
    // 46 since decision 104: src/pages/FamilyMemberPage.tsx, a child's page, is the 46th.
    // 48 with the one Email page (mailOnePage): src/pages/AdminMailPage.tsx is the 47th, and AdminEmailPage.tsx's people form the 48th.
    // 47 since the letter to chosen people moved onto the Email page's Write tab: its old address is sent on there, with no page of its own.
    // 48 with the asker's view of the one Email page (mailOnePage and mailAsk): src/pages/AnnounceAskPage.tsx is the 48th.
    // 49 with the Page not found page (the chrome design review that followed decision 118): src/pages/NotFoundPage.tsx, drawn at any unknown address with the chrome on.
    // 50 with WS02 step 10: src/pages/SearchPage.tsx, /search, behind siteSearch.
    // 55 with WS15's five pages behind scanner2: My games, the game review, the shared game and the kit's two pages (GameReviewPage, MyGamesPage, ScannerKitPage, ScannerKitPrintPage, SharedGamePage).
    // 57 with the new News page and the results index (newNews, WS10).
    // 58 with the Champions tab's page behind aboutChampions (AboutChampionsPage).
    // 59 with the member's card page behind eventDayCard: src/pages/MyCardPage.tsx, /dashboard/card.
    // 61 with WS07: src/pages/TournamentStandingsPage.tsx and src/pages/TournamentTvPage.tsx, behind newLive.
    // 66 with the new Membership page, the Give page and its thank-you page (newMembership, WS12), the partner listing's page (WS04) and the Grand Prix standings page behind gpSeries: src/pages/SeriesStandingsPage.tsx, /series/:id.
    // 68 with the household checkout (WS06): src/pages/HouseholdCheckoutPage.tsx, /tournaments/:id/register, behind householdCheckout, and the admin's src/pages/AdminHouseholdOrdersPage.tsx, /admin/household-orders.
    // 69 with the Run a tournament page: src/pages/RunTournamentPage.tsx, /run-a-tournament, a public page.
    // 71 with the guided join and renew path behind joinPath: src/pages/JoinPathPage.tsx's JoinPage (/join) and RenewPage (/renew).
    // 72 with Admin's Site settings page: src/pages/AdminSiteSettingsPage.tsx, /admin/site-settings, behind siteSettings.
    // 73 with the admin's Card payments to check page: src/pages/AdminPaymentsPage.tsx, /admin/payments.
    // 74 with the glossary: src/pages/GlossaryPage.tsx, /glossary, behind glossary.
    // 75 with the mail archive: src/pages/AdminMailArchivePage.tsx, /admin/mail-archive, behind mailArchive.
    // 76 with the Become a sponsor page: src/pages/BecomeSponsorPage.tsx, /sponsor, behind becomeSponsor.
    // 77 with Admin's Sponsors page: src/pages/AdminSponsorsPage.tsx, /admin/sponsors, behind sponsors.
    // 78 with Site photos: src/pages/AdminSitePhotosPage.tsx, /admin/site-photos, behind sitePhotos.
    // 79 with the board's Member list: src/pages/BoardMembersPage.tsx, /board/members.
    // 80 with the Money page: src/pages/AdminMoneyPage.tsx, /admin/money.
    // 81 with Our history: src/pages/HistoryPage.tsx, /history.
    // 82 with The longer history: src/pages/LongerHistoryPage.tsx, /history/longer.
    // 84 with the Records page and one record's page, both in src/pages/RecordsPage.tsx: /about/records and /about/records/:id, behind recordsPage.
    expect(pages.length).toBe(84)
    for (const r of pages) expect(r.specifier, r.name).toMatch(/^@\/pages\/\w+$/)
    // The fixture page is loaded only in that build (see feature-overrides.test.ts).
    expect(routes.filter((r) => r.specifier === FIXTURE)).toEqual([{ specifier: FIXTURE, name: 'ScopeFixturePage' }])
    // The layout is loaded once, and nothing else is loaded from src/layouts.
    expect(routes.filter((r) => r.specifier.startsWith('@/layouts/'))).toEqual([{ specifier: LAYOUT, name: 'HeritageLayout' }])
  })

  it.each(routes.map((r) => [r.specifier, r.name]))('%s exports %s', async (specifier, name) => {
    const mod = (await import(/* @vite-ignore */ fileFor(specifier))) as Record<string, unknown>
    expect(typeof mod[name], `${specifier} has no export named ${name}`).toBe('function')
  }, 30_000)
})
