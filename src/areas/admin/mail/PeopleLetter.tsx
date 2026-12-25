// src/areas/admin/mail/PeopleLetter.tsx
//
// A letter to chosen people on the Email page's Write tab (?tab=write&kind=people, decisions 109 and 110,
// ws16-mail-page-plan-v2.md, option A), drawn only while mailOnePage is on. It has the Newsletter page's design and is
// made of the Newsletter page's own parts:
// - "To": the people picker (PeoplePicker.tsx, look 'letter'), members by name, and typed addresses for LCA admins and
//   the President seat's holder only (chosenPeopleRule in mailTabs.ts). It has no From: the letter goes from the site's
//   own address, as Group email's always has, and Group email shows none.
// - Subject (FromSubjectRow, noFrom) and the letter with Formatting, Add and Bigger box (LetterEditor, plain).
// - The email at the side from 1024 pixels up (SidePreview), drawn as the server sends it (peopleEmail.ts), with the
//   count of people under it; under 1024 pixels "See the email" opens it as a sheet (EmailSheet), from the head on a
//   tablet and from the bar on a phone.
// - The bar at the foot (FootBar): "Send a test to me", to the person's own address (POST /api/admin/campaigns/test),
//   and "Review and send". "Pick a template" is left out: the saved templates and past letters are the newsletter's and
//   the tournament advertisement's alone (GET /api/admin/mail/newsletter/templates and issues serve those two kinds).
// - Review and send asks one plain question (SendQuestion) with who gets it in one line and "Change", which goes back
//   to To. Send sends now (POST /api/admin/campaigns) and opens the Sent tab, where the send can be followed. With
//   mailLater on, "Schedule it" picks a Central day and time (the Newsletter page's own boxes) and sends sendAt; the
//   page then says "Scheduled for Tuesday, December 15, 2026 at 7:00 PM", with "Change the time" and "Stop it"
//   (ScheduleActions.tsx). Every refusal is said in the server's words.
// - Help walks through the letter's parts (peopleHelp.ts).
// The words are not saved on the server as they are typed: nothing is stored there until the letter is sent or
// scheduled. This browser tab keeps a draft of the subject, the letter and the people picked (peopleDraft.ts), so a
// person who leaves the page and comes back finds them; the draft goes once the letter is sent or scheduled.

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CircleHelp, Clock, Eye } from 'lucide-react'
import { scheduledForWords } from '@domain/mail/sendLater'
import { useAuth } from '@/contexts/auth-context'
import { useTabletScreen, useWideScreen } from '@/hooks/useWideScreen'
import { createCampaign, sendTestCampaignEmail, type ApiCampaignRecipient } from '@/lib/api'
import { FEATURES } from '@/lib/features'
import { cn } from '@/lib/utils'
import { CountCard } from '@/areas/admin/newsletter/CountCard'
import { FootBar, SheetSendRow, SheetTestNotice, type BarSaid } from '@/areas/admin/newsletter/FootBar'
import { useFocusCarry } from '@/areas/admin/newsletter/focusCarry'
import { FromSubjectRow } from '@/areas/admin/newsletter/FromSubjectRow'
import { HelpWalkthrough } from '@/areas/admin/newsletter/HelpWalkthrough'
import { LetterEditor } from '@/areas/admin/newsletter/LetterEditor'
import { MarkedLine } from '@/areas/admin/newsletter/ScheduleFields'
import { SendQuestion, type SendAsking } from '@/areas/admin/newsletter/SendQuestion'
import { EmailSheet, QUIET_BUTTON, SidePreview, type PreviewLetter, type PreviewView } from '@/areas/admin/newsletter/SidePreview'
import { todayCentral } from '@/areas/admin/newsletter/laterWords'
import { chosenPeopleRule, tabPath, type MailSender } from './mailTabs'
import { PeoplePicker } from './PeoplePicker'
import { peopleEmail } from './peopleEmail'
import { peopleSteps } from './peopleHelp'
import { clearDraft, draftKey, readDraft, writeDraft } from './peopleDraft'
import { PEOPLE_QUESTION, TWICE_ONCE, hasWords, isTyped, pickedTime, refusalWords, sendHeldWords, sendList, testHeldWords, whoWords } from './peopleLetter'
import { ScheduleActions } from './ScheduleActions'

