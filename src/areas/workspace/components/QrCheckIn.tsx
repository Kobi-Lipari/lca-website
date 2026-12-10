// src/areas/workspace/components/QrCheckIn.tsx
//
// "Scan a card": checks a player in from a code. The code is read from the
// field, where a handheld scanner types it and a TD can paste or type it; it
// names a registration or a US Chess ID, and a code that names exactly one
// player checks that player in. Reading a card through the tablet's camera
// waits for the per-profile card (membership, WS12), whose signed token does
// not exist yet; nothing here reads a camera or invents a token.
import { useId, useState, type FormEvent } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { ApiManageRosterPlayer } from '@/lib/api'
import { findByCode } from '../consoleState'

export function QrCheckIn({ roster, onCheckIn, disabled }: {
  roster: readonly ApiManageRosterPlayer[]
  onCheckIn: (player: ApiManageRosterPlayer) => void
  disabled?: boolean
}) {
  const field = useId()
  const [code, setCode] = useState('')
  const [message, setMessage] = useState<string | null>(null)

  function submit(event: FormEvent) {
    event.preventDefault()
    const player = findByCode(roster, code)
    if (!player) {
      setMessage(code.trim() === '' ? 'Scan or type a code first.' : 'No single player matches that code. Search by name instead.')
      return
    }
    if (player.checked_in_at) {
      setMessage(`${player.full_name} is already here.`)
    } else {
      onCheckIn(player)
      setMessage(`Checked in ${player.full_name}.`)
    }
    setCode('')
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
      <div className="min-w-[12rem] flex-1 space-y-1">
        <Label htmlFor={field}>Scan a card</Label>
        <Input id={field} className="min-h-11" value={code} autoComplete="off" inputMode="text" onChange={(e) => setCode(e.target.value)} placeholder="Card code or US Chess ID" />
      </div>
      <Button type="submit" variant="outline" className="min-h-11" disabled={disabled}>Check in</Button>
      <p role="status" aria-live="polite" className="basis-full text-sm text-ink-muted">{message}</p>
    </form>
  )
}
