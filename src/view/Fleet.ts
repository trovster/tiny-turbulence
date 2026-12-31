import { CylinderGeometry, Group, Mesh, MeshBasicMaterial } from 'three'
import { CREAM, DARK, GLASS, RED, STEEL, WHITE, WOOD, YELLOW } from './Scenery'
import { Batch, flat, shade } from './Shapes'
import type { Colour, Place } from './Shapes'

type XZ = [number, number]
/** Shared by everything that flies, so one call lights it all up at night. */
const paint = flat()
export const paintMood = (glow: number) => { paint.color.setRGB(1 + glow * 1.5, 1 + glow * 1.15, 1 + glow * 0.75) }
export const solid = (b: Batch) => b.mesh(paint)
export const model = (b: Batch) => { const g = new Group(); g.rotation.order = 'YXZ'; g.add(solid(b)); return g }
/** A flat slab of any outline, whichever way round its corners go: wings and tailplanes. */
const slab = (b: Batch, colour: Colour, corners: XZ[], h: number, place: Place = {}) => {
  const area = corners.reduce((s, [x, z], i) => { const [u, w] = corners[(i + 1) % corners.length]; return s + x * w - u * z }, 0)
  return b.prism(colour, area > 0 ? corners : [...corners].reverse(), h, place)
}
/** A slab standing up along z, its corners given as [along, up]: a fin. */
const fin = (b: Batch, colour: Colour, corners: XZ[], thick: number, place: Place = {}) => slab(b, colour, corners.map(([z, y]): XZ => [y, z]), thick, { ...place, x: (place.x ?? 0) + thick / 2, rz: Math.PI / 2 })
/** Both halves of a wing, from one. */
const pair = (b: Batch, colour: Colour, half: XZ[], h: number, place: Place = {}) => { for (const s of [-1, 1]) slab(b, colour, half.map(([x, z]): XZ => [x * s, z]), h, place) }
/** A tube along z, from `z` on. */
const tube = (b: Batch, colour: Colour, r: number, l: number, place: Place, end = r, sides = 12) => b.cylinder(colour, r, l, { rx: Math.PI / 2, ...place }, sides, end)

