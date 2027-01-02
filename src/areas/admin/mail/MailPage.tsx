// src/areas/admin/mail/MailPage.tsx
//
// The Email page, /admin/mail (decisions 109 and 110, ws16-mail-page-plan-v2.md, option A), drawn only while
// mailOnePage is on (src/App.tsx). Three tabs, kept in the address as ?tab=:
// - Write: what is being sent, as cards. Start opens the tool for that kind of email: the Newsletter page for the
//   newsletter and the advertisement, and, on the Write tab itself (?tab=write&kind=people), the letter to chosen
//   people (PeopleLetter.tsx).
// - Requests: club requests to announce an event.
// - Sent: every send, with Stop on one that is sending, then the Not delivered list (SentTab.tsx).
//
// Who is let in, as the Newsletter page lets them in: the LCA admins and the President seat's holder, who send
// everything, and the Media manager seat's holder on the server's answer, who sends the newsletter, the advertisements
// and, since decision 110, a letter to chosen people to members picked by name. An LCA Observer who holds neither
// reads why; anyone else goes to Admin.
import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { Inbox, Megaphone, Newspaper, Users } from 'lucide-react'

import { PageHero } from '@/components/PageHero'
import { useAuth } from '@/contexts/auth-context'
import { holdsPresidentSeat, mediaManagerMayCall, presidentMayCall } from '@/areas/admin/roles'
import { useMediaManagerAnswer } from '@/areas/admin/mediaManagerAnswer'
import { usePageTitle } from '@/hooks/usePageTitle'
import { FEATURES } from '@/lib/features'
import { cn } from '@/lib/utils'
import { MAIL_TABS, TAB_WORDS, WRITE_NEWSLETTER_PATH, chosenPeopleRule, tabAsked, tabPath, waitingCount, writeCards, writeKindAsked, type MailSender, type MailTab, type WriteCard } from './mailTabs'
import { PEOPLE_LETTER_TITLE, PeopleLetter } from './PeopleLetter'
import { SentTab } from './SentTab'
import { RequestsList } from './RequestsList'
import { getOpenAnnounceRequests } from '@/lib/api'

/** Whether the Requests tab lists the club requests: mailAsk and the tab's own switch, both on. */
const requestsOn = () => FEATURES.mailAsk && FEATURES.mailRequestsTab

/** Why an LCA Observer who sends no email is not shown the page. */
const EMAIL_PAGE_ONLY = 'The Email page is for LCA admins and the holders of the President and Media manager seats.'

const CARD_ICONS: Record<WriteCard['id'], typeof Newspaper> = {
  newsletter: Newspaper,
  tournament: Megaphone,
  people: Users,
}

