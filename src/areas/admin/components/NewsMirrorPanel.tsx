// src/areas/admin/components/NewsMirrorPanel.tsx
//
// Content › News, the part for the LCA Facebook page's posts (WS10, newNews): each
// mirrored post with what it is now (a Facebook post, a story, hidden), and for an
// LCA admin Promote to story, Hide and Put back. Hiding takes a post off the site
// and leaves Facebook alone; a later sync leaves it hidden. Shown only while
// newNews is on and there is at least one mirrored post.
import { useCallback, useEffect, useState } from 'react'
import { formatDate } from '@domain/format'
import { PromoteSheet } from '@/areas/events'
import { Button } from '@/components/ui/button'
import { adminGetNews, adminPromoteNews, adminSetNewsHidden } from '@/lib/api'
import type { AdminNewsRow } from '@domain/contracts'

const STATE_WORDS: Record<AdminNewsRow['state'], string> = { facebook: 'Facebook post', story: 'Story', hidden: 'Hidden' }

export function NewsMirrorPanel({ canEdit }: { canEdit: boolean }) {
  const [rows, setRows] = useState<AdminNewsRow[] | null>(null)
  const [promoting, setPromoting] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    adminGetNews().then((all) => setRows(all.filter((r) => r.source === 'facebook'))).catch(() => setRows([]))
  }, [])
  useEffect(() => { load() }, [load])

  async function run(action: () => Promise<unknown>) {
    setBusy(true); setError(null)
    try { await action(); setPromoting(null); load() } catch (err) { setError(err instanceof Error ? err.message : 'That did not work. Try again.') }
    finally { setBusy(false) }
  }

  if (!rows || rows.length === 0) return null
  return (
    <section aria-labelledby="mirror-heading" className="mb-8 rounded-xl border bg-card p-5 shadow-sm">
      <h2 id="mirror-heading" className="text-lg font-semibold text-ink">From our Facebook page</h2>
      <p className="mt-1 text-sm text-muted-foreground">Posts the site copies from the LCA Facebook page. Hiding one takes it off the site only; Facebook is not changed.</p>
      {error && <p role="alert" className="mt-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
      <ul className="mt-3 divide-y">
        {rows.map((r) => (
          <li key={r.id} className="py-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-medium text-ink">{r.title}</span>
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">{STATE_WORDS[r.state]}</span>
              {r.published_at && <time className="text-xs text-muted-foreground" dateTime={r.published_at.slice(0, 10)}>{formatDate(r.published_at, { year: true })}</time>}
            </div>
            {canEdit && (
              <div className="mt-2 flex flex-wrap gap-2">
                {r.state === 'facebook' && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setPromoting(promoting === r.id ? null : r.id)}>Promote to story</Button>}
                {r.state !== 'hidden' && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => run(() => adminSetNewsHidden(r.id, true))}>Hide</Button>}
                {r.state === 'hidden' && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => run(() => adminSetNewsHidden(r.id, false))}>Put back</Button>}
              </div>
            )}
            {promoting === r.id && (
              <PromoteSheet postId={r.id} firstSentence={r.title} busy={busy} onCancel={() => setPromoting(null)}
                onSubmit={(input) => run(() => adminPromoteNews(r.id, input))} />
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
