// src/components/home/PhoneStrip.tsx
//
// The lighter homepage's strip on a phone: four items, each a large figure and a
// small word, each one link, on the bottom edge of the photo: "Since 1909"
// (to the newspaper notice), the members, the clubs and the state champions.
// From 601 pixels WideStrip is drawn in its place. A figure that is not known keeps its place, unseen
// and unread, so the others do not move when it arrives.
import { Link } from 'react-router-dom'
import { FOUNDING_NOTICE_HREF, FOUNDING_NOTICE_NAME } from '@/lib/foundingNotice'
import { navEntry } from '@/lib/nav'
import { LINE_ON_PHOTO, hairline } from '@/components/home/topStyle'
import { stripFigures, type TrustFigures } from '@/components/home/trustFigures'

const BOX = 'flex min-h-11 min-w-11 flex-col items-center justify-center px-1 py-1.5 leading-tight'
const LINK = `${BOX} rounded-sm focus-visible:outline-offset-[-2px]`

export function PhoneStrip({ figures, cover }: { figures: TrustFigures; cover?: number }) {
  return (
    <div
      data-slot="home-phone-strip"
      data-ring-ground="navy"
      className="relative min-[601px]:hidden"
      style={{ borderTop: hairline(0.14), background: `rgba(13,19,34,${Math.max(0.62, cover ?? 0)})`, backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' }}
    >
      <ul aria-label="The LCA at a glance" className="m-0 flex list-none flex-wrap items-stretch justify-center px-2 py-1">
        {stripFigures(figures).map(({ key, figure, link }) => {
          const href = figure && link ? navEntry(link).href : null
          const number = <b className="text-xl font-bold tabular-nums text-white">{figure ?? '0'}</b>
          const word = <span className="text-xs" style={{ color: LINE_ON_PHOTO }}>{key === 'since' ? 'Since' : key}</span>
          // The founding year reads "Since 1909", so its word comes first; a count reads before its word.
          const body = key === 'since' ? <>{word}{number}</> : <>{number}{word}</>
          return (
            <li key={key} data-figure={key} aria-hidden={figure ? undefined : true} className={figure ? 'flex-1' : 'invisible flex-1'}>
              {!link ? (
                <a href={FOUNDING_NOTICE_HREF} target="_blank" rel="noopener noreferrer" aria-label={FOUNDING_NOTICE_NAME} className={LINK}>{body}</a>
              ) : href ? <Link to={href} className={LINK}>{body}</Link> : <span className={BOX}>{body}</span>}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
