// @vitest-environment jsdom
//
// /scanner and the scanner2 switch (WS15, acceptance criterion 25). With the
// switch off, src/pages/ScannerPage.tsx draws today's scanner
// (src/areas/scanner/legacy/TodayScanner.tsx), its words and its photo
// buttons unchanged, and none of the new scanner appears; with it on, the
// new scanner. The page itself holds only that choice and calls no fetch.
// Only /scanner is read here; the Scholastic page's kit line has its own
// test (scholastic-kit-line.test.tsx).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AUTH, showIn } from './helpers/scanCapture'

const flags = vi.hoisted(() => ({ scanner2: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      get scanner2() {
        return flags.scanner2
      },
    },
  }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
const api = vi.hoisted(() => ({ getMyGames: vi.fn() }))
vi.mock('@/areas/scanner/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/areas/scanner/api')>()), ...api }))

const { ScannerPage } = await import('@/pages/ScannerPage')
const { PHOTO_LINE } = await import('@/areas/scanner/captureWords')
const { FEATURES: REAL_FEATURES } = await vi.importActual<typeof import('@/lib/features')>('@/lib/features')

const ROOT = join(__dirname, '../..')

beforeEach(() => {
  api.getMyGames.mockResolvedValue({ scansPerDay: 20, scansLeftToday: 20, profiles: [], tournaments: [], otherGames: [] })
})
afterEach(() => {
  cleanup()
  flags.scanner2 = false
})

describe('with scanner2 off, /scanner is today\'s page', () => {
  it('ships off', () => {
    expect(REAL_FEATURES.scanner2).toBe(false)
  })

  it('signed out: today\'s explainer and rail, word for word, and none of the new scanner', () => {
    showIn(AUTH.signedOut, <ScannerPage />)
    expect(screen.getByRole('heading', { name: 'Log in to scan a scoresheet' })).toBeTruthy()
    expect(screen.getByText(/The scanner is free with an LCA account/)).toBeTruthy()
    expect(screen.getByText('Photos are read once and never stored. Up to 20 scans per day.')).toBeTruthy()
    expect(screen.queryByText(PHOTO_LINE)).toBeNull()
    expect(screen.queryByText('Members only · log in with your LCA account')).toBeNull()
  })

  it('signed in, whatever the membership: today\'s photo buttons, with the camera input, and no members-only card', () => {
    const { container } = showIn(AUTH.noMembership, <ScannerPage />)
    expect(screen.getByRole('heading', { name: 'Add a photo of your scoresheet' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Take a photo' })).toBeTruthy()
    expect(container.querySelector('input[capture="environment"]')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'The scanner is for LCA members' })).toBeNull()
    expect(screen.queryByText(PHOTO_LINE)).toBeNull()
    expect(api.getMyGames).not.toHaveBeenCalled()
  })
})

describe('with scanner2 on, /scanner is the new scanner', () => {
  it('signed out: the new explainer, with the rules and the photo line', () => {
    flags.scanner2 = true
    showIn(AUTH.signedOut, <ScannerPage />)
    expect(screen.getByText('Members only · log in with your LCA account')).toBeTruthy()
    expect(screen.getAllByText(PHOTO_LINE).length).toBeGreaterThan(0)
    expect(screen.queryByText(/never stored/)).toBeNull()
    expect(screen.queryByText(/The scanner is free with an LCA account/)).toBeNull()
  })

  it('signed in without a membership: the members-only card', () => {
    flags.scanner2 = true
    showIn(AUTH.noMembership, <ScannerPage />)
    expect(screen.getByRole('heading', { name: 'The scanner is for LCA members' })).toBeTruthy()
  })
})

describe('the page holds only the choice', () => {
  const page = readFileSync(join(ROOT, 'src/pages/ScannerPage.tsx'), 'utf8')
  const code = page.replace(/^\s*\/\/.*$/gm, '').trim()

  it('calls no fetch and chooses by scanner2 alone, in 15 lines', () => {
    expect(code).not.toMatch(/\bfetch\b/)
    expect(code).toMatch(/return FEATURES\.scanner2 \? <NewScanner \/> : <TodayScanner \/>/)
    // Was 1,049 lines with today's scanner in it; the scanner moved to the area.
    expect(page.split('\n').length - 1).toBe(15)
    expect([...code.matchAll(/^import /gm)]).toHaveLength(3)
  })
})
