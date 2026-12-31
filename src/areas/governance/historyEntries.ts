// src/areas/governance/historyEntries.ts
//
// The dates of the two history pages, oldest first: Our history (/history),
// the association's own story, and The longer history (/history/longer), every
// date found. A date worded the same on both is written once. Each sentence says only what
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
  /** The words of the link to the part at the top of the page, where shorter than its title. */
  short?: string
  entries: readonly HistoryEntry[]
}

const archive = (item: string, leaf: number) => `https://archive.org/details/${item}/page/n${leaf}/mode/1up`
const loc = (paper: string, date: string, sheet: number) => `https://www.loc.gov/resource/${paper}/${date}/ed-1/?sp=${sheet}`
// The scans of Chess Life from 1953 on are on a US Chess file server.
const chessLife = (issue: string, page: number) => `https://uscf1-nyc1.aodhosting.com/CL-AND-CR-ALL/CL-ALL/${issue}.pdf#page=${page}`
const CHAMPIONS: HistorySource = { name: 'State champions', href: '/champions' }

const FOUNDING_CLIPPING: HistoryClipping = {
  id: FOUNDING_CLIPPING_ID,
  file: 'founding-notice-1910.webp', width: 900, height: 282,
  name: 'Chicago Sunday Tribune, January 2, 1910', href: FOUNDING_NOTICE_HREF,
  words: 'Chess Notes: The Louisiana State Chess association was organized Dec. 18 at New Orleans. Judge L. C. Labatt and H. M. McGuire were elected president and secretary respectively.',
}

const Y1917: HistoryEntry = {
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
}

const Y1928: HistoryEntry = {
  year: 1928,
  says: ['Judge Labatt, elected president when the association was organized in 1909, dies on January 28.'],
  clipping: {
    file: 'judge-labatt-1928.webp', width: 1000, height: 121,
    name: 'British Chess Magazine, 1928', href: archive('the-british-chess-magazine-volume-48-1928', 245),
    words: 'A very well-known New Orleans player died on January 28th, Judge L. L. La Batt, in his seventy-fifth year. He was a charter member of the New Orleans Chess, Checker and Whist Club.',
  },
  sources: [
    { name: 'Chicago Sunday Tribune, January 2, 1910', href: FOUNDING_NOTICE_HREF },
  ],
}

const Y1937: HistoryEntry = {
  year: 1937,
  says: ['A. M. Lockett Jr. wins the state championship after a playoff with Hugh N. Evans.'],
  sources: [
    { name: 'Chess Review, December 1937', href: archive('ChessReview1937', 308) },
  ],
}

const Y1943: HistoryEntry = {
  year: 1943,
  says: ['A tournament in Monroe offers its winner the right to challenge the New Orleans champion for the state title. The paper says New Orleans champions “heretofore have laid claim to the state championship.”'],
  sources: [
    { name: 'Monroe Morning World, June 27, 1943', href: archive('monroe-morning-world-1943-06-27', 1) },
  ],
}

const Y1947: HistoryEntry = {
  year: 1947,
  says: [
    'Organized again: the Louisiana State Chess Federation is formally organized on July 6. A. Wyatt Jones of Shreveport is president.',
    'By November, Chess Life lists him as president of the Louisiana State Chess Association.',
  ],
  sources: [
    { name: 'Chess Life, August 20, 1947', href: archive('ChessLife1947', 60) },
    { name: 'Chess Life, November 20, 1947', href: archive('ChessLife1947', 85) },
  ],
}

const Y1950: HistoryEntry = {
  year: 1950,
  says: ['W. Frank Gladney of Baton Rouge, the association’s president, wins the state championship.'],
  sources: [
    { name: 'Chess Life, August 5, 1950', href: archive('ChessLife1950', 60) },
  ],
}

