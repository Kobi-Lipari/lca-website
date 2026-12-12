// test/home-lighter/shots.spec.ts
//
// Takes the pictures of the homepage as it is and of the lighter one, 1440 and 390 pixels wide, in light and in dark: the
// whole page and the first screen of each, into lighter-home-shots/ at the repository's root (not committed).
import { mkdirSync } from 'node:fs'
import { test } from '../a11y/support'
import { openHome } from './metrics'

const SCREENS = [{ width: 1440, height: 900 }, { width: 390, height: 844 }] as const

for (const { width, height } of SCREENS) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`pictures at ${width}, ${scheme}`, async ({ page }, info) => {
      const variant = info.project.name
      mkdirSync('lighter-home-shots', { recursive: true })
      await openHome(page, width, height, scheme)
      await page.screenshot({ path: `lighter-home-shots/${variant}-${width}-${scheme}-first-screen.png`, animations: 'disabled' })
      await page.screenshot({ path: `lighter-home-shots/${variant}-${width}-${scheme}-full.png`, fullPage: true, animations: 'disabled' })
    })
  }
}
