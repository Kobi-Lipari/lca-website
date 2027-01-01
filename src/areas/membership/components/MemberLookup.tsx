// src/areas/membership/components/MemberLookup.tsx
//
// "Am I a member?" (WS12): one address, one button, and the same words back
// every time. The answer itself is emailed to that address, and only a
// member's own mailbox gets it, so this page never says whether anyone is a
// member. The place for the answer holds its height, so nothing moves.
import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { askMembershipByEmail } from '@/lib/api'
import { ACTION_SIZE } from '@/lib/brand'
import { cn } from '@/lib/utils'

export function MemberLookup() {
  const inputId = useId()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [answer, setAnswer] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (busy || !email.trim()) return
    setBusy(true)
    setProblem(null)
    setAnswer(null)
    try {
      const result = await askMembershipByEmail(email.trim())
      setAnswer(result.message)
    } catch (err) {
      setProblem(err instanceof Error ? err.message : 'We could not send that. Try again in a moment.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section id="am-i-a-member" aria-labelledby="am-i-a-member-heading" className="mx-auto max-w-3xl scroll-mt-20 px-4 sm:px-6 pt-10">
      <h2 id="am-i-a-member-heading" className="text-2xl font-bold text-ink">Am I a member?</h2>
      <p className="mt-2 text-muted-foreground">
        Type your email address. We will email you the answer: your first name, your membership, whether it is active
        and when it ends.
      </p>
      <form onSubmit={submit} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end" noValidate>
        <div className="min-w-0 flex-1">
          <label htmlFor={inputId} className="text-sm font-semibold text-ink">Email address</label>
          <input
            id={inputId}
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 block h-11 w-full rounded-md border bg-background px-3 text-base text-ink"
          />
        </div>
        {/* Outlined: a question about a membership commits to nothing, so it is not the gold button of the page (docs/style/buttons.md). */}
        <Button type="submit" variant="outline" disabled={busy || !email.trim()} className={ACTION_SIZE}>
          {busy ? 'Sending…' : 'Email me the answer'}
        </Button>
      </form>
      {/* Always in the layout, so the answer moves nothing. Its height is also the section's space below the button. */}
      <p role="status" aria-live="polite" className={cn('mt-3 min-h-11 text-sm', problem ? 'text-destructive' : 'text-ink')}>
        {problem ?? answer ?? ''}
      </p>
    </section>
  )
}
