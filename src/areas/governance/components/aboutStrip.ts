// src/areas/governance/components/aboutStrip.ts
//
// The look of the About area's row of section tabs with newAbout on: plain
// tabs on a thin rule, the tab on screen in the full ink and marked by a thick
// underline in the deeper gold (text-gold-ink, #866a1e in the light looks,
// 5.1:1 on white; the dark look's gold, #d8bf6a, on the navy page), which
// holds the 3:1 a marker needs where the brand gold, #c8a94a at 2.3:1, would
// not. The tab is also bolder, and its page says so with aria-current, so the
// mark is never colour alone. Both rows use it: AboutTabs on the About page's
// tabs and GovLayout's phone row on the pages beside them (the annual meeting
// and, until aboutChampions is on, the honor roll).

/** The row: the tabs on a thin rule that runs the whole width and scrolls with them on a phone. */
export const STRIP_ROW = 'flex w-max min-w-full border-b border-hairline'

/** A tab: at least 44 pixels tall, the underline in its own 3 pixel border, which sits over the rule. */
const TAB = 'relative -mb-px inline-flex min-h-11 items-center whitespace-nowrap border-b-[3px] px-3.5 text-sm transition-colors'

/** The tab on screen, and any other. */
export function stripTab(on: boolean): string {
  return `${TAB} ${on ? 'border-gold-ink font-semibold text-ink' : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground'}`
}
