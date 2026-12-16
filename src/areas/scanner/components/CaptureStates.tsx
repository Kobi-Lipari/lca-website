// src/areas/scanner/components/CaptureStates.tsx
//
// The capture's states, each in words (WS15 part 1, drawn as Scan-D draws
// them): Loading; Empty ("Add a photo of your scoresheet"); Page limit;
// Blurry or dark; Camera refused or absent (in CaptureStep, beside the
// buttons it changes); Not a photo; Daily limit reached; Offline; and the
// two that come before any of them, signed out and signed in without an
// active membership, which show no camera and no upload. Also the How it
// works rail and the photo line, in the words WS15 sets with scanner2 on.

import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CloudOff, ImageOff, Loader2, LogIn, ShieldCheck, TriangleAlert, UserRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { CAPTURE_WORDS as W, HOW_IT_WORKS, PHOTO_LINE } from '../captureWords'
import type { PhotoVerdict } from '../capture'
import { TARGET } from './reviewClasses'

/** A card of the page, as today's scanner draws one. */
export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('rounded-xl border bg-card p-5 shadow-sm sm:p-6', className)}>{children}</div>
}

/** A line that wants a look, with its own words: never a colour alone. */
export function Notice({ tone, title, children, className }: { tone: 'warn' | 'error'; title: string; children?: ReactNode; className?: string }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : undefined}
      className={cn(
        'flex gap-3 rounded-lg border p-4',
        tone === 'warn' ? 'border-warn-200 bg-warn-50 text-warn-950' : 'border-bad-200 bg-bad-50 text-bad-900',
        className,
      )}
    >
      <TriangleAlert className="mt-0.5 size-4 flex-shrink-0" aria-hidden="true" />
      <div>
        <p className="text-sm font-semibold">{title}</p>
        {children && <div className="mt-1 text-sm leading-relaxed">{children}</div>}
      </div>
    </div>
  )
}

export function CaptureLoading() {
  return (
    <div role="status" className="flex items-center gap-2 py-16 text-ink-muted">
      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      <span className="text-sm">{W.loading}</span>
    </div>
  )
}

/** The rules a visitor reads before logging in, and on the page beside the capture. */
export function ScanRules({ className }: { className?: string }) {
  return (
    <ul className={cn('space-y-1.5 text-sm text-ink', className)} data-slot="scan-rules">
      <li>{W.membersOnly}</li>
      <li>{W.dailyRule}</li>
      <li>{PHOTO_LINE}</li>
    </ul>
  )
}

/** Signed out: today's explainer, the rules in words, and no camera until the person is signed in. */
export function SignedOutExplainer() {
  return (
    <Panel>
      <div className="flex size-11 items-center justify-center rounded-lg bg-lca-gold/10">
        <LogIn className="size-5 text-ink" aria-hidden="true" />
      </div>
      <h2 className="mt-4 text-xl font-semibold text-ink">{W.signedOutHeading}</h2>
      <p className="mt-2 max-w-prose text-sm leading-relaxed text-ink-muted">{W.signedOutBody}</p>
      <ScanRules className="mt-4" />
      <div className="mt-6 flex flex-wrap gap-3">
        <Button asChild variant="gold" className={TARGET}>
          <Link to="/login" state={{ from: '/scanner' }}>
            {W.logIn}
          </Link>
        </Button>
        <Button asChild variant="outline" className={TARGET}>
          <Link to="/register">{W.createAccount}</Link>
        </Button>
      </div>
    </Panel>
  )
}

/** Signed in without a membership active today: Join LCA, or Renew once one has ended (WS02's rule). No camera, no upload. */
export function NotAMemberCard({ renew }: { renew: boolean }) {
  return (
    <Panel>
      <div className="flex size-11 items-center justify-center rounded-lg bg-lca-gold/10">
        <UserRound className="size-5 text-ink" aria-hidden="true" />
      </div>
      <h2 className="mt-4 text-xl font-semibold text-ink">{W.notAMemberHeading}</h2>
      <p className="mt-2 max-w-prose text-sm leading-relaxed text-ink-muted">{renew ? W.notAMemberRenew : W.notAMemberJoin}</p>
      <p className="mt-2 max-w-prose text-sm leading-relaxed text-ink-muted">{W.notAMemberGames}</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button asChild variant="gold" className={TARGET}>
          <Link to="/membership">{renew ? W.renew : W.join}</Link>
        </Button>
        <Button asChild variant="outline" className={TARGET}>
          <Link to="/dashboard/games">{W.openMyGames}</Link>
        </Button>
      </div>
    </Panel>
  )
}

