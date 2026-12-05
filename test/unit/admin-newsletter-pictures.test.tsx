// @vitest-environment jsdom
//
// "Add a picture" in the newsletter letter's editor (LetterEditor.tsx,
// AddPictureForm.tsx, letterPicture.tsx), with letterPictures turned on
// through a getter on the mocked src/lib/features, the upload a mock of
// uploadLetterPicture and the shrinking a mock, since this page has no
// canvas:
// - switched off, the Add menu is as before and offers no picture;
// - switched on, "A picture" opens a form named "Add a picture" that takes
//   the focus into its file field, has no accessibility fault axe finds,
//   refuses a missing picture, a file of another kind and missing words in
//   words tied to each field, with the first said aloud and given the focus,
//   and closes on Escape, giving the focus back to the Add button;
// - a picture added is sent once, shrunk, and put in the letter in the
//   cleaner's form with its caption, and the focus goes back to the letter;
// - a refusal from the site is said in words;
// - the picture in the letter has Change and Remove, each named for the
//   picture, with no fault axe finds; Remove takes it out, and Change opens
//   the form with its words, which saves new words in place.
// Every word here is made up.
import axe from 'axe-core'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { LetterEditor } from '@/areas/admin/newsletter/LetterEditor'

const flags = vi.hoisted(() => ({ letterPictures: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (typeof key === 'string' && key in flags ? flags[key as keyof typeof flags] : Reflect.get(target, key)),
    }),
  }
})
const api = vi.hoisted(() => ({ uploadLetterPicture: vi.fn() }))
vi.mock('@/lib/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/api')>()
  return { ...real, uploadLetterPicture: api.uploadLetterPicture }
})
const shrink = vi.hoisted(() => ({ shrinkPicture: vi.fn() }))
vi.mock('@/areas/admin/newsletter/letterPicture', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/areas/admin/newsletter/letterPicture')>()
  return { ...real, shrinkPicture: shrink.shrinkPicture }
})

const SRC = 'https://www.example.org/api/letter-images/a1b2c3d4e5f60718293a4b5c6d7e8f90.jpg'
const NEW_SRC = 'https://www.example.org/api/letter-images/f0e1d2c3b4a5968778695a4b3c2d1e0f.jpg'

// This page draws no boxes, so a range has no rectangles to give: the editor's focus, which brings its caret into
// view a frame later, reads the stand-ins below, as in the letter's other editor tests, for the whole file, past
// every test's cleanup, which removes the editor first.
const saved = {
  rangeRects: Range.prototype.getClientRects,
  rangeBox: Range.prototype.getBoundingClientRect,
  elementFromPoint: document.elementFromPoint,
}
beforeAll(() => {
  Range.prototype.getClientRects = () => Object.assign([], { item: () => null }) as unknown as DOMRectList
  Range.prototype.getBoundingClientRect = () => new DOMRect()
  document.elementFromPoint = () => null
})
afterAll(() => {
  Range.prototype.getClientRects = saved.rangeRects
  Range.prototype.getBoundingClientRect = saved.rangeBox
  document.elementFromPoint = saved.elementFromPoint
})

afterEach(cleanup)
beforeEach(() => {
  flags.letterPictures = true
  api.uploadLetterPicture.mockReset()
  shrink.shrinkPicture.mockReset()
  shrink.shrinkPicture.mockResolvedValue(new Blob(['sample'], { type: 'image/jpeg' }))
  api.uploadLetterPicture.mockResolvedValue({ src: NEW_SRC, width: 600, height: 400 })
})

/** The editor with a letter, and the letter as it last wrote it. */
async function draw(initialHtml = '<h2>Sample heading</h2><p>Sample words.</p>') {
  const written = { html: '' }
  await act(async () => {
    render(
      <LetterEditor
        initialHtml={initialHtml}
        month="January 2027"
        onMonthChange={() => {}}
        onChange={(html) => {
          written.html = html
        }}
        onReady={(html) => {
          written.html = html
        }}
        bigger={false}
        onBiggerChange={() => {}}
      />,
    )
  })
  await waitFor(() => expect(written.html).not.toBe(''))
  return written
}

/** axe's faults in one part of the page; colour is measured in a real browser, not here. */
async function faults(element: Element): Promise<string[]> {
  const result = await axe.run(element, { rules: { 'color-contrast': { enabled: false } } })
  return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)
}

