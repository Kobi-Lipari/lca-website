// @vitest-environment jsdom
//
// The Donate dialog with amount buttons (switch donatePresets): $25, $50, $100
// and Other as one radio group, whole dollars from $1 to $10,000 as the
// checkout takes, the amount on the final button, and every Donate entry
// point opening this one component. The checkout is mocked; nothing is called.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ createDonationCheckout: vi.fn() }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, donatePresets: true } }
})

const { DonateDialog } = await import('@/components/DonateButton')
const parts = await import('@/components/donateParts')
const { GIVE_MAX, GIVE_MIN } = await import('@domain/membership/give')

const ROOT = join(__dirname, '../..')

function Open({ handOff, onClose }: { handOff: (url: string) => void; onClose?: () => void }) {
  const [open, setOpen] = useState(true)
  return (
    <DonateDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) onClose?.()
      }}
      handOff={handOff}
    />
  )
}

beforeEach(() => api.createDonationCheckout.mockReset())
afterEach(cleanup)

describe('the donation dialog with amount buttons', () => {
  it('shows one radio group of $25, $50, $100 and Other, starting on $25, and says the amount on the button', () => {
    render(<Open handOff={vi.fn()} />)
    const group = screen.getByRole('group', { name: 'Amount' })
    const radios = Array.from(group.querySelectorAll('input[type="radio"]')) as HTMLInputElement[]
    expect(radios.map((r) => r.labels?.[0]?.textContent)).toEqual(['$25', '$50', '$100', 'Other'])
    expect(radios.map((r) => r.checked)).toEqual([true, false, false, false])
    expect(new Set(radios.map((r) => r.name)).size).toBe(1)
    expect(screen.getByRole('button', { name: 'Donate $25' })).toBeTruthy()
    fireEvent.click(screen.getByLabelText('$100'))
    expect(screen.getByRole('button', { name: 'Donate $100' })).toBeTruthy()
    expect(screen.queryByLabelText('Other amount, in dollars')).toBeNull()
  })

  it('draws the amounts as one row of four from 360 pixels, two rows of two below, and no blank band above Give', () => {
    render(<Open handOff={vi.fn()} />)
    const grid = screen.getByRole('group', { name: 'Amount' }).querySelector('div')!
    expect(grid.className).toContain('grid-cols-2')
    expect(grid.className).toContain('min-[360px]:grid-cols-4')
    const form = screen.getByRole('button', { name: 'Donate $25' }).closest('form')!
    // Nothing between the amounts and the button holds space while there is no problem to say.
    expect(form.querySelector('[role="alert"]')).toBeNull()
  })

  it('says under the button how the card payment is handled, then asks a business or school to become a sponsor', () => {
    render(<Open handOff={vi.fn()} />)
    expect(screen.getByText('Card payment is handled by Stripe.')).toBeTruthy()
    expect(screen.getByText(/A business or school\?/)).toBeTruthy()
    const link = screen.getByRole('link', { name: 'Become a sponsor' })
    expect(link.getAttribute('href')).toBe('/sponsor')
    const give = screen.getByRole('button', { name: 'Donate $25' })
    expect(give.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('draws its own 44 pixel close button, clear of the title, that closes the dialog', () => {
    const onClose = vi.fn()
    render(<Open handOff={vi.fn()} onClose={onClose} />)
    const close = screen.getByRole('button', { name: 'Close' })
    expect(close.className).toContain('size-11')
    expect(screen.getByRole('heading', { name: 'Support the Louisiana Chess Association' }).parentElement?.className).toContain('pr-9')
    fireEvent.click(close)
    expect(onClose).toHaveBeenCalled()
  })

  it('shows the one line about a gift from its constant', () => {
    render(<Open handOff={vi.fn()} />)
    expect(screen.getByText(parts.DONATE_IMPACT_LINE)).toBeTruthy()
  })

  it('asks for a checkout for the chosen whole-dollar amount and hands the donor on', async () => {
    api.createDonationCheckout.mockResolvedValueOnce({ paymentId: 'p', paymentUrl: 'https://checkout.stripe.example/x' })
    const handOff = vi.fn()
    render(<Open handOff={handOff} />)
    fireEvent.click(screen.getByLabelText('$50'))
    fireEvent.click(screen.getByRole('button', { name: 'Donate $50' }))
    await waitFor(() => expect(handOff).toHaveBeenCalledWith('https://checkout.stripe.example/x'))
    expect(api.createDonationCheckout).toHaveBeenCalledTimes(1)
    expect(api.createDonationCheckout).toHaveBeenCalledWith(50)
    expect(screen.getByRole('button', { name: 'Starting checkout…' }).hasAttribute('disabled')).toBe(true)
  })

  it('takes Other as whole dollars, with a leading $ and commas allowed, and gives the amount on the button', async () => {
    api.createDonationCheckout.mockResolvedValueOnce({ paymentId: 'p', paymentUrl: 'https://checkout.stripe.example/y' })
    const handOff = vi.fn()
    render(<Open handOff={handOff} />)
    fireEvent.click(screen.getByLabelText('Other'))
    const box = screen.getByLabelText('Other amount, in dollars')
    expect(screen.getByText(/from \$1 to \$10,000/)).toBeTruthy()
    fireEvent.change(box, { target: { value: '$1,250' } })
    fireEvent.click(screen.getByRole('button', { name: 'Donate $1250' }))
    await waitFor(() => expect(handOff).toHaveBeenCalled())
    expect(api.createDonationCheckout).toHaveBeenCalledWith(1250)
  })

  it.each([
    ['', 'Type the amount you would like to give.'],
    ['abc', 'Use numbers only, such as 40.'],
    ['12.50', 'Whole dollars only, such as 40.'],
    ['0', 'The smallest gift is $1.'],
    ['10001', 'For a gift over $10,000, please write to the board.'],
  ])('says in plain words what is wrong with Other = %j and asks for no checkout', (typed, words) => {
    render(<Open handOff={vi.fn()} />)
    fireEvent.click(screen.getByLabelText('Other'))
    const box = screen.getByLabelText('Other amount, in dollars')
    fireEvent.change(box, { target: { value: typed } })
    fireEvent.click(screen.getByRole('button', { name: 'Donate' }))
    expect(screen.getByText(words)).toBeTruthy()
    expect(box.getAttribute('aria-invalid')).toBe('true')
    expect(api.createDonationCheckout).not.toHaveBeenCalled()
  })

  it('accepts exactly the server limits: $1 and $10,000', async () => {
    api.createDonationCheckout.mockResolvedValue({ paymentId: 'p', paymentUrl: 'https://checkout.stripe.example/z' })
    for (const [typed, sent] of [['1', 1], ['10000', 10000]] as const) {
      const { unmount } = render(<Open handOff={vi.fn()} />)
      fireEvent.click(screen.getByLabelText('Other'))
      fireEvent.change(screen.getByLabelText('Other amount, in dollars'), { target: { value: typed } })
      fireEvent.click(screen.getByRole('button', { name: `Donate $${sent}` }))
      await waitFor(() => expect(api.createDonationCheckout).toHaveBeenLastCalledWith(sent))
      unmount()
    }
    expect([GIVE_MIN, GIVE_MAX]).toEqual([1, 10000])
  })

  it('shows a failed checkout in words and gives the button back', async () => {
    api.createDonationCheckout.mockRejectedValueOnce(new Error('Could not start the payment process. Please try again in a moment.'))
    render(<Open handOff={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Donate $25' }))
    expect(await screen.findByText('Could not start the payment process. Please try again in a moment.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Donate $25' }).hasAttribute('disabled')).toBe(false)
  })

  it('closes with Escape', async () => {
    const onClose = vi.fn()
    render(<Open handOff={vi.fn()} onClose={onClose} />)
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })

  it('keeps the 44 pixel rule in its source: every choice and the button are min-h-11', () => {
    const source = readFileSync(join(ROOT, 'src/components/DonateButton.tsx'), 'utf8')
    expect(source).toMatch(/CHOICE_BOX =\s*'flex min-h-11/)
    expect(source).toMatch(/min-h-11 w-full bg-lca-gold/)
  })
})

describe('every Donate entry point opens this one dialog', () => {
  it('has no second donation form: only the dialog and the Give page post to the checkout, and the six bars and footers, with the address /donate, each load the one dialog', () => {
    const files: string[] = []
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name)
        if (entry.isDirectory()) walk(full)
        else if (/\.tsx?$/.test(entry.name)) files.push(full)
      }
    }
    walk(join(ROOT, 'src'))
    const rel = (f: string) => f.slice(ROOT.length + 1)
    const users = files.filter((f) => /createDonationCheckout/.test(readFileSync(f, 'utf8'))).map(rel)
    expect(users.sort()).toEqual([
      'src/areas/membership/api.ts',
      'src/areas/membership/components/GiveForm.tsx',
      'src/components/DonateButton.tsx',
    ])
    const hosts = files.filter((f) => /import\('@\/components\/DonateButton'\)/.test(readFileSync(f, 'utf8'))).map(rel).sort()
    expect(hosts).toEqual([
      'src/components/DonateOnAddress.tsx',
      'src/components/layout/ColophonFooter.tsx',
      'src/components/layout/FamilyHeader.tsx',
      'src/components/layout/Masthead.tsx',
      'src/components/layout/MobileAppBar.tsx',
      'src/components/layout/SiteFooter.tsx',
      'src/components/layout/SiteHeader.tsx',
    ])
  })
})
