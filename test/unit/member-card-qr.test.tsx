// @vitest-environment jsdom
//
// The member card's signed QR on the page and in the console (memberCardQr): /dashboard/card draws the
// code from the card GET /api/me/card answers, with Show my card opening it at 240 pixels and Escape
// closing it; the last good copy is drawn when the next ask fails, and says so; with the switch off
// nothing is asked or drawn. The console's scan field sends what a keyboard-wedge scanner types, on
// Enter, and says in one line what happened. The card, the tokens and the answers are made up.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const flags = { eventDayCard: true, memberCardQr: true }
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (typeof key === 'string' && key in flags ? flags[key as keyof typeof flags] : Reflect.get(target, key)),
    }),
  }
})
const events = vi.hoisted(() => ({ getEventMode: vi.fn() }))
vi.mock('@/areas/eventday/eventDayApi', () => events)
const cardApi = vi.hoisted(() => ({ getMyCard: vi.fn(), checkInWithCard: vi.fn() }))
vi.mock('@/areas/membership/cardApi', () => cardApi)
const auth = vi.hoisted(() => ({ member: null as null | Record<string, unknown> }))
vi.mock('@/contexts/auth-context', () => ({ useAuth: () => ({ member: auth.member }) }))

const { MyCardPage } = await import('@/pages/MyCardPage')
const { clearKeptCard } = await import('@/areas/membership/useMyCard')
const { CardScanField } = await import('@/areas/workspace/components/CardScanField')

const TOKEN = 'v1.s.eyJwIjoibWVtYmVyLWNhcmQiLCJjIjp7Im0iOiJtZW0tMSJ9LCJlIjoxNzgxMDAwMDAwfQ.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
const answer = { memberId: 'mem-1', name: 'Maya Fontenot', tier: 'Individual', status: 'active', validThrough: '2027-03-14', token: TOKEN, expiresAt: '2999-01-01T00:00:00.000Z' }
const member = { id: 'mem-1', full_name: 'Maya Fontenot', membership_status: 'active', membership_expiry: '2027-03-14', uscf_id: '30188264' }

beforeEach(() => {
  window.localStorage.clear()
  auth.member = member
  events.getEventMode.mockResolvedValue({ kind: 'none' })
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  flags.eventDayCard = true
  flags.memberCardQr = true
})

const page = () => render(
  <MemoryRouter initialEntries={['/dashboard/card']}>
    <Routes>
      <Route path="/dashboard/card" element={<MyCardPage />} />
      <Route path="/dashboard" element={<p>My LCA home</p>} />
    </Routes>
  </MemoryRouter>,
)

