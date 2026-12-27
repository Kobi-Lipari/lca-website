// The build ships only the .woff2 copy of each font: every browser that runs the site reads it, and the older
// .woff copies only took places under assets/ that the file limit (scripts/check-chunks.ts) needs.
import { describe, expect, it } from 'vitest'
import { withoutWoff } from '../../vite.config'

describe('the fonts the build keeps', () => {
  it('takes the .woff source off a font face and leaves the .woff2', () => {
    const css = '@font-face{src:url(/assets/a-x.woff2)format("woff2"),url(/assets/a-y.woff)format("woff")}@font-face{src:url("/assets/b.woff2") format("woff2"), url("/assets/b.woff") format("woff")}'
    expect(withoutWoff(css)).toBe('@font-face{src:url(/assets/a-x.woff2)format("woff2")}@font-face{src:url("/assets/b.woff2") format("woff2")}')
  })
})
