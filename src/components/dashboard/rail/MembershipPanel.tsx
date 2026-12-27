// src/components/dashboard/rail/MembershipPanel.tsx
//
// Membership of the rail (decision 126): the LCA membership card and the US
// Chess one, as My LCA draws them today, under the item's own heading (so
// their names are h3, not h2). The US Chess half is the existing
// UsChessMembership parts, unchanged.
import { CreditCard } from 'lucide-react'
import { Link } from 'react-router-dom'

import type { ApiMember } from '@/areas/membership/api'
import { UsChessBadge, UsChessMembershipDetail } from '@/areas/membership/components/UsChessMembership'
import { usChessState } from '@/areas/membership/usChess'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { longDayWords } from '@/components/dashboard/rail/railWords'
import { FEATURES } from '@/lib/features'

type Status = 'active' | 'expired' | 'none'

const STATUS: Record<Status, { label: string; className: string }> = {
  active: { label: 'Active', className: 'bg-ok-100 text-ok' },
  expired: { label: 'Expired', className: 'bg-destructive/10 text-destructive' },
  none: { label: 'No membership', className: 'bg-muted text-ink' },
}

export function MembershipPanel({ member, childIsMember = false }: { member: ApiMember | null; childIsMember?: boolean }) {
  const status = (member?.membership_status ?? 'none') as Status
  const badge = STATUS[status]
  const expiry = member?.membership_expiry
  return (
    <div id="membership" className="grid scroll-mt-24 gap-6 rounded-xl border bg-card p-6 shadow-sm lg:grid-cols-2 lg:divide-x">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CreditCard className="size-5 text-ink" aria-hidden="true" />
            <h3 className="text-lg font-bold text-ink">LCA membership</h3>
          </div>
          <span className={cn('w-fit rounded-full px-2.5 py-0.5 text-xs font-semibold', badge.className)}>{badge.label}</span>
        </div>
        <p className="mt-4 text-sm text-muted-foreground">
          {status === 'active' ? (
            <>Your LCA membership is valid through <span className="font-medium text-ink">{expiry ? longDayWords(expiry) : 'the date on your account'}</span>.</>
          ) : status === 'expired' ? (
            <>Your membership has expired{expiry ? <> (it ran through <span className="font-medium text-ink">{longDayWords(expiry)}</span>)</> : null}. Renew to keep your member benefits.</>
          ) : childIsMember ? (
            <>Your children are members. A membership of your own is optional.</>
          ) : (
            <>No LCA membership on this account yet.</>
          )}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {status === 'none' && childIsMember ? (
            <Button asChild variant="outline" className="min-h-11">
              <Link to="/membership">Join LCA</Link>
            </Button>
          ) : (
            <Button asChild variant="gold" className="min-h-11">
              <Link to={status === 'none' || !FEATURES.joinPath ? '/membership' : '/renew'}>{status === 'none' ? 'Join LCA' : 'Renew membership'}</Link>
            </Button>
          )}
          {status === 'none' && (
            <Button asChild variant="outline" className="min-h-11">
              <Link to="/membership/success">Check my last payment</Link>
            </Button>
          )}
        </div>
      </div>
      <div className="lg:pl-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-bold text-ink">US Chess membership</h3>
          <UsChessBadge state={usChessState(member?.uscf_id, member?.uscf_expiration)} />
        </div>
        <div className="mt-4">
          <UsChessMembershipDetail uscfId={member?.uscf_id} expiration={member?.uscf_expiration} />
        </div>
      </div>
    </div>
  )
}