/** How high the rack for the parcels is, and how far back (m). */
export const RACK = { y: 2.05, z: -1.15 }
/** The little red plane from the logo, nose along +z with its wheels on y = 0. The propeller spins by itself. */
export class RedPlane {
  readonly root = model(plane())
  private prop = new Group()
  private disc = new Mesh(new CylinderGeometry(1.35, 1.35, 0.03, 20).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: 0xfff6e4, transparent: true, opacity: 0.22, depthWrite: false }))
  constructor() {
    const b = new Batch()
    b.box(CREAM, 0.24, 2.6, 0.08, { y: -1.3 }).box(RED, 0.26, 0.4, 0.09, { y: 0.92 }).box(RED, 0.26, 0.4, 0.09, { y: -1.32 }).cone(YELLOW, 0.3, 0.6, { rx: Math.PI / 2 }, 9)
    this.prop.add(solid(b)); this.prop.position.set(0, 1.32, 4.18); this.disc.position.copy(this.prop.position); this.root.add(this.prop, this.disc)
  }
  /** speed: how hard the engine is working, 0 to 1. */
  spin(dt: number, speed: number) { this.prop.rotation.z += dt * (7 + speed * 34); (this.disc.material as MeshBasicMaterial).opacity = 0.08 + speed * 0.2 }
}
function plane() {
  const b = new Batch(), deep = shade(RED, 0.78)
  // Body: a round nose, a cabin, and a long tail.
  tube(b, YELLOW, 0.86, 0.36, { y: 1.32, z: 3.8 }, 0.62); tube(b, RED, 0.98, 2.2, { y: 1.32, z: 1.62 }, 0.86); tube(b, RED, 0.98, 2.4, { y: 1.32, z: -0.78 }); tube(b, RED, 0.42, 3.4, { y: 1.5, z: -4.1, rx: Math.PI / 2 + 0.055 }, 0.97)
  tube(b, deep, 0.9, 4.6, { y: 1.12, z: -1 }, 0.84)
  for (const s of [-1, 1]) b.box(CREAM, 0.05, 0.2, 6.2, { x: s * 0.93, y: 1.32, z: 0.4, ry: s * -0.03 })
  b.taper(GLASS, 1.42, 0.72, 1.5, 1.06, 0.8, { y: 2.02, z: 0.95 }).taper(0x9fd0d8, 1.2, 0.5, 0.3, 0.96, 0.1, { y: 2.06, z: 1.62, rx: -0.42 }).box(RED, 1.02, 0.08, 0.8, { y: 2.72, z: 0.95 })
  // Wings: low, cream, with yellow tips.
  pair(b, CREAM, [[0.5, 1.55], [3.9, 1.2], [3.9, -0.42], [0.5, -0.75]], 0.24, { y: 0.92 }); pair(b, YELLOW, [[3.9, 1.2], [4.9, 1.02], [5.3, 0.62], [5.3, 0], [3.9, -0.42]], 0.24, { y: 0.92 })
  pair(b, RED, [[3.1, 1.3], [3.55, 1.25], [3.55, -0.38], [3.1, -0.42]], 0.03, { y: 1.16 }); pair(b, 0xd9cdb4, [[1.2, -0.3], [3.8, -0.1], [3.8, -0.42], [1.2, -0.72]], 0.03, { y: 1.16 })
  // Tail.
  pair(b, CREAM, [[0.2, -2.9], [2.05, -3.25], [2.05, -4.05], [0.2, -4.2]], 0.16, { y: 1.6 }); pair(b, YELLOW, [[1.6, -3.17], [2.05, -3.25], [2.05, -4.05], [1.6, -4.1]], 0.04, { y: 1.75 })
  fin(b, RED, [[-2.4, 1.9], [-3.5, 3.5], [-4.3, 3.5], [-4.2, 1.6]], 0.2); fin(b, CREAM, [[-3.25, 3.12], [-3.52, 3.52], [-4.32, 3.52], [-4.3, 3.12]], 0.23)
  // Wheels.
  for (const s of [-1, 1]) b.box(STEEL, 0.12, 0.8, 0.16, { x: s * 1.1, y: 0.4, z: 0.75, rz: s * 0.35 }).cylinder(DARK, 0.42, 0.3, { x: s * 1.32 - 0.15, y: 0.42, z: 0.75, rz: -Math.PI / 2 }, 11).cylinder(YELLOW, 0.17, 0.32, { x: s * 1.32 - 0.16, y: 0.42, z: 0.75, rz: -Math.PI / 2 }, 8)
  b.cylinder(DARK, 0.2, 0.16, { x: -0.08, y: 0.9, z: -4, rz: -Math.PI / 2 }, 8)
  // The rack for the parcels.
  for (const z of [-0.75, 0.75]) b.box(WOOD, 2.7, 0.1, 0.24, { y: RACK.y - 0.1, z: RACK.z + z })
  for (const x of [-1.1, 0, 1.1]) b.box(shade(WOOD, 0.85), 0.24, 0.08, 1.9, { x, y: RACK.y - 0.05, z: RACK.z })
  return b
}
/** Four rotors and a job to do. The thief is in a striped jersey. */
export class Quad {
  readonly root: Group
  private rotors: Mesh[] = []
  constructor(thief: boolean) {
    const b = new Batch(), c = thief ? 0x2b2f3a : 0xf5933a
    b.taper(c, 1.7, 0.62, 2.1, 1.3, 1.6, { y: -0.3 }).box(thief ? RED : 0x7be0ff, 0.5, 0.2, 0.12, { y: -0.12, z: 1.02 }).cylinder(DARK, 0.26, 0.3, { y: -0.56 }, 8)
    if (thief) for (const z of [-0.62, -0.1, 0.42]) b.box(WHITE, 1.72, 0.3, 0.24, { y: -0.27, z }).box(WHITE, 1.36, 0.02, 0.24, { y: 0.32, z })
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(DARK, 0.2, 0.14, 1.7, { x: x * 0.95, y: 0, z: z * 0.95, ry: x * z * Math.PI / 4 }).cylinder(STEEL, 0.17, 0.4, { x: x * 1.5, y: 0, z: z * 1.5 }, 7)
    this.root = model(b)
    for (const x of [-1, 1]) for (const z of [-1, 1]) { const m = new Mesh(new CylinderGeometry(0.98, 0.98, 0.04, 16), new MeshBasicMaterial({ color: thief ? 0x9aa2b0 : 0xfff6e4, transparent: true, opacity: 0.45, depthWrite: false })), blade = solid(new Batch().box(DARK, 1.85, 0.05, 0.13)); m.position.set(x * 1.5, 0.46, z * 1.5); m.add(blade); this.rotors.push(m); this.root.add(m) }
  }
  spin(dt: number) { for (const [i, m] of this.rotors.entries()) m.rotation.y += dt * (i % 2 ? 31 : -31) }
}
/** An airliner, nose along +z. */
export function airliner() {
  const b = new Batch(), TEAL = 0x178a93, grey = shade(WHITE, 0.88)
  b.blob(WHITE, 1.7, { z: 9.6, sz: 2 }, 2); tube(b, WHITE, 1.7, 15.5, { z: -5.9 }); tube(b, WHITE, 0.4, 7, { y: 0.55, z: -12.8, rx: Math.PI / 2 + 0.08 }, 1.7); tube(b, TEAL, 1.73, 1.8, { z: -5 }); tube(b, shade(TEAL, 1.3), 1.73, 0.5, { z: -2.8 })
  b.box(GLASS, 1.9, 0.4, 1, { y: 1, z: 11, rx: 0.55 })
  for (let i = 0; i < 14; i++) for (const s of [-1, 1]) b.box(0x3d5566, 0.12, 0.4, 0.36, { x: s * 1.6, y: 0.25, z: -4.4 + i * 0.92 })
  pair(b, grey, [[1.2, 4], [11.6, -2.6], [11.6, -4], [4, -1.4], [1.2, -1]], 0.3, { y: -0.7 }); pair(b, TEAL, [[10.6, -1.97], [11.8, -2.7], [11.8, -4.05], [10.6, -3.66]], 0.5, { y: -0.7 })
  pair(b, grey, [[0.3, -9.2], [4.6, -11.9], [4.6, -12.9], [0.3, -12.2]], 0.2, { y: 0.8 }); fin(b, TEAL, [[-7.8, 1.2], [-11.4, 5], [-13, 5], [-12.6, 1]], 0.3)
  for (const s of [-1, 1]) { tube(b, 0xd9dcdc, 0.85, 2.8, { x: s * 5, y: -1.2, z: 0.6 }, 0.95); tube(b, TEAL, 0.98, 0.4, { x: s * 5, y: -1.2, z: 3.3 }, 0.98); tube(b, DARK, 0.75, 0.06, { x: s * 5, y: -1.2, z: 3.68 }) }
  return b
}
/** The other thing that flies over at Christmas. */
export function sleigh() {
  const b = new Batch(), k = 1.7
  b.offset = { sx: k, sy: k, sz: k, z: -5 }
  b.taper(RED, 2.4, 1.2, 3.6, 3, 4.2, { y: 0.4 }).box(YELLOW, 3.1, 0.16, 0.24, { y: 1.55, z: 2 }).box(YELLOW, 3.1, 0.16, 0.24, { y: 1.55, z: -2 })
  for (const s of [-1, 1]) b.box(YELLOW, 0.16, 0.16, 4.8, { x: s * 1.1, y: -0.1, z: 0.2 }).box(YELLOW, 0.14, 0.6, 0.14, { x: s * 1.1, y: 0, z: 1.2 }).box(YELLOW, 0.14, 0.6, 0.14, { x: s * 1.1, y: 0, z: -1.2 })
  b.blob(0x7a5a3a, 1.35, { y: 1.8, z: -1, sy: 1.1 }).blob(0x8f6a44, 0.5, { y: 3.2, z: -1 })
  b.cylinder(RED, 0.8, 1.2, { y: 1.3, z: 0.9 }, 10, 0.55).blob(0xf3c7a0, 0.42, { y: 2.75, z: 0.95 }).blob(WHITE, 0.4, { y: 2.55, z: 1.2 }).cone(RED, 0.42, 0.9, { y: 3, z: 0.9, rx: -0.3 }).blob(WHITE, 0.16, { y: 3.9, z: 0.62 }).cylinder(WHITE, 0.46, 0.16, { y: 2.95, z: 0.92 }, 10)
  for (let i = 0; i < 6; i++) {
    const x = i % 2 ? 0.85 : -0.85, z = 4.4 + Math.floor(i / 2) * 2.7, up = 0.5 + Math.floor(i / 2) * 0.25
    b.box(0x9a6a44, 0.62, 0.7, 1.5, { x, y: up, z }).box(0x9a6a44, 0.34, 0.8, 0.36, { x, y: up + 0.5, z: z + 0.8, rx: 0.4 }).box(0x8a5c3a, 0.36, 0.36, 0.7, { x, y: up + 1.2, z: z + 1.15 }).blob(i === 5 ? 0xff3a2a : DARK, i === 5 ? 0.22 : 0.11, { x, y: up + 1.36, z: z + 1.55 })
    for (const s of [-1, 1]) { b.box(CREAM, 0.08, 0.7, 0.08, { x: x + s * 0.2, y: up + 1.5, z: z + 0.95, rz: s * -0.5 }).box(CREAM, 0.07, 0.4, 0.07, { x: x + s * 0.45, y: up + 1.9, z: z + 0.95, rz: s * 0.5 }); for (const e of [-1, 1]) b.box(0x7a5236, 0.14, 0.7, 0.14, { x: x + s * 0.2, y: up - 0.6, z: z + e * 0.6, rx: e * -0.5 }) }
  }
  for (const s of [-1, 1]) b.box(0x7c3a2a, 0.07, 0.07, 9, { x: s * 0.35, y: 1.3, z: 6 })
  return b
}
/** A parachute for a parcel. */
export function canopy() {
  const b = new Batch()
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, e = (i + 1) / 8 * Math.PI * 2, c = i % 2 ? 0xff8a3c : 0xfff6e4; b.prism(c, [[0, 0], [Math.cos(a) * 1.9, Math.sin(a) * 1.9], [Math.cos(e) * 1.9, Math.sin(e) * 1.9]], 0.5, { y: 2.6 }, 0.55) }
  for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) b.box(CREAM, 0.05, 2.1, 0.05, { x: x * 0.75, y: 0.9, z: z * 0.75, rz: x * -0.42, rx: z * 0.42 })
  return b
}
