// src/areas/admin/components/PostsPanel.tsx
//
// Admin panel → Communications → News posts. Write, edit, pin, publish and
// unpublish LCA announcements. Published posts appear on the News page and
// get their own page (/news/<slug>) with a proper Facebook link preview.
// Admin passes viewOnly false for the holder of the Media manager seat while
// mailTools is on, who writes posts whatever their role; left out, the
// member's role decides, as before.
//
// Each post has a last day to show on the public lists ("Show until",
// migration 0110), left empty for 30 days after its date. The list says
// "Expired" in words beside a published post the lists no longer show, and
// the day it shows until beside one they still do.
import { PinnedNote } from '@/components/PinnedNote'
import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { ExternalLink, ImagePlus, Pin, Plus, Share2, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RichTextEditor } from '@/areas/governance'
import { NewsMirrorPanel } from '@/areas/admin/components/NewsMirrorPanel'
import { useAuth } from '@/contexts/auth-context'
import { FEATURES } from '@/lib/features'
import { ConfirmDialog } from '@/areas/admin/components/ConfirmDialog'
import {
  adminCreatePost,
  adminDeletePost,
  adminGetPost,
  adminGetPosts,
  adminRemovePostImage,
  adminUpdatePost,
  adminUploadPostImage,
  type ApiPost,
} from '@/lib/api'
import { downscaleImage } from '@/lib/resizeImage'
import { formatPostDayDate } from '@/lib/posts'
import { cn } from '@/lib/utils'
import { ADMIN_SCROLL, PHONE_FLOWS, GOLD_BUTTON as GOLD } from '@/lib/brand'
import { useOpenInView } from '@/hooks/useOpenInView'
import { ViewOnlyFieldset, ViewOnlyNote } from '@/lib/viewOnly'
import { useViewOnly } from '@/hooks/useViewOnly'
import { PageHelp } from '@/areas/admin/components/PageHelp'

const SITE = 'https://www.louisianachess.org'

interface Draft {
  title: string
  summary: string
  bodyHtml: string
  linkUrl: string
  linkLabel: string
  pinned: boolean
  publishedAt: string
  activeUntil: string
}

/** A post not yet saved: what a new one starts as, with no row on the server. */
const UNSAVED: ApiPost = {
  id: '', slug: '', title: 'Untitled announcement', summary: '', body_html: '', image_url: null, link_url: null, link_label: null,
  status: 'draft', pinned: 0, published_at: null, active_until: null,
} as unknown as ApiPost

function toDraft(p: ApiPost): Draft {
  return {
    title: p.title,
    summary: p.summary,
    bodyHtml: p.body_html ?? '',
    linkUrl: p.link_url ?? '',
    linkLabel: p.link_label ?? '',
    pinned: p.pinned === 1,
    publishedAt: p.published_at ?? '',
    activeUntil: p.active_until ?? '',
  }
}

/** A published post's showing on the lists, in words: "Expired", or the day it shows until. Nothing for a draft. */
function showingWords(p: ApiPost): string | null {
  if (p.status !== 'published') return null
  if (p.expired) return 'Expired'
  return p.active_until ? `Shows until ${formatPostDayDate(p.active_until)}` : null
}

const loadError = (err: unknown) => (err instanceof Error ? err.message : 'Failed to load posts')

/** With orgNews off the association's own posts are not shown to the public: Admin says so where they are written. */
function NotShownNote({ className }: { className?: string }) {
  if (FEATURES.orgNews) return null
  return (
    <p role="note" className={cn('rounded-lg border border-hairline bg-surface-2 px-3 py-2 text-sm text-ink', className)}>
      Posts written here are not shown on the public site right now. You can still write, edit and publish them.
    </p>
  )
}

