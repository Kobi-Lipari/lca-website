// @vitest-environment jsdom
//
// The compact phone page header, behind the phoneHeaderCompact switch (and only while pageHeaderSeal is on).
//
// - Off, the hero draws what it drew: the plate at every width, the words with no clamp.
// - On, below 640 pixels the plate is out of the layout, the words are held to one line (all of the text stays in the
//   page) and the padding is 12 above and 14 below; from 640 pixels the classes are the ones the seal hero has.
import './holdLookOff'
import { cleanup, render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const flags = vi.hoisted(() => ({ pageHeaderSeal: true, phoneHeaderCompact: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      get pageHeaderSeal() { return flags.pageHeaderSeal },
      get phoneHeaderCompact() { return flags.phoneHeaderCompact },
    },
  }
})

import { PageHero } from '@/components/PageHero'

afterEach(() => {
  cleanup()
  flags.pageHeaderSeal = true
  flags.phoneHeaderCompact = false
})

const TRAIL = [{ label: 'Home', to: '/' }, { label: 'Membership' }]

function draw(ui: ReactElement) {
  return render(<MemoryRouter>{ui}</MemoryRouter>).container
}

describe('PageHero with phoneHeaderCompact off', () => {
  it('draws the plate at every width and the words with no clamp', () => {
    const c = draw(<PageHero title="Membership" subtitle="Join and support chess." trail={TRAIL} />)
    expect(c.querySelector('[data-slot="page-seal"]')!.parentElement!.className).not.toContain('hidden')
    expect(c.querySelector('section > div')!.className).toContain('pt-8')
    expect(c.querySelector('p')!.className).not.toContain('line-clamp')
  })
})

describe('PageHero with phoneHeaderCompact on', () => {
  it('hides the plate below 640 pixels and shows it from 640', () => {
    flags.phoneHeaderCompact = true
    const c = draw(<PageHero title="Membership" trail={TRAIL} />)
    const cell = c.querySelector('[data-slot="page-seal"]')!.parentElement!
    expect(cell.className).toContain('hidden')
    expect(cell.className).toContain('sm:block')
  })

  it('keeps the back link, the one h1 and the gold edge', () => {
    flags.phoneHeaderCompact = true
    const c = draw(<PageHero title="Membership" trail={TRAIL} />)
    expect(c.querySelectorAll('h1')).toHaveLength(1)
    expect(c.querySelector('section')!.className).toContain('border-lca-gold')
    expect(c.querySelector('[data-slot="hero-trail"] a')!.textContent).toContain('Home')
  })

  it('holds the words to one line on a phone and keeps all of the text', () => {
    flags.phoneHeaderCompact = true
    const text = 'Join the Louisiana Chess Association and support chess across the state.'
    const p = draw(<PageHero title="Membership" subtitle={text} trail={TRAIL} />).querySelector('p')!
    expect(p.className).toContain('line-clamp-1')
    expect(p.className).toContain('sm:line-clamp-none')
    expect(p.textContent).toBe(text)
  })

  it('pads 12 above and 14 below on a phone and the usual amount from 640 pixels', () => {
    flags.phoneHeaderCompact = true
    const cls = draw(<PageHero title="Membership" trail={TRAIL} />).querySelector('section > div')!.className
    expect(cls).toContain('pt-3')
    expect(cls).toContain('sm:pt-8')
    expect(cls).toContain('pb-3.5')
    expect(cls).toContain('sm:pb-8')
  })

  it('changes nothing while pageHeaderSeal is off', () => {
    flags.pageHeaderSeal = false
    const off = draw(<PageHero title="Membership" subtitle="Join." />).innerHTML
    cleanup()
    flags.phoneHeaderCompact = true
    expect(draw(<PageHero title="Membership" subtitle="Join." />).innerHTML).toBe(off)
  })
})
