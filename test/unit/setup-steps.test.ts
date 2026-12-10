// The setup checklist's ten steps and their status words (WS08). Every name is made up.
import { describe, expect, it } from 'vitest'
import { buildSetupSteps, publishBlockers, type SetupSource } from '@/areas/workspace/setupSteps'

const source = (over: Partial<SetupSource> = {}): SetupSource => ({
  name: 'Fixture Fall Open', date: '2026-10-24', endDate: '2026-10-25', location: 'Baton Rouge', venue: 'Fixture Hall', timeControl: 'G/60+5',
  rounds: 3, roundSchedule: [{ round: 1, date: '2026-10-24', time: '10:00' }, { round: 2, date: '2026-10-24', time: '14:00' }, { round: 3, date: '2026-10-25', time: '09:00' }],
  sections: [{ name: 'Open', entryFee: 40 }, { name: 'Under 1200', entryFee: 30, prizeFund: '$100' }], entryFee: 40, directors: 1, published: false, ...over,
})

describe('the setup steps', () => {
  it('are ten, in order, numbered from 1', () => {
    const steps = buildSetupSteps(source())
    expect(steps.map((s) => s.title)).toEqual(['Basics', 'Sections', 'Fees', 'Schedule', 'Byes & rules', 'Venue & travel', 'Prizes', 'Side events', 'Directors', 'Publish'])
    expect(steps.map((s) => s.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(steps[9].status).toBe('Last step')
  })
  it('are Done for a complete event and let it publish', () => {
    const steps = buildSetupSteps(source())
    expect(steps.slice(0, 4).map((s) => s.status)).toEqual(['Done', 'Done', 'Done', 'Done'])
    expect(publishBlockers(steps)).toEqual([])
  })
  it('are To do for what is missing, and Publish names them', () => {
    const steps = buildSetupSteps(source({ sections: [], roundSchedule: [], timeControl: null }))
    expect(publishBlockers(steps)).toEqual(['Basics', 'Sections', 'Fees', 'Schedule'])
  })
  it('flag a free event with a note, and say there is no member price', () => {
    const steps = buildSetupSteps(source({ sections: [{ name: 'Open', entryFee: 0 }] }))
    expect(steps[2]).toMatchObject({ status: '1 note' })
    expect(buildSetupSteps(source())[2].summary).toContain('there is no member price')
  })
  it('say Off for what is optional and empty, and count prizes', () => {
    const steps = buildSetupSteps(source({ venue: null }))
    expect(steps[5].status).toBe('Off')
    expect(steps[6]).toMatchObject({ status: 'Done', summary: 'Prizes set for 1 section.' })
  })
})
