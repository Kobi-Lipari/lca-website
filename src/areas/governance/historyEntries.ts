// src/areas/governance/historyEntries.ts
//
// The dates on the History page, oldest first. Each sentence says only what
// its source says, and links to the page that says it. A clipping is shown
// only from a publication of 1930 or earlier; a later source is linked, or
// quoted in one short sentence. The association founded in 1909 and the one
// organized in 1947 are two entries, and nothing here joins them: no source
// found says that one became the other.
//
// The year by year champions are the State champions page's, not this one's.
import { FOUNDING_CLIPPING_ID, FOUNDING_NOTICE_HREF } from '@/lib/foundingNotice'
import type { HistoryItem } from '@/areas/governance/aboutHistory'

export interface HistorySource {
  /** The publication and its date. */
  name: string
  /** A page of a scan, or an address of this site. */
  href: string
}

export interface HistoryClipping extends HistorySource {
  /** The picture's file in public/press, and its size. */
  file: string
  width: number
  height: number
  /** What the clipping says, for someone who cannot see it. */
  words: string
  /** The figure's own address on the page. */
  id?: string
}

export interface HistoryEntry {
  year: number
  /** One short sentence each. */
  says: readonly string[]
  clipping?: HistoryClipping
  sources?: readonly HistorySource[]
}

export interface HistoryPart {
  id: string
  title: string
  entries: readonly HistoryEntry[]
}

const archive = (item: string, leaf: number) => `https://archive.org/details/${item}/page/n${leaf}/mode/1up`
const loc = (paper: string, date: string, sheet: number) => `https://www.loc.gov/resource/${paper}/${date}/ed-1/?sp=${sheet}`
const CHAMPIONS: HistorySource = { name: 'State champions', href: '/champions' }

