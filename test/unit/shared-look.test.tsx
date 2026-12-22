// @vitest-environment jsdom
//
// The look and feel review's shared changes, each behind its own switch, off: one quiet page header (quietHeader,
// change 1), one loading look (loadingShapes, change 6), gold for the main button (goldForAction, change 8) and forms
// that fill a wide screen (centeredForms, change 14). Held here: the attributes src/lib/sharedLook.ts writes, every
// rule of src/styles/sharedLook.css under one of them, the colours of a chosen state, and what each page draws with a
// switch on and with it off.
import { act, cleanup, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { applySharedLook } from '@/lib/sharedLook'
import { pagePlaceholder } from '@/lib/pagePlaceholders'
import { contrast, indexCssRules, parseRules, read, rootTokens } from './helpers/cssTokens'

const flags = vi.hoisted(() => ({ quietHeader: false, loadingShapes: false, centeredForms: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      get quietHeader() { return flags.quietHeader },
      get loadingShapes() { return flags.loadingShapes },
      get centeredForms() { return flags.centeredForms },
    },
  }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getBoardSeats: async () => [],
}))

const { PageHero } = await import('@/components/PageHero')
const { LoadingList } = await import('@/components/layout/LoadingRows')
const { PagePlaceholder } = await import('@/components/layout/PagePlaceholder')
const { SuggestClubPage } = await import('@/pages/SuggestClubPage')
const { ContactPage } = await import('@/pages/ContactPage')
const { LoginPage } = await import('@/pages/LoginPage')

const guest = { user: null, member: null, session: null, role: null, loading: false, memberLoading: false } as unknown as AuthContextValue

async function draw(path: string, element: ReactNode) {
  await act(async () => {
    render(<AuthContext.Provider value={guest}><MemoryRouter initialEntries={[path]}>{element}</MemoryRouter></AuthContext.Provider>)
  })
}

beforeEach(() => {
  Object.assign(flags, { quietHeader: false, loadingShapes: false, centeredForms: false })
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}) })))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const ATTRIBUTES = ['data-quiet-header', 'data-gold-action', 'data-loading-shapes'] as const

describe('the three attributes on <html>', () => {
  const all = { newLook: true, pageHeaderSeal: true, quietHeader: true, goldForAction: true, loadingShapes: true }
  const written = (switches: typeof all) => {
    const root = document.createElement('html')
    applySharedLook(root, all)
    applySharedLook(root, switches)
    return ATTRIBUTES.filter((name) => root.hasAttribute(name))
  }

  it('writes each with its own switch and the new look on, and takes it off again', () => {
    expect(written(all)).toEqual([...ATTRIBUTES])
    expect(written({ ...all, newLook: false })).toEqual([])
    expect(written({ ...all, quietHeader: false })).toEqual(['data-gold-action', 'data-loading-shapes'])
    expect(written({ ...all, pageHeaderSeal: false })).toEqual(['data-gold-action', 'data-loading-shapes'])
    expect(written({ ...all, goldForAction: false })).toEqual(['data-quiet-header', 'data-loading-shapes'])
    expect(written({ ...all, loadingShapes: false })).toEqual(['data-quiet-header', 'data-gold-action'])
  })

  it('is written from src/main.tsx before the app is drawn, and its stylesheet is imported from index.css', () => {
    const main = read('src/main.tsx')
    const call = main.indexOf('applySharedLook(document.documentElement, FEATURES)')
    expect(call).toBeGreaterThan(-1)
    expect(call).toBeLessThan(main.indexOf('createRoot('))
    expect(read('src/index.css')).toContain('@import "./styles/sharedLook.css";')
  })
})

describe('src/styles/sharedLook.css', () => {
  it('has every rule under the new look and one of the attributes, so a switch off changes nothing', () => {
    const rules = parseRules(read('src/styles/sharedLook.css'))
    expect(rules.length).toBeGreaterThan(20)
    for (const rule of rules) {
      expect(rule.selector.slice(0, 90)).toMatch(/^:root\[data-look="new"\]\[data-(quiet-header|gold-action|loading-shapes)\]/)
    }
  })

  it('draws a chosen state in ink on the page\'s ground, at 4.5:1 or better in light and dark', () => {
    for (const dark of [false, true]) {
      const tokens = rootTokens(indexCssRules(), { look: true, dark })
      expect(contrast(tokens.get('--ground')!, tokens.get('--ink')!)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(tokens.get('--ink')!, tokens.get('--surface-2')!)).toBeGreaterThanOrEqual(4.5)
    }
  })
})