async function openForm() {
  fireEvent.click(screen.getByRole('button', { name: /^Add an event, line or picture/ }))
  fireEvent.click(await screen.findByRole('menuitem', { name: 'A picture' }))
  return screen.findByRole('group', { name: 'Add a picture' })
}

const picture = (name = 'sample.png', type = 'image/png') => new File(['sample'], name, { type })

describe('switched off', () => {
  it('offers no picture: the Add menu is as before', async () => {
    flags.letterPictures = false
    await draw()
    fireEvent.click(screen.getByRole('button', { name: /^Add an event or line/ }))
    const menu = await screen.findByRole('menu', { name: 'Add' })
    expect(within(menu).getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['An event', 'A line'])
  })
})

describe('the form', () => {
  it('opens from "A picture", takes the focus into its file field, and has no fault axe finds', async () => {
    await draw()
    fireEvent.click(screen.getByRole('button', { name: /^Add an event, line or picture/ }))
    const menu = await screen.findByRole('menu', { name: 'Add' })
    expect(within(menu).getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['An event', 'A line', 'A picture'])
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'A picture' }))
    const form = await screen.findByRole('group', { name: 'Add a picture' })
    const file = within(form).getByLabelText('Picture')
    await waitFor(() => expect(document.activeElement).toBe(file))
    expect(file.getAttribute('accept')).toBe('image/jpeg,image/png,image/webp')
    expect(within(form).getByRole('textbox', { name: 'Describe the picture' })).toBeTruthy()
    expect(within(form).getByRole('textbox', { name: 'Caption (optional)' })).toBeTruthy()
    expect(file.getAttribute('aria-describedby')).toBeTruthy()
    expect(document.getElementById(file.getAttribute('aria-describedby')!)?.textContent).toBe('A JPEG, PNG or WebP file. It is made 600 pixels wide at most.')
    expect(await faults(form)).toEqual([])
  })

  it('refuses a missing picture and missing words, each tied to its field, the first said aloud and given the focus', async () => {
    await draw()
    const form = await openForm()
    fireEvent.click(within(form).getByRole('button', { name: 'Add the picture' }))
    const file = within(form).getByLabelText('Picture')
    const alt = within(form).getByRole('textbox', { name: 'Describe the picture' })
    expect(within(form).getByRole('alert').textContent).toBe('Choose a picture to add.')
    expect(file.getAttribute('aria-invalid')).toBe('true')
    expect(alt.getAttribute('aria-invalid')).toBe('true')
    expect(alt.getAttribute('aria-describedby')).toContain(within(form).getByText('Describe the picture in a few words, for people who cannot see it.').id)
    expect(document.activeElement).toBe(file)
    expect(api.uploadLetterPicture).not.toHaveBeenCalled()
    expect(await faults(form)).toEqual([])
  })

  it('refuses a file of another kind or over 15 MB in words', async () => {
    await draw()
    const form = await openForm()
    const file = within(form).getByLabelText('Picture')
    fireEvent.change(within(form).getByRole('textbox', { name: 'Describe the picture' }), { target: { value: 'Two sample players' } })
    fireEvent.change(file, { target: { files: [picture('sample.gif', 'image/gif')] } })
    fireEvent.click(within(form).getByRole('button', { name: 'Add the picture' }))
    expect(within(form).getByRole('alert').textContent).toBe('Choose a JPEG, PNG or WebP picture.')
    const big = picture('sample.jpg', 'image/jpeg')
    Object.defineProperty(big, 'size', { value: 15 * 1024 * 1024 + 1 })
    fireEvent.change(file, { target: { files: [big] } })
    fireEvent.click(within(form).getByRole('button', { name: 'Add the picture' }))
    expect(within(form).getByRole('alert').textContent).toBe('This picture is larger than 15 MB. Choose a smaller one.')
    expect(api.uploadLetterPicture).not.toHaveBeenCalled()
  })

  it('closes on Escape and gives the focus back to the Add button', async () => {
    await draw()
    const form = await openForm()
    fireEvent.keyDown(within(form).getByLabelText('Picture'), { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Add a picture' })).toBeNull())
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Add an event, line or picture/ }))
  })

  it('sends the picture once, shrunk, and puts it in the letter in the cleaner\'s form with its caption', async () => {
    const written = await draw()
    const form = await openForm()
    const chosen = picture()
    fireEvent.change(within(form).getByLabelText('Picture'), { target: { files: [chosen] } })
    fireEvent.change(within(form).getByRole('textbox', { name: 'Describe the picture' }), { target: { value: '  Two sample players  ' } })
    fireEvent.change(within(form).getByRole('textbox', { name: 'Caption (optional)' }), { target: { value: 'Sample caption' } })
    await act(async () => {
      fireEvent.click(within(form).getByRole('button', { name: 'Add the picture' }))
    })
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Add a picture' })).toBeNull())
    expect(shrink.shrinkPicture).toHaveBeenCalledWith(chosen)
    expect(api.uploadLetterPicture).toHaveBeenCalledTimes(1)
    expect(written.html).toContain(`<p><img src="${NEW_SRC}" width="600" alt="Two sample players"><br><em>Sample caption</em></p>`)
  })

  it('says a refusal from the site in words, and adds nothing', async () => {
    api.uploadLetterPicture.mockRejectedValue(new Error('This picture is too large. Choose a smaller one.'))
    const written = await draw()
    const form = await openForm()
    fireEvent.change(within(form).getByLabelText('Picture'), { target: { files: [picture()] } })
    fireEvent.change(within(form).getByRole('textbox', { name: 'Describe the picture' }), { target: { value: 'Two sample players' } })
    await act(async () => {
      fireEvent.click(within(form).getByRole('button', { name: 'Add the picture' }))
    })
    expect(await within(form).findByText('This picture is too large. Choose a smaller one.')).toBeTruthy()
    expect(written.html).not.toContain('<img')
  })
})