const Y1955: HistoryEntry = {
  year: 1955,
  says: [
    'Irene Vines of New Orleans leads the U.S. Women’s Championship for six rounds and finishes fifth.',
    'A. L. McAuley of New Orleans wins the state championship in Shreveport. He is also elected the association’s president.',
  ],
  sources: [
    { name: 'Chess Life, September 20, 1955, page 1', href: chessLife('1955/1955_09_2', 1) },
    { name: 'Chess Life, September 20, 1955, page 3', href: chessLife('1955/1955_09_2', 3) },
  ],
}

const Y1958: HistoryEntry = {
  year: 1958,
  says: [
    'A. L. McAuley is the first player to win the championship two years in a row. It is the association’s 13th annual tournament.',
    'US Chess votes to hold the U.S. Open only where every member may play, “regardless of color and race.” The 1954 Open in New Orleans is the example given.',
  ],
  sources: [
    { name: 'Chess Life, October 5, 1958', href: chessLife('1958/1958_10_1', 1) },
    { name: 'Chess Life, September 20, 1958', href: chessLife('1958/1958_09_2', 6) },
  ],
}

const Y1964: HistoryEntry = {
  year: 1964,
  says: [
    'Bobby Fischer plays 75 people at once in New Orleans. He wins 70 games, loses 3 and draws 2. One draw goes to Jude Acers, the state champion of 1967.',
    'Richard Schultz wins the state championship for the second year in a row, in a field of 51.',
  ],
  sources: [
    { name: 'John Donaldson, A Legend on the Road, 2005', href: 'https://cdn.shopify.com/s/files/1/0478/2876/2775/files/legend-on-the-road-fischer-excerpt.pdf' },
    { name: 'Chess Life, April 2024', href: 'https://new.uschess.org/sites/default/files/media/documents/cl_04-2024_jude_final.pdf#page=2' },
    { name: 'Chess Life, October 1964', href: chessLife('1964/1964_10', 12) },
    CHAMPIONS,
  ],
}

const Y1972: HistoryEntry = {
  year: 1972,
  says: ['A. L. McAuley wins his ninth state title, the most of any champion on our list.'],
  sources: [
    CHAMPIONS,
  ],
}

const Y1985: HistoryEntry = {
  year: 1985,
  says: ['David Pierson founds the Louisiana Scholastic Chess League.'],
  sources: [
    { name: 'Chess Life Online, November 25, 2006', href: 'https://www.uschess.org/content/view/6333' },
  ],
}

const Y1998: HistoryEntry = {
  year: 1998,
  says: ['John D. Bick begins a run of six state titles in a row, the longest on our list.'],
  sources: [
    CHAMPIONS,
  ],
}

const Y2005: HistoryEntry = {
  year: 2005,
  says: ['Hurricane Katrina floods New Orleans, and 12,000 chess sets with it. Chess Life Online calls 2005 to 2006 “the missing year” for scholastic chess there. The city’s school league plays again the next spring.'],
  sources: [
    { name: 'Chess Life Online, November 25, 2006', href: 'https://www.uschess.org/content/view/6333' },
  ],
}

const Y2025: HistoryEntry = {
  year: 2025,
  says: ['Hikaru Nakamura, then number two in the world, wins all seven of his games at the state championship at Loyola University. The state title goes to Nicholas Matta, the best placed Louisiana player.'],
  sources: [
    { name: 'Chess.com, September 2025', href: 'https://www.chess.com/news/view/nakamura-wins-louisiana-state-championship-candidates' },
    { name: 'ChessBase, September 11, 2025', href: 'https://en.chessbase.com/post/nakamura-louisiana-iowa-chess-ch-2025' },
  ],
}

/** The opening of Our history. "We have found no report" is about the search: change it the day something turns up. */
export const HISTORY_INTRO: readonly string[] = [
  'Chess players organized a state association in New Orleans on December 18, 1909. The first annual state championship was held in Lafayette in 1915. We have found no report of a state association from 1918 to 1945.',
  'In July 1947 a state chess body was organized again, with A. Wyatt Jones of Shreveport as president. We have a state champion on our list for every year since 1946.',
]

