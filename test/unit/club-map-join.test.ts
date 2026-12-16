// test/unit/club-map-join.test.ts
//
// Closed marks that would touch on the Clubs directory's map join into one
// count circle (decision 18, choice 12 of pull request 159), as plain data
// (src/areas/clubs/directoryPins.ts, joinTouching and drawMarks):
// - two touching pins join, and a chain of three joins into one circle;
// - a pin touching a town's circle joins it, the circle counting all its
//   clubs, named "close together" when they share no town;
// - marks that touch none stay apart, and the answer is the same in any
//   order;
// - the joined circle is drawn at the middle of its clubs' points, moved in
//   from the frame's edge and from under All of Louisiana as a mark on its
//   own is, and joins a mark its new place touches;
// - as the map zooms in the circle splits by itself, and zooming out joins it
//   again; before the map has a size nothing is joined; an opened joined
//   circle draws its pins, spread where they touch, and the selected pin is
//   never joined;
// - the same clubs in two list orders, A to Z and nearest, give the same
//   circles and counts;
// - a zoom out is known from a zoom in, and on a zoom out an opened circle
//   whose clubs would join again closes, a town's as well as a joined one.
// Every club and town here is made up.
import { describe, expect, it } from 'vitest'
import {
  CIRCLE_BOX, PIN_BOX, PIN_DRAWN, PIN_GAP, circleHolding, drawMarks, groupName, joinTouching, markId, pinsInOrder, spreadPlaced, stillOpen, zoomedOut,
  type ClosedMark, type MapMark, type MarkFrame, type PinClub,
} from '@/areas/clubs/directoryPins'

const pin = (id: string, x: number, y: number): ClosedMark => ({ id, x, y, clubs: 1 })
const circle = (id: string, x: number, y: number, clubs: number): ClosedMark => ({ id, x, y, circle: true, clubs })

/** All of Louisiana's room in the top left corner, as the maps measure it: 10 pixels in, 126 wide and 44 tall, and PIN_GAP round it. */
const clear = { right: 10 + 126 + PIN_GAP, bottom: 10 + 44 + PIN_GAP }
const PHONE: MarkFrame = { width: 320, height: 224, clear }
/** A frame wide enough for every point the made-up projection gives below, with nothing in its corner. */
const WIDE: MarkFrame = { width: 4000, height: 4000, clear: null }

