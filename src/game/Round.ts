import { AIRPORT, atAirport, BAY, clearing, CORNERS, DEPTH, HEDGES, onStrip, onTarmac, RUNWAYS, standing, STRIPS, taxi, TERMINALS, WIDTH } from './Country'
import type { Post, Strip } from './Country'
import { Airliner, CORE, Drone, Flock, inside, Tornado } from './Hazards'
import { FAST, IDLE, NOSE, Plane, SPAN, TAXI } from './Plane'
import type { Drive } from './Plane'
import { ahead, angle, bearing, beside, clamp, far, seen } from './Space'
import type { Point, Pose } from './Space'

export type ShiftId = 'morning' | 'crosswind' | 'night' | 'storm' | 'christmas'
export interface ShiftDef {
  id: ShiftId; name: string
  /** The strips to call at, as indexes into STRIPS, and which of the airport's terminals has its parcel. */
  stops: number[]; terminal?: number
  /** Where the wind blows to at each stage (degrees, 90 is east), and how hard (m/s). gusts: how lumpy it is, 0 to 1. */
  winds: number[]; wind: number; gusts: number
  birds: number; drones: number; tornados: number; airliner: boolean
  /** The time to beat (s): a little slower than the bot in tests/bot.test.mjs. */
  par: number
}
export const SHIFTS: ShiftDef[] = [
  { id: 'morning', name: 'Morning', stops: [1, 2, 4, 5, 7], terminal: 0, winds: [265, 300, 280, 240, 280, 95], wind: 3.4, gusts: 0.15, birds: 1, drones: 0, tornados: 0, airliner: false, par: 225 },
  { id: 'crosswind', name: 'Crosswind', stops: [7, 6, 3, 5, 4], terminal: 1, winds: [30, 300, 130, 250, 280, 300], wind: 5.6, gusts: 0.3, birds: 2, drones: 2, tornados: 0, airliner: false, par: 250 },
  { id: 'night', name: 'Night', stops: [8, 4, 5, 6, 7], terminal: 2, winds: [265, 110, 100, 260, 10, 190], wind: 4.4, gusts: 0.3, birds: 0, drones: 3, tornados: 0, airliner: true, par: 235 },
  { id: 'storm', name: 'Storm', stops: [7, 3, 8, 2, 1], terminal: 1, winds: [70, 300, 240, 300, 80, 50], wind: 6.6, gusts: 0.75, birds: 1, drones: 0, tornados: 2, airliner: false, par: 270 },
  { id: 'christmas', name: 'Christmas', stops: [2, 4, 5, 3, 7], terminal: 0, winds: [300, 100, 240, 300, 260, 80], wind: 5, gusts: 0.45, birds: 2, drones: 3, tornados: 0, airliner: true, par: 240 },
]
export const CAPACITY = 5
export const starsFor = (def: ShiftDef, time: number, socks: number) => [true, time <= def.par, socks === 0]

export type Bill = 'tree' | 'hedge' | 'drone' | 'sock' | 'roof' | 'jet'
/** What you pay for hitting, how much (£), and why. */
export const BILLS: Record<Bill, { cost: number; why: string }> = {
  tree: { cost: 20, why: 'That tree was older than you' }, hedge: { cost: 50, why: 'That hedge won prizes' }, drone: { cost: 150, why: 'That drone was a birthday present' },
  sock: { cost: 250, why: 'You didn’t mind the windsock' }, roof: { cost: 400, why: 'That roof was nearly paid for' }, jet: { cost: 500, why: 'Tiny Air only has the two' },
}
const GRACE = 1.3 // seconds before anything else can be lost
export const FALL = 1.7 // seconds that a parcel spends under its parachute
/** How low and how close to be to snatch a parcel off the grass (m). */
export const SNATCH = { high: 10, wide: 10 }
/** How far away the horn can be heard (m). */
export const EARSHOT = 52

