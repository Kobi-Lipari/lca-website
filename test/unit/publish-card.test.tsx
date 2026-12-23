// @vitest-environment jsdom
//
// "What players see" on the manage page's Rounds tab: it opens on the latest paired round, can go back to an earlier
// one, and reads the round's state again when its boards change. Every name is made up.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import type { ApiTournamentGame } from '@/lib/api'

const get = vi.hoisted(() => vi.fn(async (_id: string, round: number) => ({ round, changed: false, resultsEntered: 0, liveState: 'live', currentRound: 1, sections: [{ id: 's', name: 'Open', published: round === 1 }] })))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/areas/live/api', async (original) => ({ ...(await original<object>()), adminGetRoundPublication: get }))

import { PublishCard } from '@/pages/tournamentManage/PublishCard'

afterEach(cleanup)
const game = (round: number, white: string) => ({ id: `g${round}`, round, board: 1, section: 'Open', white_member_id: white, black_member_id: 'b', result: 'pending' }) as unknown as ApiTournamentGame
const card = (games: ApiTournamentGame[]) => <MemoryRouter><PublishCard tournamentId="t" games={games} canEdit /></MemoryRouter>

it('draws nothing before a round is paired', () => {
  const { container } = render(card([]))
  expect(container.textContent).toBe('')
})

it('opens on the latest paired round, goes back to an earlier one, and asks again after a board changes', async () => {
  const { rerender } = render(card([game(1, 'a'), game(2, 'a')]))
  expect(await screen.findByRole('button', { name: 'Publish round 2' })).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Round to publish'), { target: { value: '1' } })
  expect(await screen.findByRole('button', { name: 'Take back round 1' })).toBeTruthy()
  const before = get.mock.calls.length
  rerender(card([game(1, 'c'), game(2, 'a')]))
  await waitFor(() => expect(get.mock.calls.length).toBe(before + 1))
})
