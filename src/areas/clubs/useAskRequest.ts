// src/areas/clubs/useAskRequest.ts
//
// The state of an event's request to LCA to announce it (WS16 part 3,
// change G), shared by the two places an asker writes it: the panel on the
// tournament's manage page (components/AnnounceAskPanel.tsx) and the
// asker's view of the one Email page (src/pages/AnnounceAskPage.tsx, only
// while mailOnePage is on). It reads the event's request once, keeps the
// draft in the editor, and runs the three presses, Ask, Save and Withdraw,
// with what each says on the way and after; the rules for words typed
// before a refused press are written over `show` below. Nothing here draws.
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

import { askAnnounce, getAnnounceRequest, saveAnnounceRequest, withdrawAnnounceRequest, type ApiAnnounceRequest } from '@/areas/admin/api'
import { ApiError } from '@/lib/http'
import { errorWords } from '@/areas/clubs/region'
import { askWords } from '@/areas/clubs/announceAskWords'

export type Load =
  | { kind: 'loading' }
  | { kind: 'hidden' }
  | { kind: 'failed'; text: string }
  | { kind: 'ready'; read: ApiAnnounceRequest }

export type Busy = 'ask' | 'save' | 'withdraw' | 'read' | null

/** What became of a refused press's typed words once the request was read again: none typed, kept in the editor, or shown read only. */
type TypedFate = 'none' | 'kept' | 'lost'

export interface Draft {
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

/** The last press that went through, counted, so a page can act once on each. */
export interface Done {
  press: 'ask' | 'save' | 'withdraw'
  count: number
}

/** What the two places that draw a request read and press. */
export interface AskRequest {
  load: Load
  draft: Draft
  setDraft: (draft: Draft) => void
  busy: Busy
  said: string
  /** A refused press's typed words that the editor can no longer hold, shown once, read only. */
  lost: Draft | null
  /** The status line the focus goes to once an answer has been drawn. */
  statusLine: RefObject<HTMLParagraphElement | null>
  ask: () => void
  save: (request: { id: string; version: number }) => void
  withdraw: (request: { id: string }) => void
  tryAgain: () => Promise<void>
  /** The last press that went through, or null before any did. */
  done: Done | null
}

/** The event's name as the read's facts give it, for a page that has no other way to know it. */
function readName(load: Load): string | null {
  const name = load.kind === 'ready' ? load.read.event?.name : null
  return typeof name === 'string' && name.trim() !== '' ? name.trim() : null
}

/** An event's request, read and pressed: `eventName` is for the withdraw confirm, the read's own name when left out. */
export function useAskRequest(eventId: string, eventName?: string): AskRequest {
  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  const [draft, setDraft] = useState<Draft>({ subject: '', bodyHtml: '' })
  const [busy, setBusy] = useState<Busy>(null)
  const [said, setSaid] = useState('')
  const [done, setDone] = useState<Done | null>(null)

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
      setDone((last) => ({ press: kind, count: (last?.count ?? 0) + 1 }))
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
    if (!window.confirm(askWords.confirmWithdraw(eventName ?? readName(load) ?? 'this event'))) return
    void press('withdraw', askWords.withdrawingLine, async () => {
      await withdrawAnnounceRequest(request.id)
      // The answer says only that it closed: the event's request is read again for what may be done now. The state
      // line above gives the closed reason with its date, so the status line does not say it again.
      await readAgain()
      return askWords.withdrawn
    })
  }

  return { load, draft, setDraft, busy, said, lost, statusLine, ask, save, withdraw, tryAgain, done }
}