/** from: the strip that it came from. look: its shape, 0 to 4. */
export interface Parcel { from: number; look: number }
export interface Loose extends Point { id: number; age: number; item: Parcel }
export type TargetKind = 'strip' | 'office' | 'parcel' | 'drone' | 'terminal' | 'start'
export type EventType = 'airborne' | 'touch' | 'load' | 'unload' | 'pickup' | 'knock' | 'bump' | 'bill' | 'scatter' | 'birds' | 'pinched' | 'dropped' | 'caught' | 'flung' | 'overhead' | 'wake' | 'wind' | 'edge' | 'around' | 'ready' | 'wrong' | 'done'
export interface RoundEvent { type: EventType; at: Point & { y: number }; power?: number; item?: Parcel; loose?: Loose; bill?: Bill; stop?: number }

/** A stack of parcels. It chases the way that it's tipped, and goes past it. */
export class Balance {
  lean = 0; rate = 0
  step(dt: number, target: number, stiff: number, damp: number) { this.rate += ((target - this.lean) * stiff - this.rate * damp) * dt; this.lean += this.rate * dt }
}

/** One shift: the whole game without any drawing. */
export class Round {
  readonly def: ShiftDef
  readonly plane = new Plane()
  readonly posts: Post[] = standing()
  readonly flocks: Flock[]; readonly drones: Drone<Parcel>[]; readonly tornados: Tornado[]; readonly airliner?: Airliner
  events: RoundEvent[] = []
  /** Seconds since the start of the shift, and since it was set up. */
  time = 0; clock = 0
  running = false; done = false
  /** Parcels are going on or off: the plane can't be moved. */
  busy = false
  /** On the plane, from the bottom up. The last is the first to be lost. */
  stack: Parcel[] = []
  readonly tower = new Balance()
  dropped: Loose[] = []
  /** The strips that still have a parcel waiting. */
  waiting: number[]
  /** The wind, without what the tornados add. */
  wind: Point = { x: 0, z: 0 }
  /** Seconds left of being spun round by a tornado. */
  spun = 0
  lost = 0
  readonly hits: Record<Bill, number> = { tree: 0, hedge: 0, drone: 0, sock: 0, roof: 0, jet: 0 }
  private spinner?: Tornado
  /** Whether it had to go somewhere else to take off, a moment ago, and the terminal that has already been told it's the wrong one. */
  private astray = false; private asked = -1
  private blows: number; private stage = 0
  private next = 0; private grace = 0; private wait = 0; private ids = 0; private warned = -99; private dizzy = 0; private felt = -99; private passing?: Strip

