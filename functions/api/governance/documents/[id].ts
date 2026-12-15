import type { Env } from '../../../types'
import { jsonResponse } from '../../../utils/response'
import { requireGovernanceEditor, isResponse } from '../../../utils/auth'
import { recordAdminAction } from '../../../utils/admin/audit'
import { FILE_URL_REFUSAL, validFileUrl } from '../../../utils/governanceFileUrl'
import { CONTENT_REFUSAL, sanitizeDocumentHtml } from '../../../utils/richText'

interface GovernanceDocumentBody {
  category?: string
  title?: string
  content?: string | null
  filename?: string | null
  file_url?: string | null
  doc_date?: string | null
  year?: number | null
}

export const onRequestPut: PagesFunction<Env> = async (ctx) => {
  const auth = await requireGovernanceEditor(ctx.request, ctx.env)
  if (isResponse(auth)) return auth
  const { id } = ctx.params as { id: string }
  const body = (await ctx.request.json()) as GovernanceDocumentBody
  if (!body?.category?.trim() || !body?.title?.trim()) {
    return jsonResponse({ error: 'category and title are required' }, 400)
  }
  let content: string | null = null
  if (body.content != null && body.content !== '') {
    if (typeof body.content !== 'string') return jsonResponse({ error: 'content must be text' }, 400)
    content = await sanitizeDocumentHtml(body.content)
    if (content === null) return jsonResponse({ error: CONTENT_REFUSAL }, 400)
  }
  // A new file address must be a plain https one; the address a document already has is kept as it is.
  const fileUrl = typeof body.file_url === 'string' ? body.file_url.trim() : ''
  if (body.file_url != null && body.file_url !== '' && typeof body.file_url !== 'string') return jsonResponse({ error: FILE_URL_REFUSAL }, 400)
  if (fileUrl && !validFileUrl(fileUrl)) {
    const kept = await ctx.env.DB.prepare('SELECT file_url FROM governance_documents WHERE id = ?').bind(id).first<{ file_url: string | null }>()
    if (kept?.file_url !== fileUrl) return jsonResponse({ error: FILE_URL_REFUSAL }, 400)
  }
  await ctx.env.DB.prepare(
    'UPDATE governance_documents SET category = ?, title = ?, content = ?, filename = ?, file_url = ?, doc_date = ?, year = ? WHERE id = ?'
  ).bind(body.category, body.title, content || null, body.filename || null, fileUrl || null, body.doc_date || null, body.year || null, id).run()
  const doc = await ctx.env.DB.prepare('SELECT * FROM governance_documents WHERE id = ?').bind(id).first()
  if (!doc) return jsonResponse({ error: 'Not found' }, 404)
  await recordAdminAction(ctx.env.DB, auth.member, {
    action: 'document_edit',
    targetLabel: `"${body.title.trim()}"`,
    detail: { id, category: body.category },
  })
  return jsonResponse({ document: doc })
}

export const onRequestDelete: PagesFunction<Env> = async (ctx) => {
  const auth = await requireGovernanceEditor(ctx.request, ctx.env)
  if (isResponse(auth)) return auth
  const { id } = ctx.params as { id: string }
  const doc = await ctx.env.DB.prepare('SELECT title, category FROM governance_documents WHERE id = ?')
    .bind(id).first<{ title: string; category: string }>()
  await ctx.env.DB.prepare('DELETE FROM governance_documents WHERE id = ?').bind(id).run()
  if (doc) {
    await recordAdminAction(ctx.env.DB, auth.member, {
      action: 'document_remove',
      targetLabel: `"${doc.title}"`,
      detail: { id, category: doc.category },
    })
  }
  return jsonResponse({ deleted: true })
}