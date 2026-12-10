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
import { lastPairedRound, activePlayers } from './consoleState'
import { backoffMs, consoleOutbox, overlayOutbox, type OutboxEntry } from './consoleOutbox'
import { loadOfflineCopy, saveOfflineCopy, saveOfflineReport } from './offlineCopy'

interface Loaded {
  tournament: ApiTournamentDetail
  roster: ApiManageRosterPlayer[]
  games: ApiTournamentGame[]
  directors: Array<{ member_id: string; full_name: string }>
}

export function useEventConsole(id: string | undefined) {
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

  const outbox = FEATURES.consoleOutbox ? consoleOutbox() : null
  const [pending, setPending] = useState(0)
  const [uploading, setUploading] = useState(false)
  const [needsSignIn, setNeedsSignIn] = useState(false)
  const [offlineCopyAt, setOfflineCopyAt] = useState<string | null>(null)
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const flushing = useRef(false)
  const again = useRef(false)
  const alive = useRef(true)
  /** Ends the wait between tries early (the connection came back, the tab was focused, the page closed). */
  const skipWait = useRef<(() => void) | null>(null)

  /** Puts a server answer on screen, with the changes still waiting on this device laid over it. */
  const show = useCallback((next: Loaded) => {
    setData(outbox && id ? overlayOutbox(next, outbox.all(id)) : next)
    if (outbox && id) { void saveOfflineCopy(id, next); setOfflineCopyAt(null) }
    setSyncedAt(new Date().toISOString())
  }, [id, outbox])

  const reload = useCallback(async () => {
    if (!id) return
    const next = await adminGetTournamentManage(id)
    show({ tournament: next.tournament, roster: next.roster, games: next.games, directors: next.directors })
  }, [id, show])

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
        const gone = err instanceof ApiError && (err.status === 403 || err.status === 404)
        const copy = outbox && !gone ? await loadOfflineCopy<Loaded, ApiRatingReport>(id) : null
        if (!live) return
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
  }, [id, outbox, show])

  /** Sends one waiting change. */
  const send = useCallback((e: OutboxEntry) => (
    e.kind === 'result' ? adminUpdateGameResult(e.eventId, e.targetId, e.result ?? '') : updateRegistration(e.targetId, e.change ?? {})
  ), [])

  /** Uploads whatever waits for this event, and says what happened. One at a time; changes made meanwhile go in the next pass. */
  const flushNow = useCallback(async (): Promise<void> => {
    if (!outbox || !id) return
    if (flushing.current) { again.current = true; return }
    flushing.current = true
    setUploading(true)
    try {
      do {
        again.current = false
        const lastGame = outbox.all(id).filter((e) => e.kind === 'result').pop()
        const out = await outbox.flush(send, id)
        if (out.refused.length > 0) {
          setError(out.refused.map((r) => `${r.label} was not saved: ${r.message}`).join(' '))
        }
        if (out.status === 'signin') { setNeedsSignIn(true) } else { setNeedsSignIn(false) }
        if (out.sent > 0 || out.refused.length > 0) {
          if (out.sent > 0) { setSavedAt(new Date().toISOString()); if (lastGame) setSavedGameId(lastGame.targetId) }
          // The server has them. A failed re-read leaves the screen as it is.
          try { await reload() } catch { /* ignored */ }
        }
        if (out.status === 'offline' || out.status === 'server') {
          // Wait out the backoff (or an early wake), then try again from the top of this loop.
          const attempts = Math.max(1, ...outbox.all(id).map((e) => e.attempts))
          await new Promise<void>((resolve) => {
            const timer = setTimeout(resolve, backoffMs(attempts))
            skipWait.current = () => { clearTimeout(timer); resolve() }
          })
          skipWait.current = null
          again.current = true
        }
        if (out.status === 'signin') again.current = false
      } while (again.current && alive.current)
    } finally {
      flushing.current = false
      setUploading(false)
    }
  }, [outbox, id, send, reload])

  // What the device holds, kept in step; sent on start, when the connection returns and when the tab comes back.
  useEffect(() => {
    if (!outbox || !id) return
    const update = () => setPending(outbox.count(id))
    const stop = outbox.subscribe(update)
    void outbox.ready.then(() => { update(); if (outbox.count(id) > 0) void flushNow() })
    alive.current = true
    const wake = () => {
      if (flushing.current) skipWait.current?.()
      else if (outbox.count(id) > 0) void flushNow()
      else if (offlineCopyAt) void reload().catch(() => undefined)
    }
    const onVisible = () => { if (document.visibilityState === 'visible') wake() }
    window.addEventListener('online', wake)
    window.addEventListener('focus', wake)
    document.addEventListener('visibilitychange', onVisible)
    const warn = (e: BeforeUnloadEvent) => {
      if (outbox.count(id) === 0) return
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
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('beforeunload', warn)
    }
  }, [outbox, id, flushNow, reload, offlineCopyAt])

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
    try { await reload() } catch { /* the screen keeps what it shows until the next read */ }
    setWaiting((n) => n - 1)
  }, [reload])

  /** Marks players here (or not) on screen at once, saves the change on the device and uploads it. */
  const checkInQueued = async (players: ApiManageRosterPlayer[], checkedIn: boolean) => {
    if (!outbox || !id) return
    setError(null)
    const now = new Date()
    const ids = new Set(players.map((p) => p.registration_id))
    setData((d) => d && { ...d, roster: d.roster.map((p) => (ids.has(p.registration_id) ? { ...p, checked_in_at: checkedIn ? (p.checked_in_at ?? now.toISOString()) : null } : p)) })
    for (const p of players) await outbox.putRegistration(id, p.registration_id, { checkedIn }, `${p.full_name}'s check-in`, now)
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
      await outbox.putResult(id, gameId, result, game ? `Board ${game.board}, round ${game.round}'s result` : 'A result')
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
      if (outbox) void saveOfflineReport(id, built)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build the report')
    } finally {
      setReportLoading(false)
    }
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
    if (status === 'completed' && !window.confirm('Finish this event? The public page will show final standings.')) return Promise.resolve()
    return save(async () => { await adminUpdateTournament(id, { status }) }, 'Could not update the event')
  }

  return {
    data, error, loading, busy, saving, savedGameId, report, reportLoading,
    sync: {
      waiting, syncedAt,
      device: outbox ? { pending, uploading, needsSignIn, savedAt: savedAt ?? syncedAt, offlineCopyAt } : undefined,
    },
    offlineCopyAt,
    checkIn, checkInMany, setResult, swap, pairNext, loadReport, downloadCsv, finish,
  }
}
