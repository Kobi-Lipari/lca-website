// src/lib/typeSwitches.ts
//
// The two type switches write one attribute each on <html>, and the rules in src/styles/serifTitles.css and
// src/styles/largerText.css read them (an attribute selector, so with a switch off no rule of either file matches
// anything and nothing is drawn differently).
//
//   data-serif-titles  serifTitles on, on every page but the staff pages (Admin, the workspace and Manage)
//   data-larger-text   largerText on
//
// src/main.tsx sets them before the first render, so the first paint is in the right type and nothing moves; the
// App's TypeSwitches (src/components/TypeSwitches.tsx) sets the serif one again when a visitor moves between a public
// page and a staff page.

/** The address starts that keep their own type: the staff tools. */
const STAFF_PATHS = ['/admin', '/workspace', '/manage'] as const

/** Whether an address is a staff page (so serifTitles leaves it alone). */
export function isStaffPath(pathname: string): boolean {
  return STAFF_PATHS.some((start) => pathname === start || pathname.startsWith(`${start}/`))
}

export interface TypeSwitchValues {
  readonly serifTitles: boolean
  readonly largerText: boolean
}

/** Writes the two attributes on `root` for the switches and the address. */
export function applyTypeSwitches(root: Element, features: TypeSwitchValues, pathname: string): void {
  const serif = features.serifTitles && !isStaffPath(pathname)
  if (serif) root.setAttribute('data-serif-titles', '')
  else root.removeAttribute('data-serif-titles')
  if (features.largerText) root.setAttribute('data-larger-text', '')
  else root.removeAttribute('data-larger-text')
}
