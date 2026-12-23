// src/pages/PrivacyPage.tsx
//
// The Privacy page at /privacy (the privacyPage switch, off). Every sentence is true of what the site's code does, and the
// comment over each section names the code it was read from: when that code changes, the sentence changes with it. It
// names Stripe, US Chess, Google and Facebook, which a visitor meets by name; the other services are named by what they do.
//
// Before the switch is turned on: a test message to PRIVACY_ADDRESS must reach the people who answer it, someone who knows
// must confirm that LCA has never sold or traded its members' details, and PRIVACY_UPDATED takes the day the page goes live.
import { LEGAL_LINK, LegalPage, LegalSection } from '@/areas/legal/LegalPage'
import { usePageMeta } from '@/hooks/usePageTitle'

/** Where a visitor writes about their details. */
export const PRIVACY_ADDRESS = 'support@louisianachess.org'
/** The day these words last changed. */
export const PRIVACY_UPDATED = '2026-12-23'

export function PrivacyPage() {
  usePageMeta('privacy')
  return (
    <LegalPage
      page="privacy"
      subtitle="What we keep, who sees it, and what is public."
      updated={PRIVACY_UPDATED}
      closing={<>We don&rsquo;t sell your information. When this page changes, the date at the top changes too.</>}
    >
      {/* functions/db/schema.ts (members, registrations, payments, support_tickets), functions/api/board/my-seats.ts (the photo) */}
      <LegalSection id="keep" title="What we keep">
        <p>
          Your name, email, US Chess ID, club, membership, tournament entries, payments and messages to us, and a photo if you serve on the board. We use them to run memberships, tournaments and this site, and to write to you.
        </p>
      </LegalSection>

      {/* functions/utils/auth.ts, functions/api/admin/clubs/[id]/roster.ts, functions/utils/admin/permissions.ts, functions/utils/uscf.ts, functions/utils/stripe.ts, functions/api/scan */}
      <LegalSection id="who" title="Who else sees it">
        <p>LCA administrators, your club&rsquo;s representative and the directors of events you enter.</p>
        <p>
          Outside companies run our sign-in, hosting, email and spam checks, and US Chess gives us your rating. You pay on Stripe&rsquo;s page, so your card number never reaches this site. Scoresheet photos go to an outside service that reads the moves.
        </p>
      </LegalSection>

      {/* functions/utils/events/publicAnswer.ts, functions/api/champions.ts */}
      <LegalSection id="public" title="What everyone can see">
        <p>Entry lists, pairings, results and champions show players&rsquo; names. Your account and payment details are not public.</p>
      </LegalSection>

      {/* src/lib/authClient.ts, src/lib/colorScheme.ts, src/areas/clubs/clubMap.ts, functions/api/facebook-posts.ts */}
      <LegalSection id="trackers" title="Trackers">
        <p>
          None for ads or analytics. Your browser keeps small items that make the site work, such as your sign-in. Maps load from Google, and news pictures may load from Facebook, so those companies can see your network address.
        </p>
      </LegalSection>

      {/* functions/api/admin/members/[id].ts: a member who has played is never deleted */}
      <LegalSection id="choices" title="Your choices">
        <p>
          Email <a href={`mailto:${PRIVACY_ADDRESS}`} className={LEGAL_LINK}>{PRIVACY_ADDRESS}</a> to see, correct or remove your details. Past results and payment records stay.
        </p>
      </LegalSection>
    </LegalPage>
  )
}
