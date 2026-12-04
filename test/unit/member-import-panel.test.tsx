// @vitest-environment jsdom
//
// Admin's "Add past members" panel (src/areas/admin/components/PastMembersImport.tsx):
// its labels and Help, how a paste and a file fill the box, the requests it
// sends (25 at a time, in order, one after another, under one run id), the
// progress line, the end of a run in words, a request that fails, Stop, and
// that only counts ever reach the screen. The server call is stood in for;
// every address here is made up.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import type { PastMemberCounts } from '@domain/members/pastMember'

const api = vi.hoisted(() => ({ importPastMembers: vi.fn() }))
vi.mock('@/lib/api', () => ({ importPastMembers: api.importPastMembers }))
const { ApiError } = await import('@/lib/http')

const { PastMembersImport } = await import('@/areas/admin/components/PastMembersImport')

const NONE: PastMemberCounts = { added: 0, already: 0, signInOnly: 0, doNotSend: 0, notAddress: 0, failed: 0 }
const answer = (over: Partial<PastMemberCounts> = {}): PastMemberCounts => ({ ...NONE, ...over })

/** n made-up addresses, player-1@example.org and on. */
const addresses = (n: number, from = 1) => Array.from({ length: n }, (_, i) => `player-${from + i}@example.org`)

/** A request that stays open until the case answers it. */
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const box = () => screen.getByLabelText('Addresses, one on each line or separated by commas') as HTMLTextAreaElement
const addButton = () => screen.getByRole('button', { name: 'Add as accounts' }) as HTMLButtonElement
const status = () => screen.getByRole('status')

function paste(text: string) {
  fireEvent.change(box(), { target: { value: text } })
}

/**
 * Holds the frames the panel asks for, so a case runs them when it chooses. The panel moves the focus in a frame, and a
 * focus change is no change to the page, so waitFor only saw it on its own clock, and a slow machine ran out of time.
 */
function holdFrames() {
  const frames: FrameRequestCallback[] = []
  const spy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((frame) => frames.push(frame))
  onTestFinished(() => spy.mockRestore())
  return {
    /** How many frames are waiting. */
    waiting: () => frames.length,
    /** Runs every frame asked for so far, as the browser would on its next paint. */
    run: () => act(() => { for (const frame of frames.splice(0)) frame(0) }),
  }
}

function draw(props: { onClose?: () => void; onAdded?: () => void } = {}) {
  return render(<PastMembersImport onClose={props.onClose ?? (() => {})} onAdded={props.onAdded} />)
}

beforeEach(() => {
  api.importPastMembers.mockReset()
})
afterEach(() => {
  cleanup()
})

describe('the panel\'s labels', () => {
  it('names the box and the file input in plain words', () => {
    draw()
    expect(screen.getByLabelText('Addresses, one on each line or separated by commas').tagName).toBe('TEXTAREA')
    const file = screen.getByLabelText('Or choose a file (.csv or .txt)') as HTMLInputElement
    expect(file.type).toBe('file')
    expect(file.accept).toContain('.csv')
    expect(file.accept).toContain('.txt')
  })

  it('has its own heading, which takes the focus as the panel opens', () => {
    draw()
    const heading = screen.getByRole('heading', { name: 'Add past members' })
    expect(document.activeElement).toBe(heading)
  })

  it('closes through its Close button', () => {
    const onClose = vi.fn()
    draw({ onClose })
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('says nothing in the progress line before a run', () => {
    draw()
    expect(status().textContent).toBe('')
  })
})

describe('Help', () => {
  it('is closed at first and opens and closes with its button, saying so in aria-expanded', () => {
    draw()
    const help = screen.getByRole('button', { name: 'Help' })
    expect(help.getAttribute('aria-expanded')).toBe('false')
    expect(document.getElementById(help.getAttribute('aria-controls') ?? '')).toBeNull()

    fireEvent.click(help)
    expect(help.getAttribute('aria-expanded')).toBe('true')
    const text = document.getElementById(help.getAttribute('aria-controls') ?? '')
    expect(text).not.toBeNull()
    expect(text?.textContent).toContain('Forgot password')

    fireEvent.click(help)
    expect(help.getAttribute('aria-expanded')).toBe('false')
    expect(document.getElementById(help.getAttribute('aria-controls') ?? '')).toBeNull()
  })

  it('names Forgot password and "Also send to past members"', () => {
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'Help' }))
    const text = document.getElementById(screen.getByRole('button', { name: 'Help' }).getAttribute('aria-controls') ?? '')?.textContent ?? ''
    expect(text).toContain('Forgot password')
    expect(text).toContain('“Also send to past members”')
  })

  it('says the list is not kept, the limit with a comma, and that a stopped run can be added again', () => {
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'Help' }))
    const text = document.getElementById(screen.getByRole('button', { name: 'Help' }).getAttribute('aria-controls') ?? '')?.textContent ?? ''
    expect(text).toContain('The list is not stored.')
    expect(text).toContain('At most 2,000 addresses at a time.')
    expect(text).toContain('what is done is skipped')
  })

  it('writes US Chess, never USCF, and no decimal halves', () => {
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'Help' }))
    expect(document.body.textContent).not.toContain('USCF')
    expect(document.body.textContent).not.toContain('.5')
  })
})

