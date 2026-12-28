// src/components/home/NewHome.tsx
//
// The new homepage, drawn when newHome is on. With homeV2 off it is the page it
// has been: the hero that follows the calendar, the News and Facebook band, the
// three doors (in the hero itself in the quiet and clubs rungs), the upcoming
// events, the current champions and the membership band. Each band reads its
// own source and fails alone: a failed list shows its own plain line, and the
// page never shows error text in the hero (the clubs rung takes over).
//
// With homeV2 on (homeV2Parts() turns every part switch on with it) the page
// runs in the order of build spec section 2: the top section with its trust
// line, the event list with its side panel, Start here, News (nothing at all
// when no post is from the last 30 days, so Clubs moves up), the Clubs map, the
// honour roll and the compact membership band. The header and footer are the
// layout's, switched by mastheadTucked and footerColophon, which homeV2 turns on
// too. Each part switch still works alone: the band it names draws its new look
// in the old page's place.
//
// The page loads each list once and hands it to every part that reads it: the
// calendar (all of it, Louisiana first) to the top section and the list, the
// club list to the trust line, the side panel and the Clubs map, and the
// champions (every state row) to the trust line, the side panel and the honour
// roll.
import { useEffect, useMemo, useState } from 'react'
import { usePageMeta } from '@/hooks/usePageTitle'
import { FEATURES } from '@/lib/features'
import { useAuth } from '@/contexts/auth-context'
import { joinSlotOf } from '@/components/layout/headerParts'
import { getChampions, getClearinghouse, getPosts, type ApiChampion, type ApiPost } from '@/areas/events/api'
import { getClubs, type ApiClubListItem } from '@/areas/clubs/api'
import { louisianaFirst, type UnifiedTournament } from '@/areas/events/clearinghouse'
import { selectHomeHero } from '@domain/events/homeHero'
import { HomeSearchBand } from '@/components/search/HomeSearchBand'
import { HomeHero, HomeHeroSkeleton } from '@/components/home/HomeHero'
import { NewsBand } from '@/components/home/NewsBand'
import { DoorsBand } from '@/components/home/DoorsBand'
import { UpcomingList } from '@/components/home/UpcomingList'
import { upcomingRows } from '@/components/home/homeRows'
import { ChampionsBand } from '@/components/home/ChampionsBand'
import { ClubsMapBand } from '@/components/home/ClubsMapBand'
import { MembershipBand, MembershipBandGate } from '@/components/home/MembershipBand'
import { latestStateChampion, stateChampionCount, type TrustFigures } from '@/components/home/trustFigures'
import { LighterEvents } from '@/components/home/LighterEvents'
import { lighterOn } from '@/components/home/lighterData'
import { heroEventOf, onceOn } from '@/components/home/homeOnceData'

/** The pick the new top section draws while the calendar is on its way: no event, and nothing says so. */
const WAITING = selectHomeHero<UnifiedTournament>([])

/** The news list the page asks for: the old band shows three posts, the new layout has a lead and its briefs. */
const POSTS_OLD = 3
const POSTS_V2 = 12

