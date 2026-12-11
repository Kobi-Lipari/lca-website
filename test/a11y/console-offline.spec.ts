// test/a11y/console-offline.spec.ts
//
// The director console with its outbox (/__fixtures/console-offline, which
// draws the real hook with the outbox on over /api answered by this spec):
// a result entered with no connection stays on screen, the band says it is
// saved on this device and will upload, and when the connection returns it
// uploads and the band says all saved. At 390 and 1280 pixels, in a light and
// a dark device. The band is a live region and at least 44 pixels high; axe
// finds nothing on the page while results wait.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, openDrawn, test } from './support'

const SIZES = [{ width: 390, height: 844 }, { width: 1280, height: 800 }] as const
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

const player = (n: number, name: string) => ({
  registration_id: `fx-r-${n}`, member_id: `fx-m-${n}`, section: 'Open', payment_status: 'paid', bye_rounds: [],
  withdrawn_at: null, checked_in_at: '2026-10-24T14:02:00Z', full_name: name, uscf_id: `3000000${n}`, uscf_rating: 1000 + n * 90,
})
const game = (n: number, white: string, black: string) => ({
  id: `fx-g-${n}`, tournament_id: 'fx-offline', round: 1, board: n, section: 'Open',
  white_member_id: `fx-m-${n * 2 - 1}`, black_member_id: `fx-m-${n * 2}`, white_name: white, black_name: black, result: 'pending',
})

/** Answers the console's three requests from a small made-up event, and refuses them while "offline". */
async function serve(page: Page) {
  const state = { offline: false, games: [game(1, 'Avery Fixture', 'Blake Sample'), game(2, 'Casey Example', 'Devon Placeholder')], patches: [] as string[], bodies: [] as Array<Record<string, unknown>>, conflict: null as string | null }
  const tournament = { id: 'fx-offline', name: 'Fixture Fall Open', date: '2026-10-24', time_control: 'G/60+5', rounds: 3, status: 'active', is_rated: true, is_visible: 1, sections: [{ name: 'Open' }] }
  const roster = [1, 2, 3, 4].map((n) => player(n, ['Avery Fixture', 'Blake Sample', 'Casey Example', 'Devon Placeholder'][n - 1]))
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url())
    if (!url.pathname.startsWith('/api/admin/tournaments/fx-offline') && !url.pathname.startsWith('/api/tournaments/fx-offline')) return route.fallback()
    if (state.offline) return route.abort('internetdisconnected')
    if (route.request().method() === 'PATCH') {
      const id = url.pathname.split('/').pop()!
      const body = route.request().postDataJSON() as { result: string; expectedResult?: string }
      const { result } = body
      state.bodies.push(body)
      if (state.conflict && body.expectedResult !== state.conflict && result !== state.conflict) {
        return route.fulfill({ status: 409, json: { error: 'This board has a different result now.', current: { result: state.conflict } } })
      }
      state.patches.push(`${id}:${result}`)
      state.games = state.games.map((g) => (g.id === id ? { ...g, result } : g))
      return route.fulfill({ json: { game: state.games.find((g) => g.id === id) } })
    }
    if (url.pathname.endsWith('/manage')) return route.fulfill({ json: { tournament, roster, games: state.games, standings: [], directors: [] } })
    if (url.pathname === '/api/tournaments/fx-offline/live') return route.fulfill({ json: { tournament, games: state.games, sections: [{ name: 'Open' }] } })
    if (url.pathname === '/api/tournaments/fx-offline') return route.fulfill({ json: { tournament, roster, pairings: state.games, standings: [], prizes: [] } })
    return route.fulfill({ status: 404, json: { error: 'Not found' } })
  })
  return state
}

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    test(`a result entered offline waits on the device and uploads on reconnect (${scheme}, ${size.width} wide)`, async ({ page, context }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await page.setViewportSize(size)
      const state = await serve(page)
      await openDrawn(page, '/__fixtures/console-offline', [page.getByRole('heading', { level: 1, name: 'Fixture Fall Open' }), page.getByRole('heading', { level: 2, name: 'Round 1' })])
      const band = page.getByRole('status').filter({ hasText: /saved|saving|uploading|attention|sign in/i }).first()
      await expect(band).toContainText('All saved')

      // The connection drops; the result is entered anyway.
      state.offline = true
      await context.setOffline(true)
      await page.getByRole('button', { name: '1-0' }).first().click()
      await expect(page.getByRole('button', { name: '1-0' }).first()).toHaveAttribute('aria-pressed', 'true')
      await expect(band).toContainText('Saved on this device')
      await expect(band).toContainText('1 change waiting')
      await expect(band).not.toContainText('Uploading')
      await expect(page.getByText(/entered by Dana Fixture at .*, waiting to upload/)).toBeVisible()
      await expect(page.getByRole('alert')).toHaveCount(0)
      expect(state.patches).toEqual([])

      // Still waiting while axe reads the page, and the band is a tap-sized live region.
      const box = await band.boundingBox()
      expect(box!.height).toBeGreaterThanOrEqual(44)
      const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
      expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([])

      // The connection returns.
      state.offline = false
      await context.setOffline(false)
      await expect(band).toContainText('All saved at', { timeout: 20_000 })
      expect(state.patches).toEqual(['fx-g-1:1-0'])
      await expect(page.getByRole('button', { name: '1-0' }).first()).toHaveAttribute('aria-pressed', 'true')
    })
  }
}