describe('the box', () => {
  it('has Add as accounts disabled while it is empty or only separators', () => {
    draw()
    expect(addButton().disabled).toBe(true)
    paste(' ,;\n ')
    expect(addButton().disabled).toBe(true)
    paste('player-1@example.org')
    expect(addButton().disabled).toBe(false)
  })

  it('splits what is pasted on whitespace, commas and semicolons before sending', async () => {
    api.importPastMembers.mockResolvedValue(answer({ added: 5 }))
    draw()
    paste('player-1@example.org, player-2@example.org;player-3@example.org\nplayer-4@example.org  player-5@example.org,\n')
    fireEvent.click(addButton())
    await waitFor(() => expect(api.importPastMembers).toHaveBeenCalledTimes(1))
    expect(api.importPastMembers.mock.calls[0][0].addresses).toEqual(addresses(5))
  })

  it('adds the text of a file read in the browser to what is in the box', async () => {
    draw()
    paste('player-1@example.org')
    const file = new File(['player-2@example.org\nplayer-3@example.org\n'], 'list.csv', { type: 'text/csv' })
    fireEvent.change(screen.getByLabelText('Or choose a file (.csv or .txt)'), { target: { files: [file] } })
    await waitFor(() => expect(box().value).toContain('player-2@example.org'))
    expect(box().value).toContain('player-1@example.org')
    expect(box().value.indexOf('player-1@example.org')).toBeLessThan(box().value.indexOf('player-2@example.org'))
    expect(addButton().disabled).toBe(false)
  })

  it('fills an empty box from a file, and sends what the file held', async () => {
    api.importPastMembers.mockResolvedValue(answer({ added: 3 }))
    draw()
    const file = new File(['player-1@example.org,player-2@example.org\r\nplayer-3@example.org'], 'list.txt', { type: 'text/plain' })
    fireEvent.change(screen.getByLabelText('Or choose a file (.csv or .txt)'), { target: { files: [file] } })
    await waitFor(() => expect(addButton().disabled).toBe(false))
    fireEvent.click(addButton())
    await waitFor(() => expect(api.importPastMembers).toHaveBeenCalledTimes(1))
    expect(api.importPastMembers.mock.calls[0][0].addresses).toEqual(addresses(3))
  })

  it('does nothing when the file choice is cancelled', () => {
    draw()
    paste('player-1@example.org')
    fireEvent.change(screen.getByLabelText('Or choose a file (.csv or .txt)'), { target: { files: [] } })
    expect(box().value).toBe('player-1@example.org')
  })
})

