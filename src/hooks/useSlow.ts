// src/hooks/useSlow.ts
//
// True once a wait has gone on longer than usual. `restart` starts the count again, for a Try again.
import { useCallback, useEffect, useState } from 'react'

export const SLOW_WAIT_MS = 8000
export const SLOW_WORDS = 'This is taking longer than usual.'

export function useSlow(waiting: boolean): [boolean, () => void] {
  const [asked, setAsked] = useState(0)
  const [passed, setPassed] = useState<number | null>(null)
  useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(() => setPassed(asked), SLOW_WAIT_MS)
    return () => {
      clearTimeout(timer)
      setPassed(null)
    }
  }, [waiting, asked])
  return [waiting && passed === asked, useCallback(() => setAsked((n) => n + 1), [])]
}
