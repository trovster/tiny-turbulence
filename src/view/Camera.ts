import { PerspectiveCamera, Vector3 } from 'three'
import type { Point } from '../game/Space'

const FOV = 40, VIEW = 2 * Math.tan(FOV / 2 * Math.PI / 180) // metres seen from top to bottom, per metre of height
export interface Framing { /** How far it leans back from straight down (degrees). */ tilt: number; /** Height when still and at full speed (m). */ low: number; high: number; /** Full speed (m/s). */ top: number; /** Always show at least this many metres across, so portrait pulls back. */ narrowest: number; /** Seconds that it looks ahead. */ lead: number }

/** Looks down on the plane, north up. Rises with speed and looks ahead. */
export class Overhead {
  readonly camera = new PerspectiveCamera(FOV, 1, 8, 700)
  readonly focus = new Vector3()
  /** How far away the edge of the picture is (m), for fitting shadows. */
  reach = 30
  framing: Framing
  private height = 0
  private lead = new Vector3()
  private jolt = 0
  private aspect = 1
  constructor(framing: Framing) { this.framing = framing; this.height = framing.low }
  resize(width: number, height: number) { this.aspect = width / height; this.camera.aspect = this.aspect; this.camera.updateProjectionMatrix() }
  shake(amount: number) { if (!matchMedia('(prefers-reduced-motion: reduce)').matches) this.jolt = Math.min(1.1, Math.max(this.jolt, amount)) }
  /** aside: share of the picture's width to shift the plane to the right, for the title screen. */
  update(at: Point, v: { gx: number; gz: number }, dt: number, aside = 0, snap = false) {
    const { tilt, low, high, top, narrowest, lead } = this.framing, lean = tilt * Math.PI / 180, k = snap ? 1 : 1 - Math.exp(-1.6 * dt), speed = Math.min(1, Math.hypot(v.gx, v.gz) / top)
    this.height += (Math.max(low + (high - low) * speed, narrowest / (VIEW * this.aspect)) - this.height) * k
    this.lead.lerp(new Vector3(v.gx, 0, v.gz).multiplyScalar(lead), k)
    const deep = this.height * VIEW, wide = deep * this.aspect
    this.reach = Math.hypot(deep / Math.cos(lean), wide) / 2 + 8
    // On a narrow screen don't look so far to the side that the plane leaves the picture.
    const lx = Math.max(-wide * 0.3, Math.min(wide * 0.3, this.lead.x)), lz = Math.max(-deep * 0.28, Math.min(deep * 0.28, this.lead.z))
    this.focus.set(at.x + (aside ? lx * 0.3 : lx) - wide * aside, 0, at.z + (aside ? -deep * 0.03 : lz))
    this.jolt *= Math.exp(-5 * dt)
    const t = performance.now() / 1000, sx = Math.sin(t * 61) * this.jolt * 0.5, sz = Math.cos(t * 47) * this.jolt * 0.5
    this.camera.position.set(this.focus.x + sx, Math.cos(lean) * this.height, this.focus.z + Math.sin(lean) * this.height + sz)
    this.camera.lookAt(this.focus.x + sx, 0, this.focus.z + sz)
  }
}
