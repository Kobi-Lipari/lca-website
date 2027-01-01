// test/unit/base-components-scope.test.ts
//
// Where the base components of WS01 step 26 are drawn: only on the fixture
// page, which exists only in the accessibility test build, so no page a
// visitor sees changes (the step's acceptance criterion 7).
//
// - FilterChip and DateBlock are imported by the fixture page and by nothing
//   else under src, however the import is written (by alias, by relative
//   path or lazily), and ScrollPanel by the fixture page and, since WS02
//   step 6, the Menu sheet, whose list scrolls inside it.
// - The list of statuses and their words is read by StatusBadge and the
//   fixture page only.
// - Only the fixture page draws StatusBadge's status path, only the fixture
//   page, the new header of WS02 step 5, the Menu sheet of WS02 step 6, the
//   new footer of WS02 step 8 and the fee notice of WS08 step 10 draw the
//   Button's gold variant (with the two email choice pages of WS16 step 5,
//   Admin's member delete window of decision 95 and the Page not found
//   page the chrome design review that followed decision 118 asked for),
//   and no caller gives StatusDot a label.
// - ADMIN_SCROLL, which ScrollPanel generalises, keeps its value and its
//   ten uses in nine admin files, none of which moves to the panel yet (that
//   is WS06's and WS08's, as REDESIGN_STATUS.md records).
//
// A later workstream that draws one of these on a page changes the list here
// in the same change, so each new place is a decision someone made: since
// WS09 step 22 the new club page's events draw DateBlock and a status tag
// (src/areas/clubs/components/ClubEvents.tsx), whose words
// src/areas/clubs/clubPageRows.ts reads, behind newClubs with newLook.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '../..')
const FIXTURE = 'src/pages/fixtures/ScopeFixturePage.tsx'
/** The new club page's events, which draw DateBlock and a status tag (WS09 step 22). */
const CLUB_EVENTS = 'src/areas/clubs/components/ClubEvents.tsx'

/** Every source file under a folder, as a path from the repository root. */
function sourceFiles(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    const full = join(ROOT, dir, name)
    const rel = relative(ROOT, full)
    return statSync(full).isDirectory() ? sourceFiles(rel) : /\.(tsx?|jsx?|mjs)$/.test(name) ? [rel] : []
  })
}

const SRC = sourceFiles('src')
const text = new Map(SRC.map((f) => [f, readFileSync(join(ROOT, f), 'utf8')]))

/** The files that import a module by any path that ends in its name: '@/…', a relative path, or import(). */
function importersOf(moduleName: string): string[] {
  const spec = new RegExp(`(?:from\\s*|import\\s*\\(\\s*|import\\s+)['"][^'"]*/${moduleName}(?:\\.tsx?)?['"]`)
  return SRC.filter((f) => spec.test(text.get(f)!)).sort()
}

/** The files whose code holds a match, comments left out. */
function drawnIn(pattern: RegExp): string[] {
  return SRC.filter((f) => pattern.test(text.get(f)!.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''))).sort()
}

