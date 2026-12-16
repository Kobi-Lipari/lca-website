// @vitest-environment jsdom
//
// Share & export (WS15 part 5): two choices of who can see a game and no
// Public one; the share link only with Anyone with the link, with Copy
// link and "Link copied"; Open in lichess, Download PGN, Copy PGN, Email,
// the phone's share sheet with the PGN file where the device has one, and
// Copy & open chess.com; everything closed while a move is left to check;
// and the PGN with the tags the spec lists. Also the PGN helpers.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ShareExport } from '@/areas/scanner/components/ShareExport'
import { buildGamePgn, emailLink, lichessUrl, pgnFileName, pgnTags, playPgn } from '@/areas/scanner/gamePgn'
import { replayPgn } from '@domain/scanner/pgn'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const SANS = ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#']
const DETAILS = {
  whiteName: 'Avery Fontenot',
  blackName: 'Jordan Broussard',
  whiteRating: 1450,
  blackRating: 1380,
  eventName: 'Fixture Fall Open',
  round: 4,
  board: 6,
  playedOn: '2026-10-24',
  result: '1-0',
}

function share(props: Partial<Parameters<typeof ShareExport>[0]> = {}) {
  const onSetShared = vi.fn()
  render(
    <ShareExport
      sans={SANS}
      details={DETAILS}
      finalFen="r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4"
      flagsOpen={0}
      shared={false}
      shareSlug={null}
      onSetShared={onSetShared}
      origin="https://louisianachess.org"
      canWebShare={false}
      {...props}
    />,
  )
  return { onSetShared }
}

describe('the PGN', () => {
  it('carries Event, Site, Date, Round, Board, White, Black, WhiteElo, BlackElo and Result, and replays as legal moves', () => {
    const pgn = buildGamePgn(SANS, DETAILS)
    for (const tag of ['Event "Fixture Fall Open"', 'Site "Louisiana USA"', 'Date "2026.10.24"', 'Round "4"', 'Board "6"', 'White "Avery Fontenot"', 'Black "Jordan Broussard"', 'WhiteElo "1450"', 'BlackElo "1380"', 'Result "1-0"']) {
      expect(pgn).toContain(`[${tag}]`)
    }
    expect(pgn.trim().endsWith('1-0')).toBe(true)
    expect(replayPgn(pgn)).toMatchObject({ ok: true, moveCount: 4 })
  })

  it('writes ? for what the sheet left out, and leaves the ratings out', () => {
    expect(pgnTags({})).toMatchObject({ Event: '?', Date: '????.??.??', Round: '?', White: '?', Black: '?', WhiteElo: undefined, BlackElo: undefined })
    expect(buildGamePgn(['e4'], {})).toContain('[Result "*"]')
    expect(buildGamePgn(['e4'], { result: '½-½' })).toContain('[Result "1/2-1/2"]')
  })

  it('plays back into its positions, and names its file after the players and the day', () => {
    const played = playPgn(buildGamePgn(SANS, DETAILS))!
    expect(played.sans).toEqual(SANS)
    expect(played.fens).toHaveLength(SANS.length + 1)
    expect(played.result).toBe('1-0')
    expect(playPgn('1. e4 e5 2. Ke3 Ke6 3. Qh8')).toBeNull()
    expect(pgnFileName(DETAILS)).toBe('Fontenot-vs-Broussard-2026-10-24.pgn')
    expect(pgnFileName({})).toBe('scanned-game.pgn')
    expect(lichessUrl(['O-O', 'e8=Q+'])).toBe('https://lichess.org/analysis/pgn/O-O_e8%3DQ%2B')
  })

  it('puts the PGN in the email only while the link stays short enough', () => {
    expect(decodeURIComponent(emailLink(buildGamePgn(SANS, DETAILS), SANS, DETAILS))).toContain('PGN:')
    const long = Array.from({ length: 600 }, () => 'Nf3').join(' ')
    expect(decodeURIComponent(emailLink(long, SANS, DETAILS))).toContain('too long for an email link')
  })
})

