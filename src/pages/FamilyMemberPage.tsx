// src/pages/FamilyMemberPage.tsx
//
// A child's page, /family/:childId (decision 104): a parent switches to one
// of their children and acts for that child, with no second sign-in and no
// change of who is signed in. The address names the child; the page reads
// the child with GET /api/me/children/:id and, once that read succeeds,
// starts the switched view (src/areas/households/familyView.ts), so a
// reload, a bookmark or a new tab works. The banner that says whose page it
// is is drawn once for the whole site (FamilyViewBanner, in src/App.tsx).
//
// Every action here calls an endpoint that already exists and already
// checks the guardian, with the child's own id or entry id: Pay now
// (POST /api/registrations/:id/pay), Withdraw (PATCH /api/registrations/:id
// with { withdrawn: true } alone, never a section or byes) and the name and
// US Chess ID (PATCH /api/me/children/:id). Removing a child stays on the
// family card on the dashboard.
//
// With familyView off, while an admin impersonates, or for a child that is
// not the parent's, the page says "This page is not available." and ends
// the switched view. On arrival the h1 takes the focus (the site does not
// move the focus on a change of page itself); errors are announced in
// role="alert", progress in role="status".
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'

import { HelpMark } from '@/areas/clubs/components/HelpMark'
import {
  canPayNow, canWithdraw, editRefusedWords, entryStatusWords, FAMILY_PAGE_HELP, longDate, membershipWords, NOT_AVAILABLE,
  splitEntries, todayCentral, usChessIdProblem, usChessWords, withdrawQuestion,
} from '@/areas/households/childPageWords'
import { SwitchTo } from '@/areas/households/components/SwitchTo'
import { useFamilyView } from '@/areas/households/familyView'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/contexts/auth-context'
import { usePageTitle } from '@/hooks/usePageTitle'
import {
  ApiError, getChildPage, getMyChildren, payRegistration, updateChild, updateRegistration,
  type ApiChild, type ApiChildPage, type ApiChildPageEntry,
} from '@/lib/api'
import { FEATURES } from '@/lib/features'
import { cn } from '@/lib/utils'

type Load = { state: 'loading' } | { state: 'ready'; page: ApiChildPage } | { state: 'missing' } | { state: 'error' }

const actionClass = 'h-11 px-4 text-sm font-semibold'

export function FamilyMemberPage() {
  const { childId = '' } = useParams<{ childId: string }>()
  const { impersonating } = useAuth()
  if (!FEATURES.familyView || impersonating) return <NotAvailable />
  // Keyed by the child, so a change of child starts the page afresh.
  return <ChildPageLoader key={childId} childId={childId} />
}

/** "This page is not available." with the way back; it ends the switched view, and its h1 takes the focus on arrival. */
function NotAvailable() {
  const { leave } = useFamilyView()
  const heading = useRef<HTMLHeadingElement>(null)
  usePageTitle(NOT_AVAILABLE)
  useEffect(() => {
    leave()
    heading.current?.focus()
  }, [leave])
  return (
    <section className="mx-auto max-w-6xl px-6 py-12">
      <h1 ref={heading} tabIndex={-1} className="text-3xl font-bold tracking-tight text-ink">{NOT_AVAILABLE}</h1>
      <Button asChild className={cn('mt-6', actionClass)}>
        <Link to="/dashboard">Back to my page</Link>
      </Button>
    </section>
  )
}

function ChildPageLoader({ childId }: { childId: string }) {
  const { viewing, enter, leave } = useFamilyView()
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [children, setChildren] = useState<ApiChild[]>([])
  const [retries, setRetries] = useState(0)
  // Cleared when this child's page goes, so a read still under way then, after
  // a change or on Try again, neither draws nor switches the view back to it.
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  // Until this child is read, the banner must not name the child before.
  const viewingOther = viewing !== null && viewing.childId !== childId && load.state !== 'ready'
  useEffect(() => {
    if (viewingOther) leave()
  }, [viewingOther, leave])

  usePageTitle(load.state === 'ready' ? load.page.child.full_name : 'Family')

  /** What a read of the child comes to: the page, which starts the switched view, or why not, which ends it. */
  const settled = useCallback((outcome: { page: ApiChildPage } | { error: unknown }): Load => {
    if ('page' in outcome) {
      enter(outcome.page.child)
      return { state: 'ready', page: outcome.page }
    }
    if (outcome.error instanceof ApiError && outcome.error.status === 404) {
      leave()
      return { state: 'missing' }
    }
    return { state: 'error' }
  }, [enter, leave])

  /** Reads the child again on Try again. */
  const retry = useCallback(async () => {
    const outcome = await getChildPage(childId).then((page) => ({ page }), (error: unknown) => ({ error }))
    if (mounted.current) setLoad(settled(outcome))
  }, [childId, settled])

  /**
   * Reads the child again after a change that went through. If only this
   * read fails, the page stays as it was rather than saying it could not be
   * loaded, since the change itself was made.
   */
  const refresh = useCallback(async () => {
    const outcome = await getChildPage(childId).then((page) => ({ page }), (error: unknown) => ({ error }))
    if (!mounted.current) return
    if ('error' in outcome && !(outcome.error instanceof ApiError && outcome.error.status === 404)) return
    setLoad(settled(outcome))
  }, [childId, settled])

  useEffect(() => {
    let cancelled = false
    getChildPage(childId).then(
      (page) => { if (!cancelled) setLoad(settled({ page })) },
      (error: unknown) => { if (!cancelled) setLoad(settled({ error })) },
    )
    getMyChildren()
      .then((list) => { if (!cancelled) setChildren(list) })
      .catch(() => { if (!cancelled) setChildren([]) })
    return () => { cancelled = true }
  }, [childId, settled])

  if (load.state === 'loading') {
    return (
      <section className="mx-auto max-w-6xl px-6 py-12">
        <p role="status" className="text-muted-foreground">Loading…</p>
      </section>
    )
  }

  if (load.state === 'missing') return <NotAvailable />

  if (load.state === 'error') {
    return (
      <LoadFailed
        takeFocus={retries > 0}
        onRetry={() => { setRetries((n) => n + 1); setLoad({ state: 'loading' }); void retry() }}
      />
    )
  }

  return <ChildPage page={load.page} childrenList={children} onChanged={refresh} />
}

