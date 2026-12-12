// functions/utils/richText.ts
//
// The cleaner a governance document's words pass through before they are
// saved. It reads them with the Workers runtime's HTMLRewriter and keeps only
// what the editor writes (domain/richtext/allowlist.ts): any other tag is
// dropped and its words kept, script and its kind go with everything they
// hold, and every attribute but a link's address, target and rel, a numbered
// list's start and a code block's language is removed. A link's address is
// kept only when it is http, https, mailto, a site path or a jump to an anchor.
//
// Unwrapping a tag joins the text on either side of it, which can spell a new
// tag, so the words are cleaned again until a pass changes nothing, five at
// most; the result is then read once more, by the rewriter and "<" by "<", and
// a document that does not settle or that the rewriter cannot read is refused
// (null) rather than guessed at. The browser cleans it again before drawing
// it (src/lib/safeHtml.ts), from the same list.
import {
  KEPT_ATTRIBUTES, KEPT_TAGS, REMOVED_WITH_CONTENT, keptAttributeValue, linkRel,
} from '../../domain/richtext/allowlist'

const MAX_PASSES = 5

/** What a save answers when the document cannot be made safe. */
export const CONTENT_REFUSAL = 'This document holds markup that cannot be saved. Remove any pasted code and try again.'

type Rewritten = { tagName: string; attributes: IterableIterator<[string, string]> }

function cleanAttributes(el: Element): void {
  const tag = el.tagName.toLowerCase()
  const kept = KEPT_ATTRIBUTES[tag] ?? []
  const rel = tag === 'a' ? el.getAttribute('rel') : null
  for (const [name, value] of [...(el as unknown as Rewritten).attributes]) {
    const lower = name.toLowerCase()
    if (tag === 'a' && lower === 'rel') continue // settled below, from the link itself
    const next = kept.includes(lower) ? keptAttributeValue(tag, lower, value) : null
    if (next === null) el.removeAttribute(name)
    else if (next !== value) el.setAttribute(name, next)
  }
  if (tag === 'a') {
    const hasAddress = el.hasAttribute('href')
    // Written only when it changes, so a rel the editor wrote keeps its place among the attributes.
    if (!hasAddress) el.removeAttribute('rel')
    else if (rel !== linkRel(rel)) el.setAttribute('rel', linkRel(rel))
  }
}

async function cleanOnce(html: string): Promise<string> {
  const out = await new HTMLRewriter()
    .on('*', {
      element(el) {
        const tag = el.tagName.toLowerCase()
        if (REMOVED_WITH_CONTENT.has(tag)) el.remove()
        else if (!KEPT_TAGS.has(tag)) el.removeAndKeepContent()
        else cleanAttributes(el)
      },
      comments(comment) { comment.remove() },
    })
    .transform(new Response(`<div>${html}</div>`, { headers: { 'Content-Type': 'text/html' } }))
    .text()
  return out.replace(/^<div>/, '').replace(/<\/div>$/, '')
}

const KEPT_OPENING = new RegExp(`</?(?:${[...KEPT_TAGS].join('|')})(?=[\\s/>])`, 'iy')

/** True when every "<" in the result opens a kept tag; the cleaner writes the "<" of text as "&lt;". */
function onlyKeptTags(html: string): boolean {
  for (let at = html.indexOf('<'); at >= 0; at = html.indexOf('<', at + 1)) {
    KEPT_OPENING.lastIndex = at
    if (!KEPT_OPENING.test(html)) return false
  }
  return true
}

/** The rewriter's own reading of the result: kept elements only, and on each only kept attributes with kept values. */
async function rewriterAgrees(html: string): Promise<boolean> {
  let agrees = true
  await new HTMLRewriter()
    .on('*', {
      element(el) {
        const tag = el.tagName.toLowerCase()
        if (!KEPT_TAGS.has(tag)) { agrees = false; return }
        for (const [name, value] of [...(el as unknown as Rewritten).attributes]) {
          const allowed = tag === 'a' && name === 'rel'
            ? value === linkRel(value) && el.hasAttribute('href')
            : (KEPT_ATTRIBUTES[tag] ?? []).includes(name) && keptAttributeValue(tag, name, value) === value
          if (!allowed) agrees = false
        }
      },
    })
    .onDocument({ comments() { agrees = false }, doctype() { agrees = false } })
    .transform(new Response(html, { headers: { 'Content-Type': 'text/html' } }))
    .text()
  return agrees
}

/** The text without the control characters nobody types: every one below a space but tab, line feed, form feed and carriage return, and delete. */
function withoutControls(text: string): string {
  let out = ''
  for (const ch of text) {
    const code = ch.charCodeAt(0)
    const control = (code < 0x20 && code !== 9 && code !== 10 && code !== 12 && code !== 13) || code === 0x7f
    if (!control) out += ch
  }
  return out
}

/** The document cleaned to what the editor writes, or null when it cannot be made safe to show. */
export async function sanitizeDocumentHtml(html: string): Promise<string | null> {
  try {
    // A control character nobody types and a browser shows nothing for, but tab, line feed, form feed and carriage return.
    let out = withoutControls(html)
    for (let pass = 0; pass < MAX_PASSES; pass++) {
      const next = await cleanOnce(out)
      if (next === out) return onlyKeptTags(out) && (await rewriterAgrees(out)) ? out : null
      out = next
    }
    return null
  } catch {
    return null
  }
}