describe('Share & export', () => {
  it('offers two choices of who can see it, Only me chosen, and no Public', () => {
    share()
    const radios = screen.getAllByRole('radio')
    expect(radios.map((r) => r.closest('label')!.querySelector('.font-semibold')!.textContent)).toEqual(['Only me', 'Anyone with the link'])
    expect((radios[0] as HTMLInputElement).checked).toBe(true)
    expect(screen.queryByText(/Public/)).toBeNull()
    expect(screen.queryByLabelText("The game's link")).toBeNull()
  })

  it('hands each choice to the page', () => {
    const { onSetShared } = share()
    fireEvent.click(screen.getByRole('radio', { name: /Anyone with the link/ }))
    expect(onSetShared).toHaveBeenLastCalledWith(true)
    cleanup()
    const second = share({ shared: true, shareSlug: 'AbCdEfGhIjKlMnOp' })
    fireEvent.click(screen.getByRole('radio', { name: /Only me/ }))
    expect(second.onSetShared).toHaveBeenLastCalledWith(false)
  })

  it('shows the link only while it is on, and says Link copied', async () => {
    const write = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: write }, configurable: true })
    share({ shared: true, shareSlug: 'AbCdEfGhIjKlMnOp' })
    expect((screen.getByLabelText("The game's link") as HTMLInputElement).value).toBe('https://louisianachess.org/g/AbCdEfGhIjKlMnOp')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy link' }))
    })
    expect(write).toHaveBeenCalledWith('https://louisianachess.org/g/AbCdEfGhIjKlMnOp')
    expect(screen.getByRole('status').textContent).toContain('Link copied')
  })

  it('copies the PGN, and says so', async () => {
    const write = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: write }, configurable: true })
    share()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy PGN' }))
    })
    expect(write.mock.calls[0]![0]).toContain('[White "Avery Fontenot"]')
    expect(screen.getByRole('status').textContent).toContain('PGN copied')
  })

  it('downloads the PGN as a file named after the players', () => {
    const made = vi.fn(() => 'blob:fixture')
    Object.assign(URL, { createObjectURL: made, revokeObjectURL: vi.fn() })
    const clicked: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(this.download)
    })
    share()
    fireEvent.click(screen.getByRole('button', { name: 'Download PGN' }))
    expect(made).toHaveBeenCalled()
    expect(clicked).toEqual(['Fontenot-vs-Broussard-2026-10-24.pgn'])
  })

  it('offers the share sheet with the PGN file only where the device has one', async () => {
    share()
    expect(screen.queryByRole('button', { name: 'Share' })).toBeNull()
    cleanup()
    const sent = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { share: sent, canShare: () => true })
    share({ canWebShare: true })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Share' }))
    })
    const data = sent.mock.calls[0]![0] as { files: File[]; title: string }
    expect(data.title).toBe('Avery Fontenot vs Jordan Broussard')
    expect(data.files[0]!.name).toBe('Fontenot-vs-Broussard-2026-10-24.pgn')
  })

  it('closes everything while a move is left to check', () => {
    share({ flagsOpen: 2 })
    expect(screen.getByText('Resolve 2 flagged moves first')).toBeTruthy()
    for (const radio of screen.getAllByRole('radio')) expect(radio.matches(':disabled')).toBe(true)
    expect((screen.getByRole('button', { name: 'Download PGN' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByRole('link', { name: /Open in lichess/ }).hasAttribute('href')).toBe(false)
  })

  it("gives a junior's game no Anyone with the link until a guardian allows it", () => {
    share({ sharingBlocked: "Sharing a junior's game needs a guardian's OK" })
    expect((screen.getByRole('radio', { name: /Anyone with the link/ }) as HTMLInputElement).disabled).toBe(true)
    expect(screen.getByText("Sharing a junior's game needs a guardian's OK")).toBeTruthy()
  })
})
