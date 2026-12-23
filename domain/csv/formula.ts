// domain/csv/formula.ts
//
// The one rule that keeps typed text from running as a spreadsheet formula
// when a downloaded CSV is opened ("CSV injection"). Every CSV the site writes
// passes typed values (names, sections, notes) through it.
export function defuseFormula(s: string): string {
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
}
