// @vitest-environment jsdom
//
// The heritage layout's context (src/contexts/heritage-layout.ts) and the
// shared parts that read it beyond the six pages (WS01 step 31), in the
// softened look of decision 119.
//
// - Outside HeritageLayout every reader gets nothing: no hook word, so React
//   draws no data-heritage attribute at all, and no ornaments, with newLook
//   on or off. Inside it each of the stylesheet's six words comes back as it
//   is asked for, and the ornaments follow newLook.
// - PageHero, which twelve files import, is the same outside the layout with
//   newLook on as with it off, for every slot the site uses (a back link, an
//   eyebrow, badges, a meta row, an aside at the top or the foot, a bottom
//   row, the compact size): no hook, no mark.
// - Inside the layout its title takes the display hook wherever it is drawn
//   (beside badges too), and under the new look only the hero carries one
//   small "Since 1915" mark just above its title, with or without an aside;
//   the seal the look once drew is gone. Take the hook and the mark back out
//   and every hero is the one drawn outside.
// - The rule the governance pages draw is one thin line of brand gold, on a
//   navy band as on a light ground, at a section's close as at its start.
// - GovLayout's column is the main it always was outside the layout and a
//   plain div with the same classes and children inside it.
// - The accessibility build's fixture page puts the hooks and the base scope
//   nested in heritage on its heritage fixture alone: the base, scholastic
//   and live fixtures carry no hook, no second scope and no heritage part.
import { cleanup, render } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const flags = vi.hoisted(() => ({ newLook: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      // On since the About page's switch-on (newAbout, aboutChampions); held off here, so the six pages are as they were: the governance addresses draw their own pages and /champions the honor roll. test/unit/about-tabs.test.tsx holds the tabbed pages with them on.
      newAbout: false,
      aboutChampions: false,
      get newLook() {
        return flags.newLook
      },
    },
  }
})

vi.mock('@/styles/themes/heritage.css', () => ({}))
vi.mock('@/styles/themes/live.css', () => ({}))

const { HeritageLayoutContext, useHeritageHook, useHeritageOrnaments, useInHeritageLayout } = await import('@/contexts/heritage-layout')
const { PageHero } = await import('@/components/PageHero')
const { GovLayout } = await import('@/areas/governance/components/GovLayout')
const { ThickThinRule } = await import('@/components/ThickThinRule')
const { ScopeFixturePage } = await import('@/pages/fixtures/ScopeFixturePage')

afterEach(() => {
  cleanup()
  flags.newLook = false
})

const WORDS = ['display', 'figure', 'reader', 'card', 'table', 'mat'] as const

/** What the context gives a part drawn inside or outside the layout. */
function Read({ out }: { out: (value: { inside: boolean; words: Array<string | undefined>; ornaments: boolean }) => void }) {
  const hook = useHeritageHook()
  out({ inside: useInHeritageLayout(), words: WORDS.map((w) => hook(w)), ornaments: useHeritageOrnaments() })
  return <h1 data-heritage={hook('display')}>Title</h1>
}

function read(inside: boolean) {
  let value: { inside: boolean; words: Array<string | undefined>; ornaments: boolean } | undefined
  const element = <Read out={(v) => (value = v)} />
  const { container } = render(inside ? <HeritageLayoutContext.Provider value={true}>{element}</HeritageLayoutContext.Provider> : element)
  const html = container.innerHTML
  cleanup()
  return { ...value!, html }
}

describe('the context', () => {
  it('outside the layout gives no word, so no attribute is drawn, and no ornaments, with newLook on or off', () => {
    for (const look of [false, true]) {
      flags.newLook = look
      const got = read(false)
      expect(got.inside).toBe(false)
      expect(got.words).toEqual(WORDS.map(() => undefined))
      expect(got.ornaments).toBe(false)
      expect(got.html).toBe('<h1>Title</h1>')
    }
  })

  it('inside the layout gives each word as it is asked for, and the ornaments under the new look only', () => {
    flags.newLook = false
    const off = read(true)
    expect([off.inside, off.ornaments]).toEqual([true, false])
    expect(off.words).toEqual([...WORDS])
    expect(off.html).toBe('<h1 data-heritage="display">Title</h1>')
    flags.newLook = true
    const on = read(true)
    expect([on.inside, on.ornaments]).toEqual([true, true])
  })

  it('a provider that says false is the same as none', () => {
    flags.newLook = true
    let value: { inside: boolean; words: Array<string | undefined>; ornaments: boolean } | undefined
    const { container } = render(
      <HeritageLayoutContext.Provider value={false}>
        <Read out={(v) => (value = v)} />
      </HeritageLayoutContext.Provider>,
    )
    expect(value).toEqual({ inside: false, words: WORDS.map(() => undefined), ornaments: false })
    expect(container.innerHTML).toBe('<h1>Title</h1>')
  })
})

