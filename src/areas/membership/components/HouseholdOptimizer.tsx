// src/areas/membership/components/HouseholdOptimizer.tsx
//
// "Not sure? Answer two questions": who is joining, and whether the adult is
// 65 or older. The answer is the cheapest valid combination from
// domain/membership/household.ts, with the math shown.
import { useId, useState } from 'react'
import {
  MAX_HOUSEHOLD_CHILDREN,
  optimizeHousehold,
  type HouseholdWho,
} from '@domain/membership/household'

const WHO: ReadonlyArray<{ id: HouseholdWho; label: string }> = [
  { id: 'adult', label: 'Just me' },
  { id: 'adult_and_children', label: 'Me and my children' },
  { id: 'children_only', label: 'My children only' },
]

export function HouseholdOptimizer() {
  const whoId = useId()
  const kidsId = useId()
  const seniorId = useId()
  const [who, setWho] = useState<HouseholdWho>('adult')
  const [children, setChildren] = useState(1)
  const [senior, setSenior] = useState(false)
  const result = optimizeHousehold({ who, children, senior })
  const askChildren = who !== 'adult'
  const askSenior = who !== 'children_only'

  return (
    <details className="mt-6 rounded-xl border bg-card p-5">
      <summary className="inline-flex min-h-11 cursor-pointer items-center text-base font-semibold text-ink">
        Not sure? Answer two questions
      </summary>
      <div className="mt-4 grid gap-5 sm:grid-cols-2">
        <fieldset className="min-w-0">
          <legend className="text-sm font-semibold text-ink">Who is joining?</legend>
          <div className="mt-2 flex flex-col gap-1">
            {WHO.map((option) => (
              <label key={option.id} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-ink">
                <input
                  type="radio"
                  name={whoId}
                  className="size-5 accent-brand-navy"
                  checked={who === option.id}
                  onChange={() => setWho(option.id)}
                />
                {option.label}
              </label>
            ))}
          </div>
          {askChildren && (
            <div className="mt-2">
              <label htmlFor={kidsId} className="text-sm font-semibold text-ink">How many children?</label>
              <select
                id={kidsId}
                value={children}
                onChange={(e) => setChildren(Number(e.target.value))}
                className="mt-1 block h-11 w-full rounded-md border bg-background px-3 text-sm text-ink"
              >
                {Array.from({ length: MAX_HOUSEHOLD_CHILDREN }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
          )}
        </fieldset>
        <div className="min-w-0">
          {askSenior && (
            <label htmlFor={seniorId} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-ink">
              <input
                id={seniorId}
                type="checkbox"
                className="size-5 accent-brand-navy"
                checked={senior}
                onChange={(e) => setSenior(e.target.checked)}
              />
              The adult is 65 or older
            </label>
          )}
        </div>
      </div>
      {result && (
        <div className="mt-4 rounded-lg bg-muted/50 p-4" role="status" aria-live="polite">
          <p className="font-semibold text-ink">
            We suggest{' '}
            {result.recommended.lines
              .map((l) => `${l.count > 1 ? `${l.count} ` : ''}${l.tier[0].toUpperCase()}${l.tier.slice(1)}`)
              .join(' + ')}
            : ${result.recommended.total} a year
          </p>
          <p className="mt-1 text-sm text-muted-foreground">{result.explanation}</p>
        </div>
      )}
    </details>
  )
}
