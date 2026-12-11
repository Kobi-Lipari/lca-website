// src/areas/workspace/useEventConsole.ts
//
// Loads an event for the console and does what its buttons do: check a player
// in, enter a result, swap colors, pair the next round, build the rating
// report, finish the event. Every save goes to the server as it is made, then
// the event is read again, so the screen always shows what the server holds;
// a failed save puts the screen back and says why.
import { useCallback, useEffect, useState } from 'react'

import {
  adminCreatePairings, adminGeneratePairings, adminGetRatingReport, adminGetTournamentManage, adminUpdateGameResult,
  adminUpdateTournament, ApiError, updateRegistration,
  type ApiManageRosterPlayer, type ApiRatingReport, type ApiTournamentDetail, type ApiTournamentGame,
} from '@/lib/api'
import { buildReportCsv } from './reportCsv'
import { lastPairedRound, activePlayers } from './consoleState'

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

  const reload = useCallback(async () => {
    if (!id) return
    const next = await adminGetTournamentManage(id)
    setData({ tournament: next.tournament, roster: next.roster, games: next.games, directors: next.directors })
    setSyncedAt(new Date().toISOString())
  }, [id])

  useEffect(() => {
    let live = true
    if (!id) return
    adminGetTournamentManage(id)
      .then((next) => {
        if (!live) return
        setData({ tournament: next.tournament, roster: next.roster, games: next.games, directors: next.directors })
        setSyncedAt(new Date().toISOString())
      })
      .catch((err) => { if (live) setError(err instanceof Error ? err.message : 'Could not load the event') })
      .finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [id])

  /** Runs one save, counting it as waiting until it lands. */
  const save = useCallback(async (work: () => Promise<void>, fallback: string) => {
    setError(null)
    setWaiting((n) => n + 1)
    try {
      await work()
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : fallback)
    } finally {
      setWaiting((n) => n - 1)
    }
  }, [reload])

  const checkIn = (player: ApiManageRosterPlayer, checkedIn: boolean) => {
    setSaving(player.registration_id)
    return save(async () => { await updateRegistration(player.registration_id, { checkedIn }) }, 'Could not check the player in')
      .finally(() => setSaving(null))
  }

  const checkInMany = async (players: ApiManageRosterPlayer[]) => {
    setSaving('many')
    await save(async () => {
      for (const p of players) await updateRegistration(p.registration_id, { checkedIn: true })
    }, 'Could not check everyone in')
    setSaving(null)
  }

  const setResult = async (gameId: string, result: string) => {
    if (!id || !data) return
    const before = data.games.find((g) => g.id === gameId)?.result
    setData({ ...data, games: data.games.map((g) => (g.id === gameId ? { ...g, result } : g)) })
    setSavedGameId(null)
    setWaiting((n) => n + 1)
    try {
      await adminUpdateGameResult(id, gameId, result)
      setSavedGameId(gameId)
      await reload()
    } catch (err) {
      setData((d) => d && { ...d, games: d.games.map((g) => (g.id === gameId ? { ...g, result: before ?? g.result } : g)) })
      setError(err instanceof Error ? err.message : 'Could not save the result')
    } finally {
      setWaiting((n) => n - 1)
    }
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
      setReport(await adminGetRatingReport(id))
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
    sync: { waiting, syncedAt },
    reload, checkIn, checkInMany, setResult, swap, pairNext, loadReport, downloadCsv, finish,
  }
}
