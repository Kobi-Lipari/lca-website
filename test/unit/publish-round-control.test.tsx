// @vitest-environment jsdom
//
// The console's Publish round control (WS08): it says in words whether players can see the round, asks before it
// publishes or takes back, says what players will see, reports the result in its status line and the server's
// reason when it is refused, and offers nothing to someone who cannot edit. Every name is made up.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PublishRoundControl, describeRound, type PublishApi } from '@/areas/workspace'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
afterEach(cleanup)

const answer = (published: boolean[], changed = true, resultsEntered = 0) => ({
  round: 2, changed, resultsEntered, liveState: 'live', currentRound: 2,
  sections: published.map((p, i) => ({ id: `s${i}`, name: ['Open', 'Under 1200'][i], published: p })),
})
const api = (over: Partial<PublishApi> = {}, start = [false]): PublishApi => ({
  get: async () => answer(start), publish: async () => answer(start.map(() => true)), unpublish: async () => answer(start.map(() => false)), ...over,
})
const draw = (a: PublishApi, canEdit = true) => render(<PublishRoundControl tournamentId="t1" round={2} canEdit={canEdit} api={a} />)

describe('describeRound', () => {
  it('says each state in plain words', () => {
    expect(describeRound(2, [])).toBe('Round 2 has no pairings yet. Pair it first.')
    expect(describeRound(2, answer([false]).sections)).toBe('Round 2 is not published. Players cannot see its pairings yet.')
    expect(describeRound(2, answer([true]).sections)).toBe('Round 2 is published. Players can see its pairings.')
    expect(describeRound(2, answer([true, false]).sections)).toBe('Round 2 is published for Open. Not yet for Under 1200.')
  })
})

describe('PublishRoundControl', () => {
  it('asks first, says what players will see, then publishes and reports it', async () => {
    const publish = vi.fn(async () => answer([true]))
    draw(api({ publish }))
    fireEvent.click(await screen.findByRole('button', { name: 'Publish round 2' }))
    expect(screen.getByText('Players will see pairings for round 2.')).toBeTruthy()
    expect(publish).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Publish round 2' }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Round 2 is published. Players can now see its pairings.'))
    expect(publish).toHaveBeenCalledWith('t1', 2)
    expect(screen.getByRole('button', { name: 'Take back round 2' })).toBeTruthy()
  })

  it('cancel changes nothing', async () => {
    const publish = vi.fn()
    draw(api({ publish }))
    fireEvent.click(await screen.findByRole('button', { name: 'Publish round 2' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(publish).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Publish round 2' })).toBeTruthy()
  })

  it('takes a round back after asking', async () => {
    const unpublish = vi.fn(async () => answer([false]))
    draw(api({ unpublish }, [true]))
    fireEvent.click(await screen.findByRole('button', { name: 'Take back round 2' }))
    expect(screen.getByText('Players will no longer see pairings for round 2.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Take back round 2' }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Round 2 is taken back. Players no longer see its pairings.'))
    expect(unpublish).toHaveBeenCalledWith('t1', 2, false)
  })

  it('warns when results are entered and takes the round back only with force', async () => {
    const unpublish = vi.fn(async () => answer([false]))
    draw(api({ get: async () => answer([true], true, 3), unpublish }))
    fireEvent.click(await screen.findByRole('button', { name: 'Take back round 2' }))
    expect(screen.getByText('Players will no longer see pairings for round 2. Its 3 entered results will be hidden from players too.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Take back round 2' }))
    await waitFor(() => expect(unpublish).toHaveBeenCalledWith('t1', 2, true))
  })

  it('sends no force when no result is entered', async () => {
    const unpublish = vi.fn(async () => answer([false]))
    draw(api({ unpublish }, [true]))
    fireEvent.click(await screen.findByRole('button', { name: 'Take back round 2' }))
    fireEvent.click(screen.getByRole('button', { name: 'Take back round 2' }))
    await waitFor(() => expect(unpublish).toHaveBeenCalledWith('t1', 2, false))
  })

  it('shows the server\'s reason when a publish is refused', async () => {
    draw(api({ publish: async () => { throw new Error('Publish round 1 first. Players see rounds in order.') } }))
    fireEvent.click(await screen.findByRole('button', { name: 'Publish round 2' }))
    fireEvent.click(screen.getByRole('button', { name: 'Publish round 2' }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Publish round 1 first. Players see rounds in order.'))
  })

  it('offers both buttons when only some sections are published', async () => {
    draw(api({}, [true, false]))
    expect(await screen.findByRole('button', { name: 'Publish round 2' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Take back round 2' })).toBeTruthy()
  })

  it('offers no button to someone who cannot edit, or for a round with no pairings', async () => {
    draw(api(), false)
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('not published'))
    expect(screen.queryByRole('button')).toBeNull()
    cleanup()
    draw(api({ get: async () => answer([]) }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('no pairings'))
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('has a polite status line that is there from the first paint', () => {
    draw(api())
    expect(screen.getByRole('status').getAttribute('aria-live')).toBe('polite')
  })
})
