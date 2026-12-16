// src/areas/events/components/WhatToBring.tsx
//
// The packing list. Ticks are saved on this device only (local storage, if
// the browser allows it) and are never sent anywhere. Print draws the list.
import { useState } from 'react'
import { Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { WHAT_TO_BRING } from '@/areas/events/scholasticGuide'

const KEY = 'lca-scholastic-bring'

function read(): string[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function WhatToBring() {
  const [ticked, setTicked] = useState<string[]>(read)

  function toggle(id: string) {
    const next = ticked.includes(id) ? ticked.filter((x) => x !== id) : [...ticked, id]
    setTicked(next)
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      /* the ticks simply are not remembered */
    }
  }

  const groups = [['child', 'For your child'], ['you', 'For you']] as const
  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2">
        {groups.map(([group, title]) => (
          <fieldset key={group} className="rounded-2xl border border-hairline bg-surface p-4">
            <legend className="px-1 font-heading text-lg font-bold text-ink">{title}</legend>
            <ul>
              {WHAT_TO_BRING.filter((i) => i.group === group).map((i) => (
                <li key={i.id}>
                  <label className="flex min-h-11 items-center gap-3 text-base text-ink">
                    <input type="checkbox" className="size-5 accent-[var(--ink)]" checked={ticked.includes(i.id)} onChange={() => toggle(i.id)} />
                    {i.label}
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        ))}
      </div>
      <p className="mt-3 text-sm text-ink-muted">
        Leave phones and smart watches switched off in the bag during games. Ticks are saved on this device only.
      </p>
      <Button type="button" variant="outline" className="mt-3 min-h-11 print:hidden" onClick={() => window.print()}>
        <Printer className="mr-2 size-4" aria-hidden="true" /> Print
      </Button>
    </div>
  )
}
