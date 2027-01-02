// @vitest-environment jsdom
//
// The print and QR kit's sheets (WS07): the official logo on the hall poster
// and the final report of an LCA event and nowhere else; an event a member
// created carries its "Organized by" line and no logo, name block or rook
// mark, its QR centres plain; scores written with formatScore.
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { LiveResponse } from '@/areas/live/api'
import { PrintKit } from '@/areas/live/components/PrintKit'
import { scoresBefore, type SheetName } from '@/areas/live/components/printKitModel'

afterEach(cleanup)

const tb = { modifiedMedian: 1.5, solkoff: 3.5, cumulative: 4, oppCumulative: 7.5, blacks: 1 }
const data: LiveResponse = {
  version: 'v1',
  updatedAt: '2026-10-24T15:00:00.000Z',
  tournament: {
    id: 't1', name: 'Sample Open', location: 'Kenner, LA', venue: null, date: '2026-10-24', endDate: null, timeControl: 'G/90+30',
    rounds: 3, status: 'active', liveState: 'live', currentRound: 3, tvLayout: 'cycle', tvShowStandings: true,
  },
  schedule: [{ round: 3, date: '2026-10-24', time: '14:30' }],
  sections: [{ id: 's1', name: 'Open', roomNote: null, players: 2 }],
  publications: [],
  games: [
    { id: 'g1', round: 1, board: 1, section: 'Open', sectionId: 's1', whiteId: 'a', blackId: 'b', whiteName: 'Ada Sample', blackName: 'Ben Sample', whiteRating: 1800, blackRating: 1700, result: '1-0' },
    { id: 'g2', round: 3, board: 1, section: 'Open', sectionId: 's1', whiteId: 'a', blackId: 'b', whiteName: 'Ada Sample', blackName: 'Ben Sample', whiteRating: 1800, blackRating: 1700, result: 'pending' },
  ],
  standings: [
    { member_id: 'a', full_name: 'Ada Sample', section: 'Open', rating: 1800, score: 10.5, wins: 10, draws: 1, losses: 0, place: 1, placeLabel: '1', tiebreaks: tb },
    { member_id: 'b', full_name: 'Ben Sample', section: 'Open', rating: 1700, score: 0, wins: 0, draws: 0, losses: 1, place: 2, placeLabel: '2', tiebreaks: tb },
  ],
  progress: { round: 3, confirmed: 0, total: 1 },
}

const kit = (sheet: SheetName, extra: { memberEvent?: { organizer: string } | null; manager?: boolean } = {}) =>
  render(<PrintKit data={data} sheet={sheet} section="all" round={3} manager={extra.manager ?? false} memberEvent={extra.memberEvent} phoneUrl="https://louisianachess.org/tournaments/t1/pairings" />)

const logo = (c: HTMLElement) => c.querySelector('[data-slot="lca-logo"]')

describe('the official logo', () => {
  it('sits on the hall poster and the final report of an LCA event', () => {
    for (const sheet of ['poster', 'final'] as const) {
      // The final report is drawn for the people who manage the event.
      const { container } = kit(sheet, { manager: sheet === 'final' })
      expect(logo(container)).not.toBeNull()
      cleanup()
    }
  })

  it('sits on no other sheet', () => {
    for (const sheet of ['board', 'alpha', 'standings', 'wall'] as const) {
      const { container } = kit(sheet)
      expect(logo(container)).toBeNull()
      cleanup()
    }
    expect(logo(kit('checklist', { manager: true }).container)).toBeNull()
  })
})

