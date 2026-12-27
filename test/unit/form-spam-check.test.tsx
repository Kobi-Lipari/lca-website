// @vitest-environment jsdom
//
// The spam check on the Contact page, the Website help page's new ticket form, the honor roll's Missing years card and
// the Scholastic page's Ask a person form (src/components/forms/FormSpamCheck.tsx). With no site key built in, each
// form draws no widget, asks for no token and sends none. With a site key each draws the widget, holds back its send
// with words until the widget hands over a token, sends the token with its body, and clears the token after a send
// fails. The widget itself is stood in for by a button that hands over a made-up token; the provider is never called.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const calls = vi.hoisted(() => ({ contact: [] as unknown[], support: [] as unknown[], fail: false, widgets: 0, refreshes: [] as number[] }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/contexts/auth-context', async () => ({
  AuthContext: (await import('react')).createContext(null),
  useAuth: () => ({ user: null, member: null }),
}))
vi.mock('@/areas/clubs/components/SpamCheck', () => ({
  SpamCheck: ({ onToken, refresh = 0, reserveSpace }: { onToken: (t: string | null) => void; refresh?: number; reserveSpace?: boolean }) => {
    calls.widgets++
    calls.refreshes.push(refresh)
    return <button type="button" data-reserve={String(Boolean(reserveSpace))} onClick={() => onToken(`token-${refresh}`)}>Pass the check</button>
  },
}))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getBoardSeats: async () => [],
  getMyTickets: async () => ({ tickets: [] }),
  submitContact: async (form: unknown) => {
    calls.contact.push(form)
    if (calls.fail) throw new Error('refused')
    return {}
  },
  createSupportTicket: async (form: unknown) => {
    calls.support.push(form)
    if (calls.fail) throw new Error('refused')
    return { ticketId: 't1' }
  },
}))

const { ContactPage } = await import('@/pages/ContactPage')
const { SupportPage } = await import('@/pages/SupportPage')
const { MissingYears } = await import('@/areas/events/components/MissingYears')
const { AskAPerson } = await import('@/areas/events/components/AskAPerson')
const { SPAM_CHECK_WAIT } = await import('@/components/forms/FormSpamCheck')

beforeEach(() => {
  Object.assign(calls, { contact: [], support: [], fail: false, widgets: 0, refreshes: [] })
  vi.unstubAllEnvs()
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const check = () => screen.queryByRole('button', { name: 'Pass the check' })

const FORMS = [
  {
    name: 'the Contact page',
    draw: async () => {
      render(<MemoryRouter><ContactPage /></MemoryRouter>)
      await screen.findByLabelText('Send to')
      type('Name', 'A Reader'); type('Email', 'reader@example.com'); type('Subject', 'A question'); type('Message', 'Hello.')
    },
    send: 'Send message',
    sent: () => calls.contact,
    wait: () => screen.getByText(SPAM_CHECK_WAIT),
  },
  {
    name: 'the Website help form',
    draw: async () => {
      window.history.replaceState(null, '', '/support?new=1')
      render(<MemoryRouter initialEntries={['/support?new=1']}><SupportPage /></MemoryRouter>)
      await screen.findByText('New ticket')
      type('Name', 'A Reader'); type('Email', 'reader@example.com'); type('Subject', 'A question'); type('Describe your issue', 'Hello.')
    },
    send: 'Create ticket',
    sent: () => calls.support,
    wait: () => screen.getByText(SPAM_CHECK_WAIT),
  },
  {
    name: 'the Missing years card',
    draw: async () => {
      render(<MissingYears />)
      fireEvent.click(screen.getByRole('button', { name: 'Tell the board' }))
      type('Your name', 'A Reader'); type('Your email', 'reader@example.com'); type('The year, the title and the champion', '2014, someone')
    },
    send: 'Send to the board',
    sent: () => calls.contact,
    wait: () => screen.getByText(SPAM_CHECK_WAIT),
  },
  {
    name: 'the Ask a person form',
    draw: async () => {
      render(<AskAPerson send={async (m) => { calls.contact.push(m); if (calls.fail) throw new Error('refused') }} />)
      type('Your name', 'A Reader'); type('Your email', 'reader@example.com'); type('Your message', 'Hello.')
    },
    send: 'Send',
    sent: () => calls.contact,
    wait: () => screen.getByText(SPAM_CHECK_WAIT),
  },
]

describe.each(FORMS)('$name and the spam check', (form) => {
  it('draws no widget and sends no token while no site key is built in', async () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', '')
    await form.draw()
    expect(check()).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: form.send }))
    await waitFor(() => expect(form.sent()).toHaveLength(1))
    expect(form.sent()[0]).not.toHaveProperty('token', expect.anything())
    expect(calls.widgets).toBe(0)
  })

  it('draws the widget in a held place with a site key, holds the send until a token comes, then sends it', async () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'example-made-up-site-key')
    await form.draw()
    expect(check()!.getAttribute('data-reserve')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: form.send }))
    form.wait()
    expect(form.sent()).toHaveLength(0)
    fireEvent.click(check()!)
    fireEvent.click(screen.getByRole('button', { name: form.send }))
    await waitFor(() => expect(form.sent()).toHaveLength(1))
    expect(form.sent()[0]).toMatchObject({ token: 'token-0' })
  })

  it('clears the spent token and draws the widget afresh when the send fails', async () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'example-made-up-site-key')
    calls.fail = true
    await form.draw()
    fireEvent.click(check()!)
    fireEvent.click(screen.getByRole('button', { name: form.send }))
    await waitFor(() => expect(form.sent()).toHaveLength(1))
    await waitFor(() => expect(calls.refreshes).toContain(1))
    // The old token is gone: pressing send again waits for a new one.
    fireEvent.click(screen.getByRole('button', { name: form.send }))
    form.wait()
    expect(form.sent()).toHaveLength(1)
    fireEvent.click(check()!)
    fireEvent.click(screen.getByRole('button', { name: form.send }))
    await waitFor(() => expect(form.sent()).toHaveLength(2))
    expect(form.sent()[1]).toMatchObject({ token: 'token-1' })
  })
})
