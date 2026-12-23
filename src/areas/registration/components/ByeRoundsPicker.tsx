// src/areas/registration/components/ByeRoundsPicker.tsx
//
// The rounds one player asks to sit out, as a row of round buttons in the household checkout. At most every round but
// one, the rule the server holds (functions/utils/registration/byes.ts). Nothing shows for a one-round event.
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

export function ByeRoundsPicker({ name, rounds, value, onChange }: {
  name: string
  rounds: number
  value: readonly number[]
  onChange: (next: number[]) => void
}) {
  const most = Math.max(rounds - 1, 0)
  if (most === 0) return null
  return (
    <div role="group" aria-label={`Bye rounds for ${name}`} className="space-y-1">
      <p className="text-xs text-ink">Rounds to sit out (optional, half a point each)</p>
      <div className="flex flex-wrap gap-1.5">
        {Array.from({ length: rounds }, (_, i) => i + 1).map((round) => {
          const on = value.includes(round)
          const full = !on && value.length >= most
          return (
            <button key={round} type="button" aria-pressed={on} disabled={full} aria-label={`Round ${round}`}
              onClick={() => onChange(on ? value.filter((r) => r !== round) : [...value, round].sort((a, b) => a - b))}
              className={cn('inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-full border px-2 text-xs font-medium',
                on ? 'border-brand-navy bg-brand-navy text-white' : full ? 'cursor-not-allowed text-muted-foreground' : 'text-ink hover:border-ink/40')}>
              {on && <Check className="size-3.5" aria-hidden="true" />}{round}
            </button>
          )
        })}
      </div>
    </div>
  )
}
