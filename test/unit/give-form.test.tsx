// @vitest-environment jsdom
//
// The Give page's amount rules (domain/membership/give.ts) and its form
// (src/areas/membership/components/GiveForm.tsx, src/pages/GivePage.tsx):
// the quick amounts, Other and its limits, the button's words, the choices
// kept after a cancelled checkout, no name or email asked, nothing about
// taxes, and a checkout that is asked for exactly once with a stand-in for
// the server (no outside service is called).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  GIVE_AMOUNTS,
  GIVE_DEFAULT_AMOUNT,
  GIVE_MAX,
  GIVE_MIN,
  checkOtherAmount,
  giveButtonLabel,
  otherAmountProblem,
} from '@domain/membership/give'

const api = vi.hoisted(() => ({ createDonationCheckout: vi.fn() }))
const gov = vi.hoisted(() => ({ getGovernanceDocuments: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))
vi.mock('@/areas/governance/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/areas/governance/api')>()),
  ...gov,
}))

const { GivePage } = await import('@/pages/GivePage')
const ROOT = join(__dirname, '../..')

beforeEach(() => {
  gov.getGovernanceDocuments.mockResolvedValue([])
  api.createDonationCheckout.mockResolvedValue({ paymentId: 'pay-x', paymentUrl: 'https://checkout.example/session' })
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('the amount rules', () => {
  it('has the quick amounts $10, $25, $50 and $100, starting on $25', () => {
    expect([...GIVE_AMOUNTS]).toEqual([10, 25, 50, 100])
    expect(GIVE_DEFAULT_AMOUNT).toBe(25)
  })

  it('keeps its bounds equal to the server\'s', () => {
    const server = readFileSync(join(ROOT, 'functions/api/donations/checkout.ts'), 'utf8')
    expect(GIVE_MIN).toBe(1)
    expect(server).toContain(`amount < ${GIVE_MIN}`)
    expect(server).toContain(`amount > ${GIVE_MAX}`)
  })

  it.each([
    ['1', 1],
    ['25', 25],
    ['$40', 40],
    [' 1,250 ', 1250],
    ['10000', 10000],
    ['12.00', 12],
  ])('takes %j as $%i', (text, amount) => {
    expect(checkOtherAmount(text)).toEqual({ ok: true, amount })
  })

  it.each([
    ['', 'blank'],
    ['   ', 'blank'],
    ['$', 'blank'],
    ['0', 'too_small'],
    ['0.00', 'too_small'],
    ['abc', 'not_a_number'],
    ['-5', 'not_a_number'],
    ['1e3', 'not_a_number'],
    ['12.5', 'not_whole'],
    ['10001', 'too_large'],
  ])('refuses %j as %s', (text, reason) => {
    expect(checkOtherAmount(text)).toEqual({ ok: false, reason })
  })

  it('says $1 or more for a blank or small amount, and sends a large one to the board', () => {
    expect(otherAmountProblem(checkOtherAmount(''))).toBe('$1 or more')
    expect(otherAmountProblem(checkOtherAmount('0'))).toBe('$1 or more')
    expect(otherAmountProblem(checkOtherAmount('10001'))).toBe('For gifts over $10,000, please write to the board.')
    expect(otherAmountProblem(checkOtherAmount('12.5'))).toBe('Whole dollars only.')
    expect(otherAmountProblem(checkOtherAmount('25'))).toBeNull()
  })

  it('words the button', () => {
    expect(giveButtonLabel(25)).toBe('Continue to Stripe · $25')
  })
})

function renderGive(entry = '/give') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <GivePage />
    </MemoryRouter>,
  )
}
const button = () => screen.getByRole('button', { name: /^Continue to Stripe|^Starting checkout/ }) as HTMLButtonElement

