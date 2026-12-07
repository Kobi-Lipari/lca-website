// src/areas/admin/newsletter/LetterEditor.tsx
//
// The letter's tools and the letter itself, one editing surface you click
// and type on (board Newsletter-Page-4, P5, P6 and P8; decision 38).
//
// The tools: Formatting, then the Add menu and Bigger box at the row's end.
// Formatting opens and closes Bold, Italic, Heading, List, Link and Undo on
// a row of their own under them: closed at first, aria-expanded, remembered
// open or closed on this device alone, the page working the same without
// that memory, and the keys for bold, italic and the rest at work while they
// are closed. Each is a real button with a name, at least 44px, that says
// when it is on by aria-pressed; the row is one stop for the keyboard, its
// tools reached by the arrow keys. Heading makes a main heading; on a main heading it
// offers a smaller one, but only when a main heading stands above it, since
// the server refuses a letter whose first heading is a smaller one, and a
// third press makes plain words again; each change is read out. Link takes
// its address in a small field on the page, never the browser's prompt, the
// words chosen staying marked meanwhile, and takes only an address the
// email's cleaner keeps, saying in words when it cannot. The Add menu reads "Add an event or line" and holds "An event", which
// opens a small form under the tools (AddEventForm.tsx) that puts one line in
// the letter, and "A line", both put in after the block that holds the caret
// (blockPlace.ts). While letterPictures is on it reads "Add an event, line
// or picture" and holds "A picture" too, which opens AddPictureForm.tsx in
// the same place: a picture from the device, shrunk to 600 pixels wide at
// most and kept on the site's own storage, with its description and an
// optional caption, put in as a block of its own (letterPicture.tsx), which
// shows Change and Remove in the letter. Each thing that opens takes the
// focus, closes on Escape and gives the focus back.
//
// For a club tournament announcement (WS16 part 3, change E), the band
// draws the event from the letter's stored facts in place of "LCA
// Newsletter" and the month, which is neither shown nor edited; "In this
// issue" is "In this email"; the Add menu holds "A line" alone, since the
// event is the letter's own; and while "Take the new details" is at work
// the letter cannot be typed in.
//
// The letter: the navy band with the rook, "LCA Newsletter" and the month,
// edited in place from its "Click to edit" chip; "In this issue", made from
// the headings; then the parts, in the email's own look. The editor kit is
// held to what the cleaner keeps (p, br, strong, em, h2, h3, lists, a line
// and links), its links written with their address alone, so an ordinary
// save comes back unchanged; strike, underline, code, code blocks and quotes
// are not offered, and pasted ones become plain words. An empty part shows
// its prompt, the board's words in PART_PROMPTS for the first three parts,
// through the kit's placeholder piece, which marks each empty paragraph:
// the words are chosen by the part's place among the headings, read live
// from the letter, so they follow as headings are added or taken away. The
// letter's end shows "Click here to write the next part". The part being
// typed in shows an outline and the "Editing" chip, and a heading under the
// pointer its dashed outline and "Click to edit". No separate edit mode.
//
// For a letter to chosen people (the Email page's, `plain`), the band draws
// the top of the email it is sent as: the association's name and the
// subject as its heading, the month neither shown nor edited, and no "In
// this issue", since that email has none.
//
// Bigger box, at the row's end beside the Add menu, fills the window with
// the letter, and a second press, or Escape, gives it back its own size; it
// says which by aria-pressed. Nothing stands under the letter.
//
// On a tablet and a phone, under 1024 pixels (boards P19 and P20), the tools
// are the boards' big ones, 48 pixels tall: a tablet's in one row with their
// words, the Add menu and Bigger box at the row's end, as on a computer; a
// phone's six, once opened, in a row of their own, each its mark alone with
// its word kept for a screen reader, and the Add menu and Bigger box with
// their words on the row under Formatting. The band and the letter take the
// boards' own sizes there.

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Link from '@tiptap/extension-link'
import { Focus, Placeholder, Selection as KeptSelection } from '@tiptap/extensions'
import { closeHistory } from '@tiptap/pm/history'
import { Bold, ChevronDown, Expand, Heading, Italic, Link2, List, Pencil, Plus, Shrink, Type, Undo2 } from 'lucide-react'
import { letterParts, PART_PROMPTS } from '@domain/mail/letter'
import { LcaMark } from '@/components/LcaMark'
import { FEATURES } from '@/lib/features'
import { cn } from '@/lib/utils'
import { AddEventForm } from './AddEventForm'
import { AddPictureForm } from './AddPictureForm'
import { LetterPicture, type PictureChange } from './letterPicture'
import { blockPlace } from './blockPlace'
import { EMPTY_EVENT } from './eventLine'
import { InThisIssue } from './InThisIssue'
import { keepableAddress, keepVisible, MONTH_LABEL_MAX } from './letterRules'

/**
 * A link that holds its address and nothing else, as the cleaner keeps it: a link pasted in with a target, a rel, a
 * class or a title comes into the letter with its address alone.
 */
const KeptLink = Link.extend({
  addAttributes() {
    return { href: { default: null, parseHTML: (element: HTMLElement) => element.getAttribute('href') } }
  },
})

/** A space that holds the band's line open while the month is empty, made from its code so the source shows it. */
const NO_BREAK_SPACE = String.fromCharCode(0xa0)

/** The prompt at the letter's end, and in a part past the first three. */
const NEXT_PART = 'Click here to write the next part'

/**
 * The band's "LCA Newsletter", in the email's own light gold on its navy band (the email layout's GOLD_ON_NAVY, 10.55
 * to 1): the band is navy in every look, as the email's is, so its words keep the email's colour.
 */
const BAND_GOLD = '#efd98a'

/** The prompts as the letter's style reads them, by a part's place among the headings, from the one list of words. */
const PROMPT_WORDS = {
  '--prompt-1': JSON.stringify(PART_PROMPTS[0]),
  '--prompt-2': JSON.stringify(PART_PROMPTS[1]),
  '--prompt-3': JSON.stringify(PART_PROMPTS[2]),
}

