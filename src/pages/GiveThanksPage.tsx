// src/pages/GiveThanksPage.tsx
//
// /give/thanks (WS12): where Stripe returns a donor who gave from /give.
// No name wall, no share buttons, no second ask.
import { Link } from 'react-router-dom'
import { Heart } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/usePageTitle'
import { ACTION_SIZE } from '@/lib/brand'
import { cn } from '@/lib/utils'

export function GiveThanksPage() {
  usePageTitle('Thank you')
  return (
    <div className="mx-auto max-w-lg px-6 py-16 text-center">
      <Heart className="mx-auto size-10 text-ink" aria-hidden />
      <h1 className="mt-4 text-2xl font-bold text-ink">Thank you</h1>
      <p className="mt-2 text-muted-foreground">Your gift is in. Your receipt is on its way to your email.</p>
      <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
        <Button asChild className={cn('bg-lca-gold text-brand-navy hover:bg-lca-gold/90', ACTION_SIZE)}>
          <Link to="/tournaments">See upcoming tournaments</Link>
        </Button>
        <Button asChild variant="outline" className={ACTION_SIZE}>
          <Link to="/membership">Back to Membership</Link>
        </Button>
      </div>
    </div>
  )
}
