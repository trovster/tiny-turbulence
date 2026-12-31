import { ahead, far, nearLine, noise, seeded, seen } from './Space'
import type { Point, Pose } from './Space'

export const WIDTH = 640, DEPTH = 480
/** Half as wide as a strip of short grass (m). */
export const WIDE = 8
/** How far past the end of a strip its hedge is (m). */
export const OVERRUN = 9

export interface Strip extends Pose { name: string; colour: number; length: number; /** Which side the windsock is on: 1 is the left. */ side: 1 | -1 }
const strip = (name: string, x: number, z: number, degrees: number, length: number, side: 1 | -1, colour: number): Strip => ({ name, x, z, yaw: degrees * Math.PI / 180, length, side, colour })
/** The first is the sorting office, where every round starts and ends. */
export const STRIPS: Strip[] = [
  strip('Sorting office', 320, 396, 90, 96, 1, 0xdf3b30),
  strip('Much Flapping', 112, 372, 72, 84, 1, 0x4fb0c9),
  strip('Windy Bottom', 86, 214, 116, 80, -1, 0xe5772e),
  strip('Little Drifting', 142, 78, 84, 84, -1, 0x9a6fd8),
  strip('Great Stalling', 330, 72, 104, 78, 1, 0xf0b43c),
  strip('Nether Climbing', 508, 92, 68, 80, 1, 0xe98a9a),
  strip('Hedge End', 556, 244, 122, 76, -1, 0x3f7fc1),
  strip('Upper Draught', 532, 400, 97, 80, -1, 0x5fae5a),
  strip('Bumpton', 336, 228, 58, 80, -1, 0x35b3a0),
]
/** Whether there's short grass here. */
export const onStrip = (p: Point) => STRIPS.find(s => { const at = seen(s, p); return Math.abs(at.ahead) < s.length / 2 + 1 && Math.abs(at.left) < WIDE + 0.8 })
/** The windsock stands beside the strip, and the postal van waits on the other side. */
export const sockOf = (s: Strip): Point => ahead(s, s.length * 0.16, s.side * 12.4)
export const hutOf = (s: Strip): Pose => ({ ...ahead(s, -4, s.side * -17), yaw: s.yaw + (s.side > 0 ? Math.PI / 2 : -Math.PI / 2) })
/** Every strip's name, painted on the ground beside it, and how long it is (m). */
export const NAMES = STRIPS.map(s => ({ ...ahead(s, 0, s.side * 23.5), yaw: s.yaw, name: s.name, long: Math.min(44, s.name.length * 3.1) }))
/** Whether something this wide and this high would cover a name. The camera looks from the south, so it hides as much of the ground behind it as it's high. */
const hides = (p: Point, r: number, h: number) => NAMES.some(n => { for (let d = 0; d <= h; d += 0.5) { const at = seen(n, { x: p.x, z: p.z - d }); if (Math.abs(at.ahead) < n.long / 2 + 1 + r && Math.abs(at.left) < 3.7 + r) return true } return false })

/** Rounds off the corners of a line (Catmull-Rom). */
const curve = (line: [number, number][]): Point[] => line.flatMap((q, i) => {
  const p = line[Math.max(0, i - 1)], r = line[Math.min(line.length - 1, i + 1)], s = line[Math.min(line.length - 1, i + 2)]
  const at = (k: 0 | 1, t: number) => q[k] + 0.5 * t * (r[k] - p[k] + t * (2 * p[k] - 5 * q[k] + 4 * r[k] - s[k] + t * (3 * (q[k] - r[k]) + s[k] - p[k])))
  return i === line.length - 1 ? [{ x: q[0], z: q[1] }] : [0, 0.2, 0.4, 0.6, 0.8].map(t => ({ x: at(0, t), z: at(1, t) }))
})
export const RIVER = curve([[250, -240], [236, 0], [214, 62], [226, 130], [206, 196], [222, 268], [204, 340], [214, 420], [186, 500], [196, 720]])
export const RIVER_WIDE = 7
/** Lanes from village to village. */
export const ROADS = ([
  [[-240, 300], [30, 292], [120, 296], [222, 292], [300, 312], [400, 312], [470, 318], [620, 316], [880, 330]],
  [[300, 312], [288, 356], [272, 372]], [[400, 312], [416, 250], [424, 170], [420, 100], [434, 0], [430, -240]], [[424, 170], [500, 164], [620, 158], [880, 150]],
  [[222, 144], [150, 140], [60, 138], [-240, 150]], [[424, 170], [330, 150], [222, 144]], [[120, 296], [150, 220], [150, 140]], [[470, 318], [466, 420], [474, 720]], [[120, 296], [38, 336], [26, 430], [36, 720]],
] as [number, number][][]).map(curve)

export type Kind = 'sock' | 'tree' | 'house' | 'hut' | 'mill' | 'church' | 'barn'
/** Something that stands up. r: how wide, h: how high (m). look: a number to vary it by. */
export interface Post extends Point { kind: Kind; r: number; h: number; look: number; yaw: number; big: number; /** Knocked flat, and which way it fell. */ down?: boolean; dx?: number; dz?: number }
export interface Hedge { a: Point; b: Point }

/** Clear of every strip, and of the way in to it from either end. */
const clearOfStrips = (p: Point, room: number) => STRIPS.every(s => { const at = seen(s, p), past = Math.max(0, Math.abs(at.ahead) - s.length / 2); return past > 72 || Math.abs(at.left) > 12 + room + past * 0.12 })
const clearOfLanes = (p: Point, room: number) => nearLine(p, RIVER) > RIVER_WIDE + room && ROADS.every(r => nearLine(p, r) > 2.4 + room)
const roomy = (posts: Post[], p: Point, room: number) => posts.every(o => far(o, p) > o.r + room)

