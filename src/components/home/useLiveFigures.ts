// The strips' figures, read live, for a page that does not hand them over.
import { useEffect, useState } from 'react'
import { getChampions } from '@/areas/events/api'
import { getClubs } from '@/areas/clubs/api'
import { latestStateChampion, stateChampionCount, type TrustFigures } from '@/components/home/trustFigures'

/** The figures read live: the champions list and the club list. */
export function useLiveFigures(): TrustFigures {
  const [figures, setFigures] = useState<TrustFigures>({ champions: null, clubs: null })
  useEffect(() => {
    let live = true
    getChampions().then((d) => live && setFigures((f) => ({ ...f, champions: stateChampionCount(d.champions), latest: latestStateChampion(d.champions) }))).catch(() => undefined)
    getClubs().then((c) => live && setFigures((f) => ({ ...f, clubs: c.length }))).catch(() => undefined)
    return () => { live = false }
  }, [])
  return figures
}
