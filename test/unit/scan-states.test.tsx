// @vitest-environment jsdom
//
// The new scanner's states, each in words (WS15 parts 1 and 2; the page is
// src/areas/scanner/components/NewScanner.tsx, drawn at /scanner with
// scanner2 on). The capture's: Loading, Empty, Page limit, Blurry or dark,
// Camera refused or absent, Not a photo, Daily limit reached, Offline and
// Not a member, with the signed-out explainer before them all; neither the
// signed-out nor the not-a-member state shows a camera or an upload. Then
// the reading job's: reading, ready to check, unreadable with the sheet's
// notes, stopped, and the connection lost, the session expired or the job
// not found while asking. The review's states are review-panes.test.tsx's.
// The scanner's calls are mocked; nothing is sent anywhere.
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/http'
import { AUTH, cameraIs, chooseFile, deviceIs, onlineIs, photoFile, showIn } from './helpers/scanCapture'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/resizeImage', () => ({ downscaleImage: async (file: Blob) => file }))
const api = vi.hoisted(() => ({ createScanJob: vi.fn(), getScanJob: vi.fn(), getMyGames: vi.fn() }))
vi.mock('@/areas/scanner/api', () => api)
const photo = vi.hoisted(() => ({ verdict: 'ok' as 'ok' | 'blurry' | 'dark' }))
vi.mock('@/areas/scanner/capture', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/areas/scanner/capture')>()),
  checkPhoto: async () => photo.verdict,
  straighten: async (file: Blob) => file,
}))

const { NewScanner } = await import('@/areas/scanner/components/NewScanner')
const { JobCard } = await import('@/areas/scanner/components/JobCard')
const { PHOTO_LINE } = await import('@/areas/scanner/captureWords')

