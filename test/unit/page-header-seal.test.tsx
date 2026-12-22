// @vitest-environment jsdom
//
// The "Seal Left" page header (decision 127), behind the pageHeaderSeal switch.
//
// - Off, PageHero draws no plate and no trail, and a trail passed to it changes
//   nothing: the back link stays the one it was.
// - On, the official logo sits on a plate left of the one h1, in the same
//   place whatever the slots: beside badges, with an aside, with a bottom row.
//   The hero stays the navy section with its gold bottom edge, the logo is the
//   one img file with empty words (the title says what the page is) and takes
//   no class of its own, so it is never recoloured.
// - The trail is a Breadcrumb list from 640 pixels with the page last and not a
//   link, and on a phone one back link to the step above the page. It heads the
//   column beside the plate, right above the title.
// - The two event heroes draw the same plate and trail with the switch on and
//   their own back link with it off.
import './holdLookOff'
import { cleanup, render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const flags = vi.hoisted(() => ({ pageHeaderSeal: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, get pageHeaderSeal() { return flags.pageHeaderSeal } } }
})

import { PageHero } from '@/components/PageHero'
import { EventBand } from '@/areas/events/components/event/EventHeader'

afterEach(() => {
  cleanup()
  flags.pageHeaderSeal = false
})

const TRAIL = [{ label: 'Home', to: '/' }, { label: 'About', to: '/about' }, { label: 'Board' }]

function draw(ui: ReactElement) {
  return render(<MemoryRouter>{ui}</MemoryRouter>).container
}

describe('PageHero with pageHeaderSeal off', () => {
  it('draws no plate and no trail, and a trail changes nothing', () => {
    const plain = draw(<PageHero title="Board" backTo={{ to: '/about', label: 'About' }} />).innerHTML
    cleanup()
    const withTrail = draw(<PageHero title="Board" backTo={{ to: '/about', label: 'About' }} trail={TRAIL} />)
    expect(withTrail.innerHTML).toBe(plain)
    expect(withTrail.querySelector('[data-slot="page-seal"], [data-slot="hero-trail"], nav')).toBeNull()
    expect(withTrail.querySelector('img')).toBeNull()
  })
})