/**
 * The letter's look, in the email's own form, and its signs: an empty part as a dashed box with its prompt (a part's
 * only paragraph, between two headings or at the end, or the letter's last or only paragraph), the part being typed in
 * outlined with its "Editing" chip, and a heading under the pointer outlined with "Click to edit". The chips are drawn
 * with no words for a screen reader, which knows where the caret is.
 */
const LETTER_CLASSES = [
  'min-h-full px-5 pb-6 pt-[22px] font-serif text-[17px] leading-[1.62] text-ink outline-none sm:px-[52px] md:max-lg:px-10 max-sm:px-4',
  '[&_p]:mb-2.5 [&_strong]:font-bold [&_a]:underline [&_a]:underline-offset-3',
  '[&_h2]:relative [&_h2]:mb-2.5 [&_h2]:mt-6 [&_h2]:font-sans [&_h2]:text-xl [&_h2]:font-bold [&_h2]:leading-tight [&_h2]:tracking-[-0.005em]',
  "[&_h2]:before:mb-3 [&_h2]:before:block [&_h2]:before:h-[3px] [&_h2]:before:w-8 [&_h2]:before:bg-gold-ink-badge [&_h2]:before:content-['']",
  '[&>h2:first-child]:mt-0 [&_h3]:relative [&_h3]:mb-2 [&_h3]:mt-5 [&_h3]:font-sans [&_h3]:text-[17px] [&_h3]:font-bold',
  '[&_ul]:mb-2.5 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:mb-2.5 [&_ol]:list-decimal [&_ol]:pl-6 [&_li>p]:mb-1',
  '[&_hr]:my-6 [&_hr]:border-0 [&_hr]:border-t [&_hr]:border-border [&_.kept-selection]:bg-lca-gold/30',
  // An empty part, the letter's end and an empty letter: a dashed box holding the prompt.
  '[&>p.is-empty:is(:last-child,h2+*:has(+h2))]:min-h-12 [&>p.is-empty:is(:last-child,h2+*:has(+h2))]:rounded-lg [&>p.is-empty:is(:last-child,h2+*:has(+h2))]:border-[1.5px]',
  '[&>p.is-empty:is(:last-child,h2+*:has(+h2))]:border-dashed [&>p.is-empty:is(:last-child,h2+*:has(+h2))]:border-muted-foreground [&>p.is-empty:is(:last-child,h2+*:has(+h2))]:px-4 [&>p.is-empty:is(:last-child,h2+*:has(+h2))]:py-2.5',
  '[&>p.is-empty:is(:last-child,h2+*:has(+h2))]:before:pointer-events-none [&>p.is-empty:is(:last-child,h2+*:has(+h2))]:before:float-left [&>p.is-empty:is(:last-child,h2+*:has(+h2))]:before:h-0',
  '[&>p.is-empty:is(:last-child,h2+*:has(+h2))]:before:font-sans [&>p.is-empty:is(:last-child,h2+*:has(+h2))]:before:text-[15.5px] [&>p.is-empty:is(:last-child,h2+*:has(+h2))]:before:text-muted-foreground',
  '[&>p.is-empty:is(:last-child,h2+*:has(+h2))]:before:content-[attr(data-placeholder)] [&>p.is-empty:only-child:first-child]:before:content-(--prompt-1)',
  '[&>h2:nth-of-type(1)+p.is-empty:is(:last-child,:has(+h2))]:before:content-(--prompt-1) [&>h2:nth-of-type(2)+p.is-empty:is(:last-child,:has(+h2))]:before:content-(--prompt-2)',
  '[&>h2:nth-of-type(3)+p.is-empty:is(:last-child,:has(+h2))]:before:content-(--prompt-3)',
  // The part being typed in: an outline and the "Editing" chip.
  '[&>.has-focus]:relative [&>.has-focus]:rounded-sm [&>.has-focus]:outline-[1.5px] [&>.has-focus]:outline-offset-[6px] [&>.has-focus]:outline-ink [&>.has-focus]:outline-solid',
  '[&>.has-focus]:after:absolute [&>.has-focus]:after:-top-[19px] [&>.has-focus]:after:right-1 [&>.has-focus]:after:rounded-md [&>.has-focus]:after:bg-foreground [&>.has-focus]:after:px-2',
  "[&>.has-focus]:after:font-sans [&>.has-focus]:after:text-xs [&>.has-focus]:after:font-semibold [&>.has-focus]:after:leading-6 [&>.has-focus]:after:text-background [&>.has-focus]:after:content-['Editing'_/_'']",
  // A heading under the pointer: its dashed outline and "Click to edit".
  '[&>h2:not(.has-focus):hover]:outline-1 [&>h2:not(.has-focus):hover]:outline-offset-[6px] [&>h2:not(.has-focus):hover]:outline-dashed [&>h2:not(.has-focus):hover]:outline-ink/50',
  '[&>h2:not(.has-focus):hover]:after:absolute [&>h2:not(.has-focus):hover]:after:bottom-0 [&>h2:not(.has-focus):hover]:after:right-0 [&>h2:not(.has-focus):hover]:after:rounded-full',
  '[&>h2:not(.has-focus):hover]:after:border [&>h2:not(.has-focus):hover]:after:border-border [&>h2:not(.has-focus):hover]:after:bg-background [&>h2:not(.has-focus):hover]:after:px-2.5',
  "[&>h2:not(.has-focus):hover]:after:text-xs [&>h2:not(.has-focus):hover]:after:font-semibold [&>h2:not(.has-focus):hover]:after:leading-7 [&>h2:not(.has-focus):hover]:after:content-['Click_to_edit'_/_'']",
].join(' ')

/** The smallest and largest the letter's box is at first. */
const SHEET_MIN = 320
const SHEET_MAX = 3000

/** How much taller the tools stand with the six formatting tools open on their own row. */
const FORMATTING_ROW = 52

/** Where this device remembers whether the formatting tools are open: 'open', or anything else for closed. */
const FORMATTING_KEY = 'lca.newsletter.formatting'

/** Whether this device last left the formatting tools open; closed when it cannot say, as in a private window. */
function formattingWasOpen(): boolean {
  try {
    return window.localStorage.getItem(FORMATTING_KEY) === 'open'
  } catch {
    return false
  }
}