  constructor(def: ShiftDef) {
    this.def = def; this.waiting = [...def.stops]
    this.flocks = Array.from({ length: def.birds }, (_, i) => new Flock(i)); this.drones = Array.from({ length: def.drones }, (_, i) => new Drone<Parcel>(i)); this.tornados = Array.from({ length: def.tornados }, (_, i) => new Tornado(i))
    if (def.airliner) this.airliner = new Airliner(def.stops[0], 33)
    this.blows = def.winds[0] * Math.PI / 180; this.breeze(0)
    this.plane.put(this.parked(STRIPS[0])); this.choose()
  }
  get onboard() { return this.stack.length }
  get owed() { return (Object.keys(BILLS) as Bill[]).reduce((sum, b) => sum + this.hits[b] * BILLS[b].cost, 0) }
  /** How near the stack is to losing its top parcel, 0 to 1. */
  get sway() { return this.onboard ? Math.min(1, Math.abs(this.tower.lean) / this.limit) : 0 }
  private get limit() { return 0.75 - this.onboard * 0.066 }
  /** The drone that has one of ours. */
  get pinched() { return this.drones.find(d => d.carried) }
  /** The terminal that has this shift's parcel. */
  get terminal() { return TERMINALS[this.def.terminal ?? 0] }
  /** The strip to land on or take off from at a stop: at the airport, whichever runway faces the wind best. */
  private strip(stop: number) { return stop === AIRPORT ? this.runway : stop }
  private get runway() { const { x, z } = this.steady, along = (i: number) => Math.abs(x * Math.sin(STRIPS[i].yaw) + z * Math.cos(STRIPS[i].yaw)); return RUNWAYS.reduce((a, b) => along(b) > along(a) ? b : a) }
  /** Which strip it's on, or which runway to use from anywhere at the airport. */
  get here() { const { plane } = this; return atAirport(plane) ? this.runway : STRIPS.indexOf(onStrip(plane)!) }
  /** Whether there's a parcel to collect or drop off where it has landed. */
  get calling() { const { here } = this, stop = RUNWAYS.includes(here) ? AIRPORT : here; return this.waiting.includes(stop) || stop === 0 && this.onboard === CAPACITY }
  /** Where to go for a run up, once there's nothing left to do here: the start of the strip, unless it already has more than half of it to go. */
  private get start(): Pose & { stop: number } | undefined {
    const { plane, here } = this
    if (!plane.grounded || this.busy || this.done || here < 0 || this.calling || plane.v > TAXI + 1) return
    const s = STRIPS[here], yaw = this.into(s)
    if (!this.astray && plane.v > 1 && Math.abs(angle(yaw - plane.yaw)) < 1) return // already on its way
    return onStrip(plane) === s && seen({ ...s, yaw }, plane).ahead <= 0 ? undefined : { ...this.parked(s), stop: here }
  }
  /** Where the arrow points: room to take off first, then a parcel on the grass, then one in the air, then the next strip or terminal. */
  get target(): Point & { kind: TargetKind; stop?: number } {
    const [p] = this.dropped, d = this.pinched, start = this.start
    if (start) return { x: start.x, z: start.z, kind: 'start', stop: start.stop }
    if (this.plane.grounded && this.waiting.includes(AIRPORT) && atAirport(this.plane)) return { ...this.terminal.bay, kind: 'terminal', stop: this.runway }
    if (p) return { x: p.x, z: p.z, kind: 'parcel' }
    if (d) return { x: d.x, z: d.z, kind: 'drone' }
    const stop = this.strip(this.next), { x, z } = STRIPS[stop]
    return { x, z, kind: stop ? 'strip' : 'office', stop }
  }
  /** The way that the wind is blowing, once it has finished going round. */
  private get steady(): Point { const { winds } = this.def, a = winds[Math.min(this.stage, winds.length - 1)] * Math.PI / 180; return { x: Math.sin(a), z: Math.cos(a) } }
  /** At the airport, the next corner of the yellow lines on the way to a terminal or the start of a runway, and how far it is in all (m). */
  get route() {
    const { plane, target: { kind, stop } } = this
    if (!atAirport(plane) || kind !== 'terminal' && kind !== 'start') return
    if (kind === 'terminal') return taxi(plane, CORNERS.length - TERMINALS.length + TERMINALS.indexOf(this.terminal))
    const s = STRIPS[stop!], line = { ...s, yaw: this.into(s) }, [a, b] = stop === RUNWAYS[0] ? [0, 1] : [2, 3]
    return taxi(plane, seen(line, CORNERS[a]).ahead < seen(line, CORNERS[b]).ahead ? a : b)
  }
  /** Which way to land on a strip: the way that faces the wind. */
  into(s: Strip) { const { x, z } = this.steady; return x * Math.sin(s.yaw) + z * Math.cos(s.yaw) <= 0 ? s.yaw : angle(s.yaw + Math.PI) }
  /** At the end of a strip, facing the wind. */
  private parked(s: Strip): Pose { const yaw = this.into(s); return { ...ahead({ ...s, yaw }, 6 - s.length / 2), yaw } }
  private emit(type: EventType, more: Partial<RoundEvent> = {}) { const { x, y, z } = this.plane; this.events.push({ type, at: { x, y, z }, ...more }) }
  /** The nearest strip with a parcel is next, and the sorting office once there are none. */
  private choose() { this.next = this.waiting.length ? this.waiting.reduce((a, b) => far(STRIPS[b], this.plane) < far(STRIPS[a], this.plane) ? b : a) : 0 }

