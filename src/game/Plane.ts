import { angle, clamp } from './Space'
import type { Point, Pose } from './Space'

/** What the pilot is doing. steer goes from −1 (left) to 1 (right); throttle and brake from 0 to 1. */
export interface Drive { steer: number; throttle: number; brake: number; descend: boolean; horn: boolean }
export const IDLE: Drive = { steer: 0, throttle: 0, brake: 0, descend: false, horn: false }

/** Speeds through the air (m/s): with the brake on or coming down, left alone, and flat out. */
export const SLOW = 15, CRUISE = 21, FAST = 30
/** How high it flies when it's left alone, and how low it can go over anything but a strip (m). */
export const HIGH = 20, SKIM = 2.6
/** Speed through the air that it needs to leave the ground (m/s), and how much more for each parcel. */
export const LIFT = 14, HEAVY = 0.15
/** Half of its wings, and half of its length (m). */
export const SPAN = 5.3, NOSE = 4
const TURN = 1.05, GRIP = 23 // radians a second, and m/s²: together they set how hard it banks at each speed
/** How hard the propeller pulls it along the ground (m/s²), how much of the wind gets down there, and how far the nose points up with the tail wheel on the grass. */
const PULL = 6.2, SHELTER = 0.6, TAIL = 0.147
/** As fast as it goes on the ground, anywhere but on a strip (m/s). */
export const TAXI = 9

/** The little red plane. Its speed through the air is its own, and the wind carries it along on top of that. */
export class Plane implements Pose {
  x = 0; z = 0; y = 0; yaw = 0
  /** Through the air, or along the ground once it's down (m/s). */
  v = 0
  vy = 0
  /** Banked to the right is above 0. */
  roll = 0; rollRate = 0
  pitch = 0
  grounded = true
  /** How far the propeller has wound up, 0 to 1. */
  power = 0
  /** How much of the wind pushes it sideways, 0 to 1: nothing as it leaves the ground, and more as it climbs. */
  private drift = 1
  /** How many parcels it carries. */
  load = 0
  /** Over the ground, wind included (m/s). */
  gx = 0; gz = 0
  /** How hard it came down, in the step that it touched the ground (m/s). */
  thump = 0
  private was = { x: 0, y: 0, z: 0, yaw: 0, roll: 0, pitch: 0 }

  put({ x, z, yaw }: Pose, y = 0) {
    Object.assign(this, { x, z, yaw, y, v: y ? CRUISE : 0, vy: 0, roll: 0, rollRate: 0, pitch: y ? 0 : TAIL, power: 0, drift: 1, grounded: !y, gx: 0, gz: 0 })
    this.keep()
  }
  /** Speed over the ground (m/s), and the way it's really going. */
  get pace() { return Math.hypot(this.gx, this.gz) }
  get track() { return this.pace > 1 ? Math.atan2(this.gx, this.gz) : this.yaw }
  private keep() { const { x, y, z, yaw, roll, pitch } = this; this.was = { x, y, z, yaw, roll, pitch } }
  /** `t` of the way through the last step, for drawing. */
  between(t: number) {
    const { was } = this, mix = (a: number, b: number) => a + (b - a) * t
    return { x: mix(was.x, this.x), y: mix(was.y, this.y), z: mix(was.z, this.z), yaw: was.yaw + angle(this.yaw - was.yaw) * t, roll: mix(was.roll, this.roll), pitch: mix(was.pitch, this.pitch) }
  }

  /** strip: whether there's short grass underneath, which is the only place to land. */
  /** strip: it can land and take off here. tarmac: it's paved. */
  step(dt: number, input: Drive, wind: Point, strip: boolean, tarmac = false) {
    this.keep(); this.thump = 0
    if (this.grounded) this.taxi(dt, input, wind, strip, tarmac); else this.fly(dt, input, wind, strip)
    this.x += this.gx * dt; this.z += this.gz * dt; this.yaw = angle(this.yaw)
  }
  private fly(dt: number, { steer, throttle, brake, descend }: Drive, wind: Point, strip: boolean) {
    this.power = throttle
    const { load } = this, aim = throttle ? FAST : brake || descend ? SLOW : CRUISE
    this.v += clamp(aim - this.v, -7 * dt, 5.5 * dt / (1 + load * 0.06))
    // It turns because it banks: faster means a steeper bank for the same turn, and parcels make it slower to answer.
    const bank = Math.atan(this.v * steer * TURN * (1 - load * 0.045) / GRIP)
    this.rollRate += ((bank - this.roll) * (20 - load * 1.4) - this.rollRate * (8.6 - load * 0.55)) * dt
    this.roll = clamp(this.roll + this.rollRate * dt, -1.35, 1.35)
    this.yaw -= Math.tan(clamp(this.roll, -1.1, 1.1)) * GRIP / Math.max(SLOW * 0.8, this.v) * dt
    const floor = strip ? 0 : SKIM, want = descend ? floor : HIGH, d = want - this.y
    const vy = d < 0 ? -Math.min(7, 1.3 - d * 0.9) : descend ? Math.min(5, d * 3) : Math.min(6.6 - load * 0.45, d * 1.4)
    this.vy += (vy - this.vy) * Math.min(1, dt * 5)
    this.y += this.vy * dt
    if (descend && this.y < floor && !strip && this.vy < 0) this.vy *= 1 - Math.min(1, dt * 12)
    this.pitch += (clamp(this.vy * 0.055, -0.35, 0.35) - this.pitch) * Math.min(1, dt * 6)
    this.drift = Math.min(1, this.drift + dt / 3)
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), pace = this.v + wind.x * s + wind.z * c, side = (wind.x * c - wind.z * s) * this.drift
    this.gx = s * pace + c * side; this.gz = c * pace - s * side
    if (this.y > 0) return
    this.y = 0
    if (!strip) { this.vy = 2; return }
    this.thump = -this.vy; this.vy = 0; this.grounded = true
    this.v = Math.max(0, this.gx * s + this.gz * c)
  }
  private taxi(dt: number, { steer, throttle, brake }: Drive, wind: Point, strip: boolean, tarmac: boolean) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), along = wind.x * s + wind.z * c, air = this.v - along * SHELTER, fast = throttle > 0 && air > LIFT + this.load * HEAVY && (strip || this.v > TAXI + 2)
    this.power += (throttle - this.power) * Math.min(1, dt * 1.4)
    const smooth = strip || tarmac, pull = throttle ? PULL * this.power / (1 + this.load * 0.07) * (smooth ? 1 : 0.6) : brake ? -5.6 : -3.2, push = strip || this.v < TAXI ? pull : Math.min(pull, -1.5), drag = smooth ? 0 : this.v * 0.1
    this.v = clamp(this.v + (push - drag) * dt, 0, FAST)
    this.yaw -= steer * 1.75 * (1 - this.v / 45) * dt
    const sway = -steer * this.v * 0.012 + Math.sin(this.x * 2.1 + this.z * 1.7) * Math.min(1, this.v / 8) * (tarmac ? 0.008 : strip ? 0.025 : 0.09)
    this.rollRate = 0; this.roll += (sway - this.roll) * Math.min(1, dt * 9)
    // The tail comes up first, and then the nose.
    this.pitch += fast ? 0.42 * dt : (TAIL * clamp(1.2 - air / 7, 0, 1) - this.pitch) * Math.min(1, dt * 5)
    this.gx = s * this.v; this.gz = c * this.v
    if (fast && this.pitch > 0.13) { this.grounded = false; this.v -= along; this.vy = 2.5; this.y = 0.02; this.drift = 0 }
  }
}
