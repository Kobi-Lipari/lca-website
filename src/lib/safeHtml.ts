// src/lib/safeHtml.ts
//
// The one place stored rich text is cleaned before the site draws it with
// dangerouslySetInnerHTML. It keeps what the editor writes and nothing else,
// from the same list the server cleans with before it saves
// (domain/richtext/allowlist.ts): the page reads the result as markup, so a
// document saved before the server's cleaner, or one that got past it, still
// cannot run script for a visitor.
//
// The words are read into an inert document (DOMParser runs no script and
// loads nothing), then written again into a new tree element by element:
// a kept tag is made fresh with only its kept attributes, any other tag is
// dropped and its words stay, script and its kind go with everything they
// hold, and comments are dropped. Nothing is copied from the parsed tree but
// text and the values the allowlist accepts. With no DOMParser to read with,
// the answer is nothing at all, never the words as they came.
import {
  KEPT_ATTRIBUTES, KEPT_TAGS, REMOVED_WITH_CONTENT, keptAttributeValue, linkRel,
} from '@domain/richtext/allowlist'

function copyChildren(from: Node, to: Node, doc: Document): void {
  for (const child of Array.from(from.childNodes)) {
    if (child.nodeType === 3) {
      to.appendChild(doc.createTextNode(child.nodeValue ?? ''))
    } else if (child.nodeType === 1) {
      const source = child as Element
      const tag = source.localName.toLowerCase()
      // Only HTML elements count: an svg or math a, p or code is not one of ours.
      if (source.namespaceURI !== 'http://www.w3.org/1999/xhtml' || REMOVED_WITH_CONTENT.has(tag)) continue
      if (!KEPT_TAGS.has(tag)) {
        copyChildren(source, to, doc)
        continue
      }
      const made = doc.createElement(tag)
      // In the order the words give them, so what the editor wrote comes out as it wrote it.
      for (const { name, value } of Array.from(source.attributes)) {
        if (tag === 'a' && name === 'rel') made.setAttribute('rel', linkRel(value))
        else if ((KEPT_ATTRIBUTES[tag] ?? []).includes(name)) {
          const kept = keptAttributeValue(tag, name, value)
          if (kept !== null) made.setAttribute(name, kept)
        }
      }
      // A link with an address always carries rel; one without keeps neither.
      if (tag === 'a') {
        if (!made.hasAttribute('href')) made.removeAttribute('rel')
        else if (!made.hasAttribute('rel')) made.setAttribute('rel', linkRel(null))
      }
      copyChildren(source, made, doc)
      to.appendChild(made)
    }
  }
}

/** The stored words cleaned to what the editor writes, ready for dangerouslySetInnerHTML. */
export function safeHtml(html: string | null | undefined): string {
  if (!html || typeof DOMParser === 'undefined') return ''
  const parsed = new DOMParser().parseFromString(`<body>${html}`, 'text/html')
  const out = parsed.implementation.createHTMLDocument('')
  copyChildren(parsed.body, out.body, out)
  return out.body.innerHTML
}
