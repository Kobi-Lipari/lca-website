// src/areas/live/followsStore.ts
//
// One shared copy of the signed-in person's follows, so a page with many follow stars asks the server once and every
// star shows the same answer. The copy belongs to one member: another member, or signing out, clears it. A write
// replaces the copy with the list the server answers, so what shows is what the server holds.
import { useSyncExternalStore } from 'react'
import type { FollowsResponse } from '@domain/contracts'
import { addFollow, getFollows, removeFollow } from './api'

type FollowEntry = FollowsResponse['follows'][number]
type FollowTargetKind = FollowEntry['kind']

interface State {
  owner: string | null
  list: FollowEntry[] | null
  loading: Promise<void> | null
}

let state: State = { owner: null, list: null, loading: null }
const listeners = new Set<() => void>()

function set(next: State): void {
  state = next
  listeners.forEach((l) => l())
}

/** Forgets the copy, for sign-out and for tests. */
export function resetFollows(): void {
  set({ owner: null, list: null, loading: null })
}

/** Loads the list for `memberId` once; a second call while it loads, or once it is held, does nothing. */
export function loadFollows(memberId: string): Promise<void> {
  if (state.owner !== memberId) set({ owner: memberId, list: null, loading: null })
  if (state.list || state.loading) return state.loading ?? Promise.resolve()
  const loading = getFollows()
    .then((list) => {
      if (state.owner === memberId) set({ owner: memberId, list, loading: null })
    })
    .catch(() => {
      // Nothing held: the stars stay off and a later page asks again.
      if (state.owner === memberId) set({ owner: memberId, list: null, loading: null })
    })
  set({ ...state, loading })
  return loading
}

/** Follows or unfollows one target. Throws the ApiError when the server refuses, leaving the copy as it was. */
export async function setFollowed(memberId: string, kind: FollowTargetKind, key: string, on: boolean): Promise<void> {
  const list = on ? await addFollow(kind, key) : await removeFollow(kind, key)
  if (state.owner === memberId) set({ owner: memberId, list, loading: null })
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}

/** The held list for `memberId`, or null while it loads or after a failed load. */
export function useFollowList(memberId: string | null): FollowEntry[] | null {
  const held = useSyncExternalStore(subscribe, () => state.list)
  return memberId !== null && state.owner === memberId ? held : null
}