/** The tab row: links kept in the address, each at least 44 pixels tall; the open one is marked in words for a screen reader and by its bar and weight on screen. */
function TabRow({ open, waiting }: { open: MailTab; waiting: number }) {
  return (
    <nav aria-label="Email" className="border-b border-border">
      <ul className="-mb-px grid grid-cols-3 sm:flex sm:gap-2">
        {MAIL_TABS.map((tab) => {
          const current = tab === open
          return (
            <li key={tab}>
              <Link
                to={tabPath(tab)}
                aria-current={current ? 'page' : undefined}
                className={cn(
                  'flex min-h-11 items-center justify-center border-b-[3px] px-4 text-[15px] outline-none focus-visible:ring-3 focus-visible:ring-focus',
                  current ? 'border-ink font-bold text-ink' : 'border-transparent font-medium text-muted-foreground hover:text-ink hover:underline',
                )}
              >
                {TAB_WORDS[tab]}
                {tab === 'requests' && waiting > 0 && ' '}
                {tab === 'requests' && waiting > 0 && (
                  <span className="ml-1.5 rounded-full bg-brand-navy px-2 py-0.5 text-xs font-bold text-white">
                    {waiting}<span className="sr-only"> waiting</span>
                  </span>
                )}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

function WriteTab({ sender }: { sender: MailSender }) {
  const cards = writeCards(sender, FEATURES.mailTournaments)
  return (
    <section aria-labelledby="mail-write-heading">
      <h2 id="mail-write-heading" className="text-xl font-bold text-ink">What are you sending?</h2>
      <ul className={cn('mt-4 grid gap-4', cards.length === 3 ? 'md:grid-cols-3' : cards.length === 2 ? 'md:grid-cols-2' : 'md:max-w-sm')}>
        {cards.map((card) => {
          const Icon = CARD_ICONS[card.id]
          return (
            <li key={card.id} className="flex flex-col rounded-xl border bg-card p-5 shadow-sm">
              {/* On a phone the mark sits beside its title, to save height; from 640 pixels it stands above it. */}
              <div className="flex items-center gap-3 sm:block">
                <Icon className="size-6 shrink-0 text-ink" aria-hidden="true" />
                <h3 className="min-w-0 text-lg font-bold text-ink sm:mt-3">{card.title}</h3>
              </div>
              <p className="mt-2 flex-1 text-[15px] text-ink sm:mt-1">{card.line}</p>
              <Link
                to={card.to}
                className="mt-4 inline-flex min-h-11 items-center justify-center self-start rounded-lg bg-brand-navy px-5 text-[15px] font-semibold text-white outline-none hover:bg-brand-navy/90 focus-visible:ring-3 focus-visible:ring-focus"
              >
                Start<span className="sr-only">: {card.title}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** The page's line under its title, naming exactly the kinds of email the Write tab offers. */
function subtitleFor(cards: WriteCard[]): string {
  const names = cards.map((card) => card.title.replace(/^The /, 'the ').replace(/^A /, 'a '))
  const list = names.length < 3 ? names.join(' or ') : `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`
  return `Write ${list}, and see what was sent.`
}

function RequestsTab({ onCount, mayCall }: { onCount: (count: number) => void; mayCall: boolean }) {
  if (requestsOn()) {
    return (
      <section aria-labelledby="mail-requests-heading">
        <h2 id="mail-requests-heading" tabIndex={-1} className="text-xl font-bold text-ink outline-none">Requests</h2>
        <p className="mt-1 text-sm text-muted-foreground">Club requests to announce an event, oldest first. Nothing goes out until it is sent from the advertisement.</p>
        {mayCall ? (
          <RequestsList onCount={onCount} />
        ) : (
          <p className="mt-4 text-sm text-ink">
            <Link to="/account/security" className="inline-flex min-h-11 items-center font-medium underline outline-none focus-visible:ring-3 focus-visible:ring-focus">Set up two-factor sign-in</Link> to see the requests.
          </p>
        )}
      </section>
    )
  }
  return (
    <section aria-labelledby="mail-requests-heading">
      <h2 id="mail-requests-heading" className="text-xl font-bold text-ink">Requests</h2>
      <p className="mt-1 text-sm text-muted-foreground">Club requests to announce an event, oldest first.</p>
      <div className="mt-4 flex items-start gap-3 rounded-xl border bg-card p-5">
        <Inbox className="mt-0.5 size-5 flex-none text-muted-foreground" aria-hidden="true" />
        {FEATURES.mailAsk ? (
          <p className="text-[15px] text-ink">
            Club requests are with the tournament advertisement.{' '}
            <Link to={`${WRITE_NEWSLETTER_PATH}?kind=tournament`} className="inline-flex min-h-11 items-center font-medium underline outline-none focus-visible:ring-3 focus-visible:ring-focus">See the requests</Link>
          </p>
        ) : (
          <p className="text-[15px] text-ink">No club has asked LCA to announce an event.</p>
        )}
      </div>
    </section>
  )
}

export function MailPage() {
  const [params] = useSearchParams()
  const tab = tabAsked(params.get('tab'))
  const { role, seats, assuranceLevel } = useAuth()
  const answer = useMediaManagerAnswer()
  const president = holdsPresidentSeat(seats)
  const asThemselves = role === 'lca_admin' || president
  // The letter to chosen people, on Write, for whoever may write one; anyone else sees Write's cards.
  const people = tab === 'write' && writeKindAsked(params.get('kind')) === 'people' && chosenPeopleRule(asThemselves ? 'everything' : 'newsletterOnly').write
  usePageTitle(people ? `Email · ${PEOPLE_LETTER_TITLE}` : `Email · ${TAB_WORDS[tab]}`)
  // How many requests wait, for the tab's count: read once as the page opens while the tab lists them, and kept up
  // to date by the tab itself.
  const [waiting, setWaiting] = useState(0)
  const onCount = useCallback((count: number) => setWaiting(count), [])
  const letIn = asThemselves || answer.mediaManager
  const mayCall = role === 'lca_admin' || (president ? presidentMayCall(assuranceLevel) : mediaManagerMayCall(answer.secondFactor))
  const onRequestsTab = tab === 'requests'
  useEffect(() => {
    // On the Requests tab the list reads the requests itself and gives the count, so they are not read twice.
    if (!requestsOn() || !letIn || !mayCall || onRequestsTab) return
    let cancelled = false
    getOpenAnnounceRequests().then((read) => { if (!cancelled) setWaiting(waitingCount(read.requests)) }).catch(() => {})
    return () => { cancelled = true }
  }, [letIn, mayCall, onRequestsTab])

  if (!asThemselves && answer.asking) {
    return (
      <div className="mx-auto flex max-w-6xl items-center justify-center px-4 sm:px-6 py-24">
        <p role="status" className="text-muted-foreground">Loading...</p>
      </div>
    )
  }
  if (!asThemselves && !answer.mediaManager) {
    if (role !== 'lca_observer') return <Navigate to="/admin" replace />
    return (
      <div>
        <PageHero title="Email" size="compact" />
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
          <p role="status" className="text-ink">{EMAIL_PAGE_ONLY}</p>
        </div>
      </div>
    )
  }

  const sender: MailSender = asThemselves ? 'everything' : 'newsletterOnly'

  return (
    <div>
      <PageHero
        title="Email"
        subtitle={subtitleFor(writeCards(sender, FEATURES.mailTournaments))}
        size="compact"
      />
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
        <TabRow open={tab} waiting={waiting} />
        <div className="pt-6">
          {tab === 'write' && (people ? <PeopleLetter sender={sender} mayCall={mayCall} /> : <WriteTab sender={sender} />)}
          {tab === 'requests' && <RequestsTab onCount={onCount} mayCall={mayCall} />}
          {tab === 'sent' && <SentTab sender={sender} mayCall={mayCall} />}
        </div>
      </div>
    </div>
  )
}
