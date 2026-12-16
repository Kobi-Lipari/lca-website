// src/components/AppearanceControl.tsx
//
// System · Light · Dark, for the new look. It sits in three places: today's
// footer, on navy, behind newLook, with appearance-label (its defaults); the
// new footer of the new chrome (src/components/layout/SiteFooter.tsx), on
// navy, with a label id of its own; and the Menu sheet of the new chrome
// (src/components/layout/MobileMenu.tsx), on the sheet's light card, with
// on="light", a label id of its own and its compact segmented form, one
// rounded track holding the three options (decision 118), so a page that
// draws two never holds one id twice. Each writes the choice through the one module that
// keeps it, so a pick in one shows in the others. System follows the device
// setting; the choice is kept in this browser only. The pressed option is
// marked in words for screen readers (aria-pressed) and on screen by its
// fill, border and weight, never by colour alone.
import type { ReactNode } from 'react'
import { useColorScheme } from '@/hooks/useColorScheme'
import { APPEARANCES, type Appearance } from '@/lib/colorScheme'
import { cn } from '@/lib/utils'

const LABELS: Record<Appearance, string> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
}

interface AppearanceControlProps {
  className?: string
  /** The id of its label, which names its group: today's footer's is appearance-label, so the new footer and the sheet give their own. */
  labelId?: string
  /**
   * The ground it is drawn on: navy, the footer's, where its words and lines
   * are white; or light, the Menu sheet's, where they are the sheet's ink.
   */
  on?: 'navy' | 'light'
  /**
   * The Menu sheet's compact form, on a light ground: the word beside one
   * rounded track that holds the three options, the pressed one raised on
   * the card's own surface; each option 44 pixels high (decision 118).
   */
  segmented?: boolean
  /** Drawn before the word Appearance in the segmented form: the sheet's row icon. */
  lead?: ReactNode
  /**
   * The colophon footer's line form (build spec 5.10): "Appearance:" and the
   * three choices in the order Light, Dark, Automatic, as words set between
   * dots, each 44 pixels high, the chosen one bold and underlined. Colours
   * are the page's own (inherited), muted for the label and the dots.
   */
  line?: boolean
}

const LINE_ORDER: readonly Appearance[] = ['light', 'dark', 'system']

export function AppearanceControl({ className, labelId = 'appearance-label', on = 'navy', segmented = false, lead, line = false }: AppearanceControlProps) {
  const { appearance, setAppearance } = useColorScheme()
  if (line) {
    return (
      <div data-slot="appearance-control" data-form="line" className={cn('flex flex-wrap items-center justify-center gap-x-1', className)}>
        <span id={labelId} className="text-[13px] text-(--hh-mute)">
          Appearance:
        </span>
        <div role="group" aria-labelledby={labelId} className="flex flex-wrap items-center justify-center">
          {LINE_ORDER.map((option, i) => {
            const pressed = appearance === option
            return (
              <span key={option} className="flex items-center">
                {i > 0 && (
                  <span aria-hidden="true" className="text-(--hh-mute)">
                    ·
                  </span>
                )}
                <button
                  type="button"
                  aria-pressed={pressed}
                  onClick={() => setAppearance(option)}
                  className={cn(
                    'inline-flex min-h-11 items-center rounded-md px-2 text-[13px] underline-offset-4 hover:underline focus-visible:underline',
                    pressed ? 'font-bold underline' : 'font-medium text-(--hh-mute)',
                  )}
                >
                  {option === 'system' ? 'Automatic' : LABELS[option]}
                </button>
              </span>
            )
          })}
        </div>
      </div>
    )
  }
  if (segmented) {
    return (
      // Below 375 pixels the track has no room beside the word, so it takes a line of its own, the full width.
      <div data-slot="appearance-control" className={cn('flex flex-wrap items-center gap-x-3 gap-y-2', className)}>
        <span id={labelId} className="flex min-w-0 items-center gap-3 text-[15px] font-medium">
          {lead}
          Appearance
        </span>
        <div role="group" aria-labelledby={labelId} data-slot="appearance-segments" className="ml-auto flex flex-none rounded-xl border border-hairline bg-surface-2 p-[3px] max-[374px]:ml-0 max-[374px]:w-full">
          {APPEARANCES.map((option) => {
            const pressed = appearance === option
            return (
              <button
                key={option}
                type="button"
                aria-pressed={pressed}
                onClick={() => setAppearance(option)}
                className={cn(
                  'min-h-11 flex-1 rounded-[9px] border px-2.5 text-[13.5px] transition-colors',
                  pressed ? 'border-hairline bg-surface font-semibold shadow-sm' : 'border-transparent font-medium text-ink-muted hover:text-ink',
                )}
              >
                {LABELS[option]}
              </button>
            )
          })}
        </div>
      </div>
    )
  }
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <span id={labelId} className={cn('text-sm', on === 'navy' ? 'text-white/70' : 'font-semibold')}>
        Appearance
      </span>
      <div role="group" aria-labelledby={labelId} className="flex gap-1">
        {APPEARANCES.map((option) => {
          const pressed = appearance === option
          return (
            <button
              key={option}
              type="button"
              aria-pressed={pressed}
              onClick={() => setAppearance(option)}
              className={cn(
                'h-8 rounded-md border px-3 text-sm transition-colors',
                on === 'navy'
                  ? pressed
                    ? 'border-white/60 bg-white/15 font-semibold text-white'
                    : 'border-white/20 text-white/80 hover:border-white/40 hover:text-white'
                  : pressed
                    ? 'h-11 border-ink bg-muted font-semibold'
                    : 'h-11 border-hairline hover:bg-muted',
              )}
            >
              {LABELS[option]}
            </button>
          )
        })}
      </div>
    </div>
  )
}
