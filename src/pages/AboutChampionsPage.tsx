// src/pages/AboutChampionsPage.tsx
//
// The Champions tab of the About page (WS14), at /about/champions with the
// aboutChampions switch on: the honor roll as tabs of state and scholastic
// champions with filters, a name search and a detail per champion. It
// reads the same GET /api/champions the page at /champions does, so it
// draws today's data and needs no News work.
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { latestStamp, lastUpdatedWords } from '@/areas/governance/lastUpdated'
import { GovLayout } from '@/areas/governance/components/GovLayout'
import { HonorBoard, HonorBoardPlaceholder } from '@/areas/events/components/HonorBoard'
import { ChampionsLoading } from '@/areas/events/components/ChampionsLoading'
import { ThickThinRule } from '@/components/ThickThinRule'
import { useHeritageOrnaments } from '@/contexts/heritage-layout'
import { ReigningChampions, UpcomingChampionships } from '@/areas/events/components/ChampionHeadlines'
import { nextChampionship, reigningOf, stateEntriesOf } from '@/areas/events/reigning'
import { getChampions, type ApiChampion, type ApiChampionshipEvent } from '@/lib/api'
import { usePageMeta } from '@/hooks/usePageTitle'
import { PAGES } from '@/lib/pageNames'

export function AboutChampionsPage() {
  usePageMeta('champions')
  const [champions, setChampions] = useState<ApiChampion[]>([])
  const [upcoming, setUpcoming] = useState<ApiChampionshipEvent[]>([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [params, setParams] = useSearchParams()
  const ornaments = useHeritageOrnaments()

  useEffect(() => {
    getChampions()
      .then((d) => { setChampions(d.champions); setUpcoming(d.upcoming) })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load champions'))
      .finally(() => setLoading(false))
  }, [])

  const updated = useMemo(() => (loading ? null : lastUpdatedWords(latestStamp(champions.map((c) => c.created_at)))), [loading, champions])
  const reigning = useMemo(() => reigningOf(champions, stateEntriesOf(champions)), [champions])
  const title = params.get('title') ?? ''
  const onTitle = (slug: string) => setParams((p) => { const n = new URLSearchParams(p); if (slug) n.set('title', slug); else n.delete('title'); return n }, { replace: true })

  return (
    <GovLayout
      page="champions"
      title={PAGES.champions.name}
      subtitle="Louisiana's state champions since 1915 and the scholastic section champions since 2009."
      updated={updated}
    >
      {ornaments && <ThickThinRule />}
      <div className="mt-6">
        {loading && <ChampionsLoading />}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {!loading && !error && champions.length === 0 && (
          <HonorBoardPlaceholder>
            <p className="font-medium text-ink">The honor roll is being put together.</p>
            <p className="mt-1">Check back soon for Louisiana's champions.</p>
          </HonorBoardPlaceholder>
        )}
        {!loading && (
          <div className="space-y-10">
            <UpcomingChampionships upcoming={upcoming} />
            {champions.length > 0 && (
              <ReigningChampions reigning={reigning} next={nextChampionship(upcoming)} onEvery={(entry) => {
                setQuery(entry.name)
                onTitle('state')
                document.getElementById('honor-roll')?.scrollIntoView?.({ block: 'start' })
              }} />
            )}
            {champions.length > 0 && <HonorBoard champions={champions} title={title} onTitle={onTitle} query={query} onQuery={setQuery} />}
          </div>
        )}
      </div>
    </GovLayout>
  )
}
