// src/areas/events/components/ChampionsBoard.tsx
//
// The three blocks of the State champions page with championsPage on: the reigning champion's feature, a wall of portraits, and the
// honor board's navy plaques. All three are navy with gold in light and dark alike.
import { Link } from 'react-router-dom'
import { Crown } from 'lucide-react'

import { ChampionPhoto } from '@/components/ChampionPhoto'
import type { Plaque, Portrait } from '../championRows'
import { chessTitleOf } from '../champions'
import type { Reigning } from '../reigning'
import { ChessTitleShort } from './ChampionHeadlines'
import { cn } from '@/lib/utils'

/** The small gold crown and the words under it that head the feature. */
function CrownHeading({ words }: { words: string }) {
  return (
    <>
      <Crown className="size-8 text-lca-gold" aria-hidden="true" />
      <h2 id="reigning-heading" className="mt-3 text-xs font-semibold uppercase tracking-[0.18em] text-lca-gold sm:text-sm">{words}</h2>
    </>
  )
}

/**
 * The reigning champion, large: the photograph whole (nothing is cropped off a face or a trophy) beside the name and the year. A
 * number of titles is said only from the second on. Two who share the year stand side by side, each photograph over its name, and a
 * champion with no photograph on file has the name alone.
 */
export function ChampionFeature({ reigning }: { reigning: Reigning }) {
  const many = reigning.holders.length > 1
  const words = `Reigning ${reigning.title}${many ? 's' : ''}`
  return (
    <section aria-labelledby="reigning-heading" data-slot="champion-feature" className="rounded-2xl border border-lca-gold bg-brand-navy p-4 text-white sm:p-6">
      {many && (
        <div className="mb-5 flex flex-col items-center text-center">
          <CrownHeading words={words} />
        </div>
      )}
      <div className={cn(many && 'grid gap-8 md:grid-cols-2')}>
        {reigning.holders.map(({ row, entry }) => {
          const photo = entry?.photoUrl
          const titles = entry?.wins.length ?? 1
          const beside = !many && Boolean(photo)
          return (
            <div key={row.id} className={cn('min-w-0', beside && 'grid items-center gap-5 lg:grid-cols-[minmax(0,600px)_minmax(0,1fr)] lg:gap-10')}>
              {photo && (
                <img src={photo} alt={row.champion} width={600} height={440} decoding="async" className="h-[22rem] w-full rounded-lg bg-black/25 object-contain sm:h-[440px]" />
              )}
              <div className={cn('flex min-w-0 flex-col', beside ? 'items-center text-center lg:items-start lg:text-left' : 'items-center text-center', !photo && !many && 'py-6')}>
                {!many && <CrownHeading words={words} />}
                <h3 className={cn('max-w-full break-words font-accent text-5xl leading-none sm:text-6xl', many ? 'mt-4' : 'mt-3')}>
                  {entry?.chessTitle && <ChessTitleShort title={entry.chessTitle} />}{row.champion}
                </h3>
                <span aria-hidden="true" className="mt-4 h-0.5 w-12 bg-lca-gold" />
                <p className="mt-3 text-2xl font-semibold tabular-nums">{reigning.year}</p>
                {titles > 1 && <p className="mt-1 text-sm text-white/70">{titles} state titles</p>}
                {row.notes && !chessTitleOf(row.notes) && <p className="mt-1 text-sm text-white/70">{row.notes}</p>}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

/** A navy wall of gold-framed portraits, the year and the name under each. */
export function PictureWall({ id, heading, portraits }: { id: string; heading: string; portraits: Portrait[] }) {
  return (
    <section aria-labelledby={id} data-slot="picture-wall" className="rounded-2xl bg-brand-navy p-4 text-white sm:p-6">
      <h2 id={id} className="font-accent text-3xl text-lca-gold">{heading}</h2>
      <ul className="mt-4 grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
        {portraits.map((p) => (
          <li key={p.anchor} className="min-w-0 text-center">
            <ChampionPhoto url={p.photoUrl} alt={p.name} size="lead" width={160} height={208}
              className="aspect-[10/13] h-auto w-full border-2 border-lca-gold object-cover p-0.5" />
            <p className="mt-1.5 text-sm font-semibold tabular-nums text-lca-gold">{p.year}</p>
            <p className="text-xs leading-snug [overflow-wrap:anywhere]">{p.name}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * The honor board: one navy plaque with a gold top edge for each decade or year, a row for each title. A state row reads year and
 * name, a scholastic row section and name. A state title is written under the name only where the list holds more than one.
 */
export function HonorPlaques({ plaques, sections, manyTitles }: { plaques: Plaque[]; sections: boolean; manyTitles: boolean }) {
  return (
    <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {plaques.map((plaque) => (
        <div key={plaque.id} id={plaque.id} tabIndex={-1} data-slot="plaque"
          className="min-w-0 scroll-mt-24 rounded-lg border-t-4 border-t-lca-gold bg-brand-navy px-4 pb-2 pt-3 text-white outline-none ring-1 ring-white/10 focus-visible:ring-2 focus-visible:ring-lca-gold">
          <h3 className="font-accent text-3xl tabular-nums text-lca-gold">
            {plaque.decadeAnchor ? <span id={plaque.decadeAnchor} tabIndex={-1} className="scroll-mt-24 outline-none">{plaque.heading}</span> : plaque.heading}
          </h3>
          <ol className="mt-1 divide-y divide-white/10">
            {plaque.rows.map((row) => {
              const linked = row.tournamentId && row.tournamentName
              const link = 'inline-block py-1 underline underline-offset-2'
              return (
                <li key={row.id} id={row.anchor} tabIndex={row.anchor ? -1 : undefined}
                  className="flex scroll-mt-24 items-baseline gap-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-lca-gold">
                  {sections ? (
                    <span className="w-28 shrink-0 text-xs text-white/70 [overflow-wrap:anywhere]">
                      {linked ? <Link to={`/tournaments/${row.tournamentId}`} className={link}>{row.title}</Link> : row.title}
                    </span>
                  ) : (
                    <span className="w-10 shrink-0 font-semibold tabular-nums text-white/70">{row.year}</span>
                  )}
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    <span className="font-medium">{row.chessTitle && <ChessTitleShort title={row.chessTitle} />}{row.name}</span>
                    {row.shared && <span className="ml-2 inline-block rounded-full border border-lca-gold/60 px-2 text-xs">Co-champion</span>}
                    {row.note && <span className="block text-xs text-white/70">{row.note}</span>}
                    {!sections && manyTitles && <span className="block text-xs text-white/70">{row.title}</span>}
                    {!sections && linked && (
                      <span className="block text-xs text-white/70"><Link to={`/tournaments/${row.tournamentId}`} className={link}>{row.tournamentName}</Link></span>
                    )}
                  </span>
                </li>
              )
            })}
          </ol>
        </div>
      ))}
    </div>
  )
}
