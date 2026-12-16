// The heritage look's font budget, softened (decision 119).
// First written for WS01 step 30, when the look had faces of its own.
//
// The look once drew Libre Caslon Display and Source Serif 4, held to 110 KB
// of woff2. Since decision 119 it draws the site's own sans, so its budget is
// nothing at all. This follows src/styles/themes/heritage.css the way the
// build does, into every stylesheet it imports and to every file its faces
// name, and finds:
//
// - no face declared, here or in anything it imports, and so no font file a
//   browser could fetch for a heritage page: 0 bytes;
// - no @import, so no package stylesheet comes in with the look.
//
// The reading itself still works: a planted face, a planted import of the
// font package, or a fallback face of the device's own is found and named.
import { statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { read, ROOT } from './helpers/cssTokens'
import { declaredFaces, importsOf } from './helpers/heritageFaces'

const SHEET = 'src/styles/themes/heritage.css'

/** The faces a stylesheet brings, and the bytes of every file they name. */
function cost(css: string) {
  const faces = declaredFaces(css, SHEET)
  const files = [...new Set(faces.flatMap((face) => face.files))]
  return { faces, files, bytes: files.reduce((sum, file) => sum + statSync(join(ROOT, file)).size, 0) }
}

describe('the heritage look\'s fonts as they stand', () => {
  it('declares no face and names no file: the budget is 0 bytes', () => {
    const { faces, files, bytes } = cost(read(SHEET))
    expect(faces).toEqual([])
    expect(files).toEqual([])
    expect(bytes).toBe(0)
  })

  it('imports no stylesheet, so no package brings a face in', () => {
    expect(importsOf(read(SHEET), SHEET)).toEqual([])
  })
})

describe('the reading still finds a face that comes back', () => {
  it('finds the faces and files of a planted import of an installed font package, and their bytes', () => {
    const planted = `@import "@fontsource/instrument-serif/latin-400.css";\n${read(SHEET)}`
    const { faces, files, bytes } = cost(planted)
    expect(faces.length).toBeGreaterThan(0)
    expect(files.length).toBeGreaterThan(0)
    expect(bytes).toBeGreaterThan(0)
  })

  it('finds a planted face the sheet writes itself, and a fallback face of the device\'s own with no file', () => {
    const face = (family: string, src: string) => `@font-face { font-family: '${family}'; font-style: normal; src: ${src}; }`
    const planted = `${face('Planted Fallback', "local('Georgia')")}\n${read(SHEET)}`
    const { faces, files } = cost(planted)
    expect(faces.map((f) => f.family)).toEqual(['Planted Fallback'])
    expect(files).toEqual([])
  })
})
