// src/components/FilterDropdown.tsx
//
// Compact single-select filter, extracted from TournamentsPage's local
// Dropdown so ClubsPage can use it too. Always shows the selected option's
// label (one button showing the current value, expandable to change
// it — replaces the messy pill rows). `on` picks the surface: 'navy' for
// hero bars, 'light' for light filter bars.
//
// For the Tournaments page's When and Type filters (decision 116) it also
// takes, all optional: a line above an option (dividerBefore), switches that
// go with any option, drawn after a line with a box that is ticked when on
// (toggles), the words its button shows in place of the option's label
// (display), a name for a screen reader that says what it filters (label:
// "When: Any date"), an icon before the words, and which edge the menu lines
// up with. Escape closes the menu and gives the focus back to its button.

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronDown, X } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface FilterOption<T extends string> {
  value: T
  label: string
  /** A line above this option, setting it apart from the ones before it. */
  dividerBefore?: boolean
}

/** A switch in the menu that goes with whichever option is chosen. */
export interface FilterToggle {
  key: string
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}

export function FilterDropdown<T extends string>({
  value,
  options,
  onChange,
  on = 'light',
  className,
  toggles,
  display,
  label,
  icon,
  align = 'right',
  active,
  onClear,
  clearLabel,
  large = false,
}: {
  value: T
  options: FilterOption<T>[]
  onChange: (v: T) => void
  on?: 'navy' | 'light'
  className?: string
  toggles?: FilterToggle[]
  display?: string
  label?: string
  icon?: ReactNode
  align?: 'left' | 'right'
  /**
   * Whether the filter is narrowing the list, where that is not "the first
   * option is off" (the Tournaments page's State, whose first option is its
   * default, Louisiana). When given, an active button is drawn with a ring and
   * a check as well as a tint, so it is not told by colour alone.
   */
  active?: boolean
  /**
   * Takes this filter off. When given, an active filter draws a small x at the
   * right edge of its own button, joined to it, so the filter in force can be
   * turned off where it is shown, with no row of its own (Tournaments page).
   */
  onClear?: () => void
  /** The x's name for a screen reader, such as "Remove State filter: Louisiana". */
  clearLabel?: string
  /** Words of 14 pixels in the button and the menu, for a page whose filters a player must read (the new Tournaments page). */
  large?: boolean
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const marked = active !== undefined
  const isActive = active ?? (value !== options[0]?.value || (toggles ?? []).some((t) => t.checked))
  const current = options.find((o) => o.value === value)
  const words = display ?? current?.label ?? 'Choose'

  useEffect(() => {
    function handle(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handle)
    return () => document.removeEventListener('mousedown', handle)
  }, [])

  const clearable = isActive && onClear !== undefined

  const triggerClass =
    on === 'navy'
      ? isActive
        ? 'border-lca-gold/50 bg-lca-gold/15 text-gold-on-dark-badge'
        : 'border-white/15 bg-white/6 text-white/60 hover:border-white/25 hover:text-white/80'
      : isActive
      ? 'border-lca-gold/60 bg-lca-gold/10 text-gold-ink-badge'
      : 'border-border bg-background text-muted-foreground hover:border-ink/40 hover:text-foreground'

  return (
    <div
      ref={ref}
      className={cn('relative', className)}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation()
          setOpen(false)
          trigger.current?.focus()
        }
      }}
    >
      <div className="flex">
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-label={label ? `${label}: ${words}` : undefined}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'flex min-h-11 items-center gap-1.5 rounded-md border px-2.5 py-1.5',
          large ? 'px-3 text-sm' : 'text-[11px]',
          'font-medium transition-colors',
          triggerClass,
          clearable && 'rounded-r-none border-r-0',
          marked && isActive && 'font-semibold ring-1 ring-inset ring-lca-gold/70',
        )}
      >
        {marked && isActive && <Check className="size-3" aria-hidden="true" />}
        {icon}
        {words}
        <ChevronDown className={cn('size-3 transition-transform', open && 'rotate-180')} />
      </button>
      {clearable && (
        <button
          type="button"
          aria-label={clearLabel ?? `Remove ${label ?? 'this'} filter`}
          onClick={() => { setOpen(false); onClear?.() }}
          className={cn(
            'inline-flex min-h-11 w-11 items-center justify-center rounded-r-md border border-l-0 transition-colors',
            triggerClass,
            marked && 'ring-1 ring-inset ring-lca-gold/70',
          )}
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      )}
      </div>
      {open && (
        <div className={cn(
          'absolute top-full z-50 mt-1 max-h-72 min-w-[170px] overflow-y-auto rounded-lg border border-border bg-popover shadow-md',
          align === 'left' ? 'left-0' : 'right-0',
        )}>
          {options.map((opt) => [
            opt.dividerBefore && <div key={`${opt.value}-line`} role="separator" className="my-1 h-px bg-border" />,
            <button
              key={opt.value}
              type="button"
              aria-pressed={opt.value === value}
              onClick={() => { onChange(opt.value); setOpen(false); trigger.current?.focus() }}
              className={cn(
                'flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left',
                large ? 'text-sm' : 'text-xs',
                'transition-colors hover:bg-muted/50',
                opt.value === value ? 'bg-lca-gold/8 font-medium text-ink' : 'text-muted-foreground',
              )}
            >
              <span className={cn(
                'size-3 flex-shrink-0 rounded-full border',
                opt.value === value ? 'border-lca-gold bg-lca-gold' : 'border-border',
              )} />
              {opt.label}
            </button>,
          ])}
          {toggles && toggles.length > 0 && <div role="separator" className="my-1 h-px bg-border" />}
          {toggles?.map((t) => (
            <button
              key={t.key}
              type="button"
              aria-pressed={t.checked}
              onClick={() => t.onChange(!t.checked)}
              className={cn(
                'flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left',
                large ? 'text-sm' : 'text-xs',
                'transition-colors hover:bg-muted/50',
                t.checked ? 'bg-lca-gold/8 font-medium text-ink' : 'text-muted-foreground',
              )}
            >
              <span className={cn(
                'flex size-3 flex-shrink-0 items-center justify-center rounded-[3px] border',
                t.checked ? 'border-lca-gold bg-lca-gold text-brand-navy' : 'border-border',
              )}>
                {t.checked && <Check className="size-2.5" strokeWidth={3} />}
              </span>
              {t.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
