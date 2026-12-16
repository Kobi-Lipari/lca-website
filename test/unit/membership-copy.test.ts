// What the new Membership and Give pages say must be true today. These
// features are not built yet, so no page the switch turns on may claim them:
// auto-renew, renewal reminders with a one-tap link, a check when registering,
// gift memberships, the member card and its QR code, renewing in one tap from
// My LCA, a monthly gift, "put it toward", and a
// receipt from LCA (today the payment provider emails the receipt).
// When a feature lands, take its pattern out of this list in the same change.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '../..')
// MemberCardQr.tsx is the member card's own QR (memberCardQr, My card), built; it is not on the pages the newMembership switch turns on.
const files = [
  ...readdirSync(join(ROOT, 'src/areas/membership/components')).filter((f) => f !== 'MemberCardQr.tsx').map((f) => `src/areas/membership/components/${f}`),
  'src/pages/NewMembershipPage.tsx',
  'src/pages/GivePage.tsx',
  'src/pages/GiveThanksPage.tsx',
]

const UNBUILT: Array<[string, RegExp]> = [
  ['auto-renew', /auto-?renew/i],
  ['renewal reminders', /30 and 7|reminders?\b.*\b(?:days|link)|one-tap/i],
  ['a check when registering', /check when you register/i],
  ['gift memberships', /gift membership|give one as a gift/i],
  ['the card and its QR', /\bQR\b|member card|digital card|show my card/i],
  ['renewing in one tap', /renew in one tap/i],
  ['a monthly gift', /monthly|a month\b/i],
  ['put it toward', /put it toward/i],
  ['a receipt from LCA', /receipt[^.]*\bfrom LCA\b|LCA emails/i],
]

describe('the pages the newMembership switch turns on claim nothing that is not built', () => {
  for (const [what, pattern] of UNBUILT) {
    it(`say nothing of ${what}`, () => {
      for (const file of files) {
        const code = readFileSync(join(ROOT, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
        expect(code, `${file} mentions ${what}`).not.toMatch(pattern)
      }
    })
  }

  it('says that Stripe emails the receipt', () => {
    expect(readFileSync(join(ROOT, 'src/pages/GiveThanksPage.tsx'), 'utf8')).toContain('Stripe emails you a receipt')
  })
})