  private get veer() { const { winds } = this.def; return angle(winds[Math.min(this.stage, winds.length - 1)] * Math.PI / 180 - this.blows) }
  /** Whether the wind has stopped going round. */
  get settled() { return Math.abs(this.veer) < 0.05 }
  /** The wind goes round slowly to where it's going next, and comes in gusts. */
  private breeze(dt: number) {
    const { wind, gusts } = this.def, t = this.clock
    this.blows += clamp(this.veer, -0.7 * dt, 0.7 * dt)
    const k = wind * (1 + gusts * 0.3 * (Math.sin(t * 0.9) + Math.sin(t * 2.3 + 1)) / 2)
    this.wind = { x: Math.sin(this.blows) * k, z: Math.cos(this.blows) * k }
  }
  /** All the air that is moving where the plane is. */
  private get air(): Point {
    const air = { ...this.wind }
    if (!this.plane.grounded && this.dizzy <= 0) for (const t of this.tornados) { const p = t.pull(this.plane); air.x += p.x; air.z += p.z }
    return air
  }

  step(dt: number, input: Drive) {
    const { plane } = this
    if (this.busy || this.done) input = IDLE
    else if (input.throttle || !plane.grounded) this.running = true
    if (this.running && !this.done) this.time += dt
    this.clock += dt; this.grace -= dt; this.dizzy -= dt
    for (const b of this.dropped) b.age += dt
    this.breeze(dt); this.traffic(dt, input)
    if (this.spun > 0) return this.spin(dt)
    plane.load = this.onboard
    const strip = onStrip(plane), up = !plane.grounded, was = { x: plane.x, z: plane.z }, tarmac = onTarmac(plane) || !!strip && RUNWAYS.includes(STRIPS.indexOf(strip))
    if (up) input = this.homeward(this.guide(input))
    plane.step(dt, input, this.air, !!strip, tarmac)
    if (up && plane.grounded) { this.emit('touch', { power: plane.thump }); this.tower.rate += (Math.sin(this.clock * 9) > 0 ? 1 : -1) * Math.max(0, plane.thump - 1.2) * 0.32 }
    if (!up && !plane.grounded) this.emit('airborne')
    if (plane.grounded && (strip || tarmac) && !input.steer && plane.v > 1.5) { const turn = strip ? Math.PI : Math.PI / 2, off = (strip?.yaw ?? 0) - plane.yaw, e = off - Math.round(off / turn) * turn; if (Math.abs(e) < (strip ? 0.7 : 0.3)) plane.yaw += e * dt * 2.6 } // straightens itself out
    this.rough(dt)
    this.tower.step(dt, plane.roll * 0.6, 30 - this.onboard * 2.6, 3.4)
    if (this.done) return
    this.obstacles(was)
    if (this.onboard && Math.abs(this.tower.lean) > this.limit) this.knock()
    this.collect(); this.trade(dt); this.missed(strip)
    const astray = !!this.start
    if (this.astray && !astray && plane.grounded && plane.v <= TAXI + 1 && onStrip(plane)) this.emit('ready')
    this.astray = astray
  }
  /** Coming down with the steering let go, it lines itself up with a dropped parcel or the middle of a strip. */
  private guide(input: Drive): Drive {
    const { plane } = this
    if (input.steer || !input.descend) return input
    for (const p of this.dropped) { const off = angle(bearing(plane, p) - plane.track); if (far(p, plane) < 95 && Math.abs(off) < 0.6) return { ...input, steer: clamp(-off * 1.7, -0.45, 0.45) } }
    if (plane.y > 17) return input
    for (const s of STRIPS) {
      const back = Math.abs(angle(s.yaw - plane.track)) > Math.PI / 2, line = { ...s, yaw: back ? s.yaw + Math.PI : s.yaw }, at = seen(line, plane), off = angle(line.yaw - plane.track)
      if (at.ahead < -s.length / 2 - 95 || at.ahead > s.length / 2 - 8 || Math.abs(at.left) > 13 || Math.abs(off) > 0.55) continue
      return { ...input, steer: clamp(-(off - clamp(at.left * 0.035, -0.4, 0.4)) * 1.7, -0.45, 0.45) }
    }
    return input
  }
  /** Past the edge of the map it turns itself round. */
  private homeward(input: Drive): Drive {
    const { plane } = this
    if (inside(plane, -60)) return input
    if (this.clock - this.warned > 9) { this.warned = this.clock; this.emit('edge') }
    return { ...input, descend: false, steer: clamp(-angle(bearing(plane, { x: WIDTH / 2, z: DEPTH / 2 }) - plane.yaw) * 1.4, -0.8, 0.8) }
  }
  /** Lumpy air: gusts, and what an airliner leaves behind it. */
  private rough(dt: number) {
    const { plane, clock: t, def } = this
    if (plane.grounded) return
    const gust = def.gusts * (Math.sin(t * 3.1 + plane.x * 0.05) + Math.sin(t * 5.3 + plane.z * 0.07) * 0.7), wake = plane.y > 9 ? this.airliner?.rough(plane) ?? 0 : 0
    plane.rollRate += (gust * 1.5 + wake * Math.sin(t * 5) * 24) * dt
    if (wake > 0.25) { plane.vy -= wake * 9 * dt; if (t - this.felt > 6) this.emit('wake'); this.felt = t }
  }

