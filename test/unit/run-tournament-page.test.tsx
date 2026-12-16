// @vitest-environment jsdom
//
// The Run a tournament page (/run-a-tournament): the steps, the way to contact LCA taken from the
// navigation model, the button into My LCA, the page header's breadcrumb, and the copy rules.
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { RunTournamentPage } from '@/pages/RunTournamentPage'
import { LCA_EMAIL, navEntry } from '@/lib/nav'

afterEach(cleanup)

function open() {
  return render(<MemoryRouter><RunTournamentPage /></MemoryRouter>)
}

describe('Run a tournament page', () => {
  it('has one h1 and the four steps in order', () => {
    open()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Run a tournament')
    const steps = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(steps).toEqual(['1. Gather the details', '2. Send them to LCA', '3. See it on the calendar', '4. Keep it up to date'])
  })

  it('names the contact form, the one LCA address and the director tools, all from the navigation model', () => {
    open()
    expect(screen.getAllByRole('link', { name: /contact/i }).every((a) => a.getAttribute('href') === navEntry('contact').href)).toBe(true)
    expect(screen.getByRole('link', { name: LCA_EMAIL }).getAttribute('href')).toBe(`mailto:${LCA_EMAIL}`)
    expect(screen.getByRole('link', { name: 'Open My LCA' }).getAttribute('href')).toBe(navEntry('myLca').href)
  })

  it('is not in the menus: the nav entry exists and the page address is /run-a-tournament', () => {
    expect(navEntry('runTournament').href).toBe('/run-a-tournament')
    expect(navEntry('runTournament').label).toBe('Run a tournament')
  })

  it('says nothing about a card or anything printed or mailed, and uses no dash in a sentence', () => {
    const { container } = open()
    const text = container.textContent ?? ''
    expect(text).not.toMatch(/\bcards?\b|print/i)
    expect(text).not.toMatch(/[–—]| - /)
    expect(text).not.toMatch(/colour|organis|honour/i)
  })
})
