// domain/members/boardRole.ts
//
// A board seat's name as a visitor reads it. The names are kept by the
// admins and some were typed in older words, so the public pages (the Board
// page, the contact form's list of who to write to) read them through this
// one rule:
//
// - "US Chess", never "USCF" (docs/style/house-style.md, rule 2);
// - one person's seat is named in the singular: "US Chess Delegate", not
//   "USCF Delegates", even where two people share the seat;
// - the Secretary and Treasurer seat is "Secretary–Treasurer", written with
//   an en dash and no spaces, whether it was typed with a hyphen, a slash,
//   "&" or "and".
//
// Pure code: the site and its tests read the one rule.

/** The Secretary and Treasurer seat in any of the ways it has been typed. */
const SECRETARY_TREASURER = /\bSecretary\s*(?:[-–—/&]|\band\b)\s*Treasurer\b/gi

/** A seat's name for a visitor; text that needs no change comes back as it was. */
export function boardRoleLabel(role: string): string {
  return role
    .replace(/\bUSCF\b/gi, 'US Chess')
    .replace(/\b(US Chess Delegate)s\b/gi, '$1')
    .replace(SECRETARY_TREASURER, 'Secretary–Treasurer')
}