describe('the picture in the letter', () => {
  const letter = `<h2>Sample heading</h2><p><img src="${SRC}" width="600" alt="Two sample players"><br><em>Sample caption</em></p><p>Sample words.</p>`

  it('is read from the cleaner\'s form and written back the same, with Change and Remove named for it, and no fault axe finds', async () => {
    const written = await draw(letter)
    expect(written.html).toBe(letter)
    const shown = screen.getByRole('img', { name: 'Two sample players' })
    const figure = shown.closest('[data-letter-picture]')!
    expect(within(figure as HTMLElement).getByText('Sample caption')).toBeTruthy()
    expect(within(figure as HTMLElement).getByRole('button', { name: 'Change the picture: Two sample players' }).textContent).toBe('Change')
    expect(within(figure as HTMLElement).getByRole('button', { name: 'Remove the picture: Two sample players' }).textContent).toBe('Remove')
    expect(await faults(figure)).toEqual([])
  })

  it('leaves out a picture from anywhere else', async () => {
    const written = await draw('<p><img src="https://pictures.example.org/x.jpg" width="600" alt="Elsewhere"></p><p>Sample words.</p>')
    expect(written.html).not.toContain('<img')
  })

  it('is taken out by Remove', async () => {
    const written = await draw(letter)
    fireEvent.click(screen.getByRole('button', { name: 'Remove the picture: Two sample players' }))
    await waitFor(() => expect(written.html).not.toContain('<img'))
  })

  it('opens the form with its words from Change, and saves new words in place without a new upload', async () => {
    const written = await draw(letter)
    fireEvent.click(screen.getByRole('button', { name: 'Change the picture: Two sample players' }))
    const form = await screen.findByRole('group', { name: 'Change the picture' })
    const alt = within(form).getByRole('textbox', { name: 'Describe the picture' }) as HTMLInputElement
    expect(alt.value).toBe('Two sample players')
    expect((within(form).getByRole('textbox', { name: 'Caption (optional)' }) as HTMLInputElement).value).toBe('Sample caption')
    expect(within(form).getByLabelText('New picture (optional)')).toBeTruthy()
    fireEvent.change(alt, { target: { value: 'Two sample players at a board' } })
    await act(async () => {
      fireEvent.click(within(form).getByRole('button', { name: 'Save the picture' }))
    })
    await waitFor(() => expect(written.html).toContain(`<p><img src="${SRC}" width="600" alt="Two sample players at a board"><br><em>Sample caption</em></p>`))
    expect(api.uploadLetterPicture).not.toHaveBeenCalled()
  })
})
