// @vitest-environment jsdom
//
// Small fixes on the club, news, member lookup, bylaws, contact and admin pages.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: null } }) } },
}))

const { LinkedText } = await import('@/components/LinkedText')
const { FromTheClubs } = await import('@/areas/events/components/FromTheClubs')
const { withScheme } = await import('@/areas/clubs/editor')
const { EditorField } = await import('@/areas/clubs/components/EditorBasics')
const { MembersTable } = await import('@/areas/admin/components/MembersTable')
const { ContentsRail } = await import('@/areas/governance/components/ContentsRail')
const { ContactPage } = await import('@/pages/ContactPage')
const { AdminHome } = await import('@/areas/admin/components/AdminHome')

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const signedIn = (role: string, clubId: string | null = null) =>
  ({ role, member: { id: 'm1', full_name: 'Player One', club_id: clubId }, user: { id: 'm1', email: 'player.one@example.org' } }) as unknown as AuthContextValue

describe('a web address in news text', () => {
  it('is a link, without the punctuation that ends the sentence', () => {
    const { container } = render(<p><LinkedText text="Entry form: https://example.org/blitz?x=1. Bring a clock (http://example.org/a)." /></p>)
    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['https://example.org/blitz?x=1', 'http://example.org/a'])
    expect(container.textContent).toBe('Entry form: https://example.org/blitz?x=1. Bring a clock (http://example.org/a).')
  })

  it('is the only thing read as markup', () => {
    render(<p><LinkedText text={'<b>bold</b> javascript:alert(1)'} /></p>)
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText('<b>bold</b> javascript:alert(1)')).toBeTruthy()
  })
})

describe('"Post your club’s news"', () => {
  const clubs = [{ id: 'n1', club_id: 'c1', club_name: 'Example Club', club_color: null, title: 'News', news_date: '2026-12-01', excerpt: '' }]
  const linkFor = (auth: AuthContextValue | null) => {
    render(<AuthContext.Provider value={auth}><MemoryRouter><FromTheClubs clubs={clubs} /></MemoryRouter></AuthContext.Provider>)
    return screen.getByRole('link', { name: /Post your club/ }).getAttribute('href')
  }

  it('takes a club’s rep to their club’s News tab', () => {
    expect(linkFor(signedIn('club_rep', 'c9'))).toBe('/my/club/c9?tab=news')
  })

  it.each([null, signedIn('member', 'c9')])('takes anyone else to the contact form', (auth) => {
    expect(linkFor(auth)).toBe('/contact?subject=club')
  })
})

describe('a club’s website typed without https', () => {
  it('gets it, and nothing else is changed', () => {
    expect(withScheme('example.org/capital')).toBe('https://example.org/capital')
    for (const as of ['https://example.org', 'http://example.org', 'name@example.org', 'our website', 'javascript:alert(1)', '']) {
      expect(withScheme(as), as).toBe(as)
    }
  })

  it('gets it on leaving the box', () => {
    function Box() {
      const [value, setValue] = useState('')
      return <EditorField field="websiteUrl" label="Website" type="url" value={value} onChange={setValue} />
    }
    render(<Box />)
    const box = screen.getByLabelText('Website') as HTMLInputElement
    fireEvent.change(box, { target: { value: 'www.example.org' } })
    fireEvent.blur(box)
    expect(box.value).toBe('https://www.example.org')
  })
})

describe('the member lookup', () => {
  it('offers no "No name yet" choice to someone who only looks members up', () => {
    render(<MembersTable members={[]} lookup />)
    expect(screen.getByRole('button', { name: /All members/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'No name yet' })).toBeNull()
  })
})

describe('the bylaws contents', () => {
  it('never marks a part that sticks beside the text as the one being read', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockReturnValue(document.body)
    render(
      <>
        <ContentsRail items={[{ id: 'first', label: 'First' }, { id: 'beside', label: 'Beside' }]} />
        <div id="first" />
        <div id="beside" style={{ position: 'sticky' }} />
      </>,
    )
    const rail = screen.getByRole('navigation', { name: 'Contents' })
    expect(within(rail).getByRole('link', { name: 'First' }).getAttribute('aria-current')).toBe('location')
    expect(within(rail).getByRole('link', { name: 'Beside' }).getAttribute('aria-current')).toBeNull()
  })
})

describe('the contact form, signed in', () => {
  it('fills the name and email, and lists officers before regional representatives', async () => {
    const seat = (id: string, role: string, category: string) => ({ id, slug: id, role, category, holder_name: 'Player Two', holder_count: 1 })
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ seats: [seat('south', 'South Representative', 'regional_rep'), seat('president', 'President', 'officer')] }))))
    render(<AuthContext.Provider value={signedIn('member')}><MemoryRouter><ContactPage /></MemoryRouter></AuthContext.Provider>)
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Player One')
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('player.one@example.org')
    await waitFor(() => expect(within(screen.getByLabelText('Send to')).getAllByRole('option')).toHaveLength(3))
    expect(within(screen.getByLabelText('Send to')).getAllByRole('option').map((o) => (o as HTMLOptionElement).value)).toEqual(['', 'president', 'south'])
  })
})

describe('the admin home’s latest changes', () => {
  it('names who acted, and leaves an address as written where there is no name', () => {
    const line = (id: string, actor_email: string, actor_name: string | null) =>
      ({ id, actor_id: id, actor_email, actor_name, action: 'role_change', target_member_id: null, target_label: null, detail: null, created_at: '2026-12-01 12:00:00' })
    render(
      <MemoryRouter>
        <AdminHome state={{ queue: null, automations: null, error: null, reload: async () => {} } as never} canMark={false} viewOnly
          audit={[line('a', 'one@example.org', 'Player One'), line('b', 'two@example.org', null)]} />
      </MemoryRouter>,
    )
    expect(screen.getByText('Player One changed a role.', { exact: false })).toBeTruthy()
    expect(screen.getByText('two@example.org changed a role.', { exact: false })).toBeTruthy()
  })
})
