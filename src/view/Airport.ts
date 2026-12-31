import { ahead, far } from '../game/Space'
import type { Point } from '../game/Space'
import { AIRFIELD, CORNERS, HANGARS, JET_STAND, LINES, onTarmac, RUNWAYS, STRIPS, TARMAC, TERMINALS, TOWER, WIDE } from '../game/Country'
import type { Terminal } from '../game/Country'
import { airliner } from './Fleet'
import { CREAM, DARK, GLASS, STEEL, WHITE, YELLOW } from './Scenery'
import type { Kit } from './Scenery'
import { shade } from './Shapes'
import { car } from './Town'
import type { Colour, Grid } from './Shapes'

/** Lettering for World.ts to paint: text, colour, width (m), where it goes, which way it's turned and how high it is. */
export type Label = [text: string, colour: string, width: number, x: number, z: number, ry: number, y: number]
/** A pool of light on the ground at night. */
export interface Lamp extends Point { colour: number; big: number }

const WALL = 0xe2ddd2, WINDOW = 0x5f8494, ROOF = 0xb4b7bb, CONCRETE = 0xaba399, TAR = 0x6f7178, RUNWAY = 0x51545d, PAINT = 0xf4f1e6, OCHRE = 0xe9b43a

/** Tarmac, paint and buildings, all from Tiny Tarmac: At the Airport. Returns what World.ts has to letter and light. */
export function airport(kit: Kit, land: Grid) {
  const labels: Label[] = [], lamps: Lamp[] = [], [x0, z0, x1, z1] = AIRFIELD, at = land.at.bind(land)
  const rect = (colour: Colour, [a, b, c, d]: readonly number[], y: number) => { for (let x = a; x < c; x += 40) for (let z = b; z < d; z += 40) { const w = Math.min(40, c - x), h = Math.min(40, d - z); at(x + w / 2, z + h / 2).quad(colour, w, h, 0, 0, y) } }
  // Mown grass, then the taxiways, and the apron in slabs.
  for (let x = x0, i = 0; x < x1; x += 16, i++) rect(i % 2 ? 0x93b857 : 0x8bb050, [x, z0, Math.min(x1, x + 16), z1], 0.024)
  for (const [a, b, c, d] of TARMAC.slice(1)) rect(shade(TAR, 0.8), [a - 0.5, b - 0.5, c + 0.5, d + 0.5], 0.034)
  for (const r of TARMAC.slice(1)) rect(TAR, r, 0.04)
  const [a0, b0, a1, b1] = TARMAC[0]
  rect(shade(CONCRETE, 0.8), [a0 - 0.6, b0 - 0.6, a1 + 0.6, b1 + 0.6], 0.045)
  for (let x = a0; x < a1; x += 8) for (let z = b0; z < b1; z += 8) at(x + 4, z + 4).quad(shade(CONCRETE, 0.95 + kit.rand() * 0.09), 7.85, 7.85, 0, 0, 0.05)
  // The runways: bars and numbers at both ends, and a dashed line down the middle.
  for (const i of RUNWAYS) {
    const s = STRIPS[i], half = s.length / 2, b = land.put(s, s.yaw), c = kit.clean.put(s, s.yaw)
    b.quad(shade(RUNWAY, 0.8), WIDE * 2 + 3, s.length + 7, 0, 0, 0.056).quad(RUNWAY, WIDE * 2, s.length + 4, 0, 0, 0.062)
    for (let k = 0; k < 14; k++) b.quad(shade(RUNWAY, 0.86), 0.7, 7 + k % 4 * 2, (k * 37 % 11 - 5) * 0.8, (k % 2 ? 1 : -1) * (half - 15 - k * 1.7), 0.064) // rubber
    for (const e of [-1, 1]) {
      for (const k of [-3, -2, -1, 1, 2, 3]) c.quad(PAINT, 1.25, 7, k * 2.1, e * (half - 5), 0.07)
      for (const k of [-1, 1]) { c.quad(PAINT, 1.5, 6, k * 3.6, e * (half - 27), 0.07); c.quad(PAINT, 0.3, s.length / 2, k * (WIDE - 0.5), e * half / 2, 0.07) }
      for (let z = -half; z <= half + 0.1; z += s.length / 10) { c.box(0xfffdf2, 0.4, 0.3, 0.8, { x: e * (WIDE + 0.7), z }); lamps.push({ ...ahead(s, z, e * (WIDE + 0.7)), colour: 0xffc061, big: 1 }) }
      const way = ((s.yaw + (e > 0 ? 0 : Math.PI)) * -180 / Math.PI + 180 + 720) % 360 || 360, p = ahead(s, -e * (half - 15)) // as a compass would say it
      labels.push([String(Math.round(way / 10)).padStart(2, '0'), '#f4f1e6', 8, p.x, p.z, s.yaw + (e > 0 ? Math.PI : 0), 0.09])
    }
    for (let z = -half + 36; z < half - 33; z += 9) c.quad(PAINT, 0.5, 5, 0, z + 2.5, 0.07)
  }
  // Yellow lines to follow, with a lamp now and then, and a box in front of each terminal.
  for (const [i, k] of LINES) {
    const p = CORNERS[i], q = CORNERS[k], l = far(p, q), yaw = Math.atan2(q.x - p.x, q.z - p.z)
    if (l > 80) continue // that's a runway
    land.put({ x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 }, yaw).quad(OCHRE, 0.5, l + 0.5, 0, 0, 0.075)
    for (let d = 6; d < l - 4; d += 14) for (const s of [-1, 1]) { const o = ahead({ ...p, yaw }, d, s * 7.6); if (!onTarmac(o) && !STRIPS.some(t => far(o, t) < 70 && RUNWAYS.includes(STRIPS.indexOf(t)) && Math.abs((o.x - t.x) * Math.cos(t.yaw) - (o.z - t.z) * Math.sin(t.yaw)) < WIDE + 2)) { kit.clean.at(o.x, o.z).box(0x3f7fe0, 0.5, 0.3, 0.5); lamps.push({ ...o, colour: 0x3f7fff, big: 0.7 }) } }
  }
  for (const t of TERMINALS) {
    const { bay: { x, z } } = t, b = kit.clean.at(x, z)
    for (const s of [-1, 1]) { b.quad(t.colour, 13, 0.6, 0, s * 6.2, 0.08); for (const e of [-1, 1]) b.quad(t.colour, 0.6, 3.4, s * 6.2, e * 4.6, 0.08) }
  }
  forecourts(kit, land)
  long(kit, labels, TERMINALS[0], 'vaults'); long(kit, labels, TERMINALS[1], 'tents'); satellite(kit, labels, TERMINALS[2])
  tower(kit, TOWER)
  HANGARS.forEach((h, i) => hangar(kit, h, [0xee8a2c, 0x2f9e6e][i]))
  // Tiny Air's plane on its stand, with the steps up to it, and everything that runs round it.
  airliner(kit.clean.put(JET_STAND, JET_STAND.yaw), kit.glass.put(JET_STAND, JET_STAND.yaw))
  const top = ahead(JET_STAND, 11.4, 4.9), b = kit.solid.put(top, JET_STAND.yaw + Math.PI / 2)
  for (let i = 0; i < 8; i++) b.box(i % 2 ? CREAM : 0xcfc7b8, 1.9, 0.4 + (7 - i) * 0.36, 0.5, { z: i * 0.5 - 1.8 })
  for (const s of [-1, 1]) b.box(0x178a93, 0.12, 0.9, 4.6, { x: s * 1, y: 1.6, rx: 0.65 })
  trolley(kit, { x: 608, z: 421 }, 1.5, [0x5b86c4, 0x5b86c4, 0x5b86c4]); trolley(kit, { x: 576, z: 389 }, 0.2, [0xe5772e, 0xe5772e])
  tanker(kit, { x: 608, z: 391 }, 2.6)
  for (const t of TERMINALS) lamps.push({ x: t.bay.x, z: t.bay.z - 6, colour: 0xffd9a0, big: 2.4 })
  return { labels, lamps }
}

