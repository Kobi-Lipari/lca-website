// src/components/announce/DraftWords.tsx
//
// The words editor of AnnouncementDraftEditor (WS16 part 3, change F), the
// plain parts of the Newsletter page's editor and nothing else: main
// headings, bold, italic, links and a bulleted list, with the same prompts
// for an empty part (PART_PROMPTS) and the same rule for a link's address
// (keepableAddress), read from domain/mail. No event, month or schedule
// part. Loaded with React.lazy from ./AnnouncementDraftEditor, so a page
// that never opens the editor never loads the editor's code. Nothing here
// imports from src/areas.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Link from '@tiptap/extension-link'
import { Placeholder } from '@tiptap/extensions'
import { Bold, Heading, Italic, Link2, List } from 'lucide-react'
import { PART_PROMPTS } from '@domain/mail/letter'
import { keepableAddress } from '@domain/mail/letterLink'
import { cn } from '@/lib/utils'

/** A link that holds its address and nothing else, as the cleaner keeps it. */
const KeptLink = Link.extend({
  addAttributes() {
    return { href: { default: null, parseHTML: (element: HTMLElement) => element.getAttribute('href') } }
  },
})

/** The prompt for an empty paragraph: the part's own, by how many main headings come before it, from the one list. */
function promptAt(editor: Editor, pos: number): string {
  let headings = 0
  editor.state.doc.nodesBetween(0, pos, (node) => {
    if (node.type.name === 'heading') headings += 1
    return node.type.name === 'doc'
  })
  return PART_PROMPTS[Math.min(Math.max(headings - 1, 0), PART_PROMPTS.length - 1)]
}

const TOOL =
  'inline-flex h-11 min-w-11 flex-none items-center justify-center gap-1.5 rounded-lg px-2 text-[14.5px] font-semibold text-ink outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-focus aria-pressed:bg-foreground aria-pressed:text-background disabled:cursor-default disabled:opacity-60'

const WORDS_CLASSES = [
  'min-h-48 px-4 py-4 font-serif text-[17px] leading-[1.62] text-ink outline-none',
  '[&_p]:mb-2.5 [&_strong]:font-bold [&_a]:underline [&_a]:underline-offset-3',
  '[&_h2]:mb-2.5 [&_h2]:mt-6 [&_h2]:font-sans [&_h2]:text-xl [&_h2]:font-bold [&_h2]:leading-tight [&>h2:first-child]:mt-0',
  '[&_ul]:mb-2.5 [&_ul]:list-disc [&_ul]:pl-6 [&_li>p]:mb-1',
  '[&_p.is-empty]:before:pointer-events-none [&_p.is-empty]:before:float-left [&_p.is-empty]:before:h-0 [&_p.is-empty]:before:font-sans',
  '[&_p.is-empty]:before:text-muted-foreground [&_p.is-empty]:before:content-[attr(data-placeholder)]',
].join(' ')

/** What the words editor takes: its words, the change, whether it is shut, and its label's id. */
export interface DraftWordsProps {
  bodyHtml: string
  onChange: (bodyHtml: string) => void
  disabled: boolean
  labelledBy: string
  labels: { heading: string; bold: string; italic: string; link: string; list: string; linkAddress: string; addLink: string; removeLink: string; cancel: string; badLink: string; tools: string }
}

function Tool({ label, pressed, disabled, onPress, children }: { label: string; pressed: boolean; disabled: boolean; onPress: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} aria-pressed={pressed} disabled={disabled} onClick={onPress} className={TOOL}>
      {children}
    </button>
  )
}

