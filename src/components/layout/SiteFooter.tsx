// src/components/layout/SiteFooter.tsx
//
// The new footer (WS02 step 8), which src/components/layout/Footer.tsx draws
// with the chrome on (newNav and newLook, chromeOn in src/lib/nav.ts) at
// every width, as brief 1.4's footer and the decided board Nav-Footer-Final
// set it out. Everything it links to is the navigation model's
// (src/lib/nav.ts): the four columns from footerColumns, the brand block's
// buttons from FOOTER_BRAND_ACTIONS and the trust line's links from
// TRUST_LINE_LINKS (none since the chrome design review that followed
// decision 118), each an entry by id with its one label and its address
// as the switches stand, so a link waiting for its switch is not drawn and
// a link that moves with a switch moves here too. Nothing here names a
// label or an address of its own.
//
// One navy footer with a 3 pixel gold line along its top, in three parts:
//
// - the brand block, never folded (in the navy family's footer, it
//   opens with the official logo drawn large, 208 pixels from 768 up and 64
//   or 88 below, over the buttons, and says no sentence of its own): the rook mark (LcaMark), as the header
//   draws it, at 44 pixels in white on the navy with no plate, since the
//   chrome design review that followed decision 118 (the official logo was
//   here before), beside the association's name in words, so the mark is
//   hidden from screen readers; the board's one sentence; and the join slot, by the header's
//   rule (Join LCA for a visitor signed out, Renew once a membership has
//   expired, nothing for an active member), beside Donate, which takes the
//   phone's row alone when no join link is drawn;
// - the four columns, Play, Community, About and Help and contact, each a nav
//   named by its heading. From 768 pixels up the headings are plain and
//   every list shows. Below 768, and where the window's width cannot be
//   asked, each heading holds a button that opens and closes its list,
//   saying so with aria-expanded and naming the list with aria-controls:
//   every list starts closed (Contact started open until the chrome design
//   review that followed decision 118), each its own switch, and
//   nothing slides or turns slowly at any motion setting. A closed list
//   stays in the page, hidden, so the button always names a list. As the
//   window crosses 768 pixels the focus stays on the footer: a link whose
//   column closes hands it to that column's button, and a fold button that
//   goes hands it to its column's first link;
// - the base line, never folded: the trust line, its facts in a row with a
//   middle dot between them from 1024 pixels up, which a screen reader does
//   not read, in a row with a gap and no dot from 768 to 1023, where the row
//   wraps and a dot would begin a line,
//   and today's Appearance control, with a label of its own, so the page
//   never holds one id twice, its label and buttons wrapping where the row
//   has no room for them.
//
// Its three layouts, the phone's below 768 pixels (and where the width
// cannot be asked), the tablet's from 768 and the desktop's from 1024, are
// chosen from the same two widths the header asks (src/hooks/useWideScreen.ts),
// and so is the fold: every class that differs between them is picked here
// from that one answer, never by the stylesheet's breakpoints. Those are
// written in rem, which follow the browser's own font size, where the widths
// asked here are pixels, so with a larger or a smaller default font the two
// would part: plain headings over the phone's one column, or fold buttons in
// the tablet's two. The bars choose their forms the same way.
//
// Donate, the brand block's button and in no column, opens today's
// donation dialog until the Give page exists behind newMembership, then goes
// to /give. The dialog's code is fetched the first time it is asked for, as
// the header's is, inside the footer's own boundary (OnDemand), so a file
// that cannot be fetched closes the dialog and says so at the footer's top;
// the focus goes back to the Donate that was pressed.
//
// Its navy is the brand navy read through its variable, the navy that stays
// navy, not the navy band classes, whose gold focus ring rule would outrank
// a light surface's own; data-ring-ground="navy" gives its controls the gold
// ring, and the boundary's notice keeps the look's own on its light ground.
// The room the phone's dock needs under the footer's last line is the
// footer's own bottom padding (src/index.css), so the footer sets none.
import { lazy, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { ChevronDown, Mail } from 'lucide-react'
import { Link } from 'react-router-dom'
import { AppearanceControl } from '@/components/AppearanceControl'
import { LcaLogo } from '@/components/LcaLogo'
import { LcaMark } from '@/components/LcaMark'
import { OnDemand } from '@/components/layout/OnDemand'
import { focusIsHeld, joinSlotOf, useOnDemandPart } from '@/components/layout/headerParts'
import { TRUST_FACTS } from '@/components/layout/mastheadParts'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/auth-context'
import { useTabletScreen, useWideScreen } from '@/hooks/useWideScreen'
import { FEATURES } from '@/lib/features'
import { FOOTER_BRAND_ACTIONS, TRUST_LINE_LINKS, footerColumns, headerUtilities, navEntry, type FooterColumn, type NavId } from '@/lib/nav'
import { cn } from '@/lib/utils'

/** The donation dialog, fetched the first time one of the footer's Donate buttons is pressed. */
const DonateDialog = lazy(() => import('@/components/DonateButton').then((m) => ({ default: m.DonateDialog })))

/** The brand block's one sentence, as the decided board words it. */
const SENTENCE = 'Tournaments, clubs and scholastic chess across Louisiana.'


/** Whether a column's list is open when the footer is first drawn below 768 pixels: none is, so the phone's footer starts short. */
const opensAtStart = (column: FooterColumn) => column.links.length < 0

/**
 * A column's link: white, underlined on hover and when focused, 44 pixels
 * high. A word too long for
 * its line, such as the email address in a narrow column, breaks rather
 * than spill.
 */
const linkClass = (folds: boolean) =>
  cn(
    'inline-flex min-w-0 items-center gap-2 text-left [overflow-wrap:anywhere] underline-offset-4 hover:underline focus-visible:underline',
    folds ? 'min-h-11 text-[15px]' : 'min-h-11 text-[14.5px]',
  )

/** The brand block's two buttons: 48 pixels high in the phone's layout, side by side across the width, and 44 in the wider two. */
const brandButtonClass = (folds: boolean) => (folds ? 'h-12 px-4 text-[0.9375rem] font-semibold' : 'h-11 px-4 text-sm font-semibold')

/** Donate in the brand block: outlined in white on the navy, its line full white on hover, never a fill. */
const OUTLINED = 'inline-flex items-center justify-center rounded-lg border border-white/70 hover:border-white'

/** A link of the trust line: white and underlined, 44 pixels high in the phone's layout, where each is a line of its own. */
const trustLinkClass = (folds: boolean) => cn('inline-flex items-center underline decoration-white/55 underline-offset-[3px] min-h-11', folds && 'min-h-11')

/** What a footer link or button does when pressed: Donate opens the dialog, handed the button the focus goes back to. */
type OpenDonate = (from: HTMLElement) => void

/**
 * One entry as the footer draws it: a page as a router link, the Facebook
 * page and the email address as links that leave the site (the Facebook
 * page in a new tab), and Donate as the button that opens the donation
 * dialog while it has no address, then as a link.
 */
function EntryLink({ id, className, onDonate }: { id: NavId; className: string; onDonate: OpenDonate }) {
  const entry = navEntry(id)
  if (entry.href === null) {
    if (entry.does !== 'donate-dialog') return null
    return (
      <button type="button" onClick={(event) => onDonate(event.currentTarget)} className={className}>
        {entry.label}
      </button>
    )
  }
  if (entry.leavesSite) {
    return (
      <a href={entry.href} target={entry.newTab ? '_blank' : undefined} rel="noopener noreferrer" className={className}>
        {entry.kind === 'email' && <Mail aria-hidden="true" className="size-4 flex-none" />}
        {entry.label}
      </a>
    )
  }
  return (
    <Link to={entry.href} className={className}>
      {entry.label}
    </Link>
  )
}

interface FooterGroupProps {
  column: FooterColumn
  /** The phone's layout, below 768 pixels: the heading is a button over a list that opens and closes. */
  folds: boolean
  open: boolean
  onToggle: () => void
  onDonate: OpenDonate
  /** The fold button took the focus, and lost it, so the footer knows which column's button holds it. */
  onFoldFocus: (title: string) => void
  onFoldBlur: () => void
  /** The navy family's footer, whose links are set a little larger. */
  family?: boolean
}

/** One column: a nav named by its heading, or by the model's name for it, over its list. */
function FooterGroup({ column, folds, open, onToggle, onDonate, onFoldFocus, onFoldBlur, family }: FooterGroupProps) {
  const headingId = useId()
  const listId = useId()
  return (
    <nav aria-labelledby={column.name ? undefined : headingId} aria-label={column.name} data-slot="footer-column" className={folds ? 'border-t border-white/15' : undefined}>
      {folds ? (
        <h2 id={headingId}>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={listId}
            onClick={onToggle}
            onFocus={() => onFoldFocus(column.title)}
            onBlur={onFoldBlur}
            className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 text-left text-base font-semibold"
          >
            {column.title}
            <ChevronDown aria-hidden="true" className={cn('size-[18px] flex-none', open && 'rotate-180')} />
          </button>
        </h2>
      ) : (
        <h2 id={headingId} className="mt-1 mb-2.5 text-sm font-semibold uppercase tracking-[0.08em] text-lca-gold">
          {column.title}
        </h2>
      )}
      <ul id={listId} hidden={folds && !open} className={folds ? 'px-4 pb-2.5' : family ? '[&>li]:flex' : undefined}>
        {column.links.map((id) => (
          <li key={id}>
            <EntryLink id={id} className={linkClass(folds || !!family)} onDonate={onDonate} />
          </li>
        ))}
      </ul>
    </nav>
  )
}

export interface SiteFooterProps {
  /**
   * The navy family's footer (navyFamily): the brand block holds the official
   * logo, large, above its buttons, in the place of the small mark, the name
   * and the sentence, which the footer's bottom line already says. Left out,
   * the footer is as it was.
   */
  family?: boolean
}

export function SiteFooter({ family }: SiteFooterProps = {}) {
  const auth = useAuth()
  const wide = useWideScreen()
  const tablet = useTabletScreen()
  // The phone's layout, with the columns folded: below 768 pixels, and where the width cannot be asked. Every layout
  // choice below is made from this answer and wide, the desktop's from 1024, so the fold and the layout never part.
  const folds = !(wide || tablet)
  const appearanceLabel = useId()
  const donation = useOnDemandPart()
  /** The Donate the dialog was opened from, which the focus goes back to when it closes. */
  const donateFrom = useRef<HTMLElement | null>(null)
  // One switch a column, kept as long as the footer is drawn: across a page change and across 768 pixels.
  const [open, setOpen] = useState<Readonly<Record<string, boolean>>>(() => Object.fromEntries(footerColumns().map((column) => [column.title, opensAtStart(column)])))
  /** The footer itself, where the focus is looked for as the fold changes. */
  const footerRef = useRef<HTMLElement | null>(null)
  /** The column whose fold button holds the focus: noted as it takes it, and forgotten once the focus is seen to leave it. */
  const foldFocus = useRef<string | null>(null)
  /** The fold as the footer was last drawn, so the focus moves only when it changes, never on the first draw. */
  const foldedBefore = useRef(folds)

  // The focus kept as the window crosses 768 pixels. Narrowing below it, a
  // focused link in a column whose list is now closed would be hidden with the
  // focus on it, so the focus moves to that column's fold button, leaving the
  // column closed. Widening past it, the fold button that held the focus is
  // gone and the focus has fallen to the page, so it goes to the first link of
  // that button's column. Each move leaves the page where it is.
  useLayoutEffect(() => {
    if (foldedBefore.current === folds) return
    foldedBefore.current = folds
    const root = footerRef.current
    if (!root) return
    if (folds) {
      const active = document.activeElement
      const list = active instanceof Element && root.contains(active) ? active.closest('ul[hidden]') : null
      if (!list) return
      const toggles = [...root.querySelectorAll<HTMLButtonElement>('h2 > button[aria-controls]')]
      toggles.find((toggle) => toggle.getAttribute('aria-controls') === list.id)?.focus({ preventScroll: true })
      return
    }
    const title = foldFocus.current
    foldFocus.current = null
    if (title === null || focusIsHeld()) return
    const columns = [...root.querySelectorAll<HTMLElement>('[data-slot="footer-column"]')]
    const column = columns.find((nav) => nav.querySelector('h2')?.textContent === title)
    column?.querySelector<HTMLElement>('ul a, ul button')?.focus({ preventScroll: true })
  }, [folds])

  // The focus taken by anything but one of the footer's fold buttons forgets
  // the note, so a later widening moves nothing.
  useEffect(() => {
    const forget = (event: FocusEvent) => {
      const target = event.target
      if (target instanceof Element && target.matches('h2 > button[aria-controls]') && footerRef.current?.contains(target)) return
      foldFocus.current = null
    }
    document.addEventListener('focusin', forget)
    return () => document.removeEventListener('focusin', forget)
  }, [])

  const signedIn = !auth.loading && !!auth.user
  // The join slot by the header's rule: Join LCA for a visitor signed out, and for someone signed in Join LCA, Renew or nothing.
  const [, , slot] = headerUtilities({ signedIn, joinSlot: signedIn ? joinSlotOf(auth) : undefined })
  const join = slot ? navEntry(slot) : null
  const donate = navEntry('donate')
  const columns = footerColumns()
  // The navy family's footer from 768 up: the logo and the buttons under it at the left, the four columns beside them.
  const beside = !!family && !folds

  function openDonate(from: HTMLElement) {
    donateFrom.current = from
    donation.show()
  }

  function noteFoldFocus(title: string) {
    foldFocus.current = title
  }

  // Every blur the handler sees forgets the note. The one that comes as the
  // window widens and the button is taken out of the page comes while React
  // is changing the page, when it hands no event on, so the note is still
  // there for the move above.
  function forgetFoldFocus() {
    foldFocus.current = null
  }

  const trust = [
    ...TRUST_FACTS.map((fact) => ({ key: fact, item: <>{fact}</> })),
    ...TRUST_LINE_LINKS.map((id) => ({ key: id, item: <EntryLink id={id} className={trustLinkClass(folds)} onDonate={openDonate} /> })),
  ]

  return (
    <footer ref={footerRef} data-slot="site-footer" data-variant={family ? 'family' : undefined} data-ring-ground="navy" className="border-t-[3px] border-lca-gold bg-(--color-brand-navy) text-white print:hidden">
      {donate.href === null && donation.drawn && (
        <OnDemand
          notice="The donation form could not be loaded. Reload the page to try again."
          onFailed={() => donation.setOpen(false)}
          returnFocus={() => donateFrom.current}
          tries={donation.tries}
        >
          <DonateDialog open={donation.open} onOpenChange={donation.setOpen} returnFocus={() => donateFrom.current} />
        </OnDemand>
      )}
      {/* The phone's layout puts each part under the one before. In the navy family's footer the wider two set the logo
          at the left of the four columns, which are in two below 1024 and in one row from there, on the homepage's own
          width and left edge. Without the family, the tablet's sets the brand block across the top over the four columns
          in two, and the desktop's the brand block and the four columns in one row of five. */}
      <div className={cn('mx-auto', beside ? cn('max-w-[1200px] pt-12', wide ? 'px-10' : 'px-7') : cn('max-w-6xl', folds ? undefined : wide ? 'px-8 pt-[42px]' : 'px-6 pt-[42px]'))}>
        <div
          className={
            folds
              ? undefined
              : beside
                ? 'grid grid-cols-[clamp(160px,18vw,208px)_minmax(0,1fr)] items-start gap-x-[clamp(32px,5vw,72px)]'
                : cn('grid gap-x-8 gap-y-9', wide ? 'grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]' : 'grid-cols-2')
          }
        >
          <div data-slot="footer-brand" className={folds ? 'px-4 pt-6 pb-5' : wide || beside ? undefined : 'col-span-2'}>
            {/* The navy family's official logo, large, above the buttons: 208 pixels from 768 up, narrowing with a window
                under 1156 to no less than 160. On a phone it is 64, or with quietHeader 88 beside the name in words,
                since the page headers carry no logo then and this is its place on the site's pages. The picture carries
                its own white ground, so it reads the same on navy in light and dark, and keeps its box while it is on
                its way. Its words are empty since the footer's bottom line says the name. */}
            {beside && (
              <div data-slot="footer-logo" className="mb-6 [&>img]:h-auto [&>img]:w-full">
                <LcaLogo width={208} height={208} alt="" later />
              </div>
            )}
            {family && folds && FEATURES.quietHeader && (
              <div data-slot="footer-logo" className="mb-4 flex items-center gap-3.5 [&>img]:shrink-0">
                <LcaLogo width={88} height={88} alt="" later />
                <span className="font-[family-name:var(--font-fraunces,Georgia,serif)] text-xl leading-tight font-semibold tracking-[-0.01em]">Louisiana Chess Association</span>
              </div>
            )}
            {family && folds && !FEATURES.quietHeader && (
              <div data-slot="footer-logo" className="mb-4">
                <LcaLogo width={64} height={64} alt="" later />
              </div>
            )}
            {!family && (
              <>
                <div className="flex items-center gap-3">
                  <LcaMark title="" className="size-11" />
                  <span className="text-[17px] leading-tight font-bold">Louisiana Chess Association</span>
                </div>
                <p className={cn('mt-3.5 mb-4 text-sm leading-normal text-white/80', !folds && 'max-w-[270px]')}>{SENTENCE}</p>
              </>
            )}
            {/* Two columns on a phone only when a join link stands beside Donate, which otherwise takes the row. */}
            <div className={folds || beside ? cn('grid', join?.href ? 'grid-cols-2' : 'grid-cols-1', 'gap-2.5') : 'flex flex-wrap gap-2.5'}>
              {FOOTER_BRAND_ACTIONS.map((id) => {
                if (id === 'joinLca') {
                  return join?.href ? (
                    <Button key={id} asChild variant="gold" className={cn(brandButtonClass(folds), beside && 'px-2')}>
                      <Link to={join.href}>{join.label}</Link>
                    </Button>
                  ) : null
                }
                return <EntryLink key={id} id={id} className={cn(brandButtonClass(folds), OUTLINED, beside && 'px-2')} onDonate={openDonate} />
              })}
            </div>
          </div>
          {/* Beside the logo the columns have a grid of their own; elsewhere each is a child of the grid above. */}
          <div data-slot="footer-columns" className={beside ? cn('grid gap-x-6', wide ? 'grid-cols-[repeat(4,auto)] justify-between' : 'grid-cols-2 gap-y-7') : 'contents'}>
            {columns.map((column) => (
              <FooterGroup
                key={column.title}
                column={column}
                folds={folds}
                family={family}
                open={!!open[column.title]}
                onToggle={() => setOpen((now) => ({ ...now, [column.title]: !now[column.title] }))}
                onDonate={openDonate}
                onFoldFocus={noteFoldFocus}
                onFoldBlur={forgetFoldFocus}
              />
            ))}
          </div>
        </div>
        <div
          data-slot="footer-base"
          className={cn('border-t border-white/15 pt-4', folds ? 'px-4 pb-[22px]' : 'mt-[34px] flex flex-wrap items-center justify-between gap-x-6 gap-y-3 pb-5')}
        >
          {/* Its size before its line height: a size class that comes after one drops it when the two are joined. From 768
              to 1023 pixels the row wraps with its last fact first on the second line, so a gap parts the facts there and the
              dots between them are drawn from 1024 pixels up alone. */}
          <ul aria-label="About this site" data-slot="trust-line" className={cn(folds ? 'text-sm' : 'flex flex-wrap items-center text-sm', !folds && !wide && 'gap-x-6', 'leading-[1.45] text-white/80')}>
            {trust.map(({ key, item }, i) => (
              <li key={key} className="flex min-h-[26px] items-center">
                {wide && i > 0 && (
                  <span aria-hidden="true" className="mx-2.5 text-white/60">
                    ·
                  </span>
                )}
                {/* One run of words, so the space before the date is kept. */}
                <span>{item}</span>
              </li>
            ))}
          </ul>
          {/* Its label and its three buttons each wrap to a line of their own where the row has no room for them, as at
              320 pixels with WCAG's text spacing and at 390 with the text at twice its size, so the page never scrolls
              sideways. */}
          {!family ? (
            <AppearanceControl labelId={appearanceLabel} className={cn('flex-wrap [&>[role=group]]:flex-wrap', folds && 'mt-3')} />
          ) : (
            // The navy family's footer draws it as one line, Light · Dark · Automatic, its muted words in the footer's own white.
            <AppearanceControl labelId={appearanceLabel} line className={cn('justify-start [--hh-mute:currentColor]', folds && 'mt-3')} />
          )}
        </div>
      </div>
    </footer>
  )
}
