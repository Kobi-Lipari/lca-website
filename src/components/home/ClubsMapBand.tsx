// src/components/home/ClubsMapBand.tsx
//
// The Clubs band (spec 5.7): Louisiana drawn in the rook outline with a gold
// dot and label for eight towns, and beside it the "CLUBS" label, the heading
// with the live club count, five region rows and the Open the club map
// button. On a phone the map sits above the list. The count and the towns of
// each region come from the club list; the band asks for the list itself
// unless the page hands it one.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { getClubs, type ApiClubListItem } from '@/areas/clubs/api'
import { ACTION_SIZE } from '@/lib/brand'
import { BAND_PAD, BAND_WIDTH, CAPS_LABEL, HEADING_FONT } from '@/components/home/bandsStyle'
import { LcaMark } from '@/components/LcaMark'
import { MAP_PINS, clubsHeading, navTo, regionRows } from '@/components/home/bandsData'

/** The map: decorative paint named once for screen readers, since the region rows beside it say the same in text. */
function RookMap() {
  return (
    <svg viewBox="0 0 100 100" role="img" aria-label={`Map of Louisiana with clubs near ${MAP_PINS.map((p) => p.town).join(', ')}`}
      className="mx-auto block h-auto w-full max-w-[440px] overflow-visible text-ink">
      {/* The outline is LcaMark itself (its path is written once, in LcaMark.tsx), filled with the card colour and edged in ink. */}
      <g className="text-card [&_path]:stroke-ink [&_path]:[stroke-width:0.6]">
        <LcaMark title="" className="size-full" />
      </g>
      {MAP_PINS.map((p) => (
        <g key={p.town} aria-hidden="true">
          <circle cx={p.x} cy={p.y} r={1.9} className="fill-lca-gold stroke-ink" strokeWidth={0.4} />
          <text x={p.lx} y={p.ly} fontSize={3.3} textAnchor={p.anchor} fill="currentColor" style={{ fontFamily: 'var(--font-sans)' }}>{p.town}</text>
        </g>
      ))}
    </svg>
  )
}

export function ClubsMapBand({ clubs }: { clubs?: readonly ApiClubListItem[] | null }) {
  const [loaded, setLoaded] = useState<readonly ApiClubListItem[] | null>(null)
  const own = clubs === undefined
  useEffect(() => {
    if (!own) return
    let live = true
    getClubs().then((list) => { if (live) setLoaded(list) }).catch(() => { if (live) setLoaded(null) })
    return () => { live = false }
  }, [own])
  const list = own ? loaded : clubs
  const rows = regionRows(list)
  return (
    <section aria-labelledby="clubs-band-heading" className={`bg-muted/60 ${BAND_PAD}`}>
      <div className={`${BAND_WIDTH} grid items-center gap-8 min-[901px]:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] min-[901px]:gap-10`}>
        <RookMap />
        <div>
          <p className={CAPS_LABEL}>Clubs</p>
          <h2 id="clubs-band-heading" style={HEADING_FONT} className="mb-4 mt-1.5 text-[23px] text-ink min-[601px]:text-[28px] min-[901px]:text-[34px]">
            {clubsHeading(list ? list.length : null)}
          </h2>
          <ul>
            {rows.map((r) => (
              <li key={r.region} className="border-t border-hairline py-[11px]">
                <span style={HEADING_FONT} className="block text-[18px] text-ink">{r.region}</span>
                <span className="mt-0.5 block text-[15px] text-ink-muted">{r.towns}</span>
              </li>
            ))}
          </ul>
          <Button asChild className={`${ACTION_SIZE} mt-4`}>
            <Link to={navTo('clubMap')}>Open the club map</Link>
          </Button>
        </div>
      </div>
    </section>
  )
}
