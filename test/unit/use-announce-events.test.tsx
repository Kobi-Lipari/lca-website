// @vitest-environment jsdom
//
// useAnnounceEvents: a failed answer is not kept when asked turns false and then true again.
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const read = vi.hoisted(() => vi.fn())
vi.mock('@/areas/admin/api', () => ({ getMyAnnounceRequests: read }))

const { useAnnounceEvents } = await import('@/components/dashboard/rail/useAnnounceEvents')

afterEach(() => {
  cleanup()
  read.mockReset()
})

describe('useAnnounceEvents', () => {
  it('goes back to loading, not failed, when asked turns false and then true', async () => {
    read.mockRejectedValueOnce(new Error('down'))
    const { result, rerender } = renderHook(({ asked }) => useAnnounceEvents(asked), { initialProps: { asked: true } })
    await waitFor(() => expect(result.current.state).toBe('failed'))
    rerender({ asked: false })
    read.mockReturnValueOnce(new Promise(() => {}))
    act(() => rerender({ asked: true }))
    expect(result.current.state).toBe('loading')
  })
})
