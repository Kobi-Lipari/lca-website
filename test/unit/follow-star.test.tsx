// @vitest-environment jsdom
//
// The follow star (WS07, followerAlerts): src/areas/live/components/FollowStar.tsx and the shared copy of the list
// behind it, src/areas/live/followsStore.ts, with the site's calls stood in for. It draws nothing while followerAlerts
// is off, for a visitor who is signed out, or before the list has arrived; once it draws it is a toggle button named
// "Follow <name>" with aria-pressed, asks the server once however many stars a page holds, shows what the server
// answers, and says a refusal in words. Every person here is made up.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const flags = vi.hoisted(() => ({ followerAlerts: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (key === 'followerAlerts' ? flags.followerAlerts : Reflect.get(target, key)),
    }),
  }
})

const auth = vi.hoisted(() => ({ member: { id: 'fx-me' } as { id: string } | null }))
vi.mock('@/contexts/auth-context', () => ({ useAuth: () => ({ member: auth.member }) }))

const calls = vi.hoisted(() => ({
  held: [] as Array<{ kind: string; key: string; createdAt: string }>,
  getFollows: vi.fn(),
  addFollow: vi.fn(),
  removeFollow: vi.fn(),
}))
vi.mock('@/areas/live/api', () => ({
  getFollows: calls.getFollows,
  addFollow: calls.addFollow,
  removeFollow: calls.removeFollow,
}))

const { FollowStar } = await import('@/areas/live/components/FollowStar')
const { resetFollows } = await import('@/areas/live/followsStore')

const AT = '2026-12-10 12:00:00'
/** The household's own US Chess IDs: the only players a star is offered for. */
const HOUSE = ['30000001', '30000002']

beforeEach(() => {
  flags.followerAlerts = true
  auth.member = { id: 'fx-me' }
  calls.held = []
  calls.getFollows.mockReset().mockImplementation(async () => calls.held)
  calls.addFollow.mockReset().mockImplementation(async (kind: string, key: string) => (calls.held = [...calls.held, { kind, key, createdAt: AT }]))
  calls.removeFollow.mockReset().mockImplementation(async (kind: string, key: string) => (calls.held = calls.held.filter((f) => !(f.kind === kind && f.key === key))))
  resetFollows()
})
afterEach(cleanup)

describe('when it draws nothing', () => {
  it('with followerAlerts off, and asks the server nothing', async () => {
    flags.followerAlerts = false
    const { container } = render(<FollowStar kind="player" householdKeys={HOUSE} targetKey="30000001" name="Maya Sample" />)
    await Promise.resolve()
    expect(container.innerHTML).toBe('')
    expect(calls.getFollows).not.toHaveBeenCalled()
  })

  it('signed out, and asks the server nothing', async () => {
    auth.member = null
    const { container } = render(<FollowStar kind="club" targetKey="c1" name="Sample Chess Club" />)
    await Promise.resolve()
    expect(container.innerHTML).toBe('')
    expect(calls.getFollows).not.toHaveBeenCalled()
  })

  it('while the list has not arrived, and after a failed load', async () => {
    calls.getFollows.mockRejectedValue(new Error('down'))
    const { container } = render(<FollowStar kind="event" targetKey="e1" name="Sample Open" />)
    await waitFor(() => expect(calls.getFollows).toHaveBeenCalled())
    expect(container.innerHTML).toBe('')
  })
})

