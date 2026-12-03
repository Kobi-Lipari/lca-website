// @vitest-environment jsdom
//
// Admin's Members list and "No name yet" (decision 103, memberImport): an
// account made ahead by "Add past members" carries a placeholder name until
// the person gives theirs. With the switch on the heading counts such
// accounts ("2 total, of which 1 with no name yet") and a third choice,
// "No name yet", lists only them; the choices say which is chosen with
// aria-pressed and a check mark, in sentence case. With the switch off the
// table is as it was. Every member here is made up.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiAdminMember } from '@/lib/api'
import { PAST_MEMBER_NAME } from '@domain/members/pastMember'

const flags = vi.hoisted(() => ({ memberImport: true }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (key === 'memberImport' ? flags.memberImport : Reflect.get(target, key)),
    }),
  }
})

const { MembersTable } = await import('@/areas/admin/components/MembersTable')

function member(id: string, name: string, status: string): ApiAdminMember {
  return {
    id, email: `${id}@example.org`, full_name: name, uscf_id: null, membership_status: status, membership_expiry: null,
    role: 'member', club_id: null, club_name: null,
  }
}

const NAMED = member('player-one', 'Player One', 'active')
const IMPORTED = member('player-two', PAST_MEMBER_NAME, 'none')

beforeEach(() => {
  flags.memberImport = true
})
afterEach(() => {
  cleanup()
})

const heading = () => screen.getByRole('heading', { level: 2 }).textContent?.replace(/\s+/g, ' ').trim()
const choice = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement
const rowsText = () => [...document.querySelectorAll('tbody tr')].map((row) => row.textContent ?? '')
const draw = (members: ApiAdminMember[] = [NAMED, IMPORTED]) => render(<MembersTable members={members} />)

describe('with memberImport on', () => {
  it('counts the accounts with no name yet in the heading of All members', () => {
    draw()
    fireEvent.click(choice('All members'))
    expect(heading()).toBe('Members · 2 total, of which 1 with no name yet')
  })

  it('has "No name yet" as a third choice after Active only and All members', () => {
    draw()
    const choices = screen.getAllByRole('button').filter((b) => ['Active only', 'All members', 'No name yet'].includes(b.textContent ?? ''))
    expect(choices.map((b) => b.textContent)).toEqual(['Active only', 'All members', 'No name yet'])
  })

  it('lists only the account with no name yet when that choice is made, under its own heading', () => {
    draw()
    fireEvent.click(choice('No name yet'))
    expect(heading()).toBe('Members · 1 with no name yet')
    const rows = rowsText()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toContain(PAST_MEMBER_NAME)
    expect(rows[0]).not.toContain('Player One')
  })

  it('lists every member under All members', () => {
    draw()
    fireEvent.click(choice('All members'))
    const rows = rowsText()
    expect(rows).toHaveLength(2)
    expect(rows.join('|')).toContain('Player One')
    expect(rows.join('|')).toContain(PAST_MEMBER_NAME)
  })

  it('says which choice is made with aria-pressed, one at a time', () => {
    draw()
    const pressed = () => ['Active only', 'All members', 'No name yet'].map((n) => choice(n).getAttribute('aria-pressed'))
    expect(pressed()).toEqual(['true', 'false', 'false'])
    fireEvent.click(choice('All members'))
    expect(pressed()).toEqual(['false', 'true', 'false'])
    fireEvent.click(choice('No name yet'))
    expect(pressed()).toEqual(['false', 'false', 'true'])
    fireEvent.click(choice('Active only'))
    expect(pressed()).toEqual(['true', 'false', 'false'])
  })

  it('writes the choices in sentence case, not capitalised by style', () => {
    draw()
    for (const name of ['Active only', 'All members', 'No name yet']) expect(choice(name).className).not.toContain('capitalize')
  })

  it('marks the choice made with a check mark as well as colour, one at a time', () => {
    draw()
    const checks = () => ['Active only', 'All members', 'No name yet'].map((n) => choice(n).querySelectorAll('svg').length)
    expect(checks()).toEqual([1, 0, 0])
    fireEvent.click(choice('No name yet'))
    expect(checks()).toEqual([0, 0, 1])
    expect(choice('No name yet').querySelector('svg')!.getAttribute('aria-hidden')).toBe('true')
  })

  it('says only the total when no account is without a name', () => {
    draw([NAMED, member('player-three', 'Player Three', 'none')])
    fireEvent.click(choice('All members'))
    expect(heading()).toBe('Members · 2 total')
  })

  it('shows an empty list under "No name yet" when no account is without a name, with a heading of 0', () => {
    draw([NAMED])
    fireEvent.click(choice('No name yet'))
    expect(heading()).toBe('Members · 0 with no name yet')
    expect(rowsText().join('')).not.toContain('Player One')
  })

  it('keeps the active heading as it was, whatever the count of unnamed accounts', () => {
    draw()
    expect(heading()).toBe('Members · 1 active')
  })

  it('searches every member, named or not, and says so in the usual words', () => {
    draw()
    fireEvent.change(screen.getByPlaceholderText(/Search name/), { target: { value: 'player-two' } })
    expect(heading()).toBe('Members · 1 match of 2')
    expect(rowsText()).toHaveLength(1)
    expect(choice('No name yet').disabled).toBe(true)
  })
})

describe('with memberImport off', () => {
  beforeEach(() => {
    flags.memberImport = false
  })

  it('has no "No name yet" choice', () => {
    draw()
    expect(screen.queryByRole('button', { name: 'No name yet' })).toBeNull()
    expect(choice('Active only')).toBeTruthy()
    expect(choice('All members')).toBeTruthy()
  })

  it('says "2 total", with no word of names, for the same two members', () => {
    draw()
    fireEvent.click(choice('All members'))
    expect(heading()).toBe('Members · 2 total')
    expect(document.body.textContent).not.toContain('no name yet')
  })

  it('keeps the choices as they were: capitalised by style, with no check mark', () => {
    draw()
    expect(choice('Active only').className).toContain('capitalize')
    expect(choice('Active only').querySelector('svg')).toBeNull()
  })

  it('still says which choice is made with aria-pressed', () => {
    draw()
    expect(choice('Active only').getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(choice('All members'))
    expect(choice('All members').getAttribute('aria-pressed')).toBe('true')
  })
})
