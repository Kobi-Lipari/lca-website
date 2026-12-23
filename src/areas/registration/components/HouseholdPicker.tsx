// src/areas/registration/components/HouseholdPicker.tsx
//
// "Who's playing?": the payer and the children on their account, each a checkbox with a section to pick once chosen.
// A child already entered is shown, locked, with its words and no checkbox. Every control is at least 44 pixels
// tall. Controlled: the page holds the choices.
import { useId, type ReactNode } from 'react'
import { formatCents } from '@domain/registration/householdCart'
import { cn } from '@/lib/utils'
import type { PreviewChoice } from '../householdPreview'

export interface PickerMember {
  id: string
  name: string
  /** Words that lock the row, such as "Already registered for K-8". */
  locked?: string | null
}

export interface PickerSection {
  name: string
  /** What the section costs now, in cents. */
  priceCents: number
}

export function HouseholdPicker({ members, sections, choices, onChange, extra }: {
  members: readonly PickerMember[]
  sections: readonly PickerSection[]
  choices: Readonly<Record<string, PreviewChoice | undefined>>
  onChange: (memberId: string, choice: PreviewChoice) => void
  /** What else a chosen player is asked, under their section: the grade box, byes, or why the section will not do. */
  extra?: (member: PickerMember, choice: PreviewChoice) => ReactNode
}) {
  const groupId = useId()
  const defaultSection = sections[0]?.name ?? ''
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-base font-semibold text-ink">Who&rsquo;s playing?</legend>
      <ul className="space-y-2">
        {members.map((m) => {
          const choice = choices[m.id] ?? { selected: false, section: defaultSection }
          const checkboxId = `${groupId}-${m.id}`
          const sectionId = `${groupId}-${m.id}-section`
          return (
            <li key={m.id} className={cn('rounded-lg border p-3', choice.selected && !m.locked && 'border-ink/40 bg-ink/[0.03]')}>
              {m.locked ? (
                <p className="flex min-h-11 items-center text-sm text-muted-foreground">
                  <span className="font-medium text-ink">{m.name}</span>
                  <span className="ml-2">{m.locked}</span>
                </p>
              ) : (
                <>
                  <div className="flex min-h-11 items-center gap-3">
                    <input
                      id={checkboxId}
                      type="checkbox"
                      className="size-6 shrink-0 accent-ink"
                      checked={choice.selected}
                      onChange={(e) => onChange(m.id, { ...choice, selected: e.target.checked })}
                    />
                    <label htmlFor={checkboxId} className="flex min-h-11 flex-1 cursor-pointer items-center text-sm font-medium text-ink">{m.name}</label>
                  </div>
                  {choice.selected && (
                    <div className="mt-2 pl-9">
                      <label htmlFor={sectionId} className="mb-1 block text-xs text-ink">Section for {m.name}</label>
                      <select
                        id={sectionId}
                        className="min-h-11 w-full rounded-md border bg-background px-2.5 text-sm"
                        value={choice.section}
                        onChange={(e) => onChange(m.id, { ...choice, section: e.target.value, ticks: undefined })}
                      >
                        {sections.map((s) => (
                          <option key={s.name} value={s.name}>{s.name}{s.priceCents > 0 ? `, ${formatCents(s.priceCents)}` : ', free'}</option>
                        ))}
                      </select>
                      {extra?.(m, choice)}
                    </div>
                  )}
                </>
              )}
            </li>
          )
        })}
      </ul>
    </fieldset>
  )
}
