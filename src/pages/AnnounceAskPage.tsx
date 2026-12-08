// src/pages/AnnounceAskPage.tsx
//
// The asker's view of the one Email page (decision 109, the plan for one letter page, choices 5, 6 and 8), at
// /admin/tournaments/:id/announce, drawn only while mailOnePage and mailAsk are both on (src/App.tsx). Whoever may
// manage the event writes the email they would like LCA to send about it, beside the email members will get, in the
// club tournament look the sent email has (SidePreview with the event's facts, as the Newsletter page draws an
// announcement). There is no list, no test and no Send: one button, "Send to LCA to check", opens the request, and
// while it is still asked the page shows it read only with "Change it" and "Withdraw it". Once LCA's senders start
// on it, or send it, the page shows the state line and the words as they stand, read only.
//
// The request, its reads and its three presses are the panel's own (useAskRequest, shared with the panel on the
// event's manage page), so the two places can never disagree about what may be done. Who may see it is the server's:
// a read answered 403 or 404 draws a plain line and a way back to the event. An LCA Observer sees the state line only.
// From 1024 pixels up the email stands at the side; under that, "See the email" opens it as a sheet.
import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Eye } from 'lucide-react'

import { PageHero } from '@/components/PageHero'
import { Button } from '@/components/ui/button'
import { AnnouncementDraftEditor, RequestStatusLine } from '@/components/announce'
import { EmailSheet, QUIET_BUTTON, SidePreview, type PreviewLetter, type PreviewView, type TournamentLook } from '@/areas/admin/newsletter/SidePreview'
import { ReadOnlyLetter } from '@/areas/clubs/components/AnnounceAskPanel'
import { askPageWords, askWords } from '@/areas/clubs/announceAskWords'
import { useAskRequest, type Draft } from '@/areas/clubs/useAskRequest'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useViewOnly } from '@/hooks/useViewOnly'
import { cn } from '@/lib/utils'

/** A control of the page: 44px tall, its words wrapping on a narrow screen. */
const CONTROL = 'min-h-11 px-4 whitespace-normal'

/** The event's name from the read's facts, or null when the read gave none. */
function nameOf(event: Record<string, unknown> | null | undefined): string | null {
  const name = event?.name
  return typeof name === 'string' && name.trim() !== '' ? name.trim() : null
}

/** The letter the preview draws: the request's words, with no month and no preview line, as an announcement has none. */
function previewOf(draft: Draft): PreviewLetter {
  return { monthLabel: '', subject: draft.subject, preheader: '', bodyHtml: draft.bodyHtml }
}

