// @vitest-environment jsdom
//
// The Newsletter page and Group email in the Admin panel's frame (decision 119):
//
// - The Newsletter page opens with the Admin panel's heading band, the brand
//   navy with its gold rule, holding the crumb and the page's one h1 in white;
//   while the letter fills the window there is no band, crumb or title.
// - Its kinds of email are the Admin panel's section links: the one on show
//   on the navy, marked as the current page and with a check, the other quiet.
// - With mailLists on, Group email draws one column, so the editor has the
//   page's width and Send history follows under it.
import { cleanup, render, screen, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { NewsletterHead } from '@/areas/admin/newsletter/NewsletterHead'

afterEach(cleanup)

const draw = (props: Parameters<typeof NewsletterHead>[0]) => render(<MemoryRouter><NewsletterHead {...props} /></MemoryRouter>)

describe('the Newsletter page\'s head', () => {
  it('puts the crumb and the h1 in the Admin panel\'s navy band with its gold rule', () => {
    const { container } = draw({ kinds: 'newsletter' })
    const band = container.querySelector('[data-slot="newsletter-hero"]')!
    for (const piece of ['bg-brand-navy', 'border-lca-gold', 'text-white']) expect(band.className).toContain(piece)
    const h1 = within(band as HTMLElement).getByRole('heading', { level: 1, name: 'Newsletter' })
    expect(h1.className).toContain('text-white')
    const crumb = within(band as HTMLElement).getByRole('navigation', { name: 'Breadcrumb' })
    expect(within(crumb).getByRole('link', { name: 'Admin' }).getAttribute('href')).toBe('/admin')
  })

  it('draws the kinds as the Admin panel\'s section links', () => {
    draw({ kinds: 'newsletter' })
    const nav = screen.getByRole('navigation', { name: 'Kind of email' })
    const [shown, other] = within(nav).getAllByRole('link')
    expect(shown.getAttribute('aria-current')).toBe('page')
    expect(shown.className).toContain('bg-brand-navy')
    expect(shown.className).toContain('rounded-md')
    expect(shown.querySelector('svg')).not.toBeNull()
    expect(other.getAttribute('aria-current')).toBeNull()
    expect(other.className).toContain('hover:bg-muted')
    for (const link of [shown, other]) expect(link.className).toContain('min-h-11')
  })

  it('draws no band, crumb or title while the letter fills the window', () => {
    const { container } = draw({ bigger: true })
    expect(container.querySelector('[data-slot="newsletter-hero"]')).toBeNull()
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
  })
})

describe('the page\'s ground', () => {
  it('is the site\'s own, as under the Admin panel, not the warm desk tint', () => {
    const page = readFileSync(join(process.cwd(), 'src/pages/AdminNewsletterPage.tsx'), 'utf8')
    expect(page).toMatch(/const DESK_GROUND = '[^']*bg-background /)
    expect(page).not.toContain('bg-lca-gold/20')
  })
})

describe('Group email\'s columns', () => {
  it('draws two columns only with mailLists off', () => {
    const page = readFileSync(join(process.cwd(), 'src/pages/AdminEmailPage.tsx'), 'utf8')
    expect(page).toContain("!FEATURES.mailLists && !forMediaManager && !noSecondFactor && (embedded ? 'xl:grid-cols-[1.3fr_1fr]' : 'lg:grid-cols-[1.3fr_1fr]')")
  })
})
