// src/areas/scanner/components/NewScanner.tsx
//
// The new scanner's page body at /scanner (WS15 parts 1 and 2, scanner2 on;
// src/pages/ScannerPage.tsx chooses it). Active LCA members only (D28):
//
// - signed out, today's explainer with Log in to scan and Create an
//   account and the rules in words, and no camera until the person is
//   signed in;
// - signed in without a membership active on today's Louisiana date (the
//   test the server uses, hasActiveMembershipOn), the members-only card
//   with Join LCA, or Renew once one has ended, and no camera or upload;
// - an active member gets the capture: the phone's camera or the laptop's
//   drop zone, the photo check ("Looks blurry. Retake?"), the corner check,
//   the photo straightened from its corners in the browser, up to 3 pages,
//   then Scan this sheet, which shrinks each page to a 1568 pixel long edge
//   (downscaleImage) and sends them as one reading job
//   (POST /api/scan/jobs). The answer comes at once, and the job card takes
//   over (JobCard.tsx). The pages are read on the server and joined in
//   order (mergePages) by the browser that opens the draft, so nothing here
//   joins them.
//
// Nothing leaves the phone until Scan this sheet. Offline, the photos stay
// in the page and Scan this sheet waits for the connection. Opened with
// ?game=<tournament game id> (a crosstable cell, a round's slot), the sheet
// is filed under that game, with "Not this game?" to drop it.

import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Loader2, RotateCcw } from 'lucide-react'
import { PageHero } from '@/components/PageHero'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/auth-context'
import { usePageMeta } from '@/hooks/usePageTitle'
import { PAGES, pageTrail } from '@/lib/pageNames'
import { ApiError } from '@/lib/http'
import { downscaleImage } from '@/lib/resizeImage'
import { cn } from '@/lib/utils'
import { hasActiveMembershipOn } from '@domain/membership/requirement'
import { scanDay } from '@domain/scanner/scanDay'
import { MAX_PAGES, WORDS } from '@domain/scanner/words'
import { createScanJob, getMyGames } from '../api'
import { checkPhoto, looksLikeAPhoto, straighten, type Corners, type PhotoVerdict } from '../capture'
import { CAPTURE_WORDS as W, NOTHING_LEAVES, pagesLine, scansLeftLine } from '../captureWords'
import { useObjectUrls } from '../objectUrls'
import { useCamera, useOnline, usePhone } from '../useCaptureDevice'
import { CaptureStep } from './CaptureStep'
import {
  CaptureLoading,
  DailyLimitCard,
  EmptyCapture,
  HowItWorksRail,
  NotAMemberCard,
  NotAPhotoNotice,
  Notice,
  OfflineNotice,
  PageLimitLine,
  Panel,
  PhotoQualityNotice,
  SignedOutExplainer,
} from './CaptureStates'
import { CornerCheck } from './CornerCheck'
import { JobCard, type SentJob } from './JobCard'
import { PageStrip } from './PageStrip'
import { TARGET } from './reviewClasses'

export function NewScanner() {
  usePageMeta('scanner')
  return (
    <div>
      <PageHero title={PAGES.scanner.name} subtitle={W.subtitle} trail={pageTrail('scanner')} />
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0">
            <WhoIsScanning />
          </div>
          <HowItWorksRail />
        </div>
      </section>
    </div>
  )
}

/** Who may scan: signed out, not a member, or an active member, who gets the capture. */
function WhoIsScanning() {
  const auth = useAuth()
  if (auth.loading) return <CaptureLoading />
  if (!auth.user) return <SignedOutExplainer />
  if (auth.memberLoading) return <CaptureLoading />
  // A member that could not be read is left to the server, which answers 403 for anyone without a membership.
  if (auth.member && !hasActiveMembershipOn(auth.member, scanDay())) return <NotAMemberCard renew={renews(auth.member)} />
  return <ScannerFlow renew={auth.member ? renews(auth.member) : false} />
}

/** Renew once a membership has ended, Join LCA with none (WS02's rule). */
function renews(member: { membership_status: string; membership_expiry: string | null }): boolean {
  return member.membership_status === 'expired' || (member.membership_status === 'active' && !!member.membership_expiry)
}

