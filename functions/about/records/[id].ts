// functions/about/records/[id].ts
//
// Serves the app's shell for one record of the association
// (/about/records/:id) with the record's own title, description, canonical
// link and share tags in its head. The description is the record's own first
// words. An id that is no record answers 404 with the shell, whose page says
// so. The bylaws in force are read at /about/bylaws, so their canonical link
// is there. Reads the records, no cookie and no sign-in; anything that goes
// wrong gives the plain shell.
import type { Env } from '../../types'
import { clip, withLinkPreview } from '../../utils/events/linkPreview'
import { shellForPage, withoutShellValidators } from '../../utils/pageShell'
import { currentBylaws, recordKind, recordPath, type RecordDoc } from '../../../domain/governance/records'
import { PAGES } from '../../../src/lib/pageNames'

/** The words of the stored markup, for a description. */
function plainWords(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const shell = await shellForPage(context)
  try {
    if (!shell.ok || !(shell.headers.get('Content-Type') ?? '').includes('text/html')) return shell
    const { results } = await context.env.DB.prepare('SELECT id, category, title, doc_date, year FROM governance_documents').all<RecordDoc>()
    const doc = results.find((d) => d.id === context.params.id)
    if (!doc || recordKind(doc) === null) {
      const missing = withoutShellValidators(new Response(shell.body, { status: 404, headers: shell.headers }))
      missing.headers.set('Cache-Control', 'no-store')
      missing.headers.set('X-Robots-Tag', 'noindex')
      return missing
    }
    const row = await context.env.DB.prepare('SELECT content FROM governance_documents WHERE id = ?').bind(doc.id).first<{ content: string | null }>()
    const words = plainWords(row?.content ?? '')
    const pageRequest = new Request(new URL(recordPath(doc, currentBylaws(results)), context.request.url))
    return withoutShellValidators(withLinkPreview(shell, { title: doc.title, description: words ? clip(words, 155) : PAGES.records.description }, context.env, pageRequest))
  } catch (err) {
    console.error('record page head failed', err)
    return shell
  }
}
