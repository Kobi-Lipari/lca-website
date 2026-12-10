// @vitest-environment jsdom
//
// The new scanner from photo to job card (WS15 parts 1 and 2;
// src/areas/scanner/components/NewScanner.tsx, with the scanner's calls
// mocked). Every photo passes the corner check before anything is sent; up
// to 3 pages go, in order, as one reading job, each shrunk with
// downscaleImage first; Scan this sheet answers at once with the sheet-sent
// card, Scan the next sheet and Open My games, and the card asks for the
// job's state without a live feed. A refusal shows its words: busy or down
// keeps the photos for Try again, with nothing counted; an expired session
// asks for a new log in; the day's limit shows the limit. Opened from a
// tournament game (?game=), the sheet is filed under it, with Not this
// game? to drop it. Nothing is sent anywhere.
import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/http'
import { AUTH, chooseFile, deviceIs, onlineIs, photoFile, showIn, cameraIs } from './helpers/scanCapture'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
const shrink = vi.hoisted(() => ({ downscaleImage: vi.fn(async (file: Blob) => new Blob([file], { type: 'image/jpeg' })) }))
vi.mock('@/lib/resizeImage', () => shrink)
const api = vi.hoisted(() => ({ createScanJob: vi.fn(), getScanJob: vi.fn(), getMyGames: vi.fn() }))
vi.mock('@/areas/scanner/api', () => api)
vi.mock('@/areas/scanner/capture', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/areas/scanner/capture')>()),
  checkPhoto: async () => 'ok',
  straighten: async (file: Blob) => file,
}))

const { NewScanner } = await import('@/areas/scanner/components/NewScanner')

const realCreate = URL.createObjectURL
const realRevoke = URL.revokeObjectURL
beforeEach(() => {
  let n = 0
  URL.createObjectURL = vi.fn(() => `blob:fixture/${++n}`)
  URL.revokeObjectURL = vi.fn()
  api.getMyGames.mockResolvedValue({ scansPerDay: 20, scansLeftToday: 18, profiles: [], tournaments: [], otherGames: [] })
  api.getScanJob.mockResolvedValue({ status: 'reading', stage: 'reading', notes: [], gameIds: ['game-1'] })
  api.createScanJob.mockResolvedValue({ jobId: 'job-1', gameIds: ['game-1'], scansLeftToday: 17 })
  deviceIs('laptop')
  cameraIs(undefined)
  onlineIs(true)
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.useRealTimers()
  URL.createObjectURL = realCreate
  URL.revokeObjectURL = realRevoke
})

/** Where the page's address is, so a test can see ?game= go. */
function Address() {
  const location = useLocation()
  return <output data-testid="address">{location.pathname + location.search}</output>
}

function open(at = '/scanner') {
  return showIn(
    AUTH.active,
    <Routes>
      <Route path="/scanner" element={<><NewScanner /><Address /></>} />
    </Routes>,
    at,
  )
}

async function addPage(container: HTMLElement, name: string) {
  chooseFile(container, photoFile(name))
  // The corner check comes first, every time; nothing has been sent.
  expect(await screen.findByRole('heading', { name: 'Is the whole grid in the frame?' })).toBeTruthy()
  expect(api.createScanJob).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Use this photo' }))
  await screen.findByRole('button', { name: /^(Scan this sheet|Try again)$/ })
}

