// Before any script arrives, the page already shows the association's name, "Loading..." and plain links, with no
// script of its own added (the content security policy allows none inline).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const html = readFileSync(join(__dirname, '../../index.html'), 'utf8')
const root = html.slice(html.indexOf('<div id="root">'), html.indexOf('<script type="module"'))

describe('the page before its scripts', () => {
  it('holds a small header, a loading line and plain links', () => {
    expect(root).toContain('Louisiana Chess Association')
    expect(root).toContain('Loading...')
    for (const href of ['/tournaments', '/clubs', '/scholastic', '/membership', '/contact']) expect(root).toContain(`href="${href}"`)
  })

  it('needs no script or event handler', () => {
    expect(root).not.toMatch(/<script|\son\w+=|javascript:/i)
  })
})
