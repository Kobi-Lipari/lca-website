// src/areas/events/myEntries.ts
//
// The signed-in person's entry marks (entryMarks) for a page: what the
// profile load already holds, then a fresh read of GET /api/me, so an entry
// made since signing in shows. Nothing is asked for a visitor signed out.
import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { getMe } from '@/areas/membership/api'
import { AuthContext } from '@/contexts/auth-context'
import type { ApiRegistration } from '@/areas/registration/api'
import { entryMarks, type EntryMark } from './entryMarks'

export const MyEntriesContext = createContext<ReadonlyMap<string, EntryMark>>(new Map())

export function useEntryMark(tournamentId: string): EntryMark | undefined {
  return useContext(MyEntriesContext).get(tournamentId)
}

export function useMyEntryMarks(): ReadonlyMap<string, EntryMark> {
  const auth = useContext(AuthContext)
  const userId = auth?.user?.id
  const [read, setRead] = useState<{ userId: string; registrations: ApiRegistration[] } | null>(null)
  useEffect(() => {
    if (!userId) return
    let alive = true
    Promise.resolve()
      .then(getMe)
      .then((data) => { if (alive) setRead({ userId, registrations: data.registrations ?? [] }) })
      .catch(() => { /* the entries the profile load holds stay */ })
    return () => { alive = false }
  }, [userId])
  const held = auth?.registrations
  return useMemo(
    () => entryMarks(!userId ? [] : read?.userId === userId ? read.registrations : held ?? []),
    [userId, read, held],
  )
}
