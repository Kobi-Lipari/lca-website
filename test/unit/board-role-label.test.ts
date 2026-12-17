// test/unit/board-role-label.test.ts
//
// A board seat's name as a visitor reads it (domain/members/boardRole.ts):
// "US Chess", one person's seat in the singular, an en dash in
// Secretary–Treasurer written one way.
import { describe, expect, it } from 'vitest'
import { boardRoleLabel } from '../../domain/members/boardRole'

describe('boardRoleLabel', () => {
  it('writes US Chess where the seat was typed USCF, in the singular', () => {
    expect(boardRoleLabel('USCF Delegates')).toBe('US Chess Delegate')
    expect(boardRoleLabel('USCF Delegate')).toBe('US Chess Delegate')
    expect(boardRoleLabel('US Chess Delegates')).toBe('US Chess Delegate')
    expect(boardRoleLabel('US Chess Delegate')).toBe('US Chess Delegate')
  })

  it('writes Secretary–Treasurer with an en dash and no spaces, however it was typed', () => {
    for (const typed of ['Secretary - Treasurer', 'Secretary-Treasurer', 'Secretary/Treasurer', 'Secretary / Treasurer', 'Secretary & Treasurer', 'Secretary and Treasurer', 'Secretary – Treasurer', 'secretary - treasurer']) {
      expect(boardRoleLabel(typed), typed).toBe('Secretary–Treasurer')
    }
  })

  it('leaves every other seat as it was', () => {
    for (const seat of ['President', 'Vice President', 'Scholastic Director', 'New Orleans Metro Representative', 'Baton Rouge / East Central Representative', 'Secretary', 'Treasurer']) {
      expect(boardRoleLabel(seat), seat).toBe(seat)
    }
  })

  it('never leaves USCF in what it returns', () => {
    expect(boardRoleLabel('USCF Delegates (two seats)')).not.toMatch(/USCF/)
  })
})
