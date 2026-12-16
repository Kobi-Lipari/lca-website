// @vitest-environment jsdom
//
// The text-size preference (WS07): read and written in this device's local
// storage, Medium when nothing is stored or storage is blocked, and one "Aa"
// menu of three sizes, never a row of A / A+ / A++ buttons.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TextSizeMenu } from '@/areas/live/components/TextSizeMenu'
import { readTextSize, TEXT_SIZE_KEY, writeTextSize } from '@/areas/live/prefs'

afterEach(() => { cleanup(); vi.restoreAllMocks(); window.localStorage.clear() })

describe('the preference', () => {
  it('is Medium until chosen', () => { expect(readTextSize()).toBe('medium') })
  it('is written and read back', () => {
    writeTextSize('large')
    expect(window.localStorage.getItem(TEXT_SIZE_KEY)).toBe('large')
    expect(readTextSize()).toBe('large')
  })
  it('ignores a stored value it does not know', () => {
    window.localStorage.setItem(TEXT_SIZE_KEY, 'huge')
    expect(readTextSize()).toBe('medium')
  })
  it('is Medium, and throws nothing, when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
    expect(readTextSize()).toBe('medium')
    expect(() => writeTextSize('small')).not.toThrow()
  })
})

describe('the menu', () => {
  it('is one 44px button that opens Small, Medium and Large, each in its own size', () => {
    const onChange = vi.fn()
    render(<TextSizeMenu size="medium" onChange={onChange} />)
    const button = screen.getByRole('button', { name: 'Text size: Medium' })
    expect(button.className).toContain('size-11')
    expect(button.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(button)
    const radios = screen.getAllByRole('radio')
    expect(radios.map((r) => (r as HTMLInputElement).value)).toEqual(['small', 'medium', 'large'])
    expect((screen.getByRole('radio', { name: 'Medium' }) as HTMLInputElement).checked).toBe(true)
    fireEvent.click(screen.getByRole('radio', { name: 'Large' }))
    expect(onChange).toHaveBeenCalledWith('large')
  })

  it('renders no A / A+ / A++ button row', () => {
    render(<TextSizeMenu size="medium" onChange={() => {}} />)
    expect(screen.queryByRole('button', { name: /^A\+*$/ })).toBeNull()
  })
})