describe('closed marks that would touch', () => {
  it('join two touching pins into one circle at the middle of their points', () => {
    expect(joinTouching([pin('a', 300, 300), pin('b', 304, 300)])).toEqual([{ ids: ['a', 'b'], x: 302, y: 300 }])
  })

  it('join a chain of three into one circle, though the first and the last do not touch', () => {
    // A pin's box is 26 wide: 26 pixels apart, neighbours touch; 52 apart, the ends do not.
    expect(joinTouching([pin('a', 300, 300), pin('b', 300 + PIN_BOX.width, 300), pin('c', 300 + 2 * PIN_BOX.width, 300)]))
      .toEqual([{ ids: ['a', 'b', 'c'], x: 300 + PIN_BOX.width, y: 300 }])
  })

  it('join a pin touching a town\'s circle, the middle weighed by the clubs each stands for', () => {
    // A circle of three clubs at 300 and one pin at 320: the middle of the four clubs is at 305.
    expect(joinTouching([circle('town', 300, 300, 3), pin('lone', 320, 300)])).toEqual([{ ids: ['lone', 'town'], x: 305, y: 300 }])
  })

  it('leave marks that touch none apart, with no circle', () => {
    expect(joinTouching([pin('a', 100, 100), pin('b', 300, 300), circle('c', 300, 200, 2)])).toEqual([])
    expect(joinTouching([pin('a', 300, 300), pin('b', 300 + PIN_BOX.width + PIN_GAP, 300)])).toEqual([])
  })

  it('give the same answer in any order', () => {
    const marks = [pin('d', 302, 340), pin('a', 300, 300), circle('c', 600, 100, 2), pin('b', 304, 300), pin('e', 610, 110)]
    const one = joinTouching(marks)
    expect(joinTouching([...marks].reverse())).toEqual(one)
    expect(joinTouching([marks[2], marks[4], marks[0], marks[3], marks[1]])).toEqual(one)
    expect(one.map((c) => c.ids)).toEqual([['a', 'b', 'd'], ['c', 'e']])
  })

  it('look again once a circle is drawn at its middle, and join a mark its new place touches', () => {
    // a and b join at (302, 300); c, below them, touches neither pin but touches the circle's box round its point.
    const c = pin('c', 302, 340)
    expect(joinTouching([pin('a', 300, 300), pin('b', 304, 300)]).length).toBe(1)
    const joined = joinTouching([pin('a', 300, 300), pin('b', 304, 300), c])
    expect(joined.map((j) => j.ids)).toEqual([['a', 'b', 'c']])
    expect(joined[0].x).toBeCloseTo((300 + 304 + 302) / 3)
    expect(joined[0].y).toBeCloseTo((300 + 300 + 340) / 3)
  })

  it('move a circle near the frame\'s edge and under All of Louisiana in, as a mark on its own is moved', () => {
    // Under All of Louisiana: the middle (102, 50) is moved down, the shorter way, as spreadPlaced moves one circle there.
    const under = joinTouching([pin('a', 100, 50), pin('b', 104, 50)], PHONE)
    const alone = spreadPlaced([{ id: 'c', opened: null, x: 102, y: 50, circle: true }], PHONE).get('c')!
    expect(under).toEqual([{ ids: ['a', 'b'], ...alone }])
    expect(alone).toEqual({ x: 102, y: clear.bottom + CIRCLE_BOX.height / 2 })
    // At the left edge: the middle (7, 200) is moved in until the circle's box starts at the edge.
    expect(joinTouching([pin('a', 5, 200), pin('b', 9, 200)], PHONE)).toEqual([{ ids: ['a', 'b'], x: CIRCLE_BOX.width / 2, y: 200 }])
    // Inside the frame and clear of All of Louisiana, the circle is drawn on the middle itself.
    expect(joinTouching([pin('a', 200, 150), pin('b', 204, 150)], PHONE)).toEqual([{ ids: ['a', 'b'], x: 202, y: 150 }])
  })

  it('join a mark that a circle moved in from the frame\'s edge, or from under All of Louisiana, still touches, and leave one it does not touch', () => {
    // The box that is pressed is the same size for a pin and for a circle (44 by 44), so a circle moved in from the edge
    // stands where the pins it joined were moved to.
    // At the left edge: a and b, each moved in to 22, join at 7 and are moved in to 22. A pin at 46 touches (24 apart,
    // under 46) and joins; a pin at 70 is 48 apart, 46 or more, and stays out.
    expect(joinTouching([pin('a', 5, 200), pin('b', 9, 200)], PHONE)).toEqual([{ ids: ['a', 'b'], x: 22, y: 200 }])
    expect(joinTouching([pin('a', 5, 200), pin('b', 9, 200), pin('c', 46, 200)], PHONE).map((j) => j.ids)).toEqual([['a', 'b', 'c']])
    expect(joinTouching([pin('a', 5, 200), pin('b', 9, 200), pin('c', 70, 200)], PHONE).map((j) => j.ids)).toEqual([['a', 'b']])
    expect(joinTouching([pin('c', 46, 200)], PHONE)).toEqual([])
    // Under All of Louisiana: a and b join at (102, 50), moved down to (102, 78), the middle of a box that starts below All of Louisiana. A pin at (133, 120) touches (31 across and 4 down) and joins; one at (150, 95) is 48 across and stays out.
    expect(joinTouching([pin('a', 100, 50), pin('b', 104, 50)], PHONE)).toEqual([{ ids: ['a', 'b'], x: 102, y: 78 }])
    expect(joinTouching([pin('a', 100, 50), pin('b', 104, 50), pin('c', 133, 120)], PHONE).map((j) => j.ids)).toEqual([['a', 'b', 'c']])
    expect(joinTouching([pin('a', 100, 50), pin('b', 104, 50), pin('c', 150, 95)], PHONE).map((j) => j.ids)).toEqual([['a', 'b']])
  })
})

const club = (id: string, name: string, city: string, point: [number, number]): PinClub => ({
  id, name, city, statement: 'Tuesdays at 7:00 PM.', point: { latitude: point[0], longitude: point[1] },
})