/** Remembers the formatting tools open or closed on this device; a browser that keeps nothing changes nothing. */
function rememberFormatting(open: boolean) {
  try {
    window.localStorage.setItem(FORMATTING_KEY, open ? 'open' : 'closed')
  } catch {
    // Nothing is kept; the tools are closed again on the next visit.
  }
}

/**
 * One line's room kept above the bar at the foot, always: the bar's status line with words in it (a test sent, or why
 * Send waits) makes the bar a line taller, 31 pixels, and the line about a sign-in that ended makes the head about a line
 * taller and moves the letter down as much. Either takes this room, so the letter's foot at first view stays above the
 * bar, the size of the bar and the head as they are drawn at first changing nothing of it.
 */
const LINE_ROOM = 31

/**
 * The letter's box at first: what the window holds under the head, the row of fields with the Subject count's line, the
 * tools, the room kept for the bar at the foot and one line's room above it (LINE_ROOM).
 */
function firstSheetHeight(formatting = false): number {
  const room = typeof window === 'undefined' ? 760 : window.innerHeight - 376 - LINE_ROOM - (formatting ? FORMATTING_ROW : 0)
  return Math.min(SHEET_MAX, Math.max(SHEET_MIN, Math.round(room)))
}

/**
 * What stands under the letter's box at first, as the 376 above holds it under the usual head: the bar at the foot and
 * the room kept above it, 84 pixels, since the grip's row of 52 that stood there is gone, and one line's room more
 * (LINE_ROOM). Sending later (mailLater) makes the head taller by a line or two for a letter given a time or held, so with
 * that switch on the first height is read from where the box's top really stands (firstHeightFrom), and the letter's foot
 * shows above the bar at first view whatever the head holds.
 */
const BELOW_THE_SHEET = 84 + LINE_ROOM

/**
 * The least that first height may be, under SHEET_MIN where the head and a narrow window leave less room, as at 1024
 * pixels with a letter given a time.
 */
const FIRST_MIN = 240

/** The letter's first height from where its box's top stands on the page, in pixels from the page's top. */
function firstHeightFrom(top: number, windowHeight: number): number {
  return Math.min(SHEET_MAX, Math.max(FIRST_MIN, Math.round(windowHeight - top - BELOW_THE_SHEET)))
}

/**
 * Brings the caret, or the words chosen, into view as the keyboard gives the letter the focus: inside the letter's own
 * box and clear of the page's header and of the room kept at its foot, by the scroll margins every control the keyboard
 * reaches keeps. The browser shows the letter's top as it takes the focus, which leaves a caret further down in its box
 * out of view, or under the room kept for the bar. A mark of no size stands in for the caret while the browser scrolls.
 */
function showCaret(now: Editor, box: HTMLElement) {
  let at: { top: number; bottom: number }
  try {
    at = now.view.coordsAtPos(now.state.selection.head)
  } catch {
    return
  }
  const room = box.getBoundingClientRect()
  const letter = getComputedStyle(now.view.dom)
  const mark = document.createElement('span')
  mark.setAttribute('aria-hidden', 'true')
  Object.assign(mark.style, {
    position: 'absolute', left: '0', width: '1px', pointerEvents: 'none',
    top: `${at.top - room.top + box.scrollTop}px`, height: `${Math.max(1, at.bottom - at.top)}px`,
    scrollMarginTop: letter.scrollMarginTop, scrollMarginBottom: letter.scrollMarginBottom,
  })
  box.appendChild(mark)
  mark.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  mark.remove()
}

/**
 * Keeps the line being typed clear of the bar at the window's foot, which the editor's own scroll to the caret knows
 * nothing of: that scroll, which runs first, keeps the caret 5 pixels inside the letter's box and the window, as page
 * step 4 left it. Then a mark of no size at the caret's height, in the editor's own root, outside the letter's box,
 * with no room above it and the letter's own room below it (96 pixels, or 144 on a phone), is brought into view, so
 * only the window, or the letter made bigger, moves, and only while the caret's line would stand in the room kept for
 * the bar; going back up the letter moves nothing more than before. Nothing is asked once the letter has left the page.
 */
function keepCaretClearOfTheBar(view: Editor['view'], box: HTMLElement | null) {
  const root = box?.parentElement
  if (!root || view.isDestroyed || !view.dom.isConnected) return
  let at: { top: number; bottom: number }
  try {
    at = view.coordsAtPos(view.state.selection.head, 1)
  } catch {
    return
  }
  const mark = document.createElement('span')
  mark.setAttribute('aria-hidden', 'true')
  Object.assign(mark.style, {
    position: 'absolute', left: '0', top: '0', width: '1px', pointerEvents: 'none', height: `${Math.max(1, at.bottom - at.top)}px`,
    scrollMarginTop: '0px', scrollMarginBottom: getComputedStyle(view.dom).scrollMarginBottom,
  })
  root.appendChild(mark)
  // Moved to the caret's height from where it first stands, whatever box it is placed by.
  mark.style.top = `${at.top - mark.getBoundingClientRect().top}px`
  mark.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  mark.remove()
}

/** Whether a main heading stands anywhere before a place in the letter. */
function mainHeadingBefore(editor: Editor, at: number): boolean {
  let found = false
  editor.state.doc.nodesBetween(0, at, (node) => {
    if (found) return false
    if (node.type.name === 'heading' && node.attrs.level === 2) found = true
    return !found
  })
  return found
}

/**
 * Heading, pressed: plain words become a main heading; a main heading becomes a smaller one when a main heading stands
 * above it, else plain words; a smaller heading becomes plain words. Returns what the line now is, in words.
 */
function nextHeading(editor: Editor): string {
  const { $from } = editor.state.selection
  const block = $from.parent
  const level = block.type.name === 'heading' ? Number(block.attrs.level) : 0
  if (level === 0) {
    editor.chain().setHeading({ level: 2 }).run()
    return 'Main heading'
  }
  if (level === 2 && $from.depth > 0 && mainHeadingBefore(editor, $from.before())) {
    editor.chain().setHeading({ level: 3 }).run()
    return 'Smaller heading'
  }
  editor.chain().setParagraph().run()
  return 'No heading'
}

