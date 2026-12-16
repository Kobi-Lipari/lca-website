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
import { WhatYouGet } from '@/areas/membership/components/WhatYouGet'
import { WhatYourDuesDo } from '@/areas/membership/components/WhatYourDuesDo'
import { newestTreasurerReport } from '@/areas/membership/treasurerReport'
import { ACTION_SIZE } from '@/lib/brand'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { usePageMeta } from '@/hooks/usePageTitle'
import { PAGES, pageTrail } from '@/lib/pageNames'
import { TierChoice } from '@/pages/MembershipPage'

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
      <PageHero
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
          <Button asChild className={cn('bg-lca-gold text-brand-navy hover:bg-lca-gold/90', ACTION_SIZE)}>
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
          <TierCards signedIn={Boolean(user)} />
          <HouseholdOptimizer />
          {user && (
            <div id="join-or-renew" className="mt-8 scroll-mt-20">
              <h3 className="text-xl font-bold text-ink">Join or renew</h3>
              <TierChoice member={member} />
            </div>
          )}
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
