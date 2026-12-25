// src/areas/admin/ForwardingAddresses.tsx
//
// The "Forwarding addresses" section of Admin's Mail archive page (mailArchive): which people each @louisianachess.org address
// is passed on to, besides the shared inbox, as the archive Worker reads it for each message (rows of mail_archive_routes).
// Everyone who may read the archive sees the list; an LCA admin and the President may add, change and remove a row, and the
// Treasurer is told that only they may. The server checks every change (functions/api/admin/mail-archive/routes.ts); this
// section checks the same rules first, with the words the server uses, so a mistake is said before anything is sent.
import { useId, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ARCHIVE_DOMAIN, ROUTE_MAX_PEOPLE, routeAddressOf, routeAddressProblem, routeDestinationProblem, routeNameOf, splitPeople } from '@domain/mail/archive'
import { removeForwarding, routeProblemWords, saveForwarding, type MailArchiveRoute } from '@/areas/admin/mailArchiveApi'

type Note = { ok: boolean; text: string } | null

/** What is wrong with the people typed in the box, in words; null when it is fine. */
function peopleProblem(text: string): string | null {
  const people = splitPeople(text)
  if (people.length === 0) return 'Write the email address of at least one person, or remove the address instead.'
  if (people.length > ROUTE_MAX_PEOPLE) return `Write at most ${ROUTE_MAX_PEOPLE} people for one address.`
  for (const person of people) {
    const problem = routeDestinationProblem(person)
    if (problem) return problem
  }
  return null
}