export function AnnounceAskPage() {
  const { id = '' } = useParams<{ id: string }>()
  const viewOnly = useViewOnly()
  const { load, draft, setDraft, busy, said, lost, statusLine, ask, save, withdraw, tryAgain, done } = useAskRequest(id)
  const read = load.kind === 'ready' ? load.read : null
  const eventName = nameOf(read?.event)
  usePageTitle(eventName ? askPageWords.title(eventName) : askPageWords.titleNoName)

  // "Change it" opens the asked request's words in the editor, marked with the count of presses that had gone through
  // then; any press that goes through after it (a save, a withdrawal) closes it, as does "Keep it as it was".
  const doneCount = done?.count ?? 0
  const [changeAt, setChangeAt] = useState<number | null>(null)
  const changing = changeAt === doneCount

  const [view, setView] = useState<PreviewView>('computer')
  const [previewHidden, setPreviewHidden] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const opener = useRef<HTMLButtonElement | null>(null)

  const eventPath = `/admin/tournaments/${encodeURIComponent(id)}`
  const hero = (
    <PageHero
      title={eventName ? askPageWords.title(eventName) : askPageWords.titleNoName}
      backTo={{ to: eventPath, label: askPageWords.back }}
      size="compact"
    />
  )

  if (load.kind === 'loading') return <div>{hero}</div>

  if (load.kind === 'hidden') {
    return (
      <div>
        {hero}
        <div className="mx-auto max-w-6xl space-y-3 px-4 py-8 sm:px-6">
          <p role="status" className="text-ink">{askPageWords.notFound}</p>
          <Link to={eventPath} className="inline-flex min-h-11 items-center font-medium text-ink underline outline-none focus-visible:ring-3 focus-visible:ring-focus">
            {askPageWords.toEvent}
          </Link>
        </div>
      </div>
    )
  }

  const working = busy !== null
  const asked = read?.state === 'asked' && read.request ? read.request : null
  const writing = read?.state === 'being_written' && read.request ? read.request : null
  const marked = read && (read.state === 'being_sent' || read.state === 'sent') ? read.sent : null
  const mayAsk = !!read && read.canAsk && !read.request
  const editing = !viewOnly && (mayAsk || (!!asked && changing))

  // The email beside the words: what is in the editor while it is open, else the words as they stand.
  const shown: Draft = editing ? draft : marked ?? writing ?? asked ?? draft
  const preview = previewOf(shown)
  const look: TournamentLook | undefined = read ? { clubName: typeof read.event?.clubName === 'string' ? read.event.clubName : null, event: read.event } : undefined

  function openSheet(from: HTMLButtonElement) {
    opener.current = from
    setSheetOpen(true)
  }

  function keepAsItWas() {
    if (asked) setDraft({ subject: asked.subject, bodyHtml: asked.bodyHtml })
    setChangeAt(null)
  }

  return (
    <div>
      {hero}
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
        <div className={cn('lg:grid lg:gap-x-8', previewHidden ? 'lg:grid-cols-[minmax(0,1fr)_auto]' : 'lg:grid-cols-[minmax(0,1fr)_312px]')}>
          <section aria-label="Your email" className="min-w-0 space-y-4 text-sm text-ink">
            {load.kind === 'failed' && (
              <div className="space-y-3">
                <p className="break-words">{load.text}</p>
                {!viewOnly && (
                  <Button type="button" variant="outline" className={CONTROL} disabled={working} onClick={() => { void tryAgain() }}>
                    {busy === 'read' ? askWords.loading : askWords.tryAgain}
                  </Button>
                )}
              </div>
            )}
            {read && (
              <>
                <RequestStatusLine state={read.state} askedAt={read.request?.askedAt} sentCount={read.sentCount} sentAt={read.sentAt} closedReason={read.closedReason} />
                <div className="lg:hidden">
                  <button type="button" aria-haspopup="dialog" aria-expanded={sheetOpen} onClick={(event) => openSheet(event.currentTarget)} className={QUIET_BUTTON}>
                    <Eye className="size-4" aria-hidden="true" />
                    {askPageWords.seeEmail}
                  </button>
                </div>
                {!viewOnly && (
                  <>
                    {writing && (
                      <>
                        <p className="break-words">{askWords.beingWritten}</p>
                        <ReadOnlyLetter heading={askWords.savedWords} subject={writing.subject} bodyHtml={writing.bodyHtml} />
                      </>
                    )}
                    {read.state === 'being_sent' && <p className="break-words">{askWords.beingSent}</p>}
                    {marked && (
                      <ReadOnlyLetter heading={read.state === 'sent' ? askWords.sentWords : askWords.sendingWords} subject={marked.subject} bodyHtml={marked.bodyHtml} />
                    )}
                    {asked && !changing && (
                      <>
                        <p className="break-words">{askPageWords.askedLine}</p>
                        <ReadOnlyLetter heading={askPageWords.yourWords} subject={asked.subject} bodyHtml={asked.bodyHtml} />
                        <div className="flex flex-wrap gap-2">
                          <Button type="button" className={CONTROL} disabled={working} onClick={() => setChangeAt(doneCount)}>
                            {askPageWords.change}
                          </Button>
                          <Button type="button" variant="outline" className={CONTROL} disabled={working} onClick={() => withdraw(asked)}>
                            {busy === 'withdraw' ? askWords.withdrawing : askPageWords.withdraw}
                          </Button>
                        </div>
                      </>
                    )}
                    {asked && changing && (
                      <>
                        <AnnouncementDraftEditor subject={draft.subject} bodyHtml={draft.bodyHtml} onChange={setDraft} disabled={working} />
                        <div className="flex flex-wrap gap-2">
                          <Button type="button" className={CONTROL} disabled={working} onClick={() => save(asked)}>
                            {busy === 'save' ? askWords.saving : askPageWords.saveChanges}
                          </Button>
                          <Button type="button" variant="outline" className={CONTROL} disabled={working} onClick={keepAsItWas}>
                            {askPageWords.keep}
                          </Button>
                        </div>
                      </>
                    )}
                    {mayAsk && (
                      <>
                        <p className="break-words max-lg:hidden">{askPageWords.intro}</p>
                        <p className="break-words lg:hidden">{askPageWords.introNarrow}</p>
                        <AnnouncementDraftEditor subject={draft.subject} bodyHtml={draft.bodyHtml} onChange={setDraft} disabled={working} />
                        <div className="flex flex-wrap gap-2">
                          <Button type="button" className={CONTROL} disabled={working} onClick={ask}>
                            {busy === 'ask' ? askPageWords.sending : askPageWords.send}
                          </Button>
                        </div>
                      </>
                    )}
                    {!read.canAsk && !read.request && read.whyNot && <p className="break-words">{read.whyNot}</p>}
                  </>
                )}
              </>
            )}
            {!viewOnly && lost && <ReadOnlyLetter heading={askWords.notSaved} subject={lost.subject} bodyHtml={lost.bodyHtml} />}
            {!viewOnly && (
              <p ref={statusLine} role="status" tabIndex={-1} className="min-w-0 break-words font-medium outline-none focus-visible:ring-3 focus-visible:ring-focus">
                {said}
              </p>
            )}
          </section>
          {/* The email at the side, from 1024 pixels up; under it, the email is the sheet's. */}
          {read && (
            <div className="mt-8 flex min-h-0 flex-col max-lg:hidden lg:mt-0">
              <SidePreview letter={preview} view={view} onView={setView} hidden={previewHidden} onHidden={setPreviewHidden} look={look} title={askPageWords.willGet} />
            </div>
          )}
        </div>
      </div>
      {read && (
        <EmailSheet
          open={sheetOpen}
          onOpenChange={setSheetOpen}
          letter={preview}
          look={look}
          title={askPageWords.willGet}
          returnFocus={() => [opener.current]}
        />
      )}
    </div>
  )
}
