// @vitest-environment jsdom
//
// The round tabs (WS07 criterion 21): they say which round is shown with
// aria-pressed, with every switch off, and under newLook the selected one is
// FilterChip's selected style with a check mark rather than a navy fill.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const flags = vi.hoisted(() => ({ newLook: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (typeof key === 'string' && key in flags ? flags[key as keyof typeof flags] : Reflect.get(target, key)),
    }),
  }
})

const { RoundTabs } = await import('@/areas/live/components/RoundTabs')

afterEach(() => { cleanup(); flags.newLook = false })

describe('with every switch off', () => {
  it('marks the shown round pressed and the others not', () => {
    render(<RoundTabs rounds={[1, 2, 3]} current={2} onChange={() => {}} />)
    expect(screen.getByRole('button', { name: 'Round 2' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'Round 1' }).getAttribute('aria-pressed')).toBe('false')
  })
  it('asks for the round tapped', () => {
    const onChange = vi.fn()
    render(<RoundTabs rounds={[1, 2]} current={1} onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: 'Round 2' }))
    expect(onChange).toHaveBeenCalledWith(2)
  })
  it('keeps targets at least 44px high', () => {
    render(<RoundTabs rounds={[1]} current={1} onChange={() => {}} />)
    expect(screen.getByRole('button', { name: 'Round 1' }).className).toContain('min-h-11')
  })
})

describe('under newLook', () => {
  it('still says which round is shown, and shows it by a check mark and the chip tint, not a navy fill', () => {
    flags.newLook = true
    const { container } = render(<RoundTabs rounds={[1, 2]} current={2} onChange={() => {}} />)
    const on = screen.getByRole('button', { name: 'Round 2' })
    expect(on.getAttribute('aria-pressed')).toBe('true')
    expect(on.querySelector('svg')).not.toBeNull()
    const chip = on.closest('[data-slot="filter-chip"]') as HTMLElement
    expect(chip.className).toContain('bg-status-soon-tint')
    expect(container.innerHTML).not.toContain('bg-brand-navy')
    expect(screen.getByRole('button', { name: 'Round 1' }).getAttribute('aria-pressed')).toBe('false')
  })
})
