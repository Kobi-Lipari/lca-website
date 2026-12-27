// @vitest-environment jsdom
//
// The new /membership page (WS12), src/pages/NewMembershipPage.tsx: its
// sections in order, no amount or bar in "What your dues do", the treasurer's
// report link or the one plain line when none is published, no member-price
// wording, "300+" on the page, "US Chess ID" wording, every price read from
// the one price list, and the household optimizer's two questions.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { MEMBERSHIP_TIER_PRICES as P } from '@domain/membership/tiers'

const gov = vi.hoisted(() => ({ getGovernanceDocuments: vi.fn() }))
const flags = vi.hoisted(() => ({ membershipChooser: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, joinPath: true, get membershipChooser() { return flags.membershipChooser } } }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/areas/governance/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/areas/governance/api')>()),
  ...gov,
}))

const { NewMembershipPage } = await import('@/pages/NewMembershipPage')

function renderPage() {
  const auth = { user: null, member: null, session: null, role: null, loading: false, memberLoading: false } as unknown as AuthContextValue
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/membership']}>
        <NewMembershipPage />
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

beforeEach(() => gov.getGovernanceDocuments.mockResolvedValue([]))
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  flags.membershipChooser = true
})

describe('new membership page', () => {
  it('draws the sections in order', async () => {
    renderPage()
    await act(async () => {})
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(headings).toEqual([
      'What you get',
      'Pick by who it covers',
      'Am I a member?',
      'What your dues do',
      'How membership works',
      'Questions',
      'Want to give beyond your dues?',
    ])
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Join 300+ Louisiana chess players')
  })

  it('shows the four memberships as one group with prices from the price list, Adult chosen, and no button on any of them (membershipChooser on)', async () => {
    renderPage()
    await act(async () => {})
    const prices = { adult: P.adult, scholastic: P.scholastic, family: P.family, senior: P.senior }
    for (const [id, price] of Object.entries(prices)) {
      const row = screen.getByTestId(`tier-${id}`)
      expect(within(row).getByText(`$${price}`)).toBeTruthy()
      expect(within(row).queryAllByRole('link')).toHaveLength(0)
      expect(within(row).queryAllByRole('button')).toHaveLength(0)
    }
    expect((screen.getByRole('radio', { name: /Adult/ }) as HTMLInputElement).checked).toBe(true)
    expect(document.querySelectorAll('input[name="membership-tier"]')).toHaveLength(4)
    expect(
      screen.getByText(`With 1 child, Adult + Scholastic ($${P.adult + P.scholastic}) costs less. With 2 it is a tie ($${P.adult + 2 * P.scholastic}), and Family is one membership for everyone. With 3 Family saves $${P.adult + 3 * P.scholastic - P.family}.`),
    ).toBeTruthy()
    expect(screen.getByText('Prices are per year and are what you pay. There are no fees on top.')).toBeTruthy()
  })

  it('has one button that names the choice and its price and follows it into the first question of the join form, with a Renew link beside it', async () => {
    renderPage()
    await act(async () => {})
    const join = () => screen.getByRole('link', { name: /^Join as / })
    expect(join().textContent).toBe(`Join as Adult, $${P.adult}`)
    expect(join().getAttribute('href')).toBe('/join?tier=adult&step=about')
    fireEvent.click(screen.getByRole('radio', { name: /Family/ }))
    expect(join().textContent).toBe(`Join as Family, $${P.family}`)
    expect(join().getAttribute('href')).toBe('/join?tier=family&step=about')
    expect(screen.getAllByRole('link', { name: 'Renew' }).length).toBeGreaterThan(0)
    // The hero's buttons are outlined, so the one gold button of the page is the one that joins (the browser spec test/a11y/one-gold.spec.ts reads it as drawn).
    const hero = screen.getByRole('heading', { level: 1 }).closest('section') as HTMLElement
    for (const link of within(hero).getAllByRole('link')) expect(link.className, link.textContent ?? '').not.toMatch(/bg-lca-gold(?![/\w-])/)
  })

  it('with membershipChooser off, keeps the four tier cards of the first build, each with its own Join and Renew into the guided path', async () => {
    flags.membershipChooser = false
    renderPage()
    await act(async () => {})
    for (const [id, price] of Object.entries({ adult: P.adult, scholastic: P.scholastic, family: P.family, senior: P.senior })) {
      const card = document.querySelector(`[data-tier="${id}"]`) as HTMLElement
      expect(card).not.toBeNull()
      expect(within(card).getByText(`$${price}`)).toBeTruthy()
    }
    const adult = document.querySelector('[data-tier="adult"]') as HTMLElement
    expect(within(adult).getByRole('link', { name: 'Join Adult' }).getAttribute('href')).toBe('/join?tier=adult')
    expect(within(adult).getByRole('link', { name: 'Renew' }).getAttribute('href')).toBe('/renew?tier=adult')
    expect(screen.getByText(/Best value with 3 children/)).toBeTruthy()
  })

  it('has no amount, bar or placeholder in What your dues do, and the no-report line with no report', async () => {
    renderPage()
    await act(async () => {})
    const section = screen.getByRole('heading', { name: 'What your dues do' }).closest('section') as HTMLElement
    expect(section.textContent).not.toMatch(/\$\d/)
    expect(section.querySelector('[role="progressbar"], progress, meter')).toBeNull()
    expect(section.textContent).toContain('The treasurer publishes a report after each fiscal year; the latest is on the Minutes page.')
    expect(within(section).getAllByRole('link')).toHaveLength(1)
  })

  it('links the newest treasurer report when one is published', async () => {
    gov.getGovernanceDocuments.mockResolvedValue([
      { id: 'a', category: 'treasurer', title: 'Old', year: 2024, doc_date: '2024-09-01', filename: null, file_url: null, created_at: '', content: null },
      { id: 'b', category: 'treasurer', title: 'New', year: 2025, doc_date: '2025-09-01', filename: null, file_url: null, created_at: '', content: null },
    ])
    renderPage()
    await act(async () => {})
    const link = await screen.findByRole('link', { name: /treasurer.s report, 2025/ })
    expect(link.getAttribute('href')).toBe('/about/minutes#treasurer')
  })

  it('says 300+ and uses no member-price wording, and the Give line points at /give with no amount', async () => {
    renderPage()
    await act(async () => {})
    const text = document.body.textContent ?? ''
    expect(text).toContain('300+')
    expect(text).not.toMatch(/member (price|discount|rate)s?|members save/i)
    const give = screen.getByRole('heading', { name: 'Want to give beyond your dues?' }).closest('section') as HTMLElement
    expect(within(give).getByRole('link', { name: 'Donate' }).getAttribute('href')).toBe('/give')
    expect(give.textContent).not.toMatch(/\$\d/)
  })

  it('opens the first two questions only, and says "US Chess ID"', async () => {
    renderPage()
    await act(async () => {})
    const items = Array.from(document.querySelectorAll('#questions ~ div details')) as HTMLDetailsElement[]
    expect(items.map((d) => d.open)).toEqual([true, true, false, false, false])
    expect(document.body.textContent).toContain('US Chess ID')
    expect(document.body.textContent).not.toMatch(/USCF/)
  })

  it('answers the optimizer from the shared rule', async () => {
    renderPage()
    await act(async () => {})
    fireEvent.click(screen.getByLabelText('Me and my children'))
    fireEvent.change(screen.getByLabelText('How many children?'), { target: { value: '3' } })
    const status = screen.getAllByRole('status')[0]
    expect(status.textContent).toContain(`Family: $${P.family} a year`)
    expect(status.textContent).toContain(`Family saves $${P.adult + 3 * P.scholastic - P.family} with 3 children`)
    fireEvent.change(screen.getByLabelText('How many children?'), { target: { value: '5' } })
    expect(screen.getAllByRole('status')[0].textContent).toContain(`Family: $${P.family} a year`)
    expect(screen.getAllByRole('status')[0].textContent).toContain('each extra child is a $5 Scholastic membership')
    fireEvent.change(screen.getByLabelText('How many children?'), { target: { value: '1' } })
    expect(screen.getAllByRole('status')[0].textContent).toContain(`Adult + Scholastic: $${P.adult + P.scholastic} a year`)
    fireEvent.click(screen.getByLabelText('The adult is 65 or older'))
    expect(screen.getAllByRole('status')[0].textContent).toContain(`Senior + Scholastic: $${P.senior + P.scholastic} a year`)
    fireEvent.click(screen.getByLabelText('My children only'))
    expect(screen.queryByLabelText('The adult is 65 or older')).toBeNull()
    expect(screen.getAllByRole('status')[0].textContent).toContain(`Scholastic: $${P.scholastic} a year`)
  })
})
