// Made-up data for the preview pictures only. Taken out again before review.
const P = ['Avery Sample','Blair Example','Casey S.','Drew Example','Emery Sample','Finley E.','Gray Sample','Harper Example','Indy S.','Jules Example','Kai Sample','Logan Example','Marlow S.','Noel Example','Oakley Sample','Parker Example']
const R = [1912,1874,1760,1752,1688,1604,1571,1540,1498,1466,1402,1377,1290,1244,1180,1105]
const id = (i: number) => `s${i}`
const day = (n: number) => new Date(Date.now() + n * 86400000).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' })
const sec = (n: string, fee: number, extra = {}) => ({ id: `sec-${n}`, name: n, entryFee: fee, ratingMax: null, ratingMin: null, gradeMin: null, gradeMax: null, rulesSet: true, cap: null, prizeFund: null, fees: { early: null, regular: fee, late: null }, ...extra })
const base = (o: object) => ({
  id: 'sample', name: 'Sample Winter Open', location: 'Baton Rouge, LA', venue: 'Sample Hall', date: day(25), end_date: null, entry_fee: 30, early_deadline: null, early_discount: 0, late_after: null, late_fee: 0,
  sections: [sec('Open', 30, { prizeFund: '$600 based on 40 entries' }), sec('Under 1200', 25, { ratingMax: 1199 })], rounds: 4, max_players: 60, status: 'upcoming', description: 'A made-up one-day event for these pictures. Four rounds, rated by US Chess. Boards and clocks are provided.',
  registration_deadline: null, club_id: null, created_by: null, created_at: '2026-10-01 12:00:00', registration_status: 'open', registration_opens_at: null, registration_closes_at: `${day(23)}T18:00`, is_rated: 1, is_visible: 1,
  round_schedule: [], schedules: [], custom_details: [], time_control: 'G/60;d5', registration_url: null, eligibility: null, organizer: 'Sample Chess Club', pairing_system: 'uscf', accelerated: 0, keep_apart: 'family', report_settings: null, is_state_championship: 0, requires_lca_membership: 1, club_name: null, club_color: null, waitlist_count: 0, ...o,
})
const slots = (d: string) => [['09:30'], ['11:30'], ['13:30'], ['15:30']].map(([time], i) => ({ round: i + 1, date: d, time }))
const g = (round: number, board: number, w: number, b: number | null, result: string) => ({ id: `g${round}-${board}`, tournament_id: 'sample-live', round, board, section: 'Open', white_member_id: id(w), black_member_id: b === null ? null : id(b), result, white_name: P[w], black_name: b === null ? undefined : P[b], white_rating: R[w], black_rating: b === null ? null : R[b] })
const GAMES = [
  g(1, 1, 0, 8, '1-0'), g(1, 2, 9, 1, '0-1'), g(1, 3, 2, 10, '1/2-1/2'), g(1, 4, 11, 3, '0-1'), g(1, 5, 4, 12, '1-0'), g(1, 6, 13, 5, '1-0'), g(1, 7, 6, 14, '1-0'), g(1, 8, 7, null, 'bye-half'),
  g(2, 1, 1, 0, '1/2-1/2'), g(2, 2, 3, 4, '1-0'), g(2, 3, 6, 13, 'pending'), g(2, 4, 10, 7, '0-1'), g(2, 5, 8, 2, 'pending'), g(2, 6, 12, 9, 'pending'), g(2, 7, 5, 11, '1-0'), g(2, 8, 14, null, 'bye'),
]
const S: Array<[number, number, string, number, number, number]> = [[3, 2, '1', 2, 0, 0], [0, 1.5, '2-3', 1, 1, 0], [1, 1.5, '2-3', 1, 1, 0], [7, 1.5, '4', 1, 0, 0], [6, 1, '5', 1, 0, 0], [13, 1, '6', 1, 0, 0], [4, 1, '7', 1, 0, 1], [5, 1, '8', 1, 0, 1], [14, 1, '9', 0, 0, 1], [2, 0.5, '10-11', 0, 1, 0], [10, 0.5, '10-11', 0, 1, 1], [8, 0, '12', 0, 0, 1], [9, 0, '13', 0, 0, 1], [12, 0, '14', 0, 0, 1], [11, 0, '15', 0, 0, 2]]
const standings = S.map(([i, score, placeLabel, wins, draws, losses], n) => ({ member_id: id(i), full_name: P[i], section: 'Open', rating: R[i], score, wins, draws, losses, place: n + 1, placeLabel, tiebreaks: { modifiedMedian: (n * 3) % 4 / 2, solkoff: 1 + (n % 5) / 2, cumulative: score + 1, oppCumulative: 2 + (n % 3) / 2, blacks: n % 2 } }))
const roster = (n: number) => Array.from({ length: n }, (_, i) => ({ member_id: `r${i}`, section: i % 3 === 2 ? 'Under 1200' : 'Open', withdrawn_at: null, full_name: i < 16 ? P[i] : `Player ${i + 1}`, uscf_id: null, uscf_rating: i < 16 ? R[i] : 1000 + i }))
export function sample(which: string): unknown {
  if (which === 'sample-live') return { tournament: base({ id: which, date: day(0), status: 'active', registration_status: 'closed', sections: [sec('Open', 30)], round_schedule: [{ round: 1, date: day(0), time: '00:01' }, { round: 2, date: day(0), time: '00:02' }, { round: 3, date: day(0), time: '23:58' }, { round: 4, date: day(0), time: '23:59' }] }), roster: roster(15), pairings: GAMES, standings, prizes: [], myRegistration: null }
  const full = which === 'sample-full'
  return { tournament: base({ id: which, max_players: full ? 38 : 60, schedules: [{ id: 'm', label: 'Main', timeControl: null, mergeRound: null, rounds: slots(day(25)) }], round_schedule: slots(day(25)) }), roster: roster(38), pairings: [], standings: [], prizes: [], myRegistration: null }
}
