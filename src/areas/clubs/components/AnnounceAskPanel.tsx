// src/areas/clubs/components/AnnounceAskPanel.tsx
//
// "Ask LCA to announce this" on a tournament's manage page (WS16 part 3,
// change G, decision 96 (5)): whoever may manage the event writes the whole
// announcement, its subject and words, for LCA's senders to check, change
// and send. Drawn only while FEATURES.mailAsk is on; with it off the panel
// asks the server nothing and draws nothing. The server's own switches
// answer 404 to every call while they are off, and the panel then draws
// nothing too.
//
// It reads the event's request once as it is drawn (getAnnounceRequest),
// and draws, under one heading:
// - the request's state in RequestStatusLine's words, for everyone who may
//   see the page, an LCA Observer included (viewOnly), who sees that line
//   and nothing else;
// - while no request may be opened and none is open, the server's whyNot
//   line, and no button;
// - while one may (canAsk), the draft editor, starting from the server's
//   draft made from the event's facts, and "Ask LCA to announce this";
// - while the request is Asked, the editor with its saved subject and
//   words, "Save changes" at the version read, and "Withdraw the request"
//   after a plain confirm, as the site's other removals ask;
// - once Being written, the saved words read only with a line saying LCA's
//   senders are writing it now;
// - once Being sent or Sent, the version marked for sending, read only.
//
// Who may see it is the server's requireTournamentManager: a read answered
// 403 or 404 draws nothing at all. A refusal (400, 409, 429 and the rest)
// is said in the server's own words in the status line beside the buttons,
// and after a 409 the request is read again, so the panel shows what is
// true now. Words the person typed are never thrown away by that read: a
// Save refused because someone else saved first keeps them in the editor,
// at the new version, to check and save again, and an Ask refused while
// one may still be asked keeps them too; when the editor no longer serves
// that press (LCA started, the request closed, one was opened elsewhere),
// they are shown once below, read only, to copy. The focus moves to that status line after Ask, Save and
// Withdraw, whatever the answer, since the redraw may take away the button
// pressed. While a call runs every button and the editor are disabled and
// the pressed button's words say what is on the way.
//
// The read-only words are drawn through a short list of kept tags and the
// letter's own link rule, never as raw HTML, though the server cleans them
// on every save. The letter's headings are drawn one level under the
// panel's own, so the page's heading order holds.
import { createElement, useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { AnnouncementDraftEditor, DRAFT_LABELS, RequestStatusLine } from '@/components/announce'
import { askAnnounce, getAnnounceRequest, saveAnnounceRequest, withdrawAnnounceRequest, type ApiAnnounceRequest } from '@/areas/admin/api'
import { ApiError } from '@/lib/http'
import { FEATURES } from '@/lib/features'
import { errorWords } from '@/areas/clubs/region'
import { askWords } from '@/areas/clubs/announceAskWords'
import { keepableAddress } from '@domain/mail/letterLink'


/** A control of the panel: 44px tall, its words wrapping on a narrow screen. */
const CONTROL = 'min-h-11 px-4 whitespace-normal'

type Load =
  | { kind: 'loading' }
  | { kind: 'hidden' }
  | { kind: 'failed'; text: string }
  | { kind: 'ready'; read: ApiAnnounceRequest }

type Busy = 'ask' | 'save' | 'withdraw' | 'read' | null

/** What became of a refused press's typed words once the request was read again: none typed, kept in the editor, or shown read only. */
type TypedFate = 'none' | 'kept' | 'lost'

interface Draft {
  subject: string
  bodyHtml: string
}

/** The words the editor starts from: the open request's, else the server's draft from the event's facts. */
function draftOf(read: ApiAnnounceRequest): Draft {
  if (read.request) return { subject: read.request.subject, bodyHtml: read.request.bodyHtml }
  if (read.draft) return { subject: read.draft.subject, bodyHtml: read.draft.bodyHtml }
  return { subject: '', bodyHtml: '' }
}

/** A read the server refused because this person may not see the event's request, or because requests are off. */
const isHidden = (err: unknown) => err instanceof ApiError && (err.status === 403 || err.status === 404)

/** One read of the event's request, as what the panel draws: the answer, nothing (403 or 404), or the failure in words. */
async function readRequest(eventId: string): Promise<Exclude<Load, { kind: 'loading' }>> {
  try {
    return { kind: 'ready', read: await getAnnounceRequest(eventId) }
  } catch (err) {
    return isHidden(err) ? { kind: 'hidden' } : { kind: 'failed', text: askWords.failed(errorWords(err)) }
  }
}

export interface AnnounceAskPanelProps {
  eventId: string
  /** The event's name, for the withdraw confirm. */
  eventName: string
  /** An LCA Observer: the state line only, no editor and no buttons. */
  viewOnly: boolean
}

export function AnnounceAskPanel(props: AnnounceAskPanelProps) {
  if (!FEATURES.mailAsk) return null
  return <AskPanel {...props} />
}

function AskPanel({ eventId, eventName, viewOnly }: AnnounceAskPanelProps) {
  const ids = useId()
  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  const [draft, setDraft] = useState<Draft>({ subject: '', bodyHtml: '' })
  const [busy, setBusy] = useState<Busy>(null)
  const [said, setSaid] = useState('')

  const live = useRef(true)
  useEffect(() => {
    live.current = true
    return () => { live.current = false }
  }, [])

  // The focus goes to the status line once the answer has been drawn.
  const statusLine = useRef<HTMLParagraphElement>(null)
  const focusNext = useRef(false)
  const [drawn, setDrawn] = useState(0)
  useEffect(() => {
    if (!focusNext.current) return
    focusNext.current = false
    statusLine.current?.focus()
  }, [drawn])
  const focusStatus = () => {
    focusNext.current = true
    setDrawn((n) => n + 1)
  }

  // The words the editor was last given from an answer, so a refused press can tell whether the person had typed.
  const shownFrom = useRef<Draft>({ subject: '', bodyHtml: '' })
  // A refused press's typed words that the editor can no longer hold, shown once below, read only.
  const [lost, setLost] = useState<Draft | null>(null)

  /**
   * Draws an answer: the read, and the editor's words from it. After a refused press (`typed`, with the press that was
   * refused), words the person had typed stay in the editor while it still serves that press (Save while the request
   * is asked, Ask while one may be asked), and otherwise are shown once, read only. Answers whether they were kept.
   */
  const show = useCallback((read: ApiAnnounceRequest, typed?: { draft: Draft; press: 'ask' | 'save' }): TypedFate => {
    setLoad({ kind: 'ready', read })
    const fresh = draftOf(read)
    const from = shownFrom.current
    shownFrom.current = fresh
    const changed = !!typed && (typed.draft.subject !== from.subject || typed.draft.bodyHtml !== from.bodyHtml)
    if (!typed || !changed) {
      setDraft(fresh)
      setLost(null)
      return 'none'
    }
    const editorServes = typed.press === 'save' ? read.state === 'asked' && !!read.request : read.canAsk && !read.request
    if (editorServes) {
      setDraft(typed.draft)
      setLost(null)
      return 'kept'
    }
    setDraft(fresh)
    setLost(typed.draft)
    return 'lost'
  }, [])

  // Each read is numbered, so an older answer that comes late never replaces a newer one.
  const readCount = useRef(0)
  const apply = useCallback((mine: number, outcome: Exclude<Load, { kind: 'loading' }>, typed?: { draft: Draft; press: 'ask' | 'save' }): TypedFate => {
    if (!live.current || mine !== readCount.current) return 'none'
    if (outcome.kind === 'ready') return show(outcome.read, typed)
    setLoad(outcome)
    if (typed) setLost(typed.draft)
    return typed ? 'lost' : 'none'
  }, [show])
  const readAgain = useCallback(async (typed?: { draft: Draft; press: 'ask' | 'save' }): Promise<TypedFate> => {
    const mine = ++readCount.current
    return apply(mine, await readRequest(eventId), typed)
  }, [eventId, apply])

  useEffect(() => {
    const mine = ++readCount.current
    void readRequest(eventId).then((outcome) => apply(mine, outcome))
  }, [eventId, apply])

  async function tryAgain() {
    if (busy) return
    setBusy('read')
    await readAgain()
    if (live.current) setBusy(null)
  }

  /** One of the three presses: its call, what to say once it went through, and the line while it is on the way. */
  async function press(kind: 'ask' | 'save' | 'withdraw', onTheWay: string, call: () => Promise<string>) {
    if (busy) return
    // The words in the editor as pressed: a refused Ask or Save keeps them, or shows them once, after the read below.
    const typed = kind === 'withdraw' ? undefined : { draft, press: kind }
    setBusy(kind)
    setSaid(onTheWay)
    try {
      const words = await call()
      if (!live.current) return
      setSaid(words)
    } catch (err) {
      if (!live.current) return
      const why = errorWords(err)
      setSaid(why)
      // The request is not as the panel drew it: read it again, so the panel shows what is true now.
      if (err instanceof ApiError && err.status === 409) {
        const keep = await readAgain(typed)
        if (live.current && keep === 'kept') setSaid(kind === 'save' ? askWords.savedFirst : askWords.keptAfterAsk(why))
      }
    } finally {
      if (live.current) {
        setBusy(null)
        focusStatus()
      }
    }
  }

  function ask() {
    void press('ask', askWords.askingLine, async () => {
      show(await askAnnounce(eventId, { subject: draft.subject, bodyHtml: draft.bodyHtml }))
      return askWords.asked
    })
  }

  function save(request: { id: string; version: number }) {
    void press('save', askWords.savingLine, async () => {
      show(await saveAnnounceRequest(eventId, { id: request.id, version: request.version, subject: draft.subject, bodyHtml: draft.bodyHtml }))
      return askWords.saved
    })
  }

  function withdraw(request: { id: string }) {
    if (busy) return
    if (!window.confirm(askWords.confirmWithdraw(eventName))) return
    void press('withdraw', askWords.withdrawingLine, async () => {
      await withdrawAnnounceRequest(request.id)
      // The answer says only that it closed: the event's request is read again for what may be done now. The state
      // line above gives the closed reason with its date, so the status line does not say it again.
      await readAgain()
      return askWords.withdrawn
    })
  }

  if (load.kind === 'loading' || load.kind === 'hidden') return null

  const headingId = `${ids}-title`
  const read = load.kind === 'ready' ? load.read : null
  const working = busy !== null
  const asked = read?.state === 'asked' && read.request ? read.request : null
  const writing = read?.state === 'being_written' && read.request ? read.request : null
  const marked = read && (read.state === 'being_sent' || read.state === 'sent') ? read.sent : null
  const mayAsk = !!read && read.canAsk && !read.request

  let body: ReactNode = null
  if (load.kind === 'failed') {
    body = (
      <div className="space-y-3">
        <p className="break-words">{load.text}</p>
        {!viewOnly && (
          <Button type="button" variant="outline" className={CONTROL} disabled={working} onClick={() => { void tryAgain() }}>
            {busy === 'read' ? askWords.loading : askWords.tryAgain}
          </Button>
        )}
      </div>
    )
  } else if (read) {
    body = (
      <>
        <RequestStatusLine state={read.state} askedAt={read.request?.askedAt} sentCount={read.sentCount} sentAt={read.sentAt} closedReason={read.closedReason} />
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
            {asked && (
              <>
                <p className="break-words">{askWords.askedIntro}</p>
                <AnnouncementDraftEditor subject={draft.subject} bodyHtml={draft.bodyHtml} onChange={setDraft} disabled={working} />
                <div className="flex flex-wrap gap-2">
                  <Button type="button" className={CONTROL} disabled={working} onClick={() => save(asked)}>
                    {busy === 'save' ? askWords.saving : askWords.save}
                  </Button>
                  <Button type="button" variant="outline" className={CONTROL} disabled={working} onClick={() => withdraw(asked)}>
                    {busy === 'withdraw' ? askWords.withdrawing : askWords.withdraw}
                  </Button>
                </div>
              </>
            )}
            {mayAsk && (
              <>
                <p className="break-words">{askWords.intro}</p>
                <AnnouncementDraftEditor subject={draft.subject} bodyHtml={draft.bodyHtml} onChange={setDraft} disabled={working} />
                <div className="flex flex-wrap gap-2">
                  <Button type="button" className={CONTROL} disabled={working} onClick={ask}>
                    {busy === 'ask' ? askWords.asking : askWords.ask}
                  </Button>
                </div>
              </>
            )}
            {!read.canAsk && !read.request && read.whyNot && <p className="break-words">{read.whyNot}</p>}
          </>
        )}
      </>
    )
  }

  return (
    <section aria-labelledby={headingId} className="space-y-4 rounded-xl border bg-card p-6 text-sm text-ink shadow-sm">
      <h2 id={headingId} className="text-lg font-bold text-ink">{askWords.heading}</h2>
      {body}
      {!viewOnly && lost && <ReadOnlyLetter heading={askWords.notSaved} subject={lost.subject} bodyHtml={lost.bodyHtml} />}
      {!viewOnly && (
        <p ref={statusLine} role="status" tabIndex={-1} className="min-w-0 break-words font-medium outline-none focus-visible:ring-3 focus-visible:ring-focus">
          {said}
        </p>
      )}
    </section>
  )
}

