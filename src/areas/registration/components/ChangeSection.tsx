// src/areas/registration/components/ChangeSection.tsx
//
// "Change section" for an entry that is not paid yet (switch changeSection):
// the player, or a parent for their child, picks another section of the same
// event and saves it, without asking the director. It is one outline button
// that opens a small form in its place: the other sections, each section's
// rule in words, the grade box when the section asks for one, and Save and
// Cancel. The server decides (PATCH /api/registrations/:id): it checks the
// rating and the grade box as an entry does, reprices what is owed, and says
// back what the fee is now. A refusal is shown in the server's own words, and
// nothing is changed.
//
// It is offered only where shouldOfferSectionChange (../changeSection.ts) says: the switch on, the
// entry waiting for payment, not withdrawn and not on the waitlist,
// registration open, the event not started, and another section to move to.
import { useId, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { confirmedRange, GradeConfirm, NO_TICKS, type GradeTicks } from '@/areas/events'
import { updateRegistration, type ApiTournamentDetail } from '@/lib/api'
import { describeRules, effectiveRules, eligibilityProblem, needsGrade, parseGradeRange } from '@/lib/sectionRules'
import { CHANGE_FAILED, movedWords } from '@/areas/registration/changeSection'

export function ChangeSection({ tournament, registrationId, currentSection, who, rating, onMoved }: {
  tournament: ApiTournamentDetail
  registrationId: string
  currentSection: string
  /** null = the signed-in member; otherwise the child's name. */
  who: string | null
  rating: number | null
  /** Told the entry's new section once the server has saved it. */
  onMoved: (section: string) => void
}) {
  const others = tournament.sections.filter((s) => s.name !== currentSection)
  const [open, setOpen] = useState(false)
  const [choice, setChoice] = useState(others[0]?.name ?? '')
  const [ticks, setTicks] = useState<GradeTicks>(NO_TICKS)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [moved, setMoved] = useState<string | null>(null)
  const selectId = useId()
  const opener = useRef<HTMLButtonElement>(null)
  const select = useRef<HTMLSelectElement>(null)

  if (others.length === 0) return null
  const chosen = others.find((s) => s.name === choice) ?? others[0]
  const rules = effectiveRules(chosen)
  const range = confirmedRange(chosen, ticks)
  const gradeMissing = (needsGrade(rules) && !ticks.section) || range === 'conflict'
  // The rating rule, said before the press; the grade box is checked beside it.
  const problem = eligibilityProblem(chosen, { rating, gradeRange: needsGrade(rules) ? { min: rules.gradeMin ?? 0, max: rules.gradeMax ?? 12 } : null })

  async function save() {
    setSaving(true)
    setError(null)
    try {
      const sent = range === 'conflict' ? null : range
      const result = await updateRegistration(registrationId, { section: chosen.name, ...(parseGradeRange(sent) ? { gradeRange: sent } : {}) })
      setMoved(movedWords(chosen.name, who, result.feeNote))
      setOpen(false)
      setTicks(NO_TICKS)
      onMoved(chosen.name)
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : CHANGE_FAILED)
    } finally {
      setSaving(false)
    }
  }

  const subject = who ? `${who}'s` : 'your'
  return (
    <div data-slot="change-section" className="space-y-2 text-ink">
      <p role="status" aria-live="polite" className={moved ? 'rounded-lg border border-ok-200 bg-ok-50 px-3 py-2 text-sm text-ok' : 'sr-only'}>{moved ?? ''}</p>
      {!open ? (
        <Button
          ref={opener}
          type="button"
          variant="outline"
          className="min-h-11 w-full"
          aria-label={who ? `Change section for ${who}` : undefined}
          onClick={() => {
            setOpen(true)
            setError(null)
            setMoved(null)
            setChoice(others[0].name)
            requestAnimationFrame(() => select.current?.focus())
          }}
        >
          Change section
        </Button>
      ) : (
        <div className="space-y-3 rounded-lg border bg-muted/30 p-3">
          <div className="space-y-1.5">
            <label htmlFor={selectId} className="text-sm font-medium text-ink">New section for {subject} entry</label>
            <select
              id={selectId}
              ref={select}
              className="min-h-11 w-full rounded-md border bg-background px-3 py-2 text-base"
              value={chosen.name}
              disabled={saving}
              onChange={(e) => { setChoice(e.target.value); setTicks(NO_TICKS); setError(null) }}
            >
              {others.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
            </select>
            <p className="text-xs text-muted-foreground">{describeRules(rules)}</p>
          </div>
          <GradeConfirm section={chosen} ticks={ticks} onChange={setTicks} who={who} compact />
          {problem && <p className="text-sm text-warn-800">{problem}</p>}
          <p className="text-xs text-muted-foreground">Now in {currentSection}. If the fee is different, we tell you the new amount after you save. Nothing is charged here.</p>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button type="button" variant="do" className="min-h-11 flex-1" disabled={saving || !!problem || gradeMissing} onClick={save}>
              {saving ? 'Saving…' : 'Save section'}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 flex-1"
              disabled={saving}
              onClick={() => {
                setOpen(false)
                setError(null)
                setTicks(NO_TICKS)
                requestAnimationFrame(() => opener.current?.focus())
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
