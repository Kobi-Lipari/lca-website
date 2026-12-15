// src/pages/AccessibilityPage.tsx
//
// /accessibility (legalPages, off until the board has approved the wording). A DRAFT that says only what the site's own
// tests hold it to: automated axe checks with the WCAG 2.0, 2.1 and 2.2 A and AA rules (test/a11y), controls of at
// least 44 pixels, and use with a keyboard. It does not claim the site conforms to any standard in full.
import { Link } from 'react-router-dom'
import { LegalList, LegalPage, LegalSection } from '@/areas/legal/LegalPage'
import { LEGAL_LINK } from '@/areas/legal/legalWords'

export function AccessibilityPage() {
  return (
    <LegalPage name="accessibility" title="Accessibility" subtitle="What we aim for, how we check it, and how to tell us about a problem.">
      <LegalSection id="aim" title="What we aim for">
        <p>
          We want everyone to be able to use this site, including people who use a keyboard, a screen reader, a phone or a larger text size. We build and check pages against the Web Content Accessibility Guidelines (WCAG) 2.2, level AA.
        </p>
      </LegalSection>

      <LegalSection id="checks" title="How we check">
        <LegalList>
          <li>Automated checks with the axe tool, using the WCAG 2.0, 2.1 and 2.2 A and AA rules, run on key pages at phone and desktop widths.</li>
          <li>Buttons, links and fields are made at least 44 pixels tall, so they are easy to hit with a thumb or a mouse.</li>
          <li>Pages are tested for use with a keyboard alone: you can reach every control with Tab, see where you are, and there is a &ldquo;Skip to content&rdquo; link at the top.</li>
          <li>Pages are tested for sideways scrolling at narrow widths and with larger text.</li>
          <li>You can choose Light, Dark or Automatic appearance in the footer.</li>
        </LegalList>
      </LegalSection>

      <LegalSection id="limits" title="What this does not promise">
        <p>
          Automated checks find only some problems, and we do not claim that every page meets WCAG 2.2 AA. Some pages, such as older documents posted as files, and content posted by clubs and tournament directors, may fall short.
        </p>
      </LegalSection>

      <LegalSection id="report" title="Tell us about a problem">
        <p>
          If something on the site is hard or impossible for you to use, please tell us on the{' '}
          <Link to="/contact" className={LEGAL_LINK}>Contact page</Link>. Say which page, what you were trying to do and what got in the way, and the device or assistive tool you use if you can. We will read every report and work on what we can fix. If you need information from a page in another form, ask in the same way.
        </p>
      </LegalSection>
    </LegalPage>
  )
}
