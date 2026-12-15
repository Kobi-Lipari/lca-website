// domain/format/html.ts
// Plain text made safe to put into HTML. Pure code shared by the site
// (`@domain/format/html`), the server functions and the workers (relative
// imports). No database, DOM, Workers types or React.
//
// Three strengths, each the set of characters its callers have always
// escaped, so the HTML they write is the same byte for byte:
// - escapeHtml: text and any quoted attribute, both quote marks included.
// - escapeHtmlAttribute: text and a double-quoted attribute; a single quote stays as it is.
// - escapeHtmlText: text between tags only; both quote marks stay as they are.
// The ampersand is always written first, so an entity is never escaped twice.

const ENTITIES: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

const entity = (ch: string): string => ENTITIES[ch] ?? ch

/** The ampersand, both angle brackets and both quote marks, as entities: safe in text and in any quoted attribute. */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, entity)
}

/** The ampersand, both angle brackets and the double quote, as entities: safe in text and in a double-quoted attribute. */
export function escapeHtmlAttribute(text: string): string {
  return text.replace(/[&<>"]/g, entity)
}

/** The ampersand and both angle brackets, as entities: safe between tags, not in an attribute. */
export function escapeHtmlText(text: string): string {
  return text.replace(/[&<>]/g, entity)
}