describe('a member-created event', () => {
  const memberEvent = { organizer: 'Sample Organizer' }

  it('carries the Organized by line and no logo, name block or rook mark on any sheet', () => {
    for (const sheet of ['poster', 'board', 'alpha', 'standings', 'wall', 'final'] as const) {
      const { container } = kit(sheet, { memberEvent, manager: sheet === 'final' })
      expect(container.textContent).toContain('Organized by Sample Organizer. Not an LCA event.')
      expect(logo(container)).toBeNull()
      expect(container.querySelector('[data-slot="lca-mark"]')).toBeNull()
      expect(container.textContent).not.toContain('Louisiana Chess Association')
      for (const q of container.querySelectorAll('[data-qr-center]')) expect(q.getAttribute('data-qr-center')).toBe('plain')
      cleanup()
    }
  })

  it('puts the rook mark at the centre of an LCA event QR code', () => {
    const { container } = kit('poster')
    expect(container.querySelector('[data-qr-center="mark"]')).not.toBeNull()
  })
})

describe('scores and titles', () => {
  it('writes a score going into a round with the half, 10½ never 1½', () => {
    const many = Array.from({ length: 10 }, (_, i) => ({ ...data.games[0]!, id: `x${i}`, round: i + 1, result: '1-0' }))
    many.push({ ...data.games[0]!, id: 'd', round: 11, result: '1/2-1/2' })
    const scores = scoresBefore(many, 12)
    expect(scores.get('a')).toBe(10.5)
    const { container } = render(<PrintKit data={{ ...data, tournament: { ...data.tournament, rounds: 12 }, games: [...many, { ...data.games[1]!, round: 12 }] }} sheet="board" section="Open" round={12} manager={false} phoneUrl="https://x.example/p" />)
    expect(container.textContent).toContain('10½')
    expect(container.textContent).not.toContain('1½')
  })

  it('titles the sheets by round and section, with the order as a small line and the report foot line', () => {
    const board = kit('board').container
    expect(board.querySelector('h1')?.textContent).toBe('Pairings · Round 3 · Open')
    expect(board.textContent).toContain('By board')
    expect(board.textContent).toContain('A result reported on a phone counts only once the TD confirms it.')
    cleanup()
    const alpha = kit('alpha').container
    expect(alpha.textContent).toContain('Alphabetical by player')
    expect(alpha.textContent).not.toContain('find your name')
    cleanup()
    expect(kit('standings').container.querySelector('h1')?.textContent).toBe('Standings · after Round 1 · Open')
  })

  it('prints Modified Median, the first tiebreak, before Solkoff on the standings', () => {
    const sheet = kit('standings').container
    expect([...sheet.querySelectorAll('thead th')].map((th) => th.textContent)).toEqual(['Place', 'Player', 'Rating', 'Points', 'Modified Median', 'Solkoff', 'Cumulative'])
    expect([...sheet.querySelectorAll('tbody tr')[0]!.children].map((c) => c.textContent)).toEqual(['1', 'Ada Sample', '1800', '10½', '1½', '3½', '4'])
  })

  it('says when a playoff decided the order, and leaves playoff games out of the points', () => {
    expect(kit('standings').container.textContent).not.toContain('playoff')
    cleanup()
    const decided = { ...data, standings: data.standings.map((s) => ({ ...s, playoff: true as const })) }
    const { container } = render(<PrintKit data={decided} sheet="standings" section="Open" round={3} manager={false} phoneUrl="https://x.example/p" />)
    expect(container.textContent).toContain('A playoff decided the order of Ada Sample and Ben Sample. Playoff games do not count in points or tiebreaks.')
    const games = [data.games[0]!, { ...data.games[0]!, id: 'p', round: 4 }]
    expect(scoresBefore(games, 5, 3).get('a')).toBe(1)
  })

  it('shows the checklist to managers only and no dash anywhere', () => {
    expect(kit('checklist', { manager: false }).container.textContent).toBe('')
    cleanup()
    const { container } = kit('checklist', { manager: true })
    expect(container.textContent).toContain('US Chess rating report checklist')
    for (const sheet of ['poster', 'board', 'alpha', 'standings', 'wall', 'final'] as const) {
      cleanup()
      expect(kit(sheet, { manager: sheet === 'final' }).container.textContent).not.toMatch(/[–—]/)
    }
  })
})
