// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { TvClock } from '@/areas/live/components/TvClock'

const ms = Date.UTC(2026, 11, 10, 15, 30, 15)

describe('TvClock', () => {
  it('writes the time in words and hides the drawing from assistive tech', () => {
    const { container } = render(<TvClock nowMs={ms} showSeconds />)
    expect(screen.getByText('9:30 AM')).toBeTruthy()
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
  })
  it('draws a seconds hand only when asked', () => {
    const on = render(<TvClock nowMs={ms} showSeconds />)
    const withSeconds = on.container.querySelectorAll('line').length
    on.unmount()
    const off = render(<TvClock nowMs={ms} showSeconds={false} />)
    expect(off.container.querySelectorAll('line').length).toBe(withSeconds - 1)
  })
})
