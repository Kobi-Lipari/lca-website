// @vitest-environment jsdom
//
// usePageMeta (src/hooks/usePageTitle.ts): a page's tab title and meta
// description come from its entry in src/lib/pageNames.ts, and both go back
// to what they were when the page is left.
import { render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { usePageMeta, usePageTitle } from '@/hooks/usePageTitle'
import { PAGES, type PageKey } from '@/lib/pageNames'

function Page({ page, name }: { page: PageKey; name?: string }) {
  usePageMeta(page, name)
  return null
}

function Plain({ title }: { title: string }) {
  usePageTitle(title)
  return null
}

const description = () => document.head.querySelector('meta[name="description"]')?.getAttribute('content') ?? null

beforeEach(() => {
  document.head.innerHTML = '<title>Louisiana Chess Association</title><meta name="description" content="The shell\'s own words.">'
})

afterEach(() => {
  document.head.innerHTML = ''
})

describe('usePageMeta', () => {
  it('sets the title and the meta description of each page, each different', () => {
    const seen = new Set<string>()
    for (const key of Object.keys(PAGES) as PageKey[]) {
      const { unmount } = render(<Page page={key} />)
      expect(document.title, key).toBe(key === 'home' ? 'Louisiana Chess Association' : `${PAGES[key].name} | Louisiana Chess Association`)
      expect(description(), key).toBe(PAGES[key].description)
      seen.add(description() ?? '')
      unmount()
    }
    expect(seen.size).toBe(Object.keys(PAGES).length)
  })

  it('puts the title and the description back when the page is left', () => {
    const { unmount } = render(<Page page="board" />)
    expect(description()).toBe(PAGES.board.description)
    unmount()
    expect(document.title).toBe('Louisiana Chess Association')
    expect(description()).toBe('The shell\'s own words.')
  })

  it('takes a heading written by someone else for the title, and keeps the page\'s description', () => {
    render(<Page page="annualMeeting" name="Annual meeting 2027" />)
    expect(document.title).toBe('Annual meeting 2027 | Louisiana Chess Association')
    expect(description()).toBe(PAGES.annualMeeting.description)
  })

  it('makes the description tag when the head has none, and takes it away again', () => {
    document.head.innerHTML = '<title>Louisiana Chess Association</title>'
    const { unmount } = render(<Page page="contact" />)
    expect(description()).toBe(PAGES.contact.description)
    unmount()
    expect(description()).toBeNull()
  })
})

describe('usePageTitle', () => {
  it('writes "<title> | Louisiana Chess Association" and leaves the description alone', () => {
    render(<Plain title="A club" />)
    expect(document.title).toBe('A club | Louisiana Chess Association')
    expect(description()).toBe('The shell\'s own words.')
  })
})