/** The slots the site's heroes use, alone and together. */
const HEROES: ReadonlyArray<[string, Parameters<typeof PageHero>[0]]> = [
  ['a title and a subtitle', { title: 'Fixture page', subtitle: 'Made-up words for a test.' }],
  ['a back link', { title: 'Fixture event', backTo: { to: '/tournaments', label: 'All tournaments' }, eyebrow: null }],
  ['a back link and an eyebrow', { title: 'Fixture event', backTo: { to: '/tournaments', label: 'All tournaments' }, eyebrow: 'Louisiana Chess Association' }],
  ['badges and a meta row', { title: 'Fixture event', badges: <span>Open</span>, meta: <span>Sat, Oct 24 at 7:00 PM</span> }],
  ['an aside', { title: 'Fixture clubs', aside: <div>12 clubs</div> }],
  ['an aside at the foot', { title: 'Fixture event', aside: <button type="button">Register</button>, asideAlign: 'end' }],
  ['a bottom row, compact', { title: 'Fixture tournaments', size: 'compact', children: <div>Filters</div> }],
]

function hero(props: Parameters<typeof PageHero>[0], inside: boolean): HTMLElement {
  const element: ReactElement = (
    <MemoryRouter>
      <PageHero {...props} />
    </MemoryRouter>
  )
  const { container } = render(inside ? <HeritageLayoutContext.Provider value={true}>{element}</HeritageLayoutContext.Provider> : element)
  const copy = container.cloneNode(true) as HTMLElement
  cleanup()
  return copy
}

/** A hero drawn inside the layout with what the layout adds taken back out: the hook and the mark. */
function withoutHeritage(drawn: HTMLElement): string {
  const copy = drawn.cloneNode(true) as HTMLElement
  for (const el of copy.querySelectorAll('[data-heritage]')) el.removeAttribute('data-heritage')
  for (const el of copy.querySelectorAll('[data-slot="since-1915"]')) el.remove()
  return copy.innerHTML
}

describe('PageHero outside the layout', () => {
  it.each(HEROES)('with %s is the same with newLook on as off, with no hook and no mark', (_name, props) => {
    flags.newLook = false
    const off = hero(props, false)
    flags.newLook = true
    const on = hero(props, false)
    expect(on.innerHTML).toBe(off.innerHTML)
    expect(on.querySelectorAll('[data-heritage], [data-slot="seal"], [data-slot="since-1915"]')).toHaveLength(0)
  })
})

describe('PageHero inside the layout', () => {
  it.each(HEROES)('with %s: the title takes the display hook, one "Since 1915" mark sits just above it, no seal shows, and the rest is the hero outside', (_name, props) => {
    flags.newLook = true
    const outside = hero(props, false)
    const inside = hero(props, true)
    const h1s = inside.querySelectorAll('h1')
    expect(h1s).toHaveLength(1)
    expect(h1s[0].getAttribute('data-heritage')).toBe('display')
    expect(inside.querySelectorAll('[data-slot="seal"]')).toHaveLength(0)
    const marks = inside.querySelectorAll('[data-slot="since-1915"]')
    expect(marks).toHaveLength(1)
    const mark = marks[0]
    expect(mark.textContent).toBe('Since 1915')
    // In the title's own column, first, so it reads just above the title (or the title's row with its badges).
    expect(mark.parentElement).toBe(h1s[0].closest('.min-w-0'))
    expect(mark.parentElement!.firstElementChild).toBe(mark)
    expect(mark.closest('section')!.classList.contains('bg-brand-navy')).toBe(true)
    // Its gold is a short line, hidden from screen readers; the words are white on the navy.
    const line = mark.querySelector('span[aria-hidden="true"]')!
    expect(line.getAttribute('class')).toContain('bg-lca-gold')
    expect(mark.getAttribute('class')).toContain('text-white/70')
    if (props.aside) expect(inside.querySelector('.flex-shrink-0')!.textContent).toBe(outside.querySelector('.flex-shrink-0')!.textContent)
    expect(withoutHeritage(inside)).toBe(outside.innerHTML)
  })

  it.each(HEROES)('with %s and newLook off: the hook, but no mark and the row as it is outside', (_name, props) => {
    flags.newLook = false
    const outside = hero(props, false)
    const inside = hero(props, true)
    expect(inside.querySelectorAll('[data-slot="seal"], [data-slot="since-1915"]')).toHaveLength(0)
    expect(inside.querySelector('h1')!.getAttribute('data-heritage')).toBe('display')
    const copy = inside.cloneNode(true) as HTMLElement
    copy.querySelector('h1')!.removeAttribute('data-heritage')
    expect(copy.innerHTML).toBe(outside.innerHTML)
  })
})