export function NewHome() {
  usePageMeta('home')
  const auth = useAuth()
  const [events, setEvents] = useState<UnifiedTournament[] | null>(null)
  const [eventsFailed, setEventsFailed] = useState(false)
  // With orgNews off there is nothing to wait for: the band is the social feed alone.
  const [posts, setPosts] = useState<ApiPost[] | null>(FEATURES.orgNews ? null : [])
  // Null while a list loads, and for good if it fails: a part that needs it then leaves its figure or card out.
  const [champions, setChampions] = useState<ApiChampion[] | null>(null)
  const [clubs, setClubs] = useState<ApiClubListItem[] | null>(null)

  const { homeNewsV2, homeChampions, homeChampionsV2, homeTopV2, homeTrustLine, homeSidePanel, homeClubsV2 } = FEATURES
  const homeV2 = FEATURES.homeV2 && FEATURES.newLook
  // The lighter homepage (homeLighter) is homeV2's page with less on it: five bands, and no News, which has its own page.
  const lighter = lighterOn()
  // The parts that count the calendar (the status line, All N events, the list's heading, the side cards) need all of it;
  // the old page's list of the next few events keeps the short feed it has always asked for.
  const wantsWholeCalendar = homeV2 || homeSidePanel || homeTopV2
  const needChampions = homeChampions || homeChampionsV2 || homeSidePanel || (homeTopV2 && homeTrustLine)
  // The lighter page's This weekend card names the clubs that meet when no tournament is on.
  const needClubs = lighter || homeClubsV2 || homeSidePanel || (homeTopV2 && homeTrustLine)

  const [attempt, setAttempt] = useState(0)
  const askAgain = () => {
    setEvents(null)
    setEventsFailed(false)
    setAttempt((n) => n + 1)
  }

  useEffect(() => {
    getClearinghouse(true, wantsWholeCalendar ? undefined : 'home')
      .then((d) => setEvents(louisianaFirst(d.tournaments ?? [])))
      .catch(() => { setEvents([]); setEventsFailed(true) })
    const limit = homeNewsV2 ? POSTS_V2 : POSTS_OLD
    // The lighter page has no News band, so it asks for no posts.
    // With orgNews off the association's own posts are not shown, so none is asked for: the band is the social feed alone.
    if (!lighter && FEATURES.orgNews) getPosts(limit).then((p) => setPosts(homeNewsV2 ? p : p.slice(0, POSTS_OLD))).catch(() => setPosts([]))
    if (needChampions) getChampions().then((d) => setChampions(d.champions)).catch(() => setChampions(null))
    if (needClubs) getClubs().then(setClubs).catch(() => setClubs(null))
  }, [homeNewsV2, lighter, needChampions, needClubs, wantsWholeCalendar, attempt])

  const pick = useMemo(() => (events ? selectHomeHero(events) : null), [events])
  // The page's clock, read once, so the hero and the list agree on which event is the hero's (homeOnce).
  const [clock] = useState(() => Date.now())
  const heroEvent = useMemo(() => (onceOn() ? heroEventOf(pick, events, clock) : null), [pick, events, clock])
  const rows = useMemo(() => upcomingRows(events ?? [], pick?.event ? [pick.event.id] : []), [events, pick])
  const figures = useMemo<TrustFigures>(() => ({ champions: stateChampionCount(champions), clubs: clubs ? clubs.length : null, latest: latestStateChampion(champions) }), [champions, clubs])

  // Join and renew words follow the record: nothing for an active member or while it loads (decision 119).
  const slot = joinSlotOf(auth)
  const showMembership = !auth.user || slot !== null

  const calendar = events === null ? 'loading' : eventsFailed ? 'error' : 'ready'
  // The new top section draws at once and its panel says the calendar is coming; the old hero keeps its placeholder.
  const hero = pick
    ? <HomeHero pick={pick} events={events ?? undefined} figures={homeTrustLine ? figures : undefined} calendar={calendar} />
    : homeTopV2 ? <HomeHero pick={WAITING} figures={homeTrustLine ? figures : undefined} calendar="loading" /> : <HomeHeroSkeleton />
  const list = <UpcomingList rows={rows} loading={events === null} data={homeSidePanel ? { events: events ?? [], clubs: clubs ?? [], champions: champions ?? [], failed: eventsFailed } : undefined} />
  const clubsBand = homeClubsV2 && <ClubsMapBand clubs={clubs} />

  if (homeV2 && lighter) {
    // Top, Start here (right under the trust line), Coming up with the club finder, the honour roll and membership.
    return (
      <div>
        {hero}
        <DoorsBand />
        <LighterEvents events={events ?? []} clubs={clubs ?? []} loading={events === null} failed={eventsFailed} hero={heroEvent} onRetry={askAgain} />
        <ChampionsBand rows={champions ?? []} />
        <MembershipBandGate />
      </div>
    )
  }

  if (homeV2) {
    return (
      <div>
        {hero}
        {list}
        <DoorsBand />
        <NewsBand posts={posts ?? []} loading={posts === null} />
        {clubsBand}
        <ChampionsBand rows={champions ?? []} />
        <MembershipBandGate />
      </div>
    )
  }

  return (
    <div>
      {hero}
      {!homeTopV2 && <HomeSearchBand />}
      <NewsBand posts={posts ?? []} loading={posts === null} />
      {pick && pick.mode !== 'quiet' && pick.mode !== 'clubs' && <DoorsBand />}
      {list}
      {clubsBand}
      {(homeChampions || homeChampionsV2) && <ChampionsBand rows={champions ?? []} />}
      {showMembership && <MembershipBand renew={slot === 'renew'} />}
    </div>
  )
}