type Step =
  | { kind: 'capture' }
  | { kind: 'checking'; file: File }
  | { kind: 'quality'; file: File; verdict: Exclude<PhotoVerdict, 'ok'> }
  | { kind: 'corners'; file: File; busy: boolean }
  | { kind: 'notAPhoto' }
  | { kind: 'sending' }
  | { kind: 'sent'; job: SentJob }
  | { kind: 'notAMember' }
  | { kind: 'limit' }
  | { kind: 'error'; message: string; canRetry: boolean; session?: boolean; nothingCounted?: boolean }

const NO_FILES: File[] = []

function ScannerFlow({ renew }: { renew: boolean }) {
  const [step, setStep] = useState<Step>({ kind: 'capture' })
  const [pages, setPages] = useState<File[]>([])
  const [scansLeft, setScansLeft] = useState<number | null>(null)
  const [params, setParams] = useSearchParams()
  const tiedGameId = params.get('game')
  const online = useOnline()
  const phone = usePhone()
  const camera = useCamera()
  const pageUrls = useObjectUrls(pages)
  const pending = 'file' in step ? step.file : null
  const pendingFiles = useMemo(() => (pending ? [pending] : NO_FILES), [pending])
  const [pendingUrl] = useObjectUrls(pendingFiles)

  // The day's count, for "17 of 20 scans left today" and the limit before an upload. Without it the page works as it would at the limit's other side.
  useEffect(() => {
    let open = true
    getMyGames()
      .then((games) => {
        if (open) setScansLeft(games.scansLeftToday)
      })
      .catch(() => {
        // The count is a courtesy: the upload is refused at the limit either way.
      })
    return () => {
      open = false
    }
  }, [])

  async function choose(file: File) {
    if (!looksLikeAPhoto(file)) {
      setStep({ kind: 'notAPhoto' })
      return
    }
    setStep({ kind: 'checking', file })
    const verdict = await checkPhoto(file)
    setStep(verdict === 'ok' ? { kind: 'corners', file, busy: false } : { kind: 'quality', file, verdict })
  }

  async function keepPhoto(file: File, corners: Corners) {
    setStep({ kind: 'corners', file, busy: true })
    const flat = await straighten(file, corners)
    const page = flat === file ? file : new File([flat], file.name.replace(/\.[^.]*$/, '') + '.jpg', { type: flat.type || 'image/jpeg' })
    setPages((current) => [...current, page].slice(0, MAX_PAGES))
    setStep({ kind: 'capture' })
  }

  function removePage(index: number) {
    setPages((current) => current.filter((_, i) => i !== index))
  }

  function startOver() {
    setPages([])
    setStep({ kind: 'capture' })
  }

  async function send(photos: File[]) {
    if (!online || photos.length === 0) return
    setStep({ kind: 'sending' })
    const uploads: Blob[] = []
    for (const photo of photos) {
      try {
        uploads.push(await downscaleImage(photo))
      } catch {
        setStep({ kind: 'notAPhoto' })
        return
      }
    }
    try {
      const created = await createScanJob(uploads, tiedGameId ? { gameId: tiedGameId } : {})
      setScansLeft(created.scansLeftToday)
      setStep({ kind: 'sent', job: { ...created, sentAt: Date.now() } })
    } catch (err) {
      const next = refusal(err, tiedGameId !== null)
      if (next.kind === 'limit') setScansLeft(0)
      setStep(next)
    }
  }

  function dropTiedGame() {
    const next = new URLSearchParams(params)
    next.delete('game')
    setParams(next, { replace: true })
  }

  if (step.kind === 'notAMember') return <NotAMemberCard renew={renew} />
  if (step.kind === 'limit') return <DailyLimitCard />
  if (step.kind === 'sent') {
    return (
      <JobCard
        job={step.job}
        onScanNext={startOver}
        onRetry={() => {
          void send(pages)
        }}
      />
    )
  }
  if (step.kind === 'notAPhoto') return <NotAPhotoNotice onStartOver={() => setStep({ kind: 'capture' })} />
  if (step.kind === 'checking') {
    return (
      <Panel>
        <p role="status" className="flex items-center gap-2 text-sm text-ink">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" /> {W.checkingPhoto}
        </p>
      </Panel>
    )
  }
  if (step.kind === 'quality' && pendingUrl) {
    return (
      <PhotoQualityNotice
        verdict={step.verdict}
        url={pendingUrl}
        onRetake={() => setStep({ kind: 'capture' })}
        onUseAnyway={() => setStep({ kind: 'corners', file: step.file, busy: false })}
      />
    )
  }
  if (step.kind === 'corners' && pendingUrl) {
    return (
      <CornerCheck
        url={pendingUrl}
        busy={step.busy ? W.straightening : null}
        onRetake={() => setStep({ kind: 'capture' })}
        onUse={(corners) => {
          void keepPhoto(step.file, corners)
        }}
        onNotAPhoto={() => setStep({ kind: 'notAPhoto' })}
      />
    )
  }

  const atLimit = scansLeft === 0
  const tiedLine = tiedGameId && (
    <p className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink" data-slot="tied-game">
      {W.tiedGame}
      <Button type="button" variant="link" className={cn('h-auto px-0', TARGET)} onClick={dropTiedGame}>
        {W.notThisGame}
      </Button>
    </p>
  )

  if (pages.length === 0) {
    if (atLimit) return <DailyLimitCard />
    return (
      <div className="space-y-4">
        {tiedLine}
        {!online && <OfflineNotice />}
        <EmptyCapture>
          <CaptureStep onChoose={(file) => void choose(file)} phone={phone} camera={camera} />
        </EmptyCapture>
        {scansLeft !== null && <p className="text-xs text-ink-muted">{scansLeftLine(scansLeft)}</p>}
      </div>
    )
  }

  const sending = step.kind === 'sending'
  return (
    <Panel>
      {tiedLine}
      <PageStrip urls={pageUrls} onRemove={sending ? undefined : removePage} dimmed={sending} roomy />

      {sending ? (
        <p role="status" aria-live="polite" className="mt-5 flex items-center gap-2 text-sm font-medium text-ink">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" /> {W.sending}
        </p>
      ) : (
        <>
          {pages.length < MAX_PAGES ? (
            <div className="mt-5 rounded-lg border border-dashed border-hairline p-4">
              <p className="text-sm font-medium text-ink">{W.nextPageHeading}</p>
              <p className="mt-0.5 text-xs text-ink-muted">{W.nextPageBody}</p>
              <CaptureStep onChoose={(file) => void choose(file)} phone={phone} camera={camera} nextPage className="mt-3" />
            </div>
          ) : (
            <div className="mt-5">
              <PageLimitLine />
            </div>
          )}

          {step.kind === 'error' && (
            <Notice tone="error" title={step.message} className="mt-5">
              {step.nothingCounted && <p>{W.nothingCounted}</p>}
              {step.session && (
                <Link to="/login" state={{ from: '/scanner' }} className="font-semibold underline underline-offset-2">
                  {W.logInAgain}
                </Link>
              )}
            </Notice>
          )}
          {!online && <OfflineNotice />}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Button type="button" variant="gold" className={TARGET} onClick={() => void send(pages)} disabled={!online}>
              {step.kind === 'error' && step.canRetry ? W.tryAgain : W.scanThisSheet}
            </Button>
            <Button type="button" variant="outline" className={TARGET} onClick={startOver}>
              <RotateCcw className="size-4" aria-hidden="true" /> {W.startOver}
            </Button>
          </div>
          <p className="mt-3 text-xs text-ink-muted">
            {pagesLine(pages.length)}
            {scansLeft !== null && ` · ${scansLeftLine(scansLeft)}`}
          </p>
          <p className="mt-1 text-xs text-ink-muted">{NOTHING_LEAVES}</p>
        </>
      )}
    </Panel>
  )
}

/** What a refused upload shows. The endpoint's own words are written for members, so most are shown as they come. */
function refusal(err: unknown, tied: boolean): Step {
  if (err instanceof ApiError) {
    if (err.status === 401) return { kind: 'error', message: W.sessionExpired, canRetry: false, session: true }
    if (err.status === 403 && !tied) return { kind: 'notAMember' }
    if (err.status === 429 && err.message === WORDS.dailyLimit) return { kind: 'limit' }
    // Busy, down, or a reply that could not be read: nothing was counted, and Try again keeps the photos.
    if (err.status === 502 || err.status === 503 || err.status === 424) return { kind: 'error', message: err.message, canRetry: true, nothingCounted: true }
    return { kind: 'error', message: err.message, canRetry: false }
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { kind: 'error', message: W.offline, canRetry: true }
  return { kind: 'error', message: W.cannotReach, canRetry: true }
}
