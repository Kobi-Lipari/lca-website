// src/components/layout/SearchTrigger.tsx
//
// The header's Search control (WS02 step 10, behind siteSearch):
//
// - form "field", in the desktop and tablet headers: a 44-pixel bordered icon
//   link to /search, named Search, that opens the search panel instead (the
//   board's 220-pixel field with a Ctrl K hint does not fit the 1152-pixel
//   row beside the brand's name; see the step's open questions). It is a real link underneath, so
//   a visitor whose script has not run, or who opens it in a new tab, still
//   reaches the page. Pressing Ctrl K or ⌘K anywhere opens the panel too;
//   "/" is not bound (WCAG 2.1.4).
// - form "link", in the phone's app bar: a 44 by 44 icon link to /search?q=.
//
// The panel's code is fetched the first time it is asked for, inside the
// bars' own boundary (OnDemand), and stays drawn, closed, after that.
import { lazy, useEffect, useRef } from 'react'
import { Search as SearchIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { OnDemand } from '@/components/layout/OnDemand'
import { useOnDemandPart } from '@/components/layout/headerParts'
import { navEntry } from '@/lib/nav'
import { cn } from '@/lib/utils'

const SearchPanel = lazy(() => import('@/components/search/SearchPanel').then((m) => ({ default: m.SearchPanel })))


interface SearchTriggerProps {
  form: 'field' | 'link' | 'masthead' | 'masthead-icon'
  className?: string
  /** For the masthead's forms: whether Ctrl K or ⌘K opens the panel from here. The field always does. */
  shortcut?: boolean
}

export function SearchTrigger({ form, className, shortcut = true }: SearchTriggerProps) {
  const label = navEntry('search').label
  const panel = useOnDemandPart()
  const from = useRef<HTMLElement | null>(null)
  const field = useRef<HTMLAnchorElement>(null)
  const open = panel.open

  useEffect(() => {
    if (form === 'link' || !shortcut) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'k' || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return
      event.preventDefault()
      if (open) return
      from.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
      panel.show()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [form, open, panel, shortcut])

  if (form === 'link') {
    return (
      <Link
        to="/search?q="
        data-slot="search-button"
        aria-label={label}
        className={cn('inline-flex size-11 flex-none items-center justify-center rounded-lg border-[1.5px] border-white/75 hover:border-white', className)}
      >
        <SearchIcon aria-hidden="true" className="size-5" />
      </Link>
    )
  }

  const back = () => (from.current?.isConnected ? from.current : field.current)
  const masthead = form === 'masthead' || form === 'masthead-icon'
  return (
    <>
      <Link
        ref={field}
        to="/search"
        data-slot="search-button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={(event) => {
          event.preventDefault()
          from.current = event.currentTarget
          panel.show()
        }}
        className={cn(
          masthead
            ? 'inline-flex min-h-11 min-w-11 items-center justify-start gap-2 rounded-md text-sm font-medium'
            : 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-[9px] border-[1.5px] border-white/75 hover:border-white',
          className,
        )}
      >
        <SearchIcon aria-hidden="true" className={cn('flex-none', form === 'masthead' ? 'size-[13px]' : 'size-5')} />
        <span className={form === 'masthead' ? undefined : 'sr-only'}>{label}</span>
      </Link>
      {panel.drawn && (
        <OnDemand notice="Search could not be loaded. Reload the page to try again." onFailed={() => panel.setOpen(false)} returnFocus={back} tries={panel.tries}>
          <SearchPanel open={panel.open} onOpenChange={panel.setOpen} returnFocus={back} />
        </OnDemand>
      )}
    </>
  )
}
