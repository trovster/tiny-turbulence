import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import { modules } from './harness.mjs'

const { server, result: [{ Round, SHIFTS }, { STRIPS }, { ahead, angle, bearing, clamp, far, seen }] } = await modules(['game/Round', 'game/Country', 'game/Space'])
after(() => server.close())
const DT = 1 / 120, DELAY = 0.2, OFF = { steer: 0, throttle: 0, brake: 0, descend: false, horn: false }

/** Somebody at a keyboard: every key is down or up, they react late, and all they know is what the game tells them. */
function person(r) {
  const late = []; let leg = 'join', wide = 0, was, rate = 0, steer = 0
  const keys = () => {
    const { plane: p, target: to } = r, d = { ...OFF }
    const press = d => { late.push(d); return late.length > DELAY / DT ? late.shift() : OFF }
    if (p.grounded) { // drive to where the arrow points, or else stop for a parcel, or else turn into the wind and go
      leg = 'join'
      const drive = to.kind === 'terminal' || to.kind === 'start', s = STRIPS[r.here], off = angle((drive ? bearing(p, r.route ?? to) : s ? r.into(s) : p.yaw) - p.yaw), slow = drive || Math.abs(off) > 0.3
      if (!drive && r.calling || to.kind === 'terminal' && far(p, to) < 5) return press({ ...d, brake: 1 })
      return press({ ...d, steer: Math.abs(off) > 0.2 ? -Math.sign(off) : 0, throttle: !slow || p.v < (Math.abs(off) > 0.6 ? 2 : 6) ? 1 : 0 })
    }
    let want, goal = to
    if (to.stop === undefined) { want = bearing(p, to); d.descend = to.kind === 'parcel' && far(p, to) < 85 && Math.abs(angle(want - p.track)) < 0.45; d.horn = to.kind === 'drone' }
    else {
      const s = STRIPS[to.stop], line = { ...s, yaw: r.into(s) }, at = seen(line, p), start = -s.length / 2, join = ahead(line, start - 78)
      if (leg === 'join' && (far(p, join) < 24 || at.ahead < start - 40 && Math.abs(at.left) < 9 && Math.abs(angle(line.yaw - p.track)) < 0.5)) leg = 'final'
      else if (leg === 'final' && (at.ahead > -start || at.ahead < start - 130 || Math.abs(at.left) > 45)) leg = 'join'
      if (leg === 'join') { goal = join; want = bearing(p, join) } else { goal = undefined; want = line.yaw - clamp(at.left * 0.04, -0.7, 0.7); d.descend = at.ahead > start - 62 && Math.abs(at.left) < 12 }
    }
    let off = angle(want - p.track)
    if (goal && Math.abs(off) > 0.7 && far(goal, p) < 62) wide = 1.6 // too close to turn on to: fly on, then come back
    if ((wide -= DT) > 0) { off = 0; d.descend = false }
    rate += (angle(p.track - (was ?? p.track)) / DT - rate) * 0.05; was = p.track; off -= rate * 0.45 // sees where the turn is going
    d.steer = Math.abs(off) < (d.descend ? 0.3 : 0.16) || r.sway > 0.72 ? 0 : -Math.sign(off)
    if (r.onboard > 3 && Math.abs(off) > 0.3) d.brake = 1 // "Slow down to turn"
    if (r.flocks.some(f => f.together && far(f, p) < 48)) d.horn = true
    return press(d)
  }
  return () => { const d = keys(); steer += Math.sign(d.steer - steer) * Math.min(Math.abs(d.steer - steer), (d.steer && d.steer * steer >= 0 ? 4 : 7) * DT); return { ...d, steer } } // as Input.ts does
}

for (const def of SHIFTS) test(`somebody with slow reactions gets through ${def.name}`, () => {
  const r = new Round(def), next = person(r); let stuck = 0
  while (!r.done && r.time < def.par * 2) { r.step(DT, next()); r.events = []; stuck = r.stuck && r.time && r.plane.v < 1.6 ? stuck + DT : 0; if (stuck > 3) { r.recover(); stuck = 0 } }
  assert(r.done, `still ${r.waiting.length} to collect, and ${r.lost} lost`); assert(r.lost < 8, `${r.lost} lost`)
})
