// @vitest-environment jsdom
// test/unit/page-address-tags.test.tsx
// The canonical link and og:url the server writes name the page the site was
// opened at: they stay while that page is on screen, and go once the visitor
// moves to another page (src/hooks/usePageTitle.ts).
import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { usePageMeta } from '@/hooks/usePageTitle'

const TAGS = 'link[rel="canonical"], meta[property="og:url"]'
afterEach(() => {
  cleanup()
  document.head.innerHTML = ''
})

it('keeps the address tags on the page the site was opened at, and drops them on the next page', () => {
  document.head.innerHTML = '<link rel="canonical" href="https://www.example.org/tournaments"><meta property="og:url" content="https://www.example.org/tournaments">'
  const first = renderHook(() => usePageMeta('tournaments'))
  expect(document.head.querySelectorAll(TAGS)).toHaveLength(2)
  first.unmount()
  window.history.pushState({}, '', '/clubs')
  renderHook(() => usePageMeta('clubs'))
  expect(document.head.querySelectorAll(TAGS)).toHaveLength(0)
  expect(document.title).toBe('Clubs | Louisiana Chess Association')
})