export function ForwardingAddresses({ routes, canEdit, onRoutes }: { routes: MailArchiveRoute[]; canEdit: boolean; onRoutes: (next: MailArchiveRoute[]) => void }) {
  const id = useId()
  const [name, setName] = useState('')
  const [people, setPeople] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<Note>(null)
  const [asking, setAsking] = useState<MailArchiveRoute | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  // The button that opened the remove question, which the keyboard goes back to when it closes without a remove.
  const opener = useRef<HTMLElement | null>(null)
  const nameField = useRef<HTMLInputElement>(null)
  const peopleField = useRef<HTMLTextAreaElement>(null)

  const reset = () => { setName(''); setPeople(''); setEditing(null) }

  async function submit(e: FormEvent) {
    e.preventDefault()
    // The address the box means: "president" and the whole "president@louisianachess.org" are the same address.
    const address = editing ?? routeAddressOf(name)
    // Adding an address that already has a row would replace its people without a word, so it is said and nothing is sent.
    const taken = !editing && address !== null && routes.some((route) => route.address === address)
    const problem = address === null
      ? routeAddressProblem(name) ?? 'That is not an LCA address.'
      : taken
        ? `${address} already has a row. Choose Change on its row to change who it is passed on to.`
        : peopleProblem(people)
    if (problem || address === null) { setNote({ ok: false, text: problem ?? '' }); return }
    setBusy(true)
    setNote(null)
    try {
      onRoutes(await saveForwarding(address, splitPeople(people)))
      setNote({ ok: true, text: `${address} is saved. It takes effect for the next message.` })
      reset()
    } catch (err) {
      setNote({ ok: false, text: routeProblemWords(err) })
    } finally {
      setBusy(false)
    }
  }

  function edit(route: MailArchiveRoute) {
    setEditing(route.address)
    setName(routeNameOf(route.address))
    setPeople(route.destinations.join('\n'))
    setNote(null)
    // The people are what changes, so the keyboard lands there.
    setTimeout(() => peopleField.current?.focus(), 0)
  }

  async function confirmRemove() {
    if (!asking) return
    const address = asking.address
    setBusy(true)
    setNote(null)
    try {
      onRoutes(await removeForwarding(address))
      setNote({ ok: true, text: `The row for ${address} is removed. Its mail now goes to the shared inbox alone.` })
      if (editing === address) reset()
      setAsking(null)
    } catch (err) {
      setNote({ ok: false, text: routeProblemWords(err) })
      setAsking(null)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby={`${id}-heading`} className="space-y-3 rounded-md border border-border p-4">
      <h2 id={`${id}-heading`} ref={heading} tabIndex={-1} className="text-lg font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Forwarding addresses</h2>
      <div className="space-y-2 text-sm text-muted-foreground">
        <p>Mail sent to an LCA address is passed on to the people listed here, so nothing changes in their inboxes. Every message is also passed on to the shared inbox, so no message is only in one person's box. An address with no row here goes to the shared inbox alone.</p>
        <p>Each person must first be a verified destination address in Cloudflare Email Routing (Email, Email Routing, Destination addresses). A message cannot be passed on to someone who is not, though it is still kept here and in the shared inbox. A change takes effect for the next message.</p>
        {!canEdit && <p className="font-semibold text-ink">Only an LCA admin or the President can change these.</p>}
      </div>

      {routes.length === 0 ? (
        <p className="rounded-md border border-dashed border-border p-3 text-sm">No address has a row yet, so every message goes to the shared inbox alone.</p>
      ) : (
        <ul aria-label="Addresses and the people each is passed on to" className="divide-y divide-border rounded-md border border-border">
          {routes.map((route) => (
            <li key={route.address} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <div className="min-w-0 space-y-0.5 text-sm">
                <p className="font-semibold text-ink [overflow-wrap:anywhere]">{route.address}</p>
                <p className="text-muted-foreground [overflow-wrap:anywhere]">Also passed on to {route.destinations.length ? route.destinations.join(', ') : 'no one else'}</p>
              </div>
              {canEdit && (
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" className="min-h-11" onClick={() => edit(route)} aria-label={`Change ${route.address}`}>Change</Button>
                  <Button type="button" variant="outline" className="min-h-11" onClick={(e) => { opener.current = e.currentTarget; setAsking(route) }} aria-label={`Remove ${route.address}`}>Remove</Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {note && <p role={note.ok ? 'status' : 'alert'} className={note.ok ? 'text-sm text-ok' : 'text-sm text-destructive'}>{note.text}</p>}

      {canEdit && (
        <form onSubmit={(e) => void submit(e)} aria-label={editing ? `Change ${editing}` : 'Add a forwarding address'} className="space-y-3 border-t border-border pt-3">
          <h3 className="text-base font-semibold text-ink">{editing ? `Change ${editing}` : 'Add an address'}</h3>
          <div className="space-y-1">
            <label htmlFor={`${id}-name`} className="text-sm font-semibold">Address (the part before the @)</label>
            <div className="flex items-center gap-2">
              <Input id={`${id}-name`} ref={nameField} className="min-h-11 min-w-0 flex-1" value={name} onChange={(e) => setName(e.target.value)} readOnly={editing !== null} aria-describedby={`${id}-domain`} autoComplete="off" maxLength={64} placeholder="president" />
              <span id={`${id}-domain`} className="text-sm text-muted-foreground">@{ARCHIVE_DOMAIN}</span>
            </div>
          </div>
          <div className="space-y-1">
            <label htmlFor={`${id}-people`} className="text-sm font-semibold">People it is passed on to (one email address on each line, up to {ROUTE_MAX_PEOPLE})</label>
            <Textarea id={`${id}-people`} ref={peopleField} className="min-h-24 w-full" rows={3} value={people} onChange={(e) => setPeople(e.target.value)} autoComplete="off" spellCheck={false} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" className="min-h-11" aria-disabled={busy} onClick={(e) => { if (busy) e.preventDefault() }}>{editing ? 'Save changes' : 'Save address'}</Button>
            {editing && <Button type="button" variant="outline" className="min-h-11" onClick={() => { reset(); setNote(null); setTimeout(() => nameField.current?.focus(), 0) }}>Cancel</Button>}
          </div>
        </form>
      )}

      <Dialog open={asking !== null} onOpenChange={(open) => { if (!open && !busy) setAsking(null) }}>
        <DialogContent onCloseAutoFocus={(e) => {
          // Back to the button that asked; when its row is gone (the row was removed) the section's heading holds the keyboard.
          e.preventDefault()
          const back = opener.current
          ;(back && back.isConnected ? back : heading.current)?.focus()
        }}>
          <DialogHeader>
            <DialogTitle>Remove the row for {asking?.address}?</DialogTitle>
            <DialogDescription className="text-ink">Mail sent to it will go to the shared inbox alone from the next message on. Mail already kept is not touched.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => setAsking(null)}>Cancel</Button>
            <Button type="button" className="min-h-11" disabled={busy} onClick={() => void confirmRemove()}>Remove the row</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}
