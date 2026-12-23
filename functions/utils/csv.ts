// functions/utils/csv.ts — CSV that opens cleanly in Excel and Google Sheets.

import { defuseFormula } from '../../domain/csv/formula'

/**
 * One cell. Quotes when needed, and defuses values starting with = + - @
 * so a name or note typed into the site can never run as a spreadsheet
 * formula when the file is opened ("CSV injection").
 */
export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return ''
  const s = defuseFormula(String(value))
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Header row plus data rows, with a BOM so Excel reads accents correctly. */
export function toCsv(header: string[], rows: unknown[][]): string {
  return '﻿' + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n'
}