/** Puts the caret at the start of a part: in the line under its heading, or at the heading's end when nothing follows. */
function goToPart(editor: Editor, index: number) {
  let seen = -1
  let at = -1
  editor.state.doc.forEach((node, offset) => {
    if (at >= 0 || node.type.name !== 'heading' || node.attrs.level !== 2 || node.textContent.trim() === '') return
    seen += 1
    if (seen === index) at = offset
  })
  if (at < 0) return
  const heading = editor.state.doc.nodeAt(at)
  if (!heading) return
  const after = at + heading.nodeSize
  const next = editor.state.doc.nodeAt(after)
  editor.chain().focus().setTextSelection(next && next.isTextblock ? after + 1 : after - 1).scrollIntoView().run()
}

/**
 * One tool of the row: its mark, its word, 44px tall, 48 on a tablet and a phone. A tool that is on is filled with the
 * words' own colour, its words in the ground's, which holds well over 3 to 1 against the row in every look, beside
 * aria-pressed.
 */
const TOOL = 'inline-flex h-11 flex-none items-center gap-1.5 rounded-lg px-2 text-[14.5px] font-semibold text-ink outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-focus aria-pressed:bg-foreground aria-pressed:text-background max-lg:h-12'

interface ToolProps {
  index: number
  active: number
  onActive: (index: number) => void
  pressed?: boolean
  disabled?: boolean
  onPress: () => void
  icon: ReactNode
  children: ReactNode
  /** Drawn with its own edge, as the Add menu's button is, and with its words on a phone too. */
  boxed?: boolean
  buttonRef?: (element: HTMLButtonElement | null) => void
  /** What it opens: a menu, or a part of the page (no kind), which it says is open or shut. */
  popup?: { expanded: boolean; controls: string; kind?: 'menu' }
}

/**
 * A tool: a mouse press leaves the caret in the letter, so a tool acts on the words chosen there. On a phone a tool
 * that is not boxed shows its mark alone, the whole of its cell in the row, its word kept for a screen reader.
 */
function Tool({ index, active, onActive, pressed, disabled, onPress, icon, children, boxed = false, buttonRef, popup }: ToolProps) {
  return (
    <button
      ref={buttonRef}
      type="button"
      data-tool=""
      tabIndex={index === active ? 0 : -1}
      aria-pressed={pressed}
      aria-disabled={disabled || undefined}
      aria-haspopup={popup?.kind}
      aria-expanded={popup?.expanded}
      aria-controls={popup?.expanded ? popup.controls : undefined}
      onFocus={() => onActive(index)}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => {
        if (!disabled) onPress()
      }}
      className={cn(TOOL, disabled && 'cursor-default opacity-60', boxed ? 'border border-ink/40 bg-background px-2.5 max-md:h-11' : 'max-md:w-full max-md:justify-center max-md:px-0')}
    >
      {icon}
      {boxed ? children : <span className="max-md:sr-only">{children}</span>}
    </button>
  )
}

/** The small field that takes a link's address, on the page, under the tools. */
function LinkField({ editor, id, onClose }: { editor: Editor; id: string; onClose: (to: 'tool' | 'letter') => void }) {
  const existing = (editor.getAttributes('link').href as string | undefined) ?? ''
  const needsWords = !existing && editor.state.selection.empty
  const [address, setAddress] = useState(existing)
  const [words, setWords] = useState('')
  const [wrong, setWrong] = useState(false)
  const addressRef = useRef<HTMLInputElement>(null)
  const wrongId = useId()
  useEffect(() => {
    addressRef.current?.focus()
  }, [])

  function keep() {
    const href = keepableAddress(address)
    if (href === null) {
      setWrong(true)
      addressRef.current?.focus()
      return
    }
    const chain = editor.chain().focus()
    if (existing) chain.extendMarkRange('link').setLink({ href }).run()
    else if (needsWords) chain.insertContent({ type: 'text', text: words.trim() || href, marks: [{ type: 'link', attrs: { href } }] }).run()
    else chain.setLink({ href }).run()
    onClose('letter')
  }

  return (
    <div
      id={id}
      role="group"
      aria-label="Add a link"
      className="flex flex-wrap items-end gap-3 border-x border-b border-border bg-background px-3 py-3"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          onClose('tool')
        }
      }}
    >
      <label className="flex min-w-[min(100%,16rem)] flex-1 flex-col gap-1 text-sm font-semibold text-ink">
        Link address
        <input
          ref={addressRef}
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
      {needsWords && (
        <label className="flex min-w-[min(100%,12rem)] flex-1 flex-col gap-1 text-sm font-semibold text-ink">
          Words to show
          <input
            type="text"
            autoComplete="off"
            value={words}
            onChange={(event) => setWords(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                keep()
              }
            }}
            className="h-11 rounded-lg border border-muted-foreground bg-background px-3 text-base font-normal text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus"
          />
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        {/* Its edge is drawn in forced colors alone, where the navy ground is not, so the button keeps its frame there. */}
        <button type="button" onClick={keep} className="inline-flex h-11 items-center rounded-lg bg-brand-navy px-4 text-[14.5px] font-semibold text-white outline-none focus-visible:ring-3 focus-visible:ring-focus forced-colors:border forced-colors:border-[ButtonText]">
          {existing ? 'Change the link' : 'Add the link'}
        </button>
        {existing && (
          <button
            type="button"
            onClick={() => {
              editor.chain().focus().extendMarkRange('link').unsetLink().run()
              onClose('letter')
            }}
            className="inline-flex h-11 items-center rounded-lg border border-muted-foreground bg-background px-4 text-[14.5px] font-semibold text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus"
          >
            Remove the link
          </button>
        )}
        <button type="button" onClick={() => onClose('tool')} className="inline-flex h-11 items-center rounded-lg px-3 text-[14.5px] font-semibold text-ink underline underline-offset-3 outline-none focus-visible:ring-3 focus-visible:ring-focus">
          Cancel
        </button>
      </div>
      {wrong && (
        <p id={wrongId} role="alert" className="basis-full text-[15px] font-semibold text-destructive">
          The email cannot keep that address. Start it with https://, http:// or mailto: and leave out spaces and quote marks.
        </p>
      )}
    </div>
  )
}

