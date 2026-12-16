// domain/richtext/allowlist.ts
//
// What the site's rich-text editor (tiptap's starter kit with its link
// extension, src/areas/governance/components/RichTextEditor.tsx) can write,
// and so the only markup a stored governance document may hold. Both
// cleaners read this one list: the server's, which cleans a document before
// it is saved (functions/utils/richText.ts), and the browser's, which cleans
// it again before it is drawn (src/lib/safeHtml.ts).
//
// Kept: paragraphs, line breaks, headings 1 to 6, bold, italic, underline,
// strike, bullet and numbered lists, quotes, rules, code and code blocks,
// and links. The editor has no tables and no pictures, so neither is kept.
// Any other tag is dropped and its words stay; the tags in REMOVED_WITH_CONTENT
// go with everything they hold.

/** Tags kept. Every attribute not named in KEPT_ATTRIBUTES is removed from them. */
export const KEPT_TAGS: ReadonlySet<string> = new Set([
  'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'li', 'a', 'blockquote', 'hr', 'code', 'pre',
])

/**
 * Tags removed with everything inside. script runs code, style restyles the
 * page, iframe, object, embed, frame and the like load other pages, form and
 * its controls collect input, and svg, math and template hold markup that is
 * read by other rules. A browser, and the Workers rewriter, read the inside of
 * textarea, title, noscript, xmp, noembed, noframes and plaintext as raw text,
 * so unwrapping them would hand that text on as live markup.
 */
export const REMOVED_WITH_CONTENT: ReadonlySet<string> = new Set([
  'script', 'style', 'iframe', 'frame', 'frameset', 'object', 'embed', 'applet',
  'form', 'input', 'button', 'select', 'option', 'optgroup', 'textarea', 'label', 'fieldset',
  'img', 'picture', 'source', 'video', 'audio', 'track', 'canvas', 'map', 'area',
  'link', 'meta', 'base', 'head', 'title',
  'noscript', 'xmp', 'noembed', 'noframes', 'plaintext',
  'template', 'svg', 'math', 'dialog', 'portal',
])

/** The attributes each kept tag may carry; none other is kept. */
export const KEPT_ATTRIBUTES: Readonly<Record<string, readonly string[]>> = {
  a: ['href', 'target', 'rel'],
  ol: ['start'],
  code: ['class'],
}

/**
 * True for a link address that is safe to keep: http, https or mailto, a site
 * path, or a jump to an anchor on the same page. Judged on the address as a
 * browser reads it (character references already decoded, as both cleaners
 * get it), so a control character or a space inside it, which a browser would
 * drop or split on, and a quote or an angle bracket, refuse the address.
 */
export function isSafeHref(raw: string): boolean {
  const url = raw.trim()
  if (!url) return false
  for (let i = 0; i < url.length; i++) {
    const code = url.charCodeAt(i)
    if (code <= 0x20 || (code >= 0x7f && code <= 0x9f)) return false
    if (code === 0x22 || code === 0x27 || code === 0x3c || code === 0x3e || code === 0x60) return false
  }
  if (url.startsWith('#')) return true
  if (url.startsWith('/')) return url.length === 1 || (url[1] !== '/' && url[1] !== '\\')
  return /^(?:https?:\/\/[^/\\]|mailto:)/i.test(url)
}

/** The value a kept attribute may carry, or null when it is dropped. The value is as a browser reads it. */
export function keptAttributeValue(tag: string, name: string, value: string): string | null {
  if (tag === 'a') {
    if (name === 'href') return isSafeHref(value) ? value.trim() : null
    if (name === 'target') return value === '_blank' ? '_blank' : null
    return null // rel is written by rel() below, from the link itself
  }
  if (tag === 'ol' && name === 'start') return /^[1-9][0-9]{0,3}$/.test(value) ? value : null
  if (tag === 'code' && name === 'class') return /^language-[a-z0-9_+-]{1,30}$/i.test(value) ? value : null
  return null
}

/** A link's rel: always noopener and noreferrer, with nofollow when the editor wrote it. */
export function linkRel(original: string | null): string {
  const hasNofollow = (original ?? '').toLowerCase().split(/\s+/).includes('nofollow')
  return hasNofollow ? 'noopener noreferrer nofollow' : 'noopener noreferrer'
}
