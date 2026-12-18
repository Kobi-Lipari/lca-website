// The Clubs maps' dark style (the provider's map while the site is dark): every ground in it is dark enough for a white
// pin, circle or ring to reach 3:1, its words reach 4.5:1 on the ground they sit on, and the style is the one drawn only
// while the site is in dark mode. Reads the style table; nothing is drawn and no map script is asked for.
import { describe, expect, it } from 'vitest'
import { MAP_STYLES, MAP_STYLES_DARK, mapStyles } from '@/areas/clubs/clubMap'
import { PIN_RING, PIN_RING_DARK } from '@/areas/clubs/directoryPins'
import { contrast } from './helpers/cssTokens'

type Style = (typeof MAP_STYLES_DARK)[number]

const colorOf = (style: Style): string | undefined => {
  const found = (style.stylers ?? []).find((s) => 'color' in s) as { color?: string } | undefined
  return found?.color
}
const find = (list: Style[], featureType: string | undefined, elementType: string): string => {
  const hit = list.find((s) => s.featureType === featureType && s.elementType === elementType && colorOf(s))
  if (!hit) throw new Error(`no ${featureType ?? 'base'} ${elementType} colour`)
  return colorOf(hit) as string
}

describe('the dark map style', () => {
  it('is the style drawn while the site is dark, and the light one otherwise', () => {
    expect(mapStyles(true)).toBe(MAP_STYLES_DARK)
    expect(mapStyles(false)).toBe(MAP_STYLES)
    expect(MAP_STYLES_DARK).not.toEqual(MAP_STYLES)
  })

  it('names the same features as the light style, so a layer one hides the other hides too', () => {
    const hidden = (list: Style[]) => list.filter((s) => (s.stylers ?? []).some((x) => (x as { visibility?: string }).visibility === 'off')).map((s) => `${s.featureType}:${s.elementType ?? ''}`).sort()
    expect(hidden(MAP_STYLES_DARK)).toEqual(hidden(MAP_STYLES))
  })

  const grounds = {
    land: find(MAP_STYLES_DARK, undefined, 'geometry'),
    landscape: find(MAP_STYLES_DARK, 'landscape', 'geometry'),
    natural: find(MAP_STYLES_DARK, 'landscape.natural', 'geometry'),
    water: find(MAP_STYLES_DARK, 'water', 'geometry'),
    road: find(MAP_STYLES_DARK, 'road', 'geometry'),
    highway: find(MAP_STYLES_DARK, 'road.highway', 'geometry'),
  }

  it.each(Object.entries(grounds))('a white pin, circle or ring reaches 3:1 against the %s', (_name, ground) => {
    expect(contrast('#ffffff', ground)).toBeGreaterThanOrEqual(3)
  })

  it.each(Object.entries(grounds))('the selected pin\'s ring on the dark map reaches 3:1 against the %s, where the light map\'s ring does not', (_name, ground) => {
    expect(contrast(PIN_RING_DARK, ground)).toBeGreaterThanOrEqual(3)
  })

  it('the light map\'s ring is the one that falls short on the dark land, which is why the dark map has its own', () => {
    expect(contrast(PIN_RING, grounds.land)).toBeLessThan(3)
  })

  it('every ground is dark, none is the light map\'s paper', () => {
    for (const ground of Object.values(grounds)) expect(contrast(ground, '#000000')).toBeLessThan(contrast(ground, '#ffffff'))
  })

  it('its words reach 4.5:1 on the ground they sit on', () => {
    const stroke = (feature: string | undefined) => find(MAP_STYLES_DARK, feature, 'labels.text.stroke')
    expect(contrast(find(MAP_STYLES_DARK, undefined, 'labels.text.fill'), grounds.land)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(find(MAP_STYLES_DARK, 'water', 'labels.text.fill'), grounds.water)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(find(MAP_STYLES_DARK, 'administrative.locality', 'labels.text.fill'), grounds.land)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(find(MAP_STYLES_DARK, 'administrative.province', 'labels.text.fill'), grounds.land)).toBeGreaterThanOrEqual(4.5)
    // The halo behind the words is the ground's own colour.
    expect(stroke(undefined)).toBe(grounds.land)
    expect(stroke('water')).toBe(grounds.water)
  })

  it('the state\'s edge reaches 3:1 against the land', () => {
    expect(contrast(find(MAP_STYLES_DARK, 'administrative.province', 'geometry.stroke'), grounds.land)).toBeGreaterThanOrEqual(3)
  })
})