/** The letter's name, as the Write tab's card and this page's heading give it. */
export const PEOPLE_LETTER_TITLE = 'A letter to chosen people'

/** The heading over the email at the side and in its sheet: its readers are not all members. */
const THEY_WILL_GET = 'What they will get'

/** In place of the letter for a sender asked for a second factor, linked to where it is set up. */
const SECOND_FACTOR_LINE = 'Set up two-factor sign-in to send group email.'

/** How long the email waits after the last change before it is drawn again, as on the Newsletter page. */
const PREVIEW_PAUSE_MS = 400

const EMPTY_PREVIEW: PreviewLetter = { monthLabel: '', subject: '', preheader: '', bodyHtml: '' }

/** A button in the head, 44 pixels tall. */
const HEAD_BUTTON = 'inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-[15px] font-semibold text-ink outline-none hover:underline focus-visible:ring-3 focus-visible:ring-focus'

/** The page while the letter fills the window, scrolling inside itself, its controls kept clear of the bar. */
const BIGGER = 'fixed inset-0 z-[70] flex flex-col overflow-y-auto bg-background [&_:is(a,button,input,textarea,[tabindex],[contenteditable])]:scroll-mb-24 [&_:is(a,button,input,textarea,[tabindex],[contenteditable])]:scroll-mt-24'

/** The page in its place: a control reached by Tab is kept clear of the bar at the foot. */
const IN_PLACE = 'flex flex-col [&_:is(a,button,input,textarea,[tabindex],[contenteditable])]:scroll-mb-24 max-md:[&_:is(a,button,input,textarea,[tabindex],[contenteditable])]:scroll-mb-36'

/** Every control the keyboard stops on inside the letter made bigger, in order, so Tab goes round inside it. */
function tabStops(root: HTMLElement | null): HTMLElement[] {
  if (!root) return []
  return [...root.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [tabindex], [contenteditable="true"]')].filter(
    (element) => !element.hasAttribute('disabled') && !element.closest('[hidden]') && (element.isContentEditable || element.tabIndex >= 0),
  )
}

/** A letter given a time, as the page shows it once scheduled. */
interface Scheduled {
  scheduleId: string
  sendAt: string
  subject: string
  total: number
  /** Once stopped: the server's words for it. */
  stopped: string | null
}

export function PeopleLetter({ sender, mayCall }: { sender: MailSender; mayCall: boolean }) {
  if (!mayCall) {
    return (
      <p className="text-[15px] text-ink">
        <Link to="/account/security" className="inline-flex min-h-11 items-center font-medium underline outline-none focus-visible:ring-3 focus-visible:ring-focus">
          {SECOND_FACTOR_LINE}
        </Link>
      </p>
    )
  }
  return <LetterDesk sender={sender} />
}

