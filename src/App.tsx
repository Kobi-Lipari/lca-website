// src/App.tsx
import { lazy, Suspense, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { Navigate, Route, Routes, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { KeepQuery } from '@/areas/admin/mail/KeepQuery'
import { WRITE_PEOPLE_PATH } from '@/areas/admin/mail/mailTabs'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute'
import { ADMIN_PANEL_ROLES, WORKSPACE_ROLES } from '@/areas/admin/roles'
import { BottomDock, DockProvider } from '@/components/layout/BottomDock'
import { ErrorBoundary } from '@/components/errors/ErrorBoundary'
import { Footer } from '@/components/layout/Footer'
import { DonateOnAddress, DONATE_QUERY } from '@/components/DonateOnAddress'
import { PagePlaceholder } from '@/components/layout/PagePlaceholder'
import { Navbar } from '@/components/layout/Navbar'
import { AdminBar } from '@/components/layout/AdminBar'
import { useAdminFrame } from '@/components/layout/adminFrame'
import { HomePage } from '@/pages/HomePage'
import { AnnouncementBanner } from '@/components/AnnouncementBanner'
import { ImpersonationBanner } from '@/components/ImpersonationBanner'
import { FamilyViewBanner } from '@/areas/households/components/FamilyViewBanner'
import { PasswordRecoveryRedirect } from '@/components/auth/PasswordRecoveryRedirect'
import { RouteFocus } from '@/components/RouteFocus'
import { TypeSwitches } from '@/components/TypeSwitches'
import { FEATURES } from '@/lib/features'
import { chromeOn } from '@/lib/nav'
import { clubPagesOn } from '@/areas/clubs/switches'
import { SeatSecondStepNotice } from '@/components/SeatSecondStepNotice'
const AboutPage = lazy(() => import('@/pages/AboutPage').then(m => ({ default: m.AboutPage })))
const AnnualMeetingPage = lazy(() => import('@/pages/AnnualMeetingPage').then(m => ({ default: m.AnnualMeetingPage })))
const AdminClubPage = lazy(() => import('@/pages/AdminClubPage').then(m => ({ default: m.AdminClubPage })))
const AdminPage = lazy(() => import('@/pages/AdminPage').then(m => ({ default: m.AdminPage })))
const AdminNewsletterPage = lazy(() => import('@/pages/AdminNewsletterPage').then(m => ({ default: m.AdminNewsletterPage })))
const AdminMoneyPage = lazy(() => import('@/pages/AdminMoneyPage').then(m => ({ default: m.AdminMoneyPage })))
const AdminSponsorsPage = lazy(() => import('@/pages/AdminSponsorsPage').then(m => ({ default: m.AdminSponsorsPage })))
const AdminMailArchivePage = lazy(() => import('@/pages/AdminMailArchivePage').then(m => ({ default: m.AdminMailArchivePage })))
const AdminMailPage = lazy(() => import('@/pages/AdminMailPage').then(m => ({ default: m.AdminMailPage })))
const BoardInboxPage = lazy(() => import('@/pages/BoardInboxPage').then(m => ({ default: m.BoardInboxPage })))
const BoardMembersPage = lazy(() => import('@/pages/BoardMembersPage').then(m => ({ default: m.BoardMembersPage })))
const BoardPage = lazy(() => import('@/pages/BoardPage').then(m => ({ default: m.BoardPage })))
const HistoryPage = lazy(() => import('@/pages/HistoryPage').then(m => ({ default: m.HistoryPage })))
const LongerHistoryPage = lazy(() => import('@/pages/LongerHistoryPage').then(m => ({ default: m.LongerHistoryPage })))
const AboutChampionsPage = lazy(() => import('@/pages/AboutChampionsPage').then(m => ({ default: m.AboutChampionsPage })))
const ChampionsPage = lazy(() => import('@/pages/ChampionsPage').then(m => ({ default: m.ChampionsPage })))
const BylawsPage = lazy(() => import('@/pages/BylawsPage').then(m => ({ default: m.BylawsPage })))
const ClubDetailPage = lazy(() => import('@/pages/ClubDetailPage').then(m => ({ default: m.ClubDetailPage })))
const ClubListingPage = lazy(() => import('@/pages/ClubListingPage').then(m => ({ default: m.ClubListingPage })))
const ClubConfirmPage = lazy(() => import('@/pages/ClubConfirmPage').then(m => ({ default: m.ClubConfirmPage })))
const ClubReplyPage = lazy(() => import('@/pages/ClubReplyPage').then(m => ({ default: m.ClubReplyPage })))
const ClubsPage = lazy(() => import('@/pages/ClubsPage').then(m => ({ default: m.ClubsPage })))
const ClubsIndexPage = lazy(() => import('@/pages/ClubsIndexPage').then(m => ({ default: m.ClubsIndexPage })))
const ContactPage = lazy(() => import('@/pages/ContactPage').then(m => ({ default: m.ContactPage })))
const BecomeSponsorPage = lazy(() => import('@/pages/BecomeSponsorPage').then(m => ({ default: m.BecomeSponsorPage })))
const GlossaryPage = lazy(() => import('@/pages/GlossaryPage').then(m => ({ default: m.GlossaryPage })))
const JoinPage = lazy(() => import('@/pages/JoinPathPage').then(m => ({ default: m.JoinPage })))
const RenewPage = lazy(() => import('@/pages/JoinPathPage').then(m => ({ default: m.RenewPage })))
const DashboardPage = lazy(() => import('@/pages/DashboardPage').then(m => ({ default: m.DashboardPage })))
const AccountSecurityPage = lazy(() => import('@/pages/AccountSecurityPage').then(m => ({ default: m.AccountSecurityPage })))
const GivePage = lazy(() => import('@/pages/GivePage').then(m => ({ default: m.GivePage })))
const GiveThanksPage = lazy(() => import('@/pages/GiveThanksPage').then(m => ({ default: m.GiveThanksPage })))
const DonationSuccessPage = lazy(() => import('@/pages/DonationSuccessPage').then(m => ({ default: m.DonationSuccessPage })))
const EmailPreferencesPage = lazy(() => import('@/pages/EmailPreferencesPage').then(m => ({ default: m.EmailPreferencesPage })))
const EmailUnsubscribePage = lazy(() => import('@/pages/EmailUnsubscribePage').then(m => ({ default: m.EmailUnsubscribePage })))
const FamilyMemberPage = lazy(() => import('@/pages/FamilyMemberPage').then(m => ({ default: m.FamilyMemberPage })))
const ForgotPasswordPage = lazy(() => import('@/pages/ForgotPasswordPage').then(m => ({ default: m.ForgotPasswordPage })))
const LoginPage = lazy(() => import('@/pages/LoginPage').then(m => ({ default: m.LoginPage })))
const ManageClubPage = lazy(() => import('@/pages/ManageClubPage').then(m => ({ default: m.ManageClubPage })))
const MembershipPage = lazy(() => import('@/pages/MembershipPage').then(m => ({ default: m.MembershipPage })))
const NewMembershipPage = lazy(() => import('@/pages/NewMembershipPage').then(m => ({ default: m.NewMembershipPage })))
const MembershipSuccessPage = lazy(() => import('@/pages/MembershipSuccessPage').then(m => ({ default: m.MembershipSuccessPage })))
const RecordsPage = lazy(() => import('@/pages/RecordsPage').then(m => ({ default: m.RecordsPage })))
const RecordPage = lazy(() => import('@/pages/RecordsPage').then(m => ({ default: m.RecordPage })))
const MinutesPage = lazy(() => import('@/pages/MinutesPage').then(m => ({ default: m.MinutesPage })))
const NewsPage = lazy(() => import('@/pages/NewsPage').then(m => ({ default: m.NewsPage })))
const NewsFeedPage = lazy(() => import('@/pages/NewsFeedPage').then(m => ({ default: m.NewsFeedPage })))
const ResultsPage = lazy(() => import('@/pages/ResultsPage').then(m => ({ default: m.ResultsPage })))
const NewsPostPage = lazy(() => import('@/pages/NewsPostPage').then(m => ({ default: m.NewsPostPage })))
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage').then(m => ({ default: m.NotFoundPage })))
const GameReviewPage = lazy(() => import('@/pages/GameReviewPage').then(m => ({ default: m.GameReviewPage })))
const MyCardPage = lazy(() => import('@/pages/MyCardPage').then(m => ({ default: m.MyCardPage })))
const MyGamesPage = lazy(() => import('@/pages/MyGamesPage').then(m => ({ default: m.MyGamesPage })))
const ScannerKitPage = lazy(() => import('@/pages/ScannerKitPage').then(m => ({ default: m.ScannerKitPage })))
const ScannerKitPrintPage = lazy(() => import('@/pages/ScannerKitPrintPage').then(m => ({ default: m.ScannerKitPrintPage })))
const SharedGamePage = lazy(() => import('@/pages/SharedGamePage').then(m => ({ default: m.SharedGamePage })))
const SearchPage = lazy(() => import('@/pages/SearchPage').then(m => ({ default: m.SearchPage })))
const ScannerPage = lazy(() => import('@/pages/ScannerPage').then(m => ({ default: m.ScannerPage })))
const RegisterPage = lazy(() => import('@/pages/RegisterPage').then(m => ({ default: m.RegisterPage })))
const FinishProfilePage = lazy(() => import('@/pages/FinishProfilePage').then(m => ({ default: m.FinishProfilePage })))
const ResetPasswordPage = lazy(() => import('@/pages/ResetPasswordPage').then(m => ({ default: m.ResetPasswordPage })))
const ScholasticPage = lazy(() => import('@/pages/ScholasticPage').then(m => ({ default: m.ScholasticPage })))
const RunTournamentPage = lazy(() => import('@/pages/RunTournamentPage').then(m => ({ default: m.RunTournamentPage })))
const SuggestClubPage = lazy(() => import('@/pages/SuggestClubPage').then(m => ({ default: m.SuggestClubPage })))
const SupportPage = lazy(() => import('@/pages/SupportPage').then(m => ({ default: m.SupportPage })))
const AdminHouseholdOrdersPage = lazy(() => import('@/pages/AdminHouseholdOrdersPage').then(m => ({ default: m.AdminHouseholdOrdersPage })))
const AdminPaymentsPage = lazy(() => import('@/pages/AdminPaymentsPage').then(m => ({ default: m.AdminPaymentsPage })))
const AdminSitePhotosPage = lazy(() => import('@/pages/AdminSitePhotosPage').then(m => ({ default: m.AdminSitePhotosPage })))
const AdminSiteSettingsPage = lazy(() => import('@/pages/AdminSiteSettingsPage').then(m => ({ default: m.AdminSiteSettingsPage })))
const HouseholdCheckoutPage = lazy(() => import('@/pages/HouseholdCheckoutPage').then(m => ({ default: m.HouseholdCheckoutPage })))
const TournamentDetailPage = lazy(() => import('@/pages/TournamentDetailPage').then(m => ({ default: m.TournamentDetailPage })))
const TournamentManagePage = lazy(() => import('@/pages/TournamentManagePage').then(m => ({ default: m.TournamentManagePage })))
const AnnounceAskPage = lazy(() => import('@/pages/AnnounceAskPage').then(m => ({ default: m.AnnounceAskPage })))
const TournamentPairingsPage = lazy(() => import('@/pages/TournamentPairingsPage').then(m => ({ default: m.TournamentPairingsPage })))
const TournamentStandingsPage = lazy(() => import('@/pages/TournamentStandingsPage').then(m => ({ default: m.TournamentStandingsPage })))
const SeriesStandingsPage = lazy(() => import('@/pages/SeriesStandingsPage').then(m => ({ default: m.SeriesStandingsPage })))
const TournamentTvPage = lazy(() => import('@/pages/TournamentTvPage').then(m => ({ default: m.TournamentTvPage })))
const TournamentPrintPage = lazy(() => import('@/pages/TournamentPrintPage').then(m => ({ default: m.TournamentPrintPage })))
const WorkspacePage = lazy(() => import('@/pages/WorkspacePage').then(m => ({ default: m.WorkspacePage })))
const YourClubPage = lazy(() => import('@/pages/YourClubPage').then(m => ({ default: m.YourClubPage })))
const MyRegionPage = lazy(() => import('@/pages/MyRegionPage').then(m => ({ default: m.MyRegionPage })))
const MyRegionClubPage = lazy(() => import('@/pages/MyRegionClubPage').then(m => ({ default: m.MyRegionClubPage })))
const PartnerEventPage = lazy(() => import('@/pages/PartnerEventPage').then(m => ({ default: m.PartnerEventPage })))
const TournamentsPage = lazy(() => import('@/pages/TournamentsPage').then(m => ({ default: m.TournamentsPage })))
// The accessibility test build's fixture page (vite build --mode a11y, see
// test/a11y). The build replaces import.meta.env.MODE with the mode's name,
// so every other build drops this import, the route below and the page's
// file; test/unit/feature-overrides.test.ts checks the site build for both.
const ScopeFixturePage = import.meta.env.MODE === 'a11y'
  ? lazy(() => import('@/pages/fixtures/ScopeFixturePage').then(m => ({ default: m.ScopeFixturePage })))
  : null
// The layout of the heritage pages, in the Heritage Club look.
const HeritageLayout = lazy(() => import('@/layouts/HeritageLayout').then(m => ({ default: m.HeritageLayout })))
/**
 * The pages drawn in the heritage look (HERITAGE_ROUTES in
 * src/lib/themeScopes.ts), written once. With themeHeritage on they sit in
 * HeritageLayout, a layout route with no path of its own; with it off they
 * are listed with the rest, as they always were.
 */
const HERITAGE_PAGES = (
  <>
    <Route path="/meeting" element={<AnnualMeetingPage />} />
    <Route path="/about" element={<AboutPage />} />
    <Route path="/history" element={<HistoryPage />} />
    <Route path="/history/longer" element={<LongerHistoryPage />} />
    <Route path="/champions" element={<ChampionsPage />} />
    {FEATURES.newAbout ? (
      <>
        <Route path="/about/board" element={<BoardPage />} />
        <Route path="/about/bylaws" element={<BylawsPage />} />
        <Route path="/about/minutes" element={<MinutesPage />} />
        {FEATURES.recordsPage && <Route path="/about/records" element={<RecordsPage />} />}
        {FEATURES.recordsPage && <Route path="/about/records/:id" element={<RecordPage />} />}
        {/* With championsPage on, State champions is a page of its own and the Champions tab's address leads to it. */}
        {(FEATURES.aboutChampions || FEATURES.championsPage) && <Route path="/about/champions" element={FEATURES.championsPage ? <ChampionsTabRedirect /> : <AboutChampionsPage />} />}
      </>
    ) : (
      <>
        <Route path="/governance/board" element={<BoardPage />} />
        <Route path="/governance/bylaws" element={<BylawsPage />} />
        <Route path="/governance/minutes" element={<MinutesPage />} />
      </>
    )}
  </>
)
/** With championsPage on, the Champions tab's address opens the page: its scholastic list, where the address asked for it. */
function ChampionsTabRedirect() {
  const [params] = useSearchParams()
  return <Navigate to={params.get('title') === 'scholastic' ? '/champions#scholastic-champions' : '/champions'} replace />
}
/** With newAbout on, an old /governance/<page> address opens the About page's matching tab. */
function GovernanceTabRedirect() {
  const { tab } = useParams()
  const { search, hash } = useLocation()
  const to = tab === 'minutes' && FEATURES.recordsPage ? '/about/records' : tab === 'board' || tab === 'bylaws' || tab === 'minutes' ? `/about/${tab}` : '/about'
  return <Navigate to={`${to}${search}${hash}`} replace />
}
/** The page's main, where "Skip to content" takes the focus. */
const MAIN_ID = 'main-content'

/**
 * "Skip to content", drawn only with the chrome on (newNav and newLook,
 * chromeOn in src/lib/nav.ts): the first thing Tab reaches on every page,
 * before the banners and the header. It is hidden until it has the focus,
 * then drawn at the top left of the window above the header, on a ground of
 * its own (its ring is drawn inside it, src/index.css), inside a phone's
 * safe area, clear of its notch and status bar. It moves the focus
 * to the page's main without putting #main-content in the address; the href
 * keeps it there for a browser that runs no script.
 *
 * The main can take the focus only from here, and only until it lets it go:
 * a main that could always take it would take it from a click on any of its
 * text, and the next Tab would then start from the main's top rather than
 * from where the click was.
 */
function SkipLink() {
  return (
    <a
      href={`#${MAIN_ID}`}
      data-skip-link=""
      onClick={(event) => {
        const main = document.getElementById(MAIN_ID)
        if (!main) return
        event.preventDefault()
        main.setAttribute('tabindex', '-1')
        main.addEventListener('blur', () => main.removeAttribute('tabindex'), { once: true })
        main.focus()
      }}
      className="sr-only rounded-md bg-raised text-sm font-semibold text-ink shadow-md focus:not-sr-only focus:fixed focus:left-[calc(1rem+env(safe-area-inset-left))] focus:top-[calc(1rem+env(safe-area-inset-top))] focus:z-[60] focus:px-4 focus:py-2 print:hidden"
    >
      Skip to content
    </a>
  )
}

/**
 * The line shown while a page's code arrives. With the chrome on it holds
 * the height of the window under the header, with today's row at its top
 * (--header-h, which the bar drawn writes: 64 pixels for the new header,
 * in its desktop form from 1024 pixels up and its tablet form from 768,
 * and 56 for the phone's app bar below 768; before the bar has measured
 * itself it stands at 64px), and
 * it carries data-loading-line: while it shows, the footer is not drawn
 * (src/index.css), so the footer comes with the page and neither drops out
 * of view as a taller page arrives nor rises into view as a shorter one
 * does (the brief's AC23). With the chrome off it is today's line.
 */
function LoadingLine({ tall }: { tall: boolean }) {
  if (!tall) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex items-center justify-center gap-2 py-24 text-muted-foreground"
      >
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        <span className="text-sm">Loading…</span>
      </div>
    )
  }
  return (
    <div
      role="status"
      aria-live="polite"
      data-loading-line=""
      className="min-h-[calc(100vh-var(--header-h,64px))] py-24 text-muted-foreground"
    >
      <div className="flex items-center justify-center gap-2">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        <span className="text-sm">Loading…</span>
      </div>
    </div>
  )
}

