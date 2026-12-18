// test/unit/home-hero-chip-contrast.test.ts
//
// The hero chips and the "In 4 weeks" badge hold 4.5 to 1 on any photo. The label is white; the worst photo behind it is pure
// white, so each label is measured against its own backing blended over white (and, for the badge, over the Next up panel's
// glass at its lightest, itself over white). The photo an admin chooses in Site photos can be anything, so the built-in picture
// is never what the figure rests on.
import { describe, expect, it } from 'vitest'
import { HERO_BADGE_BACKING, HERO_BADGE_STYLE, HERO_CHIP_BACKING, HERO_PANEL_GLASS_LEAST, chipSpan } from '@/components/home/heroLook'
import { luminance } from './helpers/cssTokens'

type Rgb = [number, number, number]
const WHITE: Rgb = [255, 255, 255]
const over = (top: readonly number[], alpha: number, under: Rgb): Rgb => [0, 1, 2].map((i) => top[i] * alpha + under[i] * (1 - alpha)) as Rgb
const ratio = (a: Rgb, b: Rgb): number => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05)

describe('hero chip and badge contrast on any photo', () => {
  it('a chip label (white) holds 4.5 to 1 against its backing over a white photo, the worst case', () => {
    const ground = over(HERO_CHIP_BACKING.rgb, HERO_CHIP_BACKING.alpha, WHITE)
    expect(ratio(WHITE, ground)).toBeGreaterThanOrEqual(4.5)
  })

  it('the backing needs about its strength: much lighter than the one used and the worst case fails', () => {
    // Guards the number: 45 percent navy over white is under 4.5, so the figure above is not slack.
    expect(ratio(WHITE, over(HERO_CHIP_BACKING.rgb, 0.45, WHITE))).toBeLessThan(4.5)
  })

  it('the badge label (white) holds 4.5 to 1 against its backing over the panel glass at its lightest over a white photo', () => {
    const glass = over(HERO_CHIP_BACKING.rgb, HERO_PANEL_GLASS_LEAST, WHITE)
    const ground = over(HERO_BADGE_BACKING.rgb, HERO_BADGE_BACKING.alpha, glass)
    expect(ratio(WHITE, ground)).toBeGreaterThanOrEqual(4.5)
  })

  it('the class a chip is drawn with spells the same backing, from 601 px, with a 2 px outline', () => {
    const [r, g, b] = HERO_CHIP_BACKING.rgb
    const cls = chipSpan(true)
    expect(cls).toContain(`min-[601px]:bg-[rgba(${r},${g},${b},${HERO_CHIP_BACKING.alpha})]`)
    expect(cls).toContain('min-[601px]:!border-2')
    expect(chipSpan(false)).not.toContain('bg-[')
  })

  it('the badge is white on its backing and keeps its gold outline', () => {
    expect(HERO_BADGE_STYLE.color).toBe('#FFFFFF')
    expect(HERO_BADGE_STYLE.background).toBe(`rgba(${HERO_BADGE_BACKING.rgb.join(',')},${HERO_BADGE_BACKING.alpha})`)
    expect(String(HERO_BADGE_STYLE.border)).toContain('rgba(226,200,115')
  })
})
