// src/areas/workspace/useEventConsole.ts
//
// Loads an event for the console and does what its buttons do: check a player
// in, enter a result, swap colors, pair the next round, build the rating
// report, finish the event. Every save goes to the server as it is made, then
// the event is read again, so the screen always shows what the server holds;
// a failed save puts the screen back and says why.
import { useCallback, useEffect, useRef, useState } from 'react'

import {
  adminCreatePairings, adminGeneratePairings, adminGetRatingReport, adminGetTournamentManage, adminUpdateGameResult,
  adminUpdateTournament, ApiError, updateRegistration,
  type ApiManageRosterPlayer, type ApiRatingReport, type ApiTournamentDetail, type ApiTournamentGame,
} from '@/lib/api'
import { FEATURES } from '@/lib/features'
import { buildReportCsv } from './reportCsv'
import { lastPairedRound, activePlayers, finishQuestion } from './consoleState'
import { backoffMs, consoleOutbox, overlayOutbox, waitingGameIds, waitingNotes, type OutboxEntry } from './consoleOutbox'
import { loadOfflineCopy, saveOfflineCopy, saveOfflineReport } from './offlineCopy'
import { warmPrintCopies } from './printCopy'
import { loadReadiness, prepareForOffline, type Readiness } from './prepareOffline'
import { registerConsoleWorker, updateConsoleWorker } from './offlineApp'
import { buildEventFile, buildStandingsCsv, closedRound, downloadText, eventFileName, keepEventFile, loadKeptEventFile } from './eventFile'

interface Loaded {
  tournament: ApiTournamentDetail
  roster: ApiManageRosterPlayer[]
  games: ApiTournamentGame[]
  directors: Array<{ member_id: string; full_name: string }>
}

/**
 * `userId` is the signed-in user: the outbox and the offline copy belong to them, and without one the console
 * saves as it always did. `outbox` overrides the consoleOutbox switch; only the accessibility test build's fixture
 * page sets it.
 */