/** Paving and parked cars between the first two terminals and the road past them. */
function forecourts(kit: Kit, land: Grid) {
  for (const { x, z, d } of TERMINALS.slice(0, 2)) {
    const from = 351.5, deep = z - d - from
    land.at(x, from + deep / 2).quad(0xb8ad9d, 38, deep, 0, 0, 0.05)
    for (let i = 0; i <= 8; i++) land.at(x - 14 + i * 3.5, from + 5.6).quad(PAINT, 0.2, 5, 0, 0, 0.06)
    for (const i of [0, 1, 3, 4, 6]) car(kit, { x: x - 12.25 + i * 3.5, z: from + 5.6 }, i % 2 * Math.PI, i + x)
  }
}
/** Tall windows between white columns, along a wall that faces north or south. */
function windows(kit: Kit, t: Point, z: number, w: number, y: number, h: number) {
  const b = kit.solid.put(t), n = Math.round(w / 1.9)
  kit.glass.put(t).box(WINDOW, w, h, 0.12, { y, z })
  for (let i = 0; i <= n; i++) b.box(CREAM, 0.16, h, 0.24, { x: -w / 2 + i * w / n, y, z })
}
/** Its number, on a plate above everything else. */
function plate(kit: Kit, labels: Label[], t: Terminal, y: number) {
  kit.clean.put(t).cylinder(shade(t.colour, 0.7), 4.85, y, {}, 24).cylinder(0xffffff, 4.7, 0.12, { y }, 24).cylinder(t.colour, 4.2, 0.18, { y }, 24)
  labels.push([t.name.slice(-1), '#ffffff', 5.6, t.x, t.z + 0.1, 0, y + 0.26])
}
function long(kit: Kit, labels: Label[], t: Terminal, style: 'vaults' | 'tents') {
  const w = t.w * 2 - 0.8, d = t.d * 2 - 1.4, H = 4.6, top = H + 0.4, b = kit.solid.put(t), c = kit.clean.put(t), g = kit.glass.put(t)
  b.box(WALL, w, H, d).box(shade(WALL, 0.86), w + 0.5, 0.5, d + 0.5, { y: H - 0.3 }).box(t.colour, w + 0.6, 0.34, d + 0.6, { y: H - 0.1 }).box(ROOF, w - 0.2, 0.3, d - 0.2, { y: H + 0.1 })
  for (const s of [-1, 1]) windows(kit, t, s * d / 2, w - 1.4, 0.7, 2.9)
  if (style === 'vaults') { // a row of arches
    const k = Math.round(w / 6.4), a = w / k
    for (let j = 0; j < k; j++) {
      const u = -w / 2 + a * (j + 0.5)
      b.cylinder(j % 2 ? 0xc9ccce : 0xbcc0c4, a / 2, d + 0.9, { x: u, y: H, z: -d / 2 - 0.45, rx: Math.PI / 2, sz: 0.55 }, 14)
      for (let v = -d / 2 + 1.4; v < d / 2; v += 2.6) b.cylinder(shade(0xc9ccce, 0.82), a / 2 + 0.03, 0.14, { x: u, y: H, z: v, rx: Math.PI / 2, sz: 0.555 }, 14)
      g.box(0x86b1bf, 1, 0.12, d - 2.6, { x: u, y: H + a * 0.275 - 0.05 })
    }
  } else { // white canvas peaks
    const k = Math.round(w / 6.6), a = w / k
    b.box(shade(ROOF, 0.8), w - 0.4, 0.1, d - 0.4, { y: top - 0.05 })
    for (let j = 0; j < k; j++) for (const v of [-d / 4, d / 4]) {
      const p = { x: -w / 2 + a * (j + 0.5), y: top, z: v }
      b.taper(0xf4f0e6, a - 0.15, 0.5, d / 2 - 0.15, a * 0.62, d * 0.3, p).taper(0xe9e4d8, a * 0.62, 0.8, d * 0.3, a * 0.2, d * 0.1, { ...p, y: top + 0.5 }).taper(0xfaf7f0, a * 0.2, 0.8, d * 0.1, 0.3, 0.3, { ...p, y: top + 1.3 }).cylinder(t.colour, 0.2, 0.5, { ...p, y: top + 2 }, 6)
    }
  }
  plate(kit, labels, t, top + (style === 'tents' ? 2.1 : 1.75))
  // The door, under a canopy.
  const f = d / 2
  c.box(t.colour, 9, 3.9, 0.5, { z: f + 0.1 }).box(t.colour, 9.6, 0.24, 2.2, { y: 3.7, z: f + 1.1 }).box(shade(t.colour, 0.75), 9.6, 0.4, 0.14, { y: 3.4, z: f + 2.14 })
  g.box(0xa9d0d8, 6.4, 2.7, 0.2, { y: 0.2, z: f + 0.32 }); b.box(DARK, 0.12, 2.7, 0.3, { y: 0.2, z: f + 0.32 })
  labels.push([t.name.toUpperCase(), '#ffffff', 9, t.x, t.z + f + 1.15, 0, 3.98])
  for (const s of [-1, 1]) for (let j = 0; j < 3; j++) { const p = { x: s * (6.4 + j * 1.8), z: f + 0.9 }; b.box(0x8b8075, 1.3, 0.5, 0.8, p).box([0x7d9050, 0x93a35c, 0x6d8448][j], 1.1, 0.8, 0.6, p) }
}
/** Terminal 3: round, and out by the other runway. */
function satellite(kit: Kit, labels: Label[], t: Terminal) {
  const b = kit.solid.put(t), c = kit.clean.put(t), g = kit.glass.put(t), n = 24, grey = 0xc3c6ca
  b.cylinder(shade(WALL, 0.8), 9, 0.7, {}, n).cylinder(WALL, 8.5, 4.5, {}, n); g.cylinder(WINDOW, 8.56, 2.5, { y: 1 }, n)
  for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI * 2; b.box(CREAM, 0.2, 2.6, 0.3, { x: Math.sin(a) * 8.55, y: 1, z: Math.cos(a) * 8.55, ry: a }) }
  b.cylinder(t.colour, 9.1, 0.5, { y: 4.2 }, n).cylinder(grey, 8.9, 1.1, { y: 4.7 }, n, 5.4).cylinder(shade(grey, 0.9), 5.4, 0.3, { y: 5.8 }, n)
  for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * Math.PI * 2; g.box(0x86b1bf, 1, 0.1, 2.3, { x: Math.sin(a) * 7.1, y: 5.3, z: Math.cos(a) * 7.1, ry: a, rx: 0.3 }) }
  plate(kit, labels, t, 6.6)
  c.box(t.colour, 7.4, 3.5, 0.6, { z: 8.45 }).box(t.colour, 8, 0.24, 1.9, { y: 3.4, z: 9.2 }); g.box(0xa9d0d8, 5.4, 2.6, 0.2, { y: 0.2, z: 8.8 }); b.box(DARK, 0.12, 2.6, 0.3, { y: 0.2, z: 8.8 })
  labels.push([t.name.toUpperCase(), '#ffffff', 7.4, t.x, t.z + 9.3, 0, 3.67])
}
/** A tower with a glass room on top. */
function tower(kit: Kit, p: Point) {
  const b = kit.solid.put(p), g = kit.glass.put(p)
  b.box(0xa39a90, 9.4, 0.1, 9.4).box(WALL, 7.6, 3, 7.6).box(shade(ROOF, 0.85), 7.2, 0.2, 7.2, { y: 3 }).taper(shade(WALL, 1.02), 4, 9, 4, 3.2, 3.2, { y: 3 })
  for (let i = 0; i < 4; i++) g.box(WINDOW, 0.8, 1.2, 0.2, { y: 4 + i * 1.9, z: 1.92 - i * 0.08 })
  b.cylinder(shade(WALL, 0.85), 2.4, 0.9, { y: 11.6 }, 8, 3.7).cylinder(0x2b4a7d, 3.8, 0.3, { y: 12.5 }, 8); g.cylinder(0x7fb0bf, 3.2, 1.7, { y: 12.8 }, 8, 3.7)
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2; b.box(CREAM, 0.16, 1.8, 0.16, { x: Math.sin(a) * 3.4, y: 12.8, z: Math.cos(a) * 3.4, ry: a, rx: 0.2 }) }
  b.cylinder(CREAM, 4.1, 0.35, { y: 14.5 }, 8).cylinder(0x2b4a7d, 3, 0.1, { y: 14.85 }, 8).cylinder(STEEL, 0.1, 2.4, { x: 1.2, y: 14.9 }, 6).box(STEEL, 2.6, 0.5, 0.16, { x: -0.6, y: 15.5, ry: 0.5 }).cylinder(STEEL, 0.18, 0.7, { x: -0.6, y: 14.9 }, 6)
}
/** A barrel roof, with a small plane outside. */
function hangar(kit: Kit, p: Point, c: number) {
  const b = kit.solid.put(p), w = 14, d = 13, H = 3.3, roof = 0x8b97a3
  b.box(0x767d86, w, H + 1, 0.3, { z: -d / 2 }).box(0x3a3d45, w - 0.7, 0.05, d, { y: 0.05 })
  for (const s of [-1, 1]) b.box(0x7d848d, 0.3, H, d, { x: s * (w / 2 - 0.15) })
  b.cylinder(roof, w / 2, d, { y: H, z: -d / 2, rx: Math.PI / 2, sz: 0.4 }, 18)
  for (let v = -d / 2 + 0.05; v <= d / 2 - 0.1; v += 1.6) b.cylinder(shade(roof, 0.86), w / 2 + 0.03, 0.14, { y: H, z: v, rx: Math.PI / 2, sz: 0.404 }, 18)
  b.cylinder(c, w / 2 + 0.06, 0.6, { y: H, z: d / 2 - 0.4, rx: Math.PI / 2, sz: 0.41 }, 18)
  const o = kit.clean.put({ x: p.x, z: p.z + 13 }, p.x % 3 * 0.1 - 0.1)
  o.taper(WHITE, 1.24, 1.1, 3.1, 1.06, 2.9, { y: 0.75, z: 0.85 }).taper(WHITE, 1.1, 0.95, 0.9, 0.8, 0.7, { y: 0.8, z: 2.65 }).taper(WHITE, 0.9, 0.9, 3.6, 0.6, 3.4, { y: 0.95, z: -2.2 }).box(c, 1.28, 0.22, 3.12, { y: 1.05, z: 0.85 }).taper(GLASS, 1.12, 0.62, 2, 0.92, 1.3, { y: 1.75, z: 0.75 })
  o.box(c, 9, 0.17, 1.3, { y: 2.34, z: 0.5 }).box(WHITE, 0.6, 0.03, 1.3, { x: 3.2, y: 2.51, z: 0.5 }).box(WHITE, 0.6, 0.03, 1.3, { x: -3.2, y: 2.51, z: 0.5 }).box(c, 3.4, 0.12, 0.8, { y: 1.6, z: -3.4 }).taper(c, 0.16, 1.4, 1.2, 0.12, 0.6, { y: 1.7, z: -3.4 }).box(DARK, 0.16, 2.1, 0.06, { y: 0.3, z: 3.2, rz: 0.6 })
}
/** A tug and its trolleys. */
function trolley(kit: Kit, p: Point, yaw: number, colours: number[]) {
  const b = kit.clean.put(p, yaw)
  b.box(YELLOW, 1.3, 0.8, 2, { y: 0.3 }).box(DARK, 1.1, 0.6, 0.6, { y: 1.1, z: -0.3 })
  colours.forEach((c, i) => { const z = -2.8 - i * 2.7; b.box(c, 1.5, 1.1, 2, { y: 0.45, z }).box(shade(c, 1.2), 1.6, 0.1, 2.1, { y: 1.55, z }).box(DARK, 0.12, 0.12, 0.8, { y: 0.4, z: z + 1.35 }) })
}
function tanker(kit: Kit, p: Point, yaw: number) {
  const b = kit.clean.put(p, yaw)
  b.box(0x2b4a7d, 2, 1.5, 1.7, { y: 0.4, z: 2.6 }).box(GLASS, 1.8, 0.6, 0.12, { y: 1.1, z: 3.46 }).box(DARK, 1.8, 0.3, 6.4, { y: 0.4 }).cylinder(CREAM, 1.05, 4.6, { y: 1.75, z: -2.9, rx: Math.PI / 2 }, 12).cylinder(0x178a93, 1.08, 0.6, { y: 1.75, z: -0.9, rx: Math.PI / 2 }, 12)
  for (const s of [-1, 1]) for (const z of [-2.2, -1, 2.5]) b.cylinder(DARK, 0.45, 0.3, { x: s * 0.95 - 0.15, y: 0.45, z, rz: -Math.PI / 2 }, 10)
}
