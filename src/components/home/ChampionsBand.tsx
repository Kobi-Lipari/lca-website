// src/components/home/ChampionsBand.tsx
//
// The current champions: the newest state title and the newest scholastic
// title, each with its year, under the thin gold rule (no heritage fonts load
// on this page, and no seal: decision 119 put it away). Names are plain text. Hidden when the newest title is more than 13 months old, and
// when there is nothing to show, so the band never draws an empty frame.
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { ChampionPhoto } from '@/components/ChampionPhoto'
import { ThickThinRule } from '@/components/ThickThinRule'
import { championsFresh, currentChampions } from '@/components/home/homeRows'
import { FEATURES } from '@/lib/features'
import { cn } from '@/lib/utils'
import { BAND_PAD, BAND_WIDTH, HEADING_FONT } from '@/components/home/bandsStyle'
import { decadeLinks, honourPortraits, navTo } from '@/components/home/bandsData'
import { LIGHTER_H2, lighterOn } from '@/components/home/lighterData'
import type { ApiChampion } from '@/areas/events/api'

/** The honour roll (spec 5.8, homeChampionsV2): four black and white portraits with their years, and the decade links. */
function HonourRoll({ rows }: { rows: readonly ApiChampion[] }) {
  const portraits = honourPortraits(rows)
  if (portraits.length === 0) return null
  const base = navTo('stateChampions')
  const decades = decadeLinks(rows)
  return (
    <section aria-labelledby="champions-heading" className={BAND_PAD}>
      <div className={BAND_WIDTH}>
        <div className="text-center">
          <h2 id="champions-heading" style={HEADING_FONT} className="mt-2 text-[23px] text-ink min-[601px]:text-[28px] min-[901px]:text-[40px]">State champions</h2>
          <p className="mt-1.5 font-serif text-lg italic text-ink-muted">From 1915 to today</p>
        </div>
        <ul className="mt-7 grid grid-cols-2 gap-x-4 gap-y-6 min-[601px]:grid-cols-4 min-[601px]:gap-x-6">
          {portraits.map((p) => (
            <li key={p.id}>
              <figure className="m-0 text-center">
                <div className="aspect-[4/5] overflow-hidden rounded-[2px] bg-muted">
                  {p.photoUrl && <ChampionPhoto url={p.photoUrl} alt="" size="lead" width={320} height={400} sizes="(min-width: 601px) 260px, 45vw" className="size-full object-cover object-top opacity-90 contrast-[1.05] grayscale" />}
                </div>
                <p style={HEADING_FONT} className="mt-3 text-[28px] leading-none text-gold-ink tabular-nums min-[601px]:text-[34px]">{p.year}</p>
                <figcaption className="mt-1 text-[15px] text-ink min-[601px]:text-[17px]">{p.name}</figcaption>
              </figure>
            </li>
          ))}
        </ul>
        {decades.length > 0 && (
          <nav aria-label="State champions by decade" className="mt-6">
            <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm font-medium">
              {decades.map((d) => (
                <li key={d.anchor}>
                  <Link to={`${base}#${d.anchor}`} className="inline-flex min-h-11 min-w-11 items-center justify-center tabular-nums text-ink-muted hover:underline">{d.label}</Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
    </section>
  )
}

/**
 * The lighter honour roll: the same four portraits as cards across the page's width, in their own colors, under a heading
 * with one link to the champions page at its right in place of the nine decade links, and no second year ("From 1915 to
 * today" is left out: the headline's line says it once).
 */
function LighterHonourRoll({ rows }: { rows: readonly ApiChampion[] }) {
  const portraits = honourPortraits(rows)
  if (portraits.length === 0) return null
  return (
    <section aria-labelledby="champions-heading" className={BAND_PAD}>
      <div className={BAND_WIDTH}>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <h2 id="champions-heading" style={HEADING_FONT} className={cn('text-ink', LIGHTER_H2)}>State champions</h2>
          <Link to={navTo('stateChampions')} className="inline-flex min-h-11 items-center text-sm font-semibold text-gold-ink hover:underline">See all state champions <span aria-hidden="true">&nbsp;→</span></Link>
        </div>
        <ul className="mt-3 grid grid-cols-2 gap-3 min-[601px]:mt-6 min-[601px]:grid-cols-4 min-[901px]:gap-[18px]">
          {portraits.map((p) => (
            <li key={p.id} className="overflow-hidden rounded-[10px] border border-hairline bg-surface">
              <figure className="m-0">
                <div className="aspect-[5/6] overflow-hidden bg-muted">
                  {p.photoUrl && <ChampionPhoto url={p.photoUrl} alt="" size="lead" width={320} height={384} sharp sizes="(min-width: 1200px) 267px, (min-width: 601px) 22vw, 45vw" className="size-full object-cover object-top" />}
                </div>
                <div className="px-3 py-3 min-[901px]:px-[18px] min-[901px]:py-4">
                  <p style={HEADING_FONT} className="text-2xl leading-none text-gold-ink tabular-nums">{p.year}</p>
                  <figcaption className="mt-1.5 text-sm font-semibold text-ink min-[901px]:text-base">{p.name}</figcaption>
                </div>
              </figure>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

export function ChampionsBand({ rows, now }: { rows: readonly ApiChampion[]; now?: Date }) {
  if (FEATURES.homeChampionsV2 && lighterOn()) return <LighterHonourRoll rows={rows} />
  return FEATURES.homeChampionsV2 ? <HonourRoll rows={rows} /> : <CurrentChampions rows={rows} now={now} />
}

function CurrentChampions({ rows, now }: { rows: readonly ApiChampion[]; now?: Date }) {
  const current = currentChampions(rows)
  if (current.length === 0 || !championsFresh(current, now)) return null
  return (
    <section aria-labelledby="champions-heading" className="border-b border-border px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <ThickThinRule />
        <div className="mt-6 flex items-end justify-between gap-4">
          <h2 id="champions-heading" className="text-xl font-bold text-ink sm:text-2xl">Current champions</h2>
          <Link to="/champions" className="inline-flex items-center gap-1 text-sm font-medium text-ink hover:underline">All champions <ArrowRight aria-hidden="true" className="size-3.5" /></Link>
        </div>
        <ul className="mt-5 grid gap-4 sm:grid-cols-2">
          {current.map((c) => (
            <li key={c.id} className="rounded-xl border border-hairline bg-surface p-5">
              <div className="min-w-0">
                <p className="text-sm text-ink-muted">{c.year} {c.title}</p>
                <p className="text-lg font-semibold text-ink">{c.champion}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
