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
const { useMemberSearch, memberSearchWords, MEMBER_SEARCH_WAIT_MS, MEMBER_EMAILS_MAX, MEMBER_SEARCH_MAX } = await import('@/areas/admin/useMemberSearch')
const { MEMBERS_EMAILS_MAX, MEMBERS_SEARCH_MAX } = await import('../../domain/contracts/members')
const { ApiError } = await import('@/lib/http')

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
    expect(result.current).toEqual({ matches: [], searched: '', failed: false, refused: false, tooMany: false })
    rerender({ typed: ' Player ' })
    await act(async () => { await vi.advanceTimersByTimeAsync(MEMBER_SEARCH_WAIT_MS - 1) })
    expect(api.adminFindMembers).not.toHaveBeenCalled()
    expect(result.current.searched).toBe('')
    await wait()
    expect(api.adminFindMembers).toHaveBeenCalledTimes(1)
    expect(api.adminFindMembers).toHaveBeenCalledWith({ q: 'player', match: 'name-email', limit: 200, offset: 0 })
    expect(result.current.matches.map((m) => m.id)).toEqual(['m-01', 'm-02', 'm-03', 'm-04', 'm-05', 'm-06'])
    expect(result.current.searched).toBe('player')
  })

  it('leaves out the members already chosen, reading the next page when the first leaves fewer than six', async () => {
    serve(players(260))
    const chosen = players(198).map((m) => m.id)
    const { result } = renderHook(() => useMemberSearch('player', { exclude: chosen }))
    await wait()
    expect(api.adminFindMembers.mock.calls.map(([asked]) => asked.offset)).toEqual([0, 200])
    expect(result.current.matches.map((m) => m.id)).toEqual(['m-199', 'm-200', 'm-201', 'm-202', 'm-203', 'm-204'])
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
    expect(result.current).toEqual({ matches: [], searched: 'zz', failed: false, refused: false, tooMany: false })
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
    expect(result.current).toEqual({ matches: [], searched: 'player 01', failed: true, refused: false, tooMany: false })
  })

  it('says a refusal apart from a failure, and stops reading pages once newer words are typed', async () => {
    api.adminFindMembers.mockRejectedValueOnce(new ApiError('Forbidden', 403))
    const { result, rerender } = renderHook(({ typed }) => useMemberSearch(typed), { initialProps: { typed: 'player' } })
    await wait()
    expect(result.current).toMatchObject({ failed: true, refused: true })
    expect(memberSearchWords(result.current)).toBe('Your role cannot search the members.')
    // A search over many pages: the first page answers only after newer words are typed, and no second page is read.
    serve(players(450))
    let answerFirst!: () => void
    const realServe = api.adminFindMembers.getMockImplementation()!
    api.adminFindMembers.mockImplementationOnce((asked: { q: string }) => new Promise((resolve) => { answerFirst = () => resolve(realServe(asked)) }))
    rerender({ typed: 'player 0' })
    await wait()
    rerender({ typed: 'player 01' })
    const before = api.adminFindMembers.mock.calls.length
    await act(async () => answerFirst())
    expect(api.adminFindMembers.mock.calls.length).toBe(before)
  })

  it('offers each member once, and asks for more letters when every page read holds only members already chosen', async () => {
    const list = players(5)
    // The same member at the end of one page and the start of the next, as an add between two reads can do.
    api.adminFindMembers.mockResolvedValueOnce({ members: list.slice(0, 3), total: 5, all: 5, unclaimed: 0, nextOffset: 3 })
    api.adminFindMembers.mockResolvedValueOnce({ members: list.slice(2), total: 5, all: 5, unclaimed: 0, nextOffset: null })
    const once = renderHook(() => useMemberSearch('player'))
    await wait()
    expect(once.result.current.matches.map((m) => m.id)).toEqual(['m-01', 'm-02', 'm-03', 'm-04', 'm-05'])
    once.unmount()
    serve(players(2500))
    const { result } = renderHook(() => useMemberSearch('player', { exclude: players(2500).map((m) => m.id) }))
    await wait()
    expect(result.current).toMatchObject({ matches: [], tooMany: true, failed: false })
    expect(memberSearchWords(result.current)).toBe('Type more of the name or email.')
  })

  it('asks at most as many addresses at a time, and searches at most as many characters, as the server takes', () => {
    expect(MEMBER_EMAILS_MAX).toBe(MEMBERS_EMAILS_MAX)
    expect(MEMBER_SEARCH_MAX).toBe(MEMBERS_SEARCH_MAX)
  })
})
