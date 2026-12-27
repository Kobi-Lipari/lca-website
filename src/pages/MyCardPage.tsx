// src/pages/MyCardPage.tsx
//
// /dashboard/card, My card (WS13, routed with eventDayCard behind the
// sign-in): today's events for the signed-in person and their children, and
// the digital membership card. The card is drawn from the member My LCA
// already holds and makes no request of its own; the events come from GET
// /api/me/event-mode. The page's two blocks keep their height while they
// load, so nothing below them moves. With memberCardQr on, the card's signed QR
// (GET /api/me/card) sits under it with a full-screen "Show my card".
import { Navigate } from 'react-router-dom'

import { EventDayCards } from '@/areas/eventday/EventDayCard'
import { useEventDay } from '@/areas/eventday/useEventDay'
import { MemberCard } from '@/areas/membership/components/MemberCard'
import { MemberCardQr } from '@/areas/membership/components/MemberCardQr'
import { cardFacts } from '@/areas/membership/memberCardModel'
import { useMyCard } from '@/areas/membership/useMyCard'
import { LoadNotice } from '@/components/LoadNotice'
import { PageHero } from '@/components/PageHero'
import { useAuth } from '@/contexts/auth-context'
import { usePageTitle } from '@/hooks/usePageTitle'
import { SLOW_WORDS, useSlow } from '@/hooks/useSlow'
import { FEATURES } from '@/lib/features'
import { useSiteEventSetting } from '@/lib/siteSettings'

export function MyCardPage() {
  usePageTitle('My card')
  const { member, memberLoading, refreshMember } = useAuth()
  // eventDayCard, and Admin's Site settings: on for at least one event (the server answers only those events).
  const cardOn = useSiteEventSetting('eventDayCard', null)
  const { state, refresh } = useEventDay(cardOn)
  const qr = useMyCard(cardOn && FEATURES.memberCardQr, member?.id ?? null)
  const facts = cardFacts(member)
  // The member's load has ended with no member: it failed, and nothing else will ask again.
  const failed = !facts && memberLoading === false
  const [slow, restartSlow] = useSlow(!facts && !failed)
  const askAgain = () => { restartSlow(); void refreshMember() }
  if (!cardOn) return <Navigate to="/dashboard" replace />
  return (
    <div>
      <PageHero title="My card" subtitle="Your membership card, and where you stand in today’s events." backTo={{ to: '/dashboard', label: 'My LCA' }} />
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-8 sm:px-6 lg:grid-cols-2">
        <section aria-labelledby="my-card-heading" className="min-h-[22rem]">
          <h2 id="my-card-heading" className="mb-4 text-xl font-bold text-ink">Membership card</h2>
          {facts ? <MemberCard facts={facts} headingLevel={3} />
            : failed ? <LoadNotice alert words="Your card could not be loaded. Check your connection and try again." onRetry={askAgain} />
              : slow ? <LoadNotice words={SLOW_WORDS} onRetry={askAgain} />
                : <p role="status" className="text-sm text-ink-muted">Loading your card…</p>}
          {facts && FEATURES.memberCardQr && <MemberCardQr state={qr} />}
        </section>
        <section aria-labelledby="my-day-heading" className="min-h-[12rem]">
          <h2 id="my-day-heading" className="mb-4 text-xl font-bold text-ink">Today’s events</h2>
          <EventDayCards state={state} onRetry={refresh} />
        </section>
      </div>
    </div>
  )
}