describe('a list that is too long', () => {
  it('is refused in words, in an alert, and nothing is sent', () => {
    draw()
    paste(addresses(2001).join('\n'))
    fireEvent.click(addButton())
    expect(screen.getByRole('alert').textContent).toBe('This list has 2,001 entries. Add at most 2,000 at a time.')
    expect(api.importPastMembers).not.toHaveBeenCalled()
    expect(box().value).not.toBe('')
  })

  it('takes exactly 2,000, in 80 requests', async () => {
    api.importPastMembers.mockResolvedValue(answer({ added: 25 }))
    draw()
    paste(addresses(2000).join('\n'))
    fireEvent.click(addButton())
    await waitFor(() => expect(status().textContent).toMatch(/^Done\./))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(api.importPastMembers).toHaveBeenCalledTimes(80)
    expect(status().textContent).toContain('Added 2,000.')
  })
})

describe('a run', () => {
  it('sends 25 at a time, in order, one request after another, under one run id', async () => {
    const first = deferred<PastMemberCounts>()
    const second = deferred<PastMemberCounts>()
    const third = deferred<PastMemberCounts>()
    api.importPastMembers
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
      .mockReturnValueOnce(third.promise)
    draw()
    const all = addresses(60)
    paste(all.join('\n'))
    fireEvent.click(addButton())

    // Only the first request is out until it is answered.
    expect(api.importPastMembers).toHaveBeenCalledTimes(1)
    expect(api.importPastMembers.mock.calls[0][0].addresses).toEqual(all.slice(0, 25))
    await act(async () => {
      await Promise.resolve()
    })
    expect(api.importPastMembers).toHaveBeenCalledTimes(1)

    await act(async () => first.resolve(answer({ added: 25 })))
    await waitFor(() => expect(api.importPastMembers).toHaveBeenCalledTimes(2))
    expect(api.importPastMembers.mock.calls[1][0].addresses).toEqual(all.slice(25, 50))
    expect(api.importPastMembers).toHaveBeenCalledTimes(2)

    await act(async () => second.resolve(answer({ added: 25 })))
    await waitFor(() => expect(api.importPastMembers).toHaveBeenCalledTimes(3))
    expect(api.importPastMembers.mock.calls[2][0].addresses).toEqual(all.slice(50))

    const ids = api.importPastMembers.mock.calls.map((call) => call[0].runId)
    expect(typeof ids[0]).toBe('string')
    expect(ids[0]).not.toBe('')
    expect(new Set(ids).size).toBe(1)

    await act(async () => third.resolve(answer({ added: 10 })))
    await waitFor(() => expect(status().textContent).toMatch(/^Done\./))
  })

  it('uses a new run id for a later run', async () => {
    api.importPastMembers.mockResolvedValue(answer({ added: 1 }))
    draw()
    paste('player-1@example.org')
    fireEvent.click(addButton())
    await waitFor(() => expect(status().textContent).toMatch(/^Done\./))
    paste('player-2@example.org')
    fireEvent.click(addButton())
    await waitFor(() => expect(api.importPastMembers).toHaveBeenCalledTimes(2))
    expect(api.importPastMembers.mock.calls[0][0].runId).not.toBe(api.importPastMembers.mock.calls[1][0].runId)
  })

  it('says "Checked 25 of 60." in the status line after the first request, and 0 of 60 before it', async () => {
    const first = deferred<PastMemberCounts>()
    const second = deferred<PastMemberCounts>()
    api.importPastMembers.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    draw()
    paste(addresses(60).join('\n'))
    fireEvent.click(addButton())
    expect(status().textContent).toBe('Checked 0 of 60.')
    await act(async () => first.resolve(answer({ added: 25 })))
    await waitFor(() => expect(status().textContent).toBe('Checked 25 of 60.'))
    expect(status().getAttribute('role')).toBe('status')
    await act(async () => second.resolve(answer({ added: 25 })))
  })

  it('locks the box, the file input, Add and Close while it runs, and shows Stop', async () => {
    const first = deferred<PastMemberCounts>()
    api.importPastMembers.mockReturnValueOnce(first.promise)
    draw()
    paste('player-1@example.org')
    fireEvent.click(addButton())
    expect(box().disabled).toBe(true)
    expect((screen.getByLabelText('Or choose a file (.csv or .txt)') as HTMLInputElement).disabled).toBe(true)
    expect(addButton().disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Close' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByRole('button', { name: 'Stop' })).toBeTruthy()
    await act(async () => first.resolve(answer({ added: 1 })))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull())
    expect(box().disabled).toBe(false)
  })

  it('ends with the counts in words and clears the box', async () => {
    api.importPastMembers
      .mockResolvedValueOnce(answer({ added: 20, already: 3, notAddress: 2 }))
      .mockResolvedValueOnce(answer({ added: 15, already: 17, notAddress: 3 }))
      .mockResolvedValueOnce(answer())
    draw()
    paste(addresses(60).join('\n'))
    fireEvent.click(addButton())
    await waitFor(() => expect(status().textContent).toMatch(/^Done\./))
    expect(status().textContent).toBe('Done. Added 35. Already had an account 20. Not an address 5.')
    expect(box().value).toBe('')
    expect(addButton().disabled).toBe(true)
    expect(api.importPastMembers).toHaveBeenCalledTimes(3)
  })

  it('adds the counts of every request, and says the optional counts only when there are some', async () => {
    api.importPastMembers
      .mockResolvedValueOnce(answer({ added: 1, signInOnly: 1 }))
      .mockResolvedValueOnce(answer({ added: 1, doNotSend: 2 }))
    draw()
    paste(addresses(30).join('\n'))
    fireEvent.click(addButton())
    await waitFor(() => expect(status().textContent).toMatch(/^Done\./))
    expect(status().textContent).toBe(
      'Done. Added 2. Already had an account 0. Not an address 0. Has a sign-in but no account: 1. On the do-not-send list: 2.',
    )
  })

  it('calls onAdded after a run that added accounts, and not after one that added none', async () => {
    const onAdded = vi.fn()
    api.importPastMembers.mockResolvedValueOnce(answer({ already: 1 }))
    draw({ onAdded })
    paste('player-1@example.org')
    fireEvent.click(addButton())
    await waitFor(() => expect(status().textContent).toMatch(/^Done\./))
    expect(onAdded).not.toHaveBeenCalled()

    api.importPastMembers.mockResolvedValueOnce(answer({ added: 1 }))
    paste('player-2@example.org')
    fireEvent.click(addButton())
    await waitFor(() => expect(onAdded).toHaveBeenCalledTimes(1))
  })

  it('puts the focus on the line that says how the run ended when nothing holds it, the box kept', async () => {
    const frames = holdFrames()
    api.importPastMembers.mockRejectedValueOnce(new Error('Server error'))
    draw()
    paste('player-1@example.org')
    ;(document.activeElement as HTMLElement | null)?.blur()
    fireEvent.click(addButton())
    await waitFor(() => expect(status().textContent).toMatch(/Stopped/))
    expect(frames.waiting()).toBeGreaterThan(0)
    frames.run()
    expect(document.activeElement).toBe(status())
  })

  it('puts the focus on the line that says how the run ended when a good run clears the box', async () => {
    const frames = holdFrames()
    api.importPastMembers.mockResolvedValueOnce(answer({ added: 1 }))
    draw()
    paste('player-1@example.org')
    addButton().focus()
    fireEvent.click(addButton())
    await waitFor(() => expect(status().textContent).toMatch(/^Done\./))
    expect(addButton().disabled).toBe(true)
    expect(frames.waiting()).toBeGreaterThan(0)
    frames.run()
    expect(document.activeElement).toBe(status())
  })
})