export function PostsPanel({ viewOnly: given }: { viewOnly?: boolean } = {}) {
  const byRole = useViewOnly()
  const viewOnly = given ?? byRole
  const { role } = useAuth()
  const [posts, setPosts] = useState<ApiPost[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<ApiPost | null>(null)
  // Counts the editors opened, so one stays as it is when its new post first gets an id.
  const [session, setSession] = useState(0)

  async function refresh() {
    try {
      setPosts(await adminGetPosts())
    } catch (err) {
      setError(loadError(err))
    }
  }

  // The first load. The list is set when the request answers, not while the
  // effect runs.
  useEffect(() => {
    adminGetPosts()
      .then(setPosts)
      .catch((err) => setError(loadError(err)))
  }, [])

  async function openPost(p: ApiPost) {
    setError(null)
    try {
      setEditing(await adminGetPost(p.id))
      setSession((n) => n + 1)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open post')
    }
  }

  function newPost() {
    setError(null)
    setEditing(UNSAVED)
    setSession((n) => n + 1)
  }

  if (editing && viewOnly) {
    return (
      <div>
        <Button type="button" variant="outline" size="sm" className="mb-4" onClick={() => { setEditing(null); refresh() }}>
          Back to posts
        </Button>
        <ViewOnlyNote />
        <ViewOnlyFieldset>
          <PostEditor key={editing.id} post={editing} onClose={() => setEditing(null)} onSaved={() => {}} />
        </ViewOnlyFieldset>
      </div>
    )
  }

  if (editing) {
    return (
      <PostEditor
        key={session}
        post={editing}
        onClose={() => { setEditing(null); refresh() }}
        onSaved={(p) => { setEditing(p); refresh() }}
      />
    )
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-ink">News posts</h2>
          <PageHelp id="news" fallback={(
            <p className="mt-0.5 text-sm text-muted-foreground">
              {FEATURES.orgNews ? 'LCA announcements on the News page. Each post has its own page you can share to Facebook.' : 'LCA announcements, written here.'}
            </p>
          )} />
        </div>
        {!viewOnly && (
          <Button type="button" size="sm" className={cn(GOLD, 'min-h-11')} onClick={newPost}>
            <Plus className="mr-1.5 size-3.5" /> New post
          </Button>
        )}
      </div>
      <NotShownNote className="mb-4" />
      {error && <PinnedNote><p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p></PinnedNote>}

      {/* The LCA Facebook page's posts: Promote to story and Hide, for LCA admins (WS10). */}
      {FEATURES.newNews && <NewsMirrorPanel canEdit={role === 'lca_admin'} />}

      {posts === null ? (
        <p className="text-muted-foreground" role="status">Loading…</p>
      ) : posts.length === 0 ? (
        <p className="rounded-xl border border-dashed px-6 py-10 text-center text-sm text-muted-foreground">No posts yet.</p>
      ) : (
        <ul className={`${ADMIN_SCROLL} ${PHONE_FLOWS} divide-y rounded-xl border bg-card shadow-sm`}>
          {posts.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => openPost(p)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/30">
                {p.image_url
                  ? <img src={p.image_url} alt="" className="size-12 flex-shrink-0 rounded-md border object-cover" />
                  : <span className="size-12 flex-shrink-0 rounded-md border bg-muted/40" />}
                <span className="min-w-0 flex-1">
                  <span className="flex items-start gap-1.5 font-medium text-ink">
                    {p.pinned === 1 && <Pin className="mt-1 size-3.5 flex-shrink-0 text-gold-ink" aria-label="Pinned" />}
                    <span className="line-clamp-3 min-w-0 break-words">{p.title}</span>
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {p.status === 'published' ? formatPostDayDate(p.published_at) : 'Draft'}
                    {p.status === 'published' && !p.expired && p.active_until ? ` · ${showingWords(p)}` : ''}
                    {p.summary ? ` · ${p.summary}` : ''}
                  </span>
                </span>
                {p.status === 'published' && p.expired && (
                  <span className="flex-shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium text-ink">Expired</span>
                )}
                <span className={cn('flex-shrink-0 rounded-full px-2 py-0.5 text-xs font-medium',
                  p.status === 'published' ? 'bg-ok-100 text-ok' : 'bg-muted text-muted-foreground')}>
                  {p.status === 'published' ? 'Published' : 'Draft'}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function PostEditor({ post, onClose, onSaved }: {
  post: ApiPost
  onClose: () => void
  onSaved: (p: ApiPost) => void
}) {
  const [draft, setDraft] = useState<Draft>(() => toDraft(post))
  const [saved, setSaved] = useState<Draft>(() => toDraft(post))
  const [imageUrl, setImageUrl] = useState(post.image_url)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  // Empty until a new post is first saved.
  const postId = useRef(post.id)

  /** The post's id, making the post first when it has none. */
  async function ensureSaved(): Promise<string> {
    if (!postId.current) {
      const created = await adminCreatePost({ title: draft.title })
      postId.current = created.id
      onSaved(created)
    }
    return postId.current
  }

  const published = post.status === 'published'
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved)
  const publicUrl = `${SITE}/news/${post.slug}`
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }))

  async function save(status?: 'draft' | 'published') {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const id = await ensureSaved()
      const updated = await adminUpdatePost(id, {
        title: draft.title,
        summary: draft.summary,
        bodyHtml: draft.bodyHtml,
        linkUrl: draft.linkUrl || null,
        linkLabel: draft.linkLabel || null,
        pinned: draft.pinned,
        publishedAt: draft.publishedAt || null,
        activeUntil: draft.activeUntil || null,
        ...(status ? { status } : {}),
      })
      const next = toDraft(updated)
      setSaved(next)
      setDraft(next)
      setNotice(status === 'published' ? 'Published.' : status === 'draft' ? 'Moved back to drafts.' : 'Saved.')
      onSaved(updated)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save')
    } finally {
      setBusy(false)
    }
  }

  async function handleImage(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) { setError('Please choose an image file'); return }
    setBusy(true)
    setError(null)
    try {
      const blob = await downscaleImage(file, 1600, 0.85)
      const { imageUrl: url } = await adminUploadPostImage(await ensureSaved(), blob)
      setImageUrl(url)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setBusy(false)
    }
  }

  async function removeImage() {
    setBusy(true)
    try {
      await adminRemovePostImage(post.id)
      setImageUrl(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove the picture')
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete() {
    setConfirmDelete(false)
    setBusy(true)
    try {
      await adminDeletePost(post.id)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed')
      setBusy(false)
    }
  }

  // The list it takes the place of may have been scrolled a long way down, so the editor is brought up to its start.
  const top = useRef<HTMLDivElement>(null)
  useOpenInView(post.id || 'new', 0, top, top)

  return (
    <div ref={top} tabIndex={-1} className="scroll-mt-[var(--header-h,0px)] outline-none">
      {confirmDelete && (
        <ConfirmDialog
          message={`Delete "${post.title}"? ${published ? 'It will disappear from the site, and links to it will stop working. ' : ''}This cannot be undone.`}
          onConfirm={handleDelete}
          onCancel={() => setConfirmDelete(false)}
        />
      )}

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={() => { if (!dirty || confirm('Discard unsaved changes?')) onClose() }}
          className="text-sm text-ink hover:underline">
          ← All posts
        </button>
        <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-medium',
          published ? 'bg-ok-100 text-ok' : 'bg-muted text-muted-foreground')}>
          {published ? 'Published' : 'Draft'}{dirty ? ' · unsaved changes' : ''}
        </span>
      </div>

      {error && <PinnedNote><p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p></PinnedNote>}
      {notice && !error && <PinnedNote><p role="status" className="rounded-lg border border-ok-200 bg-ok-50 px-3 py-2 text-sm text-ok">{notice}</p></PinnedNote>}

      <div className="space-y-5 rounded-xl border bg-card p-5 shadow-sm">
        <div className="space-y-1.5">
          <Label htmlFor="post-title">Title</Label>
          <Input id="post-title" maxLength={140} value={draft.title} onChange={(e) => set({ title: e.target.value })} />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="post-summary">Summary <span className="font-normal text-muted-foreground">(shown on the News page and in Facebook previews)</span></Label>
          <textarea id="post-summary" maxLength={400} rows={2}
            className="w-full rounded-md border bg-background px-3 py-2 text-sm"
            value={draft.summary} onChange={(e) => set({ summary: e.target.value })} />
        </div>

        <div className="space-y-1.5">
          <Label>Picture <span className="font-normal text-muted-foreground">(optional; a wide photo works best)</span></Label>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleImage} />
          {imageUrl ? (
            <div className="flex flex-wrap items-end gap-3">
              <img src={imageUrl} alt="" className="h-32 rounded-lg border object-cover" />
              <div className="flex gap-2">
                <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => fileRef.current?.click()}>Replace</Button>
                <Button type="button" variant="outline" size="sm" disabled={busy} onClick={removeImage}>Remove</Button>
              </div>
            </div>
          ) : (
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => fileRef.current?.click()}>
              <ImagePlus className="mr-1.5 size-4" /> Add a picture
            </Button>
          )}
        </div>

        <div className="space-y-1.5">
          <Label>Full post <span className="font-normal text-muted-foreground">(optional)</span></Label>
          <RichTextEditor content={draft.bodyHtml} onChange={(html) => set({ bodyHtml: html })} />
        </div>

        <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
          <div className="space-y-1.5">
            <Label htmlFor="post-link">Button link <span className="font-normal text-muted-foreground">(optional)</span></Label>
            <Input id="post-link" placeholder="/tournaments/state-championship or https://…" value={draft.linkUrl}
              onChange={(e) => set({ linkUrl: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="post-link-label">Button text</Label>
            <Input id="post-link-label" maxLength={40} placeholder="Learn more" value={draft.linkLabel}
              onChange={(e) => set({ linkLabel: e.target.value })} />
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-6">
          <div className="space-y-1.5">
            <Label htmlFor="post-date">Date shown</Label>
            <Input id="post-date" type="date" className="w-44" value={draft.publishedAt}
              onChange={(e) => set({ publishedAt: e.target.value })} />
          </div>
          <label className="flex cursor-pointer items-center gap-2 pb-2 text-sm">
            <input type="checkbox" className="size-4 accent-ink" checked={draft.pinned}
              onChange={(e) => set({ pinned: e.target.checked })} />
            Pin to the top of the News page
          </label>
        </div>
        {!published && <p className="-mt-2 text-xs text-muted-foreground">Leave the date empty to use the day you publish.</p>}

        <div className="space-y-1.5">
          <Label htmlFor="post-active-until">Show until</Label>
          <Input id="post-active-until" type="date" className="w-44" value={draft.activeUntil}
            aria-describedby="post-active-until-hint"
            onChange={(e) => set({ activeUntil: e.target.value })} />
          <p id="post-active-until-hint" className="text-xs text-muted-foreground">
            Leave empty to show for 30 days. After this day the post leaves the site's news lists; its own page and link keep working.
          </p>
          {published && post.expired && !dirty && (
            <p className="text-xs font-medium text-ink">Expired: this post no longer shows on the lists. Choose a later day to show it again.</p>
          )}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        {published ? (
          <>
            <Button type="button" className={GOLD} disabled={busy || !dirty} onClick={() => save()}>Save changes</Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => save('draft')}>Unpublish</Button>
            {FEATURES.orgNews && (
              <>
                <Button asChild variant="outline">
                  <a href={`/news/${post.slug}`} target="_blank" rel="noopener noreferrer"><ExternalLink className="mr-1.5 size-4" /> View</a>
                </Button>
                <Button asChild variant="outline">
                  <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(publicUrl)}`} target="_blank" rel="noopener noreferrer">
                    <Share2 className="mr-1.5 size-4" /> Share to Facebook
                  </a>
                </Button>
              </>
            )}
          </>
        ) : (
          <>
            <Button type="button" className={GOLD} disabled={busy} onClick={() => save('published')}>Publish</Button>
            <Button type="button" variant="outline" disabled={busy || (!dirty && !!post.id)} onClick={() => save()}>Save draft</Button>
          </>
        )}
        {post.id && <Button type="button" variant="ghost" className="ml-auto text-destructive hover:bg-destructive/10 hover:text-destructive"
          disabled={busy} onClick={() => setConfirmDelete(true)}>
          <Trash2 className="mr-1.5 size-4" /> Delete
        </Button>}
      </div>
      {published && FEATURES.orgNews && (
        <p className="mt-3 text-xs text-muted-foreground">
          Link: <span className="select-all font-mono">{publicUrl}</span>
        </p>
      )}
      <NotShownNote className="mt-4" />
    </div>
  )
}
