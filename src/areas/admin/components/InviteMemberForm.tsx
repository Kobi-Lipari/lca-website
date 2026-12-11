// src/areas/admin/components/InviteMemberForm.tsx
//
// An LCA admin invites one member: name, email, optional US Chess ID, role
// (and club for a club rep). The server sends one email with a one-time
// sign-in link; no password is made or mailed.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { FieldError, inviteMember, resendSignIn } from '@/areas/admin/selfServeApi'
import { INVITE_ROLES, validateInvite, type InviteErrors } from '@domain/members/invite'

const ROLE_LABEL: Record<(typeof INVITE_ROLES)[number], string> = {
  member: 'Member', lca_auditor: 'Auditor (reads the directory)', lca_officer: 'LCA officer', lca_observer: 'Observer',
  club_rep: 'Club rep', tournament_director: 'Tournament director',
}

export function InviteMemberForm({ clubs, onInvited }: { clubs: { id: string; name: string }[]; onInvited?: () => void }) {
  const [form, setForm] = useState({ fullName: '', email: '', uscfId: '', role: 'member', clubId: '' })
  const [errors, setErrors] = useState<InviteErrors>({})
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  // The address of a member who already exists, so "Send a new sign-in link" can be offered for them.
  const [existing, setExisting] = useState<string | null>(null)
  const noteRef = useRef<HTMLParagraphElement>(null)
  useEffect(() => { if (note) noteRef.current?.focus() }, [note])
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((p) => ({ ...p, [k]: e.target.value }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    const checked = validateInvite(form)
    if (!checked.ok) { setErrors(checked.errors); setNote({ text: 'Some fields need attention. Fix the marked fields and send again.', bad: true }); return }
    setErrors({}); setBusy(true); setExisting(null)
    try {
      const res = await inviteMember(checked.value)
      setNote({ text: res.emailSent ? `Invitation sent to ${checked.value.fullName}.` : `${checked.value.fullName} was added, but the email could not be sent. Ask them to use “Email me a sign-in link” on the sign-in page.`, bad: !res.emailSent })
      setForm({ fullName: '', email: '', uscfId: '', role: 'member', clubId: '' })
      onInvited?.()
    } catch (err) {
      if (err instanceof FieldError) setErrors(err.errors as InviteErrors)
      if ((err as { status?: number }).status === 409) { setExisting(checked.value.email); setNote({ text: 'Already a member. They can sign in, or you can send them a new sign-in link.', bad: true }) }
      else setNote({ text: err instanceof Error ? err.message : 'Not sent.', bad: true })
    } finally { setBusy(false) }
  }

  async function resend() {
    if (!existing) return
    setBusy(true)
    try { await resendSignIn(existing); setExisting(null); setNote({ text: 'A new sign-in link was sent.', bad: false }) }
    catch (err) { setNote({ text: err instanceof Error ? err.message : 'Not sent.', bad: true }) }
    finally { setBusy(false) }
  }

  const field = (id: keyof typeof form, label: string, extra: { type?: string; hint?: string; required?: boolean } = {}) => {
    const err = errors[id as keyof InviteErrors]
    const dby = [extra.hint ? `im-${id}-hint` : '', err ? `im-${id}-err` : ''].filter(Boolean).join(' ') || undefined
    return (
      <div className="space-y-1.5">
        <Label htmlFor={`im-${id}`}>{label}{extra.required ? <span className="text-muted-foreground"> (required)</span> : null}</Label>
        <Input id={`im-${id}`} className="h-11" type={extra.type ?? 'text'} value={form[id]} onChange={set(id)} aria-invalid={err ? true : undefined} aria-describedby={dby} />
        {extra.hint && <p id={`im-${id}-hint`} className="text-xs text-muted-foreground">{extra.hint}</p>}
        {err && <p id={`im-${id}-err`} className="text-xs text-destructive">{err}</p>}
      </div>
    )
  }

  return (
    <form onSubmit={submit} noValidate aria-labelledby="im-title" className="mb-6 rounded-xl border bg-card p-5 shadow-sm">
      <h3 id="im-title" className="mb-1 text-base font-semibold text-ink">Invite a member</h3>
      <p className="mb-4 text-sm text-muted-foreground">They get one email with a button that signs them in once. No password is sent.</p>
      <p ref={noteRef} tabIndex={-1} role={note?.bad ? 'alert' : 'status'}
        className={note ? `mb-4 rounded-lg border px-3 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-focus ${note.bad ? 'border-destructive bg-destructive/10 text-ink' : 'bg-muted text-ink'}` : 'sr-only'}>{note?.text}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {field('fullName', 'Name', { required: true })}
        {field('email', 'Email address', { type: 'email', required: true })}
        {field('uscfId', 'US Chess ID', { hint: 'Optional. 8 digits.' })}
        <div className="space-y-1.5">
          <Label htmlFor="im-role">Role</Label>
          <select id="im-role" className="min-h-11 w-full rounded-md border bg-background px-3 py-2 text-sm" value={form.role} onChange={set('role')} aria-describedby={errors.role ? 'im-role-err' : undefined}>
            {INVITE_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </select>
          {errors.role && <p id="im-role-err" className="text-xs text-destructive">{errors.role}</p>}
        </div>
        {form.role === 'club_rep' && (
          <div className="space-y-1.5">
            <Label htmlFor="im-club">Club<span className="text-muted-foreground"> (required)</span></Label>
            <select id="im-club" className="min-h-11 w-full rounded-md border bg-background px-3 py-2 text-sm" value={form.clubId} onChange={set('clubId')} aria-invalid={errors.clubId ? true : undefined} aria-describedby={errors.clubId ? 'im-club-err' : undefined}>
              <option value="">Choose a club…</option>
              {clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            {errors.clubId && <p id="im-club-err" className="text-xs text-destructive">{errors.clubId}</p>}
          </div>
        )}
      </div>
      <div className="mt-5 flex flex-wrap gap-3">
        <Button type="submit" className="min-h-11" disabled={busy}>{busy ? 'Sending…' : 'Send invitation'}</Button>
        {existing && <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => void resend()}>Send a new sign-in link</Button>}
      </div>
    </form>
  )
}