describe('a request that fails', () => {
  it('stops with how far it got, says nothing is lost, and keeps the box', async () => {
    api.importPastMembers
      .mockResolvedValueOnce(answer({ added: 25 }))
      .mockRejectedValueOnce(new Error('Server error'))
    draw()
    const all = addresses(60)
    paste(all.join('\n'))
    fireEvent.click(addButton())
    await waitFor(() => expect(status().textContent).toMatch(/Stopped/))
    expect(status().textContent).toBe(
      'The list could not be sent. Stopped after 25 of 60. Added 25. Already had an account 0. Not an address 0. Nothing is lost: adding the same list again skips what is done.',
    )
    expect(api.importPastMembers).toHaveBeenCalledTimes(2)
    expect(box().value).toBe(all.join('\n'))
    expect(box().disabled).toBe(false)
    expect(addButton().disabled).toBe(false)
  })

  it('stops after 0 of N when the first request fails', async () => {
    api.importPastMembers.mockRejectedValueOnce(new Error('Server error'))
    draw()
    paste(addresses(3).join('\n'))
    fireEvent.click(addButton())
    await waitFor(() => expect(status().textContent).toMatch(/Stopped after 0 of 3\./))
    expect(box().value).not.toBe('')
  })

  it('never shows the failure\'s own message, which may name an address', async () => {
    api.importPastMembers.mockRejectedValueOnce(new Error('duplicate key for player-1@example.org'))
    draw()
    paste('player-1@example.org')
    fireEvent.click(addButton())
    await waitFor(() => expect(status().textContent).toMatch(/Stopped/))
    expect(status().textContent).not.toContain('duplicate')
    expect(status().textContent).not.toContain('@')
  })

  it('gives the server\'s own refusal in its words, before the stopped line', async () => {
    api.importPastMembers.mockRejectedValueOnce(new ApiError('Two-factor authentication is required for admin access.', 403))
    draw()
    paste(addresses(3).join('\n'))
    fireEvent.click(addButton())
    await waitFor(() => expect(status().textContent).toMatch(/Stopped/))
    expect(status().textContent).toBe(
      'Two-factor authentication is required for admin access. Stopped after 0 of 3. Added 0. Already had an account 0. Not an address 0. Nothing is lost: adding the same list again skips what is done.',
    )
  })

  it('stops, and says Could not be added, when an answer carries failed addresses', async () => {
    api.importPastMembers
      .mockResolvedValueOnce(answer({ added: 24, failed: 1 }))
      .mockResolvedValueOnce(answer({ added: 25 }))
    draw()
    const all = addresses(60)
    paste(all.join('\n'))
    fireEvent.click(addButton())
    await waitFor(() => expect(status().textContent).toMatch(/^Stopped/))
    expect(status().textContent).toContain('Could not be added: 1.')
    expect(status().textContent).toContain('Added 24.')
    expect(status().textContent).toContain('Nothing is lost: adding the same list again skips what is done.')
    expect(api.importPastMembers).toHaveBeenCalledTimes(1)
    expect(box().value).toBe(all.join('\n'))
  })
})