describe('from photo to job card', () => {
  it('checks the corners, shrinks the pages, sends them in order as one job and answers at once with the sheet-sent card', async () => {
    const { container } = open()
    await addPage(container, 'front.jpg')
    await addPage(container, 'back.jpg')
    expect(screen.getByText(/2 of 3 pages · each page is one scan/)).toBeTruthy()
    expect(screen.getByText('Nothing leaves your phone until you tap Scan this sheet.')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Scan this sheet' }))
    expect(await screen.findByRole('heading', { name: /^Sheet sent · \d{1,2}:\d{2} (AM|PM)$/ })).toBeTruthy()

    expect(shrink.downscaleImage).toHaveBeenCalledTimes(2)
    expect((shrink.downscaleImage.mock.calls[0][0] as File).name).toBe('front.jpg')
    expect((shrink.downscaleImage.mock.calls[1][0] as File).name).toBe('back.jpg')
    expect(api.createScanJob).toHaveBeenCalledTimes(1)
    const [sent, options] = api.createScanJob.mock.calls[0] as [Blob[], { gameId?: string }]
    expect(sent).toHaveLength(2)
    expect(sent.every((b) => b.type === 'image/jpeg')).toBe(true)
    expect(options).toEqual({})

    expect(screen.getByRole('button', { name: 'Scan the next sheet' }).getAttribute('data-variant')).toBe('gold')
    expect(screen.getByRole('link', { name: 'Open My games' }).getAttribute('href')).toBe('/dashboard/games')
    expect(screen.getByText('17 of 20 scans left today · resets at midnight')).toBeTruthy()
    // No move streams in, and nothing has been asked yet.
    expect(api.getScanJob).not.toHaveBeenCalled()
    expect(container.textContent).not.toMatch(/\b1\.\s*[a-h]\d/)
  })

  it('then asks for the job\'s state about every 3 seconds, and stops once it is ready', async () => {
    const { container } = open()
    await addPage(container, 'front.jpg')
    vi.useFakeTimers({ shouldAdvanceTime: true })
    fireEvent.click(screen.getByRole('button', { name: 'Scan this sheet' }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(api.getScanJob).not.toHaveBeenCalled()
    api.getScanJob.mockResolvedValue({ status: 'read', stage: 'ready', notes: [], gameIds: ['game-1'] })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })
    expect(api.getScanJob).toHaveBeenCalledWith('job-1')
    expect(screen.getByRole('link', { name: 'Check the moves' }).getAttribute('href')).toBe('/dashboard/games/game-1')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000)
    })
    expect(api.getScanJob).toHaveBeenCalledTimes(1)
  })

  it('Scan the next sheet starts again with no pages', async () => {
    const { container } = open()
    await addPage(container, 'front.jpg')
    fireEvent.click(screen.getByRole('button', { name: 'Scan this sheet' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Scan the next sheet' }))
    expect(screen.getByRole('heading', { name: 'Add a photo of your scoresheet' })).toBeTruthy()
    expect(screen.queryAllByRole('img', { name: /scoresheet/ })).toHaveLength(0)
  })

  it('removes a page before it is sent, with a 44 pixel button', async () => {
    const { container } = open()
    await addPage(container, 'front.jpg')
    await addPage(container, 'back.jpg')
    const remove = screen.getByRole('button', { name: 'Remove page 1' })
    expect(remove.className).toContain('min-h-11')
    fireEvent.click(remove)
    fireEvent.click(screen.getByRole('button', { name: 'Scan this sheet' }))
    await screen.findByRole('button', { name: 'Scan the next sheet' })
    expect(api.createScanJob.mock.calls[0][0]).toHaveLength(1)
  })

  it('Retake goes back to the capture with nothing kept', async () => {
    const { container } = open()
    chooseFile(container, photoFile())
    fireEvent.click(await screen.findByRole('button', { name: 'Retake' }))
    expect(screen.getByRole('heading', { name: 'Add a photo of your scoresheet' })).toBeTruthy()
  })
})

describe('a refused upload', () => {
  it.each([
    [503, 'The scanner is busy. Please try again in a minute.'],
    [502, 'The scanner is unavailable right now. Please try again later.'],
  ])('a %i shows the words, that nothing was counted, and Try again sends the same photos', async (status, words) => {
    api.createScanJob.mockRejectedValueOnce(new ApiError(words, status))
    const { container } = open()
    await addPage(container, 'front.jpg')
    fireEvent.click(screen.getByRole('button', { name: 'Scan this sheet' }))
    expect(await screen.findByText(words)).toBeTruthy()
    expect(screen.getByText('Nothing was counted.')).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Your scoresheet' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('button', { name: 'Scan the next sheet' })).toBeTruthy()
    expect(api.createScanJob).toHaveBeenCalledTimes(2)
    expect(api.createScanJob.mock.calls[1][0]).toHaveLength(1)
  })

  it('an expired session asks for a new log in', async () => {
    api.createScanJob.mockRejectedValueOnce(new ApiError('Sign in again.', 401))
    const { container } = open()
    await addPage(container, 'front.jpg')
    fireEvent.click(screen.getByRole('button', { name: 'Scan this sheet' }))
    expect(await screen.findByText('Your session has expired. Log in again to scan.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Log in again' }).getAttribute('href')).toBe('/login')
  })

  it('the day\'s limit shows the limit, with My games', async () => {
    api.createScanJob.mockRejectedValueOnce(new ApiError("You've used all 20 scans for today. The limit resets at midnight.", 429))
    const { container } = open()
    await addPage(container, 'front.jpg')
    fireEvent.click(screen.getByRole('button', { name: 'Scan this sheet' }))
    expect(await screen.findByText("You've used all 20 scans for today. Reviewing and saving games already read still works.")).toBeTruthy()
    expect(container.querySelectorAll('input[type="file"]')).toHaveLength(0)
  })

  it('a sheet with more pages than scans left shows the server\'s words and keeps the photos', async () => {
    const words = 'You have 1 scan left today, and this sheet has 2 pages. The limit resets at midnight.'
    api.createScanJob.mockRejectedValueOnce(new ApiError(words, 429))
    const { container } = open()
    await addPage(container, 'front.jpg')
    await addPage(container, 'back.jpg')
    fireEvent.click(screen.getByRole('button', { name: 'Scan this sheet' }))
    expect(await screen.findByText(words)).toBeTruthy()
    expect(screen.getAllByRole('img', { name: /^Page \d of your scoresheet$/ })).toHaveLength(2)
  })

  it('a lost connection says so and keeps the photos for Try again', async () => {
    api.createScanJob.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    const { container } = open()
    await addPage(container, 'front.jpg')
    fireEvent.click(screen.getByRole('button', { name: 'Scan this sheet' }))
    expect(await screen.findByText("Couldn't reach the scanner. Check your connection and try again.")).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
  })
})

