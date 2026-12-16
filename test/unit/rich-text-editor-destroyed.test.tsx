// @vitest-environment jsdom
//
// The shared rich text editor (src/areas/governance/components/RichTextEditor.tsx) and an editor instance the
// library has already destroyed. On a first mount the library can replace the instance a render holds with a new
// one, destroying the old; the editor's effect that pushes in new content then read the old one, whose schema is
// gone, and threw, which took Group email down on a production build. The library is stood in for here, so the
// case is the effect's own: a destroyed editor is left alone, and a live one still takes new content.
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  editor: null as null | { isDestroyed: boolean; getHTML: () => string; commands: { setContent: (html: string) => void }; isActive: () => boolean },
}))
vi.mock('@tiptap/react', () => ({
  useEditor: () => state.editor,
  EditorContent: () => null,
}))

const { RichTextEditor } = await import('@/areas/governance/components/RichTextEditor')

afterEach(() => {
  cleanup()
  state.editor = null
})

describe('the rich text editor and a destroyed editor instance', () => {
  it('leaves a destroyed editor alone, on the first mount and when new content comes, and does not throw', () => {
    const setContent = vi.fn()
    state.editor = {
      isDestroyed: true,
      getHTML: () => { throw new TypeError("Cannot read properties of null (reading 'cached')") },
      commands: { setContent },
      isActive: () => false,
    }
    const view = render(<RichTextEditor content="<p>Sample words.</p>" onChange={() => {}} />)
    view.rerender(<RichTextEditor content="<p>Other sample words.</p>" onChange={() => {}} />)
    expect(setContent).not.toHaveBeenCalled()
  })

  it('still pushes new content into a live editor, and only when it differs', () => {
    const setContent = vi.fn()
    const html = '<p>Sample words.</p>'
    state.editor = { isDestroyed: false, getHTML: () => html, commands: { setContent }, isActive: () => false }
    const view = render(<RichTextEditor content="<p>Sample words.</p>" onChange={() => {}} />)
    expect(setContent).not.toHaveBeenCalled()
    view.rerender(<RichTextEditor content="<p>Other sample words.</p>" onChange={() => {}} />)
    expect(setContent).toHaveBeenCalledWith('<p>Other sample words.</p>')
  })
})