describe('the quiet page header', () => {
  const hero = <PageHero title="Clubs near you" trail={[{ label: 'Home', to: '/' }, { label: 'Clubs' }]} subtitle="Find a place to play." />
  const plate = () => document.querySelector('section')!.querySelectorAll('img').length

  it('has the logo plate with the switch off and none with it on, its trail, title and line staying', async () => {
    await draw('/', hero)
    expect(plate()).toBeGreaterThan(0)
    cleanup()
    flags.quietHeader = true
    await draw('/', hero)
    expect(plate()).toBe(0)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Clubs near you')
    expect(document.querySelector('[data-slot="hero-trail"]')!.textContent).toContain('Home')
    expect(screen.getByText('Find a place to play.')).toBeTruthy()
  })

  it('keeps the hall photo behind the header when the photos are on', () => {
    const source = read('src/components/PageHero.tsx')
    expect(source).toContain('{withPhoto && photo && <PageHeaderPhoto page={photo} />}')
    expect(source).not.toMatch(/withPhoto = [^\n]*quiet/)
  })
})

describe('the loading look', () => {
  it('leaves a page\'s own loading line alone with the switch off, and draws rows with the words for a screen reader with it on', async () => {
    const list = <LoadingList words="Loading events…"><p>Loading events…</p></LoadingList>
    await draw('/', list)
    expect(document.querySelector('[data-loading-rows]')).toBeNull()
    expect(screen.getByText('Loading events…').className).toBe('')
    cleanup()
    flags.loadingShapes = true
    await draw('/', list)
    expect(screen.getByRole('status').textContent).toBe('Loading events…')
    expect(screen.getByRole('status').className).toBe('sr-only')
    expect(document.querySelectorAll('[data-loading-block]')).toHaveLength(3)
  })

  it('draws the page\'s header with its name at once, names the tab, and gives the name back when it goes', async () => {
    flags.loadingShapes = true
    await draw('/contact', <PagePlaceholder />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Contact')
    expect(screen.getByRole('status').textContent).toBe('Loading Contact…')
    expect(document.title).toContain('Contact')
    expect(document.querySelector('[data-loading-line]')).toBeTruthy()
    cleanup()
    expect(document.title).not.toContain('Contact')
  })

  it('knows the shape of a page by its address, and names none it does not know', () => {
    const at = (path: string, centeredForms = false) => pagePlaceholder(path, { centeredForms })
    expect(at('/tournaments')).toMatchObject({ body: 'list', header: true, filters: true })
    expect(at('/tournaments/')).toEqual(at('/tournaments'))
    expect(at('/tournaments/some-event')).toMatchObject({ body: 'detail', header: true })
    expect(at('/tournaments/some-event').title).toBeUndefined()
    expect(at('/tournaments/some-event/print').header).toBe(false)
    expect(at('/login').header).toBe(true)
    expect(at('/login', true).header).toBe(false)
  })
})

describe('the forms on a wide screen', () => {
  const next = () => screen.queryByRole('complementary', { name: 'What happens next' })

  it('draws no panel on Suggest a club or Contact with the switch off', async () => {
    await draw('/clubs/suggest', <SuggestClubPage />)
    expect(next()).toBeNull()
    cleanup()
    await draw('/contact', <ContactPage />)
    expect(next()).toBeNull()
  })

  it('says beside Suggest a club what happens to it, for each side, and promises no email', async () => {
    flags.centeredForms = true
    await draw('/clubs/suggest', <SuggestClubPage />)
    expect(within(next()!).getAllByRole('listitem')).toHaveLength(3)
    expect(next()!.textContent).toContain('Then the club goes on the map.')
    expect(next()!.textContent).not.toMatch(/you get|we email|within|days/i)
    cleanup()
    await draw('/clubs/suggest?kind=start', <SuggestClubPage />)
    expect(within(next()!).getAllByRole('listitem')).toHaveLength(2)
    expect(next()!.textContent).not.toContain('map')
  })

  it('says beside Contact what happens to a message, and keeps the contact information', async () => {
    flags.centeredForms = true
    await draw('/contact', <ContactPage />)
    expect(within(next()!).getAllByRole('listitem')).toHaveLength(3)
    expect(screen.getByRole('heading', { name: 'Contact information' })).toBeTruthy()
    // The copy it promises is the one the ticket's own code sends.
    expect(read('functions/utils/email.ts')).toContain('export function supportTicketConfirmationEmail(')
  })

  it('draws Log in as one card: the card\'s title is the one h1, over one Log in button', async () => {
    await draw('/login', <LoginPage />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Log in')
    cleanup()
    flags.centeredForms = true
    await draw('/login', <LoginPage />)
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Welcome back'])
    expect(document.querySelector('section.bg-brand-navy')).toBeNull()
    expect(screen.getAllByText('Log in').map((el) => el.tagName)).toEqual(['BUTTON'])
    expect(screen.getByLabelText('Email')).toBeTruthy()
    expect(screen.getByLabelText('Password')).toBeTruthy()
  })
})