const realCreate = URL.createObjectURL
const realRevoke = URL.revokeObjectURL
beforeEach(() => {
  let n = 0
  URL.createObjectURL = vi.fn(() => `blob:fixture/${++n}`)
  URL.revokeObjectURL = vi.fn()
  api.getMyGames.mockResolvedValue({ scansPerDay: 20, scansLeftToday: 17, profiles: [], tournaments: [], otherGames: [] })
  photo.verdict = 'ok'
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

const fileInputs = (container: HTMLElement) => container.querySelectorAll('input[type="file"]')
const noCapture = (container: HTMLElement) => {
  expect(fileInputs(container)).toHaveLength(0)
  for (const name of ['Take a photo', 'Choose a photo']) expect(screen.queryByRole('button', { name: new RegExp(name) })).toBeNull()
}

/** Chooses a photo, passes the corner check as it stands, and waits for the page strip. */
async function addPage(container: HTMLElement, name: string) {
  chooseFile(container, photoFile(name))
  fireEvent.click(await screen.findByRole('button', { name: 'Use this photo' }))
  await screen.findByRole('button', { name: 'Scan this sheet' })
}

describe('before the capture: who may scan', () => {
  it('Loading: says so, and shows no camera or upload', () => {
    const { container } = showIn(AUTH.loading, <NewScanner />)
    expect(screen.getByRole('status').textContent).toContain('Loading…')
    noCapture(container)
    cleanup()
    const waiting = showIn(AUTH.memberLoading, <NewScanner />)
    expect(waiting.getByRole('status').textContent).toContain('Loading…')
    noCapture(waiting.container)
  })

  it('signed out: today\'s explainer, Log in to scan and Create an account, the rules in words, and no camera or upload', () => {
    const { container } = showIn(AUTH.signedOut, <NewScanner />)
    expect(screen.getByRole('heading', { name: 'Log in to scan a scoresheet' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Log in to scan' }).getAttribute('href')).toBe('/login')
    expect(screen.getByRole('link', { name: 'Create an account' }).getAttribute('href')).toBe('/register')
    expect(screen.getByText('Members only · log in with your LCA account')).toBeTruthy()
    expect(screen.getByText('Up to 20 scans a day · each page of a sheet is one scan')).toBeTruthy()
    // The photo line, in the rules and in the How it works rail.
    expect(screen.getAllByText(PHOTO_LINE).length).toBe(2)
    noCapture(container)
    expect(api.getMyGames).not.toHaveBeenCalled()
  })

  it.each([
    ['with no membership', AUTH.noMembership, 'Join LCA'],
    ['once a membership has expired', AUTH.expired, 'Renew'],
    ['once a membership marked active has passed its end', AUTH.endedActive, 'Renew'],
  ])('Not a member, %s: the members-only card with %s, and no camera or upload', (_, auth, action) => {
    const { container } = showIn(auth, <NewScanner />)
    expect(screen.getByRole('heading', { name: 'The scanner is for LCA members' })).toBeTruthy()
    expect(screen.getByRole('link', { name: action }).getAttribute('href')).toBe('/membership')
    // Their own My games stays open to them.
    expect(screen.getByRole('link', { name: 'Open My games' }).getAttribute('href')).toBe('/dashboard/games')
    noCapture(container)
  })
})

describe('the capture\'s states', () => {
  it('Empty: what to photograph, a drop zone with Choose a photo on a laptop, the photo line and the day\'s count', async () => {
    const { container } = showIn(AUTH.active, <NewScanner />)
    expect(screen.getByRole('heading', { name: 'Add a photo of your scoresheet' })).toBeTruthy()
    expect(screen.getByText('Drop a photo of your scoresheet here')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Choose a photo' })).toBeTruthy()
    expect(container.querySelector('input[capture]')).toBeNull()
    expect(screen.getAllByText(PHOTO_LINE).length).toBeGreaterThanOrEqual(2)
    expect(await screen.findByText('17 of 20 scans left today · resets at midnight')).toBeTruthy()
  })

  it('on a phone with a camera: one gold Take a photo, which opens the phone\'s own camera, and Choose a photo', async () => {
    deviceIs('phone')
    cameraIs(true)
    const { container } = showIn(AUTH.active, <NewScanner />)
    const take = screen.getByRole('button', { name: 'Take a photo' })
    expect(take.getAttribute('data-variant')).toBe('gold')
    expect(container.querySelector('input[capture="environment"]')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Choose a photo' })).toBeTruthy()
    expect(screen.queryByText('Camera not available here, choose a photo instead.')).toBeNull()
  })

  it('Camera refused or absent: says so in words, and offers Choose a photo alone', async () => {
    deviceIs('phone')
    cameraIs(false)
    const { container } = showIn(AUTH.active, <NewScanner />)
    expect(await screen.findByText('Camera not available here, choose a photo instead.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Take a photo' })).toBeNull()
    expect(container.querySelector('input[capture]')).toBeNull()
    expect(screen.getByRole('button', { name: 'Choose a photo' })).toBeTruthy()
  })

  it('Not a photo: today\'s words, and the way back to the capture', async () => {
    const { container } = showIn(AUTH.active, <NewScanner />)
    chooseFile(container, photoFile('notes.txt', 'text/plain'))
    expect((await screen.findByRole('alert')).textContent).toBe("That file couldn't be opened as a photo. Try a JPEG or PNG.")
    fireEvent.click(screen.getByRole('button', { name: 'Choose a photo' }))
    expect(screen.getByRole('heading', { name: 'Add a photo of your scoresheet' })).toBeTruthy()
  })

  it.each([
    ['blurry', 'Looks blurry. Retake?'],
    ['dark', 'Looks dark. Retake?'],
  ] as const)('Blurry or dark (%s): "%s" before anything is sent, with Retake and Use it anyway', async (verdict, words) => {
    photo.verdict = verdict
    const { container } = showIn(AUTH.active, <NewScanner />)
    chooseFile(container, photoFile())
    expect(await screen.findByText(words)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Retake' }).getAttribute('data-variant')).toBe('gold')
    fireEvent.click(screen.getByRole('button', { name: 'Use it anyway' }))
    expect(await screen.findByRole('heading', { name: 'Is the whole grid in the frame?' })).toBeTruthy()
    expect(api.createScanJob).not.toHaveBeenCalled()
  })

  it('Page limit: after three pages, "3 of 3 pages. Scan the rest as a second game." and no capture for a fourth', async () => {
    const { container } = showIn(AUTH.active, <NewScanner />)
    await addPage(container, 'front.jpg')
    expect(screen.getByText('Does the game continue on the back or another sheet?')).toBeTruthy()
    await addPage(container, 'back.jpg')
    await addPage(container, 'more.jpg')
    expect(screen.getByText('3 of 3 pages. Scan the rest as a second game.')).toBeTruthy()
    expect(fileInputs(container)).toHaveLength(0)
    expect(screen.getAllByRole('img', { name: /^Page \d of your scoresheet$/ })).toHaveLength(3)
  })

  it('Daily limit reached: the words, Open My games, and no camera or upload', async () => {
    api.getMyGames.mockResolvedValue({ scansPerDay: 20, scansLeftToday: 0, profiles: [], tournaments: [], otherGames: [] })
    const { container } = showIn(AUTH.active, <NewScanner />)
    expect(await screen.findByText("You've used all 20 scans for today. Reviewing and saving games already read still works.")).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Open My games' }).getAttribute('href')).toBe('/dashboard/games')
    noCapture(container)
  })

  it('Offline: the photo stays on the phone, and Scan this sheet waits for the connection', async () => {
    const { container } = showIn(AUTH.active, <NewScanner />)
    act(() => onlineIs(false))
    expect(screen.getByText('Reading needs a connection. The photo stays on this phone until you are back online.')).toBeTruthy()
    await addPage(container, 'front.jpg')
    const scan = screen.getByRole('button', { name: 'Scan this sheet' }) as HTMLButtonElement
    expect(scan.disabled).toBe(true)
    fireEvent.click(scan)
    expect(api.createScanJob).not.toHaveBeenCalled()
    act(() => onlineIs(true))
    expect((screen.getByRole('button', { name: 'Scan this sheet' }) as HTMLButtonElement).disabled).toBe(false)
    expect(screen.queryByText(/Reading needs a connection/)).toBeNull()
  })

  it('Not a member, as the server says it: the members-only card in place of the pages', async () => {
    api.createScanJob.mockRejectedValue(new ApiError('The scanner is for LCA members. Join LCA, or renew your membership, to scan a scoresheet.', 403))
    const { container } = showIn(AUTH.active, <NewScanner />)
    await addPage(container, 'front.jpg')
    fireEvent.click(screen.getByRole('button', { name: 'Scan this sheet' }))
    expect(await screen.findByRole('heading', { name: 'The scanner is for LCA members' })).toBeTruthy()
    noCapture(container)
  })
})

describe('the reading job\'s states', () => {
  const job = { jobId: 'job-1', gameIds: ['game-1'], scansLeftToday: 16, sentAt: Date.UTC(2026, 9, 24, 20, 40) }

  async function after(read: () => Promise<unknown>) {
    vi.useFakeTimers()
    const onScanNext = vi.fn()
    const onRetry = vi.fn()
    showIn(AUTH.active, <JobCard job={job} onScanNext={onScanNext} onRetry={onRetry} read={read as never} />)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })
    return { onScanNext, onRetry }
  }
  /** The quiet card, and its one status line for the screen reader. */
  const card = () => within(document.querySelector<HTMLElement>('[data-slot="job-stages"]')!)
  const stageLine = (words: RegExp) => card().getByText(words, { selector: 'li span' }).closest('li')?.textContent
  const statusLine = () => document.querySelector('[data-slot="job-status"]')!.textContent

  it('reading: the sheet-sent card, the stages in words, and that the person can leave', async () => {
    await after(async () => ({ status: 'reading', stage: 'reading', notes: [], gameIds: ['game-1'] }))
    expect(screen.getByRole('heading', { name: 'Sheet sent · 3:40 PM' })).toBeTruthy()
    expect(screen.getByText("Reading in the background. We'll email you when it is ready to check, and it will be in My games.")).toBeTruthy()
    expect(stageLine(/Reading the handwriting/)).toBe('Reading the handwriting · Now')
    expect(stageLine(/Matching the names/)).toBe('Matching the names to the pairings · Next')
    expect(stageLine(/Checking every move/)).toBe('Checking every move is legal · as you open the draft · Next')
    expect(screen.getByText('This usually takes 10 to 30 seconds.')).toBeTruthy()
    expect(screen.getByText('You can leave this screen. The draft waits in My games.')).toBeTruthy()
    expect(screen.getByText('16 of 20 scans left today · resets at midnight')).toBeTruthy()
  })

  it('matching: the handwriting ticked as done', async () => {
    await after(async () => ({ status: 'reading', stage: 'matching', notes: [], gameIds: ['game-1'] }))
    expect(stageLine(/Reading the handwriting/)).toBe('Reading the handwriting · Done')
    expect(stageLine(/Matching the names/)).toBe('Matching the names to the pairings · Now')
  })

  it('ready: "Ready to check", with the draft one tap away', async () => {
    await after(async () => ({ status: 'read', stage: 'ready', notes: [], gameIds: ['game-1'] }))
    expect(card().getByText('Ready to check', { selector: 'p.font-semibold' })).toBeTruthy()
    expect(statusLine()).toBe('Ready to check')
    expect(screen.getByRole('link', { name: 'Check the moves' }).getAttribute('href')).toBe('/dashboard/games/game-1')
    expect(screen.queryByText('This usually takes 10 to 30 seconds.')).toBeNull()
  })

  it('unreadable: "We couldn\'t read this sheet", with the sheet\'s notes, Nothing counted and Try another photo', async () => {
    const { onScanNext } = await after(async () => ({ status: 'unreadable', stage: 'unreadable', notes: ['The photo is cut off at the bottom.'], gameIds: ['game-1'] }))
    expect(card().getByText("We couldn't read this sheet", { selector: 'p.font-semibold' })).toBeTruthy()
    expect(screen.getByText('The photo is cut off at the bottom.')).toBeTruthy()
    expect(screen.getByText('Nothing counted')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Try another photo' }))
    expect(onScanNext).toHaveBeenCalledTimes(1)
  })

  it('stopped: nothing counted, and Try again sends the same pages', async () => {
    const { onRetry } = await after(async () => ({ status: 'failed', stage: 'failed', notes: [], gameIds: ['game-1'] }))
    expect(card().getByText('The reading stopped. Nothing was counted.', { selector: 'p.font-semibold' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['the connection lost', new TypeError('Failed to fetch'), 'Connection lost. The reading continues and the draft waits in My games.'],
    ['the session expired', new ApiError('Sign in again.', 401), 'Your session has expired. Log in again to see the draft in My games.'],
    ['the job not found', new ApiError('Not found', 404), 'This reading could not be found here. Look for the draft in My games.'],
  ])('%s: says so in words', async (_, error, words) => {
    await after(async () => {
      throw error
    })
    expect(statusLine()).toContain(words)
  })
})
