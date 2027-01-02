// @vitest-environment jsdom
//
// The About area's section tabs with newAbout on (aboutStrip.ts): plain tabs on
// a thin rule, the tab on screen in a thick underline in the deeper gold,
// bolder and in the full ink, still a link with aria-current and 44 pixels
// tall. With newAbout off the phone row on the governance pages is what it
// was, class for class. Contrast is read from the tokens: the marker 3:1 and
// the words 4.5:1, in the light and the dark look.
import './holdChampionsPageOff'
import './holdRecordsPageOff'
import { cleanup, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { contrast, indexCssRules, read, rootTokens, scopeTokens } from './helpers/cssTokens'

const flags = vi.hoisted(() => ({ newAbout: true, aboutChampions: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  const FEATURES = new Proxy(real.FEATURES, { get: (target, key) => (key in flags ? flags[key as keyof typeof flags] : Reflect.get(target, key)) })
  return { ...real, FEATURES }
})
vi.mock('@/lib/supabase', () => ({ supabase: { auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }) } } }))

const { AboutTabs } = await import('@/areas/governance/components/AboutTabs')
const { GovLayout } = await import('@/areas/governance/components/GovLayout')

afterEach(cleanup)

const nav = (container: HTMLElement, name: string) => container.querySelector(`nav[aria-label="${name}"]`) as HTMLElement
const has = (el: Element, ...classes: string[]) => classes.every((c) => el.classList.contains(c))

function strip(path: string) {
  const { container } = render(<MemoryRouter initialEntries={[path]}><AboutTabs /></MemoryRouter>)
  return nav(container, 'About')
}

describe('the About page tabs with newAbout on', () => {
  it.each([
    ['/about', 'About'],
    ['/history', 'Our history'],
    ['/about/board', 'Board and regions'],
    ['/about/bylaws', 'Bylaws and rules'],
    ['/about/minutes', 'Minutes'],
  ])('%s: only %s has the thick gold underline, bolder words and aria-current', (path, name) => {
    flags.aboutChampions = false
    const row = strip(path)
    const links = [...row.querySelectorAll('a')]
    expect(links.map((a) => a.textContent)).toEqual(['About', 'Our history', 'Board and regions', 'Bylaws and rules', 'Minutes', 'Annual meeting'])
    for (const a of links) {
      const current = a.textContent === name
      expect(a.getAttribute('aria-current'), a.textContent!).toBe(current ? 'page' : null)
      expect(has(a, 'border-b-[3px]'), a.textContent!).toBe(true)
      expect(has(a, 'border-gold-ink'), a.textContent!).toBe(current)
      expect(has(a, 'border-transparent'), a.textContent!).toBe(!current)
      expect(has(a, 'font-semibold', 'text-ink'), a.textContent!).toBe(current)
      expect(has(a, 'text-muted-foreground'), a.textContent!).toBe(!current)
      expect(has(a, 'min-h-11'), `${a.textContent} is 44 tall`).toBe(true)
      expect(has(a, 'rounded-full') || has(a, 'bg-brand-navy'), `${a.textContent} is no pill`).toBe(false)
    }
  })

  it('has State champions as a seventh tab with aboutChampions on, marked the same way, and no count or breadcrumb', () => {
    flags.aboutChampions = true
    const row = strip('/about/champions')
    const links = [...row.querySelectorAll('a')]
    expect(links.map((a) => a.textContent)).toEqual(['About', 'Our history', 'Board and regions', 'Bylaws and rules', 'Minutes', 'Annual meeting', 'State champions'])
    expect(links.filter((a) => has(a, 'border-gold-ink')).map((a) => a.textContent)).toEqual(['State champions'])
    expect(row.textContent).not.toMatch(/\d+ sections?/i)
    expect(row.querySelector('ol, [aria-label="Breadcrumb"]')).toBeNull()
  })

  it('keeps the row scrolling sideways on a phone, on a thin rule that runs the width of the tabs', () => {
    flags.aboutChampions = false
    const row = strip('/about')
    expect(has(row, 'overflow-x-auto')).toBe(true)
    expect(has(row.querySelector('ul')!, 'flex', 'w-max', 'min-w-full', 'border-b', 'border-hairline')).toBe(true)
    expect(row.getAttribute('data-slot')).toBe('about-strip')
  })
})

