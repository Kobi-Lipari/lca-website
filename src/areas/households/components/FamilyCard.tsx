// src/areas/households/components/FamilyCard.tsx
//
// "My family" on the profile page, for members with a family membership:
// the children a parent manages. Children have no login — the parent
// registers them for tournaments and pays in one checkout, and the family
// membership covers up to FAMILY_MEMBERSHIP_CHILDREN of them. Right after a
// family membership is bought (?family=setup) it opens ready to add them.
// Someone whose family membership has lapsed still sees the children they
// added, so they can keep managing them. With familyView on (decision 104)
// any adult account sees the card and its "Add a child", family membership
// or not, as the server already allows; the dashboard says so with
// openToAll, and hears of each change to the list through onChildrenChange
// so its "Switch to" control keeps up.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Pencil, Plus, Users, X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { addChild, getMyChildren, removeChild, updateChild, type ApiChild } from '@/lib/api'
import { cn } from '@/lib/utils'
import { GOLD_BUTTON as GOLD } from '@/lib/brand'
import { USCHESS_RENEW_URL, usChessState } from '@/areas/membership'
import { FAMILY_MEMBERSHIP_CHILDREN as LIMIT } from '@/lib/family'
import { FEATURES } from '@/lib/features'
import { ChildScholasticBuy } from '@/areas/households/components/ChildScholasticBuy'
import { partsOf } from '@domain/members/nameParts'
import { longDate } from '@/areas/households/childPageWords'

/** Said for an ID that is not 8 digits; the server's own words (functions/api/me/children.ts). */
export const US_CHESS_ID_LENGTH = 'A US Chess ID is 8 digits'
/** Said before the reason when the list of children could not be read. */
export const LOAD_FAILED = 'Your children could not be loaded.'

const STATUS: Record<string, { label: string; className: string }> = {
  active: { label: 'Member', className: 'bg-ok-100 text-ok' },
  expired: { label: 'Expired', className: 'bg-destructive/10 text-destructive' },
  none: { label: 'No family membership', className: 'bg-muted text-muted-foreground' },
}

