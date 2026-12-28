// The trust line's data (src/components/home/trustFigures.ts): the figures, the items by width in priority order,
// and the fallback that drops the lowest priority item. The table is build spec 5.3's.
import { describe, expect, it } from 'vitest'
import { itemsAtWidth, plusFigure, separatorPx, stateChampionCount, trustItems } from '@/components/home/trustFigures'

const FIG = { champions: 88, clubs: 27 }
const keys = (width: number, dropped = 0, figures = FIG) => itemsAtWidth(figures, width, dropped).map((i) => i.key)

describe('the figures', () => {
  it('counts the rows of kind state, one row a title', () => {
    expect(stateChampionCount([{ kind: 'state', champion: 'Ann Example' }, { kind: 'scholastic', champion: 'Bo Example' }, { kind: 'state', champion: 'Cy Example' }])).toBe(2)
    // One person with several titles is one champion.
    expect(stateChampionCount([{ kind: 'state', champion: 'Ann Example' }, { kind: 'state', champion: 'Ann  Example' }, { kind: 'state', champion: 'ann example' }])).toBe(1)
    expect(stateChampionCount([{ kind: 'scholastic', champion: 'Bo Example' }])).toBeNull()
    expect(stateChampionCount([])).toBeNull()
    expect(stateChampionCount(null)).toBeNull()
  })
  it.each([
    [27, '25+'], [25, '25+'], [24, '20+'], [10, '10+'], [9, '9+'], [1, '1+'], [49, '45+'], [63, '60+'], [130, '100+'], [175, '150+'],
  ])('rounds %i clubs down to %s, never above the truth', (n, text) => {
    expect(plusFigure(n)).toBe(text)
    expect(Number.parseInt(text, 10)).toBeLessThanOrEqual(n)
  })
  it('has no figure for none, so the item is left out', () => {
    expect(plusFigure(0)).toBeNull()
    expect(plusFigure(null)).toBeNull()
    expect(plusFigure(undefined)).toBeNull()
    expect(plusFigure(Number.NaN)).toBeNull()
    expect(plusFigure(-3)).toBeNull()
  })
})

describe('the items by width', () => {
  it.each([
    [1440, ['affiliate', 'members', 'clubs', 'founded', 'champions', 'regions']],
    [1400, ['affiliate', 'members', 'clubs', 'founded', 'champions', 'regions']],
    [1399, ['affiliate', 'members', 'clubs', 'founded', 'champions', 'regions']],
    [1200, ['affiliate', 'members', 'clubs', 'founded', 'champions', 'regions']],
    [1199, ['affiliate', 'members', 'clubs', 'founded', 'champions']],
    [1024, ['affiliate', 'members', 'clubs', 'founded', 'champions']],
    [901, ['affiliate', 'members', 'clubs', 'founded', 'champions']],
    [900, ['affiliate', 'members', 'clubs', 'founded']],
    [820, ['affiliate', 'members', 'clubs', 'founded']],
    [601, ['affiliate', 'members', 'clubs', 'founded']],
    [600, ['affiliate', 'members', 'clubs']],
    [390, ['affiliate', 'members', 'clubs']],
    [360, ['affiliate', 'members', 'clubs']],
  ])('shows these at %i px', (width, expected) => {
    expect(keys(width)).toEqual(expected)
  })

  it('drops from the bottom of the list, and never the affiliate', () => {
    expect(keys(1440, 1)).toEqual(['affiliate', 'members', 'clubs', 'founded', 'champions'])
    expect(keys(1440, 3)).toEqual(['affiliate', 'members', 'clubs'])
    expect(keys(1440, 99)).toEqual(['affiliate'])
    expect(keys(1440, -2)).toHaveLength(6)
  })

  it('leaves out an item whose figure is not known, and keeps the others in order', () => {
    expect(keys(1440, 0, { champions: null, clubs: null })).toEqual(['affiliate', 'members', 'founded', 'regions'])
    expect(keys(390, 0, { champions: 88, clubs: null })).toEqual(['affiliate', 'members'])
  })

  it('says the figures the spec names, the phone words and the links by nav id', () => {
    const items = trustItems(FIG)
    const by = Object.fromEntries(items.map((i) => [i.key, i]))
    expect(by.members).toMatchObject({ figure: '300+', link: 'membership' })
    expect(by.clubs).toMatchObject({ figure: '25+', link: 'clubMap' })
    expect(by.founded).toMatchObject({ figure: '1909' })
    expect(by.founded.link).toBeUndefined()
    expect(by.champions).toMatchObject({ figure: '88', words: 'state champions on record', link: 'stateChampions' })
    expect(by.regions).toMatchObject({ figure: '5', link: 'boardRegions' })
    expect(by.affiliate).toMatchObject({ words: 'US Chess state affiliate', phoneWords: 'US Chess affiliate' })
  })

  it('does not carry the count of upcoming events', () => {
    expect(trustItems(FIG).map((i) => `${i.figure ?? ''} ${i.words}`).join(' ')).not.toMatch(/upcoming|events? on|coming up/i)
  })

  it('spaces the dividers 22 on desktop, 16 on tablet and 10 on phone', () => {
    expect([1440, 901, 900, 601, 600, 360].map(separatorPx)).toEqual([22, 22, 16, 16, 10, 10])
  })
})