/** Our history's parts. */
export const HISTORY_PARTS: readonly HistoryPart[] = [
  {
    id: 'from-1909',
    short: '1909 to 1917',
    title: 'The early years, 1909 to 1917',
    entries: [
      {
        year: 1909,
        says: ['The Louisiana State Chess Association is organized in New Orleans on December 18. Judge Labatt is elected president.'],
        clipping: FOUNDING_CLIPPING,
      },
      {
        year: 1915,
        says: [
          'Lafayette hosts the first annual state championship, August 23 to 26. James McConnell Jr. of New Orleans wins all 16 of his games.',
          'The association elects Judge Labatt president, with vice presidents from Baton Rouge and Lafayette.',
        ],
        clipping: {
          file: 'officers-elected-1915.webp', width: 700, height: 704,
          name: 'Pittsburgh Gazette Times, September 26, 1915', href: archive('per_j-ba04ztb30c_the-gazette-times_1915-09-26', 42),
          words: 'Louisiana Chess Tournament. The first annual tournament of the Louisiana Chess Association held at Lafayette, La., August 23 to 26, was won by James McConnell, Jr., who won 16 straight games. The State Association completed its organization with the election of Judge Labatt as president, W. W. Bynum of Baton Rouge, first vice president; Dr. E. L. Stevens of Lafayette, second vice president, and Dr. W. H. McGuire of New Orleans, secretary and treasurer.',
        },
        sources: [
          { name: 'British Chess Magazine, October 1915', href: archive('the-british-chess-magazine-volume-35-1915', 388) },
        ],
      },
      Y1917,
    ],
  },
  {
    id: 'from-1918',
    short: '1918 to 1945',
    title: 'The state title, 1918 to 1945',
    entries: [
      Y1928,
      Y1937,
      Y1943,
    ],
  },
  {
    id: 'from-1946',
    short: '1946 to 1959',
    title: 'Organized again, 1946 to 1959',
    entries: [
      {
        year: 1946,
        says: ['Cecil K. Collins of Shreveport is state champion, in what Chess Life later calls “the first event.”'],
        sources: [
          { name: 'Chess Life, August 20, 1947', href: archive('ChessLife1947', 60) },
          { name: 'Chess Life, September 20, 1951', href: archive('ChessLife1951', 76) },
        ],
      },
      Y1947,
      Y1950,
      {
        year: 1954,
        says: [
          'The U.S. Open comes to New Orleans in August, sponsored by the association and US Chess. Chess Life says the plans had expected Black players to take part. New state segregation laws make that illegal, and they are shut out.',
          'At the annual meeting, Otto Claitor of Baton Rouge is elected president. Fred Cummings of New Orleans wins the state championship in Natchitoches.',
        ],
        sources: [
          { name: 'Chess Review, April 1954', href: archive('ChessReview1954', 113) },
          { name: 'Chess Life, August 20, 1954', href: chessLife('1954/1954_08_2', 4) },
          { name: 'Chess Life, September 20, 1954', href: chessLife('1954/1954_09_2', 1) },
        ],
      },
      Y1955,
      {
        year: 1956,
        says: ['Irene Vines becomes “the first woman to be champion of Louisiana and the second woman to hold a state title in the USA.” She goes undefeated in a field of 47.'],
        sources: [
          { name: 'Chess Life, October 5, 1956', href: chessLife('1956/1956_10_1', 2) },
        ],
      },
      Y1958,
    ],
  },
  {
    id: 'from-1960',
    title: '1960 to today',
    entries: [
      Y1964,
      Y1972,
      {
        year: 1977,
        says: ['The US Chess yearbook lists the association as its state chapter. The Louisiana Chess Association Bulletin is among the chess magazines it names.'],
        sources: [
          { name: 'US Chess Yearbook, 1977, pages 13 and 16', href: 'https://new.uschess.org/sites/default/files/media/documents/1977-yearbook.pdf' },
        ],
      },
      Y1985,
      Y1998,
      Y2005,
      Y2025,
    ],
  },
]

