// test/integration/champion-jim-rousselle.test.ts
// Jim Rousselle's titles stand under one name (migration 0118), so the homepage's count of state champions has him once.
import { env } from 'cloudflare:test'
import { describe, expect, it } from 'vitest'
import { onRequestGet as championsGet } from '../../functions/api/champions'
import { stateChampionCount } from '../../src/components/home/trustFigures'
import { invoke } from './harness'

describe('the state champions, from the migrations', () => {
  it('have every Rousselle title under Jim Rousselle, with the photos of 2011 and 2013', async () => {
    const { results } = await env.DB.prepare("SELECT year, champion, photo_url FROM state_champions WHERE champion LIKE '%Rousselle' AND kind = 'state' ORDER BY year").all<{ year: number; champion: string; photo_url: string | null }>()
    expect(results.map((r) => r.year)).toEqual([1974, 1976, 1977, 1984, 2011, 2013])
    expect(new Set(results.map((r) => r.champion))).toEqual(new Set(['Jim Rousselle']))
    expect(results.at(-1)!.photo_url).toBe('/champions/photos/state-2013-james-rousselle.jpg')
  })

  it('are one fewer than with two names', async () => {
    const res = await invoke(championsGet, {})
    const { champions } = (await res.json()) as { champions: Array<{ kind: string; champion: string; year: number }> }
    const apart = champions.map((c) => (c.champion === 'Jim Rousselle' && c.year > 2000 ? { ...c, champion: 'James Rousselle' } : c))
    expect(stateChampionCount(champions)).toBe(stateChampionCount(apart)! - 1)
  })
})
