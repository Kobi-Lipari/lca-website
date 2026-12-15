// src/pages/TermsPage.tsx
//
// /terms (legalPages, off until the board has approved the wording). A DRAFT: short, plain terms for using the website
// and registering through it. It states how the site works and what we ask of visitors; it makes no claim about the
// association's legal status, and none about the law.
import { Link } from 'react-router-dom'
import { LegalList, LegalPage, LegalSection } from '@/areas/legal/LegalPage'
import { LEGAL_LINK } from '@/areas/legal/legalWords'

export function TermsPage() {
  return (
    <LegalPage name="terms" title="Terms of use" subtitle="Plain-language terms for using this website and registering through it.">
      <LegalSection id="using" title="Using the site">
        <p>
          This is the website of the Louisiana Chess Association (LCA). By using it you agree to these terms. Most of the site is open to everyone. Some parts need an account.
        </p>
      </LegalSection>

      <LegalSection id="account" title="Your account">
        <LegalList>
          <li>Give true details, and keep your password to yourself.</li>
          <li>You are responsible for what is done with your account.</li>
          <li>A parent or guardian manages a child&rsquo;s profile and registrations.</li>
          <li>LCA may limit or close an account that is misused.</li>
        </LegalList>
      </LegalSection>

      <LegalSection id="rules" title="What we ask of you">
        <LegalList>
          <li>Do not use the site to send spam, to harass anyone, or to try to get into parts you are not meant to see.</li>
          <li>Do not upload anything you do not have the right to share, or that shows another person without their say-so.</li>
          <li>Be courteous in messages to LCA, clubs and tournament directors.</li>
        </LegalList>
      </LegalSection>

      <LegalSection id="registrations" title="Registrations and payments">
        <LegalList>
          <li>Entries, memberships and donations are paid through Stripe, on Stripe&rsquo;s own page.</li>
          <li>Each event&rsquo;s page, and its director, sets that event&rsquo;s rules, sections and deadlines.</li>
          <li>
            The site does not give refunds by itself. If you need a refund or a change to an entry, ask through the <Link to="/contact" className={LEGAL_LINK}>Contact page</Link>; an LCA administrator looks at each request.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection id="content" title="Content on the site">
        <p>
          Results, rosters, news and other pages are posted by LCA, clubs and tournament directors, and can be wrong or out of date. If you see a mistake, tell us and we will look at it. Ratings come from US Chess and are theirs.
        </p>
      </LegalSection>

      <LegalSection id="availability" title="Availability and changes">
        <p>
          The site is provided as it is, and may be unavailable from time to time. We may change the site or these terms; the date at the top shows when this page last changed.
        </p>
      </LegalSection>

      <LegalSection id="more" title="More">
        <p>
          How we handle your information is on the <Link to="/privacy" className={LEGAL_LINK}>Privacy page</Link>. How we work on accessibility is on the <Link to="/accessibility" className={LEGAL_LINK}>Accessibility page</Link>. Questions go through the <Link to="/contact" className={LEGAL_LINK}>Contact page</Link>.
        </p>
      </LegalSection>
    </LegalPage>
  )
}
