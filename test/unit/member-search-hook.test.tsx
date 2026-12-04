// @vitest-environment jsdom
// test/unit/member-search-hook.test.tsx
// useMemberSearch (src/areas/admin/useMemberSearch.ts), the pickers' search of the paging plan's second part: Board
// seats, the Directors window and the Email page ask the server for members by name or email, rather than working them
// out from the whole list. The server is asked a quarter of a second after the last key, by name and email alone; the
// members already chosen are left out here, reading further pages until six are left; an answer to older words is
// dropped; and "searched" names only words that were answered. The timers are faked, so nothing waits on the clock.
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiAdminMember, ApiAdminMembersPage } from '@/lib/api'

const api = vi.hoisted(() => ({ adminFindMembers: vi.fn() }))
vi.mock('@/lib/api', () => ({ adminFindMembers: api.adminFindMembers }))
const { useMemberSearch, MEMBER_SEARCH_WAIT_MS } = await import('@/areas/admin/useMemberSearch')

/** n made-up members, Player 01 and on, by name. */
const players = (n: number): ApiAdminMember[] => Array.from({ length: n }, (_, i) => {
  const k = String(i + 1).padStart(2, '0')
  return { id: `m-${k}`, full_name: `Player ${k}`, email: `player-${k}@example.org`, uscf_id: null, membership_status: 'active', membership_expiry: null }
})

/** A server over these members: pages of the matches by name, as GET /api/admin/members answers. */
function serve(list: ApiAdminMember[]) {
  api.adminFindMembers.mockImplementation(async ({ q, limit = 50, offset = 0 }: { q: string; limit?: number; offset?: number }): Promise<ApiAdminMembersPage> => {
    const found = list.filter((m) => m.full_name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q))
    const page = found.slice(offset, offset + limit)
    return { members: page, total: found.length, all: list.length, unclaimed: 0, nextOffset: offset + page.length < found.length ? offset + page.length : null }
  })
}

/** Lets the wait pass and the answers come back. */
const wait = () => act(async () => { await vi.advanceTimersByTimeAsync(MEMBER_SEARCH_WAIT_MS) })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  api.adminFindMembers.mockReset()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('useMemberSearch', () => {
  it('asks the server a quarter of a second after the last key, by name and email alone, and offers six', async () => {
    serve(players(20))
    const { result, rerender } = renderHook(({ typed }) => useMemberSearch(typed), { initialProps: { typed: '' } })
    expect(result.current).toEqual({ matches: [], searched: '', failed: false })
    rerender({ typed: ' Player ' })
    await act(async () => { await vi.advanceTimersByTimeAsync(MEMBER_SEARCH_WAIT_MS - 1) })
    expect(api.adminFindMembers).not.toHaveBeenCalled()
    expect(result.current.searched).toBe('')
    await wait()
    expect(api.adminFindMembers).toHaveBeenCalledTimes(1)
    expect(api.adminFindMembers).toHaveBeenCalledWith({ q: 'player', match: 'name-email', limit: 50, offset: 0 })
    expect(result.current.matches.map((m) => m.id)).toEqual(['m-01', 'm-02', 'm-03', 'm-04', 'm-05', 'm-06'])
    expect(result.current.searched).toBe('player')
  })

  it('leaves out the members already chosen, reading the next page when the first leaves fewer than six', async () => {
    serve(players(60))
    const chosen = players(48).map((m) => m.id)
    const { result } = renderHook(() => useMemberSearch('player', { exclude: chosen }))
    await wait()
    expect(api.adminFindMembers.mock.calls.map(([asked]) => asked.offset)).toEqual([0, 50])
    expect(result.current.matches.map((m) => m.id)).toEqual(['m-49', 'm-50', 'm-51', 'm-52', 'm-53', 'm-54'])
  })

  it('asks nothing under the least letters, and says only words that were answered', async () => {
    serve(players(3))
    const { result, rerender } = renderHook(({ typed }) => useMemberSearch(typed, { minLength: 2 }), { initialProps: { typed: 'p' } })
    await wait()
    expect(api.adminFindMembers).not.toHaveBeenCalled()
    expect(result.current.searched).toBe('')
    rerender({ typed: 'zz' })
    expect(result.current.searched).toBe('')
    await wait()
    expect(result.current).toEqual({ matches: [], searched: 'zz', failed: false })
  })

  it('drops an answer to older words, and says when the search could not be answered', async () => {
    let answerFirst!: (page: ApiAdminMembersPage) => void
    api.adminFindMembers.mockImplementationOnce(() => new Promise((resolve) => { answerFirst = resolve }))
    const { result, rerender } = renderHook(({ typed }) => useMemberSearch(typed), { initialProps: { typed: 'player 0' } })
    await wait()
    api.adminFindMembers.mockRejectedValueOnce(new Error('Forbidden'))
    rerender({ typed: 'player 01' })
    await wait()
    await act(async () => answerFirst({ members: players(6), total: 6, all: 6, unclaimed: 0, nextOffset: null }))
    expect(result.current).toEqual({ matches: [], searched: 'player 01', failed: true })
  })
})
