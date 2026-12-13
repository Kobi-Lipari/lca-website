// @vitest-environment jsdom
//
// The homepage date block for a multi-day event: the range's separator is drawn by an
// after:content class holding an en dash escape. A doubled backslash in that class made
// Tailwind emit a rule that painted nothing useful ("1618", "SatMon"), so the class must
// hold exactly one backslash.
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { HomeDateBlock } from '@/components/home/HomeDateBlock'

afterEach(cleanup)

describe('HomeDateBlock range separator', () => {
  it('uses the single-backslash en dash class on the day, weekday and (when months differ) month', () => {
    const { container } = render(<HomeDateBlock value="2026-01-16" endValue="2026-01-18" />)
    const block = container.querySelector('[data-slot="home-date-block"][data-range]')!
    expect(block).toBeTruthy()
    const visible = [...block.querySelectorAll('[aria-hidden="true"]')].map((n) => n.textContent)
    expect(visible).toEqual(['Jan', '1618', 'FriSun'])
    const dashed = [...block.querySelectorAll('span[class*="after:content"]')]
    expect(dashed.map((n) => n.textContent)).toEqual(['16', 'Fri'])
    for (const n of dashed) {
      expect(n.getAttribute('class')).toContain("after:content-['\\2013']")
      expect(n.getAttribute('class')).not.toContain('\\\\')
    }
  })

  it('draws the month separator when the range crosses months', () => {
    const { container } = render(<HomeDateBlock value="2026-01-30" endValue="2026-02-01" />)
    const dashed = [...container.querySelectorAll('span[class*="after:content"]')]
    expect(dashed.map((n) => n.textContent)).toEqual(['Jan', '30', 'Fri'])
  })
})