function gov(inside: boolean, children: ReactNode = <p>Fixture words</p>): HTMLElement {
  const element = (
    <MemoryRouter initialEntries={['/about']}>
      <GovLayout title="Fixture title" subtitle="Fixture subtitle">{children}</GovLayout>
    </MemoryRouter>
  )
  const { container } = render(inside ? <HeritageLayoutContext.Provider value={true}>{element}</HeritageLayoutContext.Provider> : element)
  const copy = container.cloneNode(true) as HTMLElement
  cleanup()
  return copy
}

describe('GovLayout\'s column', () => {
  it('is the main it always was outside the layout, with newLook on or off', () => {
    for (const look of [false, true]) {
      flags.newLook = look
      const drawn = gov(false)
      const mains = drawn.querySelectorAll('main')
      expect(mains).toHaveLength(1)
      expect(mains[0].getAttribute('class')).toBe('min-w-0 flex-1')
      expect(mains[0].querySelector('nav[aria-label="Governance"]')).not.toBeNull()
      expect(drawn.querySelectorAll('[data-slot="thick-thin-rule"], [data-heritage]')).toHaveLength(0)
    }
  })

  it('is a plain div with the same classes and children inside the layout; no rule opens the page under the heading band in either look, the hero\'s gold line being the one (decision 119)', () => {
    for (const look of [false, true]) {
      flags.newLook = look
      const drawn = gov(true)
      expect(drawn.querySelectorAll('main')).toHaveLength(0)
      const column = drawn.querySelector('nav[aria-label="Governance"]')!.parentElement!
      expect(column.tagName).toBe('DIV')
      expect(column.getAttribute('class')).toBe('min-w-0 flex-1')
      expect(column.querySelector('p')!.textContent).toBe('Fixture words')
      // A rule opened the page under the heading band under the new look until decision 119 left the hero's gold line the one.
      expect(drawn.querySelectorAll('[data-slot="thick-thin-rule"]')).toHaveLength(0)
    }
  })
})

describe('ThickThinRule on a navy band, closing a section', () => {
  it('is the same one thin line of brand gold as at a section\'s start on a light ground, with no double rule', () => {
    const rule = render(<ThickThinRule on="navy" edge="close" />).container.firstElementChild!
    const classes = (rule.getAttribute('class') ?? '').split(/\s+/)
    expect(classes).toEqual(expect.arrayContaining(['h-px', 'w-full', 'bg-lca-gold']))
    expect(classes.filter((c) => /^border|^h-1\.5$|ink/.test(c))).toEqual([])
    expect(rule.getAttribute('aria-hidden')).toBe('true')
    cleanup()
    const open = render(<ThickThinRule />).container.firstElementChild!
    expect(open.getAttribute('class')).toBe(rule.getAttribute('class'))
  })
})

describe('the accessibility build\'s fixture page', () => {
  function fixture(name: string): HTMLElement {
    const { container } = render(
      <MemoryRouter initialEntries={[`/__fixtures/${name}`]}>
        <Routes>
          <Route path="/__fixtures/:name" element={<ScopeFixturePage />} />
        </Routes>
      </MemoryRouter>,
    )
    const copy = container.cloneNode(true) as HTMLElement
    cleanup()
    return copy
  }

  it.each(['base', 'scholastic', 'live'])('the %s fixture carries no hook, no second scope and no heritage part', (name) => {
    const drawn = fixture(name)
    expect(drawn.querySelectorAll('[data-theme]')).toHaveLength(1)
    expect(drawn.querySelectorAll('[data-heritage], #fixture-base-in-heritage, #fixture-heritage')).toHaveLength(0)
    expect(drawn.textContent).not.toContain('Heritage parts')
  })

  it('the heritage fixture puts its hooks on its heading, one card and its standings, and one base scope straight inside its own', () => {
    const drawn = fixture('heritage')
    const scopes = [...drawn.querySelectorAll('[data-theme]')]
    expect(scopes.map((el) => el.getAttribute('data-theme'))).toEqual(['heritage', ''])
    expect(scopes[1].id).toBe('fixture-base-in-heritage')
    expect(scopes[1].parentElement!.closest('[data-theme]')).toBe(scopes[0])
    // A box of its own, with a field and two Buttons in the base look.
    expect((scopes[1] as HTMLElement).style.display).toBe('')
    expect(scopes[1].querySelectorAll('input')).toHaveLength(1)
    expect(scopes[1].querySelectorAll('[data-slot="button"]')).toHaveLength(2)
    expect([...drawn.querySelectorAll('[data-heritage]')].map((el) => `${el.tagName.toLowerCase()} ${el.getAttribute('data-heritage')}`)).toEqual(['h1 display', 'div card', 'table table'])
    // Nothing in the base scope carries a hook.
    expect(scopes[1].querySelectorAll('[data-heritage]')).toHaveLength(0)
  })
})