test('a result that another director changed meanwhile is held for the director, not overwritten', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const state = await serve(page)
  state.conflict = '1/2-1/2'
  await openDrawn(page, '/__fixtures/console-offline', [page.getByRole('heading', { level: 1, name: 'Fixture Fall Open' }), page.getByRole('heading', { level: 2, name: 'Round 1' })])
  await page.getByRole('button', { name: '1-0' }).first().click()
  const list = page.getByRole('region', { name: 'Needs your attention' })
  await expect(list).toContainText('you entered 1-0')
  await expect(list).toContainText('the server now has 1/2-1/2')
  expect(state.patches).toEqual([])
  const band = page.getByRole('status').filter({ hasText: /saved|saving|uploading|attention|sign in/i }).first()
  await expect(band).toContainText('1 needs your attention')
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([])
  for (const b of await list.getByRole('button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  // Use mine: sent again expecting what the server holds, with the choice named.
  state.conflict = null
  await list.getByRole('button', { name: /Use mine/ }).click()
  await expect(band).toContainText('All saved at')
  expect(state.patches).toEqual(['fx-g-1:1-0'])
  expect(state.bodies.at(-1)).toMatchObject({ expectedResult: '1/2-1/2', resolved: { choice: 'used_mine', mine: '1-0', theirs: '1/2-1/2' } })
})

test('results can be entered from the keyboard alone, and the shortcuts are written on the page', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  const state = await serve(page)
  await openDrawn(page, '/__fixtures/console-offline', [page.getByRole('heading', { level: 1, name: 'Fixture Fall Open' }), page.getByRole('heading', { level: 2, name: 'Round 1' })])
  await expect(page.getByText('Keyboard:')).toBeVisible()
  const boards = page.getByRole('row').filter({ hasText: /Fixture|Example/ })
  await boards.first().focus()
  await page.keyboard.press('1')
  // The next board waiting is selected, so the next key is for it.
  await expect(boards.nth(1)).toBeFocused()
  await page.keyboard.press('d')
  await expect(page.getByRole('button', { name: '1-0' }).first()).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: '½-½' }).nth(1)).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => state.patches.sort()).toEqual(['fx-g-1:1-0', 'fx-g-2:1/2-1/2'])
  // Arrow keys move back, Delete clears.
  await page.keyboard.press('ArrowUp')
  await expect(boards.first()).toBeFocused()
  await page.keyboard.press('Delete')
  await expect.poll(() => state.patches.at(-1)).toBe('fx-g-1:pending')
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([])
})

test('the event file downloads with the roster, results and what waits, and the standings as CSV', async ({ page, context }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  const state = await serve(page)
  await openDrawn(page, '/__fixtures/console-offline', [page.getByRole('heading', { level: 1, name: 'Fixture Fall Open' }), page.getByRole('heading', { level: 2, name: 'Round 1' })])
  state.offline = true
  await context.setOffline(true)
  await page.getByRole('button', { name: '1-0' }).first().click()
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download my event file' }).click()])
  expect(file.suggestedFilename()).toMatch(/^fixture-fall-open-\d{12}-event-file\.json$/)
  const body = JSON.parse(await (await import('node:fs/promises')).readFile((await file.path())!, 'utf8')) as { format: string; roster: unknown[]; waitingToUpload: Array<{ result: string; enteredBy: string }>; standingsCsv: string }
  expect(body.format).toBe('lca-event-file')
  expect(body.roster).toHaveLength(4)
  expect(body.waitingToUpload).toEqual([expect.objectContaining({ result: '1-0', enteredBy: 'Dana Fixture' })])
  expect(body.standingsCsv).toMatch(/^Section,Rank,Name,USCF ID,Rating,Score\n/)
  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Standings (CSV)' }).click()])
  expect(csv.suggestedFilename()).toBe('fixture-fall-open-standings.csv')
})

test('after Get ready for offline, a reload and the print pages work with no signal', async ({ page, context }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  const state = await serve(page)
  await openDrawn(page, '/__fixtures/console-offline', [page.getByRole('heading', { level: 1, name: 'Fixture Fall Open' }), page.getByRole('heading', { level: 2, name: 'Round 1' })])
  await page.getByRole('button', { name: 'Get ready for offline' }).click()
  await expect(page.getByRole('status').filter({ hasText: /^Ready, saved/ })).toContainText('4 players', { timeout: 30_000 })
  await expect(page.getByText('Reloading with no signal')).toBeVisible()
  // Enter a result, then lose the signal and reload: the console opens from the copy, with the result still waiting.
  state.offline = true
  await context.setOffline(true)
  await page.getByRole('button', { name: '1-0' }).first().click()
  await expect(page.getByRole('status').filter({ hasText: /saved on this device/i })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Fixture Fall Open' })).toBeVisible()
  await expect(page.getByText(/^Offline copy from/)).toBeVisible()
  await expect(page.getByRole('button', { name: '1-0' }).first()).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText(/entered by Dana Fixture at .*, waiting to upload/)).toBeVisible()
  // The print page opens with no signal too, from the copy the console kept, and nothing asks the network when it prints.
  await page.goto('/__fixtures/print/fx-offline')
  await expect(page.getByText(/Offline copy from/)).toBeVisible()
  await expect(page.getByText('Avery Fixture').first()).toBeVisible()
  await page.evaluate(() => { (window as unknown as { __printed: number }).__printed = 0; window.print = () => { (window as unknown as { __printed: number }).__printed += 1 } })
  const requests: string[] = []
  page.on('request', (r) => { if (r.url().includes('/api/')) requests.push(r.url()) })
  await page.getByRole('button', { name: /Print/ }).first().click()
  expect(await page.evaluate(() => (window as unknown as { __printed: number }).__printed)).toBe(1)
  expect(requests).toEqual([])
  // The signal returns: the waiting result uploads.
  state.offline = false
  await context.setOffline(false)
  await page.goto('/__fixtures/console-offline')
  await expect(page.getByRole('status').filter({ hasText: /All saved at/ })).toBeVisible({ timeout: 30_000 })
  expect(state.patches).toEqual(['fx-g-1:1-0'])
})
