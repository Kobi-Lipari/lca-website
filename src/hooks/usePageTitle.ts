import { useEffect } from 'react'
import { PAGES, tabTitle, type PageKey } from '@/lib/pageNames'

/** The address the site was opened at, which the canonical link the server wrote is for. */
const OPENED_AT = globalThis.location?.pathname

/**
 * Takes out the canonical link and its og:url once the visitor has moved to
 * another page: they name the page the site was opened at, and a phone's
 * Share button sends the canonical link in place of the address on screen.
 */
function dropOldAddress() {
  if (window.location.pathname === OPENED_AT) return
  for (const tag of document.head.querySelectorAll('link[rel="canonical"], meta[property="og:url"]')) tag.remove()
}

/** The page's meta description tag, made when the page's own head has none. */
function descriptionTag(): HTMLMetaElement {
  let tag = document.head.querySelector<HTMLMetaElement>('meta[name="description"]')
  if (!tag) {
    tag = document.createElement('meta')
    tag.name = 'description'
    document.head.appendChild(tag)
  }
  return tag
}

/**
 * Sets the browser tab's title to "<title> | Louisiana Chess Association",
 * and, when a description is given, the page's meta description; both go
 * back to what they were when the page is left.
 */
export function usePageTitle(title: string, description?: string) {
  useEffect(() => {
    dropOldAddress()
    const previous = document.title
    document.title = tabTitle(title)
    const tag = description ? descriptionTag() : null
    const before = tag?.getAttribute('content') ?? null
    if (tag && description) tag.setAttribute('content', description)
    return () => {
      document.title = previous
      if (tag) {
        if (before === null) tag.removeAttribute('content')
        else tag.setAttribute('content', before)
      }
    }
  }, [title, description])
}

/**
 * A public page's tab title and meta description, from its entry in src/lib/pageNames.ts. The home page's title is the
 * association's name alone, the one the server sends it with.
 */
export function usePageMeta(key: PageKey, name?: string) {
  usePageTitle(name ?? (key === 'home' ? '' : PAGES[key].name), PAGES[key].description)
}