/**
 * The page frame, one column at least the window's height. With the chrome
 * on, the provider of the phone's dock, src/components/layout/BottomDock.tsx,
 * is around the whole frame and holds the one Menu sheet the bars and the
 * tab bar share; with the chrome off the frame is today's alone.
 */
function PageFrame({ chrome, children }: { chrome: boolean; children: ReactNode }) {
  const frame = <div className="flex min-h-screen flex-col">{children}</div>
  return chrome ? <DockProvider>{frame}</DockProvider> : frame
}

/**
 * The page. With the chrome on, the phone's dock comes after the main and
 * before the footer, so Tab reaches the tab bar right after the page itself
 * and the footer after the tab bar; the footer is the last thing in the page
 * but the Menu sheet, which is drawn at the body's end. With the chrome off
 * the page is today's.
 */
/** A page that fails to draw says so inside the frame, so the header and the tabs stay; a new address puts it away. */
function PageBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  return <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>
}

/** A redirect that keeps the address's query, so a payment's id survives it. */
function RedirectKeepingQuery({ to }: { to: string }) {
  const { search } = useLocation()
  return <Navigate to={`${to}${search}`} replace />
}

function App() {
  // Read on every draw, not when the module loads, so the switches a test sets are the ones it sees.
  const chrome = chromeOn()
  // With adminFrame on, an admin page draws its own bar in place of the public header, tab bar and footer.
  const adminFrame = useAdminFrame()
  return (
    <PageFrame chrome={chrome}>
      {/* A new page starts at the top, with the focus on its heading (src/components/RouteFocus.tsx). */}
      <RouteFocus />
      <TypeSwitches />
      {chrome && <SkipLink />}
      <PasswordRecoveryRedirect />
      <ImpersonationBanner />
      <AnnouncementBanner />
      {adminFrame ? <AdminBar /> : <Navbar />}
      {/* A board seat or read-only account the authenticator switch asks, told how to set the code up. */}
      <SeatSecondStepNotice />
      <DonateOnAddress />
      <main className="flex-1" {...(chrome ? { id: MAIN_ID } : {})}>
        {/* Whose page it is while a parent has switched to a child's page (decision 104); draws nothing otherwise. */}
        <FamilyViewBanner />
        <PageBoundary>
        <Suspense fallback={chrome && FEATURES.loadingShapes ? <PagePlaceholder /> : <LoadingLine tall={chrome} />}>
          <Routes>
            {/* ── Public ── */}
            <Route path="/" element={<HomePage />} />
            <Route path="/tournaments" element={<TournamentsPage />} />
            {FEATURES.newTournaments && <Route path="/tournaments/p/:slug" element={<PartnerEventPage />} />}
            <Route path="/tournaments/:id" element={<TournamentDetailPage />} />
            {FEATURES.householdCheckout && <Route path="/tournaments/:id/register" element={<HouseholdCheckoutPage />} />}
            <Route path="/tournaments/:id/pairings" element={<TournamentPairingsPage />} />
            {/* The live pages' own addresses exist only with newLive (WS07); with it off they draw "not found", as they always did. */}
            {FEATURES.newLive && <Route path="/tournaments/:id/standings" element={<TournamentStandingsPage />} />}
            {FEATURES.newLive && <Route path="/tournaments/:id/tv" element={<TournamentTvPage />} />}
            {FEATURES.gpSeries && <Route path="/series/:id" element={<SeriesStandingsPage />} />}
            <Route path="/tournaments/:id/print" element={<TournamentPrintPage />} />
            <Route path="/scholastic" element={<ScholasticPage />} />
            <Route path="/run-a-tournament" element={<RunTournamentPage />} />
            {/* The new directory with clubPagesOn, when the list's answer has its shape (WS09 step 33); otherwise today's Clubs page, as it always was. */}
            <Route path="/clubs" element={clubPagesOn() ? <ClubsIndexPage /> : <ClubsPage />} />
            {/* The page a Still accurate link in the monthly check opens, with no sign-in (WS09 step 14); routed only while clubKeepers is on, so with it off the address draws what it draws today. */}
            {FEATURES.clubKeepers && <Route path="/clubs/confirm/:token" element={<ClubConfirmPage />} />}
            {/* Suggest a club and Start a club, which the menus open with newClubs on (WS09 step 30); with newClubs off there is no such route, and the address draws today's "Club not found". */}
            {FEATURES.newClubs && <Route path="/clubs/suggest" element={<SuggestClubPage />} />}
            {/* Reply through LCA, behind sign-in on the page itself (WS09 step 27); routed only with clubPagesOn, before the club page's address. */}
            {clubPagesOn() && <Route path="/clubs/reply/:token" element={<ClubReplyPage />} />}
            {/* The new club page with clubPagesOn (newClubs and newLook, WS09 step 21); otherwise today's club page, as it always was. */}
            {clubPagesOn()
              ? <Route path="/clubs/:id" element={<ClubListingPage />} />
              : <Route path="/clubs/:id" element={<ClubDetailPage />} />}
            {/* The new News page and the results index with newNews on (WS10); with it off the address draws today's page, and /results is not a route. */}
            <Route path="/news" element={FEATURES.newNews ? <NewsFeedPage /> : <NewsPage />} />
            {FEATURES.newNews && <Route path="/results" element={<ResultsPage />} />}
            <Route path="/news/:slug" element={<NewsPostPage />} />
            {/* Public on purpose: signed-out visitors see what it does and a
                prompt to log in. Scanning itself is members-only (the API
                checks), because each scan is a paid model call. */}
            <Route path="/scanner" element={<ScannerPage />} />
            {FEATURES.scanner2 && <Route path="/scanner/kit" element={<ScannerKitPage />} />}
            {FEATURES.scanner2 && <Route path="/scanner/kit/:sheet" element={<ScannerKitPrintPage />} />}
            {FEATURES.scanner2 && <Route path="/g/:slug" element={<SharedGamePage />} />}
            <Route path="/membership" element={FEATURES.newMembership ? <NewMembershipPage /> : <MembershipPage />} />
            <Route path="/membership/success" element={<MembershipSuccessPage />} />
            {/* With joinPath on, the guided join and renew path (src/pages/JoinPathPage.tsx). */}
            {FEATURES.joinPath && <Route path="/join" element={<JoinPage />} />}
            {FEATURES.joinPath && <Route path="/renew" element={<RenewPage />} />}
            {/* The page of chess words in plain English (src/pages/GlossaryPage.tsx). */}
            <Route path="/glossary" element={<GlossaryPage />} />
            {/* With becomeSponsor on, the Become a sponsor page (src/pages/BecomeSponsorPage.tsx). */}
            {FEATURES.becomeSponsor && <Route path="/sponsor" element={<BecomeSponsorPage />} />}
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/support" element={<SupportPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            {/* With newMembership on, the Give pages replace the Donate ones (WS12): /donate and /donate/success redirect, keeping the query. */}
            <Route path="/donate/success" element={FEATURES.newMembership ? <RedirectKeepingQuery to="/give/thanks" /> : <DonationSuccessPage />} />
            {FEATURES.newMembership && <Route path="/donate" element={<RedirectKeepingQuery to="/give" />} />}
            {FEATURES.newMembership && <Route path="/give" element={<GivePage />} />}
            {/* With newMembership off, /donate and /give open the home page with the Donate dialog up (src/components/DonateFromAddress.tsx). */}
            {!FEATURES.newMembership && <Route path="/donate" element={<Navigate to={`/?${DONATE_QUERY}=1`} replace />} />}
            {!FEATURES.newMembership && <Route path="/give" element={<Navigate to={`/?${DONATE_QUERY}=1`} replace />} />}
            {FEATURES.newMembership && <Route path="/give/thanks" element={<GiveThanksPage />} />}
            {/* The two pages a link in optional email opens (WS16), routed whatever the switches say, so a link in
                mail already sent keeps opening its page. Each draws nothing in the main area, as an unknown path
                does, unless the server says its link works; its own null fallback keeps the main area empty while
                its code arrives too. */}
            <Route path="/email/unsubscribe/:token" element={<Suspense fallback={null}><EmailUnsubscribePage /></Suspense>} />
            <Route path="/email/preferences/:token" element={<Suspense fallback={null}><EmailPreferencesPage /></Suspense>} />
            {/* ── Governance ── */}
            {FEATURES.themeHeritage ? <Route element={<HeritageLayout />}>{HERITAGE_PAGES}</Route> : HERITAGE_PAGES}
            {/* The old governance landing page is retired: the navbar opens on
                Board members, and GovLayout links to the rest from there. */}
            {/* With newAbout on, the governance addresses redirect to the About page's tabs. */}
            {FEATURES.newAbout
              ? <Route path="/governance" element={<Navigate to="/about/board" replace />} />
              : <Route path="/governance" element={<Navigate to="/governance/board" replace />} />}
            <Route path="/state-champions" element={<Navigate to="/champions" replace />} />
            {/* RulesPage retired: its content merged into the bylaws page */}
            {FEATURES.newAbout
              ? <Route path="/governance/rules" element={<Navigate to="/about/bylaws#tournament-rules" replace />} />
              : <Route path="/governance/rules" element={<Navigate to="/governance/bylaws" replace />} />}
            {FEATURES.newAbout && <Route path="/governance/:tab" element={<GovernanceTabRedirect />} />}
            {/* ── Protected ── */}
            <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
            {FEATURES.eventDayCard && <Route path="/dashboard/card" element={<ProtectedRoute><MyCardPage /></ProtectedRoute>} />}
            {FEATURES.scanner2 && <Route path="/dashboard/games" element={<ProtectedRoute><MyGamesPage /></ProtectedRoute>} />}
            {FEATURES.scanner2 && <Route path="/dashboard/games/:id" element={<ProtectedRoute><GameReviewPage /></ProtectedRoute>} />}
            {/* "Finish your profile" (memberImport, decision 103): the sign-in check alone, never the step's own redirect. */}
            {FEATURES.memberImport && <Route path="/finish-profile" element={<ProtectedRoute finishingProfile><FinishProfilePage /></ProtectedRoute>} />}
            {/* A child's page (decision 104). Routed whatever familyView says: with it off the page says it is not available and reads nothing. */}
            <Route path="/family/:childId" element={<ProtectedRoute><FamilyMemberPage /></ProtectedRoute>} />
            {/* ProtectedRoute, not RoleProtectedRoute: an admin who has not
                enrolled yet must be able to reach the page that fixes that. */}
            <Route path="/account/security" element={<ProtectedRoute><AccountSecurityPage /></ProtectedRoute>} />
            {/* With clubKeepers on, /manage/club also lets an LCA admin in, to be sent to the Clubs list. */}
            <Route path="/manage/club" element={<RoleProtectedRoute roles={FEATURES.clubKeepers ? ['club_rep', 'lca_admin'] : ['club_rep']}><ManageClubPage /></RoleProtectedRoute>} />
            {/* Your club's page, the one club editor for whoever keeps the club (WS09 step 9); with clubKeepers off it sends everyone to the dashboard. */}
            <Route path="/my/club/:slug" element={FEATURES.clubKeepers ? <RoleProtectedRoute keepsAClub><YourClubPage /></RoleProtectedRoute> : <Navigate to="/dashboard" replace />} />
            {/*
              ProtectedRoute, not RoleProtectedRoute: holding a board seat is an
              assignment, not a role, so there's no role value to gate on. The
              API enforces seat access and the page renders its own "no board
              inbox" state for signed-in members who hold none.
            */}
            <Route path="/board/inbox" element={<ProtectedRoute><BoardInboxPage /></ProtectedRoute>} />
            {/* The member list and its download, for the Secretary - Treasurer seat's holder whatever their role, or an LCA admin; the server decides. */}
            <Route path="/board/members" element={<ProtectedRoute><BoardMembersPage /></ProtectedRoute>} />
            {/* ── Club reps, directors, auditors ── */}
            <Route path="/workspace" element={<RoleProtectedRoute roles={WORKSPACE_ROLES} allowDirectors><WorkspacePage /></RoleProtectedRoute>} />
            {/* My region, for a holder of an active regional seat whatever their role, or an LCA admin (WS09 step 11); with clubKeepers off it sends everyone to the dashboard. */}
            <Route path="/workspace/region" element={FEATURES.clubKeepers ? <RoleProtectedRoute requireSeat><MyRegionPage /></RoleProtectedRoute> : <Navigate to="/dashboard" replace />} />
            {/* A club in My region, for an LCA admin or a holder of an active regional seat whose regions hold the club (WS09 step 12); with clubKeepers off it sends everyone to the dashboard. */}
            <Route path="/workspace/region/clubs/:id" element={FEATURES.clubKeepers ? <RoleProtectedRoute requireSeat requireClubMatch><MyRegionClubPage /></RoleProtectedRoute> : <Navigate to="/dashboard" replace />} />
            {/* ── Admin ── */}
            {/* Admin-only. Anyone else who follows an old /admin link lands in
                their workspace (or the dashboard) instead of an empty panel.
                With mailLists on, the media manager is let in too, to Group
                email alone (WS16 step 6). */}
            <Route path="/admin" element={<RoleProtectedRoute roles={ADMIN_PANEL_ROLES} fallbackToToolsHome allowMediaManager><AdminPage /></RoleProtectedRoute>} />
            {/* The newsletter's own page (WS16 part two), only with mailPage on: the route lets in Admin's roles and the
                media manager, as /admin/:section does, and the page sends an officer without the seat on to Admin.
                With mailPage off this address reaches /admin/:section, which sends an unknown section to /admin. */}
            {FEATURES.mailPage && !FEATURES.mailOnePage && (
              <Route path="/admin/newsletter" element={<RoleProtectedRoute roles={ADMIN_PANEL_ROLES} fallbackToToolsHome allowMediaManager><AdminNewsletterPage /></RoleProtectedRoute>} />
            )}
            {/* The one Email page (decisions 109 and 110), only with mailOnePage on: the page and its tabs at /admin/mail,
                with the letter to chosen people on its Write tab; today's newsletter page under it, where Write's cards
                open it; the letter to chosen people's first address sent on to the Write tab; and the newsletter's old
                address sent on to its new one with its query (Admin's own section sends /admin/email to the page). The
                route lets in whom /admin/newsletter lets in; each page says who it is for. */}
            {FEATURES.mailOnePage && (
              <>
                <Route path="/admin/mail" element={<RoleProtectedRoute roles={ADMIN_PANEL_ROLES} fallbackToToolsHome allowMediaManager><AdminMailPage /></RoleProtectedRoute>} />
                {FEATURES.mailPage && <Route path="/admin/mail/newsletter" element={<RoleProtectedRoute roles={ADMIN_PANEL_ROLES} fallbackToToolsHome allowMediaManager><AdminNewsletterPage /></RoleProtectedRoute>} />}
                <Route path="/admin/mail/people" element={<Navigate to={WRITE_PEOPLE_PATH} replace />} />
                {FEATURES.mailPage && <Route path="/admin/newsletter" element={<KeepQuery to="/admin/mail/newsletter" />} />}
              </>
            )}
 <Route path="/admin/household-orders" element={<RoleProtectedRoute roles={['lca_admin']}><AdminHouseholdOrdersPage /></RoleProtectedRoute>} />
 <Route path="/admin/payments" element={<RoleProtectedRoute roles={['lca_admin']}><AdminPaymentsPage /></RoleProtectedRoute>} />
            {/* The mail archive (mailArchive): every message sent to an LCA address, read only. The route lets in an LCA admin and, by
                allowMailArchive, the holders of the President and Secretary-Treasurer seats; the server decides (the second sign-in step for an admin, and for the seats only while the authenticator switch is on).
                With the switch off this address reaches /admin/:section, which sends an unknown section to /admin. */}
            {FEATURES.mailArchive && <Route path="/admin/mail-archive" element={<RoleProtectedRoute roles={['lca_admin']} allowMailArchive fallbackToToolsHome><AdminMailArchivePage /></RoleProtectedRoute>} />}
            {/* Money: all payments and donations, read only. The route lets in an LCA admin and, by allowMoneySeat, the
                President and Secretary-Treasurer seats' holders; the server decides (the second sign-in step for an admin, and for the seats only while the authenticator switch is on). */}
            <Route path="/admin/money" element={<RoleProtectedRoute roles={['lca_admin']} allowMoneySeat fallbackToToolsHome><AdminMoneyPage /></RoleProtectedRoute>} />
            {/* Sponsors (sponsors): the sponsor entries, their logos and the package link. The route lets in an LCA admin and, by
                allowSponsorSeats, the holders of the President and Media manager seats; the server decides (the second sign-in step for an admin, and for the seats only while the authenticator switch is on). */}
            {FEATURES.sponsors && <Route path="/admin/sponsors" element={<RoleProtectedRoute roles={['lca_admin']} allowSponsorSeats fallbackToToolsHome><AdminSponsorsPage /></RoleProtectedRoute>} />}
            {FEATURES.siteSettings && FEATURES.sitePhotos && <Route path="/admin/site-photos" element={<RoleProtectedRoute roles={['lca_admin']} allowSitePhotos fallbackToToolsHome><AdminSitePhotosPage /></RoleProtectedRoute>} />}
            {FEATURES.siteSettings && <Route path="/admin/site-settings" element={<RoleProtectedRoute roles={['lca_admin']}><AdminSiteSettingsPage /></RoleProtectedRoute>} />}
            <Route path="/admin/:section" element={<RoleProtectedRoute roles={ADMIN_PANEL_ROLES} fallbackToToolsHome allowMediaManager><AdminPage /></RoleProtectedRoute>} />
            <Route path="/admin/clubs/:id" element={<RoleProtectedRoute requireClubMatch><AdminClubPage /></RoleProtectedRoute>} />
            <Route path="/admin/tournaments/:id" element={<RoleProtectedRoute roles={['lca_admin', 'lca_observer', 'lca_officer', 'club_rep', 'tournament_director']} allowDirectors requireTournamentAccess><TournamentManagePage /></RoleProtectedRoute>} />
            {/* The asker's view of the one Email page (decision 109), only with mailOnePage and mailAsk on: whoever may manage
                the event writes the email they would like LCA to send, beside the email members will get. The route lets
                in whom the event's manage page lets in; the server decides who may see the request. */}
            {FEATURES.mailOnePage && FEATURES.mailAsk && (
              <Route path="/admin/tournaments/:id/announce" element={<RoleProtectedRoute roles={['lca_admin', 'lca_observer', 'lca_officer', 'club_rep', 'tournament_director']} allowDirectors requireTournamentAccess><AnnounceAskPage /></RoleProtectedRoute>} />
            )}
            {/* ── Accessibility test build only (see ScopeFixturePage above) ── */}
            {import.meta.env.MODE === 'a11y' && ScopeFixturePage && (
              <Route path="/__fixtures/:name" element={<ScopeFixturePage />} />
            )}
            {/* The print pages with their offline copy on, for the browser tests that reload and print with no signal. */}
            {import.meta.env.MODE === 'a11y' && (
              <Route path="/__fixtures/print/:id" element={<TournamentPrintPage offlineCopy />} />
            )}
            {/* ── With the chrome on only (the chrome design review that followed decision 118) ──
                /signup is sent on to /register, keeping its query, and any other unknown address draws the Page not
                found page. With the chrome off both draw nothing in the main area, as they did before. */}
            {chrome && <Route path="/signup" element={<KeepQuery to="/register" />} />}
            {chrome && <Route path="*" element={<NotFoundPage />} />}
          </Routes>
        </Suspense>
        </PageBoundary>
      </main>
      {chrome && !adminFrame && <BottomDock />}
      {!adminFrame && <Footer />}
    </PageFrame>
  )
}
export default App