// test/unit/helpers/fixedPageFiles.ts
//
// The function files of the public fixed pages, one for each page in
// src/lib/pageNames.ts but the home page. test/unit/fixed-pages.test.ts holds
// the tree to this list; the tests that pin the other page routes by name
// leave these out with it.
import { PAGES } from '@/lib/pageNames'

export const FIXED_PAGE_FILES: readonly string[] = Object.values(PAGES)
  .filter((page) => page.path !== '/')
  .map((page) => `functions${page.path}.ts`)

export const notFixedPage = (file: string): boolean => !FIXED_PAGE_FILES.includes(file)