/** The longer history's parts: every date of Our history and the rest. */
export const LONGER_PARTS: readonly HistoryPart[] = [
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
        year: 1845,
        says: ['Rousseau and Stanley play a match in New Orleans. The first to win 15 games is the winner.'],
        sources: [
          { name: 'Spirit of the Times, December 20, 1845', href: archive('sim_spirit-of-the-times_1845-12-20_15_43', 11) },
        ],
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
        year: 1858,
        says: ['The New Orleans club challenges Howard Staunton of England to come and play Paul Morphy for $5,000 a side.'],
        sources: [
          { name: 'Pointe Coupee Democrat, March 27, 1858', href: loc('sn86053686', '1858-03-27', 2) },
        ],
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
        year: 1879,
        says: ['Leon L. Labatt plays a game of living chess on a New Orleans stage, with people as the pieces.'],
        sources: [
          { name: 'New Orleans Daily Democrat, May 10, 1879', href: loc('sn83026413', '1879-05-10', 8) },
        ],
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
        year: 1890,
        says: ['Fire destroys the New Orleans club’s rooms and its library in January.'],
        clipping: {
          file: 'club-fire-1890.webp', width: 1000, height: 183,
          name: 'The Spectator, January 30, 1890', href: archive('sim_spectator-an-american-review-of-insurance_1890-01-30_44_5', 12),
          words: 'The building containing the quarters of the New Orleans Chess, Checker and Whist Club was the scene of a large fire early on the morning of January 22. The entire paraphernalia of the club, including its valuable library, was destroyed. The total loss by the fire is estimated at $125,000. It is thought that the insurance will not reach more than $75,000.',
        },
      },
      {
        year: 1892,
        says: ['New Orleans plays the Manhattan Chess Club of New York by telegraph. A British magazine says such a team match is “unparalleled in chess history.”'],
        sources: [
          { name: 'British Chess Magazine, 1892', href: archive('the-british-chess-magazine-volume-12-1892', 218) },
        ],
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
        year: 1899,
        says: ['Harry Pillsbury plays 23 members of the New Orleans club at once. He wins 20 games, loses 1 and draws 2.'],
        sources: [
          { name: 'Banner-Democrat, March 4, 1899', href: loc('sn88064237', '1899-03-04', 2) },
        ],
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
      {
        year: 1907,
        says: ['World champion Emanuel Lasker spends a week at the New Orleans Chess Club in June and lectures there.'],
        clipping: {
          file: 'lasker-visit-1907.webp', width: 1000, height: 254,
          name: 'British Chess Magazine, 1907', href: archive('the-british-chess-magazine-volume-27-1907', 437),
          words: 'The New Orleans Times-Democrat of June 23rd reports in its chess column of that date a most interesting account of a professional engagement which Doctor Lasker fulfilled at the New Orleans Chess Club during the week ending June 22nd. On Tuesday, June 18th, Doctor Lasker lectured before an assemblage of representative chess-players, and for more than an hour held the closest attention of his audience as he fluently expounded the Principles of Chess.',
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
        says: [
          'José Raúl Capablanca plays 46 games against ten of the city’s best in February and wins all but two. Judge Labatt draws one.',
          'The Louisiana State Chess Association is organized in New Orleans on December 18. Judge Labatt is elected president.',
        ],
        clipping: FOUNDING_CLIPPING,
        sources: [
          { name: 'The Sun, New York, February 25, 1909', href: loc('sn83030272', '1909-02-25', 8) },
        ],
      },
      {
        year: 1910,
        says: ['Players from three states name a committee to look into a chess association for Louisiana, Mississippi and Alabama.'],
        sources: [
          { name: 'Brandon News, July 21, 1910', href: loc('sn86074053', '1910-07-21', 7) },
        ],
      },
      {
        year: 1912,
        says: ['Lafayette players are invited to a meeting on February 19 to organize a chess club.'],
        sources: [
          { name: 'Lafayette Advertiser, February 16, 1912', href: loc('sn86079068', '1912-02-16', 1) },
        ],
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
        says: ['Lafayette hosts the first annual state championship, August 23 to 26. James McConnell Jr. of New Orleans wins all 16 of his games.', 'The association elects Judge Labatt president, with vice presidents from Baton Rouge and Lafayette.'],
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
      Y1917,
      {
        year: 1921,
        says: ['E. Z. Adams of New Orleans is named a vice president of the new United States Chess Association.'],
        sources: [{ name: 'New York Times, July 11, 1921', href: archive('sim_new-york-times_1921-07-11_70_23179_0', 11) }],
      },
      Y1928,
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
      Y1937,
      {
        year: 1939,
        says: ['A Monroe paper remembers Thomas Flournoy, who built a chess clubhouse behind his home so he and his friends could play undisturbed.'],
        sources: [
          { name: 'Monroe Morning World, January 29, 1939', href: archive('monroe-morning-world-1939-01-29', 15) },
        ],
      },
      Y1943,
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
      Y1947,
      Y1950,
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
        says: [
          'The U.S. Open comes to New Orleans in August, sponsored by the association and US Chess. Chess Life says the plans had expected Black players to take part. New state segregation laws make that illegal, and they are shut out.',
          'At the annual meeting, Otto Claitor of Baton Rouge is elected president. Fred Cummings of New Orleans wins the state championship in Natchitoches.',
        ],
        sources: [
          { name: 'Chess Review, April 1954', href: archive('ChessReview1954', 113) },
          { name: 'Chess Life, August 20, 1954', href: chessLife('1954/1954_08_2', 4) },
          { name: 'Chess Life, September 20, 1954', href: chessLife('1954/1954_09_2', 1) },
          { name: 'Chess Review, October 1954', href: archive('ChessReview1954', 329) },
          { name: 'Chess Review, December 1954', href: archive('ChessReview1954', 402) },
        ],
      },
      Y1955,
      {
        year: 1956,
        says: ['Irene Vines becomes “the first woman to be champion of Louisiana and the second woman to hold a state title in the USA.” She goes undefeated in a field of 47.'],
        sources: [
          { name: 'Chess Life, October 5, 1956', href: chessLife('1956/1956_10_1', 2) },
          { name: 'Daily Worker, December 24, 1956', href: archive('per_daily-worker_1956-12-24_33_256', 6) },
        ],
      },
      Y1958,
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
        year: 1963,
        says: ['Glenn Ruiz of LSU in New Orleans beats the state champion, Frank RePass, in a three hour game on May 1.'],
        sources: [
          { name: 'The Driftwood, May 16, 1963', href: archive('1-uno-driftwood-1963-may-16-the-driftwood', 3) },
        ],
      },
      Y1964,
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
      Y1972,
      {
        year: 1974,
        says: ['McNeese State beats Northwestern State, 9 to 3, in Lake Charles.'],
        sources: [{ name: 'Current Sauce, February 5, 1974', href: archive('CURRENTSAUCE19731974_NSULA', 94) }],
      },
      {
        year: 1977,
        says: ['Northwestern State beats the Shreveport Chess Team, 5½ to 2½, at the Shreveport YMCA.', 'The US Chess yearbook lists the association as its state chapter. The Louisiana Chess Association Bulletin is among the chess magazines it names.'],
        sources: [{ name: 'Current Sauce, March 1977', href: archive('CURRENTSAUCE19761977_NSULA', 102) }, { name: 'US Chess Yearbook, 1977, pages 13 and 16', href: 'https://new.uschess.org/sites/default/files/media/documents/1977-yearbook.pdf' }],
      },
      Y1985,
      {
        year: 1986,
        says: ['Mark Diesen begins a run of three state titles in a row.'],
        sources: [CHAMPIONS],
      },
      Y1998,
      Y2005,
      {
        year: 2016,
        says: [
          'The U.S. Senior Open is played in New Orleans in June.',
          'College teams from 33 universities play the Pan-American championship in Kenner in December.',
        ],
        sources: [
          { name: 'US Chess, June 24, 2016', href: 'https://new.uschess.org/news/stoyko-and-ginsburg-are-us-senior-co-champs' },
          { name: 'Chess.com, January 2017', href: 'https://www.chess.com/news/view/webster-doubles-up-at-pan-ams-8306' },
        ],
      },
      {
        year: 2022,
        says: ['Adriana Schneider is elected president of the association on September 4.'],
        sources: [
          { name: 'LCA update, September 29, 2022', href: 'https://groups.google.com/g/louisiana-chess-association/c/9FY_h-CHKYs' },
        ],
      },
      {
        year: 2023,
        says: ['The first Tulane Quick tournament draws 100 players on October 14.'],
        sources: [
          { name: 'Tulane Hullabaloo, October 18, 2023', href: 'https://tulanehullabaloo.com/64423/news/good-knight-for-chess-tulane-hosts-tournament/' },
        ],
      },
      Y2025,
    ],
  },
]

