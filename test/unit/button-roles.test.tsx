// @vitest-environment jsdom
//
// The three button roles (docs/style/buttons.md), as the Button draws them:
// commit is the gold button (and gold, its older name, draws the very same
// classes), do is the navy one, and outline is for the rest. Gold is never
// drawn by do or outline, and the page that explains the roles names them.
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Button } from '@/components/ui/button'
import { GOLD_BUTTON, TEXT_LINK } from '@/lib/brand'

afterEach(cleanup)

const ROOT = resolve(__dirname, '../..')

function drawn(variant: 'commit' | 'gold' | 'do' | 'outline'): HTMLElement {
  render(<Button variant={variant}>Press</Button>)
  return screen.getByRole('button', { name: 'Press' })
}

describe('the three button roles', () => {
  it('commit draws the gold button, navy words on gold, and gold is its older name', () => {
    const commit = drawn('commit')
    for (const cls of GOLD_BUTTON.split(' ')) expect(commit.className).toContain(cls)
    expect(commit.getAttribute('data-variant')).toBe('commit')
    cleanup()
    const gold = drawn('gold')
    for (const cls of GOLD_BUTTON.split(' ')) expect(gold.className).toContain(cls)
  })

  it('do draws the navy button and no gold', () => {
    const doing = drawn('do')
    expect(doing.className).toContain('bg-primary')
    expect(doing.className).toContain('text-primary-foreground')
    expect(doing.className).not.toContain('lca-gold')
    expect(doing.getAttribute('data-variant')).toBe('do')
  })

  it('outline draws no gold', () => {
    expect(drawn('outline').className).not.toContain('lca-gold')
  })

  it('a link in a sentence is underlined in ink', () => {
    expect(TEXT_LINK).toContain('underline')
    expect(TEXT_LINK).toContain('text-ink')
    expect(TEXT_LINK).not.toContain('gold')
  })

  it('the style page names the three roles and the one gold button rule', () => {
    const page = readFileSync(join(ROOT, 'docs/style/buttons.md'), 'utf8')
    for (const words of ['Commit', 'Do', 'Other', 'variant="commit"', 'variant="do"', 'variant="outline"', 'one commit button']) {
      expect(page, words).toContain(words)
    }
  })
})