/** The tags the read-only words keep, each with the element drawn for it: the letter's headings one level under the panel's subheading. */
const DRAWN: Record<string, string> = {
  p: 'p', strong: 'strong', em: 'em', b: 'strong', i: 'em', ul: 'ul', ol: 'ol', li: 'li', br: 'br',
  h1: 'h4', h2: 'h4', h3: 'h5', h4: 'h5', h5: 'h5', h6: 'h5',
}

const DRAWN_CLASSES: Record<string, string> = {
  h4: 'mt-4 text-base font-semibold text-ink first:mt-0',
  h5: 'mt-3 text-sm font-semibold text-ink first:mt-0',
  ul: 'list-disc pl-6',
  ol: 'list-decimal pl-6',
}

/** A letter's words as React elements: only the kept tags, links only with an address the letter keeps, everything else as its text. */
function drawNodes(nodes: NodeListOf<ChildNode> | ChildNode[], keyPrefix: string): ReactNode[] {
  return Array.from(nodes).map((node, i) => {
    const key = `${keyPrefix}${i}`
    if (node.nodeType === Node.TEXT_NODE) return node.textContent
    if (node.nodeType !== Node.ELEMENT_NODE) return null
    const element = node as Element
    const tag = element.tagName.toLowerCase()
    const inner = drawNodes(element.childNodes, `${key}.`)
    if (tag === 'a') {
      const href = keepableAddress(element.getAttribute('href') ?? '')
      return href ? createElement('a', { key, href, className: 'underline underline-offset-3' }, ...inner) : createElement('span', { key }, ...inner)
    }
    const drawn = DRAWN[tag]
    if (!drawn) return createElement('span', { key }, ...inner)
    if (drawn === 'br') return createElement('br', { key })
    return createElement(drawn, { key, className: DRAWN_CLASSES[drawn] }, ...inner)
  })
}

function ReadOnlyLetter({ heading, subject, bodyHtml }: { heading: string; subject: string; bodyHtml: string }) {
  const words = drawNodes(new DOMParser().parseFromString(bodyHtml, 'text/html').body.childNodes, 'w')
  return (
    <div className="space-y-2 rounded-lg border border-hairline bg-background p-4">
      <h3 className="text-base font-semibold text-ink">{heading}</h3>
      <p className="break-words">
        <span className="font-semibold">{DRAFT_LABELS.subject}:</span> {subject}
      </p>
      <div className="space-y-2 break-words font-serif text-[15px] leading-relaxed">{words}</div>
    </div>
  )
}