  private traffic(dt: number, input: Drive) {
    const { plane, airliner } = this, high = !plane.grounded && this.spun <= 0
    for (const f of this.flocks) {
      f.step(dt)
      const d = far(f, plane)
      if (f.together && input.horn && d < EARSHOT) { f.scattered = 9; this.emit('scatter', { at: f }) }
      if (f.together && high && d < 6.5 && Math.abs(plane.y - f.y) < 4) { f.scattered = 9; this.emit('birds', { at: f }); this.jolt(1.6); this.knock() }
    }
    for (const d of this.drones) {
      d.step(dt)
      const off = far(d, plane), near = high && Math.abs(plane.y - d.y) < 4
      if (d.carried && (d.hold <= 0 || input.horn && off < EARSHOT)) this.letGo(d)
      if (input.horn && off < EARSHOT) d.shy = Math.max(d.shy, 5) // the horn keeps it off, too
      if (near && off < 4.8 && d.bumped <= 0) { if (d.carried) this.letGo(d); d.bumped = 3; d.shy = 14; this.charge('drone', d); this.jolt(1.2); this.knock() }
      else if (d.thief && near && off < 15 && d.shy <= 0 && this.onboard && this.grace <= 0) { d.carried = this.stack.pop()!; d.hold = 16; d.shy = 30; this.lost++; this.grace = GRACE; this.emit('pinched', { at: d, item: d.carried }) }
    }
    if (airliner && (high || airliner.age >= 0) && airliner.step(dt, plane)) this.emit('overhead')
    for (const t of this.tornados) {
      t.step(dt)
      if (high && this.dizzy <= 0 && far(t, plane) < CORE && !this.done) { this.spun = 1.5; this.spinner = t; this.emit('caught', { at: { x: t.x, y: plane.y, z: t.z } }); this.grace = 0; this.knock() }
    }
  }
  private letGo(d: Drone<Parcel>) { const item = d.carried!; d.carried = undefined; this.fall(item, d, d.yaw); this.emit('dropped', { at: d, item, loose: this.dropped.at(-1) }) }
  /** Round and round, and out the other side. */
  private spin(dt: number) {
    const { plane, spinner: t } = this
    this.spun -= dt; plane.step(0, IDLE, { x: 0, z: 0 }, false)
    const a = bearing(t!, plane) - 7.5 * dt, d = Math.max(4, far(t!, plane) - 3 * dt)
    plane.x = t!.x + Math.sin(a) * d; plane.z = t!.z + Math.cos(a) * d; plane.yaw = angle(a - Math.PI / 2); plane.y += (27 - plane.y) * dt * 2; plane.roll = 0.9 * Math.min(1, this.spun * 4); plane.pitch = 0.2
    if (this.spun > 0) return
    if (Math.abs(angle(bearing(plane, { x: WIDTH / 2, z: DEPTH / 2 }) - plane.yaw)) > 0.7) { this.spun = 0.01; return } // lets go when that's towards the middle of the map
    this.spun = 0; plane.v = FAST + 8; plane.rollRate = 0; this.dizzy = 5; this.grace = GRACE; this.tower.lean = this.tower.rate = 0; this.emit('flung')
  }

