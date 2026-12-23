// @vitest-environment jsdom
//
// The Privacy page (privacyPage, off): its sections in order, the words that must stay true of the site, the services it names
// and the ones it does not, its one link, and the footer's link, which waits for the switch.
import { cleanup, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { FEATURES, type Features } from '@/lib/features'
import { footerColumns, isLive, navEntry } from '@/lib/nav'
import { PrivacyPage, PRIVACY_ADDRESS, PRIVACY_UPDATED } from '@/pages/PrivacyPage'

const read = (file: string) => readFileSync(join(__dirname, '../..', file), 'utf8')
const draw = () => render(<MemoryRouter><PrivacyPage /></MemoryRouter>).container
/** The page's words, spaces run together. */
const words = () => (draw().textContent ?? '').replace(/\s+/g, ' ')

afterEach(cleanup)

describe('the Privacy page', () => {
  it('has one title and five short sections, in order', () => {
    draw()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Privacy')
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['What we keep', 'Who else sees it', 'What everyone can see', 'Trackers', 'Your choices'])
    expect(screen.getAllByRole('region')).toHaveLength(5)
  })

  it('says when it last changed, with the weekday', () => {
    draw()
    expect(PRIVACY_UPDATED).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(document.querySelector('[data-slot="legal-updated"]')?.textContent).toMatch(/^Updated (Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day, [A-Z][a-z]+ \d{1,2}, \d{4}$/)
  })

  it('stays short', () => {
    expect(words().split(' ').length).toBeLessThan(260)
  })

  it('names no company behind the scoresheet scanner, the sign-in, the hosting, the email or the spam check', () => {
    const page = words()
    expect(page).toContain('an outside service that reads the moves')
    expect(page).not.toMatch(/supabase|cloudflare|turnstile|resend|amazon|model/i)
  })

  it('promises no more than the site does: a member who has played is kept, and only board seats carry a photo', () => {
    const page = words()
    expect(page).toContain('Past results and payment records stay.')
    expect(page).toContain('a photo if you serve on the board')
  })

  it('makes no claim about tax or nonprofit standing', () => {
    expect(words()).not.toMatch(/nonprofit|non-profit|501|tax/i)
  })

  it('gives one address to write to, as a mail link', () => {
    draw()
    expect(screen.getByRole('link', { name: PRIVACY_ADDRESS }).getAttribute('href')).toBe(`mailto:${PRIVACY_ADDRESS}`)
  })
})

describe('the way to the page', () => {
  const having = (privacyPage: boolean): Features => ({ ...FEATURES, privacyPage })
  const contact = (features: Features) => footerColumns(features).find((c) => c.title === 'Contact')!.links

  it('waits for the switch: no footer link and no route with it off', () => {
    expect(FEATURES.privacyPage).toBe(false)
    expect(contact(having(false))).not.toContain('privacy')
    expect(isLive('privacy', having(false))).toBe(false)
    expect(read('src/App.tsx')).toContain('{FEATURES.privacyPage && <Route path="/privacy" element={<PrivacyPage />} />}')
  })

  it('closes the footer\'s Contact column with it on', () => {
    expect(contact(having(true)).at(-1)).toBe('privacy')
    expect(navEntry('privacy', having(true)).href).toBe('/privacy')
    expect(navEntry('privacy', having(true)).label).toBe('Privacy')
  })
})