describe('the Give page', () => {
  it('is one form: one radio group of amounts with Other, one button, and no name, email or address field', async () => {
    renderGive()
    await act(async () => {})
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Donate to Louisiana chess')
    const radios = screen.getAllByRole('radio').map((r) => (r as HTMLInputElement).value)
    expect(radios).toEqual(['10', '25', '50', '100', 'other'])
    expect(document.querySelectorAll('input[type="email"], input[name*="name" i], input[name*="email" i]')).toHaveLength(0)
    // The one text box is the Other amount, always drawn so that choosing Other moves nothing and no space is held blank.
    expect(screen.getAllByRole('textbox').map((t) => t.getAttribute('id') && (t as HTMLInputElement).labels?.[0]?.textContent)).toEqual(['Other amount, in dollars'])
    expect(screen.getByText('$1 or more')).toBeTruthy()
    expect(button().textContent).toBe('Continue to Stripe · $25')
    expect(button().disabled).toBe(false)
  })

  it('chooses Other when a number is typed in the box, and keeps the quick amount until then', async () => {
    renderGive()
    await act(async () => {})
    const box = screen.getByLabelText('Other amount, in dollars') as HTMLInputElement
    expect((screen.getByLabelText('$25') as HTMLInputElement).checked).toBe(true)
    fireEvent.change(box, { target: { value: '40' } })
    expect((screen.getByLabelText('Other') as HTMLInputElement).checked).toBe(true)
    expect(button().textContent).toBe('Continue to Stripe · $40')
  })

  it('says nothing about taxes, goals, totals or bars', async () => {
    renderGive()
    await act(async () => {})
    const text = document.body.textContent ?? ''
    expect(text).not.toMatch(/tax|deductib|goal|raised|progress/i)
    expect(document.querySelector('[role="progressbar"], progress, meter')).toBeNull()
  })

  it('changes the button with each quick amount', async () => {
    renderGive()
    await act(async () => {})
    fireEvent.click(screen.getByLabelText('$100'))
    expect(button().textContent).toBe('Continue to Stripe · $100')
  })

  it('keeps the button off with "$1 or more" for a blank or small Other, and on for a good one', async () => {
    renderGive()
    await act(async () => {})
    fireEvent.click(screen.getByLabelText('Other'))
    expect(button().disabled).toBe(true)
    expect(screen.getByText('$1 or more')).toBeTruthy()
    const box = screen.getByLabelText('Other amount, in dollars') as HTMLInputElement
    expect(box.getAttribute('inputmode')).toBe('numeric')
    fireEvent.change(box, { target: { value: '0' } })
    expect(button().disabled).toBe(true)
    fireEvent.change(box, { target: { value: '15' } })
    expect(button().disabled).toBe(false)
    expect(button().textContent).toBe('Continue to Stripe · $15')
  })

  it('asks the checkout once, for the amount, with the Give return, and hands the tab to Stripe', async () => {
    const handOff = vi.fn()
    const { GiveForm } = await import('@/areas/membership/components/GiveForm')
    render(<GiveForm handOff={handOff} />)
    fireEvent.click(screen.getByLabelText('$50'))
    await act(async () => {
      fireEvent.click(button())
    })
    expect(api.createDonationCheckout).toHaveBeenCalledTimes(1)
    expect(api.createDonationCheckout).toHaveBeenCalledWith(50, { returnTo: 'give' })
    expect(handOff).toHaveBeenCalledWith('https://checkout.example/session')
  })

  it('says why when the checkout cannot start, and leaves the button free again', async () => {
    api.createDonationCheckout.mockRejectedValue(new Error('Could not start the payment process. Please try again in a moment.'))
    const { GiveForm } = await import('@/areas/membership/components/GiveForm')
    render(<GiveForm handOff={vi.fn()} />)
    await act(async () => {
      fireEvent.click(button())
    })
    expect(screen.getByRole('alert').textContent).toBe('Could not start the payment process. Please try again in a moment.')
    expect(button().disabled).toBe(false)
  })

  it('frees the button again when the page comes back from the browser\'s memory, and reads out a problem with the amount politely', async () => {
    const { GiveForm } = await import('@/areas/membership/components/GiveForm')
    api.createDonationCheckout.mockReturnValue(new Promise(() => {}))
    render(<GiveForm handOff={vi.fn()} />)
    await act(async () => {
      fireEvent.click(button())
    })
    expect(button().disabled).toBe(true)
    await act(async () => {
      window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
    })
    expect(button().disabled).toBe(false)
    fireEvent.click(screen.getByLabelText('Other'))
    expect(screen.getByText('$1 or more').closest('[aria-live="polite"]')).not.toBeNull()
  })

  it('after a cancelled checkout says nothing was charged and keeps the amount, quick or Other', async () => {
    renderGive('/give?cancelled=1&amount=50')
    await act(async () => {})
    expect(screen.getByText('Nothing was charged. Try again when you’re ready.')).toBeTruthy()
    expect((screen.getByLabelText('$50') as HTMLInputElement).checked).toBe(true)
    cleanup()
    renderGive('/give?cancelled=1&amount=37')
    await act(async () => {})
    expect((screen.getByLabelText('Other') as HTMLInputElement).checked).toBe(true)
    expect((screen.getByLabelText('Other amount, in dollars') as HTMLInputElement).value).toBe('37')
    expect(button().textContent).toBe('Continue to Stripe · $37')
  })

  it('ignores a kept amount it cannot use', async () => {
    renderGive('/give?cancelled=1&amount=abc')
    await act(async () => {})
    expect((screen.getByLabelText('$25') as HTMLInputElement).checked).toBe(true)
    cleanup()
    renderGive('/give?cancelled=1&amount=99999')
    await act(async () => {})
    expect((screen.getByLabelText('$25') as HTMLInputElement).checked).toBe(true)
  })

  it('links the treasurer\'s report when there is one, and says where the report will be when there is none', async () => {
    renderGive()
    await act(async () => {})
    expect(screen.getByText(/The treasurer publishes a report after each fiscal year/)).toBeTruthy()
    cleanup()
    gov.getGovernanceDocuments.mockResolvedValue([
      { id: 'a', category: 'treasurer', title: 'T', year: 2025, doc_date: null, filename: null, file_url: null, created_at: '', content: null },
    ])
    renderGive()
    await act(async () => {})
    expect(screen.getByRole('link', { name: /treasurer.s report, 2025/ })).toBeTruthy()
  })
})