// Show 1909 and 1915 apart from 1947 on: no source found joins them.
// The year is the year of election or of the report. None found for 1956 to about 2008.
export const PRESIDENTS: readonly { year: number; name: string; home?: string; source: HistorySource }[] = [
  { year: 1909, name: 'Judge L. L. Labatt', home: 'New Orleans', source: { name: 'Chicago Sunday Tribune, January 2, 1910', href: FOUNDING_NOTICE_HREF } },
  { year: 1915, name: 'Judge L. L. Labatt', home: 'New Orleans', source: { name: 'Pittsburgh Gazette Times, September 26, 1915', href: archive('per_j-ba04ztb30c_the-gazette-times_1915-09-26', 42) } },
  { year: 1947, name: 'A. Wyatt Jones', home: 'Shreveport', source: { name: 'Chess Life, August 20, 1947', href: archive('ChessLife1947', 60) } },
  { year: 1948, name: 'James S. Noel', home: 'Shreveport', source: { name: 'Chess Life, November 20, 1948', href: archive('ChessLife1948', 94) } },
  { year: 1949, name: 'W. Frank Gladney', home: 'Baton Rouge', source: { name: 'Chess Life, July 20, 1949', href: archive('ChessLife1949', 54) } },
  { year: 1950, name: 'Woodrow W. Crew', home: 'Shreveport', source: { name: 'Chess Life, August 5, 1950', href: archive('ChessLife1950', 60) } },
  { year: 1951, name: 'A. Wyatt Jones', home: 'Shreveport', source: { name: 'Chess Life, September 20, 1951', href: archive('ChessLife1951', 76) } },
  { year: 1952, name: 'Newton Grant', home: 'Thibodaux', source: { name: 'Chess Life, September 20, 1952', href: archive('ChessLife1952', 76) } },
  { year: 1953, name: 'Dr. Eugene P. Watson', home: 'Natchitoches', source: { name: 'Current Sauce, September 1953', href: archive('CURRENTSAUCE19531954_NSULA', 4) } },
  { year: 1954, name: 'Otto Claitor', home: 'Baton Rouge', source: { name: 'Chess Life, September 20, 1954', href: chessLife('1954/1954_09_2', 1) } },
  { year: 1955, name: 'A. L. McAuley', home: 'New Orleans', source: { name: 'Chess Life, September 20, 1955', href: chessLife('1955/1955_09_2', 3) } },
  { year: 2022, name: 'Adriana Schneider', source: { name: 'LCA update, September 29, 2022', href: 'https://groups.google.com/g/louisiana-chess-association/c/9FY_h-CHKYs' } },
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