/** Empty: what to photograph, over the capture. */
export function EmptyCapture({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border-2 border-dashed border-hairline bg-card p-6 text-center sm:p-10">
      <h2 className="text-lg font-semibold text-ink">{W.emptyHeading}</h2>
      <p className="mx-auto mt-1 max-w-sm text-sm text-ink-muted">{W.emptyBody}</p>
      <div className="mt-6 flex justify-center">{children}</div>
      <p className="mx-auto mt-6 max-w-md text-xs leading-relaxed text-ink-muted">{PHOTO_LINE}</p>
    </div>
  )
}

/** Page limit: three pages are the most one sheet takes. */
export function PageLimitLine() {
  return (
    <p role="status" className="text-sm text-ink">
      {W.pageLimit}
    </p>
  )
}

/** Blurry or dark: the photo, the words, Retake, or Use it anyway. */
export function PhotoQualityNotice({ verdict, url, onRetake, onUseAnyway }: { verdict: Exclude<PhotoVerdict, 'ok'>; url: string; onRetake: () => void; onUseAnyway: () => void }) {
  return (
    <Panel>
      <img src={url} alt="Your scoresheet" className="mx-auto max-h-[320px] w-auto rounded-lg border object-contain" />
      <Notice tone="warn" title={verdict === 'dark' ? W.dark : W.blurry} className="mt-4">
        {W.qualityHelp}
      </Notice>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button type="button" variant="gold" className={TARGET} onClick={onRetake}>
          {W.retake}
        </Button>
        <Button type="button" variant="outline" className={TARGET} onClick={onUseAnyway}>
          {W.useAnyway}
        </Button>
      </div>
    </Panel>
  )
}

/** Not a photo: today's words, and the way back. */
export function NotAPhotoNotice({ onStartOver }: { onStartOver: () => void }) {
  return (
    <Panel>
      <div className="flex gap-3">
        <ImageOff className="mt-0.5 size-5 flex-none text-ink-muted" aria-hidden="true" />
        <p role="alert" className="text-sm text-ink">
          {W.notAPhoto}
        </p>
      </div>
      <Button type="button" variant="outline" className={cn('mt-4', TARGET)} onClick={onStartOver}>
        {W.choosePhoto}
      </Button>
    </Panel>
  )
}

/** Daily limit reached: no capture, and My games still works. */
export function DailyLimitCard() {
  return (
    <Panel>
      <Notice tone="warn" title={W.dailyLimit}>
        {W.dailyLimitResets}
      </Notice>
      <Button asChild variant="outline" className={cn('mt-4', TARGET)}>
        <Link to="/dashboard/games">{W.openMyGames}</Link>
      </Button>
    </Panel>
  )
}

/** Offline: the photo stays here until the connection is back. */
export function OfflineNotice() {
  return (
    <div role="status" className="flex gap-3 rounded-lg border border-hairline bg-surface-2 p-4">
      <CloudOff className="mt-0.5 size-5 flex-none text-ink-muted" aria-hidden="true" />
      <p className="text-sm text-ink">{W.offline}</p>
    </div>
  )
}

/** The How it works rail, in the new scanner's words, with the photo line. */
export function HowItWorksRail() {
  return (
    <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start" aria-label="How it works">
      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="bg-brand-navy px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-widest text-white">How it works</p>
        </div>
        <ol className="space-y-3 p-4">
          {HOW_IT_WORKS.map(([title, body], i) => (
            <li key={title} className="flex gap-3">
              <span className="flex size-6 flex-shrink-0 items-center justify-center rounded-full bg-lca-gold/15 text-xs font-semibold text-ink">
                {i + 1}
              </span>
              <div>
                <p className="text-sm font-medium text-ink">{title}</p>
                <p className="text-xs leading-relaxed text-ink-muted">{body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <p className="flex gap-2 px-1 text-xs leading-relaxed text-ink-muted" data-slot="photo-line">
        <ShieldCheck className="mt-0.5 size-3.5 flex-shrink-0 text-ink-muted" aria-hidden="true" />
        {PHOTO_LINE}
      </p>
    </aside>
  )
}
