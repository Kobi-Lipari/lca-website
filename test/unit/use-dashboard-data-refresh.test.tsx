// @vitest-environment jsdom
// The quiet read after a return from the payment page (decision 126, step 7):
// refresh() sets the entries and nothing else. The service is mocked.
import { readFileSync } from 'node:fs'

import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ getMe: vi.fn(), getMyTickets: vi.fn() }))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getMe: api.getMe,
  getMyTickets: api.getMyTickets,
}))

import { useDashboardData } from '@/components/dashboard/useDashboardData'

const first = { member: { id: 'm1', full_name: 'First' }, registrations: [{ id: 'r1' }], children: [{ id: 'c1', full_name: 'Kid' }] }
const second = { member: { id: 'm1', full_name: 'Second' }, registrations: [{ id: 'r2' }], children: [] }

describe('useDashboardData refresh', () => {
  it('sets the entries only: no loading, no onMemberLoaded, member and children as they were', async () => {
    api.getMe.mockResolvedValueOnce(first)
    api.getMyTickets.mockResolvedValue({ tickets: [] })
    const onMemberLoaded = vi.fn()
    const { result } = renderHook(() => useDashboardData('u1', onMemberLoaded))
    await waitFor(() => expect(result.current.loadingData).toBe(false))
    expect(onMemberLoaded).toHaveBeenCalledTimes(1)

    api.getMe.mockResolvedValueOnce(second)
    await act(async () => { await result.current.refresh() })
    expect(result.current.loadingData).toBe(false)
    expect(onMemberLoaded).toHaveBeenCalledTimes(1)
    expect(result.current.registrations).toEqual(second.registrations)
    expect(result.current.member).toEqual(first.member)
    expect(result.current.children).toEqual(first.children)
  })

  it('a dropped connection is said in plain words, not the browser\'s', async () => {
    api.getMe.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    api.getMyTickets.mockResolvedValue({ tickets: [] })
    const { result } = renderHook(() => useDashboardData('u1', vi.fn()))
    await waitFor(() => expect(result.current.loadingData).toBe(false))
    expect(result.current.loadError).toBe('Your page could not be loaded. Check your connection and try again.')
  })

  it('DashboardPage passes it as onRefresh', () => {
    const page = readFileSync('src/pages/DashboardPage.tsx', 'utf8')
    expect(page).toMatch(/onRefresh=\{refresh\}/)
  })
})