describe('the governance pages\' phone row', () => {
  function row(path: string) {
    const { container } = render(
      <MemoryRouter initialEntries={[path]}>
        <GovLayout page="annualMeeting" title="Annual meeting" subtitle="x"><p>x</p></GovLayout>
      </MemoryRouter>,
    )
    return nav(container, 'Governance')
  }

  it('with newAbout on, on the annual meeting page, draws the same strip with its own tab marked', () => {
    flags.newAbout = true
    const { container } = render(
      <MemoryRouter initialEntries={['/meeting']}>
        <GovLayout page="annualMeeting" title="Annual meeting" subtitle="x"><p>x</p></GovLayout>
      </MemoryRouter>,
    )
    const r = nav(container, 'About')
    const current = r.querySelector('[aria-current="page"]') as HTMLElement
    expect(current.textContent).toBe('Annual meeting')
    expect(has(current, 'border-gold-ink', 'border-b-[3px]', 'font-semibold', 'text-ink', 'min-h-11')).toBe(true)
    expect([...r.querySelectorAll('a')].filter((a) => has(a, 'border-gold-ink'))).toHaveLength(1)
    expect(r.getAttribute('data-slot')).toBe('about-strip')
    expect(has(r, 'overflow-x-auto')).toBe(true)
    expect(has(r, 'lg:hidden')).toBe(false)
  })

  it('with newAbout off, is the row it was, class for class, and carries no new attribute', () => {
    flags.newAbout = false
    const r = row('/governance/board')
    expect(r.className).toBe('-mx-4 mb-6 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:hidden')
    expect(r.getAttributeNames().sort()).toEqual(['aria-label', 'class'])
    expect(r.firstElementChild!.className).toBe('flex w-max gap-2')
    const links = [...r.querySelectorAll('a')]
    expect(links.length).toBeGreaterThan(0)
    for (const a of links) {
      const current = a.getAttribute('aria-current') === 'page'
      expect(a.className).toBe(
        'inline-flex min-h-11 items-center whitespace-nowrap rounded-full border px-3.5 py-1.5 text-sm transition-colors ' +
          (current
            ? 'border-brand-navy bg-brand-navy font-medium text-white underline decoration-2 underline-offset-4'
            : 'border-border bg-card text-muted-foreground hover:border-ink/40 hover:text-foreground'),
      )
    }
  })
})

describe('contrast, read from the tokens', () => {
  const rules = indexCssRules()
  const LOOKS = {
    light: rootTokens(rules, { look: true, dark: false }),
    dark: rootTokens(rules, { look: true, dark: true }),
    'heritage, light': scopeTokens(rules, { look: true, dark: false }, 'heritage'),
    'heritage, dark': scopeTokens(rules, { look: true, dark: true }, 'heritage'),
  }
  const get = (tokens: Map<string, string>, name: string) => {
    const v = tokens.get(name)
    if (!v) throw new Error(`${name} is not set`)
    return v
  }
  it.each(Object.entries(LOOKS))('%s: the marker reaches 3:1 and the words 4.5:1 on the page ground', (_look, tokens) => {
    const ground = get(tokens, '--ground')
    expect(contrast(get(tokens, '--gold-ink'), ground), 'marker').toBeGreaterThanOrEqual(3)
    expect(contrast(get(tokens, '--ink'), ground), 'current tab words').toBeGreaterThanOrEqual(4.5)
    expect(contrast(get(tokens, '--ink-muted'), ground), 'other tabs\' words').toBeGreaterThanOrEqual(4.5)
  })

  it('the marker is not the brand gold, 2.28:1 on white, in a light look', () => {
    for (const look of ['light', 'heritage, light'] as const) expect(get(LOOKS[look], '--gold-ink')).not.toBe('#c8a94a')
  })

  it('draws the ring inside the tab, so the row that scrolls does not cut it', () => {
    const css = read('src/index.css')
    expect(css).toMatch(/:root\[data-look="new"\] \[data-slot="about-strip"\] a:focus-visible \{\s*outline-offset: -5px;/)
  })
})