describe('PageHero with pageHeaderSeal on', () => {
  it('puts one plate before the one h1, in the navy section with its gold edge', () => {
    flags.pageHeaderSeal = true
    const c = draw(<PageHero title="Board" subtitle="Officers" trail={TRAIL} />)
    const section = c.querySelector('section')!
    expect(section.className).toContain('bg-brand-navy')
    expect(section.className).toContain('border-b-[3px]')
    expect(section.className).toContain('border-lca-gold')
    expect(c.querySelectorAll('h1')).toHaveLength(1)
    const seal = c.querySelector('[data-slot="page-seal"]')!
    expect(c.querySelectorAll('[data-slot="page-seal"]')).toHaveLength(1)
    expect(seal.className).toContain('ring-lca-gold')
    expect(seal.compareDocumentPosition(c.querySelector('h1')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('draws the official logo untouched: empty words, no class, style or filter on the img', () => {
    flags.pageHeaderSeal = true
    const img = draw(<PageHero title="Board" />).querySelector('[data-slot="page-seal"] img')!
    expect(img.getAttribute('alt')).toBe('')
    expect(img.getAttribute('data-slot')).toBe('lca-logo')
    expect(img.getAttribute('style')).toBeNull()
    expect(img.className).not.toMatch(/opacity|grayscale|invert|filter|brightness|hue|sepia/)
  })

  it('keeps the plate in the same place with badges, an aside and a bottom row', () => {
    flags.pageHeaderSeal = true
    const c = draw(
      <PageHero title="Event" badges={<span>Open</span>} meta={<span>Feb 13</span>} aside={<button>Join</button>} trail={TRAIL}>
        <input aria-label="Search" />
      </PageHero>,
    )
    const grid = c.querySelector('[data-slot="page-seal"]')!.parentElement!.parentElement!
    expect(grid.className).toContain('grid')
    expect(grid.firstElementChild!.querySelector('[data-slot="page-seal"]')).not.toBeNull()
    expect(grid.textContent).toContain('Open')
    expect(grid.textContent).toContain('Feb 13')
    expect(grid.textContent).toContain('Join')
    expect(c.querySelector('input')).not.toBeNull()
  })

  it('draws the trail as breadcrumbs with the page last, and a back link to the parent for a phone', () => {
    flags.pageHeaderSeal = true
    const c = draw(<PageHero title="Board" trail={TRAIL} />)
    const nav = c.querySelector('nav[aria-label="Breadcrumb"]')!
    expect(nav.className).toContain('hidden')
    expect(nav.className).toContain('sm:block')
    const items = [...nav.querySelectorAll('li')].map((li) => li.textContent)
    expect(items).toEqual(['Home', 'About', 'Board'])
    expect(nav.querySelectorAll('a')).toHaveLength(2)
    expect(nav.querySelector('[aria-current="page"]')!.textContent).toBe('Board')
    const back = c.querySelector('[data-slot="hero-trail"] > a')!
    expect(back.getAttribute('href')).toBe('/about')
    expect(back.className).toContain('sm:hidden')
    expect(back.className).toContain('min-h-11')
    expect(back.textContent).toContain('About')
  })

  it('puts the trail in the column beside the plate, right above the title, not over the plate', () => {
    flags.pageHeaderSeal = true
    const c = draw(<PageHero title="Board" subtitle="Officers" meta={<span>Feb 13</span>} trail={TRAIL} />)
    const trail = c.querySelector('[data-slot="hero-trail"]')!
    const h1 = c.querySelector('h1')!
    expect(trail.parentElement).toBe(h1.parentElement)
    expect(trail.nextElementSibling).toBe(h1)
    const column = trail.parentElement!.parentElement!
    expect(column.className).toContain('sm:flex-col')
    expect(column.className).toContain('sm:justify-center')
    expect(column.textContent).toContain('Officers')
    expect(column.textContent).toContain('Feb 13')
    expect(column.contains(c.querySelector('[data-slot="page-seal"]'))).toBe(false)
  })

  it('falls back to the page\'s own back link when it has no trail', () => {
    flags.pageHeaderSeal = true
    const c = draw(<PageHero title="Board" backTo={{ to: '/about', label: 'About' }} />)
    expect(c.querySelector('nav')).toBeNull()
    expect(c.querySelector('a[href="/about"]')).not.toBeNull()
    expect(c.querySelector('[data-slot="page-seal"]')).not.toBeNull()
  })
})

describe('the event band', () => {
  const band = (
    <EventBand
      name="Bayou Open" date="2027-02-13" endDate="2027-02-14" location="Baton Rouge" rounds={5} timeControl="G/90"
      isRated isStateChampionship={false} stage="open" nowMs={Date.parse('2027-01-01')} entered={12} limit={60}
      hasPairings={false} tournamentId="t1"
    />
  )

  it('keeps its own back link and draws no plate with the switch off', () => {
    const c = draw(band)
    expect(c.querySelector('[data-slot="page-seal"], nav')).toBeNull()
    expect(c.textContent).toContain('All tournaments')
  })

  it('draws the plate before its h1 and the trail Home, Tournaments, the event with it on', () => {
    flags.pageHeaderSeal = true
    const c = draw(band)
    expect(c.querySelectorAll('[data-slot="page-seal"]')).toHaveLength(1)
    expect([...c.querySelectorAll('nav[aria-label="Breadcrumb"] li')].map((li) => li.textContent)).toEqual(['Home', 'Tournaments', 'Bayou Open'])
    expect(c.querySelector('[data-slot="hero-trail"] > a')!.getAttribute('href')).toBe('/tournaments')
    // The trail heads the column beside the plate, with the h1 under it in that column.
    const column = c.querySelector('[data-slot="page-seal"]')!.nextElementSibling!
    expect(column.firstElementChild!.getAttribute('data-slot')).toBe('hero-trail')
    expect(column.querySelector('h1')!.textContent).toBe('Bayou Open')
  })
})
