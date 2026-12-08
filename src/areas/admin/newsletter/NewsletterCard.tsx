// src/areas/admin/newsletter/NewsletterCard.tsx
//
// The newsletter on My LCA, for everyone who may send it (an LCA admin, the President seat's holder and the Media
// manager seat's holder): the open letter's line, as the Newsletter page's top says it, a link to the page, and the
// saved templates by name with the weekday each last changed, each with Open, which opens the page with the template
// chooser open. It only reads: GET /api/admin/mail/newsletter/issue and .../templates. A read that fails leaves the
// line out; the link stays.
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Mail } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getNewsletterIssue } from '@/areas/admin/api'
import { LetterStateLine, SavedTemplatesList } from './LetterState'
import type { LetterStateSource } from './stateLine'

export const NEWSLETTER_CARD_HEADING = 'Newsletter'
export const NEWSLETTER_PAGE_LINK = 'Open the Newsletter page'

/** `headingLevel` is 3 on My LCA's roles tab, where the card sits under its role's heading; 2 everywhere else. */
export function NewsletterCard({ headingLevel = 2 }: { headingLevel?: 2 | 3 } = {}) {
  const Heading = headingLevel === 3 ? 'h3' : 'h2'
  const navigate = useNavigate()
  const [read, setRead] = useState<LetterStateSource | null | 'failed'>(null)

  useEffect(() => {
    let gone = false
    getNewsletterIssue('newsletter')
      .then((answer) => {
        if (!gone) setRead({ state: answer.state, later: answer.later ?? null })
      })
      .catch(() => {
        if (!gone) setRead('failed')
      })
    return () => {
      gone = true
    }
  }, [])

  return (
    <section aria-labelledby="newsletter-card-heading" data-slot="newsletter-card" className="mb-8 rounded-xl border bg-card p-6 shadow-sm">
      <Heading id="newsletter-card-heading" className="flex items-center gap-2 text-lg font-bold text-ink">
        <Mail className="size-5" aria-hidden="true" />
        {NEWSLETTER_CARD_HEADING}
      </Heading>
      {read !== null && read !== 'failed' && <LetterStateLine read={read} className="mt-3" />}
      {/* The card's one main action, a gold button as on every card beside it on My LCA (decision 119). */}
      <div className="mt-4">
        <Button asChild className="min-h-11 min-w-11 bg-lca-gold px-4 font-semibold text-brand-navy hover:bg-lca-gold/90">
          <Link to="/admin/newsletter">{NEWSLETTER_PAGE_LINK}</Link>
        </Button>
      </div>
      <SavedTemplatesList headingLevel={headingLevel} onOpen={() => navigate('/admin/newsletter?templates=open')} />
    </section>
  )
}
