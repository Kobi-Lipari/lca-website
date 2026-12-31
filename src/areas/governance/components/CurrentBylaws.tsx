// src/areas/governance/components/CurrentBylaws.tsx
//
// The top of the Bylaws page (governanceTidy): "Current bylaws, adopted <year>" as one document with a download, then
// the amendments as history. Which document is current, and its year, come from the documents themselves
// (governanceYears.ts); with no year in the data the heading says only "Current bylaws". The download is the
// document's own PDF and shows only when it has one.
import { useEffect, useMemo, useState } from 'react'
import { Download, ExternalLink } from 'lucide-react'
import { LoadNotice } from '@/components/LoadNotice'
import { getGovernanceDocuments, type ApiGovernanceDocument } from '@/lib/api'
import { withArticleHeadings, type Article } from '@/areas/governance/articleHeadings'
import { splitBylaws, yearOf } from '@/areas/governance/governanceYears'
import { useHeritageHook } from '@/contexts/heritage-layout'
import { safeHtml } from '@/lib/safeHtml'

/** The current bylaws' PDF: the document's own file, when it has one at a plain https address. No file, no download. */
function pdfOf(doc: ApiGovernanceDocument): string | null {
  return doc.file_url && /^https:\/\/\S+$/i.test(doc.file_url) ? doc.file_url : null
}

export function CurrentBylaws({ onArticles }: {
  /** Told the articles of the current bylaws once they are drawn, for the contents. */
  onArticles?: (articles: Article[]) => void
}) {
  const hook = useHeritageHook()
  const [state, setState] = useState<{ current: ApiGovernanceDocument | null; history: ApiGovernanceDocument[] } | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let live = true
    Promise.all([getGovernanceDocuments('bylaws'), getGovernanceDocuments('amendments')]).then(
      ([bylaws, amendments]) => { if (live) setState(splitBylaws(bylaws, amendments)) },
      () => { if (live) setFailed(true) },
    )
    return () => { live = false }
  }, [attempt])

  const content = state?.current?.content
  const text = useMemo(() => (content ? withArticleHeadings(safeHtml(content)) : null), [content])
  useEffect(() => { if (text) onArticles?.(text.articles) }, [text, onArticles])

  if (failed) return <LoadNotice alert words="The bylaws could not be loaded. Check your connection and try again." onRetry={() => { setFailed(false); setAttempt((n) => n + 1) }} />

  if (state === null) return <p role="status" className="min-h-6 text-sm text-muted-foreground">Loading…</p>
  const { current, history } = state
  const year = current ? yearOf(current) : null
  const pdf = current ? pdfOf(current) : null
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
          {pdf && (
            <a
              href={pdf}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-md border border-border px-4 text-sm font-medium text-ink hover:bg-muted/30"
            >
              <Download className="size-4" aria-hidden="true" />
              Download the bylaws (PDF)
              <ExternalLink className="size-3.5" aria-hidden="true" />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
          {current.content && <p className="mt-4 text-sm text-muted-foreground" data-slot="bylaws-initials">Where the bylaws name the national federation by its older initials, they mean US Chess.</p>}
          {current.content && <div className="prose prose-sm mt-3 max-w-none" dangerouslySetInnerHTML={{ __html: text?.html ?? '' }} />}
        </section>
      )}

      {history.length > 0 && (
        <section id="amendments" aria-labelledby="bylaws-history">
          <h2 id="bylaws-history" className="text-lg font-bold text-ink">Resolutions passed at membership meetings, by year</h2>
          <p className="mt-1 text-sm text-muted-foreground">Newest first, including items from before the current bylaws. The current bylaws above are the version to follow.</p>
          <ul className="mt-3 space-y-2">
            {history.map((doc) => (
              <li key={doc.id} data-heritage={hook('card')} className="rounded-xl border bg-card shadow-sm">
                <details className="group">
                  <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 px-4 py-2 font-semibold text-ink"><span>{doc.title}</span><span aria-hidden="true" data-open-mark="" className="text-muted-foreground group-open:rotate-45">+</span></summary>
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