describe('/dashboard/card with the QR', () => {
  it('draws the code from the card the server answers, and Show my card opens it at 240 pixels; Escape closes it', async () => {
    cardApi.getMyCard.mockResolvedValue(answer)
    page()
    const small = await screen.findByRole('img', { name: 'Check-in code for Maya Fontenot' })
    expect(small.getAttribute('width')).toBe('160')
    fireEvent.click(screen.getByRole('button', { name: 'Show my card' }))
    const dialog = await screen.findByRole('dialog')
    const big = Array.from(dialog.querySelectorAll('svg[role="img"]'))[0]
    expect(big.getAttribute('width')).toBe('240')
    expect(dialog.contains(document.activeElement)).toBe(true)
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('keeps the last good copy when the next ask fails, says so, and draws nothing from another member\'s copy', async () => {
    cardApi.getMyCard.mockResolvedValueOnce(answer).mockRejectedValue(new Error('offline'))
    const first = page()
    await screen.findByRole('img', { name: 'Check-in code for Maya Fontenot' })
    first.unmount()
    page()
    await screen.findByRole('img', { name: 'Check-in code for Maya Fontenot' })
    expect((await screen.findAllByRole('status')).some((el) => /^No connection\. Showing the code from /.test(el.textContent ?? ''))).toBe(true)
    cleanup()
    auth.member = { ...member, id: 'mem-2', full_name: 'Remy Guidry' }
    cardApi.getMyCard.mockRejectedValue(new Error('offline'))
    page()
    expect(await screen.findByText(/Your code could not load/)).toBeTruthy()
    expect(screen.queryByRole('img', { name: /Check-in code/ })).toBeNull()
  })

  it('says a copy past its own expiry has expired and needs a connection', async () => {
    cardApi.getMyCard.mockResolvedValueOnce({ ...answer, expiresAt: '2020-01-01T00:00:00.000Z' }).mockRejectedValue(new Error('offline'))
    page()
    expect(await screen.findByText('This code has expired. Connect to the internet and open this page again.')).toBeTruthy()
  })

  it('with the switch off, asks nothing and draws no code', async () => {
    flags.memberCardQr = false
    page()
    expect(await screen.findByText(/You’re not in an event right now/)).toBeTruthy()
    expect(cardApi.getMyCard).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Show my card' })).toBeNull()
    expect(document.querySelector('[data-slot="member-card-qr"]')).toBeNull()
  })
})

describe('the card kept on the device', () => {
  it('is forgotten by clearKeptCard, which sign-out calls', async () => {
    cardApi.getMyCard.mockResolvedValue(answer)
    page()
    await screen.findByRole('img', { name: 'Check-in code for Maya Fontenot' })
    expect(window.localStorage.getItem('lca.memberCard.v1')).toContain('mem-1')
    clearKeptCard()
    expect(window.localStorage.getItem('lca.memberCard.v1')).toBeNull()
  })

  it('shows nothing of the first member once the signed-in member changes, and drops their copy', async () => {
    cardApi.getMyCard.mockImplementation(async () => (auth.member?.id === 'mem-2' ? new Promise(() => {}) : answer))
    const view = page()
    await screen.findByRole('img', { name: 'Check-in code for Maya Fontenot' })
    auth.member = { ...member, id: 'mem-2', full_name: 'Remy Guidry' }
    view.rerender(
      <MemoryRouter initialEntries={['/dashboard/card']}>
        <Routes><Route path="/dashboard/card" element={<MyCardPage />} /></Routes>
      </MemoryRouter>,
    )
    expect(screen.queryByRole('img', { name: /Check-in code for Maya/ })).toBeNull()
    expect(window.localStorage.getItem('lca.memberCard.v1')).toBeNull()
  })
})

describe('the console\'s scan field', () => {
  it('queues a card scanned while the last is being checked, sends them in order, and says so', async () => {
    let release: (v: unknown) => void = () => {}
    cardApi.checkInWithCard.mockImplementationOnce(() => new Promise((resolve) => { release = resolve }))
    cardApi.checkInWithCard.mockResolvedValueOnce({ name: 'Remy Guidry', membership: 'pending', alreadyHere: false })
    render(<CardScanField tournamentId="t-1" />)
    const field = screen.getByLabelText('Scan a member card') as HTMLInputElement
    expect(field.maxLength).toBe(4096)
    fireEvent.change(field, { target: { value: `  ${TOKEN}\n` } })
    fireEvent.submit(field.closest('form')!)
    fireEvent.change(field, { target: { value: 'second-token' } })
    fireEvent.submit(field.closest('form')!)
    expect(screen.getByRole('status').textContent).toBe('Still checking the last card…')
    expect(cardApi.checkInWithCard).toHaveBeenCalledTimes(1)
    expect(cardApi.checkInWithCard).toHaveBeenLastCalledWith('t-1', TOKEN)
    release({ name: 'Maya Fontenot', membership: 'active', alreadyHere: false })
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Checked in Remy Guidry, membership pending.'))
    expect(cardApi.checkInWithCard).toHaveBeenLastCalledWith('t-1', 'second-token')
  })

  it('sends the typed token on Enter, clears, keeps focus, and says who was checked in', async () => {
    cardApi.checkInWithCard.mockResolvedValue({ name: 'Maya Fontenot', membership: 'active', alreadyHere: false })
    const done = vi.fn()
    render(<CardScanField tournamentId="t-1" onCheckedIn={done} />)
    const field = screen.getByLabelText('Scan a member card') as HTMLInputElement
    field.focus()
    fireEvent.change(field, { target: { value: TOKEN } })
    fireEvent.submit(field.closest('form')!)
    expect(cardApi.checkInWithCard).toHaveBeenCalledWith('t-1', TOKEN)
    expect((await screen.findByRole('status')).textContent).toBe('Checked in Maya Fontenot, membership active.')
    expect(field.value).toBe('')
    expect(document.activeElement).toBe(field)
    expect(done).toHaveBeenCalledTimes(1)
  })

  it('says already here for a second scan, and the server\'s plain words for a refusal', async () => {
    cardApi.checkInWithCard.mockResolvedValueOnce({ name: 'Maya Fontenot', membership: 'expired', alreadyHere: true })
    cardApi.checkInWithCard.mockRejectedValueOnce(new Error('This is not a valid LCA card.'))
    const done = vi.fn()
    render(<CardScanField tournamentId="t-1" onCheckedIn={done} />)
    const field = screen.getByLabelText('Scan a member card')
    fireEvent.change(field, { target: { value: TOKEN } })
    fireEvent.submit(field.closest('form')!)
    expect((await screen.findByRole('status')).textContent).toBe('Maya Fontenot is already here, membership expired.')
    fireEvent.change(field, { target: { value: 'garbage' } })
    fireEvent.submit(field.closest('form')!)
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Not checked in. This is not a valid LCA card.'))
    expect(done).toHaveBeenCalledTimes(1)
  })

  it('asks for a scan when the field is empty and sends nothing', async () => {
    render(<CardScanField tournamentId="t-1" />)
    fireEvent.submit(screen.getByLabelText('Scan a member card').closest('form')!)
    expect(screen.getByRole('status').textContent).toBe('Scan a member card first.')
    expect(cardApi.checkInWithCard).not.toHaveBeenCalled()
  })
})