/** The page could not be read; after a Try again that failed too, its button takes the focus back. */
function LoadFailed({ takeFocus, onRetry }: { takeFocus: boolean; onRetry: () => void }) {
  const again = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (takeFocus) again.current?.focus()
  }, [takeFocus])
  return (
    <section className="mx-auto max-w-6xl px-6 py-12">
      <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
        This page could not be loaded. Check the connection and try again.
      </p>
      <Button ref={again} type="button" variant="outline" className={cn('mt-4', actionClass)} onClick={onRetry}>
        Try again
      </Button>
    </section>
  )
}

/** The child's page itself; its h1 takes the focus once, when it first draws. */
function ChildPage({ page, childrenList, onChanged }: {
  page: ApiChildPage
  childrenList: ApiChild[]
  onChanged: () => Promise<void>
}) {
  const { child } = page
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus()
  }, [])
  const today = todayCentral()
  const { coming, past } = splitEntries(page.registrations, today)
  const [status, setStatus] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const comingHeading = useRef<HTMLHeadingElement>(null)

  async function payNow(entry: ApiChildPageEntry) {
    setBusy(entry.id)
    setProblem(null)
    setStatus('Opening the payment page…')
    try {
      const { paymentUrl } = await payRegistration(entry.id)
      window.location.assign(paymentUrl)
    } catch (err) {
      setStatus(null)
      setProblem(err instanceof Error ? err.message : 'The payment page could not be opened.')
    } finally {
      setBusy(null)
    }
  }

  async function withdraw(entry: ApiChildPageEntry) {
    if (!window.confirm(withdrawQuestion(child.full_name, entry))) return
    setBusy(entry.id)
    setProblem(null)
    setStatus(`Withdrawing ${child.full_name}…`)
    try {
      await updateRegistration(entry.id, { withdrawn: true })
      await onChanged()
      setStatus(`${child.full_name} is withdrawn from ${entry.tournament_name}.`)
      // The entry's buttons are gone, so the focus goes to the list it was in.
      comingHeading.current?.focus()
    } catch (err) {
      setStatus(null)
      setProblem(err instanceof Error ? err.message : 'The withdrawal did not go through.')
    } finally {
      setBusy(null)
    }
  }

  const entryList = (entries: ApiChildPageEntry[], key: 'coming' | 'past', label: string, empty: string) => (
    <section aria-labelledby={`child-entries-${key}`} className="mt-8">
      <h3 id={`child-entries-${key}`} ref={key === 'coming' ? comingHeading : undefined} tabIndex={key === 'coming' ? -1 : undefined}
        className="text-lg font-bold text-ink">{label}</h3>
      {entries.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-4 space-y-4">
          {entries.map((entry) => {
            const words = entryStatusWords(entry)
            return (
              <li key={entry.id} className="flex flex-col gap-3 rounded-xl border bg-card p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <h4 className="font-semibold text-ink">
                    <Link to={`/tournaments/${entry.tournament_id}`} className="underline-offset-2 hover:underline">{entry.tournament_name}</Link>
                  </h4>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {longDate(entry.tournament_date)}
                    {entry.tournament_location ? ` · ${entry.tournament_location}` : ''} · {entry.section}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className={cn(
                    'rounded-full px-2.5 py-0.5 text-xs font-medium',
                    words === 'Paid' ? 'bg-ok-100 text-ok' : words === 'Payment pending' ? 'bg-lca-gold/20 text-ink' : 'bg-muted text-muted-foreground',
                  )}>
                    {words}
                  </span>
                  {canPayNow(entry) && (
                    <Button type="button" className={actionClass} disabled={busy !== null} onClick={() => payNow(entry)}
                      aria-label={`Pay now for ${entry.tournament_name}`}>
                      Pay now
                    </Button>
                  )}
                  {key === 'coming' && canWithdraw(entry, today) && (
                    <Button type="button" variant="outline" className={actionClass} disabled={busy !== null} onClick={() => withdraw(entry)}
                      aria-label={`Withdraw from ${entry.tournament_name}`}>
                      Withdraw
                    </Button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )

  return (
    <div>
      <section className="mx-auto max-w-6xl px-6 py-10">
        <SwitchTo children={childrenList} current={child.id} className="mb-8" />

        <div className="relative flex items-center gap-1">
          <h1 ref={heading} tabIndex={-1} className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">{child.full_name}</h1>
          <HelpMark name={child.full_name} entries={[FAMILY_PAGE_HELP]} />
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-2">
          <div className="rounded-xl border bg-card p-6 shadow-sm">
            <h2 className="text-lg font-bold text-ink">LCA membership</h2>
            <p className="mt-2 text-sm text-ink">{membershipWords(child)}</p>
          </div>
          <div className="rounded-xl border bg-card p-6 shadow-sm">
            <h2 className="text-lg font-bold text-ink">US Chess</h2>
            <ul className="mt-2 space-y-1 text-sm text-ink">
              {usChessWords(child, today).map((line) => <li key={line}>{line}</li>)}
            </ul>
          </div>
        </div>

        <EditChild child={child} onSaved={onChanged} />
      </section>

      <section className="bg-muted/30" aria-labelledby="child-tournaments">
        <div className="mx-auto max-w-6xl px-6 py-12">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="child-tournaments" className="text-2xl font-bold text-ink">Tournaments</h2>
            <Button asChild variant="outline" className={actionClass}>
              <Link to="/tournaments">Find a tournament</Link>
            </Button>
          </div>
          <div role="status" className="mt-4 text-sm text-ink">{status}</div>
          {problem && (
            <p role="alert" className="mt-4 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{problem}</p>
          )}
          {entryList(coming, 'coming', 'Coming up', 'No coming tournaments.')}
          {entryList(past, 'past', 'Past', 'No past tournaments.')}
        </div>
      </section>
    </div>
  )
}

/** The child's name and US Chess ID, edited with the existing PATCH. */
function EditChild({ child, onSaved }: { child: ApiChildPage['child']; onSaved: () => Promise<void> }) {
  const [open, setOpen] = useState(false)
  const [fullName, setFullName] = useState(child.full_name)
  const [uscfId, setUscfId] = useState(child.uscf_id ?? '')
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const nameBox = useRef<HTMLInputElement>(null)
  const opener = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (open) nameBox.current?.focus()
  }, [open])

  function start() {
    setFullName(child.full_name)
    setUscfId(child.uscf_id ?? '')
    setProblem(null)
    setSaved(null)
    setOpen(true)
  }

  function close() {
    setOpen(false)
    setProblem(null)
    window.setTimeout(() => opener.current?.focus(), 0)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!fullName.trim()) { setProblem('Enter a name.'); return }
    const idProblem = usChessIdProblem(uscfId)
    if (idProblem) { setProblem(idProblem); return }
    setSaving(true)
    setProblem(null)
    try {
      await updateChild(child.id, { fullName: fullName.trim(), uscfId: uscfId.trim() || null })
      await onSaved()
      setSaved('Saved.')
      close()
    } catch (err) {
      setProblem(editRefusedWords(err instanceof ApiError ? err.status : null))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mt-6">
      <div role="status" className="text-sm text-ink">{saved}</div>
      {!open ? (
        <Button ref={opener} type="button" variant="outline" className={cn('mt-2', actionClass)} onClick={start}>
          Edit name and US Chess ID
        </Button>
      ) : (
        <form onSubmit={save} noValidate className="mt-2 grid max-w-xl gap-4 rounded-xl border bg-card p-6 shadow-sm">
          <div className="space-y-1.5">
            <Label htmlFor="family-child-name">Full name</Label>
            <Input ref={nameBox} id="family-child-name" className="min-h-11" maxLength={100} autoComplete="off" value={fullName}
              onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="family-child-uschess">US Chess ID (optional)</Label>
            <Input id="family-child-uschess" className="min-h-11" inputMode="numeric" maxLength={8} autoComplete="off" value={uscfId}
              onChange={(e) => setUscfId(e.target.value.replace(/\D/g, ''))} />
          </div>
          {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" className={actionClass} disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</Button>
            <Button type="button" variant="outline" className={actionClass} onClick={close} disabled={saving}>Cancel</Button>
          </div>
        </form>
      )}
    </div>
  )
}
