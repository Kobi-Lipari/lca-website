// A club across the state line is not called a Louisiana town's, on the page,
// in its title, at its foot or in what a search engine reads.
import { describe, expect, it } from 'vitest'
import { clubPageTitle } from '../../domain/clubs/pageMeta'
import { cityLine } from '../../domain/clubs/pageWords'
import { townState } from '../../domain/clubs/pageMeta'
import { footPlace } from '@/areas/clubs/clubPageRows'

describe('the state of a club\'s town', () => {
  it('is Mississippi for Picayune, however it is typed', () => {
    for (const city of ['Picayune', ' picayune ', 'PICAYUNE']) expect(townState(city)).toEqual({ name: 'Mississippi', code: 'MS' })
  })

  it.each(['Baton Rouge', '', null, undefined, 'constructor'])('is Louisiana for %s', (city) => {
    expect(townState(city)).toEqual({ name: 'Louisiana', code: 'LA' })
  })

  it('is what the line under the name, the title and the foot line say', () => {
    expect(cityLine('Picayune', 'New Orleans Metro')).toBe('Chess club in Picayune, Mississippi · New Orleans Metro')
    expect(clubPageTitle('', 'Picayune')).toContain('Chess club in Picayune, Mississippi')
    expect(footPlace('Picayune')).toBe('Picayune, Mississippi')
    expect(footPlace('Houma')).toBe('Houma, Louisiana')
  })
})
