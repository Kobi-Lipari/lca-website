// src/areas/admin/components/ChangeEmailDialog.tsx
//
// The window of an LCA admin's "Change email" on a member's row: the new
// address, then a check that shows the old and new address side by side, then
// what happened, with any notice that did not go. Nothing is sent before
// Change email is pressed on the check.

import { useRef, useState, type FormEvent } from 'react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { HoldRootInert } from '@/areas/admin/newsletter/SendQuestion'
import { adminChangeMemberEmail } from '@/areas/admin/changeEmailApi'
import type { ApiAdminMember } from '@/lib/api'
import type { ChangeEmailResult } from '@domain/members/changeEmail'
import { CHANGE_EMAIL_WORDS as WORDS } from '@domain/members/changeEmail'
import { isEmailAddress } from '@domain/format/emailAddress'

const BUTTON = 'min-h-11 px-4 text-[15px]'

function Address({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="font-semibold">{label}</dt>
      <dd className="break-all text-muted-foreground">{value}</dd>
    </div>
  )
}

/** What did not go after a change, each as one sentence. */
function notSent(result: ChangeEmailResult, from: string): string[] {
  const lines: string[] = []
  if (!result.notified.old) lines.push(`The notice to ${from} could not be sent.`)
  if (!result.notified.new) lines.push(`The notice to ${result.email} could not be sent.`)
  if (!result.recorded) lines.push('The activity log line could not be written.')
  return lines
}

export function ChangeEmailDialog({ member, onChanged, onClose, returnTo }: {
  member: ApiAdminMember
  /** The change was made: the page updates its rows. */
  onChanged: (email: string) => void
  onClose: () => void
  /** Where the focus goes as it closes: the row's Change email button. */
  returnTo: () => HTMLElement | null
}) {
  // The address the row held as the window opened, kept while the page's row moves on to the new one.
  const [from] = useState(member.email)
  const [typed, setTyped] = useState('')
  const [step, setStep] = useState<'enter' | 'check' | 'done'>('enter')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ChangeEmailResult | null>(null)
  const content = useRef<HTMLDivElement>(null)
  const email = typed.trim().toLowerCase()

  function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!isEmailAddress(email)) return setError(WORDS.invalid)
    if (email === from.trim().toLowerCase()) return setError(WORDS.same)
    setError(null)
    setStep('check')
    content.current?.focus()
  }

  async function change() {
    setBusy(true)
    setError(null)
    try {
      const answer = await adminChangeMemberEmail(member.id, { email, currentEmail: from })
      setResult(answer)
      setStep('done')
      onChanged(answer.email)
    } catch (err) {
      setError(err instanceof Error ? err.message : WORDS.unsure)
    } finally {
      setBusy(false)
      content.current?.focus()
    }
  }

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => { if (!open && !busy) onClose() }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto bg-brand-navy/55 px-4 pb-3 pt-[calc(var(--header-h,4rem)+0.75rem)]">
          <HoldRootInert />
          <DialogPrimitive.Content
            ref={content}
            aria-modal="true"
            aria-describedby={undefined}
            data-slot="change-email"
            onInteractOutside={(event) => event.preventDefault()}
            onCloseAutoFocus={(event) => {
              event.preventDefault()
              const to = returnTo()
              if (to?.isConnected) to.focus()
            }}
            className="my-auto w-[min(30rem,100%)] rounded-xl border border-border bg-background p-5 text-[15px] text-ink shadow-xl outline-none"
          >
            <DialogPrimitive.Title className="text-lg font-bold break-words">Change email for {member.full_name}</DialogPrimitive.Title>
            {error && <p role="alert" className="mt-3 font-medium text-destructive">{error}</p>}

            {step === 'enter' && (
              <form noValidate onSubmit={check} className="mt-4 space-y-4">
                <dl><Address label="Current email" value={from} /></dl>
                <div className="space-y-2">
                  <Label htmlFor="change-email-new">New email</Label>
                  <Input id="change-email-new" type="email" autoComplete="off" autoCapitalize="none" className="h-11" value={typed} onChange={(e) => setTyped(e.target.value)} />
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button type="button" variant="outline" className={BUTTON} onClick={onClose}>Cancel</Button>
                  <Button type="submit" className={BUTTON}>Continue</Button>
                </div>
              </form>
            )}

            {step === 'check' && (
              <div className="mt-4 space-y-4">
                <dl className="space-y-3">
                  <Address label="Old email" value={from} />
                  <Address label="New email" value={email} />
                </dl>
                <p>They will sign in with the new email. Both addresses are told that an LCA admin made this change.</p>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button type="button" variant="outline" className={BUTTON} disabled={busy} onClick={() => { setError(null); setStep('enter') }}>Back</Button>
                  <Button type="button" className={BUTTON} disabled={busy} onClick={() => void change()}>
                    {busy ? 'Changing...' : 'Change email'}
                  </Button>
                </div>
              </div>
            )}

            {step === 'done' && result && (
              <div className="mt-4 space-y-4">
                <p role="status">{member.full_name} now signs in with <span className="break-all font-semibold">{result.email}</span>.</p>
                {notSent(result, from).length === 0
                  ? <p>Both addresses were told by email.</p>
                  : <div role="alert" className="space-y-1 break-words font-medium text-destructive">{notSent(result, from).map((line) => <p key={line}>{line}</p>)}</div>}
                <div className="flex justify-end">
                  <Button type="button" variant="outline" className={BUTTON} onClick={onClose}>Close</Button>
                </div>
              </div>
            )}
          </DialogPrimitive.Content>
        </DialogPrimitive.Overlay>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
