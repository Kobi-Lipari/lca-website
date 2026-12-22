// @vitest-environment jsdom
//
// The words of the live pages (WS07): no em or en dash in the list or the
// page, byes written in words with the standings' codes, and a game with no
// result yet read as "No result yet".
//
// PAIRINGS PAGE: this describe block belongs to the pairings and My board
// work. The standings, hall TV and print pages add their own describe blocks
// below.
import './holdLookOff'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { PairingsView } from '@/areas/live/pages/LivePairingsPage'
import { LIVE_FIXTURE } from './fixtures/liveFixture'

const DASH = /[–—]/

beforeEach(() => { Element.prototype.scrollIntoView = vi.fn() })
afterEach(cleanup)

describe('the pairings page', () => {
  function page(memberId: string | null) {
    const auth = { member: memberId ? { id: memberId } : null, registrations: [] } as unknown as AuthContextValue
    return render(
      <MemoryRouter>
        <AuthContext.Provider value={auth}>
          <PairingsView tournamentId="t1" data={LIVE_FIXTURE} checkedAt={Date.now()} onRefresh={() => {}} night={{ on: true, toggle: () => {} }} />
        </AuthContext.Provider>
      </MemoryRouter>,
    )
  }

  it('holds no em or en dash in what it draws', () => {
    const { container } = page('p2')
    expect(container.textContent).not.toMatch(DASH)
  })

  it('writes byes in words with the standings codes', () => {
    const { container } = page(null)
    expect(container.textContent).toContain('B · pairing bye, 1 point')
    expect(container.textContent).toContain('H · requested bye, ½ point')
  })

  it('leaves a game with no result blank, read as "No result yet"', () => {
    const { container } = page(null)
    const row = container.querySelector('[data-game-id="g3"]')!
    const cell = row.querySelectorAll('td')[3]
    expect(cell.textContent).toBe('No result yet')
    expect(cell.querySelector('.sr-only')).not.toBeNull()
  })

  it('writes a drawn game with ½', () => {
    const { container } = page(null)
    fireEvent.click(Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Round 1')!)
    expect(container.querySelector('[data-game-id="g2"]')!.textContent).toContain('½-½')
  })

  it('holds no em or en dash in its sources', () => {
    for (const f of ['pages/LivePairingsPage.tsx', 'components/PairingsList.tsx', 'components/MyBoardCard.tsx', 'components/MyPlayersStrip.tsx', 'components/FindYourBoard.tsx', 'components/RoundTabs.tsx', 'components/SectionChips.tsx', 'components/pairingsModel.ts']) {
      expect(readFileSync(join(__dirname, '../../src/areas/live', f), 'utf8'), f).not.toMatch(DASH)
    }
  })
})

