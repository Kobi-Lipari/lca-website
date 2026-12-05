// @vitest-environment jsdom
//
// The newsletter's "Add the official LCA logo" (migration 0086), a choice
// kept with each letter, on unless a person turns it off (the callers decide
// that; the layout draws what it is told):
// - the navy email (renderNewsletter in domain/mail/newsletterLayout.ts):
//   left out or false, byte for byte the email of today, its style blocks
//   untouched; on, the official logo once, centered at 140 pixels wide with
//   its alt words, after the letter's last words and before the footer, on
//   the letter's own ground, and nothing else in the email moved;
// - the look a send is made in (lookOf in functions/utils/admin/campaigns.ts):
//   'logo' true alone turns it on; a look without it, or with anything else
//   there, reads as the navy look of today, with no logo key;
// - More options (src/areas/admin/newsletter/MoreOptions.tsx): the switch is
//   drawn only when the page offers it, off as given, named in plain words,
//   with its note, and a press says the new choice.
// Every word here is made up. Nothing here makes a request.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LOGO_ALT, LOGO_WIDTH, renderNewsletter, STYLE, type NewsletterEmail } from '../../domain/mail/newsletterLayout'
import { lookOf } from '../../functions/utils/admin/campaigns'
import { MoreOptions } from '@/areas/admin/newsletter/MoreOptions'

afterEach(cleanup)

const SITE = 'https://www.example.org'
const EMAIL: NewsletterEmail = {
  siteUrl: SITE,
  month: 'December 2026',
  subject: 'Sample subject one',
  preheader: 'Sample preview line',
  bodyHtml: '<h2>Sample heading one</h2><p>Example words for a sample letter.</p><h2>Sample heading two</h2><p>The last sample words.</p>',
  footerHtml: '<p style="margin:0 0 8px;font-size:12px;">Sample footer words.</p>',
}
const LOGO_SRC = `${SITE}/email-logo.jpg`

const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html')

describe('the navy email with and without the logo', () => {
  it('is today\'s email byte for byte when the choice is left out or false', () => {
    const today = renderNewsletter(EMAIL)
    expect(renderNewsletter({ ...EMAIL, logo: false })).toBe(today)
    expect(today).not.toContain('email-logo.jpg')
    expect(today).not.toContain(LOGO_ALT)
  })

  it('draws the official logo once, centered at 140 pixels with its alt words, after the letter and before the footer', () => {
    const html = renderNewsletter({ ...EMAIL, logo: true })
    const doc = parse(html)
    const logos = [...doc.querySelectorAll('img')].filter((img) => img.getAttribute('src') === LOGO_SRC)
    expect(logos).toHaveLength(1)
    const logo = logos[0]
    expect(logo.getAttribute('alt')).toBe('Louisiana Chess Association')
    expect(logo.getAttribute('width')).toBe(String(LOGO_WIDTH))
    expect(LOGO_WIDTH).toBe(140)
    const style = logo.getAttribute('style') ?? ''
    for (const rule of ['display:block', 'margin:0 auto', 'width:140px', 'height:auto', 'border:0']) expect(style).toContain(rule)
    expect(logo.closest('td')?.getAttribute('align')).toBe('center')
    // On the letter's own ground: inside the letter's cell, after its last words, and the footer after it.
    const letter = doc.querySelector('.nl-letter')!
    expect(letter.contains(logo)).toBe(true)
    const at = html.indexOf(LOGO_SRC)
    expect(html.indexOf('The last sample words.')).toBeLessThan(at)
    expect(html.indexOf('class="nl-foot"')).toBeGreaterThan(at)
    expect(logo.closest('table')?.getAttribute('role')).toBe('presentation')
  })

  it('moves nothing else: the email with the logo is today\'s with the logo\'s table alone added, and the style blocks are the same', () => {
    const today = renderNewsletter(EMAIL)
    const withLogo = renderNewsletter({ ...EMAIL, logo: true })
    const table = /<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center"[^]*?<\/table>/.exec(withLogo.slice(withLogo.indexOf('The last sample words.')))?.[0] ?? ''
    expect(table).toContain(LOGO_SRC)
    expect(withLogo.replace(table, '')).toBe(today)
    expect(withLogo).toContain(STYLE)
  })

  it('draws the logo from the site given, its address escaped as the rook\'s is', () => {
    const html = renderNewsletter({ ...EMAIL, siteUrl: 'https://sample.example.org/', logo: true })
    expect(html).toContain('src="https://sample.example.org/email-logo.jpg"')
  })
})

describe('the look a send is made in', () => {
  const navy = { list: 'lca-newsletter', linkCheck: 'sample', look: 'navy', month: 'December 2026', preheader: 'Sample preview line' }

  it('reads today\'s navy look with no logo key', () => {
    expect(lookOf(JSON.stringify(navy))).toEqual({ look: 'navy', month: 'December 2026', preheader: 'Sample preview line' })
  })

  it('turns the logo on for logo true alone', () => {
    expect(lookOf(JSON.stringify({ ...navy, logo: true }))).toEqual({ look: 'navy', month: 'December 2026', preheader: 'Sample preview line', logo: true })
    for (const other of [false, 1, 'true', null, {}]) {
      expect(lookOf(JSON.stringify({ ...navy, logo: other }))).toEqual({ look: 'navy', month: 'December 2026', preheader: 'Sample preview line' })
    }
  })
})

describe('More options\' switch', () => {
  const carry = { hold: () => () => undefined, find: () => null }
  const draw = (logo: boolean | undefined, onLogoChange = vi.fn()) =>
    render(
      <MoreOptions place="end" open onOpenChange={() => {}} preheader="" onPreheaderChange={() => {}} logo={logo} onLogoChange={onLogoChange} reach={null} carry={carry} />,
    )

  it('is not drawn when the page does not offer it, as for a tournament announcement', () => {
    draw(undefined)
    expect(screen.queryByRole('switch')).toBeNull()
    expect(screen.queryByText('Add the official LCA logo')).toBeNull()
  })

  it('is off as given, named in plain words, with its note', () => {
    draw(false)
    const toggle = screen.getByRole('switch', { name: 'Add the official LCA logo' })
    expect((toggle as HTMLInputElement).checked).toBe(false)
    expect(toggle.getAttribute('aria-describedby')).toBeTruthy()
    expect(document.getElementById(toggle.getAttribute('aria-describedby')!)?.textContent).toBe('The logo shows at the end of the letter, above the footer.')
  })

  it('says the new choice when pressed, on and then off', () => {
    const onLogoChange = vi.fn()
    const { rerender } = draw(false, onLogoChange)
    fireEvent.click(screen.getByRole('switch', { name: 'Add the official LCA logo' }))
    expect(onLogoChange).toHaveBeenLastCalledWith(true)
    rerender(
      <MoreOptions place="end" open onOpenChange={() => {}} preheader="" onPreheaderChange={() => {}} logo onLogoChange={onLogoChange} reach={null} carry={carry} />,
    )
    const toggle = screen.getByRole('switch', { name: 'Add the official LCA logo' }) as HTMLInputElement
    expect(toggle.checked).toBe(true)
    fireEvent.click(toggle)
    expect(onLogoChange).toHaveBeenLastCalledWith(false)
  })
})
