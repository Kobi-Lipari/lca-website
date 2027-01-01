// src/areas/governance/components/GovernanceDocuments.tsx
import { Fragment, lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Plus, Trash2, Upload, FileText, Pencil, ChevronDown } from 'lucide-react'
import { LoadNotice } from '@/components/LoadNotice'
import { DocRow } from '@/areas/governance/components/GovLayout'
import { ThemeScope } from '@/components/ThemeScope'
import { useHeritageHook } from '@/contexts/heritage-layout'
import { FEATURES } from '@/lib/features'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import {
  adminCreateGovernanceDocument,
  adminUpdateGovernanceDocument,
  adminDeleteGovernanceDocument,
  getGovernanceDocuments,
  type ApiGovernanceDocument,
} from '@/lib/api'
import { ACCEPTED_UPLOAD_TYPES, stripDocumentExtension } from '@/lib/documentUpload'
import { GOLD_BUTTON as GOLD } from '@/lib/brand'
import { formatDate } from '@/lib/format'
import { previewSnippet } from '@/areas/governance/previewText'
import { yearOf, yearsWords } from '@/areas/governance/governanceYears'
import { safeHtml } from '@/lib/safeHtml'
import { LoadingList } from '@/components/layout/LoadingRows'

/**
 * The editor is admin-only, and TipTap is not small.
 *
 * This component renders on /governance/bylaws and /governance/minutes,
 * which are public pages — a visitor reading the bylaws was downloading the
 * whole editor to render a read-only list. Loading it with the add/edit form
 * keeps it off that path entirely.
 */
const RichTextEditor = lazy(() =>
  import('@/areas/governance/components/RichTextEditor').then((m) => ({ default: m.RichTextEditor })),
)

/** RichTextEditor with its own loading boundary, so the two call sites below
 *  don't each need to think about one. */
function LazyEditor(props: { content: string; onChange: (html: string) => void }) {
  return (
    <Suspense
      fallback={
        <div className="rounded-md border px-3 py-2 text-sm text-muted-foreground">
          Loading editor…
        </div>
      }
    >
      <RichTextEditor {...props} />
    </Suspense>
  )
}

/**
 * The add and edit card in the base look. With themeHeritage on, the
 * heritage pages (Bylaws and Minutes) draw this list in the heritage look,
 * so the card, its fields and the editor sit in a base scope
 * (data-theme="", the one nesting the looks allow), which puts the base
 * look back; the scope adds no box (display: contents), so nothing moves.
 * With the switch off nothing wraps the card. The list of documents stays
 * in the look of the page.
 */
function BaseLook({ children }: { children: ReactNode }) {
  return FEATURES.themeHeritage ? <ThemeScope scope="base">{children}</ThemeScope> : <>{children}</>
}

const emptyForm = { title: '', content: '', doc_date: '', year: '', filename: '', file_url: '' }

/**
 * One document. On Minutes (the accordion) the title is the one control and
 * opens the whole document under it, its chevron turning; closed, it shows
 * the first lines as plain words. On Bylaws (the preview) the title is a
 * plain heading, the first lines show in full contrast as plain words, and
 * Read more is the one control that opens the document; no chevron, so
 * nothing else on the card does the same thing (decision 119).
 */