export function useEventConsole(id: string | undefined, options: { outbox?: boolean; userId?: string; userName?: string; workerRoutes?: readonly string[] } = {}) {
  const [data, setData] = useState<Loaded | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(Boolean(id))
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState<string | null>(null)
  const [savedGameId, setSavedGameId] = useState<string | null>(null)
  const [waiting, setWaiting] = useState(0)
  const [syncedAt, setSyncedAt] = useState<string | null>(null)
  const [report, setReport] = useState<ApiRatingReport | null>(null)
  const [reportLoading, setReportLoading] = useState(false)

  const userId = options.userId
  const outbox = (options.outbox ?? FEATURES.consoleOutbox) && userId ? consoleOutbox(userId) : null
  const [held, setHeld] = useState<OutboxEntry[]>([])
  const [phase, setPhase] = useState<'idle' | 'sending' | 'waiting'>('idle')
  const [retrySeconds, setRetrySeconds] = useState(0)
  const [signIn, setSignIn] = useState<'signin' | 'access' | null>(null)
  const [offlineCopyAt, setOfflineCopyAt] = useState<string | null>(null)
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const [refreshFailed, setRefreshFailed] = useState(false)
  const [readiness, setReadiness] = useState<Readiness | null>(null)
  const [preparing, setPreparing] = useState(false)
  const [keptFile, setKeptFile] = useState<{ round: number; savedAt: string } | null>(null)
  /** Rounds whose file was already made in this page, so a re-read does not make it again. */
  const autoSaved = useRef(new Set<string>())
  const flushing = useRef(false)
  const again = useRef(false)
  const alive = useRef(true)
  /** Ends the wait between tries early (the connection came back, the tab was focused, the page closed). */
  const skipWait = useRef<(() => void) | null>(null)

  // The offline app worker, and what the last "Get ready" found, are looked at once the user is known.
  const workerRoutes = options.workerRoutes
  useEffect(() => {
    if (!outbox || !userId || !id) return
    void registerConsoleWorker(workerRoutes)
    void loadReadiness(userId, id).then(setReadiness)
  }, [outbox, userId, id, workerRoutes])

  const getReady = async () => {
    if (!outbox || !userId || !id) return
    setPreparing(true)
    try { setReadiness(await prepareForOffline(userId, id)) } finally { setPreparing(false) }
  }

  /** "Update now": a newer version waits, and nothing is live (the event is not under way) or waiting to upload. */
  const workerWaiting = readiness?.items.find((i) => i.key === 'worker')?.state === 'waiting'
  const canUpdateNow = Boolean(outbox && workerWaiting && data && data.tournament.status !== 'active' && held.length === 0)
  const updateNow = async () => {
    if (!canUpdateNow) return
    if (typeof navigator !== 'undefined' && navigator.serviceWorker) navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true })
    await updateConsoleWorker()
  }

  /** The event file as the screen shows it: the server's copy with what waits laid over it. */
  const eventFileFor = useCallback((loaded: Loaded, reason: 'download' | { round: number }) => {
    const waiting = outbox && id ? outbox.all(id) : []
    const shown = overlayOutbox(loaded, waiting)
    const t = loaded.tournament
    return buildEventFile({
      event: { id: t.id, name: t.name, date: t.date, rounds: t.rounds, status: t.status },
      roster: shown.roster, games: shown.games, waiting, savedAt: new Date(), reason,
    })
  }, [outbox, id])

  /** When a round has every result in, keeps an event file on the device and downloads it, once for that round. */
  const autoBackup = useCallback(async (loaded: Loaded) => {
    if (!outbox || !id || !userId) return
    const shownGames = overlayOutbox(loaded, outbox.all(id)).games
    const round = closedRound(shownGames)
    const once = `${id}:${round}`
    if (round === 0 || autoSaved.current.has(once)) return
    autoSaved.current.add(once)
    // A file for this round (or a later one) kept on an earlier visit is not made again.
    const prior = await loadKeptEventFile(userId, id)
    if (prior && prior.round >= round) { setKeptFile({ round: prior.round, savedAt: prior.savedAt }); return }
    const made = eventFileFor(loaded, { round })
    const text = JSON.stringify(made, null, 2)
    const at = new Date()
    await keepEventFile(userId, id, round, text, at)
    downloadText(eventFileName(loaded.tournament.name, at), text, 'application/json')
    setKeptFile({ round, savedAt: at.toISOString() })
  }, [outbox, id, userId, eventFileFor])

  /** Puts a server answer on screen, with the changes still waiting on this device laid over it. */
  const show = useCallback((next: Loaded) => {
    setData(outbox && id ? overlayOutbox(next, outbox.all(id)) : next)
    if (outbox && id && userId) { void saveOfflineCopy(userId, id, next); void warmPrintCopies(userId, id); setOfflineCopyAt(null); void autoBackup(next) }
    setSyncedAt(new Date().toISOString())
  }, [id, outbox, userId, autoBackup])

  const reload = useCallback(async () => {
    if (!id) return
    const next = await adminGetTournamentManage(id)
    show({ tournament: next.tournament, roster: next.roster, games: next.games, directors: next.directors })
  }, [id, show])

  /** Reads the event again after a save that went through; a failed read is said, not mistaken for a failed save. */
  const softReload = useCallback(async () => {
    try { await reload(); setRefreshFailed(false) } catch { setRefreshFailed(true) }
  }, [reload])

  // Nothing of another user's is kept on screen when the signed-in user changes.
  const [seenUser, setSeenUser] = useState(userId)
  if (seenUser !== userId) {
    setSeenUser(userId)
    setData(null)
    setOfflineCopyAt(null)
    setHeld([])
  }

  useEffect(() => {
    let live = true
    if (!id) return
    ;(outbox ? outbox.ready : Promise.resolve())
      .then(() => adminGetTournamentManage(id))
      .then((next) => {
        if (!live) return
        show({ tournament: next.tournament, roster: next.roster, games: next.games, directors: next.directors })
      })
      .catch(async (err) => {
        if (!live) return
        const status = err instanceof ApiError ? err.status : 0
        // The event is not gone for a dropped connection, a server error or an expired sign-in: open the copy.
        const copy = outbox && userId && status !== 404 ? await loadOfflineCopy<Loaded, ApiRatingReport>(userId, id) : null
        if (!live) return
        if (status === 401 || status === 403) setSignIn(status === 401 ? 'signin' : 'access')
        if (copy) {
          setData(overlayOutbox(copy.data, outbox ? outbox.all(id) : []))
          setOfflineCopyAt(copy.savedAt)
          if (copy.report) setReport(copy.report)
        } else {
          setError(err instanceof Error ? err.message : 'Could not load the event')
        }
      })
      .finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [id, outbox, userId, show])

  /** Sends one waiting change, with the result the screen saw when it was entered. */
  const send = useCallback((e: OutboxEntry) => {
    if (e.kind === 'registration') return updateRegistration(e.targetId, e.change ?? {})
    return adminUpdateGameResult(e.eventId, e.targetId, e.result ?? '', {
      expectedResult: e.expected,
      enteredAt: new Date(e.createdAt).toISOString(),
      resolved: e.resolved ? { choice: 'used_mine', mine: e.result ?? '', theirs: e.resolved.theirs } : undefined,
    })
  }, [])

  /** Uploads whatever waits for this event, and says what happened. One at a time; changes made meanwhile go in the next pass. */
  const flushNow = useCallback(async (): Promise<void> => {
    if (!outbox || !id) return
    if (flushing.current) { again.current = true; return }
    flushing.current = true
    try {
      do {
        again.current = false
        setPhase('sending')
        const out = await outbox.flush(send, id)
        setSignIn(out.status === 'signin' ? 'signin' : out.status === 'access' ? 'access' : null)
        if (out.sent > 0) {
          setSavedAt(new Date().toISOString())
          const lastGame = out.sentEntries.filter((e) => e.kind === 'result').pop()
          if (lastGame) setSavedGameId(lastGame.targetId)
        }
        if (out.sent > 0 || out.attention > 0) await softReload()
        if (out.status === 'offline' || out.status === 'server' || out.status === 'busy') {
          // Wait out the backoff (or an early wake), then try again from the top of this loop.
          const attempts = Math.max(1, ...outbox.all(id).map((e) => e.attempts))
          const ms = out.status === 'busy' ? 5000 : backoffMs(attempts)
          setPhase('waiting')
          setRetrySeconds(Math.round(ms / 1000))
          await new Promise<void>((resolve) => {
            const timer = setTimeout(resolve, ms)
            skipWait.current = () => { clearTimeout(timer); resolve() }
          })
          skipWait.current = null
          again.current = true
        }
      } while (again.current && alive.current)
    } finally {
      flushing.current = false
      setPhase('idle')
    }
  }, [outbox, id, send, softReload])

  // What the device holds, kept in step; sent on start, when the connection returns and when the tab comes back.
  useEffect(() => {
    if (!outbox || !id) return
    const update = () => setHeld(outbox.all(id))
    const stop = outbox.subscribe(update)
    void outbox.ready.then(() => { update(); if (outbox.count(id) > 0) void flushNow() })
    alive.current = true
    const wake = () => {
      void outbox.refresh()
      if (flushing.current) skipWait.current?.()
      else if (outbox.count(id) > 0) void flushNow()
      else if (offlineCopyAt) void softReload()
    }
    const onVisible = () => { if (document.visibilityState === 'visible') wake() }
    // Another tab changed the outbox's records.
    const onStorage = (e: StorageEvent) => { if (e.key?.startsWith('outbox:')) void outbox.refresh() }
    window.addEventListener('online', wake)
    window.addEventListener('focus', wake)
    window.addEventListener('storage', onStorage)
    document.addEventListener('visibilitychange', onVisible)
    // Leaving with anything of this user's waiting, for any event, asks first.
    const warn = (e: BeforeUnloadEvent) => {
      if (outbox.all().length === 0) return
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => {
      stop()
      alive.current = false
      skipWait.current?.()
      window.removeEventListener('online', wake)
      window.removeEventListener('focus', wake)
      window.removeEventListener('storage', onStorage)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('beforeunload', warn)
    }
  }, [outbox, id, flushNow, softReload, offlineCopyAt])

  /** A conflict: keep what the server holds (and say so to the server's log), or send mine over it. */
  const resolveConflict = async (key: string, choice: 'kept_server' | 'used_mine') => {
    if (!outbox || !id) return
    const e = outbox.all(id).find((x) => x.key === key)
    if (!e || e.state !== 'conflict' || e.result === undefined) return
    setError(null)
    if (choice === 'used_mine') {
      await outbox.requeue(key)
      await flushNow()
      return
    }
    const theirs = e.serverResult ?? ''
    try {
      await adminUpdateGameResult(id, e.targetId, theirs, { expectedResult: theirs, resolved: { choice: 'kept_server', mine: e.result, theirs } })
    } catch (err) {
      setError(`${e.label} could not be settled yet: ${err instanceof Error ? err.message : 'no answer'}. Your choice is not lost; try again when the connection is back.`)
      return
    }
    await outbox.discard(key)
    await softReload()
  }

  /** A refused change: take it back (the screen returns to the server's copy), or send it again. */
  const dismissRefused = async (key: string) => {
    if (!outbox) return
    await outbox.discard(key)
    await softReload()
  }
  const retryRefused = async (key: string) => {
    if (!outbox) return
    await outbox.requeue(key)
    await flushNow()
  }

  /** Runs one save, counting it as waiting until it lands. */
  const save = useCallback(async (work: () => Promise<void>, fallback: string) => {
    setError(null)
    setWaiting((n) => n + 1)
    try {
      await work()
    } catch (err) {
      setError(err instanceof Error ? err.message : fallback)
      setWaiting((n) => n - 1)
      return
    }
    // The server has the change. A failed re-read must not look like a failed save.
    await softReload()
    setWaiting((n) => n - 1)
  }, [softReload])

  /** Marks players here (or not) on screen at once, saves the change on the device and uploads it. */
  const checkInQueued = async (players: ApiManageRosterPlayer[], checkedIn: boolean) => {
    if (!outbox || !id) return
    setError(null)
    const now = new Date()
    const ids = new Set(players.map((p) => p.registration_id))
    setData((d) => d && { ...d, roster: d.roster.map((p) => (ids.has(p.registration_id) ? { ...p, checked_in_at: checkedIn ? (p.checked_in_at ?? now.toISOString()) : null } : p)) })
    for (const p of players) await outbox.putRegistration(id, p.registration_id, { checkedIn }, `${p.full_name}'s check-in`, now, options.userName)
    await flushNow()
  }

  const checkIn = (player: ApiManageRosterPlayer, checkedIn: boolean) => {
    if (outbox) {
      setSaving(player.registration_id)
      return checkInQueued([player], checkedIn).finally(() => setSaving(null))
    }
    setSaving(player.registration_id)
    return save(async () => { await updateRegistration(player.registration_id, { checkedIn }) }, 'Could not check the player in')
      .finally(() => setSaving(null))
  }

  const checkInMany = async (players: ApiManageRosterPlayer[]) => {
    if (outbox) {
      setSaving('many')
      await checkInQueued(players, true)
      setSaving(null)
      return
    }
    setSaving('many')
    await save(async () => {
      for (const p of players) await updateRegistration(p.registration_id, { checkedIn: true })
    }, 'Could not check everyone in')
    setSaving(null)
  }

  const setResult = async (gameId: string, result: string) => {
    if (!id || !data) return
    if (outbox) {
      // Saved on this device first; the screen is never rolled back for a dropped connection or a server error.
      const game = data.games.find((g) => g.id === gameId)
      setError(null)
      setSavedGameId(null)
      setData((d) => d && { ...d, games: d.games.map((g) => (g.id === gameId ? { ...g, result } : g)) })
      await outbox.putResult(id, gameId, result, game?.result ?? 'pending', game ? `Board ${game.board}, round ${game.round}'s result` : 'A result', undefined, options.userName)
      await flushNow()
      return
    }
    const before = data.games.find((g) => g.id === gameId)?.result
    setData({ ...data, games: data.games.map((g) => (g.id === gameId ? { ...g, result } : g)) })
    setSavedGameId(null)
    setWaiting((n) => n + 1)
    try {
      await adminUpdateGameResult(id, gameId, result)
    } catch (err) {
      setData((d) => d && { ...d, games: d.games.map((g) => (g.id === gameId ? { ...g, result: before ?? g.result } : g)) })
      setError(err instanceof Error ? err.message : 'Could not save the result')
      setWaiting((n) => n - 1)
      return
    }
    setSavedGameId(gameId)
    try { await reload() } catch { /* the save is done; the screen already shows it */ }
    setWaiting((n) => n - 1)
  }

  const swap = (game: ApiTournamentGame) => {
    if (!id || !game.black_member_id) return Promise.resolve()
    return save(async () => {
      const pairing = { board: game.board, whiteMemberId: game.black_member_id, blackMemberId: game.white_member_id }
      try {
        await adminCreatePairings(id, { round: game.round, section: game.section, pairings: [pairing], confirmReplace: false })
      } catch (err) {
        if (err instanceof ApiError && err.status === 409 && window.confirm(err.message)) {
          await adminCreatePairings(id, { round: game.round, section: game.section, pairings: [pairing], confirmReplace: true })
        } else {
          throw err
        }
      }
    }, 'Could not swap colors')
  }

  /** Pairs the next round in every section that has players, each at its own next round. */
  const pairNext = async () => {
    if (!id || !data) return
    const sections = data.tournament.sections.map((s) => s.name)
      .filter((name) => data.roster.some((p) => !p.withdrawn_at && !p.waitlisted_at && p.section === name))
    const anyHere = activePlayers(data.roster).some((p) => p.checked_in_at)
    const notes: string[] = []
    setBusy(true)
    setError(null)
    for (const name of sections) {
      const round = Math.max(0, ...data.games.filter((g) => g.section === name).map((g) => g.round)) + 1
      if (round > data.tournament.rounds) continue
      try {
        const result = await adminGeneratePairings(id, { round, section: name, onlyCheckedIn: anyHere && lastPairedRound(data.games) === 0 })
        for (const w of result.warnings ?? []) notes.push(`${name}: ${w}`)
      } catch (err) {
        notes.push(`${name}: ${err instanceof Error ? err.message : 'could not be paired'}`)
      }
    }
    if (notes.length > 0) setError(notes.join(' '))
    try { await reload() } catch { /* the notes above are the answer */ }
    setBusy(false)
  }

  const loadReport = async () => {
    if (!id) return
    setReportLoading(true)
    setError(null)
    try {
      const built = await adminGetRatingReport(id)
      setReport(built)
      if (outbox && userId) void saveOfflineReport(userId, id, built)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build the report')
    } finally {
      setReportLoading(false)
    }
  }

  const downloadEventFile = () => {
    if (!data) return
    const at = new Date()
    downloadText(eventFileName(data.tournament.name, at), JSON.stringify(eventFileFor(data, 'download'), null, 2), 'application/json')
  }
  const downloadStandings = () => {
    if (!data) return
    const shown = outbox && id ? overlayOutbox(data, outbox.all(id)) : data
    downloadText(eventFileName(data.tournament.name, new Date(), 'standings.csv'), buildStandingsCsv(shown.roster, shown.games, data.tournament.rounds), 'text/csv;charset=utf-8')
  }
  const downloadKeptFile = async () => {
    if (!userId || !id || !data) return
    const kept = await loadKeptEventFile(userId, id)
    if (kept) downloadText(eventFileName(data.tournament.name, new Date(kept.savedAt)), kept.text, 'application/json')
  }

  const downloadCsv = () => {
    if (!report) return
    const blob = new Blob([buildReportCsv(report)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${report.tournament.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-rating-report.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const finish = (status: 'active' | 'completed') => {
    if (!id) return Promise.resolve()
    if (status === 'completed') {
      const question = data
        ? finishQuestion(data.tournament.sections.map((s) => s.name), data.roster, data.games, data.tournament.rounds)
        : 'Finish this event? The public page will show final standings.'
      if (!window.confirm(question)) return Promise.resolve()
    }
    return save(async () => { await adminUpdateTournament(id, { status }) }, 'Could not update the event')
  }

  return {
    data, error, loading, busy, saving, savedGameId, report, reportLoading,
    sync: {
      waiting, syncedAt,
      device: outbox ? {
        pending: held.filter((e) => e.state === 'queued').length,
        attention: held.filter((e) => e.state !== 'queued').length,
        phase, retrySeconds, signIn, savedAt: savedAt ?? syncedAt, offlineCopyAt,
        /** A change on this device that no lasting storage took. */
        unsaved: outbox.unsaved(),
        /** Anything else is in flight: a save of the legacy kind, or a pairing run. */
        otherBusy: waiting > 0 || busy,
      } : undefined,
    },
    attention: held.filter((e) => e.state !== 'queued'),
    waitingGames: waitingGameIds(held),
    waitingNotes: waitingNotes(held),
    /** Keyboard-first result entry is on with the outbox. */
    keyboard: Boolean(outbox),
    resolveConflict, dismissRefused, retryRefused,
    downloadEventFile, downloadStandings, downloadKeptFile, keptFile,
    readiness, preparing, getReady, canUpdateNow, updateNow,
    refreshFailedAt: refreshFailed ? syncedAt : null,
    offlineCopyAt,
    reload,
    checkIn, checkInMany, setResult, swap, pairNext, loadReport, downloadCsv, finish,
  }
}
