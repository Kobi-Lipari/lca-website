// @vitest-environment jsdom
//
// The scoresheet scanner's "Try again" (src/pages/ScannerPage.tsx). The scan
// endpoint answers 424, not 502, when the model service failed or its reply
// could not be read, since on the live domain the host puts its own page in
// place of a 502 (decision 84); it answers 503 when the service is busy. The
// page offers "Try again" for both and shows the endpoint's own words, and
// offers it for no other refusal, such as the day's limit.
// Every name here is made up.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { ApiError } from '@/lib/http'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/resizeImage', () => ({ downscaleImage: async (file: File) => file }))
const scanScoresheet = vi.fn()
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), scanScoresheet: (...args: unknown[]) => scanScoresheet(...args) }))

const { ScannerPage } = await import('@/pages/ScannerPage')

const realCreate = URL.createObjectURL
const realRevoke = URL.revokeObjectURL
beforeEach(() => {
  scanScoresheet.mockReset()
  URL.createObjectURL = vi.fn(() => 'blob:fixture/1')
  URL.revokeObjectURL = vi.fn()
})
afterEach(() => {
  cleanup()
  URL.createObjectURL = realCreate
  URL.revokeObjectURL = realRevoke
})

const member = { user: { id: 'fx-m-p1' }, member: { id: 'fx-m-p1', role: 'member' }, session: null, role: 'member', loading: false } as unknown as AuthContextValue

async function scanFailingWith(status: number, words: string) {
  scanScoresheet.mockRejectedValue(new ApiError(words, status))
  const { container } = render(
    <AuthContext.Provider value={member}>
      <MemoryRouter initialEntries={['/scanner']}>
        <ScannerPage />
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  const inputs = [...container.querySelectorAll<HTMLInputElement>('input[type="file"]:not([capture])')]
  fireEvent.change(inputs[inputs.length - 1], { target: { files: [new File(['fixture image bytes'], 'sheet.jpg', { type: 'image/jpeg' })] } })
  fireEvent.click(await screen.findByRole('button', { name: 'Scan this sheet' }))
  expect(await screen.findByText(words)).toBeTruthy()
}

describe('the scanner page after a failed scan', () => {
  it.each([
    [424, 'The scanner is unavailable right now. Please try again later.'],
    [424, "The scan didn't come back readable. Please try again."],
    [503, 'The scanner is busy. Please try again in a minute.'],
  ])('offers "Try again" for a %i, with the endpoint\'s own words', async (status, words) => {
    await scanFailingWith(status, words)
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
    scanScoresheet.mockClear()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await vi.waitFor(() => expect(scanScoresheet).toHaveBeenCalledTimes(1))
  })

  it('offers no "Try again" for a refusal it cannot fix by trying, such as the day\'s limit', async () => {
    await scanFailingWith(429, 'You have used today\'s scans. Try again tomorrow.')
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Start over' })).toBeTruthy()
  })
})
