// src/areas/clubs/components/ClubNewsPanel.tsx
//
// A club's news, as today's admin club page has drawn it on its News tab:
// the list of posted news with Delete on each, and the form that posts a
// title, a date and an excerpt. Its lines are those of src/pages/AdminClubPage.tsx,
// moved here without a word, a class or the order of the markup changed, so
// the admin club page draws exactly what it drew before (WS09 step 12), and
// a club's page in My region draws the same form and list.
//
// The page that draws it keeps the news, the form's values and what is on
// its way, and makes the calls, so the admin club page loads and says its
// errors as before. Drawn on a club in My region (myRegion), each date also
// carries its weekday, each Delete is named with the news it deletes, and an
// empty list reads "Nothing posted yet." alone; unset, none of these is
// drawn, as on the admin club page.
//
// Each post has a last day to show on the public lists (migration 0110). The
// form's "Show until" field sets it, left empty for 30 days after the news
// date; each post in the list says "Expired" in words once the lists no
// longer show it, or the day it shows until, and, when the page passes the
// club's id, carries its own "Show until" field and Save button, which save
// the day here (setClubNewsActiveUntil) and say the result beside it.
import { useEffect, useLayoutEffect, useRef, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react'
import { Newspaper, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { adminCreateClubNews, adminDeleteClubNews, adminGetClubNews, setClubNewsActiveUntil, type ApiClubNews } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { errorWords } from '@/areas/clubs/region'
import { centralDay } from '@domain/events/discovery'
import { cn } from '@/lib/utils'

/** The admin club page's gold button, moved here with the form it draws. */
const goldButtonClass = 'bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90'

/** The form's values, as the news endpoint takes them; activeUntil left out or empty means 30 days after the news date. */
export interface ClubNewsForm {
  title: string
  newsDate: string
  excerpt: string
  activeUntil?: string
}

/** Whether a post still shows, in words: "Expired", or the last day it shows. Nothing when the list did not say. */
function showingWords(item: ApiClubNews): string | null {
  if (item.expired === undefined) return null
  if (item.expired) return 'Expired'
  return item.active_until ? `Shows until ${formatDate(item.active_until, { year: true })}` : null
}

export function ClubNewsPanel({
  news, newsForm, setNewsForm, newsSaving, newsDeletingId, handleDeleteNews, handlePostNews, myRegion = false,
  clubId, onActiveUntilSaved,
}: {
  news: ApiClubNews[]
  newsForm: ClubNewsForm
  setNewsForm: Dispatch<SetStateAction<ClubNewsForm>>
  newsSaving: boolean
  /** The news whose delete is on its way, or null. */
  newsDeletingId: string | null
  handleDeleteNews: (item: ApiClubNews) => void
  handlePostNews: (e: FormEvent) => void
  /** Drawn on a club in My region: each date with its weekday, and each Delete named with its news. */
  myRegion?: boolean
  /** The club's id: given, each post carries a field to change its last day to show; left out, none is drawn. */
  clubId?: string
  /** Called with the post as the server answers it once its last day is saved, for the page to keep. */
  onActiveUntilSaved?: (saved: ApiClubNews) => void
}) {
  // The day typed in each post's own field, by the post's id, until it is saved.
  const [untilTyped, setUntilTyped] = useState<Record<string, string>>({})
  const [untilSavingId, setUntilSavingId] = useState<string | null>(null)
  // What the last save of a post's day said, by the post's id.
  const [untilSaid, setUntilSaid] = useState<Record<string, string>>({})

  // A blank form, as the page starts it and leaves it after a post, takes today's day in Louisiana.
  const blank = !newsForm.title && !newsForm.excerpt && !newsForm.newsDate
  useLayoutEffect(() => {
    if (blank) setNewsForm((p) => ({ ...p, newsDate: centralDay(Date.now()) }))
  }, [blank, setNewsForm])

  async function saveUntil(item: ApiClubNews) {
    const typed = untilTyped[item.id]
    if (!clubId || typed === undefined) return
    setUntilSavingId(item.id)
    try {
      const saved = await setClubNewsActiveUntil(clubId, item.id, typed || null)
      onActiveUntilSaved?.({ ...item, ...saved })
      // Saved, the field reads the day the server kept.
      setUntilTyped((t) => {
        const rest = { ...t }
        delete rest[item.id]
        return rest
      })
      setUntilSaid((m) => ({ ...m, [item.id]: 'Saved.' }))
    } catch (err) {
      setUntilSaid((m) => ({ ...m, [item.id]: `Not saved: ${err instanceof Error ? err.message : 'the date could not be saved'}` }))
    } finally {
      setUntilSavingId(null)
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border bg-card p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <Newspaper className="size-5 text-gold-ink" />
          <h2 className="text-base font-semibold text-ink">
            Posted news · {news.length}
          </h2>
        </div>
        {news.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {/* My region has no Help to hold the explaining sentence, so a club there reads the first alone. */}
            {myRegion ? 'Nothing posted yet.' : 'Nothing posted yet. Anything you publish below appears on the club\'s public page.'}
          </p>
        ) : (
          <ul className="divide-y">
            {news.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="font-medium text-ink">{item.title}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{myRegion ? formatDate(item.news_date, { year: true }) : item.news_date}</p>
                  {showingWords(item) && (
                    <p className="mt-0.5 text-xs">
                      <span className={cn('rounded-full px-2 py-0.5 font-medium', item.expired ? 'bg-muted text-ink' : 'text-muted-foreground')}>
                        {showingWords(item)}
                      </span>
                    </p>
                  )}
                  <p className="mt-1 text-sm text-muted-foreground">{item.excerpt}</p>
                  {clubId && (
                    <div className="mt-2 flex flex-wrap items-end gap-2">
                      <div className="space-y-1">
                        <Label htmlFor={`news-until-${item.id}`} className="text-xs">Show until</Label>
                        <Input
                          id={`news-until-${item.id}`}
                          type="date"
                          className="h-9 w-44"
                          value={untilTyped[item.id] ?? item.active_until ?? ''}
                          onChange={(e) => setUntilTyped((t) => ({ ...t, [item.id]: e.target.value }))}
                        />
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={untilSavingId === item.id || untilTyped[item.id] === undefined}
                        onClick={() => { void saveUntil(item) }}
                        aria-label={`Save the show-until date for ${item.title}`}
                      >
                        {untilSavingId === item.id ? 'Saving…' : 'Save'}
                      </Button>
                      <p role="status" className="basis-full text-xs text-muted-foreground">{untilSaid[item.id] ?? ''}</p>
                    </div>
                  )}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="flex-shrink-0 text-bad hover:bg-bad-50"
                  disabled={newsDeletingId === item.id}
                  onClick={() => handleDeleteNews(item)}
                  aria-label={myRegion ? `Delete: ${item.title}` : undefined}
                >
                  <Trash2 className="mr-1.5 size-3.5" />
                  {newsDeletingId === item.id ? 'Deleting…' : 'Delete'}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

    <form onSubmit={handlePostNews} className="rounded-xl border bg-card p-6 shadow-sm">
      <div className="mb-4 flex items-center gap-2">
        <Newspaper className="size-5 text-gold-ink" />
        <h2 className="text-base font-semibold text-ink">Post club news</h2>
      </div>
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="news-title">Title</Label>
          <Input id="news-title" value={newsForm.title} onChange={(e) => setNewsForm((p) => ({ ...p, title: e.target.value }))} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="news-date">Date</Label>
          <Input id="news-date" type="date" value={newsForm.newsDate} onChange={(e) => setNewsForm((p) => ({ ...p, newsDate: e.target.value }))} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="news-active-until">Show until</Label>
          <Input
            id="news-active-until"
            type="date"
            value={newsForm.activeUntil ?? ''}
            onChange={(e) => setNewsForm((p) => ({ ...p, activeUntil: e.target.value }))}
            aria-describedby="news-active-until-hint"
          />
          <p id="news-active-until-hint" className="text-xs text-muted-foreground">Leave empty to show for 30 days.</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="news-excerpt">News text</Label>
          <textarea
            id="news-excerpt"
            className="min-h-[90px] w-full rounded-md border bg-background px-3 py-2 text-sm"
            value={newsForm.excerpt}
            onChange={(e) => setNewsForm((p) => ({ ...p, excerpt: e.target.value }))}
            required
          />
        </div>
      </div>
      <Button type="submit" className={cn('mt-4', goldButtonClass)} disabled={newsSaving}>
        {newsSaving ? 'Posting…' : 'Post news'}
      </Button>
    </form>
    </div>
  )
}

const EMPTY_FORM: ClubNewsForm = { title: '', newsDate: '', excerpt: '' }

/** The News tab whole, on Your club's page: it reads the club's news, posts and deletes. */
export function ClubNewsTab({ clubId }: { clubId: string }) {
  const [news, setNews] = useState<ApiClubNews[] | null>(null)
  const [form, setForm] = useState<ClubNewsForm>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [said, setSaid] = useState('')
  // The status line stands above the list and the form, so after a post it is brought into view.
  const status = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (said === 'News posted.') status.current?.scrollIntoView?.({ block: 'nearest' })
  }, [said])

  useEffect(() => {
    let cancelled = false
    adminGetClubNews(clubId)
      .then((list) => { if (!cancelled) setNews(list) })
      .catch((err) => { if (!cancelled) setSaid(`The club's news could not be loaded: ${errorWords(err)}`) })
    return () => { cancelled = true }
  }, [clubId])

  async function post(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setSaid('')
    try {
      await adminCreateClubNews(clubId, form)
      setForm(EMPTY_FORM)
      setSaid('News posted.')
      setNews(await adminGetClubNews(clubId))
    } catch (err) {
      setSaid(`Something went wrong: ${errorWords(err)}`)
    } finally {
      setSaving(false)
    }
  }

  async function remove(item: ApiClubNews) {
    if (!confirm(`Delete "${item.title}"? This cannot be undone.`)) return
    setDeletingId(item.id)
    setSaid('')
    try {
      await adminDeleteClubNews(clubId, item.id)
      setNews((now) => now && now.filter((n) => n.id !== item.id))
      setSaid(`"${item.title}" deleted.`)
    } catch (err) {
      setSaid(`"${item.title}" was not deleted: ${errorWords(err)}`)
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="space-y-4 [&_button]:min-h-11 [&_input]:min-h-11">
      <p ref={status} role="status" className="min-w-0 scroll-mt-24 break-words text-sm text-ink">{said || (news ? '' : 'Loading the club\'s news…')}</p>
      {news && (
        <ClubNewsPanel
          news={news} newsForm={form} setNewsForm={setForm} newsSaving={saving} newsDeletingId={deletingId}
          handleDeleteNews={(item) => { void remove(item) }} handlePostNews={(e) => { void post(e) }}
          clubId={clubId}
          onActiveUntilSaved={(saved) => setNews((now) => now && now.map((n) => (n.id === saved.id ? saved : n)))}
          myRegion
        />
      )}
    </div>
  )
}
