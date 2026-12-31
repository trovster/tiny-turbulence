import { atAirport, clearing, STRIPS } from './Country'
import { CRUISE, IDLE, SLOW } from './Plane'
import type { Drive } from './Plane'
import { ahead, angle, bearing, clamp, far, seen } from './Space'
import type { Pose } from './Space'
import type { Round } from './Round'

const FULL = Math.PI * 2
/** How far round that is, in one direction. A little too far already is a small turn back, not another time round. */
const turnOf = (a: number) => { const t = ((a % FULL) + FULL) % FULL; return t > FULL - 0.45 ? t - FULL : t }
/** The shortest way from one pose to another when you can only turn in circles of radius `r`: turn, fly straight, turn. Says which way to turn first (1 is right), and how far (radians). */
export function approach(from: Pose, to: Pose, r: number) {
  let best = { side: 1, turn: 0, length: Infinity }
  for (const a of [1, -1]) for (const b of [1, -1]) { // the side that each circle is on
    const c = ahead(from, 0, -a * r), e = ahead(to, 0, -b * r), d = far(c, e), line = bearing(c, e)
    if (a !== b && d < r * 2) continue
    const way = a === b ? line : line - a * Math.asin(2 * r / d) // the last is a tangent that crosses over
    const straight = a === b ? d : Math.sqrt(d * d - 4 * r * r), first = turnOf(a * (from.yaw - way)), last = turnOf(b * (way - to.yaw)), length = (Math.abs(first) + Math.abs(last)) * r + straight
    if (length < best.length) best = { side: a, turn: first, length }
  }
  return best
}

/** Flies a shift: it sets the times to beat, and plays behind the title. */
export class Bot {
  private round: Round
  private final = false
  private back = false
  private away = false
  private climbing = false
  constructor(round: Round) { this.round = round }
  input(): Drive {
    const { round: r } = this, { plane, target } = r
    if (r.busy || r.done || r.spun > 0) return IDLE
    const horn = r.flocks.some(f => f.together && far(f, plane) < 42 && Math.abs(angle(bearing(plane, f) - plane.track)) < 1) || r.drones.some(d => (d.thief && r.onboard || d.carried) && far(d, plane) < 45)
    if (plane.grounded) { this.final = false; this.climbing = true; return this.roll() }
    if (this.climbing &&= plane.y < 11) return { ...IDLE, horn } // straight on until it's above the rooftops
    const duck = plane.y > 9.5 && [8, 20, 32].some(m => (r.airliner?.rough(ahead({ ...plane, yaw: plane.track }, m)) ?? 0) > 0.15) // under the wake
    if (target.stop === undefined) { // straight at it, or straight on for a while if it's too close to turn towards
      const d = far(plane, target), off = Math.abs(angle(bearing(plane, target) - plane.track))
      this.away = this.away ? d < 78 : d < 50 && off > 0.5
      const low = target.kind === 'parcel' && d < 40 && off < 0.5 && [6, 14, 22, 30].every(m => m > d || clearing(ahead({ ...plane, yaw: plane.track }, m), r.posts) > 5.6)
      return { ...(this.away ? { ...IDLE, steer: 0.22 } : this.head(bearing(plane, target))), descend: low || duck, brake: target.kind === 'parcel' && d < 70 ? 1 : 0, horn }
    }
    // Come round to the start of a line that ends on the strip, facing the wind.
    const s = STRIPS[target.stop], yaw = r.into(s), line = { ...s, yaw }, at = seen(line, plane), start = -s.length / 2
    const lined = Math.abs(at.left) < 11 && Math.abs(angle(yaw - plane.track)) < 0.55 && at.ahead < start - 22
    if (lined) this.final = true
    if (this.final && (at.ahead > s.length / 2 - 24 || Math.abs(at.left) > 18)) this.final = false // round again
    if (this.final) {
      const off = angle(yaw - clamp(at.left * 0.055, -0.6, 0.6) - plane.track)
      return { ...IDLE, steer: clamp(-off * 1.8, -0.8, 0.8), descend: at.ahead > start - 68, brake: at.ahead > start - 95 ? 1 : 0, horn }
    }
    // The air carries everything along with it, so plan as if it were still and the strip were moving the other way.
    const slow = r.onboard > 2, v = slow ? SLOW : CRUISE, { x, z } = r.wind, turn = v / (0.92 * this.most * (1 - r.onboard * 0.045)), crab = yaw - Math.asin((x * Math.cos(yaw) - z * Math.sin(yaw)) / v)
    let way = { side: 1, turn: 0, length: Infinity }
    for (const out of [26, 42, 60, 80, 105]) { // join the line wherever it's quickest
      const gate = ahead(line, start - out)
      let to = { side: 1, turn: 0, length: far(plane, gate) }
      for (let i = 0; i < 4; i++) { const t = to.length / v; to = approach(plane, { x: gate.x - x * t, z: gate.z - z * t, yaw: crab }, turn) }
      if (to.length + out < way.length) way = { ...to, length: to.length + out }
    }
    if (Math.abs(way.turn) > 0.03) return { ...IDLE, steer: way.side * this.most * clamp(way.turn * 2.5, -1, 1), brake: slow ? 1 : 0, descend: duck, horn }
    return { ...IDLE, horn, descend: duck, brake: slow ? 1 : 0, throttle: way.length > 260 && !r.onboard ? 1 : 0 }
  }
  /** The most that it will turn without tipping the stack over. */
  private get most() { return Math.min(1, 0.95 - this.round.onboard * 0.075) }
  private head(yaw: number): Drive { const off = angle(yaw - this.round.plane.track); return { ...IDLE, steer: clamp(-off * 1.6, -this.most, this.most) } }
  /** On the ground: stop if there's a reason to, find room for a run up, turn into the wind and go. */
  private roll(): Drive {
    const { round: r } = this, { plane, target, route } = r, s = STRIPS[r.here]
    const go = (way: number, most: number): Drive => { const off = angle(way - plane.yaw), v = Math.abs(off) > 0.5 ? 2.5 : most; return { ...IDLE, steer: clamp(-off * 2, -1, 1), throttle: plane.v < v ? 1 : 0, brake: plane.v > v + 1 ? 1 : 0 } }
    if (route) return target.kind === 'terminal' && far(plane, target) < 3 ? { ...IDLE, brake: 1 } : go(bearing(plane, route), route.metres < 14 ? 4 : 8)
    if (!s || r.calling) return { ...IDLE, brake: 1 }
    const yaw = r.into(s), at = seen({ ...s, yaw }, plane)
    this.back = target.kind === 'start' || this.back && at.ahead > -6 && !atAirport(plane)
    if (this.back) return go(yaw + Math.PI + clamp(at.left * 0.08, -0.5, 0.5), 7)
    const off = angle(yaw - clamp(at.left * 0.05, -0.4, 0.4) - plane.yaw)
    return { ...IDLE, steer: clamp(-off * 2, -1, 1), throttle: Math.abs(off) < 0.35 && r.settled ? 1 : 0, brake: r.settled ? 0 : 1 } // see which way the windsock ends up
  }
}
