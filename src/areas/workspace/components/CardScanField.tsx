// src/areas/workspace/components/CardScanField.tsx
//
// "Scan a member card" (memberCardQr): a text field a keyboard-wedge scanner
// types a card's token into, with Enter after it; a person may paste one too.
// The token goes to POST /api/admin/tournaments/:id/checkin-card, which reads
// its signature and expiry and checks the member in, once. The one line under
// the field says in plain words what happened and is read aloud (aria-live);
// the field is cleared and kept focused for the next card. A card scanned
// while the last is still being checked waits its turn: cards are sent one at
// a time, in the order scanned, and each answers in the line in turn. The
// field takes at most 4,096 characters (the longest token the server reads)
// and the token is trimmed of the scanner's spaces. The page reads only what
// the server answers (a name and a membership status) and keeps no token.
import { useId, useRef, useState, type FormEvent } from 'react'

import { checkInWithCard } from '@/areas/membership'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

type Line = { tone: 'ok' | 'bad'; text: string } | null

const MEMBERSHIP_WORDS = { active: 'membership active', expired: 'membership expired', pending: 'membership pending', none: 'no membership' } as const
/** The longest token the server reads. */
const MAX_TOKEN = 4096

export function CardScanField({ tournamentId, disabled, onCheckedIn }: {
  tournamentId: string
  disabled?: boolean
  onCheckedIn?: () => void | Promise<void>
}) {
  const field = useId()
  const input = useRef<HTMLInputElement>(null)
  const [code, setCode] = useState('')
  const [line, setLine] = useState<Line>(null)
  const queue = useRef<string[]>([])
  const running = useRef(false)

  async function drain() {
    if (running.current) return
    running.current = true
    try {
      for (let token = queue.current.shift(); token !== undefined; token = queue.current.shift()) {
        try {
          const answer = await checkInWithCard(tournamentId, token)
          setLine({
            tone: 'ok',
            text: `${answer.alreadyHere ? `${answer.name} is already here` : `Checked in ${answer.name}`}, ${MEMBERSHIP_WORDS[answer.membership]}.`,
          })
          await onCheckedIn?.()
        } catch (error) {
          setLine({ tone: 'bad', text: `Not checked in. ${error instanceof Error ? error.message : 'Try the card again.'}` })
        }
      }
    } finally {
      running.current = false
      input.current?.focus()
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const token = code.trim().slice(0, MAX_TOKEN)
    if (token === '') {
      setLine({ tone: 'bad', text: 'Scan a member card first.' })
      return
    }
    setCode('')
    queue.current.push(token)
    if (running.current) setLine({ tone: 'ok', text: 'Still checking the last card…' })
    void drain()
  }

  return (
    <form onSubmit={submit} className="space-y-1">
      <Label htmlFor={field}>Scan a member card</Label>
      <Input
        id={field} ref={input} className="min-h-11" value={code} autoComplete="off" autoCapitalize="off" spellCheck={false}
        disabled={disabled} maxLength={MAX_TOKEN} onChange={(e) => setCode(e.target.value)} placeholder="Point the scanner here, then it checks in"
      />
      <p role="status" aria-live="polite" className={cn('min-h-5 text-sm', line?.tone === 'bad' ? 'font-semibold text-destructive' : 'text-ink-muted')}>{line?.text}</p>
    </form>
  )
}
