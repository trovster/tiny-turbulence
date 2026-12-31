import { Color, Group, Mesh, MeshBasicMaterial } from 'three'
import type { Point } from '../game/Space'
import { Batch } from './Shapes'
import type { Colour } from './Shapes'

const CREAM = 0xfff6e4, INK = 0x161d3d
/** A dashed ring on the grass, with a dark edge so that it shows on snow. It is drawn in `colour`. */
export function ring(radius: number, colour: Colour, thick = 0.5) {
  const g = new Batch(), n = Math.max(8, Math.round(radius * 2.2)) * 2, r = (a: number, d: number): [number, number] => [Math.cos(a) * d, Math.sin(a) * d]
  for (const [c, grow, y] of [[INK, 0.14, 0], [colour, 0, 0.012]] as const) for (let i = 0; i < n; i += 2) {
    const e = grow / radius, a = i / n * Math.PI * 2 - e, b = (i + 1.3) / n * Math.PI * 2 + e
    g.poly(c, [r(a, radius - thick - grow), r(b, radius - thick - grow), r(b, radius + grow), r(a, radius + grow)], { y })
  }
  const m = new Mesh(g.geometry(), new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }))
  m.renderOrder = 3; m.position.y = 0.1
  return m
}
/** Chevrons along the way in to a strip. They lie along +z, which is the way to fly, and end at z = 0. */
export function chevrons(count = 4) {
  const g = new Batch(), v = (z: number, w: number, t: number, e: number): [number, number][] => [[0, z + e], [w + e, z - w * 0.8 - e * 0.4], [w + e, z - w * 0.8 - t - e], [0, z - t - e], [-w - e, z - w * 0.8 - t - e], [-w - e, z - w * 0.8 - e * 0.4]]
  for (let i = 0; i < count; i++) for (const [c, e, y] of [[INK, 0.24, 0], [CREAM, 0, 0.012]] as const) { const [a, b, d, m, f, h] = v(-16 * i, 4, 1.7, e); g.poly(c, [a, h, f, m], { y }).poly(c, [a, m, d, b], { y }) }
  const m = new Mesh(g.geometry(), new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false }))
  m.renderOrder = 3; m.position.y = 0.14
  return m
}
/** The arrow round the plane, and the marker that bounces over whatever it points at. */
export class Pointers {
  readonly root = new Group()
  private arrow = new Group()
  private marker = new Group()
  private tint = new MeshBasicMaterial({ color: CREAM, depthTest: false, transparent: true })
  constructor() {
    const arrow = (grow: number): [number, number][] => [[0, 1.5 + grow * 1.5], [1.25 + grow * 1.3, -0.35 - grow * 0.4], [0.5 + grow, -0.35 - grow * 0.4], [0.5 + grow, -1.2 - grow], [-0.5 - grow, -1.2 - grow], [-0.5 - grow, -0.35 - grow * 0.4], [-1.25 - grow * 1.3, -0.35 - grow * 0.4]]
    const dark = new MeshBasicMaterial({ color: INK, depthTest: false, transparent: true })
    const outline = new Mesh(new Batch().poly(INK, arrow(0.24)).geometry(), dark), face = new Mesh(new Batch().poly(CREAM, arrow(0)).geometry(), this.tint)
    outline.renderOrder = 20; face.renderOrder = 21; this.arrow.add(outline, face)
    const cone = new Mesh(new Batch().cone(CREAM, 1, 1.5, { y: 1.5, rx: Math.PI }, 4).geometry(), this.tint), shell = new Mesh(new Batch().cone(INK, 1.32, 1.95, { y: 1.72, rx: Math.PI }, 4).geometry(), dark)
    shell.renderOrder = 18; cone.renderOrder = 19; this.marker.add(shell, cone)
    this.root.add(this.arrow, this.marker)
  }
  /** round: how far out from the plane the arrow goes. close: no arrow within this distance. via: where to go first, and how far it is that way. Returns where to write the distance, if there's an arrow. */
  update(at: Point & { y: number }, to: Point | undefined, time: number, colour: Colour, { round = 8.5, close = 13, high = 4.6, via }: { round?: number; close?: number; high?: number; via?: Point & { metres: number } } = {}) {
    const go = via ?? to, dx = go ? go.x - at.x : 0, dz = go ? go.z - at.z : 0, d = Math.hypot(dx, dz) || 1, far = via?.metres ?? d, on = !!to && far > close, x = at.x + dx / d * round, z = at.z + dz / d * round
    this.arrow.visible = on; this.marker.visible = !!to; this.tint.color.copy(new Color(colour))
    if (!to) return
    this.arrow.position.set(x, at.y, z); this.arrow.rotation.y = Math.atan2(dx, dz); this.arrow.scale.setScalar(1.35 + Math.sin(time * 6) * 0.07)
    this.marker.position.set(to.x, high + Math.abs(Math.sin(time * 4)) * 1.1, to.z); this.marker.rotation.y = time * 2; this.marker.scale.setScalar(1.35)
    return on ? { x: x + dx / d * 3.4, z: z + dz / d * 3.4, side: dx / d, metres: Math.max(10, Math.round(far / 10) * 10) } : undefined
  }
}