describe('the control', () => {
  it('is a button named "Follow <name>", pressed when held, and unpressed when not', async () => {
    calls.held = [{ kind: 'player', key: '30000001', createdAt: AT }]
    render(
      <>
        <FollowStar kind="player" householdKeys={HOUSE} targetKey="30000001" name="Maya Sample" />
        <FollowStar kind="player" householdKeys={HOUSE} targetKey="30000002" name="Leo Sample" />
      </>,
    )
    const maya = await screen.findByRole('button', { name: 'Follow Maya Sample' })
    expect(maya.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'Follow Leo Sample' }).getAttribute('aria-pressed')).toBe('false')
    expect(calls.getFollows).toHaveBeenCalledTimes(1)
  })

  it('is at least 44px by its classes, and shows the word beside the star only when asked', async () => {
    const { rerender } = render(<FollowStar kind="club" targetKey="c1" name="Sample Chess Club" />)
    const button = await screen.findByRole('button', { name: 'Follow Sample Chess Club' })
    expect(button.className).toContain('min-h-11')
    expect(button.className).toContain('min-w-11')
    expect(button.textContent).toBe('')
    rerender(<FollowStar kind="club" targetKey="c1" name="Sample Chess Club" showWord />)
    expect(button.textContent).toContain('Follow')
  })

  it('follows on a press and leaves on the next, showing what the server answered', async () => {
    render(<FollowStar kind="event" targetKey="e1" name="Sample Open" showWord />)
    const button = await screen.findByRole('button', { name: 'Follow Sample Open' })
    fireEvent.click(button)
    await waitFor(() => expect(button.getAttribute('aria-pressed')).toBe('true'))
    expect(calls.addFollow).toHaveBeenCalledWith('event', 'e1')
    expect(button.textContent).toContain('Following')
    expect(screen.getByRole('status').textContent).toContain('Following Sample Open')
    fireEvent.click(button)
    await waitFor(() => expect(button.getAttribute('aria-pressed')).toBe('false'))
    expect(calls.removeFollow).toHaveBeenCalledWith('event', 'e1')
  })

  it('shares one copy between stars: a press on one moves the other beside the same target', async () => {
    render(
      <>
        <FollowStar kind="player" householdKeys={HOUSE} targetKey="30000001" name="Maya Sample" />
        <FollowStar kind="player" householdKeys={HOUSE} targetKey="30000001" name="Maya Sample again" />
      </>,
    )
    const [first, second] = [await screen.findByRole('button', { name: 'Follow Maya Sample' }), await screen.findByRole('button', { name: 'Follow Maya Sample again' })]
    fireEvent.click(first)
    await waitFor(() => expect(second.getAttribute('aria-pressed')).toBe('true'))
  })

  it('says a refusal in words and leaves the star as it was', async () => {
    calls.addFollow.mockRejectedValue(new Error('You can follow up to 200 players, clubs and events. Stop following one to add another.'))
    render(<FollowStar kind="player" householdKeys={HOUSE} targetKey="30000001" name="Maya Sample" />)
    const button = await screen.findByRole('button', { name: 'Follow Maya Sample' })
    fireEvent.click(button)
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('You can follow up to 200'))
    expect(button.getAttribute('aria-pressed')).toBe('false')
    expect(button.getAttribute('aria-disabled')).toBeNull()
  })

  it('ignores a second press while the first is on its way', async () => {
    let release: () => void = () => {}
    calls.addFollow.mockImplementation(() => new Promise((resolve) => { release = () => resolve([{ kind: 'player', key: '30000001', createdAt: AT }]) }))
    render(<FollowStar kind="player" householdKeys={HOUSE} targetKey="30000001" name="Maya Sample" />)
    const button = await screen.findByRole('button', { name: 'Follow Maya Sample' })
    fireEvent.click(button)
    fireEvent.click(button)
    expect(calls.addFollow).toHaveBeenCalledTimes(1)
    release()
    await waitFor(() => expect(button.getAttribute('aria-pressed')).toBe('true'))
  })
})

describe('the copy belongs to one member', () => {
  it('a different member starts with their own list, never the last one\'s', async () => {
    calls.held = [{ kind: 'player', key: '30000001', createdAt: AT }]
    const { rerender } = render(<FollowStar kind="player" householdKeys={HOUSE} targetKey="30000001" name="Maya Sample" />)
    expect((await screen.findByRole('button', { name: 'Follow Maya Sample' })).getAttribute('aria-pressed')).toBe('true')
    calls.held = []
    auth.member = { id: 'fx-other' }
    rerender(<FollowStar kind="player" householdKeys={HOUSE} targetKey="30000001" name="Maya Sample" />)
    await waitFor(() => expect(calls.getFollows).toHaveBeenCalledTimes(2))
    expect((await screen.findByRole('button', { name: 'Follow Maya Sample' })).getAttribute('aria-pressed')).toBe('false')
  })
  it('offers a player star only for the viewer\'s own household, and a club or event star to anyone', async () => {
    const { container } = render(
      <>
        <FollowStar kind="player" householdKeys={HOUSE} targetKey="30000001" name="Maya Sample" />
        <FollowStar kind="player" householdKeys={HOUSE} targetKey="39999999" name="Someone Else" />
        <FollowStar kind="player" targetKey="30000001" name="No household given" />
        <FollowStar kind="club" targetKey="club-1" name="Sample Chess Club" />
        <FollowStar kind="event" targetKey="event-1" name="Sample Open" />
      </>,
    )
    await waitFor(() => expect(screen.getByRole('button', { name: 'Follow Sample Chess Club' })).toBeTruthy())
    expect(screen.getByRole('button', { name: 'Follow Maya Sample' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Follow Sample Open' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Follow Someone Else' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Follow No household given' })).toBeNull()
    expect(container.querySelectorAll('button')).toHaveLength(3)
  })
})
