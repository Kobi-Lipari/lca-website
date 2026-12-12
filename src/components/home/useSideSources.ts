// src/components/home/useSideSources.ts
//
// The two sources the side panel reads beyond the calendar: the club list (for the clubs that meet on a
// weekend with no tournament) and the champions (for the newest state champion). Each is fetched only while
// homeSidePanel is on, and a failed fetch leaves its list empty, so its card is left out and the panel still draws.
import { useEffect, useState } from 'react'
import { getChampions, type ApiChampion } from '@/areas/events/api'
import { getClubs } from '@/areas/clubs/api'
import type { SideClub } from '@/components/home/sideCardData'
import { FEATURES } from '@/lib/features'

export function useSideSources(): { clubs: SideClub[]; champions: ApiChampion[] } {
  const [clubs, setClubs] = useState<SideClub[]>([])
  const [champions, setChampions] = useState<ApiChampion[]>([])
  useEffect(() => {
    if (!FEATURES.homeSidePanel) return
    getClubs().then(setClubs).catch(() => setClubs([]))
    getChampions().then((d) => setChampions(d.champions)).catch(() => setChampions([]))
  }, [])
  return { clubs, champions }
}