/** The Add menu's rows, in the order the button's name gives them. */
const ADD_ROWS = ['An event', 'A line'] as const

/** The Add menu's row for a picture, drawn after the others only while pictures are switched on. */
const PICTURE_ROW = 'A picture'

type AddRow = (typeof ADD_ROWS)[number] | typeof PICTURE_ROW

/** The Add menu's rows: "A picture" only while pictures are switched on. */
const addRows = (): readonly AddRow[] => (FEATURES.letterPictures ? [...ADD_ROWS, PICTURE_ROW] : ADD_ROWS)

/**
 * The Add menu's list: "An event", then "A line". It takes the focus into its first row when it opens; the arrow keys,
 * Home and End move between the rows; Escape closes it and gives the focus back to its button, and a press anywhere
 * else closes it where the person pressed.
 */
function AddMenuList({ id, anchor, onEvent, onLine, onPicture, onClose, onDismiss, rows = addRows() }: {
  rows?: readonly AddRow[]
  id: string
  anchor: RefObject<HTMLButtonElement | null>
  onEvent: () => void
  onLine: () => void
  onPicture?: () => void
  onClose: () => void
  onDismiss: () => void
}) {
  const first = useRef<HTMLButtonElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const dismiss = useRef(onDismiss)
  useEffect(() => {
    dismiss.current = onDismiss
  }, [onDismiss])
  useEffect(() => {
    first.current?.focus()
    const outside = (event: Event) => {
      const target = event.target as Node | null
      if (box.current?.contains(target) || anchor.current?.contains(target)) return
      dismiss.current()
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [anchor])
  return (
    <div
      ref={box}
      id={id}
      role="menu"
      aria-label="Add"
      className="absolute right-0 top-full z-20 mt-1 min-w-48 rounded-lg border border-border bg-background p-1 shadow-lg"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          onClose()
        } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
          event.preventDefault()
          const rows = [...(box.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])]
          const at = rows.indexOf(document.activeElement as HTMLButtonElement)
          const last = rows.length - 1
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? last
            : event.key === 'ArrowDown' ? (at < 0 || at === last ? 0 : at + 1) : (at <= 0 ? last : at - 1)
          rows[next]?.focus()
        } else if (event.key === 'Tab') {
          onClose()
        }
      }}
    >
      {rows.map((row, index) => (
        <button
          key={row}
          ref={index === 0 ? first : undefined}
          type="button"
          role="menuitem"
          tabIndex={-1}
          onClick={row === 'An event' ? onEvent : row === PICTURE_ROW ? onPicture : onLine}
          className="flex min-h-11 w-full items-center rounded-md px-3 text-left text-[14.5px] font-semibold text-ink outline-none hover:bg-muted focus-visible:bg-muted focus-visible:ring-3 focus-visible:ring-focus"
        >
          {row}
        </button>
      ))}
    </div>
  )
}

export interface LetterEditorProps {
  /** The letter's words when the editor opens. */
  initialHtml: string
  /** The letter's month, as its band writes it. */
  month: string
  onMonthChange: (month: string) => void
  /** The letter's words each time they change, as the editor writes them. */
  onChange: (html: string) => void
  /** Whether the letter fills the window. */
  bigger: boolean
  onBiggerChange: (bigger: boolean) => void
  /** Puts the caret in the letter as it opens, after it has taken the place of the person's words. */
  autoFocus?: boolean
  /**
   * The letter's words as the editor first holds them, once it has read them: what the side preview draws until the
   * person changes something, so the email shown is always one the editor itself wrote. Not a change: nothing is saved.
   */
  onReady?: (html: string) => void
  /**
   * A club tournament announcement's band (change E): its label, the event's name and its dates and city, from the
   * letter's stored facts, in place of "LCA Newsletter" and the month. Left out, the newsletter's band.
   */
  eventBand?: { label: string; name: string; when: string }
  /** The letter cannot be typed in for now, as while "Take the new details" is at work. */
  readOnly?: boolean
  /** A letter to chosen people: the band holds the association's name over this heading, and there is no "In this issue". */
  plain?: { heading: string }
}

/** The plain band's label, the association's name, as the email's top names it. */
const PLAIN_LABEL = 'Louisiana Chess Association'