const VILLAGES: [x: number, z: number, spread: number, houses: number][] = [[60, 298, 40, 7], [150, 150, 34, 7], [300, 322, 34, 6], [424, 172, 36, 9], [610, 160, 34, 6], [468, 330, 32, 7], [44, 120, 30, 4], [410, 22, 30, 4], [610, 330, 34, 6], [250, 130, 24, 4], [70, 440, 34, 5], [440, 440, 34, 5]]
const FIXED: Post[] = [
  { kind: 'church', x: 398, z: 330, r: 5, h: 13, look: 0, yaw: 0, big: 1 }, { kind: 'mill', x: 286, z: 262, r: 3.6, h: 13, look: 0, yaw: 0.5, big: 1 }, { kind: 'mill', x: 616, z: 60, r: 3.6, h: 13, look: 1, yaw: -0.4, big: 1 },
  { kind: 'barn', x: 8, z: 352, r: 5.6, h: 8, look: 0, yaw: 0.3, big: 1 }, { kind: 'barn', x: 440, z: 262, r: 5.6, h: 8, look: 1, yaw: -0.2, big: 1 }, { kind: 'barn', x: 208, z: 24, r: 5.6, h: 8, look: 2, yaw: 0.9, big: 1 }, { kind: 'barn', x: 620, z: 444, r: 5.6, h: 8, look: 3, yaw: 1.3, big: 1 },
]
export const CELL = 58, COLS = 19, ROWS = 17
/** The corner of a field: an uneven grid, which starts well outside the map. */
export const corner = (c: number, r: number): Point => ({ x: (c - 3.9 + (noise(c * 3.7, r * 5.1) - 0.5) * 0.62) * CELL, z: (r - 3.9 + (noise(c * 4.3 + 40, r * 2.9) - 0.5) * 0.62) * CELL })

function build() {
  const rand = seeded(1909), posts: Post[] = [...FIXED], hedges: Hedge[] = [], pick = (n: number) => Math.floor(rand() * n)
  STRIPS.forEach((s, i) => { posts.push({ kind: 'hut', ...hutOf(s), r: i ? 2.6 : 6, h: i ? 4 : 8, look: i, big: 1 }) })
  for (const [x, z, spread, houses] of VILLAGES) for (let n = 0, tries = 0; n < houses && tries < 200; tries++) {
    const a = rand() * Math.PI * 2, d = spread * Math.sqrt(rand()), p = { x: x + Math.cos(a) * d, z: z + Math.sin(a) * d * 0.8 }
    if (clearOfStrips(p, 5) && clearOfLanes(p, 4.5) && roomy(posts, p, 6)) { posts.push({ kind: 'house', ...p, r: 3.7, h: 6.4, look: pick(1000), yaw: (rand() - 0.5) * 0.7, big: 1 }); n++ }
  }
  // Hedges round the fields, with gaps for whatever else is there.
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) for (const [a, b] of [[corner(c, r), corner(c + 1, r)], [corner(c, r), corner(c, r + 1)]]) {
    if (rand() < 0.2) continue
    const n = 8, at = (i: number) => ({ x: a.x + (b.x - a.x) * i / n, z: a.z + (b.z - a.z) * i / n })
    for (let i = 0; i < n; i++) if ([at(i), at(i + 0.5), at(i + 1)].every(p => clearOfStrips(p, 5) && clearOfLanes(p, 1.6) && roomy(posts, p, 1.6))) hedges.push({ a: at(i), b: at(i + 1) })
  }
  // Trees along the hedges, and in woods.
  const tree = (p: Point) => { const big = 0.95 + rand() * 0.6, look = pick(1000); if (clearOfStrips(p, 4) && clearOfLanes(p, 2.4) && roomy(posts, p, 1.2)) posts.push({ kind: 'tree', ...p, r: 1.35 * big, h: (look % 2 ? 5 : 5.6) * big, look, yaw: rand() * 6, big }) }
  for (const h of [...hedges]) if (rand() < 0.13) tree({ x: (h.a.x + h.b.x) / 2, z: (h.a.z + h.b.z) / 2 })
  for (let i = 0; i < 4200; i++) { const p = { x: rand() * (WIDTH + 320) - 160, z: rand() * (DEPTH + 320) - 160 }; if (noise(p.x / 38 + 5, p.z / 38 + 2) > 0.7) tree(p) }
  for (const s of STRIPS) for (const end of [-1, 1]) for (let i = -2; i < 2; i++) hedges.push({ a: ahead(s, end * (s.length / 2 + OVERRUN), i * 5.5), b: ahead(s, end * (s.length / 2 + OVERRUN), (i + 1) * 5.5) })
  // Last, so that the rest of the map stays where it is.
  return { posts: posts.filter(o => !hides(o, o.r, o.h)), hedges: hedges.filter(({ a, b }) => ![0, 0.25, 0.5, 0.75, 1].some(t => hides({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, 1, 1.8))) }
}
const built = build()
export const HEDGES = built.hedges
/** Everything that stands up, and hasn't been flown into yet. */
export const standing = (): Post[] => [...built.posts.map(p => ({ ...p })), ...STRIPS.map((s, look): Post => ({ kind: 'sock', ...sockOf(s), r: 0.5, h: 6.6, look, yaw: s.yaw, big: 1 }))]
/** Metres clear of the river, and of everything that stands up. */
export const clearing = (p: Point, posts: Post[]) => posts.reduce((d, o) => Math.min(d, far(o, p) - o.r), nearLine(p, RIVER) - RIVER_WIDE)