describe('Stop', () => {
  it('stops before the next request, with what has been done so far', async () => {
    const first = deferred<PastMemberCounts>()
    api.importPastMembers.mockReturnValueOnce(first.promise)
    draw()
    const all = addresses(60)
    paste(all.join('\n'))
    fireEvent.click(addButton())
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    // The request already out is let finish; the next one is never sent.
    await act(async () => first.resolve(answer({ added: 25 })))
    await waitFor(() => expect(status().textContent).toMatch(/^Stopped/))
    expect(status().textContent).toBe(
      'Stopped after 25 of 60. Added 25. Already had an account 0. Not an address 0. Nothing is lost: adding the same list again skips what is done.',
    )
    expect(api.importPastMembers).toHaveBeenCalledTimes(1)
    expect(box().value).toBe(all.join('\n'))
    expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull()
  })

  it('is forgotten for the next run', async () => {
    const first = deferred<PastMemberCounts>()
    api.importPastMembers.mockReturnValueOnce(first.promise)
    draw()
    paste(addresses(60).join('\n'))
    fireEvent.click(addButton())
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    await act(async () => first.resolve(answer({ added: 25 })))
    await waitFor(() => expect(status().textContent).toMatch(/^Stopped/))

    api.importPastMembers.mockResolvedValue(answer({ added: 25 }))
    fireEvent.click(addButton())
    await waitFor(() => expect(status().textContent).toMatch(/^Done\./))
    expect(api.importPastMembers).toHaveBeenCalledTimes(1 + 3)
  })
})

