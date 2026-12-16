// src/areas/scanner/components/ShareExport.tsx
//
// Share & export, the finish card's third column (WS15 part 5, Scan-L).
// Who can see the game, in two choices in words and never a Public one:
// "Only me" (the default) and "Anyone with the link". The preview card (the
// final position, the players and the result); the share link, live only
// with Anyone with the link, with Copy link; Open in lichess; Download PGN;
// Copy PGN; Email; the phone's share sheet with the PGN file where the
// device has one; and Copy & open chess.com.
//
// All of it stays closed while any move is marked Check this ("Resolve 1
// flagged move first"); the draft is in My games either way. A junior's
// game gets no share link until a guardian allows sharing for that child.
// The component changes nothing on the server itself: onSetShared hands the
// choice to the page, which sends it.
import { useId, useState, type ReactNode } from 'react'
import { Check, Copy, Download, ExternalLink, Lock, Mail, Share2 } from 'lucide-react'

import { cn } from '@/lib/utils'
import { buildGamePgn, downloadText, emailLink, lichessUrl, pgnFileName, type PgnDetails } from '../gamePgn'
import { resolveFirstWords, resultWords } from '../gameWords'
import { BoardAtMove } from './BoardAtMove'
import { FOCUS_RING, TARGET } from './reviewClasses'

export interface ShareExportProps {
  /** The game record: the saved PGN, or the one built from the checked moves. Null builds it from sans and details. */
  pgn?: string | null
  /** The checked moves. */
  sans: readonly string[]
  details: PgnDetails
  /** The final position, for the preview card. */
  finalFen: string | null
  /** Moves still marked Check this: above 0, everything here is closed. */
  flagsOpen: number
  /** Anyone with the link is on. */
  shared: boolean
  /** The link's slug while shared. */
  shareSlug: string | null
  /** Why the game cannot be shared yet (a junior's game without a guardian's OK), or null. */
  sharingBlocked?: string | null
  /** A change of who can see it is being saved. */
  saving?: boolean
  /** Called with the choice; the page sends it. */
  onSetShared: (shared: boolean) => void
  /** The site's address the share link starts with. Defaults to this page's. */
  origin?: string
  /** Whether the phone's share sheet is there. Defaults to asking the browser. */
  canWebShare?: boolean
  className?: string
}

/** A row of the export list: a control in the shared look, at least 44 pixels each way. */
const ACTION = cn(TARGET, FOCUS_RING, 'inline-flex items-center gap-2 rounded-md border border-hairline bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-2 disabled:opacity-50 aria-disabled:opacity-50')

