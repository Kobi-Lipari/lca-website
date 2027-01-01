// src/components/dashboard/DashboardTabList.tsx
//
// The row of tabs at the top of My LCA while dashboardTabs is on: a tab list
// as the ARIA practices describe it. One tab is in the page's Tab order at a
// time (the current one); the Left and Right arrow keys move to the tab
// before or after it and open it, wrapping at either end, and Home and End
// open the first and the last. Each tab is at least 44 pixels each way and
// shows its focus ring.
//
// A tab that holds something waiting shows a small count, or a dot when there
// is no number to give, drawn for the eye alone; the words for it are part of
// the tab's own name ("Support, 1 support ticket answered"), so a screen
// reader hears what waits.
//
// On a phone the row scrolls sideways inside itself, never the page; the
// current tab is underlined and scrolled into view when it changes. While
// more tabs lie past an edge, that edge fades into the page's ground, so a
// tab cut short at the edge reads as more to scroll to, never as a whole
// label ("Security & s"); at the end of the row the fade goes and the last
// tab shows whole (decision 119).
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { cn } from '@/lib/utils'
import { panelIdFor, tabForKey, tabIdFor, type DashboardTab, type TabId } from './dashboardTabs'

export interface DashboardTabListProps {
  /** The tabs this person has, in order. */
  readonly tabs: ReadonlyArray<DashboardTab>
  /** The open tab. */
  readonly current: TabId
  /** Opens a tab; `how` says whether a key press or a click asked for it. */
  readonly onSelect: (id: TabId, how: 'key' | 'click') => void
}

export function DashboardTabList({ tabs, current, onSelect }: DashboardTabListProps) {
  const buttons = useRef(new Map<TabId, HTMLButtonElement>())
  // Focus follows a key press only: a click already focuses the tab, and the
  // first draw never moves focus by itself.
  const focusNext = useRef<TabId | null>(null)

  // Which edges have more tabs past them, for the fades.
  const scroller = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState({ before: false, after: false })
  const measure = useCallback(() => {
    const el = scroller.current
    if (!el) return
    const before = el.scrollLeft > 1
    const after = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
    setMore((prev) => (prev.before === before && prev.after === after ? prev : { before, after }))
  }, [])
  useEffect(() => {
    measure()
    const el = scroller.current
    // jsdom has no ResizeObserver; a browser does.
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [measure, tabs.length])

  useEffect(() => {
    const button = buttons.current.get(current)
    if (!button) return
    if (focusNext.current === current) button.focus()
    focusNext.current = null
    // jsdom has no scrollIntoView; a browser does.
    if (typeof button.scrollIntoView === 'function') button.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [current])

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = tabForKey(event.key, index, tabs.length)
    if (next === null) return
    event.preventDefault()
    const id = tabs[next].id
    focusNext.current = id
    if (id === current) buttons.current.get(id)?.focus()
    else onSelect(id, 'key')
  }

  const fade = 'pointer-events-none absolute inset-y-0 z-10 w-10 from-background to-transparent transition-opacity'
  return (
    <div className="relative -mx-4 sm:-mx-6" data-slot="dashboard-tabs">
      <div ref={scroller} onScroll={measure} className="overflow-x-auto px-4 sm:px-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <div role="tablist" aria-label="My LCA" className="flex min-w-max gap-1 border-b">
        {tabs.map((tab, index) => {
          const selected = tab.id === current
          return (
            <button
              key={tab.id}
              ref={(el) => {
                if (el) buttons.current.set(tab.id, el)
                else buttons.current.delete(tab.id)
              }}
              type="button"
              role="tab"
              id={tabIdFor(tab.id)}
              aria-selected={selected}
              aria-controls={panelIdFor(tab.id)}
              tabIndex={selected ? 0 : -1}
              data-tab={tab.id}
              onClick={() => onSelect(tab.id, 'click')}
              onKeyDown={(event) => onKeyDown(event, index)}
              className={cn(
                '-mb-px inline-flex min-h-11 min-w-11 items-center gap-2 whitespace-nowrap rounded-t-md border-b-4 px-4 text-sm font-semibold',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                selected ? 'border-lca-gold text-ink' : 'border-transparent text-muted-foreground hover:text-ink',
              )}
            >
              {tab.label}
              {tab.waiting && (
                <>
                  {tab.waiting.count !== null ? (
                    <span aria-hidden="true" data-slot="tab-count" className="rounded-full bg-brand-navy px-2 py-0.5 text-xs font-bold text-white">
                      {tab.waiting.count > 99 ? '99+' : tab.waiting.count}
                    </span>
                  ) : (
                    <span aria-hidden="true" data-slot="tab-dot" className="size-2.5 rounded-full bg-brand-navy" />
                  )}
                  <span className="sr-only">, {tab.waiting.words}</span>
                </>
              )}
            </button>
          )
        })}
      </div>
      </div>
      <span aria-hidden="true" data-slot="tabs-fade-before" className={cn(fade, 'left-0 bg-gradient-to-r', more.before ? 'opacity-100' : 'opacity-0')} />
      <span aria-hidden="true" data-slot="tabs-fade-after" className={cn(fade, 'right-0 bg-gradient-to-l', more.after ? 'opacity-100' : 'opacity-0')} />
    </div>
  )
}
