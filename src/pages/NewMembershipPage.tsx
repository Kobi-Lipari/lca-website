// src/pages/NewMembershipPage.tsx
//
// The new /membership (WS12), shown instead of MembershipPage while the
// newMembership switch is on. Checkout is the one the old page already uses
// (TierChoice, createMembershipCheckout); only the page around it is new.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHero } from '@/components/PageHero'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/auth-context'
import { getGovernanceDocuments, type ApiGovernanceDocument } from '@/areas/governance/api'
import { HouseholdOptimizer } from '@/areas/membership/components/HouseholdOptimizer'
import { MembershipQuestions } from '@/areas/membership/components/MembershipQuestions'
import { MemberLookup } from '@/areas/membership/components/MemberLookup'
import { GiveLine } from '@/areas/membership/components/GiveLine'
import { TakesCareOfItself } from '@/areas/membership/components/TakesCareOfItself'
import { TierCards } from '@/areas/membership/components/TierCards'
import { FAMILY_MATH, PRICE_FOOTNOTE } from '@/areas/membership/components/tierCopy'
import { WhatYouGet } from '@/areas/membership/components/WhatYouGet'
import { WhatYourDuesDo } from '@/areas/membership/components/WhatYourDuesDo'
import { newestTreasurerReport } from '@/areas/membership/treasurerReport'
import { ACTION_SIZE } from '@/lib/brand'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { usePageMeta } from '@/hooks/usePageTitle'
import { pageTrail } from '@/lib/pageNames'
import { TierChoice, TierChooser } from '@/pages/MembershipPage'
import { FEATURES } from '@/lib/features'

export function NewMembershipPage() {
  usePageMeta('membership')
  const { user, member } = useAuth()
  const [report, setReport] = useState<ApiGovernanceDocument | null>(null)

  useEffect(() => {
    let live = true
    getGovernanceDocuments('treasurer')
      .then((docs) => { if (live) setReport(newestTreasurerReport(docs)) })
      .catch(() => { /* No report line is the honest fallback. */ })
    return () => { live = false }
  }, [])

  const active = member?.membership_status === 'active'
  const expired = member?.membership_status === 'expired'
  const ghost = 'border-white/40 bg-transparent text-white hover:border-lca-gold hover:text-white'

  return (
    <div>
      <PageHero photo="membership"
        title="Join 300+ Louisiana chess players"
        trail={pageTrail('membership')}
        subtitle="From $5 a year. Every membership gets the same four things; the price depends only on who it covers."
      >
        {active && member?.membership_expiry && (
          <p className="pt-4 text-sm text-white/90">
            You&rsquo;re a member through {formatDate(member.membership_expiry, { year: true })}.{' '}
            <Link to="/dashboard" className="font-medium underline">My LCA</Link>
          </p>
        )}
        {expired && (
          <p className="pt-4 text-sm text-white/90">
            Your membership ended{member?.membership_expiry ? ` ${formatDate(member.membership_expiry, { year: true })}` : ''}; renew to enter LCA events.
          </p>
        )}
        <div className="flex flex-wrap gap-3 pb-8 pt-5">
          {/* Outlined like the two beside it: the page's one gold button is the one that joins (the chooser's, or a member's checkout). */}
          <Button asChild variant="outline" className={cn(ACTION_SIZE, ghost)}>
            <a href="#tiers">See memberships</a>
          </Button>
          <Button asChild variant="outline" className={cn(ACTION_SIZE, ghost)}>
            <a href={user ? '#join-or-renew' : '/login'}>Renew</a>
          </Button>
          <Button asChild variant="outline" className={cn(ACTION_SIZE, ghost)}>
            <a href="#am-i-a-member">Am I a member?</a>
          </Button>
        </div>
      </PageHero>

      <WhatYouGet />

      <section id="tiers" aria-labelledby="tiers-heading" className="scroll-mt-20 bg-muted/30">
        <div className="mx-auto max-w-6xl px-6 py-10">
          <h2 id="tiers-heading" className="text-2xl font-bold text-ink">Pick by who it covers</h2>
          {user ? (
            <div id="join-or-renew" className="mt-8 scroll-mt-20">
              <h3 className="text-xl font-bold text-ink">Join or renew</h3>
              <TierChoice member={member} />
            </div>
          ) : FEATURES.membershipChooser ? (
            // Four rows on a phone and four cards from 640 pixels, one gold button that names the choice and its price and opens
            // the first question of the join form, and none of the cards has a button of its own (W23).
            <TierChooser />
          ) : (
            <TierCards signedIn={false} />
          )}
          {(user || FEATURES.membershipChooser) && (
            <>
              <p className="mt-4 text-sm text-muted-foreground">{FAMILY_MATH}</p>
              <p className="mt-1 text-sm text-muted-foreground">{PRICE_FOOTNOTE}</p>
            </>
          )}
          {/* Set apart from the chooser and its notes, so the two questions open on their own, well below the last membership. */}
          <div className="mt-8">
            <HouseholdOptimizer />
          </div>
        </div>
      </section>

      <MemberLookup />
      <WhatYourDuesDo report={report} />
      <TakesCareOfItself />
      <MembershipQuestions />
      <GiveLine />
    </div>
  )
}
