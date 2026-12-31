import { DEPTH, WIDTH } from './Country'
import { HIGH } from './Plane'
import { ahead, angle, bearing, clamp, far, seen } from './Space'
import type { Point, Pose } from './Space'

const line = (...p: [number, number][]): Point[] => p.map(([x, z]) => ({ x, z }))
/** Goes round a list of places and back to the start, over and over. */
class Rounds implements Pose {
  x: number; z: number; yaw: number
  private stops: Point[]; private next = 1
  constructor(stops: Point[]) { this.stops = stops; ({ x: this.x, z: this.z } = stops[0]); this.yaw = bearing(stops[0], stops[1]) }
  walk(dt: number, speed: number, turn: number) {
    const to = this.stops[this.next]
    if (far(this, to) < 10) this.next = (this.next + 1) % this.stops.length
    this.yaw += clamp(angle(bearing(this, to) - this.yaw), -turn * dt, turn * dt)
    this.x += Math.sin(this.yaw) * speed * dt; this.z += Math.cos(this.yaw) * speed * dt
  }
}

const FLOCKS = [line([250, 330], [420, 350], [450, 270], [260, 260]), line([190, 130], [270, 40], [430, 60], [400, 140]), line([40, 300], [170, 320], [190, 230], [60, 260]), line([470, 170], [600, 180], [610, 320], [480, 330])]
/** Birds, minding their own business at the height that you fly. The horn scatters them. */
export class Flock extends Rounds {
  y = HIGH
  /** Seconds until they're back together. */
  scattered = 0
  constructor(i: number) { super(FLOCKS[i % FLOCKS.length]) }
  step(dt: number) { this.walk(dt, 6.5, 0.7); this.scattered = Math.max(0, this.scattered - dt) }
  get together() { return this.scattered <= 0 }
}

const ROUTES = [line([240, 380], [240, 200], [430, 200], [430, 380]), line([60, 150], [60, 40], [260, 40], [260, 150]), line([480, 330], [600, 330], [600, 160], [480, 160]), line([150, 440], [20, 440], [20, 250], [150, 250]), line([400, 30], [600, 30], [600, 130], [400, 130])]
/** A drone on its way round a set route. The first one out is a thief. */
export class Drone<Item> extends Rounds {
  y = HIGH
  readonly thief: boolean
  carried?: Item
  /** Seconds that it will hold on to what it has pinched, before it tries again, and before it can be bumped again. */
  hold = 0; shy = 0; bumped = 0
  constructor(i: number) { super(ROUTES[i % ROUTES.length]); this.thief = i === 0 }
  step(dt: number) { this.walk(dt, this.carried ? 12 : 9, 1.8); this.hold -= dt; this.shy -= dt; this.bumped -= dt; this.y = HIGH + Math.sin(this.x * 0.1) * 0.6 }
}

export const REACH = 58, CORE = 8
const PATHS = [line([420, 210], [450, 120], [240, 100], [240, 260], [400, 340]), line([170, 290], [210, 150], [40, 150], [30, 310]), line([600, 330], [470, 330], [470, 180], [620, 160])]
/** It pulls you in, spins you round and flings you out. */
export class Tornado extends Rounds {
  constructor(i: number) { super(PATHS[i % PATHS.length]) }
  step(dt: number) { this.walk(dt, 5.5, 0.5) }
  /** The wind that it adds: inwards, and round. */
  pull(p: Point): Point {
    const d = far(this, p), k = clamp(1 - d / REACH, 0, 1), x = (this.x - p.x) / (d || 1), z = (this.z - p.z) / (d || 1), inward = 11 * k ** 1.4, swirl = 11 * k ** 2
    return { x: x * inward + z * swirl, z: z * inward - x * swirl }
  }
}

export const OVERHEAD = 36, WAKE_WIDE = 9, WAKE_LASTS = 6.5
export const JET = 52
const RUN = 210
/** An airliner, much too low. It crosses the way that you're going, and the air is rough for a few seconds behind it. */
export class Airliner implements Pose {
  x = 0; z = 0; yaw = 0
  /** Seconds since it came into sight, or below 0 until it does. */
  age = -9
  from: Pose = { x: 0, z: 0, yaw: 0 }
  private count: number
  readonly every: number
  constructor(seed: number, every: number) { this.count = seed; this.every = every }
  get flying() { return this.age >= 0 && this.age * JET < RUN * 2 }
  /** Returns true as it comes into sight. */
  step(dt: number, plane: Pose & { gx: number; gz: number }) {
    const was = this.age
    this.age += dt
    if (was < 0 && this.age >= 0) { // aim to cross just in front of wherever the plane will be
      const t = RUN / JET, side = this.count++ % 2 ? 1 : -1, meet = ahead({ x: plane.x + plane.gx * t, z: plane.z + plane.gz * t, yaw: plane.yaw }, 24)
      const yaw = plane.yaw + side * (1.25 + (this.count % 3) * 0.2), start = ahead({ ...meet, yaw }, -RUN)
      this.from = { ...start, yaw }; this.yaw = yaw
    }
    if (this.age > this.every) this.age = -0.01
    if (this.age >= 0) Object.assign(this, ahead(this.from, this.age * JET))
    return was < 0 && this.age >= 0
  }
  /** How rough the air behind it is, from 0 to 1. */
  rough(p: Point) {
    if (this.age < 0) return 0
    const at = seen(this.from, p), old = this.age - at.ahead / JET
    return at.ahead < 0 || at.ahead > RUN * 2 || old < 0 || old > WAKE_LASTS ? 0 : clamp(1.4 - Math.abs(at.left) / WAKE_WIDE, 0, 1) * (1 - old / WAKE_LASTS)
  }
}
/** Inside the map, with this much to spare. */
export const inside = (p: Point, room = 0) => p.x > room && p.z > room && p.x < WIDTH - room && p.z < DEPTH - room
