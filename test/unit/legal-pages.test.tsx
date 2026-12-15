// @vitest-environment jsdom
//
// The organization details and the three legal pages (legalPages):
// - the footer's legal row draws the copyright line with the year and the organization's name, links to Privacy, Terms and
//   Accessibility only with legalPages on, and the status line, mailing address and contact email only when filled;
// - with nothing filled in, the details block draws nothing at all (no heading, no empty element, no placeholder);
// - filled in, the block draws just the parts that are filled, with mail and phone links 44 pixels high;
// - each of the three pages draws its heading, an "Updated <date>" line from legalDates, and a link to the Contact page;
// - the switch is declared off, so the three addresses are not routed until it is turned on.
// Every name and address here is made up.
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { OrgDetails } from '../../domain/settings/orgDetails'

const held = vi.hoisted(() => ({ legal: false, details: null as null | OrgDetails }))

vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      get legalPages() {
        return held.legal
      },
    },
  }
})
vi.mock('@/lib/siteSettings', () => ({ useOrgDetails: () => held.details }))

const { FooterLegalRow, OrgDetailsBlock } = await import('@/components/OrgDetails')
const { LEGAL_LINKS } = await import('@/components/legalLinks')
const { PrivacyPage } = await import('@/pages/PrivacyPage')
const { TermsPage } = await import('@/pages/TermsPage')
const { AccessibilityPage } = await import('@/pages/AccessibilityPage')
const { LEGAL_UPDATED } = await import('@/areas/legal/legalDates')
const { DECLARED_SWITCHES } = await import('@/lib/features')

const FULL: OrgDetails = {
  legalName: 'Sample Chess Association, Inc.',
  statusLine: 'A sample status line.',
  mailingAddress: '100 Sample Street\nBaton Rouge, LA 70801',
  contactEmail: 'info@example.org',
  phone: '(225) 555-0100',
}

const inRouter = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>)

beforeEach(() => {
  held.legal = false
  held.details = null
})
afterEach(cleanup)

