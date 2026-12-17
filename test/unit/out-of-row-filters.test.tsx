// @vitest-environment jsdom
//
// A town, region or partner-events filter set by a homepage chip is named on the Tournaments page's row, each with a
// button that takes just it off.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { OutOfRowFilters } from '@/components/tournaments/OutOfRowFilters'
import { DEFAULT_QUERY } from '@/areas/events/tournamentFilters'

afterEach(cleanup)

describe('OutOfRowFilters', () => {
  it('draws nothing when no such filter is in force', () => {
    const { container } = render(<OutOfRowFilters query={DEFAULT_QUERY} onRemove={() => {}} />)
    expect(container.textContent).toBe('')
  })

  it('names a town, a region and partner events, each with its own remove button', () => {
    const onRemove = vi.fn()
    render(<OutOfRowFilters query={{ ...DEFAULT_QUERY, city: 'New Orleans', region: 'North Louisiana', partnerOnly: true }} onRemove={onRemove} />)
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Type: Run by another group only', 'Town: New Orleans', 'Region: North Louisiana'])
    fireEvent.click(screen.getByRole('button', { name: 'Remove Town filter: New Orleans' }))
    expect(onRemove).toHaveBeenCalledWith('city')
  })
})