/** In the list's order: a town of three close together, a lone club beside it in another town, and one far off. */
const PINS = pinsInOrder([
  club('a', 'Example Bishops Club', 'Sample City', [30.0, -91.0]),
  club('b', 'Example Chess Club', 'Sample Town', [30.0, -90.9]),
  club('c', 'Example Knights Club', 'Sample City', [30.01, -91.0]),
  club('d', 'Example Pawns Club', 'Sample City', [30.0, -91.01]),
  club('e', 'Example Rooks Club', 'Sample Village', [31.0, -92.0]),
])

/** A made-up projection: `scale` pixels to a degree, as the map's zoom gives. */
const projection = (scale: number) => (lat: number, lng: number) => ({ x: (lng + 93) * scale, y: (32 - lat) * scale })
const shape = (marks: MapMark[]) => marks.map((m) => (m.kind === 'pin' ? `pin:${m.pin.id}` : `circle:${m.group.pins.map((p) => p.id).join('+')}`))

/** Whether two drawn marks' boxes overlap, a pin's standing up from its point and a circle's round it. */
function overlap(a: { x: number; y: number; circle: boolean }, b: { x: number; y: number; circle: boolean }) {
  const box = (m: typeof a) => (m.circle ? { cx: m.x, cy: m.y, ...CIRCLE_BOX } : { cx: m.x, cy: m.y - PIN_DRAWN.height / 2, ...PIN_BOX })
  const [p, q] = [box(a), box(b)]
  return Math.abs(p.cx - q.cx) < (p.width + q.width) / 2 && Math.abs(p.cy - q.cy) < (p.height + q.height) / 2
}

describe('what the map draws once marks join', () => {
  it('draws a town\'s circle and the pin it touches as one circle counting all four clubs, in the list\'s order, named close together', () => {
    // At 100 pixels a degree the lone club is 10 pixels from its neighbours' circle.
    const { marks, at } = drawMarks(PINS, new Set(), projection(100), null, WIDE)
    expect(shape(marks)).toEqual(['circle:a+b+c+d', 'pin:e'])
    const joined = marks[0]
    if (joined.kind !== 'group') throw new Error('a circle comes first')
    expect(joined.group.key).toBe('group:a')
    expect(joined.group.town).toBeNull()
    expect(groupName(joined.group)).toBe('4 clubs close together, show each')
    // Drawn at the middle of its clubs' points, which the town's circle stands for three of.
    const points = PINS.slice(0, 4).map((p) => projection(100)(p.lat, p.lng))
    expect(at.get(markId(joined))!.x).toBeCloseTo(points.reduce((s, p) => s + p.x, 0) / 4, 0)
    expect(at.get(markId(joined))!.y).toBeCloseTo(points.reduce((s, p) => s + p.y, 0) / 4, 0)
    // A card of any of its clubs lifts it, as with a town's circle.
    expect(circleHolding(marks, 'b')).toBe('group:a')
    expect(circleHolding(marks, 'e')).toBeNull()
  })

  it('splits by itself as the map zooms in and joins again as it zooms out', () => {
    expect(shape(drawMarks(PINS, new Set(), projection(1000), null, WIDE).marks)).toEqual(['circle:a+c+d', 'pin:b', 'pin:e'])
    expect(shape(drawMarks(PINS, new Set(), projection(100), null, WIDE).marks)).toEqual(['circle:a+b+c+d', 'pin:e'])
    // Before the map has a size no place is in pixels a visitor sees, so nothing is joined and the two are spread instead.
    const unmeasured = drawMarks(PINS, new Set(), projection(100), null, null)
    expect(shape(unmeasured.marks)).toEqual(['circle:a+c+d', 'pin:b', 'pin:e'])
    const [town, lone] = unmeasured.marks.map((m) => ({ ...unmeasured.at.get(markId(m))!, circle: m.kind === 'group' }))
    expect(overlap(town, lone)).toBe(false)
  })

  it('opens by its clubs into its pins, spread where they touch, and joins none of them again; the selected pin is never joined', () => {
    const { marks, at } = drawMarks(PINS, new Set(['a', 'b', 'c', 'd']), projection(100), null, WIDE)
    expect(shape(marks)).toEqual(['pin:a', 'pin:b', 'pin:c', 'pin:d', 'pin:e'])
    const drawn = marks.map((m) => ({ ...at.get(markId(m))!, circle: m.kind === 'group' }))
    for (const [i, p] of drawn.entries()) for (const q of drawn.slice(i + 1)) expect(overlap(p, q)).toBe(false)
    // The lone club pressed stays a pin of its own beside the town's circle, the two spread apart.
    const pressed = drawMarks(PINS, new Set(), projection(100), 'b', WIDE)
    expect(shape(pressed.marks)).toEqual(['circle:a+c+d', 'pin:b', 'pin:e'])
    const [town, lone] = pressed.marks.map((m) => ({ ...pressed.at.get(markId(m))!, circle: m.kind === 'group' }))
    expect(overlap(town, lone)).toBe(false)
  })
})

