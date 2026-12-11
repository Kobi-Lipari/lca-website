// src/areas/workspace/components/CardScanField.tsx
//
// "Scan a member card" (memberCardQr): a text field a keyboard-wedge scanner
// types a card's token into, with Enter after it; a person may paste one too.
// The token goes to POST /api/admin/tournaments/:id/checkin-card, which reads
// its signature and expiry and checks the member in, once. The one line under
// the field says in plain words what happened and is read aloud (aria-live);
// the field is cleared and kept focused for the next card. The page reads
// only what the server answers (a name and a membership status) and keeps
// no token.
import { useId, useRef, useState, type FormEvent } from 'react'

import { checkInWithCard } from '@/areas/membership'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

type Line = { tone: 'ok' | 'bad'; text: string } | null

const MEMBERSHIP_WORDS = { active: 'membership active', expired: 'membership expired', none: 'no membership' } as const

export function CardScanField({ tournamentId, disabled, onCheckedIn }: {
  tournamentId: string
  disabled?: boolean
  onCheckedIn?: () => void | Promise<void>
}) {
  const field = useId()
  const input = useRef<HTMLInputElement>(null)
  const [code, setCode] = useState('')
  const [line, setLine] = useState<Line>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    const token = code.trim()
    if (busy) return
    if (token === '') {
      setLine({ tone: 'bad', text: 'Scan a member card first.' })
      return
    }
    setBusy(true)
    setCode('')
    try {
      const answer = await checkInWithCard(tournamentId, token)
      setLine({
        tone: 'ok',
        text: `${answer.alreadyHere ? `${answer.name} is already here` : `Checked in ${answer.name}`}, ${MEMBERSHIP_WORDS[answer.membership]}.`,
      })
      await onCheckedIn?.()
    } catch (error) {
      setLine({ tone: 'bad', text: `Not checked in. ${error instanceof Error ? error.message : 'Try the card again.'}` })
    } finally {
      setBusy(false)
      input.current?.focus()
    }
  }

  return (
    <form onSubmit={submit} className="space-y-1">
      <Label htmlFor={field}>Scan a member card</Label>
      <Input
        id={field} ref={input} className="min-h-11" value={code} autoComplete="off" autoCapitalize="off" spellCheck={false}
        disabled={disabled} onChange={(e) => setCode(e.target.value)} placeholder="Point the scanner here, then it checks in"
      />
      <p role="status" aria-live="polite" className={cn('min-h-5 text-sm', line?.tone === 'bad' ? 'font-semibold text-destructive' : 'text-ink-muted')}>{line?.text}</p>
    </form>
  )
}
