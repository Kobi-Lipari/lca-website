// src/areas/governance/articleHeadings.ts
//
// The bylaws as saved mark only some articles as headings; the others are
// paragraphs that read "Article II: Membership". This draws every one as a
// heading with an address of its own, and lists them for the contents. The
// saved text is not changed.

export interface Article {
  id: string
  label: string
}

/** A paragraph or heading that is an article's title and nothing else. */
const TITLE = /^Article\s+([IVXLC]+|\d+)(\s*[:.–—-]\s*[^.]{1,100})?$/

export function withArticleHeadings(html: string): { html: string; articles: Article[] } {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const articles: Article[] = []
  for (const el of [...doc.body.querySelectorAll(':scope > p, :scope > h1, :scope > h2, :scope > h3, :scope > h4')]) {
    const label = (el.textContent ?? '').replace(/\s+/g, ' ').trim()
    const number = TITLE.exec(label)?.[1]
    if (!number) continue
    const id = `article-${number.toLowerCase()}`
    if (articles.some((a) => a.id === id)) continue
    const heading = doc.createElement('h3')
    heading.id = id
    heading.className = 'scroll-mt-24'
    heading.textContent = label
    el.replaceWith(heading)
    articles.push({ id, label })
  }
  return { html: doc.body.innerHTML, articles }
}