export function ShareExport({
  pgn,
  sans,
  details,
  finalFen,
  flagsOpen,
  shared,
  shareSlug,
  sharingBlocked,
  saving = false,
  onSetShared,
  origin,
  canWebShare,
  className,
}: ShareExportProps) {
  const ids = useId()
  const closed = flagsOpen > 0
  const [said, setSaid] = useState<string | null>(null)
  const record = pgn ?? (sans.length > 0 ? buildGamePgn(sans, details) : null)
  const fileName = pgnFileName(details)
  const white = details.whiteName || 'White'
  const black = details.blackName || 'Black'
  const base = origin ?? (typeof window !== 'undefined' ? window.location.origin : '')
  const link = shared && shareSlug ? `${base}/g/${shareSlug}` : null
  const webShare = canWebShare ?? (typeof navigator !== 'undefined' && typeof navigator.share === 'function')
  const exportsOff = closed || record === null

  async function copy(text: string, words: string) {
    try {
      await navigator.clipboard.writeText(text)
      setSaid(words)
    } catch {
      setSaid("Couldn't copy here. Download the PGN instead.")
    }
  }

  async function shareSheet() {
    if (!record) return
    const file = new File([record], fileName, { type: 'application/x-chess-pgn' })
    const title = `${white} vs ${black}`
    const text = `${title}: play it through on lichess ${lichessUrl(sans)}`
    try {
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ title, text, files: [file] })
      else await navigator.share({ title, text })
    } catch {
      // The member closed the share sheet; nothing to do.
    }
  }

  return (
    <section aria-labelledby={`${ids}-title`} data-slot="share-export" data-closed={closed ? 'true' : 'false'} className={cn('flex flex-col gap-4', className)}>
      <h3 id={`${ids}-title`} className="text-base font-semibold text-ink">
        Share &amp; export
      </h3>

      {closed && (
        <p data-slot="share-closed" className="flex items-center gap-2 rounded-md border border-hairline bg-surface-2 p-3 text-sm font-semibold text-ink">
          <Lock className="size-4 flex-none" aria-hidden="true" />
          {resolveFirstWords(flagsOpen)}
        </p>
      )}

      <div data-slot="share-preview" className="flex items-center gap-3 rounded-md border border-hairline bg-surface p-3">
        <BoardAtMove fen={finalFen ?? null} label={`Final position, ${white} vs ${black}, ${resultWords(details.result)}`} className="w-24 flex-none" />
        <div className="min-w-0 text-sm">
          <p className="font-semibold text-ink">
            {white} <span className="font-normal text-ink-muted">vs</span> {black}
          </p>
          <p className="text-ink-muted">{resultWords(details.result)}</p>
        </div>
      </div>

      <fieldset disabled={closed || saving} className="flex flex-col gap-2" aria-describedby={sharingBlocked ? `${ids}-blocked` : undefined}>
        <legend className="mb-1 text-sm font-semibold text-ink">Who can see it</legend>
        <Choice
          name={`${ids}-who`}
          checked={!shared}
          onChange={() => onSetShared(false)}
          title="Only me"
          words="Just you, on any device you log in on"
        />
        <Choice
          name={`${ids}-who`}
          checked={shared}
          disabled={Boolean(sharingBlocked) && !shared}
          onChange={() => onSetShared(true)}
          title="Anyone with the link"
          words="Not listed anywhere; whoever has the link can open it"
        />
        {sharingBlocked && (
          <p id={`${ids}-blocked`} className="text-sm text-ink">
            {sharingBlocked}
          </p>
        )}
      </fieldset>

      {link && !closed && (
        <div data-slot="share-link" className="flex flex-col gap-2">
          <label htmlFor={`${ids}-link`} className="text-sm font-semibold text-ink">
            The game's link
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id={`${ids}-link`}
              readOnly
              value={link}
              onFocus={(e) => e.currentTarget.select()}
              className={cn(FOCUS_RING, 'min-h-11 min-w-0 flex-1 rounded-md border border-field bg-background px-3 text-sm text-ink')}
            />
            <button type="button" className={ACTION} onClick={() => void copy(link, 'Link copied')}>
              <Copy className="size-4" aria-hidden="true" /> Copy link
            </button>
          </div>
          <p className="text-sm text-ink-muted">Set it back to Only me at any time and the link stops working.</p>
        </div>
      )}

      <div role="group" aria-label="Export" className="flex flex-wrap gap-2">
        <ActionLink off={exportsOff} href={lichessUrl(sans)} external>
          <ExternalLink className="size-4" aria-hidden="true" /> Open in lichess
        </ActionLink>
        <button type="button" className={ACTION} disabled={exportsOff} onClick={() => record && downloadText(fileName, record)}>
          <Download className="size-4" aria-hidden="true" /> Download PGN
        </button>
        <button type="button" className={ACTION} disabled={exportsOff} onClick={() => record && void copy(record, 'PGN copied')}>
          <Copy className="size-4" aria-hidden="true" /> Copy PGN
        </button>
        <ActionLink off={exportsOff} href={record ? emailLink(record, sans, details) : '#'}>
          <Mail className="size-4" aria-hidden="true" /> Email
        </ActionLink>
        {webShare && (
          <button type="button" className={ACTION} disabled={exportsOff} onClick={() => void shareSheet()}>
            <Share2 className="size-4" aria-hidden="true" /> Share
          </button>
        )}
        <ActionLink
          off={exportsOff}
          href="https://www.chess.com/analysis"
          external
          onClick={() => record && void copy(record, "The game is copied. On chess.com's analysis board, paste it into the PGN box to load it.")}
        >
          <ExternalLink className="size-4" aria-hidden="true" /> Copy &amp; open chess.com
        </ActionLink>
      </div>

      <p role="status" data-slot="share-said" className="text-sm text-ink empty:hidden">
        {said && (
          <>
            <Check className="mr-1 inline size-4" aria-hidden="true" />
            {said}
          </>
        )}
      </p>
    </section>
  )
}

function Choice({
  name,
  checked,
  disabled,
  onChange,
  title,
  words,
}: {
  name: string
  checked: boolean
  disabled?: boolean
  onChange: () => void
  title: string
  words: string
}) {
  return (
    <label
      className={cn(
        'flex min-h-11 cursor-pointer items-start gap-3 rounded-md border p-3 text-sm has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60',
        checked ? 'border-ink bg-surface-2' : 'border-hairline bg-surface',
      )}
    >
      <input type="radio" name={name} checked={checked} disabled={disabled} onChange={onChange} className={cn(FOCUS_RING, 'mt-0.5 size-5 flex-none accent-current')} />
      <span>
        <span className="block font-semibold text-ink">{title}</span>
        <span className="block text-ink-muted">{words}</span>
      </span>
    </label>
  )
}

/** A link styled as an action; while closed it is words with no address, so nothing opens. */
function ActionLink({ off, href, external, onClick, children }: { off: boolean; href: string; external?: boolean; onClick?: () => void; children: ReactNode }) {
  if (off) {
    return (
      <span role="link" aria-disabled="true" className={ACTION}>
        {children}
      </span>
    )
  }
  return (
    <a href={href} className={ACTION} onClick={onClick} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
      {children}
    </a>
  )
}