  private jolt(k: number) { this.plane.rollRate += (this.clock * 10 % 2 > 1 ? 1 : -1) * k; this.plane.vy += k }
  private charge(bill: Bill, at: Point, y = this.plane.y) { this.hits[bill]++; this.emit('bill', { bill, at: { x: at.x, y, z: at.z } }) }
  /** Whatever the wings or the nose have gone into. */
  private obstacles(was: Point) {
    const { plane } = this
    if (plane.y > 15 || this.done) return
    for (const o of this.posts) {
      if (o.down || o.h < plane.y || Math.abs(o.x - plane.x) > 14 || Math.abs(o.z - plane.z) > 14) continue
      const at = seen(plane, o), a = Math.abs(at.ahead), l = Math.abs(at.left)
      if (!(l < SPAN + o.r && a < 0.9 + o.r || l < 0.7 + o.r && a < NOSE + o.r)) continue
      if (o.kind === 'sock') { o.down = true; o.dx = Math.sin(plane.track); o.dz = Math.cos(plane.track); this.charge('sock', o, 3); plane.rollRate += Math.sign(at.left || 1) * -1.6; continue }
      if (plane.grounded) { this.stop(was, 2); return }
      if (this.grace > 0) continue
      this.charge(o.kind === 'tree' || o.kind === 'jet' ? o.kind : 'roof', o); plane.vy = 9; plane.v = Math.max(12, plane.v * 0.7); this.jolt(2.2); this.grace = 0; this.knock(); this.grace = GRACE
      return
    }
    if (!plane.grounded) return
    const nose = ahead(plane, NOSE * 0.8)
    for (const h of HEDGES) if (Math.abs(h.a.x - nose.x) < 16 && Math.abs(h.a.z - nose.z) < 16 && beside(nose, h.a, h.b) < 1.3) { if (plane.v > 3) this.charge('hedge', nose, 1); this.stop(was, 3); return }
  }
  /** Comes to a sudden halt on the ground. */
  private stop(was: Point, hard: number) {
    const { plane } = this, v = plane.v
    Object.assign(plane, ahead({ ...was, yaw: plane.yaw }, -0.06)); plane.v = 0; plane.gx = plane.gz = 0
    if (v > 1) this.emit('bump', { power: v })
    if (v > hard) this.knock()
  }
  /** Somebody else's problem now: a parcel comes down on a parachute, somewhere that it can be reached. */
  private fall(item: Parcel, at: Point, yaw: number, left = 0) {
    const spots = [14, 24, 36, 50, 66].flatMap(d => [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 2, -2, 3].map(k => ahead({ x: at.x, z: at.z, yaw: yaw + left * 0.5 + k }, d))).filter(p => inside(p, 26) && !this.dropped.some(o => far(o, p) < 6))
    const clear = (p: Point) => clearing(p, this.posts), low = (p: Point) => [0, 0.8, 1.6, 2.4].some(yaw => [-32, -22, -12, 12, 22].every(d => clear(ahead({ ...p, yaw }, d)) > 6.5)) // room to swoop at it from somewhere
    const spot = spots.find(p => clear(p) > 10 && low(p)) ?? spots.reduce((a, b) => clearing(b, this.posts) > clearing(a, this.posts) ? b : a, spots[0] ?? { x: clamp(at.x, 30, WIDTH - 30), z: clamp(at.z, 30, DEPTH - 30) })
    this.dropped.push({ ...spot, id: ++this.ids, age: 0, item })
  }
  /** Loses the top parcel, over whichever side the stack leans to. */
  private knock() {
    if (this.grace > 0 || !this.onboard || this.busy || this.done) return
    const { plane, tower } = this, item = this.stack.pop()!
    this.fall(item, plane, plane.track, tower.lean > 0 ? -1 : 1)
    this.grace = GRACE; this.lost++; tower.rate *= -0.4; tower.lean *= 0.35
    this.emit('knock', { item, loose: this.dropped.at(-1) })
  }
  /** Low enough and close enough, a parcel is snatched off the grass. */
  private collect() {
    const { plane } = this
    if (this.busy || plane.y > SNATCH.high) return
    for (const b of [...this.dropped]) {
      if (b.age < FALL || far(b, plane) > SNATCH.wide) continue
      this.dropped.splice(this.dropped.indexOf(b), 1); this.stack.push(b.item); this.grace = GRACE * 2; this.tower.lean = this.tower.rate = 0
      this.emit('pickup', { loose: b, item: b.item })
    }
  }
  /** Stopped on a strip, or at the right terminal, its parcel goes on. Stopped at the sorting office with all of them, they come off. */
  private trade(dt: number) {
    const { plane } = this, s = plane.grounded ? onStrip(plane) : undefined, bay = plane.grounded ? TERMINALS.findIndex(t => far(t.bay, plane) < BAY) : -1
    const stop = bay >= 0 && TERMINALS[bay] === this.terminal ? AIRPORT : s && !RUNWAYS.includes(STRIPS.indexOf(s)) ? STRIPS.indexOf(s) : -1
    if (bay >= 0 && stop < 0 && plane.v < 0.3 && this.asked !== bay && this.waiting.includes(AIRPORT)) { this.asked = bay; this.emit('wrong', { stop: bay }) } else if (bay < 0) this.asked = -1
    if (!this.busy) {
      const ready = plane.grounded && plane.v < 0.3 && (this.waiting.includes(stop) || stop === 0 && this.onboard === CAPACITY)
      if (ready) { this.busy = true; this.wait = 0.4 }
      return
    }
    if ((this.wait -= dt) > 0) return
    if (stop) {
      const item = { from: stop, look: this.waiting.length % 5 }
      this.waiting.splice(this.waiting.indexOf(stop), 1); this.stack.push(item); this.busy = false; this.stage++; this.choose(); this.emit('load', { item, stop })
      const { winds } = this.def
      if (Math.abs(angle((winds[this.stage] - winds[this.stage - 1]) * Math.PI / 180)) > 1.2) this.emit('wind')
      return
    }
    this.wait = 0.36
    this.emit('unload', { item: this.stack.pop()!, stop: 0 })
    if (!this.onboard) { this.busy = false; this.done = true; this.emit('done') }
  }
  /** Over the strip and off the far end: round again. */
  private missed(strip?: Strip) {
    const { plane } = this
    const next = STRIPS[this.strip(this.next)]
    if (strip && !plane.grounded && plane.y < 9 && strip === next && !this.dropped.length && !this.pinched) this.passing = strip
    else if (this.passing && !strip) { if (!plane.grounded && this.passing === next) this.emit('around'); this.passing = undefined }
    if (plane.grounded) this.passing = undefined
  }
  /** Whether the plane is on the ground, and so can be put back at the end of the nearest strip. */
  get stuck() { return this.plane.grounded && !this.busy && !this.done }
  recover() {
    if (!this.stuck) return
    this.plane.put(this.parked(atAirport(this.plane) ? STRIPS[this.runway] : STRIPS.reduce((a, b) => far(b, this.plane) < far(a, this.plane) ? b : a))); this.tower.lean = this.tower.rate = 0
  }
}
