// The list "What LCA keeps about your child": exactly the fields a child
// profile is registered with, and none of the fields the page promises it
// never asks for. (A comparison with the registration form's own field list
// waits for the form that collects the scholastic emergency contact.)
import { describe, expect, it } from 'vitest'
import { KEPT_ABOUT_CHILD } from '@/areas/events/scholasticGuide'

describe('what LCA keeps about a child', () => {
  it('is the name, an optional US Chess ID and the eligibility confirmations, nothing else', () => {
    expect(KEPT_ABOUT_CHILD).toEqual([
      'First and last name',
      'A US Chess ID, only if you give one',
      'The yes or no confirmations of eligibility',
    ])
  })

  it('never names a birthdate, a grade, a school, an address, a phone or a child email', () => {
    expect(KEPT_ABOUT_CHILD.join(' ')).not.toMatch(/birth|school|address|phone|child email|photo/i)
  })
})