export function LetterEditor({ initialHtml, month, onMonthChange, onChange, bigger, onBiggerChange, autoFocus = false, onReady, eventBand, readOnly = false, plain }: LetterEditorProps) {
  const [html, setHtml] = useState(initialHtml)
  const [activeTool, setActiveTool] = useState(0)
  /** Whether Bold, Italic, Heading, List, Link and Undo are shown: closed at first, as this device last left them. */
  const [formatOpen, setFormatOpen] = useState(formattingWasOpen)
  const [linkOpen, setLinkOpen] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [eventOpen, setEventOpen] = useState(false)
  // The event form's words, kept here so the form closed by Link opens again as it was left.
  const [eventValues, setEventValues] = useState(EMPTY_EVENT)
  const [eventOpened, setEventOpened] = useState(0)
  // "A picture" and a picture's "Change": the form open, how many times it was opened, and the picture changed, if any.
  const [pictureOpen, setPictureOpen] = useState(false)
  const [pictureOpened, setPictureOpened] = useState(0)
  const [pictureChange, setPictureChange] = useState<PictureChange | null>(null)
  /** Opens the picture's form, to add one or, from a picture's Change, to change it; the other forms close. Setters alone. */
  function openPicture(change: PictureChange | null) {
    setAddOpen(false)
    setLinkOpen(false)
    setEventOpen(false)
    setPictureChange(change)
    setPictureOpen(true)
    setPictureOpened((n) => n + 1)
  }
  const [said, setSaid] = useState('')
  const [height, setHeight] = useState(() => firstSheetHeight(formatOpen))
  // Once, as the letter is first drawn on the page: the first height from where the box really stands (BELOW_THE_SHEET).
  // A box not laid out, as in a test's page, keeps the height above.
  useLayoutEffect(() => {
    // From 768 pixels up, where the bar at the foot and the letter share the window; a phone's page is as it was.
    if (!FEATURES.mailLater || bigger || !window.matchMedia?.('(min-width: 768px)').matches) return
    const box = sheetBox.current?.getBoundingClientRect()
    if (!box || box.height === 0) return
    setHeight(firstHeightFrom(box.top + window.scrollY, window.innerHeight))
    // Only as the letter is first drawn; a later change of the head leaves the height the person has.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [editingMonth, setEditingMonth] = useState(false)
  const [monthDraft, setMonthDraft] = useState(month)
  const linkTool = useRef<HTMLButtonElement | null>(null)
  const addTool = useRef<HTMLButtonElement | null>(null)
  const sizeButton = useRef<HTMLButtonElement | null>(null)
  const monthChip = useRef<HTMLButtonElement>(null)
  const monthInput = useRef<HTMLInputElement>(null)
  const toolbar = useRef<HTMLDivElement>(null)
  const sheetBox = useRef<HTMLDivElement>(null)
  /** When a pointer last went down on the letter: a focus that follows it is the pointer's, its caret where it pressed. */
  const pointerAt = useRef(0)
  const wasBigger = useRef(bigger)
  const chipAgain = useRef(false)
  const monthOpen = useRef(false)
  const changed = useRef(onChange)
  const ready = useRef(onReady)
  const linkId = useId()
  const addId = useId()
  const eventId = useId()
  const pictureId = useId()
  const sheetId = useId()
  const formatId = useId()

  useEffect(() => {
    changed.current = onChange
    ready.current = onReady
  }, [onChange, onReady])

  // The month's box, closed by Enter or Escape, gives the focus back to its chip once the chip is drawn again.
  useEffect(() => {
    if (!editingMonth && chipAgain.current) monthChip.current?.focus()
    chipAgain.current = false
  }, [editingMonth])

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        strike: false,
        underline: false,
        code: false,
        codeBlock: false,
        blockquote: false,
        link: false,
      }),
      KeptLink.configure({
        // A link is made with the Link tool alone, never as an address is typed, so the words typed after a link
        // stay plain words rather than joining it.
        autolink: false,
        openOnClick: false,
        HTMLAttributes: { target: null, rel: null, class: null },
        isAllowedUri: (url) => keepableAddress(url) !== null,
      }),
      Placeholder.configure({ placeholder: NEXT_PART, showOnlyCurrent: false, includeChildren: false }),
      Focus.configure({ className: 'has-focus', mode: 'shallowest' }),
      // The words chosen stay marked while the focus is in the link's field, so the person sees which words the link
      // will go on.
      KeptSelection.configure({ className: 'kept-selection' }),
      // A picture's own block, only while pictures are switched on; its Change opens the picture's form.
      ...(FEATURES.letterPictures ? [LetterPicture.configure({ onChange: (change: PictureChange) => openPicture(change) })] : []),
    ],
    content: initialHtml,
    autofocus: autoFocus ? 'start' : false,
    editorProps: {
      attributes: {
        class: LETTER_CLASSES,
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': 'The letter',
        // The new look's one focus ring would go round the whole letter, most of it out of view in its box, so the
        // letter's sign of the focus is the board's own: the part being typed in, outlined, with its "Editing" chip.
        // The look's ring rule sits outside the style layers, so only a style on the element itself turns it off here.
        style: [...Object.entries(PROMPT_WORDS).map(([name, words]) => `${name}: ${words}`), 'outline: none'].join('; '),
      },
      handleDOMEvents: {
        pointerdown: () => {
          pointerAt.current = Date.now()
          return false
        },
        // A paste is an Undo step of its own: the step being typed is closed before the paste goes in, and closed again
        // once it is in, by whichever handler took it, so letters typed just before or just after it are never undone
        // with it, and one Undo takes away the paste alone.
        paste: (view) => {
          if (!view.editable) return false
          view.dispatch(closeHistory(view.state.tr))
          queueMicrotask(() => {
            if (!view.isDestroyed) view.dispatch(closeHistory(view.state.tr))
          })
          return false
        },
      },
      // The editor's own scroll to the caret first, inside the letter's box; once it is done, the room kept for the bar.
      handleScrollToSelection: (view) => {
        queueMicrotask(() => keepCaretClearOfTheBar(view, sheetBox.current))
        return false
      },
    },
    onFocus: ({ editor: now }) => {
      // The keyboard's focus, not a press, which leaves the caret where the person pressed.
      if (Date.now() - pointerAt.current < 600) return
      requestAnimationFrame(() => {
        if (sheetBox.current && now.isFocused) showCaret(now, sheetBox.current)
      })
    },
    onCreate: ({ editor: now }) => {
      ready.current?.(now.getHTML())
    },
    onUpdate: ({ editor: now }) => {
      const next = now.getHTML()
      setHtml(next)
      changed.current(next)
    },
  })

  const tools = useEditorState({
    editor,
    selector: ({ editor: now }) =>
      now
        ? {
            bold: now.isActive('bold'),
            italic: now.isActive('italic'),
            heading: now.isActive('heading'),
            list: now.isActive('bulletList') || now.isActive('orderedList'),
            canUndo: now.can().undo(),
          }
        : null,
  })

  const parts = useMemo(() => letterParts(html), [html])

  // Bigger box takes the focus to the letter; its second press, or Escape, gives it back to the button, which is brought
  // into view instead where it already holds the focus, as after a press of it or Enter on it, since a second focus does
  // nothing and would leave it out of the window or under the bar.
  useEffect(() => {
    if (bigger && !wasBigger.current) editor?.commands.focus()
    if (!bigger && wasBigger.current) {
      const button = sizeButton.current
      if (button && button === document.activeElement) button.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
      else button?.focus()
    }
    wasBigger.current = bigger
  }, [bigger, editor])

  // While "Take the new details" is at work the letter takes no typing (change E); it is let go once the letter read
  // again is on the page, which draws a fresh editor.
  useEffect(() => {
    if (!editor || editor.isDestroyed || editor.isEditable === !readOnly) return
    // No update is sent for it, so nothing is saved: the words have not changed.
    editor.setEditable(!readOnly, false)
    if (readOnly) editor.view.dom.setAttribute('aria-readonly', 'true')
    else editor.view.dom.removeAttribute('aria-readonly')
  }, [editor, readOnly])

  if (!editor || !tools) return null

  function onToolbarKey(event: KeyboardEvent<HTMLDivElement>) {
    const buttons = [...(toolbar.current?.querySelectorAll<HTMLButtonElement>('[data-tool]') ?? [])]
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
    if (at < 0) return
    const last = buttons.length - 1
    const next = event.key === 'ArrowRight' ? (at === last ? 0 : at + 1) : event.key === 'ArrowLeft' ? (at === 0 ? last : at - 1) : event.key === 'Home' ? 0 : event.key === 'End' ? last : -1
    if (next < 0) return
    event.preventDefault()
    // The tool's own focus makes it the row's stop, by its index, whichever tools are shown.
    buttons[next].focus()
  }

  /** Formatting, pressed: shows or hides the six tools, remembered on this device; the link's field goes with them. */
  function toggleFormatting() {
    const next = !formatOpen
    setFormatOpen(next)
    rememberFormatting(next)
    if (!next) setLinkOpen(false)
  }

  function closeLink(to: 'tool' | 'letter') {
    setLinkOpen(false)
    if (to === 'tool') linkTool.current?.focus()
  }

  function closeAdd() {
    setAddOpen(false)
    addTool.current?.focus()
  }

  function closeEvent(to: 'add' | 'letter') {
    setEventOpen(false)
    setEventValues(EMPTY_EVENT)
    if (to === 'add') addTool.current?.focus()
  }


  function closePicture(to: 'add' | 'letter') {
    setPictureOpen(false)
    setPictureChange(null)
    if (to === 'add') addTool.current?.focus()
    else editor?.commands.focus()
  }

  function startMonth() {
    monthOpen.current = true
    setMonthDraft(month)
    setEditingMonth(true)
  }

  /**
   * Closes the month's box once: by Enter, which keeps the new month; by Escape, which keeps the old one; or by the focus
   * leaving it, which keeps the new one. A browser that reports the focus leaving as the box is taken away, after Enter
   * or Escape, finds it closed already, so Escape's old month stands.
   */
  function endMonth(keepIt: boolean, refocus: boolean) {
    if (!monthOpen.current) return
    monthOpen.current = false
    chipAgain.current = refocus
    setEditingMonth(false)
    if (keepIt && monthDraft !== month) onMonthChange(monthDraft)
  }

  const icon = 'size-[18px] flex-none'
  /** The row's one stop for the Tab key: the tool last reached, or Formatting where that tool is now hidden. */
  const rowStop = !formatOpen && activeTool >= 3 ? 0 : activeTool
  return (
    <div className={cn('flex min-h-0 flex-col', bigger && 'mx-auto w-full max-w-[1200px] flex-1')}>
      <div className="relative">
        <div
          ref={toolbar}
          role="toolbar"
          aria-label="Writing tools"
          aria-controls={sheetId}
          onKeyDown={onToolbarKey}
          className="flex flex-wrap items-center gap-1.5 rounded-t-xl border border-border bg-background p-1.5 shadow-sm max-lg:gap-2 max-lg:p-[7px] max-md:gap-y-1.5 max-md:p-1"
        >
          <Tool
            index={0}
            active={rowStop}
            onActive={setActiveTool}
            popup={{ expanded: formatOpen, controls: formatId }}
            onPress={toggleFormatting}
            boxed
            icon={<Type className={icon} aria-hidden="true" />}
          >
            Formatting
            <ChevronDown className={cn('size-4 flex-none transition-transform motion-reduce:transition-none', formatOpen && 'rotate-180')} aria-hidden="true" />
          </Tool>
          <div className="relative ml-auto flex flex-wrap items-center gap-1.5 max-lg:gap-2 max-md:ml-0">
            <Tool
              index={1}
              active={rowStop}
              onActive={setActiveTool}
              buttonRef={(element) => {
                addTool.current = element
              }}
              popup={{ expanded: addOpen, controls: addId, kind: 'menu' }}
              onPress={() => {
                setLinkOpen(false)
                setAddOpen((open) => !open)
              }}
              boxed
              icon={<Plus className={icon} aria-hidden="true" />}
            >
              {eventBand ? 'Add a line' : FEATURES.letterPictures ? 'Add an event, line or picture' : 'Add an event or line'}
              <ChevronDown className="size-4 flex-none" aria-hidden="true" />
            </Tool>
            {addOpen && (
              <AddMenuList
                id={addId}
                anchor={addTool}
                onClose={closeAdd}
                onDismiss={() => setAddOpen(false)}
                // An announcement's event is the letter's own: the menu adds a line alone (change E).
                rows={eventBand ? ['A line'] : addRows()}
                onEvent={() => {
                  setAddOpen(false)
                  setPictureOpen(false)
                  setEventOpen(true)
                  setEventOpened((n) => n + 1)
                }}
                onPicture={() => openPicture(null)}
                onLine={() => {
                  setAddOpen(false)
                  // Where the event's line goes (blockPlace.ts), never over chosen words, with an empty paragraph after
                  // it for the caret, so the person types on under the line.
                  editor.chain().focus().insertContentAt(blockPlace(editor.state.selection), [{ type: 'horizontalRule' }, { type: 'paragraph' }]).run()
                }}
              />
            )}
            <Tool
              index={2}
              active={rowStop}
              onActive={setActiveTool}
              buttonRef={(element) => {
                sizeButton.current = element
              }}
              pressed={bigger}
              onPress={() => onBiggerChange(!bigger)}
              boxed
              icon={bigger ? <Shrink className={icon} aria-hidden="true" /> : <Expand className={icon} aria-hidden="true" />}
            >
              Bigger box
            </Tool>
          </div>
          {formatOpen && (
            <div id={formatId} role="group" aria-label="Formatting" className="flex basis-full flex-wrap items-center gap-1.5 max-lg:gap-2 max-md:grid max-md:grid-cols-6 max-md:gap-x-0.5">
              <Tool index={3} active={rowStop} onActive={setActiveTool} pressed={tools.bold} onPress={() => editor.chain().toggleBold().run()} icon={<Bold className={icon} aria-hidden="true" />}>
                Bold
              </Tool>
              <Tool index={4} active={rowStop} onActive={setActiveTool} pressed={tools.italic} onPress={() => editor.chain().toggleItalic().run()} icon={<Italic className={icon} aria-hidden="true" />}>
                Italic
              </Tool>
              <Tool index={5} active={rowStop} onActive={setActiveTool} pressed={tools.heading} onPress={() => setSaid(nextHeading(editor))} icon={<Heading className={icon} aria-hidden="true" />}>
                Heading
              </Tool>
              <Tool index={6} active={rowStop} onActive={setActiveTool} pressed={tools.list} onPress={() => editor.chain().toggleBulletList().run()} icon={<List className={icon} aria-hidden="true" />}>
                List
              </Tool>
              <Tool
                index={7}
                active={rowStop}
                onActive={setActiveTool}
                buttonRef={(element) => {
                  linkTool.current = element
                }}
                popup={{ expanded: linkOpen, controls: linkId }}
                onPress={() => {
                  setAddOpen(false)
                  setEventOpen(false)
                  setPictureOpen(false)
                  setLinkOpen((open) => !open)
                }}
                icon={<Link2 className={icon} aria-hidden="true" />}
              >
                Link
              </Tool>
              <Tool index={8} active={rowStop} onActive={setActiveTool} disabled={!tools.canUndo} onPress={() => editor.chain().undo().run()} icon={<Undo2 className={icon} aria-hidden="true" />}>
                Undo
              </Tool>
            </div>
          )}
          <span className="sr-only" role="status">{said}</span>
        </div>
        {linkOpen && <LinkField editor={editor} id={linkId} onClose={closeLink} />}
        {eventOpen && (
          <AddEventForm editor={editor} id={eventId} values={eventValues} onValues={setEventValues} opened={eventOpened} onClose={closeEvent} />
        )}
        {pictureOpen && <AddPictureForm key={pictureOpened} editor={editor} id={pictureId} change={pictureChange} onClose={closePicture} />}
      </div>

      <div
        ref={sheetBox}
        id={sheetId}
        data-slot="letter-sheet"
        className={cn('relative overflow-y-auto rounded-b-xl border-x border-b border-border bg-surface shadow-md', bigger && 'flex-1')}
        style={bigger ? { minHeight: height } : { height }}
      >
        <div className="flex min-h-[100px] items-center gap-[18px] border-b-[3px] border-lca-gold bg-brand-navy px-5 py-4 font-sans text-white sm:px-[60px] max-lg:min-h-[74px] max-lg:py-3 md:max-lg:px-10 max-md:min-h-[76px] max-md:gap-[11px] max-sm:px-4">
          <LcaMark title="" className="size-[52px] max-md:size-8" />
          {eventBand ? (
            // An announcement's band: the event from the letter's stored facts, neither shown as nor edited as a month.
            <div className="min-w-0" data-slot="event-band">
              <p className="text-[17px] font-bold uppercase leading-none tracking-[0.08em] [overflow-wrap:anywhere] max-md:text-[15px]" style={{ color: BAND_GOLD }}>{eventBand.label}</p>
              <p className="mt-[9px] text-[36px] font-bold leading-tight tracking-[-0.015em] text-white [overflow-wrap:anywhere] max-lg:text-[32px] max-md:text-[23px]">{eventBand.name || NO_BREAK_SPACE}</p>
              {eventBand.when !== '' && <p className="mt-1.5 text-[19px] font-bold leading-tight text-white [overflow-wrap:anywhere] max-md:text-[16px]">{eventBand.when}</p>}
            </div>
          ) : plain ? (
            // A letter to chosen people's band: the association's name over the subject, the email's own heading.
            <div className="min-w-0" data-slot="plain-band">
              <p className="text-[17px] font-bold uppercase leading-none tracking-[0.08em] [overflow-wrap:anywhere] max-md:text-[15px]" style={{ color: BAND_GOLD }}>{PLAIN_LABEL}</p>
              <p className="mt-[9px] text-[30px] font-bold leading-tight tracking-[-0.015em] text-white [overflow-wrap:anywhere] max-lg:text-[28px] max-md:text-[21px]">{plain.heading || NO_BREAK_SPACE}</p>
            </div>
          ) : (
            <div className="min-w-0">
              <p className="text-[17px] font-bold uppercase leading-none tracking-[0.08em] max-md:text-[15px]" style={{ color: BAND_GOLD }}>LCA Newsletter</p>
              <div className="mt-[9px] flex flex-wrap items-center gap-x-3.5 gap-y-1">
                {editingMonth ? (
                  <input
                    ref={monthInput}
                    type="text"
                    aria-label="The month"
                    autoFocus
                    maxLength={MONTH_LABEL_MAX}
                    value={monthDraft}
                    onChange={(event) => setMonthDraft(keepVisible(event.target))}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        endMonth(true, true)
                      } else if (event.key === 'Escape') {
                        event.preventDefault()
                        event.stopPropagation()
                        endMonth(false, true)
                      }
                    }}
                    onBlur={() => endMonth(true, false)}
                    className="w-[min(100%,15ch)] rounded-md bg-transparent px-1.5 text-[36px] font-bold leading-tight tracking-[-0.015em] text-white outline-2 outline-white max-lg:min-h-11 max-lg:text-[32px] max-md:text-[23px]"
                  />
                ) : (
                  <span className="text-[36px] font-bold leading-none tracking-[-0.015em] text-white max-lg:text-[32px] max-md:text-[23px]" onClick={startMonth}>
                    {month || NO_BREAK_SPACE}
                  </span>
                )}
                {!editingMonth && (
                  <button
                    ref={monthChip}
                    type="button"
                    onClick={startMonth}
                    aria-label={month ? `Click to edit the month, ${month}` : 'Click to edit the month'}
                    className="inline-flex min-h-11 items-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-focus"
                  >
                    <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-white/60 px-2.5 text-[12.5px] font-semibold">
                      <Pencil className="size-3.5" aria-hidden="true" />
                      Click to edit
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
        {!plain && <InThisIssue parts={parts} onGo={(index) => goToPart(editor, index)} />}
        <EditorContent editor={editor} />
      </div>

    </div>
  )
}
