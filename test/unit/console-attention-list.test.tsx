// @vitest-environment jsdom
// The "Needs your attention" list: a conflict says what was entered here and what the server has, and who set it
// and when when the server knows; a refusal says why; buttons are tap-sized and call back with the entry's key.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ConsoleAttentionList } from '@/areas/workspace/components/ConsoleAttentionList'
import type { OutboxEntry } from '@/areas/workspace/consoleOutbox'

afterEach(cleanup)

const base: OutboxEntry = {
  key: 'k1', userId: 'u1', eventId: 'e1', kind: 'result', targetId: 'g1', result: '1-0', expected: 'pending', label: 'Board 12',
  createdAt: Date.UTC(2026, 9, 24, 15, 0), updatedAt: 1, attempts: 0, state: 'conflict', serverResult: '1/2-1/2',
}

describe('the attention list', () => {
  it('names who entered the server\'s result and when', () => {
    render(<ConsoleAttentionList entries={[{ ...base, serverEnteredBy: 'Dana', serverEnteredAt: '2026-10-24T15:05:00Z' }]} onResolve={vi.fn()} onRetry={vi.fn()} onDismiss={vi.fn()} />)
    expect(screen.getByRole('region', { name: 'Needs your attention' }).textContent).toMatch(/the server now has 1\/2-1\/2 \(entered by Dana at \d{1,2}:05 [AP]M\)\./)
  })

  it('leaves the name out when the server did not say', () => {
    render(<ConsoleAttentionList entries={[base]} onResolve={vi.fn()} onRetry={vi.fn()} onDismiss={vi.fn()} />)
    expect(screen.getByRole('region').textContent).toMatch(/the server now has 1\/2-1\/2\./)
  })

  it('calls back with the key and the choice, and for a refusal offers try again and take it back', () => {
    const onResolve = vi.fn(); const onRetry = vi.fn(); const onDismiss = vi.fn()
    render(<ConsoleAttentionList entries={[base, { ...base, key: 'k2', state: 'refused', message: 'Closed' }]} onResolve={onResolve} onRetry={onRetry} onDismiss={onDismiss} />)
    fireEvent.click(screen.getByRole('button', { name: /Keep server/ }))
    fireEvent.click(screen.getByRole('button', { name: /Use mine/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    fireEvent.click(screen.getByRole('button', { name: 'Take it back' }))
    expect(onResolve.mock.calls).toEqual([['k1', 'kept_server'], ['k1', 'used_mine']])
    expect(onRetry).toHaveBeenCalledWith('k2')
    expect(onDismiss).toHaveBeenCalledWith('k2')
  })

  it('draws nothing when there is nothing to settle', () => {
    const { container } = render(<ConsoleAttentionList entries={[]} onResolve={vi.fn()} onRetry={vi.fn()} onDismiss={vi.fn()} />)
    expect(container.innerHTML).toBe('')
  })
})
