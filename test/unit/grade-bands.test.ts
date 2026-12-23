// The grade band colours outside the Bright Scholastic look (src/styles/gradeBands.css) are the look's own, light and
// dark (the scholastic blocks of src/index.css), and the look's own stand inside it.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(join(__dirname, '../..', path), 'utf8')

/** The declarations of the first block that opens with this selector. */
function block(css: string, selector: string): Map<string, string> {
  const at = css.indexOf(`${selector} {`)
  expect(at, selector).toBeGreaterThan(-1)
  const body = css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at))
  return new Map([...body.matchAll(/(--[a-z-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))
}

const OUTSIDE = '[data-page="scholastic"]:not([data-theme="scholastic"] *, [data-theme="live"] *)'
const NAMES = ['--gold-tile', '--coral', '--coral-tile', '--mint', '--mint-tile', '--sky', '--sky-tile', '--grape', '--grape-tile']

describe('the grade band colours in the site\'s own look', () => {
  it.each([
    ['light', ':root[data-look="new"]'],
    ['dark', ':root[data-look="new"].dark'],
  ])('%s: the same nine colours as the Bright Scholastic look, and nothing else', (_mode, root) => {
    const own = block(read('src/styles/gradeBands.css'), `${root} ${OUTSIDE}`)
    const look = block(read('src/index.css'), `${root} [data-theme="scholastic"]`)
    expect([...own.keys()]).toEqual(NAMES)
    for (const name of NAMES) expect(own.get(name), name).toBe(look.get(name))
  })
})
