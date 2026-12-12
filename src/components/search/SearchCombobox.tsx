// src/components/search/SearchCombobox.tsx
//
// The site's one search box (WS02 step 10): the input of the header's
// search panel and, with homeSearch on, the box under the homepage hero. An
// ARIA 1.2 combobox with a listbox popup: the input keeps the focus, the
// Down and Up arrows move through the rows by aria-activedescendant, Enter
// follows the row (or goes to /search with the text when none is chosen),
// and the answer is announced once through a polite status line, never by
// moving the focus. "/" is not bound (WCAG 2.1.4).
//
// `variant="popup"` (the home box) opens the list under the input while
// there is a text to answer and closes it with Escape, the first press
// closing the list and the second clearing the text. `variant="inline"`
// (the panel) always shows the list under the input and leaves Escape to the
// dialog. The last row of both is "See all results", the address of /search
// with the text, so the keyboard reaches the page; when the text looks like
// a name or a US Chess ID the row before it is the link out to US Chess's
// own lookup. No name is matched here or on the server.
import { useId, useRef, useState, type KeyboardEvent, type Ref } from 'react'
import { Search as SearchIcon } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { ScrollPanel } from '@/components/ScrollPanel'
import { ResultsListbox } from '@/components/search/SearchResults'
import { leavesSite, optionId, resultsSentence, searchAddress, type FlatRow } from '@/components/search/searchModel'
import { useSearch } from '@/components/search/useSearch'
import { cn } from '@/lib/utils'

interface SearchComboboxProps {
  /** `popup` opens a list under the input as the person types; `inline` always draws it. */
  variant?: 'popup' | 'inline'
  /** The input's accessible name. */
  label?: string
  placeholder?: string
  /** A row was followed or the text was sent to /search: the panel closes. */
  onDone?: () => void
  inputRef?: Ref<HTMLInputElement>
  /** Where the list scrolls from, when the list is in a scroll box of its own. */
  className?: string
}

export function SearchCombobox({
  variant = 'popup',
  label = 'Search the site',
  placeholder = 'Search tournaments, clubs, news',
  onDone,
  inputRef,
  className,
}: SearchComboboxProps) {
  const navigate = useNavigate()
  const listId = useId()
  const [text, setText] = useState('')
  // The row the arrow keys are on, by its id, so an answer that arrives while a row is chosen never moves the choice to another row.
  const [activeId, setActiveId] = useState<string | null>(null)
  const [closed, setClosed] = useState(false)
  const search = useSearch(text)
  const field = useRef<HTMLInputElement | null>(null)
  const setField = (node: HTMLInputElement | null) => {
    field.current = node
    if (typeof inputRef === 'function') inputRef(node)
    else if (inputRef) inputRef.current = node
  }
  /** Asks again, and puts the focus back on the box, since the button that was pressed goes. */
  function retry() {
    search.retry()
    field.current?.focus({ preventScroll: true })
  }

  const lookup = search.rows.filter((row) => row.lookup)
  const results = search.rows.filter((row) => !row.lookup)
  const all: FlatRow = { id: 'all', title: `See all results for “${text.trim()}”`, href: searchAddress(text), group: 'lookup' }
  const extra: FlatRow[] = search.asked ? [...lookup, all] : []
  const walk: FlatRow[] = [...results, ...extra]
  const active = activeId === null ? -1 : walk.findIndex((row) => row.id === activeId)
  const shown = search.asked && !(variant === 'popup' && closed)
  const empty = search.asked && search.status === 'ready' && results.length === 0

  function choose(row: FlatRow) {
    onDone?.()
    if (leavesSite(row)) window.open(row.href, '_blank', 'noopener,noreferrer')
    else navigate(row.href)
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!search.asked) return
      event.preventDefault()
      setClosed(false)
      const step = event.key === 'ArrowDown' ? 1 : -1
      const next = active < 0 ? (step === 1 ? 0 : walk.length - 1) : (active + step + walk.length) % walk.length
      setActiveId(walk[next]?.id ?? null)
    } else if (event.key === 'Enter') {
      // The Enter that ends a word being composed (an input method's) belongs to the method, not to the search.
      if (event.nativeEvent.isComposing) return
      event.preventDefault()
      const row = shown && active >= 0 ? walk[active] : undefined
      if (row) choose(row)
      else if (text.trim() !== '') {
        onDone?.()
        navigate(searchAddress(text))
      }
    } else if (event.key === 'Escape' && variant === 'popup') {
      if (shown) {
        event.preventDefault()
        setClosed(true)
        setActiveId(null)
      } else if (text !== '') {
        event.preventDefault()
        setText('')
      }
    }
  }

  const status = !search.asked ? '' : search.status === 'ready' ? resultsSentence(results.length) : search.status === 'error' ? 'Search is not available right now' : ''

  return (
    <div data-slot="search-combobox" data-variant={variant} className={cn('relative', className)}>
      <div className="flex min-h-11 items-center gap-2 rounded-xl border border-field bg-surface px-3 text-ink">
        <SearchIcon aria-hidden="true" className="size-4 flex-none text-ink-muted" />
        <input
          ref={setField}
          type="text"
          role="combobox"
          aria-label={label}
          aria-autocomplete="list"
          aria-expanded={shown}
          aria-controls={shown ? listId : undefined}
          aria-activedescendant={shown && active >= 0 ? optionId(listId, active) : undefined}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="search"
          placeholder={placeholder}
          value={text}
          maxLength={80}
          onChange={(event) => {
            setText(event.target.value)
            setActiveId(null)
            setClosed(false)
          }}
          onKeyDown={onKeyDown}
          className="min-h-11 min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-muted"
        />
      </div>
      <div role="status" aria-live="polite" data-slot="search-status" className="sr-only">
        {status}
      </div>
      {shown &&
        (() => {
          const list = (
            <>
              {search.status === 'loading' && (
                <p data-slot="search-loading" aria-hidden="true" className="px-4 pt-3 pb-1 text-sm text-ink-muted">
                  Searching…
                </p>
              )}
              {search.status === 'error' && (
                <p data-slot="search-error" className="px-4 pt-3 pb-1 text-sm text-ink-muted">
                  Search is not available right now.{' '}
                  <button type="button" onClick={retry} className="inline-flex min-h-11 items-center rounded-md px-1 font-semibold text-ink underline underline-offset-2">
                    Try again
                  </button>
                </p>
              )}
              {empty && (
                <p data-slot="search-empty" className="px-4 pt-3 pb-1 text-sm text-ink-muted">
                  No results for “{text.trim()}”. Try fewer words, or see all results.
                </p>
              )}
              <ResultsListbox id={listId} groups={search.groups} extra={extra} activeIndex={active} onChoose={choose} onHover={(at) => setActiveId(walk[at]?.id ?? null)} label="Search results" />
            </>
          )
          return variant === 'inline' ? (
            <ScrollPanel label="Search results" className="mt-2 max-h-[min(24rem,55dvh)]">
              {list}
            </ScrollPanel>
          ) : (
            <div
              data-slot="search-popup"
              data-ring-ground="light"
              className="absolute inset-x-0 top-full z-30 mt-2 max-h-[min(24rem,60vh)] overflow-y-auto overscroll-contain rounded-xl border border-hairline bg-raised text-ink shadow-xl"
            >
              {list}
            </div>
          )
        })()}
    </div>
  )
}
