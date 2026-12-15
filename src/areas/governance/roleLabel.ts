// src/areas/governance/roleLabel.ts
//
// A board role as a visitor reads it. Seats are kept under the names the board gave them, and a visitor sees one
// person on each card, so the role is said in the singular ("US Chess Delegate", not "USCF Delegates"), with "US Chess"
// for the old letters (docs/style/house-style.md) and an en dash between the two jobs of a combined office
// ("Secretary – Treasurer", not "Secretary - Treasurer"). The stored name is never changed; an admin editing a seat
// still sees it as typed.

const SINGULAR: ReadonlyArray<[RegExp, string]> = [
  [/\bDelegates\b/g, 'Delegate'],
  [/\bRepresentatives\b/g, 'Representative'],
  [/\bDirectors\b/g, 'Director'],
  [/\bOfficers\b/g, 'Officer'],
]

export function roleLabel(role: string): string {
  let out = role.trim().replace(/\bUSCF\b/g, 'US Chess')
  for (const [plural, one] of SINGULAR) out = out.replace(plural, one)
  return out.replace(/\s+[-‐‑‒]\s+/g, ' – ').replace(/\s+/g, ' ')
}
