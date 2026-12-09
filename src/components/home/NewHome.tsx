// src/components/home/NewHome.tsx
//
// The new homepage, drawn when newHome is on: the hero that follows the
// calendar, the News and Facebook band, the three doors (in the hero itself in
// the quiet and clubs rungs), the upcoming events, the current champions and
// the membership band. Each band reads its own source and fails alone: a
// failed list shows its own plain line, and the page never shows error text in
// the hero (the clubs rung takes over).
import { useEffect, useMemo, useState } from 'react'
import { usePageTitle } from '@/hooks/usePageTitle'
import { FEATURES } from '@/lib/features'
import { useAuth } from '@/contexts/auth-context'
import { joinSlotOf } from '@/components/layout/headerParts'
import { getChampions, getClearinghouse, getPosts, type ApiChampion, type ApiPost } from '@/areas/events/api'
import { louisianaFirst, type UnifiedTournament } from '@/areas/events/clearinghouse'
import { selectHomeHero } from '@domain/events/homeHero'
import { HomeSearchBand } from '@/components/search/HomeSearchBand'
import { HomeHero, HomeHeroSkeleton } from '@/components/home/HomeHero'
import { NewsBand } from '@/components/home/NewsBand'
import { DoorsBand } from '@/components/home/DoorsBand'
import { UpcomingList } from '@/components/home/UpcomingList'
import { upcomingRows } from '@/components/home/homeRows'
import { ChampionsBand } from '@/components/home/ChampionsBand'
import { MembershipBand } from '@/components/home/MembershipBand'

export function NewHome() {
  usePageTitle('Home')
  const auth = useAuth()
  const [events, setEvents] = useState<UnifiedTournament[] | null>(null)
  const [posts, setPosts] = useState<ApiPost[] | null>(null)
  const [champions, setChampions] = useState<ApiChampion[]>([])

  useEffect(() => {
    getClearinghouse(true, 'home').then((d) => setEvents(louisianaFirst(d.tournaments ?? []))).catch(() => setEvents([]))
    getPosts(3).then((p) => setPosts(p.slice(0, 3))).catch(() => setPosts([]))
    if (FEATURES.homeChampions) getChampions().then((d) => setChampions(d.champions)).catch(() => setChampions([]))
  }, [])

  const pick = useMemo(() => (events ? selectHomeHero(events) : null), [events])
  const rows = useMemo(() => upcomingRows(events ?? [], pick?.event ? [pick.event.id] : []), [events, pick])

  // Join and renew words follow the record: nothing for an active member or while it loads (decision 119).
  const slot = joinSlotOf(auth)
  const showMembership = !auth.user || slot !== null

  return (
    <div>
      {pick ? <HomeHero pick={pick} /> : <HomeHeroSkeleton />}
      <HomeSearchBand />
      <NewsBand posts={posts ?? []} loading={posts === null} />
      {pick && pick.mode !== 'quiet' && pick.mode !== 'clubs' && <DoorsBand />}
      <UpcomingList rows={rows} loading={events === null} />
      {FEATURES.homeChampions && <ChampionsBand rows={champions} />}
      {showMembership && <MembershipBand renew={slot === 'renew'} />}
    </div>
  )
}