describe('counts only', () => {
  it('shows no address in the status after a run, a stop or a failure', async () => {
    api.importPastMembers.mockResolvedValueOnce(answer({ added: 1 }))
    draw()
    paste('player-1@example.org')
    fireEvent.click(addButton())
    await waitFor(() => expect(status().textContent).toMatch(/^Done\./))
    expect(status().textContent).not.toContain('@')
    expect(document.body.textContent).not.toContain('player-1@example.org')

    api.importPastMembers.mockRejectedValueOnce(new Error('nope'))
    paste('player-2@example.org')
    fireEvent.click(addButton())
    await waitFor(() => expect(status().textContent).toMatch(/Stopped/))
    expect(status().textContent).not.toContain('@')
  })

  it('shows no address while the run is going', async () => {
    const first = deferred<PastMemberCounts>()
    api.importPastMembers.mockReturnValueOnce(first.promise)
    draw()
    paste('player-1@example.org')
    fireEvent.click(addButton())
    expect(status().textContent).not.toContain('@')
    await act(async () => first.resolve(answer({ added: 1 })))
  })
})

describe('how far a stopped run got', () => {
  it('counts only the requests answered in full: the 6th failing on its 3rd address reads "Stopped after 125 of 760"', async () => {
    for (let i = 0; i < 5; i += 1) api.importPastMembers.mockResolvedValueOnce(answer({ added: 25 }))
    // The server stops the 6th at its 3rd address: two added, one could not be.
    api.importPastMembers.mockResolvedValueOnce(answer({ added: 2, failed: 1 }))
    draw()
    paste(addresses(760).join('\n'))
    fireEvent.click(addButton())
    await waitFor(() => expect(status().textContent).toMatch(/^Stopped/))
    expect(status().textContent).toBe(
      'Stopped after 125 of 760. Added 127. Already had an account 0. Not an address 0. Could not be added: 1. Nothing is lost: adding the same list again skips what is done.',
    )
    expect(api.importPastMembers).toHaveBeenCalledTimes(6)
  })
})

describe('the focus and Stop while a request is out', () => {
  it('moves the focus to Stop as a run starts', async () => {
    const first = deferred<PastMemberCounts>()
    api.importPastMembers.mockReturnValueOnce(first.promise)
    draw()
    paste(addresses(30).join('\n'))
    fireEvent.click(addButton())
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Stop' })))
    await act(async () => first.resolve(answer({ added: 25 })))
  })

  it('turns Stop off and says "Stopping after this request." until the request in flight is answered', async () => {
    const frames = holdFrames()
    const first = deferred<PastMemberCounts>()
    api.importPastMembers.mockReturnValueOnce(first.promise)
    draw()
    paste(addresses(60).join('\n'))
    fireEvent.click(addButton())
    const stopButton = screen.getByRole('button', { name: 'Stop' }) as HTMLButtonElement
    fireEvent.click(stopButton)
    expect(stopButton.disabled).toBe(true)
    expect(status().textContent).toBe('Stopping after this request.')
    // The focus leaves the turned-off button for the line that says so.
    frames.run()
    expect(document.activeElement).toBe(status())
    await act(async () => first.resolve(answer({ added: 25 })))
    await waitFor(() => expect(status().textContent).toMatch(/^Stopped after 25 of 60\./))
    expect(api.importPastMembers).toHaveBeenCalledTimes(1)
  })
})

describe('Help on whom to leave off and what a file should hold', () => {
  it('says to take off anyone who asked to be removed, and to use a file of addresses only', () => {
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'Help' }))
    const text = document.getElementById(screen.getByRole('button', { name: 'Help' }).getAttribute('aria-controls') ?? '')?.textContent ?? ''
    expect(text).toContain('Take anyone who asked to be removed off the list first. A deleted account is made again if its address is added.')
    expect(text).toContain('Use a file with only the addresses. Every other word counts as not an address and toward the 2,000.')
    expect(text).not.toMatch(/\bwe\b/i)
    expect(text).not.toMatch(new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`))
  })
})