describe('the same clubs in two list orders', () => {
  it('give the same circles, with the same counts and places, A to Z and nearest first', () => {
    // Nearest first from a made-up place by the lone club in Sample Town.
    const nearest = ['b', 'd', 'a', 'c', 'e'].map((id) => PINS.find((p) => p.id === id)!)
    const circles = (pins: typeof PINS, scale: number) => {
      const { marks, at } = drawMarks(pins, new Set(), projection(scale), null, WIDE)
      return marks
        .map((m) => (m.kind === 'pin'
          ? { clubs: m.pin.id, count: 1, ...at.get(markId(m))! }
          : { clubs: m.group.pins.map((p) => p.id).sort().join('+'), count: m.group.pins.length, ...at.get(markId(m))! }))
        .sort((p, q) => (p.clubs < q.clubs ? -1 : 1))
    }
    for (const scale of [100, 1000]) {
      const one = circles(PINS, scale)
      const other = circles(nearest, scale)
      expect(other.map((c) => [c.clubs, c.count]), `at ${scale}`).toEqual(one.map((c) => [c.clubs, c.count]))
      for (const [i, c] of other.entries()) {
        expect(c.x, `${c.clubs} at ${scale}`).toBeCloseTo(one[i].x, 6)
        expect(c.y, `${c.clubs} at ${scale}`).toBeCloseTo(one[i].y, 6)
      }
    }
    expect(circles(nearest, 100).map((c) => [c.clubs, c.count])).toEqual([['a+b+c+d', 4], ['e', 1]])
  })
})

describe('an opened circle and the zoom', () => {
  it('knows a zoom out, smaller one way or both and larger neither, from a zoom in or no change', () => {
    expect(zoomedOut({ x: 100, y: 100 }, { x: 50, y: 50 })).toBe(true)
    expect(zoomedOut({ x: 100, y: 100 }, { x: 90, y: 100 })).toBe(true)
    expect(zoomedOut({ x: 100, y: 100 }, { x: 100, y: 100 })).toBe(false)
    expect(zoomedOut({ x: 100, y: 100 }, { x: 200, y: 200 })).toBe(false)
    expect(zoomedOut({ x: 100, y: 100 }, { x: 90, y: 110 })).toBe(false)
  })

  it('closes a joined circle, or a town\'s, whose clubs would join again, and keeps one whose clubs would not', () => {
    const joined = ['a', 'b', 'c', 'd']
    // At 100 pixels a degree the four would be one circle again: it closes. At 1000 the lone club stands apart: it stays.
    expect(stillOpen(PINS, [joined], projection(100), null, WIDE)).toEqual([])
    expect(stillOpen(PINS, [joined], projection(1000), null, WIDE)).toEqual([joined])
    // A town's circle follows the same rule: its three clubs are one circle at any zoom, so a zoom out closes it.
    expect(stillOpen(PINS, [['a', 'c', 'd']], projection(1000), null, WIDE)).toEqual([])
    // Each circle is judged with the others left open: the town's closes, the lone club's own circle of one stays.
    expect(stillOpen(PINS, [['a', 'c', 'd'], ['b']], projection(100), null, WIDE)).toEqual([['b']])
    // A circle holding the pressed club stays, since the pressed pin is never joined.
    expect(stillOpen(PINS, [joined], projection(100), 'b', WIDE)).toEqual([joined])
  })
})
