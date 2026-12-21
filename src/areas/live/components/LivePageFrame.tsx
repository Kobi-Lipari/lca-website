// src/areas/live/components/LivePageFrame.tsx
//
// The frame every live page sits in: the live look (Night, on by default and
// remembered on this device) or the base look, with the live type held back
// until its stylesheet has arrived. Paper always takes the base light look
// (the live colours apply on screens only).
//
// With the scoreboard switch on, the pages a player reads take the site's own
// light and dark looks, so there is no Night button there; the hall screen
// (forceLive) keeps its big dark style.
import { Suspense, useState, type ReactNode } from 'react'
import { ScopeStylesheetReady, ThemeScope } from '@/components/ThemeScope'
import { FEATURES } from '@/lib/features'
import { readNight, writeNight } from '../prefs'
import { cn } from '@/lib/utils'

export function LivePageFrame({ children, forceLive = false, className }: { children: (night: { on: boolean; toggle: () => void }) => ReactNode; forceLive?: boolean; className?: string }) {
  const [night, setNight] = useState(() => readNight())
  const on = forceLive || (night && !FEATURES.scoreboard)
  const toggle = () => { setNight((n) => { writeNight(!n); return !n }) }
  return (
    <ThemeScope scope={on ? 'live' : 'base'} layout="box" className={cn('min-h-svh bg-background text-foreground', className)} data-testid="live-frame">
      <Suspense fallback={null}>
        {on && <ScopeStylesheetReady scope="live" />}
        {children({ on, toggle })}
      </Suspense>
    </ThemeScope>
  )
}

export function NightToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  if (FEATURES.scoreboard) return null
  return (
    <button type="button" aria-pressed={on} onClick={onToggle} className="inline-flex min-h-11 items-center rounded-md border border-border bg-card px-3 text-sm font-medium text-foreground print:hidden">
      Night
    </button>
  )
}
