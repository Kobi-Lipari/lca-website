// @vitest-environment jsdom
//
// For someone with the Admin panel, My LCA counts what Needs attention holds, so it never says they are caught up
// while something waits there.
import { renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { attentionItems, type AttentionFacts } from '@/components/dashboard/dashboardTabs'
import { NO_FACTS, todoRows, type TodoFacts } from '@/components/dashboard/rail/todoRules'

const api = vi.hoisted(() => ({ adminGetQueue: vi.fn(async () => ({ items: [], total: 3, counts: {} })) }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/areas/admin/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/areas/admin/api')>()), ...api }))

const { useWaitingCounts } = await import('@/components/dashboard/useWaitingCounts')

const now = new Date('2026-12-26T18:00:00Z')

describe('what My LCA lists for an officer', () => {
  it('asks for the Needs attention count only for who has the Admin panel', async () => {
    const ask = { announceRequests: false, region: false, notDelivered: false }
    const { result } = renderHook(() => useWaitingCounts({ ...ask, queue: true } as never, true))
    await waitFor(() => expect((result.current as { needsAttention?: number }).needsAttention).toBe(3))
    api.adminGetQueue.mockClear()
    renderHook(() => useWaitingCounts(ask as never, true))
    expect(api.adminGetQueue).not.toHaveBeenCalled()
  })

  it('has a To do row for it, and none when it is empty', () => {
    const rows = (needsAttention: number) => todoRows({ ...NO_FACTS, needsAttention } as TodoFacts, now)
    expect(rows(3).map((r) => [r.words, r.action])).toEqual([['3 items in Needs attention', { kind: 'link', href: '/admin/needs-attention' }]])
    expect(rows(1)[0].words).toBe('1 item in Needs attention')
    expect(rows(0)).toEqual([])
  })

  it('has it on the tabs page too', () => {
    const facts = { sections: ['admin'], ticketsAnswered: 0, announceRequests: null, announceSection: null, announceHref: '/', clubRequests: null, eventsInReview: null, reviewSection: null, notDelivered: null, notDeliveredSection: null, needsAttention: 2 }
    expect(attentionItems(facts as unknown as AttentionFacts).map((i) => [i.words, i.href])).toEqual([['2 items in Needs attention', '/admin/needs-attention']])
  })

  it('words an event waiting for review plainly', () => {
    expect(todoRows({ ...NO_FACTS, reviewItem: 'admin', eventsInReview: 1 }, now)[0].words).toBe('1 event is waiting for approval')
    expect(todoRows({ ...NO_FACTS, reviewItem: 'admin', eventsInReview: 2 }, now)[0].words).toBe('2 events are waiting for approval')
  })
})
