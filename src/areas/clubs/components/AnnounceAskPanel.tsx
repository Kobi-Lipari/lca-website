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
import { createElement, useId, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import { AnnouncementDraftEditor, DRAFT_LABELS, RequestStatusLine } from '@/components/announce'
import { FEATURES } from '@/lib/features'
import { askPageWords, askWords } from '@/areas/clubs/announceAskWords'
import { useAskRequest } from '@/areas/clubs/useAskRequest'
import { keepableAddress } from '@domain/mail/letterLink'

/** A control of the panel: 44px tall, its words wrapping on a narrow screen. */
const CONTROL = 'min-h-11 px-4 whitespace-normal'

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
  const { load, draft, setDraft, busy, said, lost, statusLine, ask, save, withdraw, tryAgain } = useAskRequest(eventId, eventName)

  if (load.kind === 'loading' || load.kind === 'hidden') return null

  const headingId = `${ids}-title`
  const read = load.kind === 'ready' ? load.read : null
  const working = busy !== null
  const asked = read?.state === 'asked' && read.request ? read.request : null
  const writing = read?.state === 'being_written' && read.request ? read.request : null
  const marked = read && (read.state === 'being_sent' || read.state === 'sent') ? read.sent : null
  const mayAsk = !!read && read.canAsk && !read.request

  // With the one Email page on, the asker writes in its asker's view: here, the state line and the way there.
  const elsewhere = FEATURES.mailOnePage && !viewOnly && !!read && (mayAsk || !!read.request || !!marked)

  let body: ReactNode = null
  if (elsewhere && read) {
    body = (
      <>
        <RequestStatusLine state={read.state} askedAt={read.request?.askedAt} sentCount={read.sentCount} sentAt={read.sentAt} closedReason={read.closedReason} />
        <p className="break-words">{mayAsk ? askPageWords.panelAsk : askPageWords.panelOpen}</p>
        <Button asChild className={CONTROL}>
          <Link to={`/admin/tournaments/${encodeURIComponent(eventId)}/announce`}>
            {mayAsk ? askPageWords.panelAskLink : askPageWords.panelOpenLink}
          </Link>
        </Button>
      </>
    )
  } else if (load.kind === 'failed') {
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

/** A letter's subject and words, read only, under a heading of its own: the panel's and the asker's view's. */
export function ReadOnlyLetter({ heading, subject, bodyHtml }: { heading: string; subject: string; bodyHtml: string }) {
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