export function FamilyCard({ planActive, setup = false, openToAll = false, hadFamilyPlan = true, onChildrenChange, headingLevel = 2 }: {
  /** The member has an active family membership. */
  planActive: boolean
  /** Just bought one: open ready to add the children. */
  setup?: boolean
  /** familyView is on and the member is an adult: the card shows with no family membership and no children. */
  openToAll?: boolean
  /** The member's membership is a family one, active or not; when false the card does not speak of renewing one. */
  hadFamilyPlan?: boolean
  /** Told the list each time it loads or changes. */
  onChildrenChange?: (children: ApiChild[]) => void
  /** The level of the card's name: 2 on the long page, 3 under the rail's item heading. */
  headingLevel?: 2 | 3
}) {
  const Heading = headingLevel === 3 ? 'h3' : 'h2'
  const [children, setChildren] = useState<ApiChild[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [adding, setAdding] = useState(setup && planActive)
  const card = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (setup && planActive) card.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [setup, planActive])
  // Add a child's own button leaves the page as the form opens, so the focus is moved: to the form's first box, and back
  // to the button when the form is cancelled.
  const focusNext = useRef<'form' | 'button' | null>(null)
  useEffect(() => {
    const next = focusNext.current
    focusNext.current = null
    if (next) card.current?.querySelector<HTMLElement>(next === 'form' ? 'form input' : '[data-add-child]')?.focus()
  }, [adding])
  const [editingId, setEditingId] = useState<string | null>(null)
  // With nameParts on, the name is asked for in two parts.
  const [form, setForm] = useState({ fullName: '', firstName: '', lastName: '', uscfId: '' })
  const [busy, setBusy] = useState(false)
  // What went wrong with the form's own save, said inside the form, beside the button that was pressed.
  const [formError, setFormError] = useState<string | null>(null)
  // Goes up to read the list again after a read that failed.
  const [reads, setReads] = useState(0)
  const [loadFailed, setLoadFailed] = useState(false)

  useEffect(() => {
    if (children) onChildrenChange?.(children)
  }, [children, onChildrenChange])

  useEffect(() => {
    let cancelled = false
    getMyChildren()
      .then((list) => { if (!cancelled) { setChildren(list); setLoadFailed(false); setError(null) } })
      .catch((err) => {
        if (cancelled) return
        setLoadFailed(true)
        setError(err instanceof Error ? err.message : 'Failed to load family')
      })
    return () => { cancelled = true }
  }, [reads])

  function startAdd() {
    setEditingId(null)
    setForm({ fullName: '', firstName: '', lastName: '', uscfId: '' })
    focusNext.current = 'form'
    setAdding(true)
    setError(null)
    setFormError(null)
  }

  function startEdit(child: ApiChild) {
    setAdding(false)
    setEditingId(child.id)
    const parts = partsOf(child)
    setForm({ fullName: child.full_name, firstName: parts.first, lastName: parts.last, uscfId: child.uscf_id ?? '' })
    setError(null)
    setFormError(null)
  }

  function cancel() {
    setAdding(false)
    setEditingId(null)
    setFormError(null)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    // The server's own rule and its own words, said at once and with nothing sent.
    const typedId = form.uscfId.trim()
    if (typedId && !/^\d{8}$/.test(typedId)) {
      setFormError(US_CHESS_ID_LENGTH)
      return
    }
    setBusy(true)
    setFormError(null)
    try {
      const name = FEATURES.nameParts
        ? { firstName: form.firstName.trim(), lastName: form.lastName.trim() }
        : { fullName: form.fullName.trim() }
      const body = { ...name, uscfId: form.uscfId.trim() || null }
      setChildren(editingId ? await updateChild(editingId, body) : await addChild(body))
      cancel()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save')
    } finally {
      setBusy(false)
    }
  }

  async function handleRemove(child: ApiChild) {
    if (!confirm(`Remove ${child.full_name} from your account?`)) return
    setBusy(true)
    setError(null)
    try {
      setChildren(await removeChild(child.id))
      cancel()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove')
    } finally {
      setBusy(false)
    }
  }

  const form_ = (
    <form onSubmit={handleSubmit} className="mt-3 grid gap-3 rounded-lg border bg-muted/20 p-4 sm:grid-cols-[1fr_160px_auto] sm:items-end">
      {FEATURES.nameParts ? (
        <fieldset className="grid gap-3 sm:grid-cols-2">
          <legend className="mb-1.5 text-sm font-medium text-ink sm:col-span-2">Child's name</legend>
          <div className="space-y-1.5">
            <Label htmlFor="child-first-name">First name</Label>
            <Input id="child-first-name" required maxLength={100} autoComplete="off" value={form.firstName}
              onChange={(e) => setForm((p) => ({ ...p, firstName: e.target.value }))} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="child-last-name">Last name</Label>
            <Input id="child-last-name" required maxLength={100} autoComplete="off" value={form.lastName}
              onChange={(e) => setForm((p) => ({ ...p, lastName: e.target.value }))} />
          </div>
        </fieldset>
      ) : (
        <div className="space-y-1.5">
          <Label htmlFor="child-name">Child's full name</Label>
          <Input id="child-name" required maxLength={100} value={form.fullName}
            onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))} />
        </div>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="child-uscf">US Chess ID <span className="font-normal text-muted-foreground">(optional)</span></Label>
        <Input id="child-uscf" inputMode="numeric" maxLength={8} placeholder="8 digits" value={form.uscfId}
          onChange={(e) => setForm((p) => ({ ...p, uscfId: e.target.value.replace(/\D/g, '') }))} />
      </div>
      <div className="flex gap-2">
        <Button type="submit" className={cn('min-h-11', GOLD)} disabled={busy || (FEATURES.nameParts ? !form.firstName.trim() || !form.lastName.trim() : !form.fullName.trim())}>
          {editingId ? 'Save' : 'Add'}
        </Button>
        <Button type="button" variant="outline" className="min-h-11 min-w-11" onClick={() => { if (adding) focusNext.current = 'button'; cancel() }} aria-label="Cancel"><X className="size-4" /></Button>
      </div>
      {formError && (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive sm:col-span-3">{formError}</p>
      )}
    </form>
  )

  // Only for family memberships, or someone who already added children; with
  // familyView on, for any adult account.
  if (!planActive && !openToAll && (children === null || children.length === 0)) return null
  const covered = Math.min(children?.length ?? 0, LIMIT)
  const room = LIMIT - covered

  return (
    <div id="family" ref={card} className="scroll-mt-24 rounded-xl border bg-card p-6 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users className="size-5 text-gold-ink" />
          <Heading className="text-lg font-bold text-ink">My family</Heading>
          {planActive && children && (
            <span className="rounded-full bg-ink/[0.06] px-2 py-0.5 text-xs font-medium text-ink">
              {covered} of {LIMIT} added
            </span>
          )}
        </div>
        {!adding && children && !(planActive && room > 0) && (
          <Button type="button" size="sm" variant="outline" className="min-h-11" data-add-child onClick={startAdd}>
            <Plus className="mr-1.5 size-3.5" /> Add a child
          </Button>
        )}
      </div>
      {planActive ? (
        <p className="mt-1 text-sm text-muted-foreground">
          Your family membership covers you and up to {LIMIT} children. Add them here and they're covered right away;
          you can then register everyone for tournaments and pay in one checkout.
        </p>
      ) : openToAll && !hadFamilyPlan ? (
        <p className="mt-1 text-sm text-muted-foreground">
          Add your children to enter them in tournaments from your account.
        </p>
      ) : (
        <p className="mt-1 text-sm text-muted-foreground">
          Your family membership isn't active, so the children below aren't covered.{' '}
          <Link to="/membership" className="font-medium text-ink underline underline-offset-2">Renew it</Link> to cover them again.
        </p>
      )}

      {planActive && children && room > 0 && !adding && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-lca-gold/50 bg-lca-gold/10 px-4 py-3">
          <p className="text-sm text-ink">
            {covered === 0
              ? <><span className="font-semibold">Finish setting up your family membership:</span> add the children it covers.</>
              : <>You can add {room} more {room === 1 ? 'child' : 'children'} to your membership.</>}
          </p>
          <Button type="button" size="sm" className={cn('min-h-11', GOLD)} data-add-child onClick={startAdd}>
            <Plus className="mr-1.5 size-3.5" /> Add a child
          </Button>
        </div>
      )}

      {error && (
        <div role="alert" className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <p>{loadFailed ? `${LOAD_FAILED} ${error}` : error}</p>
          {loadFailed && (
            <Button type="button" size="sm" variant="outline" className="min-h-11" onClick={() => { setError(null); setReads((n) => n + 1) }}>
              Try again
            </Button>
          )}
        </div>
      )}

      {children === null ? (
        !error && <p className="mt-4 text-sm text-muted-foreground" role="status">Loading…</p>
      ) : (
        <>
          {children.length > 0 && (
            <ul className="mt-4 divide-y rounded-lg border">
              {children.map((c) => (
                <li key={c.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ink">{c.full_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {c.uscf_id ? `US Chess ID ${c.uscf_id}` : 'No US Chess ID yet, needed for rated events'}
                        {c.uscf_rating ? ` · rating ${c.uscf_rating}` : ''}
                        {c.membership_status === 'active' && c.membership_expiry ? ` · LCA member through ${longDate(c.membership_expiry)}` : ''}
                      </p>
                      {(() => {
                        const st = usChessState(c.uscf_id, c.uscf_expiration)
                        if (st === 'none' || st === 'unknown') return null
                        const date = longDate((c.uscf_expiration as string).slice(0, 10))
                        return (
                          <p className={cn('text-xs', st === 'expired' ? 'text-bad-700' : st === 'soon' ? 'text-warn-800' : 'text-muted-foreground')}>
                            US Chess {st === 'expired' ? `expired ${date}` : `through ${date}`}
                            {st !== 'valid' && (
                              <> · <a href={USCHESS_RENEW_URL} target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-2">Renew</a></>
                            )}
                          </p>
                        )
                      })()}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', (STATUS[c.membership_status] ?? STATUS.none).className)}>
                        {(STATUS[c.membership_status] ?? STATUS.none).label}
                      </span>
                      <button type="button" onClick={() => startEdit(c)} className="inline-flex min-h-11 min-w-11 items-center justify-center p-1 text-muted-foreground hover:text-ink" aria-label={`Edit ${c.full_name}`}>
                        <Pencil className="size-4" />
                      </button>
                      <button type="button" onClick={() => handleRemove(c)} disabled={busy}
                        className="inline-flex min-h-11 min-w-11 items-center justify-center p-1 text-muted-foreground hover:text-destructive disabled:opacity-50" aria-label={`Remove ${c.full_name}`}>
                        <X className="size-4" />
                      </button>
                    </div>
                  </div>
                  <ChildScholasticBuy child={c} className="mt-2" />
                  {editingId === c.id && form_}
                </li>
              ))}
            </ul>
          )}
          {adding && form_}
          {children.length === 0 && !adding && (
            <p className="mt-4 text-sm text-muted-foreground">No children added yet.</p>
          )}
        </>
      )}
    </div>
  )
}
