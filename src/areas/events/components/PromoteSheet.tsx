// src/areas/events/components/PromoteSheet.tsx
//
// Promote to story, opened from a mirrored Facebook post in Content › News: a
// headline and a category give the post a page of its own, which keeps its link
// back to Facebook. Only LCA admins reach it (the server checks too).
import { useState, type FormEvent } from 'react'
import { NEWS_CATEGORIES, CATEGORY_LABELS, type NewsCategory } from '@domain/news/categories'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function PromoteSheet({ postId, firstSentence, busy, onSubmit, onCancel }: {
  postId: string
  firstSentence: string
  busy: boolean
  onSubmit: (input: { title: string; category: NewsCategory }) => void
  onCancel: () => void
}) {
  const [title, setTitle] = useState(firstSentence)
  const [category, setCategory] = useState<NewsCategory>('announcements')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (title.trim()) onSubmit({ title: title.trim(), category })
  }
  return (
    <form onSubmit={submit} aria-label="Promote to story" className="mt-3 space-y-3 rounded-lg border border-hairline bg-surface-2 p-4">
      <div className="space-y-1.5">
        <Label htmlFor={`promote-title-${postId}`}>Headline</Label>
        <Input id={`promote-title-${postId}`} maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`promote-category-${postId}`}>Category</Label>
        <select id={`promote-category-${postId}`} value={category} onChange={(e) => setCategory(e.target.value as NewsCategory)}
          className="h-10 w-full rounded-md border bg-background px-3 text-sm sm:w-64">
          {NEWS_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
        </select>
      </div>
      <p className="text-xs text-ink-muted">The story gets its own page and keeps “First posted on our Facebook page ↗”. Facebook is not changed.</p>
      <div className="flex gap-2">
        <Button type="submit" disabled={busy || !title.trim()}>Promote to story</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  )
}
