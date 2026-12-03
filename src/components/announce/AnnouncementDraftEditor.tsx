// src/components/announce/AnnouncementDraftEditor.tsx
//
// The draft of an announcement a representative asks LCA to send (WS16
// part 3, change F, decision 96 (5)): a subject, with its count of
// characters against SUBJECT_MAX, and the words, in the plain parts of the
// Newsletter page's editor (./DraftWords, loaded only when this is drawn).
// The clubs stream's change G places it on the event pages; it is part of
// change F's contract with G, with RequestStatusLine and the calls in
// src/areas/admin/api.ts. It saves nothing itself: the page that holds it
// sends the draft with askAnnounce or saveAnnounceRequest, and the server
// cleans the words on every save. Nothing here imports from src/areas.
import { lazy, Suspense, useId } from 'react'
import { SUBJECT_MAX } from '@domain/mail/letter'
import { DRAFT_LABELS, type DraftLabels } from './draftLabels'

const DraftWords = lazy(() => import('./DraftWords'))

export interface AnnouncementDraftEditorProps {
  subject: string
  bodyHtml: string
  onChange: (draft: { subject: string; bodyHtml: string }) => void
  disabled?: boolean
  labels?: Partial<DraftLabels>
}

export function AnnouncementDraftEditor({ subject, bodyHtml, onChange, disabled = false, labels }: AnnouncementDraftEditorProps) {
  const words = { ...DRAFT_LABELS, ...labels }
  const subjectId = useId()
  const countId = useId()
  const wordsId = useId()
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <label htmlFor={subjectId} className="text-sm font-semibold text-ink">
          {words.subject}
        </label>
        <input
          id={subjectId}
          type="text"
          autoComplete="off"
          value={subject}
          maxLength={SUBJECT_MAX}
          disabled={disabled}
          aria-describedby={countId}
          onChange={(event) => onChange({ subject: event.target.value, bodyHtml })}
          className="h-11 rounded-lg border border-muted-foreground bg-background px-3 text-base text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus disabled:opacity-80"
        />
        <p id={countId} className="text-sm text-muted-foreground">
          {subject.length} of {SUBJECT_MAX}
        </p>
      </div>
      <div className="flex flex-col gap-1">
        <p id={wordsId} className="text-sm font-semibold text-ink">
          {words.words}
        </p>
        <Suspense fallback={<p className="text-sm text-muted-foreground">{words.loading}</p>}>
          <DraftWords bodyHtml={bodyHtml} disabled={disabled} labelledBy={wordsId} labels={words} onChange={(next) => onChange({ subject, bodyHtml: next })} />
        </Suspense>
      </div>
    </div>
  )
}
