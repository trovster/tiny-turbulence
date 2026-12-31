import { STREET, TOWN } from '../game/Country'
import type { Post } from '../game/Country'
import { ahead } from '../game/Space'
import type { Point } from '../game/Space'
import type { Lamp } from './Airport'
import { CREAM, DARK, GLASS, RED, STEEL, WHITE, YELLOW } from './Scenery'
import type { Kit } from './Scenery'
import { shade } from './Shapes'
import type { Colour, Grid } from './Shapes'

const WINDOW = 0x5f8494, BRICK = [0xb5624a, 0xa9573f, 0xc07a58, 0xe9d3ae, 0xd9b48c, 0xf2ead8, 0xa8bccb, 0xc9a7a0, 0xb9c4a4], SLATE = [0x5f6d7c, 0x6b7280, 0x8f4a38, 0x74685e], DOORS = [0x2f6f9f, 0xc4452f, 0x2f7d5b, 0xe0a030, 0x6b4f8c, 0x26272d], CARS = [0x5b86c4, 0xe7e2d8, 0x5f8f6a, 0x8f949c, 0xc98a3c, 0x6d5f96, 0xc4452f]
const PAVING = 0xb8ad9d, TAR = 0x6d6e76, PAINT = 0xf4f1e6
/** A place in the town: across, and down. */
const place = (u: number, v: number) => ahead(TOWN, v, u)