describe('the footer legal row', () => {
  it('draws the copyright line with this year and the name the site already uses, and nothing more, with nothing set', () => {
    const { container } = inRouter(<FooterLegalRow />)
    expect(screen.getByText(`© ${new Date().getFullYear()} Louisiana Chess Association.`)).toBeTruthy()
    expect(container.querySelectorAll('a')).toHaveLength(0)
    expect(container.querySelectorAll('p')).toHaveLength(1)
  })

  it('keeps "All rights reserved." for today\'s footer, which has always said it', () => {
    inRouter(<FooterLegalRow rights />)
    expect(screen.getByText(/Louisiana Chess Association\. All rights reserved\./)).toBeTruthy()
  })

  it('links Privacy, Terms and Accessibility, in that order, only with legalPages on', () => {
    held.legal = true
    inRouter(<FooterLegalRow />)
    const nav = screen.getByRole('navigation', { name: 'Legal' })
    const links = within(nav).getAllByRole('link')
    expect(links.map((a) => a.textContent)).toEqual(['Privacy', 'Terms', 'Accessibility'])
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/privacy', '/terms', '/accessibility'])
    for (const a of links) expect(a.className).toMatch(/min-h-11/)
    expect(LEGAL_LINKS.map((l) => l.href)).toEqual(['/privacy', '/terms', '/accessibility'])
  })

  it('draws no legal links with legalPages off', () => {
    inRouter(<FooterLegalRow />)
    expect(screen.queryByRole('navigation', { name: 'Legal' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Privacy' })).toBeNull()
  })

  it('uses the legal name in the copyright line and draws the status line, address and email when filled', () => {
    held.details = FULL
    const { container } = inRouter(<FooterLegalRow />)
    expect(screen.getByText(`© ${new Date().getFullYear()} Sample Chess Association, Inc.`)).toBeTruthy()
    expect(screen.getByText('A sample status line.')).toBeTruthy()
    expect(container.textContent).toContain('100 Sample Street')
    const mail = screen.getByRole('link', { name: 'info@example.org' })
    expect(mail.getAttribute('href')).toBe('mailto:info@example.org')
    expect(mail.className).toMatch(/min-h-11/)
  })

  it('draws only the parts that are filled', () => {
    held.details = { legalName: '', statusLine: '', mailingAddress: '', contactEmail: 'info@example.org', phone: '' }
    const { container } = inRouter(<FooterLegalRow />)
    expect(screen.getByText(`© ${new Date().getFullYear()} Louisiana Chess Association.`)).toBeTruthy()
    expect(container.querySelectorAll('p')).toHaveLength(2)
  })

  it('puts no text under 14 pixels on the row', () => {
    held.legal = true
    held.details = FULL
    const { container } = inRouter(<FooterLegalRow />)
    expect(container.innerHTML).not.toMatch(/text-(xs|\[1[0-3](\.\d+)?px\])/)
  })
})

describe('the details block on Contact, Run a tournament and Support', () => {
  it('draws nothing at all while nothing is filled in', () => {
    const { container } = inRouter(<OrgDetailsBlock />)
    expect(container.innerHTML).toBe('')
  })

  it('draws the filled parts, with the name first, and mail and phone as 44 pixel links', () => {
    held.details = FULL
    const { container } = inRouter(<OrgDetailsBlock />)
    const block = container.querySelector('[data-slot="org-details"]')!
    expect(block.textContent).toContain('Sample Chess Association, Inc.')
    expect(block.textContent).toContain('A sample status line.')
    expect(block.textContent).toContain('Baton Rouge, LA 70801')
    const mail = within(block as HTMLElement).getByRole('link', { name: 'info@example.org' })
    const tel = within(block as HTMLElement).getByRole('link', { name: '(225) 555-0100' })
    expect(tel.getAttribute('href')).toBe('tel:2255550100')
    for (const a of [mail, tel]) expect(a.className).toMatch(/min-h-11/)
  })

  it('leaves out a part that is empty, without a placeholder', () => {
    held.details = { ...FULL, statusLine: '', phone: '' }
    const { container } = inRouter(<OrgDetailsBlock />)
    expect(container.textContent).not.toContain('A sample status line.')
    expect(container.querySelectorAll('a')).toHaveLength(1)
    expect(container.textContent).not.toMatch(/N\/A|not provided|coming soon|\[|TBD/i)
  })
})

describe.each([
  ['privacy', 'Privacy', PrivacyPage],
  ['terms', 'Terms of use', TermsPage],
  ['accessibility', 'Accessibility', AccessibilityPage],
] as const)('the %s page', (name, title, Page) => {
  it('draws its heading, its Updated line and a link to Contact', () => {
    inRouter(<Page />)
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeTruthy()
    const updated = document.querySelector('[data-slot="legal-updated"]')!
    expect(updated.textContent).toMatch(/^Updated \w+, \w+ \d{1,2}, \d{4}$/)
    expect(LEGAL_UPDATED[name]).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    const contact = screen.getAllByRole('link', { name: /Contact page/ })
    expect(contact.length).toBeGreaterThan(0)
    expect(contact[0].getAttribute('href')).toBe('/contact')
  })

  it('has every link a 44 pixel target and no text under 14 pixels', () => {
    const { container } = inRouter(<Page />)
    for (const a of container.querySelectorAll('section a')) expect(a.className, a.textContent ?? '').toMatch(/min-h-11/)
    expect(container.innerHTML).not.toMatch(/text-(xs|\[1[0-3](\.\d+)?px\])/)
  })

  it('has each section under its own heading', () => {
    const { container } = inRouter(<Page />)
    for (const section of container.querySelectorAll('section[aria-labelledby]')) {
      const heading = document.getElementById(section.getAttribute('aria-labelledby')!)
      expect(heading?.tagName).toBe('H2')
    }
  })
})

describe('the privacy page says what the code does, and nothing it does not', () => {
  it('names the services the code uses', () => {
    const { container } = inRouter(<PrivacyPage />)
    const text = container.textContent ?? ''
    for (const word of ['Stripe', 'Supabase', 'Cloudflare', 'Turnstile', 'Amazon SES', 'Anthropic', 'Google Maps', '30 days', 'first name and last initial', 'does not ask for a date of birth']) {
      expect(text, word).toContain(word)
    }
  })

  it('makes no claim of legal compliance', () => {
    const { container } = inRouter(<PrivacyPage />)
    expect(container.textContent).not.toMatch(/GDPR|CCPA|COPPA|compliant|we never sell|non-profit|nonprofit|501/i)
  })
})

describe('the terms and accessibility pages make no claim they cannot back', () => {
  it('terms: no legal status or jurisdiction, and no refund promise', () => {
    const { container } = inRouter(<TermsPage />)
    expect(container.textContent).not.toMatch(/non-profit|nonprofit|501|governed by|jurisdiction|liab|guarantee|full refund/i)
    expect(container.textContent).toContain('The site does not give refunds by itself')
  })

  it('accessibility: states the real checks and does not claim conformance', () => {
    const { container } = inRouter(<AccessibilityPage />)
    const text = container.textContent ?? ''
    expect(text).toContain('WCAG')
    expect(text).toContain('44 pixels')
    expect(text).toContain('keyboard')
    expect(text).toContain('we do not claim that every page meets WCAG 2.2 AA')
    expect(text).not.toMatch(/fully (conforms|compliant|accessible)|is compliant|certified/i)
  })
})

describe('the switch', () => {
  it('is declared off', () => {
    expect(DECLARED_SWITCHES.legalPages).toBe(false)
  })
})
