// src/areas/scanner/components/kitSheets.ts
//
// The printed notation kit's sheets and its fixed words (WS15 part 8), in
// one place for /scanner/kit, its print pages (/scanner/kit/:sheet), the
// Scholastic page's kit line and scripts/kit-pdfs.ts, which writes each
// sheet's PDF into public/kit from its print page. This file imports
// nothing, so the script can read it as it is.

export type KitSheetSlug = 'cheat-sheet' | 'how-to-scan' | 'blank-scoresheet'

export interface KitSheet {
  /** The print page's address: /scanner/kit/<slug>. */
  slug: KitSheetSlug
  /** The sheet's name, as the links and the PDF's title give it. */
  title: string
  /** The PDF under public/, as the site serves it. */
  pdf: string
}

export const KIT_SHEETS: readonly KitSheet[] = [
  { slug: 'cheat-sheet', title: 'Notation cheat sheet for kids', pdf: '/kit/notation-cheat-sheet.pdf' },
  { slug: 'how-to-scan', title: 'How to scan a scoresheet', pdf: '/kit/how-to-scan.pdf' },
  { slug: 'blank-scoresheet', title: 'Blank scoresheet', pdf: '/kit/blank-scoresheet.pdf' },
]

/** The sheet a print page's address names, or null. */
export function kitSheet(slug: string | undefined): KitSheet | null {
  return KIT_SHEETS.find((s) => s.slug === slug) ?? null
}

/** Where the scanner is, as the printed sheets write it (no QR code: the address in words). */
export const SCANNER_ADDRESS = 'louisianachess.org/scanner'

/** The scanner's rules as the scoresheet's head gives them. */
export const SCANNER_RULES = 'Log in · members only · up to 20 scans a day'

/** The cards' fine print: the scanner's rules and how long a photo is kept. */
export const KIT_FINE_PRINT = 'Log in to scan · members only · up to 20 scans a day · Photos are kept 30 days, then deleted, unless you keep one with its game'

/** The words a blank scoresheet gives beside its header. */
export const BLANK_SHEET_NOTE = 'Write the event, round and board so the scanner can file the game'