function LetterDesk({ sender }: { sender: MailSender }) {
  const rule = chosenPeopleRule(sender)
  const { member, user } = useAuth()
  const ownEmail = member?.email || user?.email || ''
  const navigate = useNavigate()
  const phone = !useTabletScreen()
  const wide = useWideScreen()
  const carry = useFocusCarry()
  const ids = useId()
  const pickerBox = `${ids}-to-box`
  // This account's draft in this tab, read once as the page opens; typed addresses only for those who may add them.
  const draft = draftKey(member?.id ?? user?.id)
  const [kept] = useState(() => readDraft(draft))

  const [picked, setPicked] = useState<ApiCampaignRecipient[]>(() => kept?.picked ?? [])
  const [typed, setTyped] = useState<string[]>(() => (rule.typedAddresses ? (kept?.typed ?? []) : []))
  const [search, setSearch] = useState('')
  const [subject, setSubject] = useState(() => kept?.subject ?? '')
  const [body, setBody] = useState(() => kept?.bodyHtml ?? '')
  // The words the editor opens with: the draft's, and an empty page for "Write another letter".
  const [startHtml, setStartHtml] = useState(() => kept?.bodyHtml ?? '')
  const [preview, setPreview] = useState<PreviewLetter>(EMPTY_PREVIEW)
  // Each new letter draws a fresh editor, so "Write another letter" starts from an empty page.
  const [letterKey, setLetterKey] = useState(0)
  const [bigger, setBigger] = useState(false)
  const [view, setView] = useState<PreviewView>('computer')
  const [previewHidden, setPreviewHidden] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const opener = useRef<HTMLElement | null>(null)
  const desk = useRef<HTMLDivElement>(null)
  const [testing, setTesting] = useState(false)
  const [barSaid, setBarSaid] = useState<BarSaid | null>(null)
  const [asking, setAsking] = useState<SendAsking | null>(null)
  // Today's Central day as the question opens: no earlier day can be picked.
  const [minDay, setMinDay] = useState('')
  const askedFrom = useRef<HTMLElement | null>(null)
  const [posting, setPosting] = useState(false)
  const [scheduling, setScheduling] = useState(false)
  // Set the moment a schedule is posted, so a second press before the page is drawn again finds it too.
  const schedulingNow = useRef(false)
  const [scheduleError, setScheduleError] = useState<string | null>(null)
  const [scheduled, setScheduled] = useState<Scheduled | null>(null)
  const doneHeading = useRef<HTMLHeadingElement>(null)
  const [helpOpen, setHelpOpen] = useState(false)
  const helpButton = useRef<HTMLButtonElement>(null)

  // The email is drawn again a moment after the last change, as on the Newsletter page.
  useEffect(() => {
    const wait = window.setTimeout(() => setPreview({ monthLabel: '', subject, preheader: '', bodyHtml: body }), PREVIEW_PAUSE_MS)
    return () => window.clearTimeout(wait)
  }, [subject, body])

  // The draft kept as it changes, and taken away when it holds nothing; not once the letter is sent or scheduled.
  useEffect(() => {
    if (scheduled) return
    writeDraft(draft, { subject, bodyHtml: body, picked, typed }, subject.trim() === '' && !hasWords(body) && picked.length === 0 && typed.length === 0)
  }, [draft, subject, body, picked, typed, scheduled])

  // Once scheduled, the focus goes to what the page now says; once stopped, to the words that say so. A changed time
  // leaves the focus where it is, and its line, a polite region, says the new time.
  const scheduledId = scheduled?.scheduleId
  const stoppedWords = scheduled?.stopped
  const stoppedLine = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (scheduledId) doneHeading.current?.focus()
  }, [scheduledId])
  useEffect(() => {
    if (stoppedWords) stoppedLine.current?.focus()
  }, [stoppedWords])

  const list = sendList(picked, typed)
  const typedCount = list.filter(isTyped).length
  const memberCount = list.length - typedCount
  const sendState = posting ? 'posting' : asking ? 'asking' : 'ready'

  function openSheet(from: HTMLButtonElement) {
    opener.current = from
    setSheetOpen(true)
  }

  async function sendTest() {
    if (testing) return
    const held = testHeldWords(subject, body, ownEmail)
    if (held) return setBarSaid({ tone: 'not-sent', words: held })
    setTesting(true)
    setBarSaid({ tone: 'busy', words: 'Sending a test to your address.' })
    try {
      await sendTestCampaignEmail({ email: ownEmail, subject: subject.trim(), bodyHtml: body })
      setBarSaid({ tone: 'sent', words: `Test sent to ${ownEmail}.` })
    } catch (err) {
      setBarSaid({ tone: 'not-sent', words: refusalWords(err, 'No test was sent. Try again.') })
    } finally {
      setTesting(false)
    }
  }

  /** Review and send: what holds it back, said on the bar; else the one question. */
  function sendPress(from: HTMLElement | null) {
    const held = sendHeldWords(subject, body, list.length)
    if (held) return setBarSaid({ tone: 'not-sent', words: held })
    setBarSaid(null)
    askedFrom.current = from
    setScheduleError(null)
    setMinDay(todayCentral(Date.now()))
    setAsking({ willGet: list.length, subject: subject.trim() })
  }

  function payload() {
    return {
      subject: subject.trim(),
      bodyHtml: body,
      includeMemberIds: picked.map((p) => p.id),
      onlySelected: true as const,
      // The Media manager seat sends no typed addresses: the key is left out, never sent empty.
      ...(rule.typedAddresses ? { extraEmails: typed } : {}),
    }
  }

  /** The question answered: Send sends now and opens Sent; Not now closes it. */
  async function sendAnswer(yes: boolean) {
    if (!yes) return setAsking(null)
    setPosting(true)
    try {
      await createCampaign(payload())
      clearDraft(draft)
      setAsking(null)
      navigate(tabPath('sent'))
    } catch (err) {
      setAsking(null)
      setBarSaid({ tone: 'not-sent', words: refusalWords(err, 'The email could not be sent. Try again.') })
    } finally {
      setPosting(false)
    }
  }

  /** "Schedule for ...": the picked Central day and time sent as sendAt; a refusal said in the question. */
  async function schedule(day: string, time: string) {
    // One schedule at a time: a second press while the first is on its way sends nothing.
    if (scheduling || schedulingNow.current) return
    const chosen = pickedTime(day, time, Date.now())
    if (!chosen.ok) return setScheduleError(chosen.words)
    schedulingNow.current = true
    setScheduling(true)
    setScheduleError(null)
    try {
      const answer = await createCampaign({ ...payload(), sendAt: chosen.sendAt })
      clearDraft(draft)
      setAsking(null)
      setBigger(false)
      setSheetOpen(false)
      // Only an answer that says it waits for its time, by the id its schedule takes, is shown as scheduled; anything
      // else went as a send, which the Sent tab follows.
      if (answer.status !== 'scheduled' || !answer.scheduleId) {
        navigate(tabPath('sent'))
        return
      }
      setScheduled({ scheduleId: answer.scheduleId, sendAt: answer.sendAt ?? chosen.sendAt, subject: subject.trim(), total: answer.totalRecipients, stopped: null })
    } catch (err) {
      setScheduleError(refusalWords(err, 'It could not be scheduled. Try again.'))
    } finally {
      schedulingNow.current = false
      setScheduling(false)
    }
  }

  /** "Write another letter": an empty page again. */
  function startAgain() {
    setPicked([])
    setTyped([])
    setSearch('')
    setSubject('')
    setBody('')
    setStartHtml('')
    setBarSaid(null)
    setScheduled(null)
    setLetterKey((n) => n + 1)
  }

  function onDeskKey(event: KeyboardEvent<HTMLDivElement>) {
    if (!bigger) return
    if (event.key === 'Escape' && !event.defaultPrevented) {
      event.preventDefault()
      setBigger(false)
      return
    }
    if (event.key !== 'Tab') return
    const stops = tabStops(desk.current)
    if (stops.length === 0) return
    const first = stops[0]
    const last = stops[stops.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  if (scheduled) {
    return (
      <section aria-labelledby={`${ids}-done`} className="space-y-4" data-slot="people-scheduled">
        <h2 id={`${ids}-done`} ref={doneHeading} tabIndex={-1} className="text-xl font-bold text-ink outline-none">
          {PEOPLE_LETTER_TITLE}
        </h2>
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <p className="break-words text-[17px] font-semibold text-ink">{scheduled.subject}</p>
          {scheduled.stopped ? (
            <div ref={stoppedLine} tabIndex={-1} className="mt-2 outline-none" role="status">
              <MarkedLine words={scheduled.stopped} />
            </div>
          ) : (
            <>
              <div role="status" aria-atomic="true">
                <p className="mt-2 flex items-start gap-2 text-[15px] font-semibold text-ink" data-slot="scheduled-for">
                  <Clock className="mt-[3px] size-4 flex-none" aria-hidden="true" />
                  <span>{scheduledForWords(scheduled.sendAt) ?? 'Scheduled'}</span>
                </p>
              </div>
              <p className="mt-1 text-[15px] text-ink">
                It goes to {scheduled.total.toLocaleString('en-US')} {scheduled.total === 1 ? 'person' : 'people'}. The time is Central time.
              </p>
              <div className="mt-4">
                <ScheduleActions
                  scheduleId={scheduled.scheduleId}
                  subject={scheduled.subject}
                  sendAt={scheduled.sendAt}
                  onChanged={(sendAt) => setScheduled((now) => (now ? { ...now, sendAt } : now))}
                  onStopped={(words) => setScheduled((now) => (now ? { ...now, stopped: words } : now))}
                />
              </div>
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={startAgain} className="inline-flex min-h-11 items-center rounded-lg bg-brand-navy px-5 text-[15px] font-semibold text-white outline-none hover:bg-brand-navy/90 focus-visible:ring-3 focus-visible:ring-focus">
            Write another letter
          </button>
          <Link to={tabPath('sent')} className="inline-flex min-h-11 items-center font-medium text-ink underline outline-none focus-visible:ring-3 focus-visible:ring-focus">
            See it in Sent
          </Link>
        </div>
      </section>
    )
  }

  const tablet = !phone && !wide
  return (
    <div
      ref={desk}
      role={bigger ? 'dialog' : undefined}
      aria-modal={bigger || undefined}
      aria-label={bigger ? 'The letter, made bigger' : undefined}
      onKeyDown={onDeskKey}
      className={bigger ? BIGGER : IN_PLACE}
      data-slot="people-letter"
    >
      <div className={cn('flex flex-wrap items-center justify-between gap-x-3 gap-y-1', bigger ? 'px-4 pt-3 sm:px-5' : 'mb-3')}>
        <div className="min-w-0">
          <h2 className="text-xl font-bold text-ink">{PEOPLE_LETTER_TITLE}</h2>
          {!bigger && (
            <Link to={tabPath('write')} className="inline-flex min-h-11 items-center text-[15px] font-medium text-ink underline outline-none focus-visible:ring-3 focus-visible:ring-focus">
              Choose another kind of email
            </Link>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(tablet || bigger) && (
            <button ref={carry.hold('see')} type="button" aria-haspopup="dialog" aria-expanded={sheetOpen} onClick={(event) => openSheet(event.currentTarget)} className={QUIET_BUTTON}>
              <Eye className="size-4" aria-hidden="true" />
              {bigger ? 'Show the email' : 'See the email'}
            </button>
          )}
          {!bigger && (
            <button ref={helpButton} type="button" aria-haspopup="dialog" aria-expanded={helpOpen} onClick={() => setHelpOpen(true)} className={HEAD_BUTTON}>
              <CircleHelp className="size-4" aria-hidden="true" />
              Help
            </button>
          )}
        </div>
      </div>
      <div
        className={cn(
          bigger ? 'flex min-w-0 flex-1 flex-col px-4 pb-2.5 pt-2.5 sm:px-5' : 'pb-2.5 lg:grid lg:gap-x-8',
          !bigger && (previewHidden ? 'lg:grid-cols-[minmax(0,1fr)_auto]' : 'lg:grid-cols-[minmax(0,1fr)_312px]'),
        )}
      >
        <section aria-label="The letter" className={cn('@container min-w-0', bigger && 'flex flex-1 flex-col')}>
          <div className={cn('flex min-w-0 flex-col gap-2.5', bigger && 'flex-1')}>
            <div hidden={bigger} className="bg-background">
              <PeoplePicker
                look="letter"
                picked={picked}
                setPicked={setPicked}
                typed={typed}
                setTyped={setTyped}
                search={search}
                setSearch={setSearch}
                typedAllowed={rule.typedAddresses}
                boxId={pickerBox}
              />
            </div>
            <FromSubjectRow noFrom subject={subject} stacked={bigger} onSubjectChange={setSubject} />
            <LetterEditor
              key={letterKey}
              initialHtml={startHtml}
              month=""
              onMonthChange={() => {}}
              plain={{ heading: subject.trim() }}
              onChange={setBody}
              bigger={bigger}
              onBiggerChange={setBigger}
              onReady={(html) => setBody(html)}
            />
          </div>
        </section>
        {/* The email at the side, from 1024 pixels up; under it, the email is the sheet's, and while the letter fills the window, put away. */}
        <div hidden={bigger} className="mt-8 flex min-h-0 flex-col max-lg:hidden lg:mt-0">
          <SidePreview letter={preview} view={view} onView={setView} hidden={previewHidden} onHidden={setPreviewHidden} render={peopleEmail} title={THEY_WILL_GET}>
            {/* The count is said where it changes, in To; the card here shows it without saying it again. With typed
                addresses the page cannot tell whether one is a member's, so it shows who in words, not a number. */}
            {typedCount === 0 ? (
              <CountCard count={list.length} quiet />
            ) : (
              <div className="mt-3.5 rounded-xl border border-border bg-background px-4 pb-4 pt-3.5 text-[15px] text-ink shadow-sm" data-slot="who-card">
                <p className="font-semibold">{whoWords(memberCount, typedCount)}</p>
                <p className="mt-1">{TWICE_ONCE}</p>
              </div>
            )}
          </SidePreview>
        </div>
      </div>
      <EmailSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        letter={preview}
        render={peopleEmail}
        title={THEY_WILL_GET}
        returnFocus={() => [opener.current, carry.find('see')]}
        // The bar's line is behind the sheet, so what a test or a send answers is said in the sheet too.
        notice={<SheetTestNotice said={barSaid} />}
        sends={
          phone ? (
            <SheetSendRow
              send={{ state: sendState }}
              count={list.length}
              testing={testing}
              onTest={() => void sendTest()}
              onSend={() => sendPress(carry.find('sheet-send'))}
              onStop={() => {}}
              carry={carry}
              review
            />
          ) : undefined
        }
      />
      <FootBar
        phone={phone}
        bigger={bigger}
        count={list.length}
        onSeeEmail={openSheet}
        sheetOpen={sheetOpen}
        chooserOpen={false}
        cue={false}
        carry={carry}
        onTest={() => void sendTest()}
        testing={testing}
        onSendNotYet={() => {}}
        send={{ state: sendState }}
        onSend={() => sendPress(carry.find('send'))}
        said={barSaid}
        review
      />
      <SendQuestion
        asking={asking}
        // While a send or a schedule is on its way, neither answer, Escape nor Not now, closes the question.
        posting={posting || scheduling}
        onAnswer={(yes) => void sendAnswer(yes)}
        returnTo={() => (askedFrom.current?.isConnected ? askedFrom.current : carry.find('send'))}
        // With typed addresses the number is not known exactly, so the question names who, not how many.
        letter={typedCount === 0 ? PEOPLE_QUESTION : { ...PEOPLE_QUESTION, whom: 'the people in To' }}
        review={{
          summary: typedCount === 0 ? whoWords(memberCount, typedCount) : `${whoWords(memberCount, typedCount)}. ${TWICE_ONCE}`,
          choice: { alsoEnded: false, extraEmails: [] },
          reading: false,
          onChange: () => {
            // Back to To: the question gives the focus to its box as it closes.
            askedFrom.current = document.getElementById(pickerBox)
            setAsking(null)
            setBigger(false)
            setSheetOpen(false)
          },
        }}
        later={
          FEATURES.mailLater && asking
            ? {
                mode: 'send',
                warnings: { sameWords: false, sameStart: false, recent: false },
                suggestion: null,
                minDay,
                scheduling,
                error: scheduleError,
                onSchedule: (day, time) => void schedule(day, time),
              }
            : undefined
        }
      />
      {helpOpen && (
        <HelpWalkthrough
          width={wide ? 'desk' : phone ? 'phone' : 'tablet'}
          sendReady
          phoneSends
          steps={peopleSteps(wide ? 'desk' : phone ? 'phone' : 'tablet', rule.typedAddresses, FEATURES.mailLater)}
          onClose={() => setHelpOpen(false)}
          opener={() => helpButton.current}
        />
      )}
    </div>
  )
}