/** The field that takes a link's address, under the tools; its refusal is said once, in the same words as the page's. */
function LinkField({ editor, labels, onClose }: { editor: Editor; labels: DraftWordsProps['labels']; onClose: () => void }) {
  const existing = (editor.getAttributes('link').href as string | undefined) ?? ''
  const [address, setAddress] = useState(existing)
  const [wrong, setWrong] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const wrongId = useId()
  useEffect(() => input.current?.focus(), [])

  function keep() {
    const href = keepableAddress(address)
    if (href === null) {
      setWrong(true)
      input.current?.focus()
      return
    }
    const chain = editor.chain().focus()
    if (existing) chain.extendMarkRange('link').setLink({ href }).run()
    else if (editor.state.selection.empty) chain.insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] }).run()
    else chain.setLink({ href }).run()
    onClose()
  }

  return (
    <div
      role="group"
      aria-label={labels.link}
      className="flex flex-wrap items-end gap-3 border-b border-border px-3 py-3"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          onClose()
        }
      }}
    >
      <label className="flex min-w-[min(100%,16rem)] flex-1 flex-col gap-1 text-sm font-semibold text-ink">
        {labels.linkAddress}
        <input
          ref={input}
          type="text"
          inputMode="url"
          autoComplete="off"
          value={address}
          placeholder="https://"
          aria-invalid={wrong || undefined}
          aria-describedby={wrong ? wrongId : undefined}
          onChange={(event) => {
            setAddress(event.target.value)
            setWrong(false)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              keep()
            }
          }}
          className="h-11 rounded-lg border border-muted-foreground bg-background px-3 text-base font-normal text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={keep} className="inline-flex h-11 items-center rounded-lg bg-brand-navy px-4 text-[14.5px] font-semibold text-white outline-none focus-visible:ring-3 focus-visible:ring-focus">
          {labels.addLink}
        </button>
        {existing && (
          <button
            type="button"
            onClick={() => {
              editor.chain().focus().extendMarkRange('link').unsetLink().run()
              onClose()
            }}
            className="inline-flex h-11 items-center rounded-lg border border-muted-foreground bg-background px-4 text-[14.5px] font-semibold text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus"
          >
            {labels.removeLink}
          </button>
        )}
        <button type="button" onClick={onClose} className="inline-flex h-11 items-center rounded-lg px-3 text-[14.5px] font-semibold text-ink underline underline-offset-3 outline-none focus-visible:ring-3 focus-visible:ring-focus">
          {labels.cancel}
        </button>
      </div>
      {wrong && (
        <p id={wrongId} role="alert" className="basis-full text-[15px] font-semibold text-destructive">
          {labels.badLink}
        </p>
      )}
    </div>
  )
}

export default function DraftWords({ bodyHtml, onChange, disabled, labelledBy, labels }: DraftWordsProps) {
  const [linking, setLinking] = useState(false)
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2] },
        code: false,
        codeBlock: false,
        blockquote: false,
        strike: false,
        underline: false,
        orderedList: false,
        horizontalRule: false,
        link: false,
      }),
      KeptLink.configure({
        autolink: false,
        openOnClick: false,
        HTMLAttributes: { target: null, rel: null, class: null },
        isAllowedUri: (url) => keepableAddress(url) !== null,
      }),
      Placeholder.configure({ placeholder: ({ editor: at, pos }) => promptAt(at, pos), showOnlyCurrent: false, includeChildren: false }),
    ],
    content: bodyHtml,
    editable: !disabled,
    editorProps: { attributes: { class: WORDS_CLASSES, role: 'textbox', 'aria-multiline': 'true', 'aria-labelledby': labelledBy } },
    onUpdate: ({ editor: changed }) => onChange(changed.getHTML()),
  })
  useEffect(() => {
    editor?.setEditable(!disabled, false)
  }, [editor, disabled])
  // Words given from outside after the editor was made (a late load, a save that answers cleaned words, a read again
  // after a refusal) replace what it shows, without counting as a change, so the next save sends what is shown.
  useEffect(() => {
    if (editor && !editor.isDestroyed && bodyHtml !== editor.getHTML()) editor.commands.setContent(bodyHtml, { emitUpdate: false })
  }, [editor, bodyHtml])
  const marks = useEditorState({
    editor,
    selector: ({ editor: at }) => ({
      heading: at?.isActive('heading', { level: 2 }) ?? false,
      bold: at?.isActive('bold') ?? false,
      italic: at?.isActive('italic') ?? false,
      link: at?.isActive('link') ?? false,
      list: at?.isActive('bulletList') ?? false,
    }),
  })
  if (!editor) return null
  const off = disabled
  return (
    <div className={cn('rounded-lg border border-muted-foreground bg-background', off && 'opacity-80')}>
      <div role="toolbar" aria-label={labels.tools} className="flex flex-wrap gap-1 border-b border-border px-2 py-1.5">
        <Tool label={labels.heading} pressed={marks?.heading ?? false} disabled={off} onPress={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>
          <Heading aria-hidden="true" className="size-4" />
        </Tool>
        <Tool label={labels.bold} pressed={marks?.bold ?? false} disabled={off} onPress={() => editor.chain().focus().toggleBold().run()}>
          <Bold aria-hidden="true" className="size-4" />
        </Tool>
        <Tool label={labels.italic} pressed={marks?.italic ?? false} disabled={off} onPress={() => editor.chain().focus().toggleItalic().run()}>
          <Italic aria-hidden="true" className="size-4" />
        </Tool>
        <Tool label={labels.link} pressed={linking || (marks?.link ?? false)} disabled={off} onPress={() => setLinking((open) => !open)}>
          <Link2 aria-hidden="true" className="size-4" />
        </Tool>
        <Tool label={labels.list} pressed={marks?.list ?? false} disabled={off} onPress={() => editor.chain().focus().toggleBulletList().run()}>
          <List aria-hidden="true" className="size-4" />
        </Tool>
      </div>
      {linking && !off && <LinkField editor={editor} labels={labels} onClose={() => setLinking(false)} />}
      <EditorContent editor={editor} />
    </div>
  )
}