describe('the new components are drawn on the fixture page only', () => {
  it.each(['filter-chip', 'DateBlock'])('%s is imported by the fixture page, and DateBlock by the new club page\'s events too, and nothing else under src', (name) => {
    // Moved at WS09 step 28: the Suggest an update sheet draws its six choices as filter chips.
    // Moved at WS09 step 30: the switch of Suggest a club and Start a club is two filter chips.
    // Moved at WS09 step 31: the four answers of Ask to be its named rep are filter chips too.
    // Moved at WS09 step 34: the Clubs directory's filters are filter chips, drawn only with newClubs and newLook on.
    // Moved at WS03 step 2: the new homepage's hero and its upcoming rows each draw a date tile, drawn only with newHome and newLook on.
    // Moved at WS14: the governance search's year chips (with their counts) are filter chips, drawn only with newAbout on.
    // Moved at WS08: the TD console's check-in stage draws its filters as filter chips, drawn only with tdConsole on.
    // Moved at WS02 step 10: the /search page's group chips are filter chips, drawn only with siteSearch on.
    // Moved at WS04 step 3: the new Tournaments page's list rows draw a date tile, and its tab and view switchers are filter chips, drawn only with newTournaments on.
    // WS15: My games' filters with their counts and a guardian's Everyone and per-child chips, drawn only with scanner2 on.
    // Moved at WS15: the scanner review's move filters (All moves · Needs a look · Fixed automatically · You checked), drawn only with scanner2 on.
    // Moved at WS04 step 3: the new Tournaments page's list rows draw a date tile, and its tab and view switchers are filter chips, drawn only with newTournaments on.
    // Moved at WS10: the News page's category chips and From switch, and the results index's year and State Championship chips, are filter chips, drawn only with newNews on.
    // Moved at WS04 step 3: the new Tournaments page's list rows draw a date tile, and its tab and view switchers are filter chips, drawn only with newTournaments on.
    // The Registration tab's check-in list draws its All / Not here / Here filters as chips, only with checkInList on.
    // My LCA's Home lists LCA's next tournaments for someone with no entry coming up, each with its date tile.
    expect(importersOf(name)).toEqual(name === 'DateBlock' ? [CLUB_EVENTS, 'src/components/dashboard/rail/NextTournaments.tsx', 'src/areas/events/components/ScholasticParents.tsx', 'src/areas/events/components/discovery/ListView.tsx', 'src/components/EventRow.tsx', 'src/components/home/HomeHero.tsx', 'src/components/home/UpcomingList.tsx', FIXTURE].sort() : ['src/areas/admin/components/NeedsAttentionQueue.tsx', 'src/areas/clubs/components/ClubFilters.tsx', 'src/areas/clubs/components/RepRequestSheet.tsx', 'src/areas/clubs/components/SuggestClubForm.tsx', 'src/areas/clubs/components/SuggestUpdateSheet.tsx', 'src/areas/events/components/CategoryChips.tsx', 'src/areas/events/components/HonorRollByBand.tsx', 'src/areas/events/components/discovery/ViewSwitcher.tsx', 'src/areas/events/components/SourceFilter.tsx', 'src/pages/ResultsPage.tsx', 'src/areas/governance/components/GovernanceSearch.tsx', 'src/areas/live/components/ColumnChooser.tsx', 'src/areas/live/components/RoundTabs.tsx', 'src/areas/live/components/SectionChips.tsx', 'src/areas/scanner/components/MoveList.tsx', 'src/areas/scanner/components/MyGamesView.tsx', 'src/areas/workspace/components/CheckInStage.tsx', 'src/pages/SearchPage.tsx', 'src/pages/TournamentStandingsPage.tsx', 'src/pages/tournamentManage/CheckInList.tsx', FIXTURE].sort())
  })

  it('ScrollPanel is imported by the fixture page, the Menu sheet and the club editor, and nothing else under src', () => {
    // WS02 step 6's sheet scrolls its list inside the panel (decision D16), its first place off the fixture page.
    // WS09 step 7's club editor scrolls its form inside it, drawn only with clubKeepers on.
    // WS08's setup checklist scrolls a long step inside it, drawn only with tdConsole on.
    // WS02 step 10's search panel scrolls its results inside it, drawn only with siteSearch on.
    // WS15: the scanner review's zoomed photo and its fix sheet on a phone scroll inside it, drawn only with scanner2 on.
    // WS15: the read-only game's moves (a shared game's page), drawn only with scanner2 on.
    expect(importersOf('ScrollPanel')).toEqual(['src/areas/clubs/components/ClubEditor.tsx', 'src/areas/scanner/components/GameViewer.tsx', 'src/areas/scanner/components/PhotoPane.tsx', 'src/areas/scanner/components/ReviewPanes.tsx', 'src/areas/workspace/components/SetupChecklist.tsx', 'src/components/layout/MobileMenu.tsx', 'src/components/search/SearchCombobox.tsx', FIXTURE].sort())
  })

  it('the statuses and their words are read by StatusBadge, the fixture page and the new club page\'s rows only', () => {
    expect(importersOf('badgeStatus')).toEqual(['src/areas/clubs/clubPageRows.ts', 'src/areas/events/scholasticEvents.ts', 'src/components/StatusBadge.tsx', FIXTURE].sort())
  })

  it('only the fixture page and the new club page\'s events draw a status tag', () => {
    // WS03 step 2: the new homepage's upcoming rows draw a tag each (LCA or Partner, and how full), drawn only with newHome and newLook on.
    // WS04 step 3: the new Tournaments page's rows and preview draw one each, drawn only with newTournaments on.
    // WS02 step 10: a search result's tag (Registration open, Opens soon, Partner event), drawn only with siteSearch on.
    // The event page's register card draws one at its head, drawn only with eventRegister on.
    // The event lists' Cancelled tag (the cancelEvent switch) is one component, src/components/CancelledTag.tsx.
    expect(drawnIn(/<StatusBadge\b[^>]*\bstatus=/)).toEqual([CLUB_EVENTS, 'src/components/CancelledTag.tsx', 'src/areas/events/components/ScholasticEventRows.tsx', 'src/areas/events/components/ScholasticParents.tsx', 'src/areas/events/components/discovery/EventStatus.tsx', 'src/areas/events/components/event/RegisterLead.tsx', 'src/components/home/UpcomingList.tsx', 'src/components/search/SearchResults.tsx', FIXTURE].sort())
  })

  it('only the fixture page, the new header, the Menu sheet, the new footer, the fee notice, the two email choice pages, the member delete window and the Page not found page draw the gold Button', () => {
    // WS02 step 5's header draws Join LCA and Renew as the gold Button, its first place off the fixture page, WS02 step 6's sheet does the same,
    // and so does WS02 step 8's new footer, in its brand block, and WS08 step 10's fee notice, for G1's ask for a payout account.
    // WS16 step 5's two pages a member's link opens draw their one action, Unsubscribe and Save my choices, as the gold Button too.
    // Admin's member delete window (decision 95) draws its one action, Delete member, as the gold Button.
    // (The Page not found page's Home, the Run a tournament page's Open My LCA and the sponsor page's Contact LCA buttons are the navy Do role since the button roles, so those three files left this list.)
    // The Page not found page, drawn only with the chrome on, drew Home as the gold Button (the chrome design review that followed decision 118); its drawing is in NotFoundBody, which the event page shares for an event with no event.
    // WS03 step 2: the new homepage's hero and its membership band draw their one action as the gold Button, drawn only with newHome and newLook on.
    // Decision 126 step 3: the rail's Membership panel draws Join LCA and Renew membership as the gold Button, drawn only with dashboardRail on.
    // WS15: the finish card's Done, My games' Scan a sheet and its Try again, and Edit game details' Save details are the gold Button, drawn only with scanner2 on.
    // WS15: the scanner review's fix panel draws Confirm and Check the first one, and its failure card Try again, as the gold Button, drawn only with scanner2 on.
    // WS15: the new scanner's capture draws its one action as the gold Button (Log in to scan, Join LCA or Renew, Take a photo, Use this photo, Retake on a blurry photo,
    // Scan this sheet, and Scan the next sheet on the job card), drawn only with scanner2 on.
    // The Run a tournament page draws its one action, Open My LCA, as the gold Button.
    // The guided join and renew path draws Start, Continue, Continue to payment and Sign in as the gold Button, drawn only with joinPath on.
    // The navy header and footer family's header (navyFamily, option 1B) draws Join LCA and Renew as the gold Button, as the new header does.
    // The Membership page's one button under the chooser (membershipChooser) draws "Join as" the chosen tier as the gold Button, drawn only with membershipChooser on.
    // The shared event row (eventRow) draws an LCA event's one action as the gold Button, drawn only with eventRow on.
    // A parent's Scholastic purchase for a child draws its one action as the gold Button.
    expect(drawnIn(/\bvariant=(?:"gold"|'gold'|\{\s*['"]gold['"]\s*\})/)).toEqual(
      // WS08: the console's next-step strip and the setup checklist draw their one action as the gold Button, drawn only with tdConsole on.
      ['src/areas/admin/components/FeeNotice.tsx', 'src/areas/admin/components/MemberDeleteDialog.tsx', 'src/areas/events/components/discovery/PreviewPane.tsx', 'src/areas/events/components/discovery/RowDetails.tsx', 'src/areas/households/components/ChildScholasticBuy.tsx', 'src/areas/scanner/components/CaptureStates.tsx', 'src/areas/scanner/components/CaptureStep.tsx', 'src/areas/scanner/components/CornerCheck.tsx', 'src/areas/scanner/components/EditGameDetails.tsx', 'src/areas/scanner/components/FinishCard.tsx', 'src/areas/scanner/components/FixPanel.tsx', 'src/areas/scanner/components/JobCard.tsx', 'src/areas/scanner/components/MyGamesView.tsx', 'src/areas/scanner/components/NewScanner.tsx', 'src/areas/scanner/components/ReviewPanes.tsx', 'src/areas/workspace/components/NextStepStrip.tsx', 'src/areas/workspace/components/SetupChecklist.tsx', 'src/components/dashboard/rail/MembershipPanel.tsx', 'src/components/EventRow.tsx', 'src/components/home/HomeHero.tsx', 'src/components/home/MembershipBand.tsx', 'src/components/layout/FamilyHeader.tsx', 'src/components/layout/MobileMenu.tsx', 'src/components/layout/SiteFooter.tsx', 'src/components/layout/SiteHeader.tsx', 'src/pages/EmailPreferencesPage.tsx', 'src/pages/EmailUnsubscribePage.tsx', 'src/pages/HouseholdCheckoutPage.tsx', 'src/pages/JoinPathPage.tsx', 'src/pages/MembershipPage.tsx', 'src/pages/MyGamesPage.tsx', FIXTURE].sort(),
    )
  })

  it('no caller gives StatusDot a label yet, so its one page caller shows its state\'s words', () => {
    expect(drawnIn(/<StatusDot\b[^>]*\blabel=/)).toEqual([])
    // The Tournaments page's list is the Calendar view's AgendaList since the List view went (decision 116).
    expect(drawnIn(/<StatusDot\b/)).toEqual(['src/areas/events/components/AgendaList.tsx', FIXTURE].sort())
    // HomePage drew a StatusDot of its own, not the shared one (see Follow-ups, "HomePage's own StatusDot (step 26)").
    // Decision 119 takes the dots out of the homepage's preview rows, so it draws neither.
    expect(text.get('src/pages/HomePage.tsx')).not.toMatch(/\bStatusDot\b/)
  })

  it('the fixture page is loaded only by the accessibility test build\'s route', () => {
    expect(importersOf('ScopeFixturePage')).toEqual(['src/App.tsx'])
    expect(text.get('src/App.tsx')).toMatch(/import\.meta\.env\.MODE === 'a11y'\s*\n?\s*\? lazy\(\(\) => import\('@\/pages\/fixtures\/ScopeFixturePage'\)/)
  })
})

describe('ADMIN_SCROLL stays as it was', () => {
  it('keeps its value, and its ten uses in nine admin files, none moved to ScrollPanel yet', () => {
    expect(text.get('src/lib/brand.ts')).toContain("export const ADMIN_SCROLL = 'max-h-[70vh] overflow-auto overscroll-contain'")
    const uses = SRC.filter((f) => f !== 'src/lib/brand.ts' && f !== 'src/components/ScrollPanel.tsx').flatMap((f) =>
      [...text.get(f)!.matchAll(/\bADMIN_SCROLL\b/g)].length > 1 ? [[f, [...text.get(f)!.matchAll(/\bADMIN_SCROLL\b/g)].length - 1] as const] : [],
    )
    expect(Object.fromEntries(uses)).toEqual({
      'src/areas/admin/components/AuditLogPanel.tsx': 1,
      'src/areas/admin/components/BoardSeatsPanel.tsx': 1,
      'src/areas/admin/components/ChampionsPanel.tsx': 1,
      'src/areas/admin/components/MembersTable.tsx': 1,
      'src/areas/admin/components/PostsPanel.tsx': 1,
      'src/areas/admin/components/TournamentList.tsx': 2,
      'src/pages/AdminEmailPage.tsx': 1,
      'src/pages/AdminPage.tsx': 1,
      'src/pages/AdminSupportPage.tsx': 1,
    })
  })
})
