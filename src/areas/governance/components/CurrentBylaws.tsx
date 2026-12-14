// src/areas/governance/components/CurrentBylaws.tsx
//
// The top of the Bylaws page (governanceTidy): "Current bylaws, adopted <year>" as one document with a download, then
// the amendments as history. Which document is current, and its year, come from the documents themselves
// (governanceYears.ts); with no year in the data the heading says only "Current bylaws".
import { useEffect, useState } from 'react'
import { Download, ExternalLink } from 'lucide-react'
import { getGovernanceDocuments, type ApiGovernanceDocument } from '@/areas/governance/api'
import { splitBylaws, yearOf } from '@/areas/governance/governanceYears'
import { useHeritageHook } from '@/contexts/heritage-layout'
import { safeHtml } from '@/lib/safeHtml'

/** The bylaws as a file to keep: the document's own file when it has one, else a page of its text saved from here. */
function downloadHref(doc: ApiGovernanceDocument): { href: string; name: string; own: boolean } | null {
  if (doc.file_url) return { href: doc.file_url, name: doc.filename ?? '', own: true }
  if (!doc.content) return null
  const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${doc.title.replace(/[<>&]/g, '')}</title></head><body><h1>${doc.title.replace(/[<>&]/g, '')}</h1>${safeHtml(doc.content)}</body></html>`
  const name = `${doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'bylaws'}.html`
  return { href: `data:text/html;charset=utf-8,${encodeURIComponent(page)}`, name, own: false }
}

export function CurrentBylaws() {
  const hook = useHeritageHook()
  const [state, setState] = useState<{ current: ApiGovernanceDocument | null; history: ApiGovernanceDocument[] } | null>(null)
  useEffect(() => {
    let live = true
    Promise.all([getGovernanceDocuments('bylaws'), getGovernanceDocuments('amendments')]).then(
      ([bylaws, amendments]) => { if (live) setState(splitBylaws(bylaws, amendments)) },
      () => { if (live) setState({ current: null, history: [] }) },
    )
    return () => { live = false }
  }, [])

  if (state === null) return <p role="status" className="min-h-6 text-sm text-muted-foreground">Loading…</p>
  const { current, history } = state
  const year = current ? yearOf(current) : null
  const download = current ? downloadHref(current) : null
  const latest = history.length > 0 ? yearOf(history[0]) : null

  return (
    <div className="space-y-8">
      {current && (
        <section id="bylaws" aria-labelledby="current-bylaws" data-heritage={hook('card')} className="rounded-xl border bg-card p-5 shadow-sm">
          <h2 id="current-bylaws" className="text-xl font-bold text-ink">{year ? `Current bylaws, adopted ${year}` : 'Current bylaws'}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {current.title}
            {latest && latest > (year ?? 0) ? `. Amended through ${latest}.` : '.'}
          </p>
          {download && (
            <a
              href={download.href}
              {...(download.own ? { target: '_blank', rel: 'noopener noreferrer' } : { download: download.name })}
              className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-md border border-border px-4 text-sm font-medium text-ink hover:bg-muted/30"
            >
              <Download className="size-4" aria-hidden="true" />
              {download.own ? 'Download the current bylaws' : 'Download the current bylaws (web page file)'}
              {download.own && <ExternalLink className="size-3.5" aria-hidden="true" />}
              {download.own && <span className="sr-only"> (opens in a new tab)</span>}
            </a>
          )}
          {current.content && <div className="prose prose-sm mt-4 max-w-none" dangerouslySetInnerHTML={{ __html: safeHtml(current.content) }} />}
        </section>
      )}

      {history.length > 0 && (
        <section id="amendments" aria-labelledby="bylaws-history">
          <h2 id="bylaws-history" className="text-lg font-bold text-ink">Amendments, newest first</h2>
          <p className="mt-1 text-sm text-muted-foreground">Changes made to the bylaws after they were adopted. The current bylaws above are the version to follow.</p>
          <ul className="mt-3 space-y-2">
            {history.map((doc) => (
              <li key={doc.id} data-heritage={hook('card')} className="rounded-xl border bg-card shadow-sm">
                <details>
                  <summary className="flex min-h-11 cursor-pointer items-center px-4 py-2 font-semibold text-ink">{doc.title}</summary>
                  <div className="px-4 pb-4">
                    {doc.content
                      ? <div className="prose prose-sm max-w-none" dangerouslySetInnerHTML={{ __html: safeHtml(doc.content) }} />
                      : doc.file_url
                        ? <a href={doc.file_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm underline">Open the file<span className="sr-only"> (opens in a new tab)</span></a>
                        : <p className="text-sm text-muted-foreground">No text is posted for this amendment.</p>}
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!current && history.length === 0 && <p className="text-sm text-muted-foreground">The bylaws are not posted here yet.</p>}
    </div>
  )
}