function DocumentCard({
  doc,
  isAdmin,
  layout,
  onEdit,
  onDelete,
}: {
  doc: ApiGovernanceDocument
  isAdmin: boolean
  layout: 'accordion' | 'preview'
  onEdit: () => void
  onDelete: () => void
}) {
  const [expanded, setExpanded] = useState(false)
  const hook = useHeritageHook()
  const bodyId = `governance-doc-${doc.id}`
  const snippet = doc.content ? previewSnippet(doc.content) : ''
  const date = doc.doc_date && <p className={`${FEATURES.newAbout ? 'text-sm' : 'text-xs'} text-muted-foreground`}>{formatDate(doc.doc_date, { year: true })}</p>

  return (
    <div data-heritage={hook('card')} className="rounded-xl border bg-card shadow-sm overflow-hidden">
      {/* The open and close button and an admin's Edit and Delete sit side by side, so no button holds another. */}
      <div className="flex w-full items-start justify-between gap-2 px-4 pt-3 pb-2">
        {layout === 'accordion' ? (
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            aria-expanded={expanded}
            aria-controls={bodyId}
            className={`min-w-0 flex-1 text-left${FEATURES.governanceTidy ? ' min-h-11' : ''}`}
          >
            <div className="flex items-center gap-2">
              <h4 className="font-semibold text-ink">{doc.title}</h4>
              <ChevronDown aria-hidden className={`size-4 flex-shrink-0 text-muted-foreground transition-transform ${expanded ? 'rotate-180' : ''}`} />
            </div>
            {date}
            {!expanded && snippet && (
              <p className="mt-1 text-sm text-muted-foreground line-clamp-2">{snippet}</p>
            )}
          </button>
        ) : (
          <div className="min-w-0 flex-1">
            <h4 className="font-semibold text-ink">{doc.title}</h4>
            {date}
          </div>
        )}
        {isAdmin && (
          <div className="flex flex-shrink-0 items-center gap-1">
            <button type="button" onClick={onEdit} aria-label={`Edit ${doc.title}`} className="inline-flex min-h-11 min-w-11 items-center justify-center p-1 text-muted-foreground hover:text-ink">
              <Pencil className="size-3.5" />
            </button>
            <button type="button" onClick={onDelete} aria-label={`Delete ${doc.title}`} className="inline-flex min-h-11 min-w-11 items-center justify-center p-1 text-muted-foreground hover:text-destructive">
              <Trash2 className="size-3.5" />
            </button>
          </div>
        )}
      </div>

      {layout === 'accordion' ? (
        <div id={bodyId} hidden={!expanded} className="px-4 pb-4 pt-1">
          {expanded && (doc.content ? (
            <div className="prose prose-sm max-w-none" dangerouslySetInnerHTML={{ __html: safeHtml(doc.content) }} />
          ) : (
            <div className="flex items-center gap-2 text-sm">
              <FileText className="size-3.5 text-muted-foreground" />
              <DocRow title="" filename={doc.filename} file_url={doc.file_url} />
            </div>
          ))}
        </div>
      ) : (
        <div className="px-4 pb-4 pt-1">
          {doc.content ? (
            <div id={bodyId}>
              {expanded ? (
                <div className="prose prose-sm max-w-none" dangerouslySetInnerHTML={{ __html: safeHtml(doc.content) }} />
              ) : (
                <p className="text-sm leading-relaxed text-foreground line-clamp-4">{snippet}</p>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 text-sm">
              <FileText className="size-3.5 text-muted-foreground" />
              <DocRow title="" filename={doc.filename} file_url={doc.file_url} />
            </div>
          )}
          {doc.content && (
            <button
              type="button"
              onClick={() => setExpanded((e) => !e)}
              aria-expanded={expanded}
              aria-controls={bodyId}
              className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-ink underline underline-offset-2"
            >
              {expanded ? 'Show less' : 'Read more'}
              <span className="sr-only">: {doc.title}</span>
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * The years between two neighboring documents that no document in the list covers, as one plain line (the Minutes list
 * puts it where those years would be). Read from the documents' own years; nothing is said when no year is missing.
 */
function YearsNotPosted({ docs, from, to }: { docs: readonly ApiGovernanceDocument[]; from: ApiGovernanceDocument; to: ApiGovernanceDocument }) {
  const a = yearOf(from)
  const b = yearOf(to)
  if (a === null || b === null) return null
  const have = new Set(docs.map(yearOf))
  const missing: number[] = []
  for (let y = Math.min(a, b) + 1; y < Math.max(a, b); y++) if (!have.has(y)) missing.push(y)
  if (missing.length === 0) return null
  return <p data-slot="missing-years" className="rounded-md border border-border bg-card p-3 text-sm text-ink">Minutes for these years are not posted here: {yearsWords(missing)}.</p>
}

export function GovernanceDocuments({
  category,
  title,
  isAdmin,
  layout = 'accordion',
  onCount,
  gaps = false,
  onChanged,
}: {
  category: ApiGovernanceDocument['category']
  title: string
  isAdmin: boolean
  layout?: 'accordion' | 'preview'
  /** Says, in the list, where years have no document: one plain line between the two documents it falls between. */
  gaps?: boolean
  /** Told how many documents the list holds once it has loaded, and again whenever that changes. */
  onCount?: (count: number) => void
  /** Told once a document has been added, changed or deleted here. */
  onChanged?: () => void
}) {
  const [docs, setDocs] = useState<ApiGovernanceDocument[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [adding, setAdding] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [parsing, setParsing] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [form, setForm] = useState(emptyForm)
  const hook = useHeritageHook()

  useEffect(() => {
    getGovernanceDocuments(category)
      .then((found) => { setDocs(found); setFailed(false) })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false))
  }, [category, attempt])

  function startAdd() {
    setForm(emptyForm)
    setEditingId(null)
    setAdding(true)
  }

  function startEdit(doc: ApiGovernanceDocument) {
    setForm({
      title: doc.title,
      content: doc.content || '',
      doc_date: doc.doc_date || '',
      year: doc.year ? String(doc.year) : '',
      // A document's file is kept when it is edited, as it always should have been.
      filename: doc.filename || '',
      file_url: doc.file_url || '',
    })
    setEditingId(doc.id)
    setAdding(true)
  }

  function cancelForm() {
    setAdding(false)
    setEditingId(null)
    setForm(emptyForm)
  }

  async function handleFile(file: File) {
    setParsing(true)
    try {
      // Loaded here rather than at module scope: the parser is mammoth plus
      // pdfjs, and nobody who is only reading these pages should pay for it.
      // "Reading file…" is already showing by the time this resolves.
      const { parseFileToHtml } = await import('@/lib/parseDocumentFile')
      const html = await parseFileToHtml(file)
      setForm((p) => ({
        ...p,
        content: html,
        title: p.title || stripDocumentExtension(file.name),
      }))
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not read that file.')
    } finally {
      setParsing(false)
    }
  }

  async function handleSave() {
    if (form.file_url.trim() && !/^https:\/\/\S+$/i.test(form.file_url.trim())) {
      alert('PDF address must start with https:// and have no spaces.')
      return
    }
    setSaving(true)
    try {
      const payload = {
        category,
        title: form.title,
        content: form.content || null,
        filename: form.file_url.trim() ? form.filename || null : null,
        file_url: form.file_url.trim() || null,
        doc_date: form.doc_date || null,
        year: form.year ? Number(form.year) : null,
      }

      if (editingId) {
        const updated = await adminUpdateGovernanceDocument(editingId, payload)
        setDocs((prev) => prev.map((d) => (d.id === editingId ? updated : d)))
      } else {
        const created = await adminCreateGovernanceDocument(payload)
        setDocs((prev) => [created, ...prev])
      }

      cancelForm()
      onChanged?.()
    } catch (err) {
      console.error('Failed to save document:', err)
      alert(err instanceof Error ? err.message : 'Failed to save document.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Delete this document? This cannot be undone.')) return
    await adminDeleteGovernanceDocument(id)
    setDocs((prev) => prev.filter((d) => d.id !== id))
    if (editingId === id) cancelForm()
    onChanged?.()
  }

  useEffect(() => {
    // A list that could not be read counts below zero: it is neither filled nor empty, and stays on the page.
    if (!loading) onCount?.(failed ? -1 : docs.length)
  }, [loading, failed, docs.length, onCount])

  if (loading) return <LoadingList words="Loading the documents…"><p className="text-sm text-muted-foreground">Loading…</p></LoadingList>

  if (failed) return (
    <div>
      <h3 className="mb-3 text-base font-semibold text-ink">{title}</h3>
      <LoadNotice alert words={`${title} could not be loaded. Check your connection and try again.`} onRetry={() => { setLoading(true); setAttempt((n) => n + 1) }} />
    </div>
  )

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-base font-semibold text-ink">{title}</h3>
        {isAdmin && !adding && (
          <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={startAdd}>
            <Plus className="mr-1.5 size-3.5" /> Add document
          </Button>
        )}
      </div>

      {adding && (
        <BaseLook>
          <div className="mb-4 rounded-xl border bg-card p-4 shadow-sm space-y-3">
            <p className="text-sm font-medium text-ink">{editingId ? 'Edit document' : 'Add document'}</p>

            <div className="grid gap-3 sm:grid-cols-2">
              <div><Label htmlFor={`${category}-doc-title`} className="text-xs">Title</Label><Input id={`${category}-doc-title`} className="mt-1 h-11 text-sm" value={form.title} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))} /></div>
              <div><Label htmlFor={`${category}-doc-date`} className="text-xs">Document date</Label><Input id={`${category}-doc-date`} type="date" className="mt-1 h-11 text-sm" value={form.doc_date} onChange={(e) => setForm((p) => ({ ...p, doc_date: e.target.value }))} /></div>
            </div>

            {FEATURES.governanceTidy && (
              <div>
                <Label htmlFor={`${category}-pdf-address`} className="text-xs">PDF address (optional, an https link to the PDF)</Label>
                <Input
                  id={`${category}-pdf-address`}
                  type="url"
                  inputMode="url"
                  maxLength={500}
                  className="mt-1 h-11 text-sm"
                  value={form.file_url}
                  onChange={(e) => setForm((p) => ({ ...p, file_url: e.target.value }))}
                />
                {category === 'bylaws' && <p className="mt-1 text-xs text-muted-foreground">On the current bylaws, this shows a download button. Leave it empty for none.</p>}
              </div>
            )}

            <Tabs defaultValue="write">
              <TabsList className="h-auto">
                <TabsTrigger value="write" className="min-h-11 underline-offset-4 data-[state=active]:underline">Write</TabsTrigger>
                <TabsTrigger value="upload" className="min-h-11 underline-offset-4 data-[state=active]:underline">Upload & convert</TabsTrigger>
              </TabsList>

              <TabsContent value="write" className="mt-3">
                <LazyEditor content={form.content} onChange={(html) => setForm((p) => ({ ...p, content: html }))} />
              </TabsContent>

              <TabsContent value="upload" className="mt-3 space-y-3">
                <div
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault()
                    setDragOver(false)
                    const file = e.dataTransfer.files[0]
                    if (file) handleFile(file)
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-md border-2 border-dashed p-6 text-center text-sm transition-colors ${
                    dragOver ? 'border-lca-gold bg-lca-gold/5' : 'border-muted-foreground/30'
                  }`}
                >
                  <Upload className="size-5 text-muted-foreground" />
                  <p className="text-muted-foreground">
                    {parsing ? 'Reading file…' : 'Drag a .docx or .pdf here, or click to browse'}
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={ACCEPTED_UPLOAD_TYPES}
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) handleFile(file)
                      e.target.value = ''
                    }}
                  />
                </div>

                {form.content && (
                  <div>
                    <Label className="text-xs">Review & edit before saving</Label>
                    <div className="mt-1">
                      <LazyEditor content={form.content} onChange={(html) => setForm((p) => ({ ...p, content: html }))} />
                    </div>
                  </div>
                )}
              </TabsContent>
            </Tabs>

            {(!form.title || !form.content) && (
              <p id={`${category}-doc-missing`} className="text-xs text-ink">
                To save, add {!form.title && !form.content ? 'a title and the text' : !form.title ? 'a title' : 'the text'}.
              </p>
            )}

            <div className="flex gap-2">
              <Button type="button" aria-describedby={!form.title || !form.content ? `${category}-doc-missing` : undefined} className={`${GOLD} min-h-11`} size="sm" onClick={handleSave} disabled={saving || !form.title || !form.content}>
                {editingId ? 'Save changes' : 'Save'}
              </Button>
              <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={cancelForm}>Cancel</Button>
            </div>
          </div>
        </BaseLook>
      )}

      <div className="space-y-3">
        {docs.length === 0 ? (
          <div data-heritage={hook('card')} className="rounded-xl border bg-card px-4 py-3 shadow-sm">
            <p className="text-sm italic text-muted-foreground">No documents yet.</p>
          </div>
        ) : (
          docs.map((doc, i) => (
            <Fragment key={doc.id}>
              <DocumentCard
                doc={doc}
                isAdmin={isAdmin}
                layout={layout}
                onEdit={() => startEdit(doc)}
                onDelete={() => handleDelete(doc.id)}
              />
              {gaps && i + 1 < docs.length && <YearsNotPosted docs={docs} from={doc} to={docs[i + 1]} />}
            </Fragment>
          ))
        )}
      </div>
    </div>
  )
}

/** One list of documents on a page that holds several. */
export interface GovernanceSection {
  category: ApiGovernanceDocument['category']
  title: string
  /** Say, between the two documents it falls between, which years have none. */
  gaps?: boolean
}

/**
 * Several lists of documents on one page, in the order given, except that a
 * list with no documents never opens the page above one that has some
 * (decision 119). For a visitor an empty list is left out whenever another
 * list has documents; an admin, who may add to it, still sees it, after the
 * filled lists. When every list is empty each shows its own "No documents
 * yet." The lists load together, under one "Loading…", so they never jump
 * into their places. `between` is drawn between two lists that both show.
 */
export function GovernanceSections({
  sections,
  isAdmin,
  layout,
  between,
  idOf,
  hideEmpty = false,
  onCounts,
  onChanged,
}: {
  sections: readonly GovernanceSection[]
  isAdmin: boolean
  layout?: 'accordion' | 'preview'
  between?: ReactNode
  /** The id each list's box carries, so a contents rail can link to it. */
  idOf?: (category: GovernanceSection['category']) => string
  /** Leave out a list with nothing in it, even when no list has anything. An admin still sees it, to add to it. */
  hideEmpty?: boolean
  /** Told each list's count as it is read; below zero for one that could not be read. */
  onCounts?: (counts: Partial<Record<string, number>>) => void
  /** Told once a document in any of the lists has been added, changed or deleted. */
  onChanged?: () => void
}) {
  const [counts, setCounts] = useState<Partial<Record<string, number>>>({})
  const report = useCallback((category: string, count: number) => {
    setCounts((prev) => (prev[category] === count ? prev : { ...prev, [category]: count }))
  }, [])
  const loaded = sections.every((section) => counts[section.category] !== undefined)
  const anyFilled = sections.some((section) => (counts[section.category] ?? 0) > 0)
  const filled = (section: GovernanceSection) => (counts[section.category] ?? 0) > 0
  const ordered = loaded ? [...sections.filter(filled), ...sections.filter((section) => !filled(section))] : sections
  const shown = (section: GovernanceSection) => !loaded || filled(section) || (counts[section.category] ?? 0) < 0 || isAdmin || (!anyFilled && !hideEmpty)
  useEffect(() => { onCounts?.(counts) }, [counts, onCounts])

  // A link to one list (#treasurer) or to a part of the page lands on it: the browser cannot, while the lists are loading.
  useEffect(() => {
    if (!loaded || !idOf || !window.location.hash) return
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView?.()
  }, [loaded, idOf])

  const visible = ordered.filter(shown)
  return (
    <>
      {!loaded && <LoadingList words="Loading the documents…"><p className="text-sm text-muted-foreground">Loading…</p></LoadingList>}
      {ordered.map((section) => {
        const at = visible.indexOf(section)
        return (
          <Fragment key={section.category}>
            {loaded && at > 0 && between}
            <div id={idOf?.(section.category)} hidden={!loaded || !shown(section)}>
              <SectionCounter section={section} isAdmin={isAdmin} layout={layout} report={report} onChanged={onChanged} />
            </div>
          </Fragment>
        )
      })}
    </>
  )
}

/** One list, telling GovernanceSections its count under its own category. */
function SectionCounter({ section, isAdmin, layout, report, onChanged }: {
  section: GovernanceSection
  isAdmin: boolean
  layout?: 'accordion' | 'preview'
  report: (category: string, count: number) => void
  onChanged?: () => void
}) {
  const onCount = useCallback((count: number) => report(section.category, count), [report, section.category])
  return <GovernanceDocuments category={section.category} title={section.title} isAdmin={isAdmin} layout={layout} onCount={onCount} gaps={section.gaps} onChanged={onChanged} />
}
