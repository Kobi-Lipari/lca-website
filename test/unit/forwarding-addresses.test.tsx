// @vitest-environment jsdom
//
// The Forwarding addresses section of the Mail archive page (src/areas/admin/ForwardingAddresses.tsx), with its two calls
// mocked: the name box takes a name or the whole address and sends one address, never a doubled one; an address that already
// has a row is not added over it; and a mistake is said before anything is sent. Every address is made up.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const calls = vi.hoisted(() => ({ save: vi.fn(), remove: vi.fn() }))
vi.mock('@/areas/admin/mailArchiveApi', () => ({
  saveForwarding: calls.save,
  removeForwarding: calls.remove,
  routeProblemWords: (e: unknown) => (e instanceof Error ? e.message : 'The change could not be saved.'),
}))

const { ForwardingAddresses } = await import('@/areas/admin/ForwardingAddresses')

const ROUTES = [{ address: 'president@louisianachess.org', destinations: ['holder@sample.test.lca'] }]

function draw() {
  const onRoutes = vi.fn()
  render(<ForwardingAddresses routes={ROUTES} canEdit onRoutes={onRoutes} />)
  const type = (name: string, people: string) => {
    fireEvent.change(screen.getByLabelText('Address (the part before the @)'), { target: { value: name } })
    fireEvent.change(screen.getByLabelText(/^People it is passed on to/), { target: { value: people } })
    fireEvent.click(screen.getByRole('button', { name: 'Save address' }))
  }
  return { onRoutes, type }
}

beforeEach(() => {
  calls.save.mockReset()
  calls.remove.mockReset()
  calls.save.mockImplementation(async (address: string, destinations: string[]) => [...ROUTES, { address, destinations }])
})
afterEach(cleanup)

describe('adding a forwarding address', () => {
  it('sends the address a plain name means', async () => {
    const { type, onRoutes } = draw()
    type(' Treasurer ', 'one@sample.test.lca')
    await waitFor(() => expect(calls.save).toHaveBeenCalledWith('treasurer@louisianachess.org', ['one@sample.test.lca']))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('treasurer@louisianachess.org is saved. It takes effect for the next message.'))
    expect(onRoutes).toHaveBeenCalledTimes(1)
  })

  it('sends the same address when the whole address is typed, never a doubled one', async () => {
    const { type } = draw()
    type('Info@LouisianaChess.org', 'one@sample.test.lca')
    await waitFor(() => expect(calls.save).toHaveBeenCalledWith('info@louisianachess.org', ['one@sample.test.lca']))
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('info@louisianachess.org is saved.'))
  })

  it('does not add over an address that already has a row, typed as a name or whole, and keeps what was typed', () => {
    const { type, onRoutes } = draw()
    for (const name of ['president', 'President@louisianachess.org']) {
      type(name, 'someone.else@sample.test.lca')
      expect(screen.getByRole('alert').textContent).toBe('president@louisianachess.org already has a row. Choose Change on its row to change who it is passed on to.')
    }
    expect(calls.save).not.toHaveBeenCalled()
    expect(onRoutes).not.toHaveBeenCalled()
    expect((screen.getByLabelText(/^People it is passed on to/) as HTMLTextAreaElement).value).toBe('someone.else@sample.test.lca')
  })

  it('still changes an existing row through Change', async () => {
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'Change president@louisianachess.org' }))
    fireEvent.change(screen.getByLabelText(/^People it is passed on to/), { target: { value: 'new.holder@sample.test.lca' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(calls.save).toHaveBeenCalledWith('president@louisianachess.org', ['new.holder@sample.test.lca']))
  })

  it('says what is wrong with an address at another domain and sends nothing', () => {
    const { type } = draw()
    type('president@example.org', 'one@sample.test.lca')
    expect(screen.getByRole('alert').textContent).toContain('Write the part before the @ of an @louisianachess.org address')
    expect(calls.save).not.toHaveBeenCalled()
  })
})
