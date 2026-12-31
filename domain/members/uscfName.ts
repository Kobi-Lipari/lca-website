// domain/members/uscfName.ts
//
// Whether a member's name and the name US Chess has for their ID are the same person's, as far as names can say. Made to
// let the usual differences through: the order of the names, middle names and initials, "Jr." and the like, accents, a
// hyphen or a space, a short form ("Mike" for "Michael") and one wrong letter. Two names pass when a word of one is a word
// of the other and a second word of each goes together as well, so a parent and a child who share a last name do not.
// Pure; it reads no database and calls nothing.

import { PAST_MEMBER_NAME } from './pastMember'

/** Short forms and the names they stand for; a name may be in more than one group. */
const SHORT_FORMS: readonly string[][] = [
  'abigail abby gail', 'abraham abe bram', 'albert al bert', 'alexander alex xander sasha sandy', 'alexandra alex sandra sasha lexi', 'alfred al fred alfie',
  'andrew andy drew', 'andrei andrew andrey', 'anthony tony antonio', 'antoine tony anthony', 'arthur art', 'barbara barb babs', 'benjamin ben benny', 'bernard bernie',
  'bradley brad', 'calvin cal', 'cameron cam', 'catherine katherine kathryn cathy kathy kate katie kat', 'charles charlie chuck chas', 'christine christina chris tina',
  'christopher chris kit topher', 'clifford cliff', 'curtis curt', 'cynthia cindy', 'daniel dan danny', 'david dave davey', 'deborah debbie deb debra', 'dennis denny', 'dmitri dmitry dima',
  'donald don donnie', 'dorothy dot dottie', 'douglas doug', 'edward ed eddie ted ned', 'eleanor ellie nora', 'elizabeth liz beth betty eliza lizzie libby', 'emmanuel manny manuel',
  'eugene gene', 'evgeny eugene yevgeny', 'francis frank fran', 'francisco frank paco pancho', 'franklin frank', 'frederick fred freddy rick', 'gabriel gabe', 'geoffrey geoff jeff', 'gerald gerry jerry',
  'gregory greg', 'guillermo william memo', 'harold hal harry', 'henry hank harry', 'herbert herb bert', 'isaac ike', 'jacob jake', 'jacqueline jackie', 'james jim jimmy jamie', 'janet jan', 'jeffrey jeff',
  'jennifer jen jenny', 'jeremiah jerry jeremy', 'jerome jerry', 'jessica jess jessie', 'john jack johnny jon', 'jonathan jon john johnny', 'jose joseph pepe', 'joseph joe joey', 'joshua josh', 'juan john',
  'judith judy', 'kenneth ken kenny', 'kimberly kim', 'lawrence larry laurence', 'leonard leo len lenny', 'leslie les', 'louis lou louie lewis', 'luis louis', 'margaret maggie meg peggy marge greta',
  'matthew matt', 'melissa missy', 'michael mike mickey mick misha', 'mikhail michael misha', 'miguel michael mike', 'mitchell mitch', 'nathaniel nathan nate nat', 'nicholas nick nicky nicolas nico', 'nikolai nick',
  'norman norm', 'oliver ollie', 'pamela pam', 'patricia pat patty trish tricia', 'patrick pat paddy', 'pedro peter', 'peter pete', 'philip phil phillip', 'rachel rae', 'raphael rafael rafe rafa', 'raymond ray', 'rebecca becky becca',
  'reginald reggie', 'richard rick rich dick ricky richie', 'robert bob rob bobby robbie bert', 'roberto robert', 'rodney rod', 'ronald ron ronnie', 'russell russ rusty', 'samantha sam', 'samuel sam sammy',
  'sergei sergey serge', 'stanley stan', 'stephen steven steve', 'susan sue suzanne susie', 'terrence terry terence', 'theodore ted theo teddy', 'theresa terry tess teresa', 'thomas tom tommy', 'timothy tim timmy',
  'valerie val', 'victor vic', 'victoria vicky tori', 'vincent vince vinny', 'vladimir vlad volodya', 'walter walt wally', 'wesley wes', 'william bill will billy willie liam', 'zachary zach zack',
].map((line) => line.split(' '))

/** Endings and titles that are not part of a name. */
const NOT_NAMES = new Set(['jr', 'sr', 'ii', 'iii', 'iv', '2nd', '3rd', '4th', 'mr', 'mrs', 'ms', 'miss', 'dr', 'rev', 'prof'])

/** A name's words: small letters, no accents, no marks. */
function wordsOf(name: string): string[] {
  return name
    .normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/\u0142/g, 'l').replace(/\u00f8/g, 'o').replace(/\u00df/g, 'ss')
    .replace(/['\u2019.]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w && !NOT_NAMES.has(w))
}

/** The words, and the words with any two or three neighbours written as one ("de la cruz" as "delacruz"). */
function readings(words: string[]): string[][] {
  const all = [words]
  for (const size of [2, 3]) {
    for (let i = 0; i + size <= words.length; i += 1) all.push([...words.slice(0, i), words.slice(i, i + size).join(''), ...words.slice(i + size)])
  }
  return all
}

/** One letter wrong, missing, extra or swapped with its neighbour, in words long enough for that to be a slip. */
function oneSlip(a: string, b: string): boolean {
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i += 1
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  const [long, short] = a.length > b.length ? [a, b] : [b, a]
  return long.slice(i + 1) === short.slice(i)
}

const sameWord = (a: string, b: string) => a.length > 1 && (a === b || oneSlip(a, b))

/** Two words that may be one person's given name: the same, a short form, the start of the other, or its initial. */
function goTogether(a: string, b: string): boolean {
  if (sameWord(a, b)) return true
  const [short, long] = a.length <= b.length ? [a, b] : [b, a]
  if (short.length === 1 || short.length >= 3) if (long.startsWith(short)) return true
  return SHORT_FORMS.some((group) => group.includes(a) && group.includes(b))
}

/**
 * Whether the two names may be one person's. A name of one word is only held to that word, and a name that is no name yet
 * (an account made ahead) is held to nothing.
 */
export function sameNameAsUscf(memberName: string, uscfName: string): boolean {
  if (memberName === PAST_MEMBER_NAME) return true
  const [mine, theirs] = [wordsOf(memberName), wordsOf(uscfName)]
  if (mine.length === 0 || theirs.length === 0) return false
  if ([...mine].sort().join('') === [...theirs].sort().join('')) return true
  return readings(mine).some((a) => readings(theirs).some((b) => {
    if (a.length === 1 || b.length === 1) return a.some((x) => b.some((y) => sameWord(x, y)))
    return a.some((x, i) => b.some((y, j) => sameWord(x, y) && a.some((p, k) => k !== i && b.some((q, l) => l !== j && goTogether(p, q)))))
  }))
}
