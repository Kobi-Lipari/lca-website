// src/areas/governance/historyShortLines.ts
//
// The one line each year shows while it is folded on The longer history
// (/history/longer). Edit the words here. A line only shortens what the year's
// own sentences say (src/areas/governance/historyEntries.ts) and adds nothing.

export const SHORT_LINES: Readonly<Record<number, string>> = {
  1838: 'New Orleans has its first known chess club',
  1845: 'Rousseau and Stanley play a match in New Orleans',
  1857: 'A new chess club, with Paul Morphy as president',
  1858: 'The New Orleans club challenges Howard Staunton',
  1865: 'Paul Morphy is elected president of the club',
  1874: 'A reading room and chess club in what is now Lafayette',
  1879: 'A game of living chess on a New Orleans stage',
  1880: 'The Chess, Checkers and Whist Club first meets',
  1886: 'A world championship match comes to the New Orleans club',
  1888: 'Harper’s puts the New Orleans club first in membership',
  1890: 'Fire destroys the New Orleans club’s rooms and library',
  1892: 'New Orleans plays a New York club by telegraph',
  1897: 'Scott Chess Club players win in Lafayette',
  1899: 'Harry Pillsbury plays 23 club members at once',
  1901: 'New Orleans beats Mississippi in a telegraph match',
  1907: 'World champion Lasker visits the New Orleans club',
  1909: 'Capablanca plays, and the state association is organized',
  1910: 'A committee looks into a three state association',
  1912: 'Lafayette players are invited to organize a club',
  1913: 'Frank Marshall visits the Lafayette Chess Club',
  1915: 'First annual state championship, in Lafayette',
  1916: 'J. W. Treen wins all nine games in Lafayette',
  1917: 'Judge Labatt is champion with seven straight wins',
  1921: 'E. Z. Adams is named a national vice president',
  1928: 'Judge Labatt, elected president in 1909, dies',
  1932: 'Dr. Ernest Riedel holds the city and state titles',
  1934: 'A Baton Rouge club plays a club in Toronto',
  1937: 'A. M. Lockett Jr. wins the title after a playoff',
  1939: 'A Monroe paper remembers a backyard chess clubhouse',
  1943: 'A Monroe tournament offers a title challenge',
  1946: 'A Monroe club forms, and Cecil K. Collins is champion',
  1947: 'Organized again, with A. Wyatt Jones as president',
  1950: 'W. Frank Gladney, the president, wins the title',
  1951: 'The Crescent City Chess Club is organized again',
  1953: 'The 8th Annual LCA State Championship is announced',
  1954: 'The U.S. Open comes to New Orleans; Black players are shut out',
  1955: 'A. L. McAuley wins the title and is elected president',
  1956: 'Irene Vines is the first woman to be state champion',
  1958: 'A. L. McAuley is the first to win two years in a row',
  1959: 'A. L. McAuley wins a three way tie on tiebreak',
  1961: 'LSU in New Orleans beats the New Orleans Chess Club',
  1963: 'Glenn Ruiz beats the state champion',
  1964: 'Bobby Fischer plays 75 people at once',
  1967: 'LSU in New Orleans beats LSU, 5 to 0',
  1970: 'A. L. McAuley begins a run of three state titles',
  1972: 'A. L. McAuley wins his ninth state title',
  1974: 'McNeese State beats Northwestern State',
  1977: 'The US Chess yearbook lists the association as state chapter',
  1986: 'Mark Diesen begins a run of three state titles',
  1998: 'John D. Bick begins a run of six state titles',
  2016: 'The U.S. Senior Open and a college championship are played',
  2022: 'Adriana Schneider is elected president',
  2023: 'The first Tulane Quick tournament draws 100 players',
  2025: 'Hikaru Nakamura wins all seven games at the championship',
}

/**
 * The line for a year that only the champion rows give, by how its sentence
 * (src/areas/governance/aboutHistory.ts) begins.
 */
const CHAMPION_LINES: readonly (readonly [string, string])[] = [
  ['Our story starts', 'The first state champion on file'],
  ['The first state champion', 'The first state champion on file'],
  ['From here on', 'A champion on file every year from here on'],
  ['Young players', 'Young players join the honor roll'],
  ['And the honor roll', 'The newest state champion'],
]

export function shortLine(year: number, says: readonly string[]): string {
  return SHORT_LINES[year] ?? CHAMPION_LINES.find(([start]) => says[0].startsWith(start))?.[1] ?? says[0]
}
