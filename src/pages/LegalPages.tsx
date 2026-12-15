// src/pages/LegalPages.tsx
//
// The Privacy, Terms and Accessibility pages (legalPages, off until the board has approved the wording), in one file so
// the build writes one chunk for the three (scripts/check-chunks.ts counts the files). DRAFTS.
//
// Privacy is written from what the site's code does, section by section; each statement was checked against the code
// named in the comment above its section, and it makes no claim about law or about anything the code does not do. If
// the code changes, the page must change with it. Terms is short, plain terms for the website and for registering through
// it; it makes no claim about the association's legal status and none about the law. Accessibility says only what the
// site's own tests hold it to (axe with the WCAG 2.0, 2.1 and 2.2 A and AA rules in test/a11y, controls of at least 44
// pixels, use with a keyboard) and claims no full conformance.
import { Link } from 'react-router-dom'
import { LegalList, LegalPage, LegalSection } from '@/areas/legal/LegalPage'
import { LEGAL_LINK } from '@/areas/legal/legalWords'

export function PrivacyPage() {
  return (
    <LegalPage name="privacy" title="Privacy" subtitle="What this website collects, why, who else sees it, and what is public.">
      <LegalSection id="who" title="Who this is about">
        <p>
          This is the website of the Louisiana Chess Association (LCA). This page describes what the site collects when you use it and who else handles it. If something here does not match what you see, please tell us on the{' '}
          <Link to="/contact" className={LEGAL_LINK}>Contact page</Link>.
        </p>
      </LegalSection>

      {/* functions/api/contact.ts, functions/api/support.ts, functions/utils/ticketAbuseGuard.ts, functions/utils/rateLimit.ts */}
      <LegalSection id="forms" title="What you give us in forms">
        <LegalList>
          <li>
            <strong>Contact and Support.</strong> Your name, email address, subject and message. Each message opens a support ticket that LCA administrators can read, and, if you chose a board seat, the person holding that seat. We email an acknowledgement to the address you typed. If you are signed in, the ticket is tied to your account so you can open it again from Support. To stop misuse, we count how many messages come from one place and to one email address in a day. The count is kept as a scrambled value, not as your network address.
          </li>
          <li>
            <strong>Create account.</strong> First and last name, email address and a password. Sign-in is run by our sign-in provider, Supabase. Your password goes to them and is not kept in LCA&rsquo;s own member records.
          </li>
          <li>
            <strong>Your profile and membership.</strong> Name, email, US Chess ID, club, membership type and expiry, and your US Chess rating, which the site looks up from US Chess using your ID. You may add a photo. A parent or guardian can link a child&rsquo;s profile to their own account.
          </li>
          <li>
            <strong>Registering for a tournament.</strong> The entry details the form asks for (such as your section), whether you ticked that you are under 18 for a scholastic event, and the status and amount of your payment.
          </li>
          <li>
            <strong>Suggest a club or Start a club.</strong> The club&rsquo;s name, its city or ZIP code, where and when it meets, and your name and email address. The report is saved and emailed to the representatives of that region, or to LCA administrators.
          </li>
          <li>
            <strong>Writing to a club.</strong> Your name, email address and message are sent by email to the club&rsquo;s contact. The site does not save the message itself.
          </li>
        </LegalList>
      </LegalSection>

      {/* functions/utils/spamCheck.ts, src/areas/clubs/components/SpamCheck.tsx */}
      <LegalSection id="spam" title="Spam check">
        <p>
          The club forms (Suggest a club, writing to a club and suggesting an update to a club&rsquo;s page) use Cloudflare Turnstile to tell people from programs. Your browser runs Turnstile&rsquo;s check and the site asks Cloudflare whether it passed. The site does not send your network address to Cloudflare for this and does not log the result.
        </p>
      </LegalSection>

      {/* functions/api/membership/checkout.ts, functions/api/donations/checkout.ts, functions/api/registrations.ts, functions/utils/stripe.ts */}
      <LegalSection id="payments" title="Payments">
        <p>
          Memberships, donations and entry fees are paid on a page run by Stripe. You type your card details on Stripe&rsquo;s page; they do not pass through this site. To start a payment the site tells Stripe the amount, what it is for, an internal reference and, when you are signed in, your email address. LCA keeps a record of the payment (what it was for, the amount, its status and Stripe&rsquo;s reference).
        </p>
      </LegalSection>

      {/* functions/utils/mail/*, functions/api/mail/ses-events.ts */}
      <LegalSection id="email" title="Email we send">
        <p>
          Receipts, replies to your messages, account emails and, if you are on the list, the newsletter and group emails are sent through a mail delivery service (the site is set up to use Amazon SES and Resend). Newsletters and group emails carry an unsubscribe link and a link to your email preferences. When a message bounces or is reported as spam, the service tells the site and the address is put on a do-not-send list.
        </p>
      </LegalSection>

      {/* functions/utils/scan/extract.ts, functions/utils/scan/retention.ts, domain/scanner/words.ts */}
      <LegalSection id="scanner" title="Scoresheet scanner">
        <p>
          When a member uploads a photo of a scoresheet, the photo is sent to Anthropic&rsquo;s model service to read the moves. Uploaded photos are deleted 30 days after the scan unless you keep one with a saved game. A sheet that could not be read is removed after 30 days. Sharing a junior&rsquo;s scanned games needs a guardian&rsquo;s OK recorded on the account.
        </p>
      </LegalSection>

      {/* src/lib/supabase.ts, src/lib/colorScheme.ts, src/components/AnnouncementBanner.tsx, src/areas/membership/useMyCard.ts, src/areas/events/components/WhatToBring.tsx, src/areas/workspace/deviceStore.ts, src/components/map */}
      <LegalSection id="storage" title="Cookies and what your browser keeps">
        <p>
          We found no analytics tools or advertising trackers in the site&rsquo;s code. The site keeps small items in your browser so it works:
        </p>
        <LegalList>
          <li>your signed-in session, kept by the sign-in service;</li>
          <li>your Light, Dark or Automatic choice;</li>
          <li>a note that you dismissed an announcement or a help message, and a checklist of what to bring to a scholastic event;</li>
          <li>for members, a copy of your member card, so it still shows with no signal;</li>
          <li>for tournament directors, saved entries waiting to be sent when the connection returns.</li>
        </LegalList>
        <p>
          Some pages load things from other companies, who see your network address as any website would: Google Maps on map pages, pictures from Facebook and Instagram in the news feeds, and Cloudflare&rsquo;s Turnstile on the club forms. Their own rules apply to what they keep.
        </p>
      </LegalSection>

      {/* functions/api/champions.ts, domain/households/publicName.ts, functions/utils/events/publicAnswer.ts, domain/settings/siteSettings.ts */}
      <LegalSection id="public" title="What is public">
        <LegalList>
          <li>Tournament pages show who has entered, and pairings, standings, results and winners. These show full names, including children&rsquo;s names in results.</li>
          <li>The State Champions page shows each champion&rsquo;s name, the year and title, and a photo where one has been added.</li>
          <li>The Board page shows board members&rsquo; names and, where given, photos and short bios.</li>
          <li>Club pages show the contact details a club has chosen to publish.</li>
          <li>Your account, ticket, payment and profile details are not public.</li>
        </LegalList>
      </LegalSection>

      {/* domain/households/publicName.ts, domain/settings/siteSettings.ts (rosterShortNames) */}
      <LegalSection id="children" title="Players under 18">
        <p>
          The site does not ask for a date of birth. It treats a player as under 18 when a guardian is linked to their profile or when their entry ticks the box saying so. LCA has a setting that, when an administrator turns it on, shows such players on the public list of who has entered as a first name and last initial. Results, standings and winners keep full names. A child&rsquo;s profile is managed through a parent or guardian&rsquo;s account.
        </p>
      </LegalSection>

      {/* wrangler.toml, functions/db/schema.ts */}
      <LegalSection id="hosting" title="Where it is kept">
        <p>
          The site, its database and its uploaded files are hosted on Cloudflare. Sign-in is run by Supabase, payments by Stripe, mail by the services named above, and scoresheet reading by Anthropic. We have no general time limit after which other records are deleted automatically.
        </p>
      </LegalSection>

      <LegalSection id="choices" title="Your choices">
        <p>
          To see, correct or remove what we hold about you, or to ask a question about this page, write to us on the{' '}
          <Link to="/contact" className={LEGAL_LINK}>Contact page</Link>. You can unsubscribe from newsletters with the link in any of them.
        </p>
      </LegalSection>
    </LegalPage>
  )
}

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