export const HISTORY_PARTS: readonly HistoryPart[] = [
  {
    id: 'before-1909',
    title: 'Before 1909',
    entries: [
      {
        year: 1838,
        says: ['New Orleans has its first known chess club, says a book printed in 1859. It lasts less than two years.'],
        clipping: {
          file: 'new-orleans-club-1838.webp', width: 1000, height: 279,
          name: 'The Book of the First American Chess Congress, 1859', href: archive('bookoffirstameri00fisk', 423),
          words: 'A regularly organized Chess Club is first known to have existed in New Orleans in 1838, but it had a life of less than two years.',
        },
      },
      {
        year: 1857,
        says: ['A new chess club is founded in New Orleans, with Paul Morphy as president.'],
        clipping: {
          file: 'new-orleans-club-1857.webp', width: 1000, height: 235,
          name: 'The Book of the First American Chess Congress, 1859', href: archive('bookoffirstameri00fisk', 426),
          words: 'The present efficient Chess Club of New Orleans was founded in 1857, under the presidency of Mr. Paul Morphy.',
        },
      },
      {
        year: 1865,
        says: ['Paul Morphy is elected president of the New Orleans Chess Club.'],
        clipping: {
          file: 'morphy-president-1865.webp', width: 862, height: 608,
          name: 'Baton Rouge Gazette & Comet, November 18, 1865', href: loc('sn86053661', '1865-11-18', 2),
          words: 'At a special meeting of the New Orleans Chess Club on the 14th inst., an election of officers was held, says the Star, which resulted as follows: For President, Paul Morphy; for Vice President, P. N. Strong; for Secretary, Charles A. Maurian; for Treasurer, A. E. Blackmar.',
        },
      },
      {
        year: 1874,
        says: ['In Vermilionville, now Lafayette, citizens organize a reading room and chess club.'],
        clipping: {
          file: 'reading-room-1874.webp', width: 900, height: 612,
          name: 'Lafayette Advertiser, July 25, 1874', href: loc('sn86079068', '1874-07-25', 2),
          words: 'On Saturday last several citizens met and organized a Joint Stock Association for the purpose of establishing a Reading Room and Chess Club.',
        },
      },
      {
        year: 1880,
        says: ['The New Orleans Chess, Checkers and Whist Club holds its first meeting, over a saloon on Gravier Street. Leon L. Labatt is one of its 27 founders.'],
        clipping: {
          file: 'new-orleans-club-1880.webp', width: 860, height: 93,
          name: 'New Orleans Times-Democrat, July 22, 1884, reprinted in Synopsis of the Chess Openings', href: archive('synopsisofchesso00cook', 265),
          words: 'On Thursday, July 21, 1880, or just four years ago yesterday, the intended Club held its first informal meeting over Eugene Krost’s saloon, 128 Gravier street.',
        },
      },
      {
        year: 1886,
        says: ['The world championship match between Steinitz and Zukertort comes to the New Orleans club.'],
        clipping: {
          file: 'championship-match-1886.webp', width: 1000, height: 374,
          name: 'British Chess Magazine, 1886', href: archive('britishchessmag00unkngoog', 152),
          words: 'The Chess Championship. From the New Orleans Times-Democrat, Feb. 28th, 1886. Preparations for the great match at the local club were pushed actively throughout the past week by the special managing committee.',
        },
      },
      {
        year: 1888,
        says: ['Harper’s magazine puts the New Orleans Chess Club first in membership, with 700 members.'],
        clipping: {
          file: 'club-of-700-1888.webp', width: 900, height: 290,
          name: 'Harper’s New Monthly Magazine, March 1888', href: archive('sim_harpers-magazine_1888-03_76_454', 131),
          words: 'As to chess clubs, New Orleans, in point of numbers of membership, as befits the birthplace of Morphy, leads the van. The New Orleans Chess Club has 700 members. The Manhattan Chess Club of New York follows with 200.',
        },
      },
      {
        year: 1897,
        says: ['Three players from the Scott Chess Club go to Lafayette and win.'],
        clipping: {
          file: 'scott-chess-club-1897.webp', width: 915, height: 381,
          name: 'Lafayette Gazette, June 26, 1897', href: loc('sn88064111', '1897-06-26', 1),
          words: 'J. T. Mulkern, T. R. Simmons and Leo Judice went to Lafayette last Monday night, representing the Scott Chess Club. They returned home as champions, having defeated Lafayette players. Scott is always in the lead.',
        },
      },
      {
        year: 1901,
        says: ['New Orleans plays the Mississippi State Chess Association by telegraph. New Orleans wins 6, loses 1 and draws 2.'],
        clipping: {
          file: 'telegraph-match-1901.webp', width: 1000, height: 580,
          name: 'Chicago Tribune, July 21, 1901', href: archive('per_chicago-daily-tribune_1901-07-21_60_202', 18),
          words: 'Telegraphic Chess Match. On Thursday evening the Mississippi State Chess association played a nine-board telegraphic match with the strong New Orleans Chess, Checker, and Whist club. The score was: New Orleans, 6; Mississippi, 1; drawn, 2.',
        },
      },
    ],
  },
  {
    id: 'from-1909',
    title: '1909 to 1945',
    entries: [
      {
        year: 1909,
        says: ['The Louisiana State Chess Association is organized in New Orleans on December 18. Judge Labatt is elected president.'],
        clipping: {
          id: FOUNDING_CLIPPING_ID,
          file: 'founding-notice-1910.webp', width: 900, height: 282,
          name: 'Chicago Sunday Tribune, January 2, 1910', href: FOUNDING_NOTICE_HREF,
          words: 'Chess Notes: The Louisiana State Chess association was organized Dec. 18 at New Orleans. Judge L. C. Labatt and H. M. McGuire were elected president and secretary respectively.',
        },
      },
      {
        year: 1913,
        says: ['Frank Marshall, the American champion, visits the Lafayette Chess Club. Taking on many players at a time, he wins 23 games, loses 1 and draws 2.'],
        clipping: {
          file: 'marshall-lafayette-1913.webp', width: 700, height: 726,
          name: 'Lafayette Advertiser, March 28, 1913', href: loc('sn86079068', '1913-03-28', 4),
          words: 'Chess Champion Plays Series of Games With Local Club Members. Frank J. Marshall, American chess champion, was at the Lafayette Chess Club Monday. In the simultaneous game the American champion played twenty-six games, winning twenty-three, losing one and drawing two.',
        },
      },
      {
        year: 1915,
        says: ['Lafayette hosts the first annual state championship, August 23 to 26. James McConnell Jr. of New Orleans wins all 16 of his games.'],
        clipping: {
          file: 'first-championship-1915.webp', width: 700, height: 396,
          name: 'Donaldsonville Chief, August 21, 1915', href: loc('sn85034248', '1915-08-21', 1),
          words: 'Chess Tournament. State’s Leading Players to Compete at Lafayette, Aug. 23-26. Prominent chess players of the state have accepted the invitation of the Century Club of Lafayette to hold their first annual championship tournament in that city for four days beginning Monday, Aug. 23.',
        },
        sources: [
          { name: 'Pittsburgh Gazette Times, September 26, 1915', href: archive('per_j-ba04ztb30c_the-gazette-times_1915-09-26', 42) },
          { name: 'British Chess Magazine, October 1915', href: archive('the-british-chess-magazine-volume-35-1915', 388) },
        ],
      },
      {
        year: 1916,
        says: ['The championship is in Lafayette again, on August 14 and 15. J. W. Treen of Baton Rouge wins all nine of his games.'],
        clipping: {
          file: 'state-championship-1916.webp', width: 1000, height: 191,
          name: 'British Chess Magazine, November 1916', href: archive('the-british-chess-magazine-volume-36-1916', 376),
          words: 'The State Championship of Louisiana was held at Lafayette, on August 14th and 15th, and was won by J. W. Treen, chess champion of Mississippi in 1913-4-5, who is now resident at Baton Rouge. He scored 9 out of 9.',
        },
      },
      {
        year: 1917,
        says: ['The association holds its annual meeting and championship in New Orleans. Judge Labatt is champion with seven straight wins.'],
        clipping: {
          file: 'state-championship-1917.webp', width: 830, height: 200,
          name: 'Washington Evening Star, September 9, 1917', href: loc('sn83045462', '1917-09-09', 40),
          words: 'Judge L. L. Labbatt of New Orleans carried off the honors in the recent tournament of the Louisiana State Chess Association with a score of seven straight wins.',
        },
        sources: [
          { name: 'New York Times, August 19, 1917', href: archive('sim_new-york-times_1917-08-19_66_21757_0', 13) },
          { name: 'British Chess Magazine, December 1917', href: archive('the-british-chess-magazine-volume-37-1917', 445) },
        ],
      },
      {
        year: 1921,
        says: ['E. Z. Adams of New Orleans is named a vice president of the new United States Chess Association.'],
        sources: [{ name: 'New York Times, July 11, 1921', href: archive('sim_new-york-times_1921-07-11_70_23179_0', 11) }],
      },
      {
        year: 1928,
        says: ['Judge Labatt dies on January 28.'],
        clipping: {
          file: 'judge-labatt-1928.webp', width: 1000, height: 121,
          name: 'British Chess Magazine, 1928', href: archive('the-british-chess-magazine-volume-48-1928', 245),
          words: 'A very well-known New Orleans player died on January 28th, Judge L. L. La Batt, in his seventy-fifth year. He was a charter member of the New Orleans Chess, Checker and Whist Club.',
        },
      },
      {
        year: 1932,
        says: ['Dr. Ernest Riedel is “holder of both city and state championships.”'],
        sources: [{ name: 'Journal of the American Association of University Women, October 1932', href: archive('sim_outlook_1932-10_26_1', 31) }],
      },
      {
        year: 1934,
        says: ['The YMCA club in Baton Rouge plays a match of four games with a club in Toronto.'],
        sources: [{ name: 'Chess Review, May 1934', href: archive('ChessReview1934', 87) }],
      },
      {
        year: 1937,
        says: ['A. M. Lockett Jr. wins the state championship after a playoff with Hugh N. Evans.'],
        sources: [{ name: 'Chess Review, December 1937', href: archive('ChessReview1937', 308) }],
      },
      {
        year: 1943,
        says: ['A tournament in Monroe offers its winner the right to challenge the New Orleans champion for the state title. The paper says New Orleans champions “heretofore have laid claim to the state championship.”'],
        sources: [{ name: 'Monroe Morning World, June 27, 1943', href: archive('monroe-morning-world-1943-06-27', 1) }],
      },
    ],
  },
  {
    id: 'from-1946',
    title: '1946 to today',
    entries: [
      {
        year: 1946,
        says: [
          'The Twin City Chess Club forms in Monroe in March.',
          'Cecil K. Collins of Shreveport is state champion, in what Chess Life later calls “the first event.”',
        ],
        sources: [
          { name: 'Monroe Morning World, March 24, 1946', href: archive('monroe-morning-world-1946-03-24', 4) },
          { name: 'Chess Life, August 20, 1947', href: archive('ChessLife1947', 60) },
          { name: 'Chess Life, September 20, 1951', href: archive('ChessLife1951', 76) },
        ],
      },
      {
        year: 1947,
        says: [
          'Organized again: the Louisiana State Chess Federation is formally organized on July 6. A. Wyatt Jones of Shreveport is president.',
          'By November, Chess Life lists him as president of the Louisiana State Chess Association.',
        ],
        sources: [
          { name: 'Chess Life, August 20, 1947', href: archive('ChessLife1947', 60) },
          { name: 'Chess Life, November 20, 1947', href: archive('ChessLife1947', 85) },
        ],
      },
      {
        year: 1950,
        says: ['W. Frank Gladney of Baton Rouge, the association’s president, wins the state championship.'],
        sources: [{ name: 'Chess Life, August 5, 1950', href: archive('ChessLife1950', 60) }],
      },
      {
        year: 1951,
        says: ['The Crescent City Chess Club in New Orleans is organized again. It meets on Fridays at the YMCA on Lee Circle.'],
        sources: [{ name: 'Chess Life, December 20, 1951', href: archive('ChessLife1951', 106) }],
      },
      {
        year: 1953,
        says: ['The “8th Annual LCA State Championship” is announced for the YMCA in Baton Rouge.'],
        sources: [{ name: 'Chess Review, August 1953', href: archive('ChessReview1953', 260) }],
      },
      {
        year: 1954,
        says: ['Fred Cummings of New Orleans wins the state championship in Natchitoches.'],
        sources: [
          { name: 'Chess Review, October 1954', href: archive('ChessReview1954', 329) },
          { name: 'Chess Review, December 1954', href: archive('ChessReview1954', 402) },
        ],
      },
      {
        year: 1956,
        says: ['Irene Vines wins the state championship, “being the second woman in the history of United States Chess ever to become a state champion.”'],
        sources: [{ name: 'Daily Worker, December 24, 1956', href: archive('per_daily-worker_1956-12-24_33_256', 6) }],
      },
      {
        year: 1959,
        says: ['Three players tie in the “fourteenth annual LCA title tourney.” A. L. McAuley is champion on tiebreak.'],
        sources: [{ name: 'Chess Review, November 1959', href: archive('ChessReview1959', 365) }],
      },
      {
        year: 1961,
        says: ['The chess club at LSU in New Orleans, now UNO, beats the New Orleans Chess Club, 5½ to 4½.'],
        sources: [{ name: 'The Driftwood, April 28, 1961', href: archive('1-uno-driftwood-1961-apr-28-the-driftwood', 3) }],
      },
      {
        year: 1967,
        says: ['LSU in New Orleans beats LSU, 5 to 0.'],
        sources: [{ name: 'The Driftwood, December 8, 1967', href: archive('1-uno-driftwood-1967-dec-08-the-driftwood', 7) }],
      },
      {
        year: 1970,
        says: ['A. L. McAuley begins a run of three state titles in a row.'],
        sources: [CHAMPIONS],
      },
      {
        year: 1974,
        says: ['McNeese State beats Northwestern State, 9 to 3, in Lake Charles.'],
        sources: [{ name: 'Current Sauce, February 5, 1974', href: archive('CURRENTSAUCE19731974_NSULA', 94) }],
      },
      {
        year: 1977,
        says: ['Northwestern State beats the Shreveport Chess Team, 5½ to 2½, at the Shreveport YMCA.'],
        sources: [{ name: 'Current Sauce, March 1977', href: archive('CURRENTSAUCE19761977_NSULA', 102) }],
      },
      {
        year: 1986,
        says: ['Mark Diesen begins a run of three state titles in a row.'],
        sources: [CHAMPIONS],
      },
      {
        year: 1998,
        says: ['John D. Bick begins a run of six state titles in a row.'],
        sources: [CHAMPIONS],
      },
    ],
  },
]

/**
 * The parts with the dates worked out from the champion rows put in: a year
 * already here takes the sentence at its end, and any other year is a date of
 * its own in the last part. With no rows the parts are as written.
 */
export function withChampionDates(items: readonly HistoryItem[], parts: readonly HistoryPart[] = HISTORY_PARTS): readonly HistoryPart[] {
  const last = parts.length - 1
  return parts.map((part, i) => {
    const here = new Map(items.map((item) => [item.year, item.text]))
    const entries = part.entries.map((entry) => {
      const text = here.get(entry.year)
      return text ? { ...entry, says: [...entry.says, text] } : entry
    })
    if (i < last) return { ...part, entries }
    const known = new Set(parts.flatMap((p) => p.entries.map((entry) => entry.year)))
    const own = items.filter((item) => !known.has(item.year)).map((item) => ({ year: item.year, says: [item.text], sources: [CHAMPIONS] }))
    return { ...part, entries: [...entries, ...own].sort((a, b) => a.year - b.year) }
  })
}