/** A tall narrow house, joined on to the ones next to it, with a yard behind. Shops look out on the market square. */
export function terrace(kit: Kit, { x, z, yaw, look }: Post) {
  const { rand } = kit, w = 4.7, d = 6.6, wall = kit.pick(BRICK), roof = SLATE[look * 7 % SLATE.length], b = kit.solid.put({ x, z }, yaw), g = kit.glass.put({ x, z }, yaw), H = 5 + look * 5 % 3 * 0.35, rise = 1.7, f = d / 2, door = kit.pick(DOORS), u = look % 2 ? 1 : -1
  b.box(wall, w, H, d).gable(roof, wall, w, rise, d + 0.5, { y: H }).box(shade(roof, 0.75), w, 0.16, 0.26, { y: H + rise - 0.06 })
  for (let k = 1; k < 4; k++) for (const s of [-1, 1]) b.box(shade(roof, 0.86), w, 0.05, 0.08, { y: H + rise * (1 - k / 4) - 0.02, z: s * (d + 0.5) / 2 * k / 4, rx: s * Math.atan2(rise, f + 0.25) })
  b.box(shade(wall, 0.85), 0.24, H + 0.2, d + 0.2, { x: w / 2 }).box(0xa8604a, 0.7, 1.5, 1.2, { x: w / 2 - 0.2, y: H + rise - 0.9 }) // the wall and the chimney that it shares with next door
  for (const v of [-0.3, 0.3]) b.cylinder(0xd08a5c, 0.15, 0.4, { x: w / 2 - 0.2, y: H + rise + 0.6, z: v }, 6)
  for (const s of [-1, 1]) for (const a of [-1.15, 1.15]) { b.box(WHITE, 1.2, 1.3, 0.12, { x: a, y: H - 1.8, z: s * f }); g.box(WINDOW, 0.95, 1.05, 0.18, { x: a, y: H - 1.68, z: s * f }) }
  b.box(door, 1, 2.1, 0.16, { x: u * 1.2, z: f + 0.02 }).box(shade(PAVING, 1.1), 1.4, 0.18, 0.7, { x: u * 1.2, z: f + 0.4 }).box(WHITE, 1.6, 1.4, 0.12, { x: -u * 1.05, y: 0.75, z: f }); g.box(WINDOW, 1.35, 1.15, 0.18, { x: -u * 1.05, y: 0.88, z: f })
  if (rand() < 0.4) b.box(shade(wall, 0.9), 2, 2.3, 2, { x: u * 1.2, z: -f - 1 }).box(roof, 2.2, 0.16, 2.2, { x: u * 1.2, y: 2.3, z: -f - 1 }) // a kitchen on the back
  // Over the yard wall: grass, a tree, or a shed.
  const y = kit.leaves.put({ x, z }, yaw), what = rand()
  y.quad(shade(0xffffff, 1 + rand() * 0.16), w - 0.3, 4.6, 0, -f - 3.4, 0.09)
  b.box(0x9b7a5c, 0.14, 1, 5.4, { x: w / 2, z: -f - 2.8 }).box(0x9b7a5c, w, 1, 0.14, { z: -f - 5.5 })
  if (what < 0.35) { b.cylinder(0x7a5a40, 0.14, 1.2, { x: -u * 0.9, z: -f - 4 }, 6); y.blob(shade(0xffffff, 0.9 + rand() * 0.2), 1.05, { x: -u * 0.9, y: 1.9, z: -f - 4 }) }
  else if (what < 0.6) b.box(0x8f6a48, 1.5, 1.5, 1.4, { x: -u * 1.2, z: -f - 4.4 }).box(0x5f4a3a, 1.7, 0.14, 1.6, { x: -u * 1.2, y: 1.5, z: -f - 4.4 })
  else if (what < 0.75) for (let i = 0; i < 4; i++) b.box([CREAM, RED, 0x4fb0c9, YELLOW][i], 0.5, 0.6, 0.05, { x: -1.4 + i * 0.9, y: 1.1, z: -f - 3 }) // washing
}
export function car(kit: Kit, p: Point, ry: number, i: number) {
  const b = kit.clean.put(p, ry), c = CARS[i % CARS.length]
  b.taper(c, 1.9, 0.75, 4, 1.8, 3.8, { y: 0.3 }).taper(c, 1.4, 0.12, 1.5, 1.25, 1.2, { y: 1.58, z: -0.2 }).taper(GLASS, 1.65, 0.55, 2.4, 1.35, 1.5, { y: 1.05, z: -0.2 })
  for (const s of [-1, 1]) for (const v of [-1.25, 1.3]) b.box(DARK, 0.3, 0.66, 0.66, { x: s * 0.85, z: v })
}
/** The streets of Market Rolling, its market square, and whatever stands about in them. The terraces and the church are posts. Returns its street lamps. */
export function town(kit: Kit, land: Grid) {
  const { across, down, w, d } = TOWN, lamps: Lamp[] = [], y = TOWN.yaw
  const quad = (colour: Colour, a: number, b: number, u: number, v: number, h: number) => { const n = Math.ceil(a / 30), m = Math.ceil(b / 30); for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) land.put(place(u - a / 2 + (i + 0.5) * a / n, v - b / 2 + (k + 0.5) * b / m), y).quad(colour, a / n, b / m, 0, 0, h) }
  quad(0x86aa50, w * 2, d * 2, 0, 0, 0.024)
  // Pavements, then the roads on top of them, dashes, and stripes to cross by.
  const long = across[3] - across[0] + STREET * 2, deep = down[2] - down[0] + STREET * 2
  for (const [grow, colour, h] of [[0, PAVING, 0.03], [2, TAR, 0.036]] as const) {
    const wide = (STREET - grow) * 2
    for (const v of down) quad(colour, long - grow * 2, wide, 0, v, h)
    for (const u of across) quad(colour, wide, deep - grow * 2, u, 0, h + 0.002)
  }
  for (const s of [-1, 1]) { quad(PAVING, STREET * 2, d - 0.5, -s * 21, s * d / 2, 0.031); quad(TAR, (STREET - 2) * 2, d, -s * 21, s * d / 2, 0.039) } // the ways out
  quad(PAVING, w - 1, STREET * 2, w / 2, 0, 0.031); quad(TAR, w, (STREET - 2) * 2, w / 2, 0, 0.0392)
  for (const v of down) for (let u = across[0] + 5; u < across[3]; u += 5) if (across.every(a => Math.abs(a - u) > 7)) quad(PAINT, 2, 0.24, u, v, 0.05)
  for (const u of across) for (let v = down[0] + 5; v < down[2]; v += 5) if (down.every(a => Math.abs(a - v) > 7)) quad(PAINT, 0.24, 2, u, v, 0.05)
  for (const [u, v] of [[-21, 0], [-21, 36], [21, 0], [-63, 0]]) for (let i = -2; i <= 2; i++) { quad(PAINT, 0.7, 2.6, u + i * 1.25, v + 5, 0.052); quad(PAINT, 2.6, 0.7, u + 5, v + i * 1.25, 0.052) }
  let n = 0
  for (const v of down) for (let u = across[0] + 11; u < across[3] - 6; u += 13) if (across.every(a => Math.abs(a - u) > 7)) {
    const s = n % 2 ? 1 : -1, p = place(u, v - s * 4.1), l = kit.solid.put(p, y); n++
    l.cylinder(0x3a4254, 0.1, 4.2, {}, 6).box(0x3a4254, 0.14, 0.14, 1.3, { y: 4.1, z: s * 0.6 }); kit.glass.put(p, y).box(0xffe2a0, 0.5, 0.2, 0.7, { y: 3.95, z: s * 1.1 })
    lamps.push({ ...place(u, v - s * 2.6), colour: 0xffc061, big: 1.5 })
    if (n % 3) car(kit, place(u + 5, v + s * 2.1), y + (s > 0 ? -1 : 1) * Math.PI / 2, n)
  }
  for (const [u, v, s] of [[23, -20, 0], [19, 16, 1], [-61, 20, 0], [65, -18, 0], [61, 17, 1], [-65, -22, 1], [-19, 22, 0], [-23, -14, 1]]) car(kit, place(u, v), y + s * Math.PI, n++)
  // The market square: a hall with a clock, stalls in stripes, and a fountain.
  const mid = { u: (across[0] + across[1]) / 2, v: (down[0] + down[1]) / 2 }, a = across[1] - across[0] - STREET * 2, c = down[1] - down[0] - STREET * 2
  quad(0xc9bda8, a, c, mid.u, mid.v, 0.04)
  for (let i = 0; i < 7; i++) for (let k = 0; k < 5; k++) if ((i + k) % 2) quad(0xbdb09a, a / 7, c / 5, mid.u - a / 2 + (i + 0.5) * a / 7, mid.v - c / 2 + (k + 0.5) * c / 5, 0.046)
  const h = place(mid.u, mid.v - 7), b = kit.solid.put(h, y), g = kit.glass.put(h, y)
  b.box(0xd9c7a6, 13, 5.4, 7).gable(0x5f6d7c, 0xd9c7a6, 13.6, 2.6, 8, { y: 5.4 }).box(CREAM, 13.3, 0.4, 7.3, { y: 5.2 }).box(0xcdb98f, 4, 10, 4, { z: 1.4 }).box(CREAM, 4.4, 0.4, 4.4, { y: 9.8, z: 1.4 }).cone(0x4f8a78, 3, 3.6, { y: 10.2, z: 1.4, ry: Math.PI / 4 }, 4).blob(YELLOW, 0.3, { y: 14, z: 1.4 })
  b.cylinder(CREAM, 1.35, 0.14, { y: 7.9, z: 3.4, rx: Math.PI / 2 }, 16).box(DARK, 0.14, 1, 0.1, { y: 7.9, z: 3.56 }).box(DARK, 0.7, 0.14, 0.1, { x: 0.35, y: 7.85, z: 3.56 })
  for (const u of [-5, -3.2, 3.2, 5]) { b.cylinder(CREAM, 0.28, 3, { x: u, z: 3.7 }, 8); g.box(WINDOW, 1.1, 1.4, 0.16, { x: u, y: 3.3, z: 3.5 }).box(WINDOW, 1.1, 1.8, 0.16, { x: u, y: 0.8, z: 3.5 }) }
  b.box(0x2f6f9f, 1.8, 2.6, 0.2, { z: 3.42 })
  for (let i = 0; i < 8; i++) {
    const p = place(mid.u - 12.5 + i % 4 * 8.3, mid.v + 3 + Math.floor(i / 4) * 6.4), t = kit.clean.put(p, y), col = [RED, 0x2f7d5b, 0x3a78c9, 0xe5772e][(i * 3 + 1) % 4]
    for (let k = 0; k < 5; k++) t.box(k % 2 ? WHITE : col, 0.78, 0.14, 2.6, { x: (k - 2) * 0.78, y: 2.3, z: 0.1, rx: 0.2 })
    t.box(0x8f6a48, 3.5, 0.9, 1.6, { z: 0.2 }); for (const s of [-1, 1]) t.box(CREAM, 0.12, 2.3, 0.12, { x: s * 1.8, z: 1.2 })
    for (let k = 0; k < 6; k++) t.blob([0xe0442f, YELLOW, 0x5fae5a, 0xe5772e][(i + k) % 4], 0.28, { x: -1.4 + k * 0.56, y: 1.05, z: 0.8 }, 0)
  }
  for (const u of [-14, 14]) { const p = place(mid.u + u, mid.v - 9), t = kit.solid.put(p, y), l = kit.leaves.put(p, y); t.cylinder(0x8b8075, 1.3, 0.5, {}, 10).cylinder(0x7a5a40, 0.24, 2.2, {}, 6); l.blob(shade(0xffffff, 0.95), 1.9, { y: 3.2 }).blob(shade(0xffffff, 1.1), 1.2, { x: 0.6, y: 4.2 }) }
  for (const u of [-10, 10]) lamps.push({ ...place(mid.u + u, mid.v + 6), colour: 0xffb050, big: 2.2 })
  // Grass, paths and trees round the church.
  quad(0x8fb552, a, c, -mid.u, mid.v, 0.04); quad(0xcdbf9f, 2, c, -mid.u - 1, mid.v, 0.045)
  for (let i = 0; i < 9; i++) { const e = i / 9 * Math.PI * 2, p = place(-mid.u + Math.cos(e) * a * 0.43, mid.v + Math.sin(e) * c * 0.42), t = kit.solid.put(p), l = kit.leaves.put(p); t.cylinder(0x7a5a40, 0.2, 1.6, {}, 6); l.blob(shade(0xffffff, 0.8 + kit.rand() * 0.3), 1.5, { y: 2.5, sy: 0.9 }) }
  // Trees between the backs of the houses, and a bus stop.
  const p = place(9, 36 + 4.4); kit.clean.put(p, y).box(RED, 3.4, 0.16, 1.3, { y: 2.3 }).box(STEEL, 0.1, 2.3, 0.1, { x: 1.5 }).box(STEEL, 0.1, 2.3, 0.1, { x: -1.5 }).box(0x9fd0d8, 3.2, 1.7, 0.08, { y: 0.4, z: 0.55 })
  const bus = kit.clean.put(place(0, 36 + 1.9), y + Math.PI / 2)
  bus.box(RED, 2.4, 2.9, 8, { y: 0.5 }).box(CREAM, 2.44, 0.2, 8.04, { y: 1.9 }).box(GLASS, 2.46, 0.7, 7.2, { y: 2.2 }).box(GLASS, 2, 1, 0.1, { y: 1.9, z: 4.02 }).box(shade(RED, 1.1), 2.1, 0.12, 7.6, { y: 3.4 })
  for (const s of [-1, 1]) for (const v of [-2.6, 2.6]) bus.cylinder(DARK, 0.5, 0.3, { x: s * 1.12 - 0.15, y: 0.5, z: v, rz: -Math.PI / 2 }, 10)
  return lamps
}