describe('opened from a tournament game', () => {
  it('files the sheet under it, and Not this game? drops it', async () => {
    const { container } = open('/scanner?game=tg-7')
    expect(screen.getByText('This sheet is filed under the tournament game you opened the scanner from.')).toBeTruthy()
    await addPage(container, 'front.jpg')
    fireEvent.click(screen.getByRole('button', { name: 'Scan this sheet' }))
    await screen.findByRole('button', { name: 'Scan the next sheet' })
    expect(api.createScanJob.mock.calls[0][1]).toEqual({ gameId: 'tg-7' })

    cleanup()
    api.createScanJob.mockClear()
    const again = open('/scanner?game=tg-7')
    fireEvent.click(screen.getByRole('button', { name: 'Not this game?' }))
    expect(screen.getByTestId('address').textContent).toBe('/scanner')
    expect(screen.queryByText(/filed under the tournament game/)).toBeNull()
    await addPage(again.container, 'front.jpg')
    fireEvent.click(screen.getByRole('button', { name: 'Scan this sheet' }))
    await screen.findByRole('button', { name: 'Scan the next sheet' })
    expect(api.createScanJob.mock.calls[0][1]).toEqual({})
  })

  it('a game that is not theirs shows the server\'s words, not the members-only card', async () => {
    api.createScanJob.mockRejectedValueOnce(new ApiError('You can only pick a game you, or a child you look after, played.', 403))
    const { container } = open('/scanner?game=tg-9')
    await addPage(container, 'front.jpg')
    fireEvent.click(screen.getByRole('button', { name: 'Scan this sheet' }))
    expect(await screen.findByText('You can only pick a game you, or a child you look after, played.')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'The scanner is for LCA members' })).toBeNull()
  })
})
