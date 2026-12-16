// src/areas/live/components/TvBoard.tsx
//
// The hall TV's two drawings: a section's pairings and its standings. Built
// for a 1080p screen read from across a room: every word is 28px or larger,
// names 30px in the all-sections layout and 36px when one section has the
// screen. Colour is always said in words (White, Black) as well as by shape.
import type { LiveGame, LiveStanding } from '../api'
import { tvResult } from './tvResult'
import { formatScore } from '@/lib/format'

const rated = (rating: number | null) => (rating == null ? 'unr' : String(rating))

export function TvPairings({ games, section, big }: { games: readonly LiveGame[]; section: string; big: boolean }) {
  const boards = [...games].sort((a, b) => a.board - b.board)
  const nameSize = big ? 'text-[36px]' : 'text-[30px]'
  return (
    <section aria-label={`${section} pairings`} className="min-w-0">
      <h2 className="mb-3 font-heading text-[40px] leading-tight font-bold">{section}</h2>
      {boards.length === 0 ? (
        <p className="text-[28px]">No boards yet.</p>
      ) : (
        <ol className={big ? 'grid grid-cols-2 gap-x-10' : 'grid grid-cols-1 gap-x-10'}>
          {boards.map((g) => (
            <li key={g.id} className="grid grid-cols-[3.5rem_1fr_auto] items-baseline gap-x-4 border-b border-border py-2">
              <span className="font-heading text-[36px] font-bold tabular-nums">{g.board}</span>
              <span className={`${nameSize} leading-tight`}>
                <span className="font-semibold">{g.whiteName}</span>
                <span className="ml-2 font-mono text-[28px]">{rated(g.whiteRating)}</span>
                {g.blackId ? (
                  <>
                    <span className="mx-3 text-[28px]">against</span>
                    <span className="font-semibold">{g.blackName}</span>
                    <span className="ml-2 font-mono text-[28px]">{rated(g.blackRating)}</span>
                  </>
                ) : null}
              </span>
              <span className="font-mono text-[28px]">{tvResult(g)}</span>
            </li>
          ))}
        </ol>
      )}
      {boards.length > 0 && <p className="mt-2 text-[28px]"><span aria-hidden="true">○ </span>White is named first. <span aria-hidden="true">● </span>Black second.</p>}
    </section>
  )
}

export function TvStandings({ standings, section, limit }: { standings: readonly LiveStanding[]; section: string; limit: number }) {
  const rows = standings.filter((s) => s.section === section).sort((a, b) => a.place - b.place || a.full_name.localeCompare(b.full_name)).slice(0, limit)
  return (
    <section aria-label={`${section} standings`} className="min-w-0">
      <h2 className="mb-3 font-heading text-[40px] leading-tight font-bold">{section} standings</h2>
      {rows.length === 0 ? (
        <p className="text-[28px]">No results yet.</p>
      ) : (
        <table className="w-full text-[30px]">
          <caption className="sr-only">{section} standings</caption>
          <thead>
            <tr className="text-left text-[28px]">
              <th scope="col" className="w-20 py-1 pr-3">Place</th>
              <th scope="col" className="py-1 pr-3">Player</th>
              <th scope="col" className="py-1 text-right"><abbr title="Points" className="no-underline">Points</abbr></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.member_id} className="border-b border-border">
                <td className="py-1 pr-3 font-mono tabular-nums">{s.placeLabel}</td>
                <th scope="row" className="py-1 pr-3 text-left font-semibold">{s.full_name}</th>
                <td className="py-1 text-right font-mono tabular-nums">{formatScore(s.score)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
