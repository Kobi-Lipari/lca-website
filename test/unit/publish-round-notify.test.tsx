// @vitest-environment jsdom
//
// The console's "Email followers and parents" choice on Publish round (WS07, roundAlerts): a checkbox in the confirm
// step, off every time, drawn only while roundAlerts is on, that says in words what it does and how many emails to
// expect, and asks the server for them only when it is ticked. Every name is made up.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const flags = vi.hoisted(() => ({ roundAlerts: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, { get: (target, key) => (key === 'roundAlerts' ? flags.roundAlerts : Reflect.get(target, key)) }),
  }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))

const { PublishRoundControl } = await import('@/areas/workspace')
import type { PublishApi } from '@/areas/workspace'

beforeEach(() => { flags.roundAlerts = true })
afterEach(cleanup)

const answer = (published: boolean, emailCount?: number | null) => ({
  round: 2, changed: true, resultsEntered: 0, liveState: 'live', currentRound: 2,
  sections: [{ id: 's0', name: 'Open', published }], ...(emailCount === undefined ? {} : { emailCount }),
})
const api = (publish: PublishApi['publish'], emailCount?: number | null): PublishApi => ({
  get: async () => answer(false, emailCount), publish, unpublish: async () => answer(false),
})
const draw = (a: PublishApi) => render(<PublishRoundControl tournamentId="t1" round={2} canEdit api={a} />)
const ask = async () => fireEvent.click(await screen.findByRole('button', { name: 'Publish round 2' }))

describe('Email followers and parents', () => {
  it('is off by default, says so in words, and publishes without asking for emails', async () => {
    const publish = vi.fn(async () => answer(true))
    draw(api(publish, 12))
    await ask()
    const box = screen.getByRole('checkbox', { name: 'Email followers and parents' }) as HTMLInputElement
    expect(box.checked).toBe(false)
    expect(screen.getByText('Off: players can see the pairings on the site, and no emails go out.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Publish round 2' }))
    await waitFor(() => expect(publish).toHaveBeenCalledWith('t1', 2))
  })

  it('asks for the emails only when ticked, says how many to expect, and is off again afterwards', async () => {
    const publish = vi.fn(async () => answer(true))
    draw(api(publish, 12))
    await ask()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Email followers and parents' }))
    expect(screen.getByText('About 12 emails will go out, one for each address. Players who turned them off are left out.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Publish round 2' }))
    await waitFor(() => expect(publish).toHaveBeenCalledWith('t1', 2, true))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Round 2 is published. Players can now see its pairings. Emails are going out.'))
    // A later ask starts from off again.
    fireEvent.click(await screen.findByRole('button', { name: 'Take back round 2' }))
    expect(screen.queryByRole('checkbox', { name: 'Email followers and parents' })).toBeNull()
  })

  it('says "1 email" for one, and plain words when the server gave no count', async () => {
    draw(api(vi.fn(), 1))
    await ask()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Email followers and parents' }))
    expect(screen.getByText('About 1 email will go out, one for each address. Players who turned them off are left out.')).toBeTruthy()
    cleanup()
    draw(api(vi.fn(), null))
    await ask()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Email followers and parents' }))
    expect(screen.getByText('Emails will go out, one for each address. Players who turned them off are left out.')).toBeTruthy()
  })

  it('cancel puts the choice back to off', async () => {
    draw(api(vi.fn(), 3))
    await ask()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Email followers and parents' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await ask()
    expect((screen.getByRole('checkbox', { name: 'Email followers and parents' }) as HTMLInputElement).checked).toBe(false)
  })

  it('draws no checkbox while roundAlerts is off, and never asks for emails then', async () => {
    flags.roundAlerts = false
    const publish = vi.fn(async () => answer(true))
    draw(api(publish, 5))
    await ask()
    expect(screen.queryByRole('checkbox')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Publish round 2' }))
    await waitFor(() => expect(publish).toHaveBeenCalledWith('t1', 2))
  })
})
