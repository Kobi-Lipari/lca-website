// test/unit/helpers/holdFrames.ts
//
// Holds the animation frames a page asks for, so a case runs them when it chooses. A page that moves the focus in a
// frame (the member import panel, Tiptap's editor) or starts an animation in one (the newsletter's first step) makes no
// change to the page that waitFor would notice, so waitFor saw what followed only on its own clock, and a slow machine
// ran out of time. With the frames held, a case runs them and checks at once, on any machine.
import { act } from '@testing-library/react'
import { onTestFinished, vi } from 'vitest'

/** At most this many rounds of frames asking for frames, before run() says something keeps asking. */
const ROUNDS = 10

export function holdFrames() {
  const frames = new Map<number, FrameRequestCallback>()
  let last = 0
  const ask = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((frame) => {
    frames.set(++last, frame)
    return last
  })
  // A frame the page takes back is never run, as in a browser.
  const takeBack = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => { frames.delete(id) })
  onTestFinished(() => {
    ask.mockRestore()
    takeBack.mockRestore()
  })
  return {
    /** How many frames are waiting. */
    waiting: () => frames.size,
    /** Runs every frame asked for, and those they ask for in turn, letting the page's promises settle between. */
    run: async () => {
      await act(async () => {
        for (let round = 0; round < ROUNDS && frames.size > 0; round++) {
          for (const id of [...frames.keys()]) {
            const frame = frames.get(id)
            frames.delete(id)
            frame?.(performance.now())
          }
          await Promise.resolve()
        }
      })
      if (frames.size > 0) throw new Error(`Frames were still asked for after ${ROUNDS} rounds.`)
    },
  }
}
